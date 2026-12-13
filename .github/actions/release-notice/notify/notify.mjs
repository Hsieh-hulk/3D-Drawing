#!/usr/bin/env node
// @ts-check
// Posts releases from updates.json that have not been posted yet to a Discord webhook.
// Already-posted ids live in the "release-notice-state" branch (file sent.json).
//
//   node notify.mjs [--updates public/updates.json] [--branch release-notice-state] [--dry-run] [--all]
//
// The webhook URL is read only from the DISCORD_WEBHOOK_URL environment variable and is never printed.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadFeed, sortNewestFirst } from "../lib/updates.mjs";

/**
 * @typedef {import("../lib/updates.mjs").Feed} Feed
 * @typedef {import("../lib/updates.mjs").Update} Update
 * @typedef {import("../lib/updates.mjs").App} App
 * @typedef {{ load(): Promise<string[] | null>, save(ids: string[]): Promise<void> }} StateStore
 * @typedef {{ embed: Record<string, unknown>, image: { file: string, name: string } | null }} Card
 * @typedef {(msg: string) => void} Logger
 */

export const MAX_429_RETRIES = 5;
export const LABEL_MAJOR = "重點更新";
export const LABEL_MINOR = "改善與修正";

/** @param {string | undefined} hex */
export function colorToInt(hex) {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? Number.parseInt(hex.slice(1), 16) : undefined;
}

/**
 * One Discord embed for one release. Empty sections are left out.
 * @param {App} app
 * @param {Update} update
 * @param {string} baseDir directory that holds updates.json (images are relative to it)
 * @returns {Card}
 */
export function buildCard(app, update, baseDir) {
  /** @type {string[]} */
  const parts = [];
  const major = update.major ?? [];
  const minor = update.minor ?? [];
  if (major.length > 0) parts.push(`**${LABEL_MAJOR}**\n${major.map((s) => `• ${s}`).join("\n")}`);
  if (minor.length > 0) parts.push(`**${LABEL_MINOR}**\n${minor.map((s) => `• ${s}`).join("\n")}`);
  parts.push(`[前往 ${app.name}](${app.url})`);

  /** @type {Record<string, unknown>} */
  const embed = {
    title: update.title,
    url: app.url,
    description: parts.join("\n\n"),
    footer: { text: `${app.name} · ${update.date}` },
  };
  const color = colorToInt(app.color);
  if (color !== undefined) embed.color = color;

  let image = null;
  if (update.image) {
    const name = `release-image${path.posix.extname(update.image).toLowerCase()}`;
    image = { file: path.join(baseDir, ...update.image.split("/")), name };
    embed.image = { url: `attachment://${name}` };
  }
  return { embed, image };
}

/**
 * Decides what to post. First run (no state yet): post nothing, record everything.
 * @param {Update[]} updates
 * @param {string[] | null} sentIds
 * @returns {{ firstRun: boolean, toSend: Update[] }} toSend is oldest first
 */
export function planRun(updates, sentIds) {
  if (sentIds === null) return { firstRun: true, toSend: [] };
  const sent = new Set(sentIds);
  return { firstRun: false, toSend: sortNewestFirst(updates).filter((u) => !sent.has(u.id)).reverse() };
}

/**
 * Builds the multipart body for one card.
 * @param {Card} card
 * @param {(file: string) => Promise<Uint8Array>} readBytes
 */
export async function buildBody(card, readBytes) {
  /** @type {Record<string, unknown>} */
  const payload = { embeds: [card.embed], allowed_mentions: { parse: [] } };
  const form = new FormData();
  if (card.image) {
    payload.attachments = [{ id: 0, filename: card.image.name }];
    const bytes = await readBytes(card.image.file);
    form.append("files[0]", new Blob([bytes]), card.image.name);
  }
  form.append("payload_json", JSON.stringify(payload));
  return form;
}

/**
 * Replaces every occurrence of the secret so it can never reach a log line.
 * @param {string} text
 * @param {string} secret
 */
export function redact(text, secret) {
  return secret ? text.split(secret).join("[webhook]") : text;
}

/**
 * Posts one card; retries on HTTP 429 using retry_after (seconds).
 * @param {{ webhookUrl: string, card: Card, fetch: typeof globalThis.fetch,
 *           readBytes: (file: string) => Promise<Uint8Array>, sleep: (ms: number) => Promise<void> }} opts
 */
export async function postCard({ webhookUrl, card, fetch, readBytes, sleep }) {
  const url = new URL(webhookUrl);
  url.searchParams.set("wait", "true");
  for (let attempt = 0; ; attempt++) {
    // A fresh body each attempt: a FormData stream cannot be sent twice.
    const body = await buildBody(card, readBytes);
    let res;
    try {
      res = await fetch(url, { method: "POST", body });
    } catch (err) {
      throw new Error(redact(`network error: ${/** @type {Error} */ (err).message}`, webhookUrl));
    }
    if (res.status === 429 && attempt < MAX_429_RETRIES) {
      let seconds = Number(res.headers.get("retry-after")) || 1;
      try {
        const data = await res.json();
        if (typeof data?.retry_after === "number") seconds = data.retry_after;
      } catch {
        /* keep header value */
      }
      await sleep(Math.ceil(seconds * 1000) + 250);
      continue;
    }
    if (!res.ok) {
      const text = (await res.text().catch(() => "")).slice(0, 300);
      throw new Error(redact(`Discord answered HTTP ${res.status}${text ? `: ${text}` : ""}`, webhookUrl));
    }
    return;
  }
}

/**
 * State kept in a branch of the project repo, written with git plumbing so the
 * working tree is never touched. Each save is one commit pushed to the branch.
 * @param {{ cwd: string, branch: string, remote?: string }} opts
 * @returns {StateStore}
 */
export function gitStateStore({ cwd, branch, remote = "origin" }) {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "github-actions[bot]",
    GIT_AUTHOR_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
    GIT_COMMITTER_NAME: "github-actions[bot]",
    GIT_COMMITTER_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
  };
  /** @param {string[]} args @param {string} [input] */
  const git = (args, input) =>
    execFileSync("git", args, { cwd, env, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  /** @type {string | null} */
  let head = null;

  return {
    async load() {
      const remoteRef = `refs/remotes/${remote}/${branch}`;
      if (git(["ls-remote", "--heads", remote, `refs/heads/${branch}`]) === "") return null;
      git(["fetch", "--quiet", "--depth=1", remote, `+refs/heads/${branch}:${remoteRef}`]);
      head = git(["rev-parse", remoteRef]);
      const data = JSON.parse(git(["show", `${head}:sent.json`]));
      if (!Array.isArray(data?.sent)) throw new Error(`${branch}:sent.json has no "sent" array`);
      return data.sent.filter((/** @type {unknown} */ x) => typeof x === "string");
    },
    async save(ids) {
      const blob = git(["hash-object", "-w", "--stdin"], `${JSON.stringify({ sent: ids }, null, 2)}\n`);
      const tree = git(["mktree"], `100644 blob ${blob}\tsent.json\n`);
      const parent = head ? ["-p", head] : [];
      const commit = git(["commit-tree", tree, ...parent, "-m", "release-notice: record sent releases"]);
      git(["push", "--quiet", remote, `${commit}:refs/heads/${branch}`]);
      head = commit;
    },
  };
}

/**
 * @param {{ updatesPath: string, webhookUrl?: string, dryRun?: boolean, all?: boolean,
 *           store: StateStore, fetch?: typeof globalThis.fetch, log?: Logger, warn?: Logger,
 *           readBytes?: (file: string) => Promise<Uint8Array>, sleep?: (ms: number) => Promise<void> }} opts
 * @returns {Promise<{ status: "invalid" | "skipped" | "first-run" | "nothing" | "sent" | "dry-run" | "failed", sent: string[] }>}
 */
export async function run(opts) {
  const {
    updatesPath,
    webhookUrl = "",
    dryRun = false,
    all = false,
    store,
    fetch = globalThis.fetch,
    log = console.log,
    warn = (m) => console.log(`::warning::${m}`),
    readBytes = (f) => readFile(f),
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = opts;
  const say = (/** @type {string} */ m) => log(redact(m, webhookUrl));

  const { feed, errors } = await loadFeed(updatesPath);
  if (!feed) {
    for (const e of errors) say(`::error file=${updatesPath}::${e}`);
    return { status: "invalid", sent: [] };
  }
  if (!dryRun && !webhookUrl) {
    warn("DISCORD_WEBHOOK_URL is not set; skipping the Discord post.");
    return { status: "skipped", sent: [] };
  }

  const baseDir = path.dirname(updatesPath);
  const sentIds = all ? [] : await store.load();
  const plan = planRun(feed.updates, sentIds);

  if (plan.firstRun) {
    const ids = feed.updates.map((u) => u.id);
    if (dryRun) {
      say(`[dry-run] first run: would record ${ids.length} existing release(s) as sent and post nothing.`);
      return { status: "dry-run", sent: [] };
    }
    await store.save(ids);
    say(`First run: recorded ${ids.length} existing release(s) as sent; nothing posted.`);
    return { status: "first-run", sent: [] };
  }
  if (plan.toSend.length === 0) {
    say("No new releases to post.");
    return { status: dryRun ? "dry-run" : "nothing", sent: [] };
  }

  if (dryRun) {
    for (const u of plan.toSend) {
      const card = buildCard(feed.app, u, baseDir);
      say(`[dry-run] would post release "${u.id}"${card.image ? ` with image ${card.image.name}` : " (text only)"}:`);
      say(JSON.stringify({ embeds: [card.embed], allowed_mentions: { parse: [] } }, null, 2));
    }
    return { status: "dry-run", sent: [] };
  }

  const recorded = [...(sentIds ?? [])];
  /** @type {string[]} */
  const sent = [];
  for (const u of plan.toSend) {
    try {
      await postCard({ webhookUrl, card: buildCard(feed.app, u, baseDir), fetch, readBytes, sleep });
    } catch (err) {
      say(`::error::Posting release "${u.id}" failed: ${/** @type {Error} */ (err).message}`);
      return { status: "failed", sent };
    }
    recorded.push(u.id);
    sent.push(u.id);
    await store.save(recorded);
    say(`Posted release "${u.id}".`);
  }
  return { status: "sent", sent };
}

/** @param {string[]} argv */
function parseArgs(argv) {
  const opts = {
    updatesPath: process.env.RN_UPDATES_PATH || "public/updates.json",
    branch: process.env.RN_STATE_BRANCH || "release-notice-state",
    dryRun: process.env.RN_DRY_RUN === "true",
    all: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--updates") opts.updatesPath = argv[++i];
    else if (a === "--branch") opts.branch = argv[++i];
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--all") opts.all = true;
    else throw new Error(`unknown argument "${a}"`);
  }
  if (opts.all && !opts.dryRun) throw new Error("--all only works together with --dry-run");
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL ?? "";
  try {
    const result = await run({
      updatesPath: opts.updatesPath,
      webhookUrl,
      dryRun: opts.dryRun,
      all: opts.all,
      store: gitStateStore({ cwd: process.cwd(), branch: opts.branch }),
    });
    if (result.status === "invalid" || result.status === "failed") process.exitCode = 1;
  } catch (err) {
    console.log(`::error::${redact(/** @type {Error} */ (err).message, webhookUrl)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

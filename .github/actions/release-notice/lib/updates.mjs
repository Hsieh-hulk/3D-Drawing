// @ts-check
// Shared by the validate and notify actions: read and strictly validate updates.json.
// Plain ESM with Node built-ins only; copied as-is into each project.
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const LIMITS = Object.freeze({
  idMax: 100,
  titleMax: 100,
  nameMax: 100,
  majorMax: 8,
  minorMax: 15,
  itemMax: 100,
  imageAltMax: 200,
  imageMaxBytes: 5 * 1024 * 1024,
});

export const IMAGE_EXTENSIONS = Object.freeze([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const APP_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
export const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const APP_KEYS = ["id", "name", "url", "color", "latestVersion", "minVersion", "downloadUrl"];
const UPDATE_KEYS = ["id", "date", "title", "version", "major", "minor", "image", "imageAlt"];

/**
 * @typedef {{ id: string, name: string, url: string, color?: string, latestVersion?: string, minVersion?: string, downloadUrl?: string }} App
 * @typedef {{ id: string, date: string, title: string, version?: string, major?: string[], minor?: string[], image?: string, imageAlt?: string }} Update
 * @typedef {{ app: App, updates: Update[] }} Feed
 */

/** Length in code points, so one emoji or CJK character counts as one. */
export const charLength = (/** @type {string} */ s) => [...s].length;

/** @param {unknown} v @returns {v is Record<string, unknown>} */
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** @param {string} s */
function isRealDate(s) {
  if (!DATE_PATTERN.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Compares two SemVer strings (major.minor.patch with an optional pre-release).
 * Same algorithm as compareSemver in src/core.ts; the two are checked against each other in tests.
 * @param {string} a
 * @param {string} b
 * @returns {number | null} negative, 0 or positive; null when either is not valid SemVer
 */
export function compareSemver(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !SEMVER_PATTERN.test(a) || !SEMVER_PATTERN.test(b)) return null;
  const split = (/** @type {string} */ v) => {
    const dash = v.indexOf("-");
    const core = (dash === -1 ? v : v.slice(0, dash)).split(".").map(BigInt);
    return { core, pre: dash === -1 ? [] : v.slice(dash + 1).split(".") };
  };
  const x = split(a);
  const y = split(b);
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  }
  // A version without a pre-release ranks above the same version with one (1.0.0 > 1.0.0-rc.1).
  if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length === x.pre.length ? 0 : x.pre.length === 0 ? 1 : -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    if (i >= x.pre.length) return -1;
    if (i >= y.pre.length) return 1;
    const p = x.pre[i];
    const q = y.pre[i];
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) {
      const d = BigInt(p) - BigInt(q);
      if (d !== 0n) return d < 0n ? -1 : 1;
    } else if (pn !== qn) {
      return pn ? -1 : 1;
    } else if (p !== q) {
      return p < q ? -1 : 1;
    }
  }
  return 0;
}

/**
 * A safe relative image path: no scheme, not absolute, no "..", forward slashes, allowed extension.
 * @param {string} p
 */
export function isSafeImagePath(p) {
  if (p === "" || p.includes("\\") || p.startsWith("/") || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(p)) return false;
  if (p.split("/").some((seg) => seg === "" || seg === "." || seg === "..")) return false;
  return IMAGE_EXTENSIONS.includes(path.posix.extname(p).toLowerCase());
}

/**
 * @param {Record<string, unknown>} obj
 * @param {string[]} allowed
 * @param {string} where
 * @param {string[]} errors
 */
function checkUnknownKeys(obj, allowed, where, errors) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) errors.push(`${where}: unknown field "${key}"`);
  }
}

/**
 * @param {unknown} value
 * @param {string} where
 * @param {number} max
 * @param {string[]} errors
 * @param {{ required?: boolean }} [opts]
 */
function checkString(value, where, max, errors, { required = true } = {}) {
  if (value === undefined && !required) return;
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${where}: must be a non-empty string`);
    return;
  }
  if (charLength(value) > max) errors.push(`${where}: must be at most ${max} characters (has ${charLength(value)})`);
}

/**
 * @param {unknown} value
 * @param {string} where
 * @param {number} maxItems
 * @param {string[]} errors
 * @returns {number} number of entries (0 when missing or invalid)
 */
function checkList(value, where, maxItems, errors) {
  if (value === undefined) return 0;
  if (!Array.isArray(value)) {
    errors.push(`${where}: must be an array of strings`);
    return 0;
  }
  if (value.length > maxItems) errors.push(`${where}: at most ${maxItems} entries (has ${value.length})`);
  value.forEach((item, i) => checkString(item, `${where}[${i}]`, LIMITS.itemMax, errors));
  return value.length;
}

/**
 * Structural validation of a parsed updates.json. Does not touch the file system.
 * @param {unknown} data
 * @returns {string[]} human-readable errors; empty when valid
 */
export function validateFeed(data) {
  /** @type {string[]} */
  const errors = [];
  if (!isObject(data)) return ["root: must be an object with \"app\" and \"updates\""];
  checkUnknownKeys(data, ["app", "updates"], "root", errors);

  const app = data.app;
  if (!isObject(app)) {
    errors.push("app: must be an object");
  } else {
    checkUnknownKeys(app, APP_KEYS, "app", errors);
    if (typeof app.id !== "string" || !APP_ID_PATTERN.test(app.id) || charLength(app.id) > LIMITS.idMax) {
      errors.push("app.id: must match ^[a-z0-9][a-z0-9-]*$ (at most 100 characters)");
    }
    checkString(app.name, "app.name", LIMITS.nameMax, errors);
    if (typeof app.url !== "string" || !/^https?:\/\//.test(app.url) || !URL.canParse(app.url)) {
      errors.push("app.url: must be an absolute http(s) URL");
    }
    if (app.color !== undefined && (typeof app.color !== "string" || !COLOR_PATTERN.test(app.color))) {
      errors.push("app.color: must look like #2563eb");
    }
    for (const key of ["latestVersion", "minVersion"]) {
      if (app[key] !== undefined && (typeof app[key] !== "string" || !SEMVER_PATTERN.test(app[key]))) {
        errors.push(`app.${key}: must be a version such as 1.2.0 or 1.2.0-beta.1`);
      }
    }
    if (app.minVersion !== undefined) {
      if (app.latestVersion === undefined) {
        errors.push('app.minVersion: requires "latestVersion"');
      } else {
        const order = compareSemver(/** @type {string} */ (app.minVersion), /** @type {string} */ (app.latestVersion));
        if (order !== null && order > 0) errors.push("app.minVersion: must not be greater than app.latestVersion");
      }
    }
    if (app.downloadUrl !== undefined && (typeof app.downloadUrl !== "string" || !/^https?:\/\//.test(app.downloadUrl) || !URL.canParse(app.downloadUrl))) {
      errors.push("app.downloadUrl: must be an absolute http(s) URL");
    }
  }

  if (!Array.isArray(data.updates)) {
    errors.push("updates: must be an array");
    return errors;
  }
  /** @type {Set<string>} */
  const seen = new Set();
  data.updates.forEach((u, i) => {
    const where = `updates[${i}]`;
    if (!isObject(u)) {
      errors.push(`${where}: must be an object`);
      return;
    }
    checkUnknownKeys(u, UPDATE_KEYS, where, errors);
    if (typeof u.id !== "string" || !ID_PATTERN.test(u.id) || charLength(u.id) > LIMITS.idMax) {
      errors.push(`${where}.id: must be 1-100 characters of letters, digits, ".", "_" or "-"`);
    } else if (seen.has(u.id)) {
      errors.push(`${where}.id: duplicate id "${u.id}"`);
    } else {
      seen.add(u.id);
    }
    if (typeof u.date !== "string" || !isRealDate(u.date)) errors.push(`${where}.date: must be a real date in YYYY-MM-DD form`);
    checkString(u.title, `${where}.title`, LIMITS.titleMax, errors);
    if (u.version !== undefined && (typeof u.version !== "string" || !SEMVER_PATTERN.test(u.version))) {
      errors.push(`${where}.version: must be a version such as 1.2.0 or 1.2.0-beta.1`);
    }
    const majors = checkList(u.major, `${where}.major`, LIMITS.majorMax, errors);
    const minors = checkList(u.minor, `${where}.minor`, LIMITS.minorMax, errors);
    if (majors === 0 && minors === 0) errors.push(`${where}: "major" or "minor" must have at least one entry`);
    if (u.image !== undefined) {
      if (typeof u.image !== "string" || !isSafeImagePath(u.image)) {
        errors.push(`${where}.image: must be a relative path (no "..") ending in ${IMAGE_EXTENSIONS.join(", ")}`);
      }
      checkString(u.imageAlt, `${where}.imageAlt`, LIMITS.imageAltMax, errors);
    } else if (u.imageAlt !== undefined) {
      errors.push(`${where}.imageAlt: only allowed together with "image"`);
    }
  });
  return errors;
}

/**
 * Checks that every referenced image exists next to updates.json and is small enough.
 * Call only after validateFeed returned no errors.
 * @param {Feed} feed
 * @param {string} baseDir directory that holds updates.json
 * @returns {Promise<string[]>}
 */
export async function checkImageFiles(feed, baseDir) {
  /** @type {string[]} */
  const errors = [];
  for (const [i, u] of feed.updates.entries()) {
    if (!u.image) continue;
    const file = path.join(baseDir, ...u.image.split("/"));
    try {
      const info = await stat(file);
      if (!info.isFile()) errors.push(`updates[${i}].image: ${u.image} is not a file`);
      else if (info.size > LIMITS.imageMaxBytes) errors.push(`updates[${i}].image: ${u.image} is larger than 5 MB`);
    } catch {
      errors.push(`updates[${i}].image: ${u.image} not found next to updates.json`);
    }
  }
  return errors;
}

/**
 * Reads, parses and fully validates an updates.json file.
 * @param {string} file
 * @returns {Promise<{ feed: Feed | null, errors: string[] }>}
 */
export async function loadFeed(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return { feed: null, errors: [`${file}: cannot read file`] };
  }
  let data;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch (err) {
    return { feed: null, errors: [`${file}: invalid JSON (${/** @type {Error} */ (err).message})`] };
  }
  const errors = validateFeed(data);
  if (errors.length > 0) return { feed: null, errors };
  const feed = /** @type {Feed} */ (data);
  const imageErrors = await checkImageFiles(feed, path.dirname(file));
  return imageErrors.length > 0 ? { feed: null, errors: imageErrors } : { feed, errors: [] };
}

/**
 * Newest first by date; releases with the same date keep their file order
 * (the file lists the newest release at the top).
 * @template {{ date: string }} T
 * @param {T[]} updates
 * @returns {T[]}
 */
export function sortNewestFirst(updates) {
  return updates
    .map((u, i) => ({ u, i }))
    .sort((a, b) => (a.u.date === b.u.date ? a.i - b.i : a.u.date < b.u.date ? 1 : -1))
    .map((x) => x.u);
}

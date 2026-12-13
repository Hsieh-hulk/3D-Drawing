#!/usr/bin/env node
// @ts-check
// Usage: node validate.mjs [path/to/updates.json]   (default: public/updates.json)
// Exits 1 and prints GitHub ::error annotations when the file is invalid.
const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  console.log(`::error::release-notice validate needs Node 20 or newer (found ${process.versions.node})`);
  process.exit(1);
}
const { loadFeed } = await import("../lib/updates.mjs");

const file = process.argv[2] || process.env.RN_UPDATES_PATH || "public/updates.json";
const { feed, errors } = await loadFeed(file);

if (!feed) {
  for (const e of errors) console.log(`::error file=${file}::${e}`);
  console.error(`release-notice: ${file} is invalid (${errors.length} problem${errors.length === 1 ? "" : "s"})`);
  process.exit(1);
}
console.log(`release-notice: ${file} is valid (${feed.updates.length} release${feed.updates.length === 1 ? "" : "s"})`);

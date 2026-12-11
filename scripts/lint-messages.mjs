#!/usr/bin/env node
// Fails when a messages/<locale>.json does not have exactly en.json's keys
// (STAGE-0-NOTES §136). A missing key otherwise surfaces only when a page that
// uses it renders in that locale (next-intl throws, or prints the key), and an
// extra one is a string nobody reads. Values are not compared: hi.json is a
// copy of en.json until it is translated.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "messages");

/** Every leaf's dotted path, with its kind ("string", "object" for an empty
 *  object, …), so a key that is a string in one file and a group in the other
 *  is a difference too. */
function leaves(value, prefix = "", out = new Map()) {
  if (value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length) {
    for (const [key, child] of Object.entries(value)) leaves(child, prefix ? `${prefix}.${key}` : key, out);
  } else {
    out.set(prefix, Array.isArray(value) ? "array" : typeof value);
  }
  return out;
}

const read = (file) => leaves(JSON.parse(readFileSync(path.join(DIR, file), "utf8")));
const reference = read("en.json");
let failed = false;

for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json") && f !== "en.json").sort()) {
  const other = read(file);
  const missing = [...reference.keys()].filter((k) => !other.has(k));
  const extra = [...other.keys()].filter((k) => !reference.has(k));
  const kind = [...reference.keys()].filter((k) => other.has(k) && other.get(k) !== reference.get(k));
  if (!missing.length && !extra.length && !kind.length) continue;
  failed = true;
  console.error(`✗ messages/${file} does not match messages/en.json's keys:`);
  for (const k of missing) console.error(`    missing  ${k}`);
  for (const k of extra) console.error(`    extra    ${k}`);
  for (const k of kind) console.error(`    ${reference.get(k)} in en.json, ${other.get(k)} here: ${k}`);
}

if (failed) process.exit(1);
console.log(`✓ messages: every locale file has en.json's ${reference.size} keys`);

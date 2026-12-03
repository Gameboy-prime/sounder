#!/usr/bin/env node
/**
 * Bundle budget and precache check, run after `vite build`.
 *
 * - The initial JavaScript (the entry chunk and everything it imports statically) must stay
 *   under 200 kB gzipped (tech.md).
 * - The word-list chunk must not be part of the initial JavaScript.
 * - The word-list chunk must be in the service worker's precache, so it loads offline.
 *
 * Reads dist/.vite/manifest.json (vite.config.ts sets `build.manifest`). Prints the sizes.
 * Exit 0: all checks pass. Exit 1: a check failed or the build output is missing.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const BUDGET_BYTES = 200 * 1000;
export const WORD_LIST_SOURCE = "src/data/word-list.ts";

/** Returns the keys of every chunk reachable from the entries through static imports. */
export function staticClosure(manifest) {
  const seen = new Set();
  const stack = Object.keys(manifest).filter((key) => manifest[key]?.isEntry);
  while (stack.length > 0) {
    const key = stack.pop();
    if (seen.has(key) || !manifest[key]) continue;
    seen.add(key);
    for (const next of manifest[key].imports ?? []) stack.push(next);
  }
  return seen;
}

function main(root = process.cwd()) {
  const dist = join(root, "dist");
  const manifestPath = join(dist, ".vite", "manifest.json");
  if (!existsSync(manifestPath)) {
    console.error(
      `check-bundle-budget: ${manifestPath} is missing. Run vite build with build.manifest.`,
    );
    return 1;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const initial = staticClosure(manifest);
  const failures = [];

  let total = 0;
  for (const key of initial) {
    const file = manifest[key].file;
    if (!file.endsWith(".js")) continue;
    total += gzipSync(readFileSync(join(dist, file))).length;
  }
  const kb = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;
  console.log(`Initial JavaScript: ${kb(total)} gzipped (budget ${kb(BUDGET_BYTES)}).`);
  if (total >= BUDGET_BYTES)
    failures.push(`initial JavaScript is ${kb(total)} gzipped, over the budget`);

  const wordList = manifest[WORD_LIST_SOURCE];
  if (!wordList) {
    failures.push(`no chunk for ${WORD_LIST_SOURCE} in the manifest`);
  } else {
    const size = gzipSync(readFileSync(join(dist, wordList.file))).length;
    console.log(`Word-list chunk: ${wordList.file}, ${kb(size)} gzipped.`);
    if (initial.has(WORD_LIST_SOURCE))
      failures.push("the word-list chunk is part of the initial JavaScript");
    const swPath = join(dist, "sw.js");
    if (!existsSync(swPath)) failures.push("dist/sw.js is missing");
    else if (!readFileSync(swPath, "utf8").includes(wordList.file)) {
      failures.push(`${wordList.file} is not in the service worker precache`);
    } else console.log("Word-list chunk is precached by the service worker.");
  }

  for (const failure of failures) console.error(`check-bundle-budget: ${failure}.`);
  return failures.length === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main();
}

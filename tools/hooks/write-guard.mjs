#!/usr/bin/env node
/**
 * Write guard: a PreToolUse hook on the shell tool.
 *
 * File hooks (engine-guard, offline-guard, one-switch-review) only respond to the agent's file
 * tools. A shell command that writes into src/, tests/ or tools/ skips them. This script blocks
 * such commands and tells the agent to use the write tool instead.
 *
 * Usage: the hook event (JSON) arrives on standard input. The command is read from
 * `tool_input.command` (also `toolInput.command` or `input.command`).
 * Exit 0: allowed, or the input is empty or malformed. Exit 2: blocked, with one line on stderr.
 *
 * Limits: a text scan, not a shell parser. It catches `>` and `>>` redirection, `tee`,
 * `sed -i` and heredocs aimed at a guarded folder. A write built up through a variable or a
 * script file is not caught.
 */
import { pathToFileURL } from "node:url";

export const GUARDED_DIRS = ["src", "tests", "tools"];

export const BLOCK_MESSAGE =
  "Blocked: do not write into src/, tests/ or tools/ from the shell. Use the write tool (fs_write, fs_append or str_replace) so the file hooks run.";

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Matches a path that starts in a guarded folder, relative, `./`, or under the workspace root. */
function guardedPath(root) {
  const dirs = GUARDED_DIRS.join("|");
  const prefix = root ? `(?:\\.\\/|${escapeRegExp(root.replace(/\/$/, ""))}\\/)?` : "(?:\\.\\/)?";
  return `${prefix}(?:${dirs})\\/`;
}

/** Splits a command into rough segments at `;`, `&&`, `||`, `|` and newlines. */
function segments(command) {
  return command.split(/&&|\|\||[;|\n]/);
}

/**
 * Decides whether a shell command writes into a guarded folder.
 * @param {string} command
 * @param {string} [root] Absolute workspace root, so absolute paths into it count.
 * @returns {{ blocked: boolean, reason?: string }}
 */
export function checkCommand(command, root = process.cwd()) {
  if (typeof command !== "string" || command.trim() === "") return { blocked: false };
  const path = guardedPath(root);

  // Redirection: `> path`, `>> path`, `>| path`, `1> path`. Not `2>&1`, not `/dev/null`.
  const redirect = new RegExp(`(?:^|[^<>&=\\-])\\d?>{1,2}\\|?\\s*["']?${path}`);
  // Heredoc (but not a here-string `<<<`) in a command that names a guarded path.
  const heredoc = /<<(?!<)-?\s*["']?\w+/;
  const named = new RegExp(`(?:^|[\\s"'=])${path}`);
  const tee = new RegExp(`\\btee\\b[^;&|\\n]*?(?:^|\\s)["']?${path}`);
  const sedInPlace = /\bsed\b[^;&|\n]*?\s(?:-[A-Za-z]*i[A-Za-z]*\b|--in-place\b)/;

  for (const raw of segments(command)) {
    if (redirect.test(raw)) return { blocked: true, reason: "redirection" };
    if (tee.test(raw)) return { blocked: true, reason: "tee" };
    if (sedInPlace.test(raw) && named.test(raw)) return { blocked: true, reason: "sed -i" };
  }
  if (redirect.test(command)) return { blocked: true, reason: "redirection" };
  if (heredoc.test(command) && named.test(command)) return { blocked: true, reason: "heredoc" };
  return { blocked: false };
}

/** Pulls the shell command out of a hook event, whatever the field layout. */
export function commandFromEvent(event) {
  if (!event || typeof event !== "object") return undefined;
  for (const key of ["tool_input", "toolInput", "input", "arguments"]) {
    const inner = event[key];
    if (inner && typeof inner === "object" && typeof inner.command === "string") {
      return inner.command;
    }
  }
  return typeof event.command === "string" ? event.command : undefined;
}

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}

async function main() {
  const text = await readStdin();
  let event;
  try {
    event = JSON.parse(text);
  } catch {
    // Input the hook cannot read is let through: blocking every command would stop all work.
    return 0;
  }
  const command = commandFromEvent(event);
  if (command === undefined) return 0;
  const result = checkCommand(command);
  if (!result.blocked) return 0;
  process.stderr.write(`${BLOCK_MESSAGE}\n`);
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}

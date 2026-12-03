/**
 * Morse tree paths, derived from the engine's own code table.
 *
 * Nothing here keeps a second copy of the table: every path comes from `encode`.
 * A dot goes left, a dash goes right. The root is the empty path.
 */

import { SUPPORTED_CHARS, encode } from "../../engine";
import type { Element } from "../../engine";

export type TreePath = readonly Element[];

export interface TreeNode {
  readonly path: TreePath;
  readonly key: string;
  /** Set when the path is a complete code. */
  readonly letter?: string;
}

export const MAX_BASE_DEPTH = 4;

export function pathKey(path: TreePath): string {
  return path.map((element) => (element === "dot" ? "." : "-")).join("");
}

const LETTER_BY_KEY = new Map<string, string>();
const PREFIX_KEYS = new Set<string>([""]);
let longest = 0;

for (const char of SUPPORTED_CHARS) {
  const code = encode(char)[0];
  if (!code || code.length === 0) continue;
  LETTER_BY_KEY.set(pathKey(code), char);
  longest = Math.max(longest, code.length);
  for (let i = 1; i <= code.length; i++) PREFIX_KEYS.add(pathKey(code.slice(0, i)));
}

/** The longest code in the table. */
export const MAX_CODE_LENGTH = longest;

export function letterAt(path: TreePath): string | undefined {
  return LETTER_BY_KEY.get(pathKey(path));
}

/** True when `sequence` is the start of at least one code (the empty sequence counts). */
export function isPrefixOfAnyCode(sequence: TreePath): boolean {
  return PREFIX_KEYS.has(pathKey(sequence));
}

/** Every prefix of `sequence`, root first and the whole sequence last. */
export function litPath(sequence: TreePath): readonly TreePath[] {
  return Array.from({ length: sequence.length + 1 }, (_, i) => sequence.slice(0, i));
}

function childrenOf(path: TreePath): TreePath[] {
  return [
    [...path, "dot"],
    [...path, "dash"],
  ];
}

/** All nodes down to `maxDepth` (root excluded), in breadth-first order. */
export function treeNodes(maxDepth: number): readonly TreeNode[] {
  const nodes: TreeNode[] = [];
  let level: TreePath[] = [[]];
  for (let depth = 1; depth <= maxDepth; depth++) {
    level = level.flatMap(childrenOf);
    for (const path of level) {
      const letter = letterAt(path);
      nodes.push(
        letter === undefined ? { path, key: pathKey(path) } : { path, key: pathKey(path), letter },
      );
    }
  }
  return nodes;
}

/** The nodes the view draws: the four base levels, plus the next level for the current branch. */
export function visibleNodes(sequence: TreePath): readonly TreeNode[] {
  const base = treeNodes(MAX_BASE_DEPTH);
  if (sequence.length < MAX_BASE_DEPTH) return base;
  const extra: TreeNode[] = [];
  for (let depth = MAX_BASE_DEPTH + 1; depth <= sequence.length; depth++) {
    extra.push(nodeAt(sequence.slice(0, depth)));
  }
  // The two possible next nodes, when the sequence can still grow into a code.
  if (isPrefixOfAnyCode(sequence)) {
    for (const child of childrenOf(sequence)) {
      if (isPrefixOfAnyCode(child)) extra.push(nodeAt(child));
    }
  }
  return [...base, ...extra];
}

function nodeAt(path: TreePath): TreeNode {
  const letter = letterAt(path);
  return letter === undefined ? { path, key: pathKey(path) } : { path, key: pathKey(path), letter };
}

/** The next nodes the operator can reach with one more press, if the sequence is on the tree. */
export function nextNodes(sequence: TreePath): readonly TreeNode[] {
  if (!isPrefixOfAnyCode(sequence)) return [];
  return childrenOf(sequence).filter(isPrefixOfAnyCode).map(nodeAt);
}

import { decode } from "../../engine";
import type { CommandCode } from "../../engine";

const COMMAND_SEQUENCES = new Map<CommandCode, TreePath>();

(function findCommandSequences(): void {
  // Commands are not text, so `encode` does not know them. Find them by decoding every
  // sequence up to nine elements (the longest command), so no second table is kept.
  let level: Element[][] = [[]];
  for (let length = 1; length <= 9; length++) {
    level = level.flatMap((path): Element[][] => [
      [...path, "dot"],
      [...path, "dash"],
    ]);
    for (const path of level) {
      const decoded = decode(path);
      if (decoded.kind === "command") COMMAND_SEQUENCES.set(decoded.value, path);
    }
  }
})();

/** The Morse sequence that triggers a command, from the engine's table. */
export function commandSequence(command: CommandCode): TreePath {
  return COMMAND_SEQUENCES.get(command) ?? [];
}

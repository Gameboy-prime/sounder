/**
 * Morse tree layout. Pure: no React, no DOM, no clock.
 *
 * Given the width the tree has, and the sequence keyed so far, returns where every node
 * goes. The renderer only draws what this returns, so the two guarantees below hold for
 * every width and every sequence, and are tested as properties:
 *
 *   - no two node circles overlap, and
 *   - every node circle (with its stroke) lies inside the layout's width and height.
 *
 * The four base levels use a binary layout over the available width. Radii shrink by
 * level (17, 15, 13, 11 px at 390 px wide), and are capped so the 16 slots of the fourth
 * level never touch. Rows are spaced so a node never lands on a node of a nearer level. The
 * letters are never smaller than `MIN_FONT_SIZE`.
 *
 * Past four elements the deep level is drawn in two rows below the base: row A holds the
 * path nodes (depth 5 onwards) in a strip, row B holds the two next options below the lit
 * node when the strip is not empty. The strip is shifted as a whole to stay in bounds. The
 * deep rows take height only while they are drawn: the height is one value per width for the
 * four base levels and one other value per width once the sequence goes past four elements,
 * so no space is reserved while digits and punctuation are not in use.
 */

import type { Element } from "../../engine";
import { MAX_BASE_DEPTH, pathKey, visibleNodes } from "./tree-paths";
import type { TreePath } from "./tree-paths";

const MIN_TREE_WIDTH = 320;
const MAX_TREE_WIDTH = 1440;
/** Reference width and radii for levels 1 to 4 (design pass: 17, 15, 13, 11 px at 390 px). */
const REFERENCE_WIDTH = 390;
const REFERENCE_RADII = [17, 15, 13, 11] as const;
/** Empty space kept between two circles. */
const NODE_GAP = 2;
/** Allowance for the stroke drawn outside a circle's radius. */
export const STROKE_ALLOWANCE = 2;
/** The smallest letter drawn in the tree, in the layout's own pixels (one pixel on a phone). */
export const MIN_FONT_SIZE = 11;
/** The caption's size, and the width it needs at that size, kept clear of the root's two edges. */
const LEGEND_FONT_SIZE = 10.5;

export interface LayoutNode {
  readonly key: string;
  readonly path: TreePath;
  /** Set when the path is a complete code. */
  readonly letter?: string;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly fontSize: number;
  /** 0 for the root, 1 to 4 for the base, 5 and up for the deep level. */
  readonly level: number;
  readonly deep: boolean;
  /** Key of the node this one hangs from, or null for the root. */
  readonly parentKey: string | null;
  /** The element that leads from the parent to this node, or null for the root. */
  readonly element: Element | null;
}

export interface TreeLayout {
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly LayoutNode[];
  /** The "dot ← → dash" caption, in the top-left corner where no edge crosses it. */
  readonly legend: { readonly x: number; readonly y: number; readonly fontSize: number };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

interface Geometry {
  readonly width: number;
  readonly margin: number;
  readonly usable: number;
  readonly radii: readonly number[]; // index = level, 0 is the root
  readonly rows: readonly number[]; // y of each level, 0..4
  readonly deepRadius: number;
  readonly rowA: number;
  readonly rowB: number;
  /** The height of the four base levels. */
  readonly baseHeight: number;
  /** The height when the deep level is drawn below them. */
  readonly deepHeight: number;
}

function geometryFor(availableWidth: number): Geometry {
  const width = Math.round(
    clamp(
      Number.isFinite(availableWidth) ? availableWidth : MIN_TREE_WIDTH,
      MIN_TREE_WIDTH,
      MAX_TREE_WIDTH,
    ),
  );
  const scale = clamp(width / REFERENCE_WIDTH, 0.82, 1.6);
  const margin = width <= 480 ? 14 : Math.round(width * 0.03);
  const usable = width - 2 * margin;

  const rootRadius = Math.round(7 * clamp(scale, 1, 1.4) * 10) / 10;
  const radii: number[] = [rootRadius];
  for (let level = 1; level <= MAX_BASE_DEPTH; level++) {
    const wanted = (REFERENCE_RADII[level - 1] ?? 11) * scale;
    const cap = (usable / 2 ** level - NODE_GAP) / 2;
    const previous = radii[level - 1] ?? wanted;
    const limit = level === 1 ? wanted : Math.min(previous, wanted);
    radii.push(Math.floor(Math.min(limit, cap) * 10) / 10);
  }

  // Row positions. Each row sits far enough below every nearer row that no node can touch
  // a node of that row, using the closest horizontal gap the two levels can have.
  const top = 4;
  const rows: number[] = [top + rootRadius];
  // Wide layouts have room, so the rows spread out and the tree fills its column.
  const spread = width > 480 ? 1.5 : 1;
  const minStep = Math.round(20 * clamp(scale, 0.9, 1.4) * spread);
  rows.push((rows[0] ?? 0) + Math.round(30 * clamp(scale, 0.9, 1.4) * spread));
  for (let level = 2; level <= MAX_BASE_DEPTH; level++) {
    let y = (rows[level - 1] ?? 0) + minStep;
    for (let above = 1; above < level; above++) {
      const closestDx = usable / 2 ** (level + 1);
      const need = (radii[above] ?? 0) + (radii[level] ?? 0) + NODE_GAP;
      const dy = Math.sqrt(Math.max(0, need * need - closestDx * closestDx));
      y = Math.max(y, (rows[above] ?? 0) + Math.ceil(dy) + 1);
    }
    rows.push(y);
  }

  const deepRadius = radii[MAX_BASE_DEPTH] ?? 8;
  const pitch = 2 * deepRadius + NODE_GAP;
  const baseHeight = Math.ceil((rows[MAX_BASE_DEPTH] ?? 0) + deepRadius + STROKE_ALLOWANCE + 2);
  const rowA = (rows[MAX_BASE_DEPTH] ?? 0) + 2 * deepRadius + NODE_GAP + 1;
  const rowB = rowA + pitch;
  const deepHeight = Math.ceil(rowB + deepRadius + STROKE_ALLOWANCE + 2);
  return { width, margin, usable, radii, rows, deepRadius, rowA, rowB, baseHeight, deepHeight };
}

function baseX(geometry: Geometry, path: TreePath): number {
  let index = 0;
  for (const element of path) index = index * 2 + (element === "dash" ? 1 : 0);
  return geometry.margin + ((index + 0.5) / 2 ** path.length) * geometry.usable;
}

function fontFor(r: number): number {
  return Math.max(MIN_FONT_SIZE, Math.round(r * 1.1 * 10) / 10);
}

/**
 * Lays out the root, the four base levels and, for a sequence past four elements, the
 * deep level.
 *
 * @param availableWidth Width in px the tree may use. Clamped to 320 to 1440.
 * @param sequence The elements keyed since the last committed letter.
 */
export function layoutTree(availableWidth: number, sequence: readonly Element[]): TreeLayout {
  const g = geometryFor(availableWidth);
  const nodes: LayoutNode[] = [];

  const root: LayoutNode = {
    key: "",
    path: [],
    cx: g.width / 2,
    cy: g.rows[0] ?? 0,
    r: g.radii[0] ?? 6,
    fontSize: MIN_FONT_SIZE,
    level: 0,
    deep: false,
    parentKey: null,
    element: null,
  };
  nodes.push(root);

  const visible = visibleNodes(sequence);
  const base = visible.filter((node) => node.path.length <= MAX_BASE_DEPTH);
  for (const node of base) {
    const level = node.path.length;
    const r = g.radii[level] ?? 8;
    nodes.push({
      key: node.key,
      path: node.path,
      ...(node.letter === undefined ? {} : { letter: node.letter }),
      cx: baseX(g, node.path),
      cy: g.rows[level] ?? 0,
      r,
      fontSize: fontFor(r),
      level,
      deep: false,
      parentKey: pathKey(node.path.slice(0, -1)),
      element: node.path[level - 1] ?? null,
    });
  }

  const deepNodes = visible.filter((node) => node.path.length > MAX_BASE_DEPTH);
  if (deepNodes.length > 0) {
    const r = g.deepRadius;
    const pitch = 2 * r + NODE_GAP;
    const chain = deepNodes.filter((node) => node.path.length <= sequence.length);
    const options = deepNodes.filter((node) => node.path.length > sequence.length);
    const anchorPath = sequence.slice(0, MAX_BASE_DEPTH);
    const anchorX = baseX(g, anchorPath);
    const direction = anchorX < g.width / 2 ? 1 : -1;

    // Unshifted x for each deep node, then one shift for the whole group.
    const placed: { node: (typeof deepNodes)[number]; x: number; y: number }[] = [];
    chain.forEach((node, i) =>
      placed.push({ node, x: anchorX + direction * i * pitch, y: g.rowA }),
    );
    const lastX = chain.length > 0 ? anchorX + direction * (chain.length - 1) * pitch : anchorX;
    const optionY = chain.length > 0 ? g.rowB : g.rowA;
    for (const node of options) {
      const side = node.path.at(-1) === "dot" ? -1 : 1;
      placed.push({ node, x: lastX + (side * pitch) / 2, y: optionY });
    }
    const low = r + STROKE_ALLOWANCE;
    const high = g.width - r - STROKE_ALLOWANCE;
    const minX = Math.min(...placed.map((p) => p.x));
    const maxX = Math.max(...placed.map((p) => p.x));
    let shift = 0;
    if (minX < low) shift = low - minX;
    else if (maxX > high) shift = high - maxX;

    for (const { node, x, y } of placed) {
      const level = node.path.length;
      nodes.push({
        key: node.key,
        path: node.path,
        ...(node.letter === undefined ? {} : { letter: node.letter }),
        cx: x + shift,
        cy: y,
        r,
        fontSize: fontFor(r),
        level,
        deep: true,
        parentKey: pathKey(node.path.slice(0, -1)),
        element: node.path[level - 1] ?? null,
      });
    }
  }

  const legendY = root.cy;
  return {
    width: g.width,
    height: deepNodes.length > 0 ? g.deepHeight : g.baseHeight,
    nodes,
    legend: { x: g.margin, y: legendY, fontSize: LEGEND_FONT_SIZE },
  };
}

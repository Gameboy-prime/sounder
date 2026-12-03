import type { Element } from "../../engine";
import { MAX_BASE_DEPTH, isPrefixOfAnyCode, litPath, nextNodes, pathKey, visibleNodes } from "./tree-paths";
import type { TreeNode, TreePath } from "./tree-paths";

interface MorseTreeProps {
  readonly sequence: readonly Element[];
}

const WIDTH = 360;
const HEIGHT = 150;
const MARGIN = 14;
const ROW_TOP = 14;
const ROW_STEP = 22;
const EXTRA_BOTTOM = HEIGHT - 10;
const EXTRA_OFFSET = 26;
const NODE_RADIUS = 10;

function baseX(path: TreePath): number {
  const depth = path.length;
  let index = 0;
  for (const element of path) index = index * 2 + (element === "dash" ? 1 : 0);
  const slots = 2 ** depth;
  return MARGIN + ((index + 0.5) / slots) * (WIDTH - 2 * MARGIN);
}

/** Positions: a binary layout for four levels, then a zig-zag below the branch. */
function position(path: TreePath, extraRowStep: number): { x: number; y: number } {
  if (path.length <= MAX_BASE_DEPTH) return { x: baseX(path), y: ROW_TOP + path.length * ROW_STEP };
  let x = baseX(path.slice(0, MAX_BASE_DEPTH));
  for (const element of path.slice(MAX_BASE_DEPTH)) {
    x += element === "dot" ? -EXTRA_OFFSET : EXTRA_OFFSET;
  }
  const baseBottom = ROW_TOP + MAX_BASE_DEPTH * ROW_STEP;
  return {
    x: Math.min(WIDTH - MARGIN, Math.max(MARGIN, x)),
    y: baseBottom + (path.length - MAX_BASE_DEPTH) * extraRowStep,
  };
}

function describe(sequence: readonly Element[], next: readonly TreeNode[]): string {
  const path = sequence.length === 0 ? "at the start" : sequence.join(", ");
  if (!isPrefixOfAnyCode(sequence)) return `Morse tree. Path ${path}. This is not a letter.`;
  const options = next.map((node) => `${node.path.at(-1)} for ${node.letter ?? "more"}`).join("; ");
  return `Morse tree. Path ${path}. Next: ${options}.`;
}

/**
 * The Morse tree. Root at the top; a dot goes left and a dash goes right. Four levels are
 * always drawn. The current path is thicker and lit in the signal colour; the two possible
 * next letters are emphasised with a ring. Past four elements, the next level shows for
 * that branch only. A path that matches no code is drawn dashed and marked with a cross,
 * so colour is never the only cue.
 */
export function MorseTree({ sequence }: MorseTreeProps) {
  const nodes = visibleNodes(sequence);
  const lit = new Set(litPath(sequence).map(pathKey));
  const next = nextNodes(sequence);
  const nextKeys = new Set(next.map((n) => n.key));
  const unmatched = !isPrefixOfAnyCode(sequence);
  const extraDepth = Math.max(0, ...nodes.map((n) => n.path.length)) - MAX_BASE_DEPTH;
  const extraRowStep = extraDepth <= 0 ? ROW_STEP : Math.min(18, (EXTRA_BOTTOM - (ROW_TOP + MAX_BASE_DEPTH * ROW_STEP)) / extraDepth);

  const rootNode: TreeNode = { path: [], key: "" };
  const all = [rootNode, ...nodes];

  return (
    <svg
      className="morse-tree"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={describe(sequence, next)}
      data-testid="morse-tree"
      data-unmatched={unmatched ? "true" : "false"}
      preserveAspectRatio="xMidYMid meet"
    >
      <g>
        {all
          .filter((node) => node.path.length > 0)
          .map((node) => {
            const from = position(node.path.slice(0, -1), extraRowStep);
            const to = position(node.path, extraRowStep);
            const isLit = lit.has(node.key);
            return (
              <line
                key={`edge-${node.key}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                className={`tree-edge${isLit ? " is-lit" : ""}${isLit && unmatched ? " is-unmatched" : ""}`}
                data-edge={node.key}
                data-lit={isLit ? "true" : "false"}
              />
            );
          })}
      </g>
      <g>
        {all.map((node) => {
          const { x, y } = position(node.path, extraRowStep);
          const isLit = lit.has(node.key);
          const isNext = nextKeys.has(node.key);
          const hasLetter = node.letter !== undefined;
          const classes = ["tree-node", isLit ? "is-lit" : "", isNext ? "is-next" : "", hasLetter ? "has-letter" : ""]
            .filter(Boolean)
            .join(" ");
          return (
            <g
              key={`node-${node.key || "root"}`}
              className={classes}
              data-testid="tree-node"
              data-path={node.key}
              data-lit={isLit ? "true" : "false"}
              data-next={isNext ? "true" : "false"}
            >
              <circle cx={x} cy={y} r={hasLetter ? NODE_RADIUS : node.path.length === 0 ? 6 : 4} />
              {hasLetter ? (
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central">
                  {node.letter}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
      {unmatched ? (
        <text className="tree-unmatched" x={WIDTH - MARGIN} y={ROW_TOP} textAnchor="end" dominantBaseline="central">
          × not a letter
        </text>
      ) : null}
    </svg>
  );
}

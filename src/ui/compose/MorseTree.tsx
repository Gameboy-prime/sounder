import { useMemo, useRef } from "react";
import type { Element } from "../../engine";
import { useElementWidth } from "../shared/useElementWidth";
import { isPrefixOfAnyCode, litPath, nextNodes, pathKey } from "./tree-paths";
import type { TreeNode } from "./tree-paths";
import { layoutTree } from "./tree-layout";
import type { LayoutNode } from "./tree-layout";

interface MorseTreeProps {
  readonly sequence: readonly Element[];
}

/** Width used before the first measurement and wherever layout cannot be measured. */
const FALLBACK_WIDTH = 360;
const UNLIT_STROKE = 1.5;
const LIT_STROKE = 4;
const NODE_STROKE = 1.5;
const NEXT_STROKE = 3;
/** The spread of the lamp glow behind the lit path, in the tree's own units. */
const LAMP_GLOW_BLUR = 3;

function describe(sequence: readonly Element[], next: readonly TreeNode[]): string {
  const path = sequence.length === 0 ? "at the start" : sequence.join(", ");
  if (!isPrefixOfAnyCode(sequence)) return `Morse tree. Path ${path}. This is not a letter.`;
  const options = next.map((node) => `${node.path.at(-1)} for ${node.letter ?? "more"}`).join("; ");
  return `Morse tree. Path ${path}. Next: ${options}.`;
}

/**
 * The Morse tree. Root at the top; a dot goes left (a short dotted branch) and a dash goes
 * right (a dashed branch), and a quiet caption in the top-left corner says so, where no edge
 * crosses it. Positions come from `layoutTree`, so no two nodes overlap at any width. The tree
 * spans the whole width of its column, and the deep level (digits and punctuation) is drawn
 * below the base levels only while the path needs it.
 *
 * The current path is thicker and lit in the signal colour, the current node is filled, and
 * the two possible next letters get a signal outline. A slot that holds no letter is drawn
 * as a faint tick, not a node. A path that matches no code is drawn dashed and marked with
 * text, so colour is never the only cue.
 *
 * Switch path: none. The tree is information only and has no scan target.
 */
export function MorseTree({ sequence }: MorseTreeProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapRef, FALLBACK_WIDTH);
  const layout = useMemo(() => layoutTree(width, sequence), [width, sequence]);

  const lit = new Set(litPath(sequence).map(pathKey));
  const next = nextNodes(sequence);
  const nextKeys = new Set(next.map((n) => n.key));
  const currentKey = pathKey(sequence);
  const unmatched = !isPrefixOfAnyCode(sequence);
  const byKey = new Map(layout.nodes.map((n) => [n.key, n] as const));

  const hasLetter = (node: LayoutNode) => node.letter !== undefined;
  const isShown = (node: LayoutNode) =>
    node.level === 0 || hasLetter(node) || lit.has(node.key) || nextKeys.has(node.key);

  return (
    <div ref={wrapRef} className="morse-tree-wrap">
      <svg
        className="morse-tree"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label={describe(sequence, next)}
        data-testid="morse-tree"
        data-unmatched={unmatched ? "true" : "false"}
        preserveAspectRatio="xMidYMin meet"
      >
        <defs>
          {/* userSpaceOnUse: a straight edge has no box height, so a box-relative region is empty. */}
          <filter
            id="lamp-glow-filter"
            filterUnits="userSpaceOnUse"
            x={0}
            y={0}
            width={layout.width}
            height={layout.height}
          >
            <feGaussianBlur stdDeviation={LAMP_GLOW_BLUR} />
          </filter>
        </defs>
        <g className="tree-glows" aria-hidden="true" data-testid="tree-glows">
          {layout.nodes.filter(isShown).map((node) => {
            if (!lit.has(node.key)) return null;
            const parent = byKey.get(node.parentKey ?? "");
            return (
              <g key={`glow-${node.key || "root"}`}>
                {parent ? (
                  <line
                    x1={parent.cx}
                    y1={parent.cy}
                    x2={node.cx}
                    y2={node.cy}
                    className="tree-glows__edge"
                    strokeWidth={LIT_STROKE + 2}
                  />
                ) : null}
                <circle cx={node.cx} cy={node.cy} r={node.r} className="tree-glows__node" />
              </g>
            );
          })}
        </g>
        <g>
          {layout.nodes
            .filter((node) => node.parentKey !== null)
            .map((node) => {
              const parent = byKey.get(node.parentKey ?? "");
              if (!parent) return null;
              const isLit = lit.has(node.key);
              if (!isShown(node)) {
                // An unused slot: a short faint tick towards where the node would be.
                const dx = node.cx - parent.cx;
                const dy = node.cy - parent.cy;
                const length = Math.hypot(dx, dy) || 1;
                const reach = Math.min(length * 0.35, node.r * 1.4);
                return (
                  <line
                    key={`tick-${node.key}`}
                    x1={node.cx - (dx / length) * reach}
                    y1={node.cy - (dy / length) * reach}
                    x2={node.cx - (dx / length) * (reach * 0.2)}
                    y2={node.cy - (dy / length) * (reach * 0.2)}
                    className="tree-tick"
                    strokeWidth={UNLIT_STROKE}
                    data-tick={node.key}
                  />
                );
              }
              return (
                <line
                  key={`edge-${node.key}`}
                  x1={parent.cx}
                  y1={parent.cy}
                  x2={node.cx}
                  y2={node.cy}
                  className={[
                    "tree-edge",
                    node.element === "dash" ? "tree-edge--dash" : "tree-edge--dot",
                    isLit ? "is-lit" : "",
                    isLit && unmatched ? "is-unmatched" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  strokeWidth={isLit ? LIT_STROKE : UNLIT_STROKE}
                  data-edge={node.key}
                  data-lit={isLit ? "true" : "false"}
                />
              );
            })}
        </g>
        <text
          className="tree-legend"
          x={layout.legend.x}
          y={layout.legend.y}
          fontSize={layout.legend.fontSize}
          textAnchor="start"
          dominantBaseline="central"
          data-testid="tree-legend"
        >
          {"dot \u2190\u00a0 \u2192 dash"}
        </text>
        <g>
          {layout.nodes.filter(isShown).map((node) => {
            const isLit = lit.has(node.key);
            const isNext = nextKeys.has(node.key);
            const isCurrent = node.key === currentKey;
            const letter = hasLetter(node);
            const r = letter || node.level === 0 ? node.r : node.r * 0.6;
            const classes = [
              "tree-node",
              isLit ? "is-lit" : "",
              isCurrent ? "is-current" : "",
              isNext ? "is-next" : "",
              letter ? "has-letter" : "",
              node.deep ? "is-deep" : "",
            ]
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
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={r}
                  strokeWidth={isNext ? NEXT_STROKE : isLit ? NEXT_STROKE : NODE_STROKE}
                />
                {letter ? (
                  <text
                    x={node.cx}
                    y={node.cy}
                    fontSize={node.fontSize}
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {node.letter}
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
        {unmatched ? (
          <text
            className="tree-unmatched"
            x={layout.width - 14}
            y={layout.nodes[0]?.cy ?? 12}
            fontSize={11}
            textAnchor="end"
            dominantBaseline="central"
          >
            × not a letter
          </text>
        ) : null}
      </svg>
    </div>
  );
}

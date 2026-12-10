import { useId } from "react";
import { cx } from "./ui";
import { CHART_FONT } from "../lib/lettering";
import { star, trailGradient } from "./ChartDrawing";

export interface LegendItem {
  key: string;
  name: string;
  color: string;
}

/**
 * Each repo's key, a short trail ending in its star, beside its full name, its owner quieter, as the
 * shared image draws its legend (src/components/ShareCard.ts): under the chart, centered and wrapping,
 * or with `column` one name per row. On a night sky each key sits in a scrap of it. It lists every
 * repo in the link from the first paint, loaded or not, so it never changes size as they arrive.
 */
export function ChartLegend({
  items,
  ground,
  night = null,
  column = false,
  className,
}: {
  items: LegendItem[];
  /** What the keys are drawn on: the page's colour, or the night sky's. */
  ground: string;
  /** The night sky's colour, to set each key in, or null on the page. */
  night?: string | null;
  column?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <ul
      aria-label="Legend"
      className={cx(
        "flex gap-x-4 gap-y-1 text-[12.5px] leading-5",
        column ? "flex-col" : "flex-wrap justify-center",
        className,
      )}
      style={{ fontFamily: CHART_FONT }}
    >
      {items.map((item, i) => {
        const slash = item.name.indexOf("/");
        return (
          <li key={item.key} className="flex items-center gap-1.5">
            <svg
              width="26"
              height="14"
              viewBox="0 0 26 14"
              aria-hidden
              // Level with Fredoka's lowercase, measured with the optical-spacing skill.
              className="shrink-0 translate-y-[1.1px] overflow-visible"
            >
              <defs>{trailGradient(`${id}-${i}`, 2, 18, item.color, ground, 0.3)}</defs>
              {night && <rect x="-1" y="0" width="28" height="14" rx="7" fill={night} />}
              <path
                d="M2,7H18"
                stroke={`url(#${id}-${i})`}
                strokeWidth={1.6}
                strokeLinecap="round"
                fill="none"
              />
              {star("star", 19, 7, 5, {
                fill: item.color,
                stroke: ground,
                strokeWidth: 1.5,
                paintOrder: "stroke",
              })}
            </svg>
            <span>
              {slash > 0 && <span className="text-ink-3">{item.name.slice(0, slash + 1)}</span>}
              {slash > 0 ? item.name.slice(slash + 1) : item.name}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

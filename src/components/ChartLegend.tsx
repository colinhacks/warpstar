import { useId } from "react";
import { XKCD_FONT } from "../lib/lettering";

export interface LegendItem {
  key: string;
  name: string;
  color: string;
}

/**
 * Under the chart: each repo's line in its color beside its full name, centered and wrapping, as the
 * shared image draws its legend (src/components/ShareCard.ts). It lists every repo in the link from the
 * first paint, loaded or not, so it never changes height as they arrive.
 */
export function ChartLegend({ items }: { items: LegendItem[] }) {
  const sketch = useId();
  return (
    <ul
      aria-label="Legend"
      className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[15px] leading-6 sm:text-[17px]"
      style={{ fontFamily: XKCD_FONT }}
    >
      {items.map((item, i) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <svg
            width="20"
            height="10"
            viewBox="0 0 20 10"
            aria-hidden
            // Centered on the names' lowercase letters, measured with the optical-spacing skill.
            className="shrink-0 translate-y-[0.6px] overflow-visible"
          >
            <defs>
              {/* In the swatch's own units: a flat line's box is zero tall, so a box-relative region holds nothing. */}
              <filter
                id={`${sketch}-${i}`}
                filterUnits="userSpaceOnUse"
                x="-4"
                y="-6"
                width="28"
                height="22"
              >
                <feTurbulence type="fractalNoise" baseFrequency="0.05" result="noise" />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="noise"
                  scale="5"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            <path
              d="M2,5H18"
              filter={`url(#${sketch}-${i})`}
              strokeWidth={4}
              strokeLinecap="round"
              style={{ stroke: item.color, fill: "none" }}
            />
          </svg>
          {item.name}
        </li>
      ))}
    </ul>
  );
}

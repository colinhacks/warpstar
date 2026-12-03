import { useId, useSyncExternalStore } from "react";
import { XKCD_FONT } from "../lib/lettering";
import { STAR } from "./LogoMark";

// The figure eight the rider flies, crossing in the middle; the trail and the rider share it, and
// SMIL runs both on one clock, so the trail ends where the star is.
const LOOP =
  "M120,68 C150,28 210,28 210,68 C210,108 150,108 120,68 C90,28 30,28 30,68 C30,108 90,108 120,68 Z";
const LAP = "2.8s";
const TRAIL = 0.2;

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const subscribe = (listener: () => void) => {
  reducedMotion.addEventListener("change", listener);
  return () => reducedMotion.removeEventListener("change", listener);
};

/**
 * Stands in for the chart while the first repos load: a pink blob riding Kirby's star around a figure
 * eight, drawn in the chart's ink and lettering. Holds still for a visitor who asks for less motion.
 */
export function ChartLoader() {
  const still = useSyncExternalStore(subscribe, () => reducedMotion.matches);
  const starId = `${useId()}-star`;
  const ink = { stroke: "var(--ink)", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <div
      role="status"
      className="flex h-[300px] flex-col items-center justify-center gap-2 lg:h-[486px]"
    >
      <svg viewBox="0 0 240 120" className="w-[240px] overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient
            id={starId}
            x1="20"
            y1="10"
            x2="44"
            y2="54"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#ffe761" />
            <stop offset="1" stopColor="#f2c418" />
          </linearGradient>
        </defs>
        <path
          d={LOOP}
          pathLength={1}
          fill="none"
          stroke="var(--series-3)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${TRAIL} ${1 - TRAIL}`}
          strokeDashoffset={still ? -0.3 : TRAIL}
        >
          {!still && (
            <animate
              attributeName="stroke-dashoffset"
              from={TRAIL}
              to={TRAIL - 1}
              dur={LAP}
              repeatCount="indefinite"
            />
          )}
        </path>
        <g transform={still ? "translate(210,68)" : undefined}>
          {!still && <animateMotion path={LOOP} dur={LAP} repeatCount="indefinite" />}
          <g transform="scale(1.2)">
            <path
              d={STAR}
              transform="scale(0.62) translate(-32.5,-31)"
              fill={`url(#${starId})`}
              strokeWidth="2.6"
              {...ink}
            />
            <g>
              {!still && (
                <animateTransform
                  attributeName="transform"
                  type="translate"
                  values="0 0; 0 -1.6; 0 0"
                  dur="0.7s"
                  repeatCount="indefinite"
                />
              )}
              <path
                d="M-8,-12 Q-11,-9 -11.5,-5 M8,-12 Q11,-9 11.5,-5"
                fill="none"
                strokeWidth="1.6"
                {...ink}
              />
              <ellipse
                cx="0"
                cy="-14.5"
                rx="8.5"
                ry="7.5"
                fill="#ff7ab5"
                strokeWidth="1.6"
                {...ink}
              />
              <circle cx="-2.6" cy="-16" r="1.1" fill="var(--ink)" />
              <circle cx="2.6" cy="-16" r="1.1" fill="var(--ink)" />
              <path d="M-2.2,-12.4 Q0,-10.6 2.2,-12.4" fill="none" strokeWidth="1.2" {...ink} />
            </g>
          </g>
        </g>
      </svg>
      <span className="text-[17px] text-ink-2" style={{ fontFamily: XKCD_FONT }}>
        Counting stars…
      </span>
    </div>
  );
}

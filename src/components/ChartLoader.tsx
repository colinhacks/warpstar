import { XKCD_FONT } from "../lib/lettering";

/**
 * Stands in for the chart while the first repos load: hand-drawn axes and a line that draws itself
 * over and over, lettered like the chart. Holds still for a visitor who asks for less motion.
 */
export function ChartLoader() {
  return (
    <div
      role="status"
      className="flex h-[300px] flex-col items-center justify-center gap-3 lg:h-[486px]"
    >
      <svg viewBox="0 0 120 80" className="w-[132px] overflow-visible" aria-hidden="true">
        <path
          d="M10,4 Q9,40 10.5,70 Q60,71.5 114,70"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14,66 Q30,63 42,58 T66,44 Q78,30 86,27 T110,10"
          pathLength={1}
          fill="none"
          stroke="var(--series-1)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="kirby-draw"
        />
      </svg>
      <span className="text-[17px] text-ink-2" style={{ fontFamily: XKCD_FONT }}>
        Counting stars…
      </span>
    </div>
  );
}

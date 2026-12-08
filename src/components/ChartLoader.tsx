import hop from "./loader-hop.html?raw";

/**
 * Stands in for the chart while the first repos load: Warpstar's logo star hopping out of its tile and
 * landing back in. The drawing is `loader-hop.html`, CSS only and scoped under `.ld-e`, which holds a
 * still frame for a visitor who asks for less motion.
 */
export function ChartLoader() {
  return (
    <div
      role="status"
      // As tall as the chart that replaces it: about square on a phone.
      className="flex aspect-square max-h-[460px] min-h-[320px] items-center justify-center lg:aspect-auto lg:h-[486px] lg:max-h-none"
      // A fixed drawing from this repo, not user input.
      dangerouslySetInnerHTML={{ __html: hop }}
    />
  );
}

import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  chartSize,
  firstAtOrAfter,
  layoutChart,
  labelLeft,
  prepareSeries,
  type ChartSeries,
} from "../lib/chart";
import { cumulative } from "../lib/history";
import { formatDay, formatFull } from "../lib/format";
import { shortNames, spreadLabels } from "../lib/labels";
import { FIGURES_DY, XKCD_FONT } from "../lib/lettering";
import { ChartDrawing, halo, sketchId } from "./ChartDrawing";

export type { ChartSeries };

interface StarChartProps {
  series: ChartSeries[];
  scale: "linear" | "log";
  align: "date" | "age";
  /** Inclusive x range, in UTC days or days since each first star. */
  domain: [number, number];
  zoomed: boolean;
  /** Each repo's name where its line ends. */
  endNames?: boolean;
  onZoom: (from: number, to: number) => void;
  onReset: () => void;
}

let canvas: CanvasRenderingContext2D | null = null;
const textWidth = (text: string, size: number) => {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) {
    return text.length * size * 0.5;
  }
  canvas.font = `${size}px ${XKCD_FONT}`;
  return canvas.measureText(text).width;
};

const COLORS = { ink: "var(--ink)", page: "var(--page)" };

function StarChartImpl({
  series,
  scale,
  align,
  domain,
  zoomed,
  endNames = false,
  onZoom,
  onReset,
}: StarChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const drawingId = useId();
  const [width, setWidth] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [brush, setBrush] = useState<{ from: number; to: number } | null>(null);

  // Measured before the first paint, so the chart never shows a frame without its drawing.
  useLayoutEffect(() => {
    const node = wrapRef.current;
    if (!node) {
      return;
    }
    setWidth(node.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(node);
    // Labels are measured to fit them, so measure again once the handwriting font has loaded.
    void document.fonts.load(`15px ${XKCD_FONT}`).then(() => setFontsReady(true));
    return () => observer.disconnect();
  }, []);

  const prepared = useMemo(() => prepareSeries(series, align), [series, align]);
  const names = useMemo(() => {
    const short = shortNames(series.map((s) => s.label));
    return new Map(series.map((s, i) => [s.id, short[i]]));
  }, [series]);
  const layout = useMemo(() => {
    const { size, height } = chartSize(width);
    void fontsReady; // A dependency only: the font's arrival changes what `textWidth` measures.
    return layoutChart({ series, scale, align, domain, zoomed }, prepared, {
      width,
      height,
      size,
      measure: textWidth,
      endNames,
    });
  }, [series, scale, align, domain, zoomed, endNames, prepared, width, fontsReady]);
  const { height, size, margin, innerW, innerH, x, yOf, x0, x1 } = layout;

  const plotX = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(innerW, Math.max(0, event.clientX - rect.left - margin.left));
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    // A finger reads the day it touches, and the readout stays when it lifts.
    if (event.pointerType === "touch") {
      setHoverX(Math.min(x1, Math.max(x0, Math.round(x.invert(plotX(event))))));
      return;
    }
    if (event.pointerType !== "mouse" || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const px = plotX(event);
    setBrush({ from: px, to: px });
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const px = plotX(event);
    if (brush) {
      setBrush({ ...brush, to: px });
      setHoverX(null);
      return;
    }
    setHoverX(Math.min(x1, Math.max(x0, Math.round(x.invert(px)))));
  };

  const handlePointerUp = () => {
    if (brush && Math.abs(brush.to - brush.from) >= 8) {
      const from = Math.round(x.invert(Math.min(brush.from, brush.to)));
      const to = Math.round(x.invert(Math.max(brush.from, brush.to)));
      if (to > from) {
        onZoom(from, to);
      }
    }
    setBrush(null);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const dir = event.key === "ArrowRight" ? 1 : -1;
      const step = event.shiftKey ? 30 : 1;
      setHoverX((current) =>
        Math.min(x1, Math.max(x0, (current ?? (dir > 0 ? x0 : x1)) + dir * step)),
      );
    } else if (event.key === "Escape") {
      setHoverX(null);
    }
  };

  const hover = useMemo(() => {
    if (hoverX === null || innerW <= 0) {
      return null;
    }
    const rows = prepared
      .map((s) => {
        const i = firstAtOrAfter(s.points, hoverX);
        const p = s.points[i];
        return p && p.x === hoverX ? { s, value: p.y } : null;
      })
      .filter((row) => row !== null)
      .sort((a, b) => b.value - a.value);
    const title =
      align === "age"
        ? hoverX === 0
          ? "Day of the first star"
          : `Day ${formatFull(hoverX)}`
        : formatDay(hoverX);
    return { rows, px: x(hoverX), title };
  }, [hoverX, prepared, x, align, innerW]);

  // Each value is written beside its dot, on the side of the line with room for it.
  const readout = useMemo(() => {
    if (!hover || hover.rows.length === 0) {
      return null;
    }
    // With more than one repo, and no names at the lines' ends, each value says whose it is.
    const texts = hover.rows.map(({ s, value }) =>
      series.length > 1 && !endNames
        ? `${names.get(s.id)} ${formatFull(value)}`
        : formatFull(value),
    );
    const widest = Math.max(...texts.map((t) => textWidth(t, size.value)));
    const left = hover.px + 12 + widest > innerW;
    const ys = spreadLabels(
      hover.rows.map(({ value }) => yOf(value)),
      size.value + 4,
      size.value,
      innerH - 4,
    );
    const date = textWidth(hover.title, size.tick) + 16;
    return {
      values: hover.rows.map(({ s }, i) => ({
        id: s.id,
        color: s.color,
        text: texts[i],
        y: ys[i],
      })),
      x: left ? hover.px - 12 : hover.px + 12,
      anchor: left ? ("end" as const) : ("start" as const),
      date: { w: date, x: Math.min(innerW - date / 2, Math.max(date / 2, hover.px)) },
    };
  }, [hover, innerW, innerH, yOf, size, series.length, endNames, names]);

  // While a date is written on the axis, the ticks it would cover give way to it whole.
  const visibleTicks = layout.xTicks.filter((t) => {
    if (!readout) {
      return true;
    }
    const px = x(t.x);
    const w = textWidth(t.label, size.tick);
    const left = labelLeft(px, w, t.anchor);
    return (
      left + w < readout.date.x - readout.date.w / 2 || left > readout.date.x + readout.date.w / 2
    );
  });

  const summary = series
    .map((s) => `${s.label}: ${formatFull(cumulative(s.history.daily).at(-1) ?? 0)} stars`)
    .join(", ");

  return (
    // Fills the chart's box (`.chart-frame`), which is `height` tall.
    <div ref={wrapRef} className="relative h-full select-none">
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Star history chart. ${summary}. Use the arrow keys to read values.`}
          tabIndex={0}
          className="block cursor-crosshair touch-pan-y outline-none"
          style={{ fontFamily: XKCD_FONT }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={(event) => event.pointerType === "mouse" && !brush && setHoverX(null)}
          onDoubleClick={() => zoomed && onReset()}
          onKeyDown={handleKeyDown}
          onBlur={() => setHoverX(null)}
        >
          <ChartDrawing id={drawingId} layout={layout} colors={COLORS} xTicks={visibleTicks}>
            {brush && (
              <rect
                x={Math.min(brush.from, brush.to)}
                width={Math.abs(brush.to - brush.from)}
                height={innerH}
                style={{ fill: "var(--ink)" }}
                opacity={0.07}
              />
            )}
            {hover && (
              <g pointerEvents="none">
                <line
                  x1={hover.px}
                  x2={hover.px}
                  y1={0}
                  y2={innerH}
                  strokeWidth={2}
                  strokeDasharray="6 6"
                  filter={`url(#${sketchId(drawingId)})`}
                  style={{ stroke: "var(--ink-3)" }}
                />
                {hover.rows.map(({ s, value }) => (
                  <circle
                    key={s.id}
                    cx={hover.px}
                    cy={yOf(value)}
                    r={5}
                    strokeWidth={2.5}
                    style={{ fill: s.color, stroke: "var(--page)" }}
                  />
                ))}
                {readout && (
                  <>
                    {readout.values.map((v) => (
                      <text
                        key={v.id}
                        x={readout.x}
                        y={v.y}
                        dy={FIGURES_DY}
                        textAnchor={readout.anchor}
                        fontSize={size.value}
                        style={{ ...halo(COLORS.page), fill: v.color }}
                      >
                        {v.text}
                      </text>
                    ))}
                    <g transform={`translate(${readout.date.x},${innerH + 24})`}>
                      <rect
                        x={-readout.date.w / 2}
                        y={-size.tick}
                        width={readout.date.w}
                        height={size.tick + 8}
                        style={{ fill: "var(--page)" }}
                      />
                      <text textAnchor="middle" fontSize={size.tick} style={{ fill: COLORS.ink }}>
                        {hover.title}
                      </text>
                    </g>
                  </>
                )}
              </g>
            )}
          </ChartDrawing>
        </svg>
      )}
    </div>
  );
}

export const StarChart = memo(StarChartImpl);

import { scaleLinear, scaleLog, scaleUtc } from "d3-scale";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from "react";
import { DAY_MS, type StarHistory } from "../lib/github";
import { cumulative, logTicks } from "../lib/history";
import { formatDay, formatFull, formatTicks } from "../lib/format";
import { shortNames, spreadLabels } from "../lib/labels";
import { XKCD_FONT } from "../lib/lettering";

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  history: StarHistory;
}

interface StarChartProps {
  series: ChartSeries[];
  scale: "linear" | "log";
  align: "date" | "age";
  /** Inclusive x range, in UTC days or days since each first star. */
  domain: [number, number];
  zoomed: boolean;
  onZoom: (from: number, to: number) => void;
  onReset: () => void;
  svgRef?: Ref<SVGSVGElement>;
}

interface Point {
  x: number;
  y: number;
}

/** Lettering sizes, a step smaller on a phone. */
const LARGE = { tick: 15, label: 17, value: 15 };
const SMALL = { tick: 13, label: 15, value: 13 };

let canvas: CanvasRenderingContext2D | null = null;
const textWidth = (text: string, size: number) => {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) {
    return text.length * size * 0.5;
  }
  canvas.font = `${size}px ${XKCD_FONT}`;
  return canvas.measureText(text).width;
};

const firstAtOrAfter = (points: Point[], x: number) => {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid] as Point).x < x) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
};

const yearTick = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "UTC" });
const monthTick = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const dayTick = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Years on January 1, month names on the 1st, and "Mar 4" on any other day. */
const dateTick = (date: Date) =>
  (date.getUTCDate() > 1 ? dayTick : date.getUTCMonth() > 0 ? monthTick : yearTick).format(date);

/** Ticks for days since the first star: days, then weeks, months and years. */
const ageTicks = (from: number, to: number, count: number) => {
  const steps: Array<[number, (n: number) => string]> = [
    [1, (n) => `Day ${n}`],
    [7, (n) => `Week ${n / 7}`],
    [14, (n) => `Week ${n / 7}`],
    [30.44, (n) => `${Math.round(n / 30.44)} mo`],
    [91.31, (n) => `${Math.round(n / 30.44)} mo`],
    [182.62, (n) => `${Math.round(n / 30.44)} mo`],
    [365.25, (n) => `${Math.round(n / 365.25)} yr`],
    [730.5, (n) => `${Math.round(n / 365.25)} yr`],
    [1826.25, (n) => `${Math.round(n / 365.25)} yr`],
  ];
  const [step, label] = steps.find(([size]) => (to - from) / size <= count) ?? steps.at(-1)!;
  const ticks: Array<{ x: number; label: string }> = [];
  for (let k = Math.ceil(from / step); k * step <= to; k++) {
    const x = Math.round(k * step);
    ticks.push({ x, label: x === 0 ? "First star" : label(x) });
  }
  return ticks;
};

/** The hand-drawn wobble from chart.xkcd: noise displaces every stroke a few pixels. */
function Sketch({ id, width, height }: { id: string; width: number; height: number }) {
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      x={-20}
      y={-20}
      width={width + 40}
      height={height + 40}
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
  );
}

function StarChartImpl({
  series,
  scale,
  align,
  domain,
  zoomed,
  onZoom,
  onReset,
  svgRef,
}: StarChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [, setFontsReady] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [brush, setBrush] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(node);
    // Labels are measured to fit them, so measure again once the handwriting font has loaded.
    void document.fonts.load(`15px ${XKCD_FONT}`).then(() => setFontsReady(true));
    return () => observer.disconnect();
  }, []);

  const narrow = width < 560;
  const size = narrow ? SMALL : LARGE;
  const height = narrow ? Math.max(300, width * 0.8) : Math.min(500, width * 0.62);
  const filterId = "kirby-sketch";

  const prepared = useMemo(
    () =>
      series.map((s) => {
        const offset = align === "age" ? s.history.start : 0;
        const totals = cumulative(s.history.daily);
        return {
          ...s,
          offset,
          points: totals.map((y, i) => ({ x: s.history.start + i - offset, y })),
        };
      }),
    [series, align],
  );

  const [x0, x1] = domain[1] > domain[0] ? domain : [domain[0] - 1, domain[1] + 1];

  const yAxis = useMemo(() => {
    let lo = Infinity;
    let hi = 0;
    for (const s of prepared) {
      const start = Math.max(0, firstAtOrAfter(s.points, x0) - 1);
      const end = Math.min(s.points.length, firstAtOrAfter(s.points, x1 + 1e-9) + 1);
      for (let i = start; i < end; i++) {
        const p = s.points[i] as Point;
        if (p.x >= x0 && p.x <= x1) {
          lo = Math.min(lo, p.y);
          hi = Math.max(hi, p.y);
        }
      }
    }
    if (!Number.isFinite(lo)) {
      lo = 0;
    }
    if (scale === "log") {
      const d = [Math.max(1, lo / 1.2), Math.max(10, hi * 1.15)] as const;
      return { y: scaleLog().domain(d), ticks: logTicks(d[0], d[1]) };
    }
    const floor = zoomed ? lo : 0;
    const y = scaleLinear()
      .domain([floor, Math.max(floor + 5, hi)])
      .nice(5);
    return { y, ticks: y.ticks(5) };
  }, [prepared, x0, x1, scale, zoomed]);

  const yTickText = formatTicks(yAxis.ticks);
  const names = useMemo(() => shortNames(series.map((s) => s.label)), [series]);
  const margin = {
    top: 16,
    // Room for each repo's name where its line ends.
    right: 14 + Math.max(0, ...names.map((n) => textWidth(n, size.label))),
    bottom: 36,
    left: 16 + Math.max(...yTickText.map((t) => textWidth(t, size.tick))),
  };
  const innerW = Math.max(0, width - margin.left - margin.right);
  const innerH = Math.max(0, height - margin.top - margin.bottom);

  const x = useMemo(() => scaleLinear().domain([x0, x1]).range([0, innerW]), [x0, x1, innerW]);
  const yOf = useMemo(() => {
    const y = yAxis.y.copy().range([innerH, 0]);
    const floor = scale === "log" ? 1 : 0;
    return (value: number) => y(Math.max(floor, value));
  }, [yAxis, innerH, scale]);

  const xTicks = useMemo(() => {
    const count = Math.max(2, Math.floor(innerW / 110));
    if (align === "age") {
      return ageTicks(x0, x1, count);
    }
    return scaleUtc()
      .domain([new Date(x0 * DAY_MS), new Date(x1 * DAY_MS)])
      .ticks(count)
      .filter((d) => d.getTime() % DAY_MS === 0)
      .map((d) => ({ x: Math.round(d.getTime() / DAY_MS), label: dateTick(d) }));
  }, [align, x0, x1, innerW]);

  // One point per day, thinned only where days are closer together than half a pixel.
  const paths = useMemo(() => {
    if (innerW <= 0) {
      return [];
    }
    return prepared.map((s) => {
      const start = Math.max(0, firstAtOrAfter(s.points, x0) - 1);
      const end = Math.min(s.points.length, firstAtOrAfter(s.points, x1 + 1e-9) + 1);
      let d = "";
      let lastPx = -Infinity;
      let tip: { x: number; y: number } | null = null;
      for (let i = start; i < end; i++) {
        const p = s.points[i] as Point;
        const px = x(p.x);
        if (p.x <= x1) {
          tip = { x: Math.max(0, px), y: yOf(p.y) };
        }
        if (px - lastPx < 0.5 && i !== end - 1) {
          continue;
        }
        d += `${d ? "L" : "M"}${px.toFixed(1)},${yOf(p.y).toFixed(1)}`;
        lastPx = px;
      }
      return { id: s.id, color: s.color, d, tip };
    });
  }, [prepared, x, yOf, x0, x1, innerW]);

  // Each repo's name at the end of its line. Names that end together at the right edge are
  // spread apart so they never overlap.
  const endLabels = useMemo(() => {
    const edge = paths.flatMap((p, i) => (p.tip && p.tip.x >= innerW - 40 ? [i] : []));
    const spread = spreadLabels(
      edge.map((i) => paths[i]!.tip!.y),
      size.label + 3,
      0,
      innerH,
    );
    const placed = new Map(edge.map((i, k) => [i, spread[k] as number]));
    return paths.flatMap((p, i) =>
      p.tip
        ? [
            {
              id: p.id,
              color: p.color,
              name: names[i] ?? "",
              x: p.tip.x + 8,
              y: placed.get(i) ?? p.tip.y,
            },
          ]
        : [],
    );
  }, [paths, names, innerW, innerH, size]);

  const plotX = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(innerW, Math.max(0, event.clientX - rect.left - margin.left));
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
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
    const texts = hover.rows.map(({ value }) => formatFull(value));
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
  }, [hover, innerW, innerH, yOf, size]);

  const tickAnchor = (px: number) => (px > innerW - 30 ? "end" : px < 30 ? "start" : "middle");
  // While a date is written on the axis, the ticks it would cover give way to it whole.
  const visibleTicks = xTicks.filter((t) => {
    if (!readout) {
      return true;
    }
    const px = x(t.x);
    const w = textWidth(t.label, size.tick);
    const anchor = tickAnchor(px);
    const left = anchor === "end" ? px - w : anchor === "start" ? px : px - w / 2;
    return (
      left + w < readout.date.x - readout.date.w / 2 || left > readout.date.x + readout.date.w / 2
    );
  });

  const summary = series
    .map((s) => `${s.label}: ${formatFull(cumulative(s.history.daily).at(-1) ?? 0)} stars`)
    .join(", ");

  const ink = { stroke: "var(--ink)" };
  const text = { fill: "var(--ink)" };
  // A ring of page colour behind lettering that sits on the lines.
  const halo = {
    stroke: "var(--page)",
    strokeWidth: 5,
    strokeLinejoin: "round" as const,
    paintOrder: "stroke",
  };

  return (
    <div ref={wrapRef} className="relative select-none" style={{ height: width ? height : 420 }}>
      {width > 0 && (
        <svg
          ref={svgRef}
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
          onPointerLeave={() => !brush && setHoverX(null)}
          onDoubleClick={() => zoomed && onReset()}
          onKeyDown={handleKeyDown}
          onBlur={() => setHoverX(null)}
        >
          <defs>
            <Sketch id={filterId} width={width} height={height} />
            <clipPath id="kirby-plot">
              <rect x={-4} y={-margin.top} width={innerW + 8} height={innerH + margin.top + 4} />
            </clipPath>
          </defs>
          <rect width={width} height={height} style={{ fill: "var(--page)" }} />
          <g transform={`translate(${margin.left},${margin.top})`}>
            <g filter={`url(#${filterId})`} fill="none" strokeWidth={3} strokeLinecap="round">
              <path d={`M0,-6V${innerH}H${innerW + 6}`} style={ink} />
            </g>
            {yAxis.ticks.map((t, i) => (
              <text
                key={t}
                x={-12}
                y={yOf(t)}
                dy="0.35em"
                textAnchor="end"
                fontSize={size.tick}
                style={text}
              >
                {yTickText[i]}
              </text>
            ))}
            {visibleTicks.map((t) => (
              <text
                key={t.x}
                x={x(t.x)}
                y={innerH + 24}
                textAnchor={tickAnchor(x(t.x))}
                fontSize={size.tick}
                style={text}
              >
                {t.label}
              </text>
            ))}
            <g clipPath="url(#kirby-plot)">
              <g
                filter={`url(#${filterId})`}
                fill="none"
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                {paths.map((p) => (
                  <path key={p.id} d={p.d} style={{ stroke: p.color }} />
                ))}
              </g>
            </g>
            {endLabels.map((l) => (
              <text
                key={l.id}
                x={l.x}
                y={l.y}
                dy="0.35em"
                fontSize={size.label}
                style={{ ...halo, fill: l.color }}
              >
                {l.name}
              </text>
            ))}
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
                  filter={`url(#${filterId})`}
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
                        dy="0.35em"
                        textAnchor={readout.anchor}
                        fontSize={size.value}
                        style={{ ...halo, fill: v.color }}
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
                      <text textAnchor="middle" fontSize={size.tick} style={text}>
                        {hover.title}
                      </text>
                    </g>
                  </>
                )}
              </g>
            )}
          </g>
        </svg>
      )}
    </div>
  );
}

export const StarChart = memo(StarChartImpl);

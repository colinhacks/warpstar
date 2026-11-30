import { scaleLinear, scaleLog, scaleUtc } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { DAY_MS, type StarHistory } from "../lib/github";
import {
  bucketAt,
  bucketize,
  cumulative,
  lastDay,
  logTicks,
  type Forecast,
  type Interval,
} from "../lib/history";
import { formatDay, formatFull, formatTicks } from "../lib/format";

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  history: StarHistory;
  forecast: Forecast | null;
}

interface StarChartProps {
  series: ChartSeries[];
  metric: "total" | "new";
  scale: "linear" | "log";
  align: "date" | "age";
  interval: Interval;
  /** Inclusive x range, in UTC days or days since the first star. */
  domain: [number, number];
  zoomed: boolean;
  height: number;
  onZoom: (from: number, to: number) => void;
  onReset: () => void;
  svgRef?: React.Ref<SVGSVGElement>;
}

interface Point {
  x: number;
  y: number;
  /** Stars gained on that day, or in that bucket. */
  gain: number;
  partial?: boolean;
  end?: number;
}

interface Prepared extends ChartSeries {
  points: Point[];
  offset: number;
}

const MARGIN = { top: 16, right: 16, bottom: 30 };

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

/** The points inside [from, to], plus one on each side so lines run to the plot's edges. */
const visible = (points: Point[], from: number, to: number) => {
  const start = Math.max(0, firstAtOrAfter(points, from) - 1);
  const end = Math.min(points.length, firstAtOrAfter(points, to + 1e-9) + 1);
  return points.slice(start, end);
};

const pointAt = (points: Point[], x: number) => {
  const i = firstAtOrAfter(points, x);
  const point = points[i];
  return point && point.x === x ? point : null;
};

const tickFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const yearTick = tickFormat({ year: "numeric" });
const monthTick = tickFormat({ month: "short" });
const dayTick = tickFormat({ month: "short", day: "numeric" });

/** Years on January 1, month names on the 1st, and "Mar 4" on any other day. */
const dateTick = (date: Date) =>
  (date.getUTCDate() > 1 ? dayTick : date.getUTCMonth() > 0 ? monthTick : yearTick).format(date);

/** Ticks for days since the first star: days, then months, then years. */
const ageTicks = (from: number, to: number, count: number) => {
  const span = to - from;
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
  const [step, label] = steps.find(([size]) => span / size <= count) ?? steps.at(-1)!;
  const ticks: Array<{ x: number; label: string }> = [];
  for (let k = Math.ceil(from / step); k * step <= to; k++) {
    const x = Math.round(k * step);
    ticks.push({ x, label: x === 0 ? "First star" : label(x) });
  }
  return ticks;
};

const hoverLabel = (x: number, interval: Interval, align: "date" | "age", metric: string) => {
  if (align === "age") {
    if (metric === "total" || interval === "day") {
      return x === 0 ? "Day of first star" : `Day ${x}`;
    }
    return interval === "week" ? `Week ${x / 7 + 1}` : `Month ${x / 30 + 1}`;
  }
  if (metric === "total" || interval === "day") {
    return formatDay(x, "weekday");
  }
  return interval === "week" ? `Week of ${formatDay(x)}` : formatDay(x, "month");
};

function StarChartImpl({
  series,
  metric,
  scale,
  align,
  interval,
  domain,
  zoomed,
  height,
  onZoom,
  onReset,
  svgRef,
}: StarChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [brush, setBrush] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const prepared: Prepared[] = useMemo(
    () =>
      series.map((s) => {
        const offset = align === "age" ? s.history.start : 0;
        if (metric === "total") {
          const totals = cumulative(s.history.daily);
          return {
            ...s,
            offset,
            points: totals.map((y, i) => ({
              x: s.history.start + i - offset,
              y,
              gain: s.history.daily[i] ?? 0,
            })),
          };
        }
        return {
          ...s,
          offset,
          points: bucketize(s.history, interval, align).map((b) => ({
            x: b.x,
            end: b.end,
            y: b.value,
            gain: b.value,
            partial: b.partial,
          })),
        };
      }),
    [series, metric, interval, align],
  );

  const bars = metric === "new" && prepared.length === 1;

  // Bars and buckets cover whole intervals, so widen the domain to the buckets' edges.
  const [x0, x1] = useMemo((): [number, number] => {
    if (metric === "total") {
      return domain[1] > domain[0] ? domain : [domain[0] - 1, domain[1] + 1];
    }
    return [bucketAt(domain[0], interval, align)[0], bucketAt(domain[1], interval, align)[1]];
  }, [metric, domain, interval, align]);

  const yLabels = useMemo(() => {
    let lo = Infinity;
    let hi = 0;
    for (const s of prepared) {
      for (const p of visible(s.points, x0, x1)) {
        if (p.x >= x0 && p.x <= x1) {
          lo = Math.min(lo, p.y);
          hi = Math.max(hi, p.y);
        }
      }
      if (metric === "total" && s.forecast) {
        const fx = s.forecast.to.day - s.offset;
        if (fx <= x1 + 1) {
          hi = Math.max(hi, s.forecast.to.value);
        }
      }
    }
    if (!Number.isFinite(lo)) {
      lo = 0;
    }
    if (metric === "total" && scale === "log") {
      // A tight range: niced log domains snap to whole decades and squash the lines.
      const domain = [Math.max(1, lo / 1.2), Math.max(10, hi * 1.15)] as const;
      return { y: scaleLog().domain(domain), ticks: logTicks(domain[0], domain[1]) };
    }
    const floor = metric === "total" && zoomed ? lo : 0;
    const y = scaleLinear()
      .domain([floor, Math.max(floor + 5, hi)])
      .nice(5);
    return { y, ticks: y.ticks(5) };
  }, [prepared, x0, x1, metric, scale, zoomed]);

  const yTickText = formatTicks(yLabels.ticks);
  const left = Math.max(28, Math.max(...yTickText.map((t) => t.length)) * 7 + 14);
  const innerW = Math.max(0, width - left - MARGIN.right);
  const innerH = Math.max(0, height - MARGIN.top - MARGIN.bottom);

  const x = useMemo(() => scaleLinear().domain([x0, x1]).range([0, innerW]), [x0, x1, innerW]);
  const y = useMemo(() => yLabels.y.copy().range([innerH, 0]), [yLabels, innerH]);

  const xTicks = useMemo(() => {
    const count = Math.max(2, Math.floor(innerW / 90));
    if (align === "age") {
      return ageTicks(x0, x1, count).map((t) => ({ ...t, px: x(t.x) }));
    }
    const time = scaleUtc().domain([new Date(x0 * DAY_MS), new Date(x1 * DAY_MS)]);
    return time
      .ticks(count)
      .filter((d) => d.getTime() % DAY_MS === 0)
      .map((d) => {
        const day = Math.round(d.getTime() / DAY_MS);
        return { x: day, label: dateTick(d), px: x(day) };
      });
  }, [align, x0, x1, x, innerW]);

  // Room for the end dots, which straddle the right edge unless the lines run past it.
  const clipRight = prepared.every((s) => (s.points.at(-1)?.x ?? 0) <= x1) ? 7 : 1;
  const today = Math.max(...series.map((s) => lastDay(s.history)));

  // The static layer: everything except the hover readout, so pointer moves don't rebuild paths.
  const plot = useMemo(() => {
    if (innerW <= 0) {
      return null;
    }
    const lineGen = line<Point>()
      .x((p) => x(metric === "total" ? p.x : (p.x + (p.end ?? p.x + 1)) / 2))
      .y((p) => y(Math.max(scale === "log" && metric === "total" ? 1 : 0, p.y)));
    if (metric === "new") {
      lineGen.curve(curveMonotoneX);
    }

    return prepared.map((s) => {
      const pts = visible(s.points, x0, x1);
      if (pts.length === 0) {
        return null;
      }
      if (bars) {
        return (
          <g key={s.id} style={{ fill: s.color }}>
            {pts.map((p) => {
              const px0 = x(p.x);
              const px1 = x(p.end ?? p.x + 1);
              const slot = px1 - px0;
              const gap = slot >= 6 ? 2 : slot >= 3 ? 1 : 0;
              const w = Math.min(24, Math.max(0.5, slot - gap));
              const cx = (px0 + px1) / 2;
              const top = y(p.y);
              const h = innerH - top;
              if (h <= 0) {
                return null;
              }
              const r = Math.min(4, w / 2, h);
              const bx = cx - w / 2;
              return (
                <path
                  key={p.x}
                  opacity={p.partial ? 0.55 : 1}
                  d={`M${bx},${innerH}V${top + r}Q${bx},${top} ${bx + r},${top}H${bx + w - r}Q${bx + w},${top} ${bx + w},${top + r}V${innerH}Z`}
                />
              );
            })}
          </g>
        );
      }

      const showArea = prepared.length === 1;
      const areaGen = area<Point>()
        .x((p) => x(p.x))
        .y0(innerH)
        .y1((p) => y(Math.max(scale === "log" ? 1 : 0, p.y)));
      if (metric === "new") {
        areaGen.x((p) => x((p.x + (p.end ?? p.x + 1)) / 2)).curve(curveMonotoneX);
      }
      const forecast =
        metric === "total" && s.forecast
          ? {
              x1: x(s.forecast.from.day - s.offset),
              y1: y(Math.max(1, s.forecast.from.value)),
              x2: x(s.forecast.to.day - s.offset),
              y2: y(Math.max(1, s.forecast.to.value)),
            }
          : null;
      const lastPoint = s.points.at(-1);
      const endVisible = metric === "total" && lastPoint && lastPoint.x <= x1 && lastPoint.x >= x0;

      return (
        <g key={s.id}>
          {showArea && <path d={areaGen(pts) ?? ""} style={{ fill: s.color }} opacity={0.1} />}
          <path
            d={lineGen(pts) ?? ""}
            fill="none"
            style={{ stroke: s.color }}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {forecast && (
            <line
              {...forecast}
              style={{ stroke: s.color }}
              strokeWidth={2}
              strokeDasharray="2 5"
              strokeLinecap="round"
            />
          )}
          {endVisible && lastPoint && !forecast && (
            <circle
              cx={x(lastPoint.x)}
              cy={y(Math.max(scale === "log" ? 1 : 0, lastPoint.y))}
              r={4}
              style={{ fill: s.color, stroke: "var(--surface)" }}
              strokeWidth={2}
            />
          )}
        </g>
      );
    });
  }, [prepared, x, y, x0, x1, innerW, innerH, metric, scale, bars]);

  const snap = useCallback(
    (px: number) => {
      const raw = x.invert(px);
      if (metric === "total") {
        return Math.round(raw);
      }
      return bucketAt(Math.floor(raw), interval, align)[0];
    },
    [x, metric, interval, align],
  );

  const plotX = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(innerW, Math.max(0, event.clientX - rect.left - left));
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
    const snapped = snap(px);
    setHoverX(Math.min(x1, Math.max(x0, snapped)));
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
    const step = (dir: number) => {
      const current = hoverX ?? (dir > 0 ? x0 : x1);
      if (metric === "total") {
        return current + dir;
      }
      return dir > 0
        ? bucketAt(current, interval, align)[1]
        : bucketAt(bucketAt(current, interval, align)[0] - 1, interval, align)[0];
    };
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setHoverX(Math.min(x1, Math.max(x0, step(event.key === "ArrowRight" ? 1 : -1))));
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
        const point = pointAt(s.points, hoverX);
        if (point) {
          return { s, value: point.y, gain: point.gain, partial: point.partial, forecast: false };
        }
        const f = s.forecast;
        const fx0 = f ? f.from.day - s.offset : 0;
        const fx1 = f ? f.to.day - s.offset : 0;
        if (metric === "total" && f && hoverX > fx0 && hoverX <= fx1) {
          const value = f.from.value + ((hoverX - fx0) / (fx1 - fx0)) * (f.to.value - f.from.value);
          return { s, value: Math.round(value), gain: 0, partial: false, forecast: true };
        }
        return null;
      })
      .filter((row) => row !== null)
      .sort((a, b) => b.value - a.value);
    const [b0, b1] = metric === "total" ? [hoverX, hoverX] : bucketAt(hoverX, interval, align);
    const px = metric === "total" ? x(hoverX) : x((b0 + b1) / 2);
    const band = metric === "total" ? null : { x: x(b0), width: x(b1) - x(b0) };
    return { rows, px, band, label: hoverLabel(hoverX, interval, align, metric) };
  }, [hoverX, prepared, metric, x, interval, align, innerW]);

  const tooltipWidth = 220;
  const tooltipLeft =
    hover && hover.px + left + 16 + tooltipWidth > width
      ? hover.px + left - 16 - tooltipWidth
      : (hover?.px ?? 0) + left + 16;

  const summary = series
    .map((s) => `${s.label}: ${formatFull(cumulative(s.history.daily).at(-1) ?? 0)} stars`)
    .join(", ");

  return (
    <div ref={wrapRef} className="relative select-none" style={{ height }}>
      {width > 0 && (
        <svg
          ref={svgRef}
          width={width}
          height={height}
          role="img"
          aria-label={`Star history chart. ${summary}. Use the arrow keys to read values.`}
          tabIndex={0}
          className="block cursor-crosshair touch-pan-y outline-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => !brush && setHoverX(null)}
          onDoubleClick={() => zoomed && onReset()}
          onKeyDown={handleKeyDown}
          onBlur={() => setHoverX(null)}
          style={{ fontFamily: "inherit" }}
        >
          <defs>
            <clipPath id="kirby-plot-clip">
              <rect
                x={-1}
                y={-MARGIN.top}
                width={innerW + 1 + clipRight}
                height={innerH + MARGIN.top + 1}
              />
            </clipPath>
          </defs>
          <g transform={`translate(${left},${MARGIN.top})`}>
            {yLabels.ticks.map((t, i) => (
              <g key={t} transform={`translate(0,${y(t)})`}>
                <line
                  x2={innerW}
                  style={{ stroke: i === 0 && t === 0 ? "var(--axis)" : "var(--grid)" }}
                />
                <text
                  x={-10}
                  dy="0.32em"
                  textAnchor="end"
                  className="tabular"
                  style={{ fill: "var(--ink-3)", fontSize: 11 }}
                >
                  {yTickText[i]}
                </text>
              </g>
            ))}
            {!(yLabels.ticks[0] === 0) && (
              <line y1={innerH} y2={innerH} x2={innerW} style={{ stroke: "var(--axis)" }} />
            )}
            {xTicks.map((t) => (
              <text
                key={t.x}
                x={t.px}
                y={innerH + 20}
                textAnchor={t.px > innerW - 24 ? "end" : t.px < 24 ? "start" : "middle"}
                className="tabular"
                style={{ fill: "var(--ink-3)", fontSize: 11 }}
              >
                {t.label}
              </text>
            ))}
            {metric === "total" && series.some((s) => s.forecast) && align === "date" && (
              <g transform={`translate(${x(today)},0)`}>
                <line y2={innerH} style={{ stroke: "var(--axis)" }} strokeDasharray="2 3" />
                <text
                  y={-4}
                  textAnchor="middle"
                  style={{ fill: "var(--ink-3)", fontSize: 10, fontWeight: 500 }}
                >
                  Today
                </text>
              </g>
            )}
            <g clipPath="url(#kirby-plot-clip)">{plot}</g>
            {brush && (
              <rect
                x={Math.min(brush.from, brush.to)}
                width={Math.abs(brush.to - brush.from)}
                height={innerH}
                style={{ fill: "var(--ink)" }}
                opacity={0.06}
              />
            )}
            {hover && (
              <g pointerEvents="none">
                {hover.band && (
                  <rect
                    x={hover.band.x}
                    width={hover.band.width}
                    height={innerH}
                    style={{ fill: "var(--ink)" }}
                    opacity={0.05}
                  />
                )}
                <line
                  x1={hover.px}
                  x2={hover.px}
                  y2={innerH}
                  style={{ stroke: "var(--ink-3)" }}
                  opacity={0.6}
                />
                {metric === "total" &&
                  hover.rows.map(({ s, value }) => (
                    <circle
                      key={s.id}
                      cx={hover.px}
                      cy={y(Math.max(scale === "log" ? 1 : 0, value))}
                      r={4}
                      style={{ fill: s.color, stroke: "var(--surface)" }}
                      strokeWidth={2}
                    />
                  ))}
              </g>
            )}
          </g>
        </svg>
      )}
      {hover && hover.rows.length > 0 && (
        <div
          className="pointer-events-none absolute top-3 z-10 rounded-lg border border-line bg-surface/95 px-3 py-2.5 shadow-lg shadow-black/5 backdrop-blur-sm"
          style={{ left: tooltipLeft, width: tooltipWidth }}
        >
          <div className="mb-1.5 text-[11px] font-medium text-ink-3">{hover.label}</div>
          <div className="flex flex-col gap-1">
            {hover.rows.map(({ s, value, gain, partial, forecast }) => (
              <div key={s.id} className="flex items-center gap-2 text-xs">
                <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="tabular font-semibold text-ink">
                  {forecast ? "≈ " : ""}
                  {formatFull(value)}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-3">{s.label.split("/")[1]}</span>
                {metric === "total" && !forecast && gain > 0 && (
                  <span className="tabular text-ink-3">+{formatFull(gain)}</span>
                )}
                {partial && <span className="text-ink-3">so far</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const StarChart = memo(StarChartImpl);

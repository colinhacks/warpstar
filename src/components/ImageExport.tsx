import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { ChartOptions } from "../lib/chart";
import { CARD_FONTS, DEFAULT_IMAGE_SIZE, type ImageSize } from "../lib/export";
import { ShareCard, type LegendPlace } from "./ShareCard";
import { Options } from "./Sidebar";
import { cx, CrossIcon, DownloadIcon } from "./ui";

const MIN: ImageSize = { width: 600, height: 400 };
const MAX: ImageSize = { width: 2400, height: 2400 };
const PRESETS = {
  wide: { label: "16:9", size: { width: 1200, height: 675 } },
  square: { label: "Square", size: { width: 1200, height: 1200 } },
  tall: { label: "4:5", size: { width: 1080, height: 1350 } },
} satisfies Record<string, { label: string; size: ImageSize }>;
type Preset = keyof typeof PRESETS;
const KEY = "warpstar:image-size";
const LEGEND_KEY = "warpstar:image-legend";
const LEGENDS: Array<[LegendPlace, string]> = [
  ["bottom", "Below"],
  ["right", "Beside"],
  ["ends", "At line ends"],
];

/** Where the visitor last put the repos' names, kept in the browser; under the chart until then. */
const savedLegend = (): LegendPlace => {
  try {
    const value = localStorage.getItem(LEGEND_KEY);
    return LEGENDS.find(([place]) => place === value)?.[0] ?? "bottom";
  } catch {
    return "bottom";
  }
};

const clampSize = ({ width, height }: ImageSize): ImageSize => ({
  width: Math.round(Math.min(MAX.width, Math.max(MIN.width, width))),
  height: Math.round(Math.min(MAX.height, Math.max(MIN.height, height))),
});

/** The size the visitor last downloaded at, kept in the browser. */
const savedSize = (): ImageSize => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<ImageSize> | null;
    if (value && Number.isFinite(value.width) && Number.isFinite(value.height)) {
      return clampSize(value as ImageSize);
    }
  } catch {
    // Storage blocked or garbled: the default stands.
  }
  return DEFAULT_IMAGE_SIZE;
};

const saveChoices = (size: ImageSize, legend: LegendPlace) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(size));
    localStorage.setItem(LEGEND_KEY, legend);
  } catch {
    // Storage blocked: the size lasts as long as the page.
  }
};

interface Drag {
  x: number;
  y: number;
  start: ImageSize;
  scale: number;
  /** Which of the image's sides the handle moves. */
  sides: { width: boolean; height: boolean };
  /** The largest size that still fits the preview at `scale`. */
  room: ImageSize;
}

/**
 * The PNG download: the image itself, drawn live as it will be saved, with handles on its right side,
 * its foot and their corner to set its size, the size in pixels to type, and a few common shapes.
 * The image is centered, so a handle moves it by half what it grows, and the size doubles the drag to
 * keep the handle under the pointer. The repos' names go under the chart, beside it or at the lines'
 * ends. The size and the names' place are kept for the next download.
 */
export function ImageExport({
  chart,
  onDownload,
  onClose,
}: {
  chart: ChartOptions;
  onDownload: (size: ImageSize, legend: LegendPlace) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(savedSize);
  const [legend, setLegend] = useState(savedLegend);
  const [area, setArea] = useState<ImageSize>({ width: 0, height: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    const node = areaRef.current;
    if (!node) {
      return;
    }
    const measure = () => setArea({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fit = area.width > 0 ? Math.min(1, area.width / size.width, area.height / size.height) : 0;
  // Held while a handle moves, so the image grows under the pointer instead of shrinking to fit.
  const scale = drag?.scale ?? fit;

  const startDrag = (sides: Drag["sides"]) => (event: PointerEvent<HTMLElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      x: event.clientX,
      y: event.clientY,
      start: size,
      scale,
      sides,
      room: { width: area.width / scale, height: area.height / scale },
    });
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    if (!drag) {
      return;
    }
    const grown = {
      width: drag.sides.width
        ? drag.start.width + (2 * (event.clientX - drag.x)) / drag.scale
        : drag.start.width,
      height: drag.sides.height
        ? drag.start.height + (2 * (event.clientY - drag.y)) / drag.scale
        : drag.start.height,
    };
    const clamped = clampSize({
      width: Math.min(grown.width, drag.room.width),
      height: Math.min(grown.height, drag.room.height),
    });
    setSize(clamped);
  };
  const endDrag = () => setDrag(null);

  const preset = (Object.keys(PRESETS) as Preset[]).find(
    (key) => PRESETS[key].size.width === size.width && PRESETS[key].size.height === size.height,
  );

  const download = () => {
    saveChoices(size, legend);
    onDownload(size, legend);
  };

  const handle = "absolute z-10 flex touch-none items-center justify-center";
  const grip = "rounded-full bg-ink-2 shadow-[0_0_0_2px_var(--page)]";

  return (
    <dialog
      ref={dialogRef}
      aria-label="Download the chart as an image"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="m-auto flex h-[min(860px,calc(100dvh-32px))] w-[min(1240px,calc(100vw-32px))] max-w-none flex-col rounded-xl bg-page p-0 text-[13px] leading-5 text-ink shadow-xl backdrop:bg-black/40 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:rounded-none"
    >
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-fill-2 pr-2 pl-4">
        <h2 className="font-semibold">Download image</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:bg-fill hover:text-ink"
        >
          <CrossIcon />
        </button>
      </header>

      <div className="min-h-0 flex-1 bg-fill p-6 max-sm:p-4">
        <div ref={areaRef} className="flex size-full items-center justify-center">
          {scale > 0 && (
            <div
              className="relative shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.1)]"
              style={{ width: size.width * scale, height: size.height * scale }}
            >
              <div className="size-full overflow-hidden [&>svg]:size-full">
                <ShareCard
                  chart={chart}
                  fonts={CARD_FONTS}
                  pxWidth={size.width}
                  pxHeight={size.height}
                  legend={legend}
                />
              </div>
              <div
                aria-hidden
                onPointerDown={startDrag({ width: true, height: false })}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={cx(handle, "top-0 -right-3 bottom-0 w-6 cursor-ew-resize")}
              >
                <span className={cx(grip, "h-10 w-1.5")} />
              </div>
              <div
                aria-hidden
                onPointerDown={startDrag({ width: false, height: true })}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={cx(handle, "right-0 -bottom-3 left-0 h-6 cursor-ns-resize")}
              >
                <span className={cx(grip, "h-1.5 w-10")} />
              </div>
              <div
                aria-hidden
                onPointerDown={startDrag({ width: true, height: true })}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={cx(handle, "-right-3 -bottom-3 size-6 cursor-nwse-resize")}
              >
                <span className={cx(grip, "size-3")} />
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-fill-2 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <SizeField
            label="Width"
            value={size.width}
            onChange={(width) => setSize(clampSize({ ...size, width }))}
          />
          <span className="text-ink-3">×</span>
          <SizeField
            label="Height"
            value={size.height}
            onChange={(height) => setSize(clampSize({ ...size, height }))}
          />
          <span className="text-ink-3">px</span>
        </div>
        <Options
          label="Shape"
          value={preset ?? ("" as Preset)}
          options={(Object.keys(PRESETS) as Preset[]).map((key) => [key, PRESETS[key].label])}
          onChange={(key) => setSize(PRESETS[key].size)}
        />
        <Options label="Repo names" value={legend} options={LEGENDS} onChange={setLegend} />
        <div className="ml-auto flex items-center gap-2 max-sm:w-full">
          <button
            type="button"
            onClick={onClose}
            className="h-8 cursor-pointer rounded-lg px-3 text-ink-2 hover:text-ink max-sm:h-10 max-sm:flex-1 max-sm:bg-fill"
          >
            {/* Lifted onto the button's centre, measured with the optical-spacing skill. */}
            <span className="inline-block -translate-y-[0.3px]">Cancel</span>
          </button>
          <button
            type="button"
            // So Enter downloads.
            autoFocus
            onClick={download}
            className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-ink px-3 font-medium text-page hover:opacity-90 max-sm:h-10 max-sm:flex-1"
          >
            <DownloadIcon className="size-3.5 translate-y-[0.4px]" />
            <span className="inline-block -translate-y-[0.3px]">Download PNG</span>
          </button>
        </div>
      </footer>
    </dialog>
  );
}

/** A side of the image in pixels, kept within bounds when the visitor leaves the field. */
function SizeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const parsed = Number(draft);
    if (draft !== null && Number.isFinite(parsed) && parsed > 0) {
      onChange(parsed);
    }
    setDraft(null);
  };
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      value={draft ?? String(value)}
      onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ""))}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
      className="tabular h-8 w-16 rounded-lg bg-fill px-2 text-center outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--series-2)] max-sm:h-10"
    />
  );
}

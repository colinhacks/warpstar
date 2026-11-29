import { DAY_MS, type RepoData } from "./github";
import { cumulative } from "./history";

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const rows = (repos: RepoData[]) =>
  repos.map(({ meta, history }) => {
    const totals = cumulative(history.daily);
    return {
      repo: meta.fullName,
      days: history.daily.map((stars, i) => ({
        date: isoDay(history.start + i),
        stars,
        total: totals[i] ?? 0,
      })),
    };
  });

const download = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const fileStem = (repos: RepoData[]) =>
  repos.length === 1 && repos[0]
    ? `${repos[0].meta.fullName.replace("/", "-")}-stars`
    : "star-history";

export const downloadCsv = (repos: RepoData[]) => {
  const lines = ["repo,date,stars,total"];
  for (const { repo, days } of rows(repos)) {
    for (const d of days) {
      lines.push(`${repo},${d.date},${d.stars},${d.total}`);
    }
  }
  download(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }), `${fileStem(repos)}.csv`);
};

export const downloadJson = (repos: RepoData[]) => {
  const body = rows(repos).map(({ repo, days }) => ({ repo, history: days }));
  download(
    new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }),
    `${fileStem(repos)}.json`,
  );
};

const STYLE_PROPS = ["fill", "stroke", "opacity", "font-size", "font-weight", "stroke-dasharray"];

/** Rasterizes the chart at 2x with a legend above it, resolving CSS variables into plain colors. */
export const downloadPng = async (
  svg: SVGSVGElement,
  legend: Array<{ label: string; color: string }>,
  filename: string,
) => {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const live = [svg, ...svg.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];
  live.forEach((node, i) => {
    const computed = getComputedStyle(node);
    const copy = copies[i] as SVGElement;
    for (const prop of STYLE_PROPS) {
      copy.style.setProperty(prop, computed.getPropertyValue(prop));
    }
  });
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.style.fontFamily = "system-ui, -apple-system, 'Segoe UI', sans-serif";

  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const scale = 2;
  const pad = 24;
  const header = 44;
  const root = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = (width + pad * 2) * scale;
  canvas.height = (height + header + pad * 2) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = root.getPropertyValue("--surface");
  ctx.fillRect(0, 0, width + pad * 2, height + header + pad * 2);

  ctx.font = "500 13px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.textBaseline = "middle";
  let cursor = pad + 4;
  for (const { label, color } of legend) {
    const resolved = color.startsWith("var(") ? root.getPropertyValue(color.slice(4, -1)) : color;
    ctx.fillStyle = resolved;
    ctx.beginPath();
    ctx.roundRect(cursor, pad + 10, 12, 4, 2);
    ctx.fill();
    ctx.fillStyle = root.getPropertyValue("--ink");
    ctx.fillText(label, cursor + 18, pad + 12);
    cursor += 18 + ctx.measureText(label).width + 20;
  }
  ctx.fillStyle = root.getPropertyValue("--ink-3");
  ctx.textAlign = "right";
  ctx.fillText(window.location.host, width + pad, pad + 12);

  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
  );
  const image = new Image();
  image.src = url;
  await image.decode();
  ctx.drawImage(image, pad, pad + header, width, height);
  URL.revokeObjectURL(url);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob) {
    download(blob, filename);
  }
};

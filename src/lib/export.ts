import { DAY_MS, type RepoData } from "./github";
import { cumulative } from "./history";
import { XKCD_FONT } from "./lettering";

const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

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
  for (const { meta, history } of repos) {
    const totals = cumulative(history.daily);
    history.daily.forEach((stars, i) => {
      lines.push(`${meta.fullName},${isoDay(history.start + i)},${stars},${totals[i] ?? 0}`);
    });
  }
  download(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }), `${fileStem(repos)}.csv`);
};

const STYLE_PROPS = ["fill", "stroke", "opacity"];

let fontData: Promise<string> | null = null;
const embeddedFont = () =>
  (fontData ??= fetch("/fonts/xkcd-script.woff")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`The chart font answered ${response.status}.`);
      }
      return response.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    )
    .catch((error: unknown) => {
      // Let the next click try again.
      fontData = null;
      throw error;
    }));

const FOOTER = 32;

/**
 * Rasterizes the chart at 2x, with Kirby's address in a footer so a shared image says where it came
 * from. An SVG drawn as an image can't reach the page's styles or fonts, so the colors are resolved
 * and the handwriting font travels inside the SVG.
 */
export const downloadPng = async (svg: SVGSVGElement, filename: string) => {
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
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `@font-face { font-family: "xkcd Script"; src: url(${await embeddedFont()}) format("woff"); }`;
  clone.prepend(style);

  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = (height + FOOTER) * scale;
  const ctx = canvas.getContext("2d")!;
  const root = getComputedStyle(document.documentElement);
  ctx.fillStyle = root.getPropertyValue("--page");
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
  );
  const image = new Image(width, height);
  image.src = url;
  await image.decode();
  ctx.drawImage(image, 0, 0, width * scale, height * scale);
  URL.revokeObjectURL(url);

  ctx.scale(scale, scale);
  ctx.font = `13px ${XKCD_FONT}`;
  ctx.fillStyle = root.getPropertyValue("--ink-3");
  ctx.textAlign = "right";
  ctx.fillText("kirby-stars.vercel.app", width - 16, height + FOOTER / 2 + 4);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob) {
    download(blob, filename);
  }
};

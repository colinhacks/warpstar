/** The chart's lettering, Fredoka, loaded by `@font-face` in `index.css`. */
export const CHART_FONT = '"Fredoka", ui-rounded, sans-serif';

/**
 * The `dy` that centres a line of Fredoka on its `y`, by its ink: a repo's name on its lowercase
 * x-height band, and figures on their height. Computed from the font's own metrics, then verified
 * with the optical-spacing skill against the lines' stars, keys' stars, rules, and watermark logo
 * in Chrome (light, dark, night, phone) and in resvg's link preview.
 */
export const NAME_DY = "0.245em";
export const FIGURES_DY = "0.341em";

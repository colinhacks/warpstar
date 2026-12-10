/** The chart's handwriting, xkcd Script, loaded by `@font-face` in `index.css`. */
export const XKCD_FONT = '"xkcd Script", "Comic Sans MS", cursive';

/**
 * The `dy` that centres a line of xkcd Script on its `y`, by its ink: the lowercase of a repo's name
 * runs from 0.02em to 0.49em over the baseline, and figures from the baseline to 0.72em. Measured
 * with the optical-spacing skill, against the lines' tips and the tick marks.
 */
export const NAME_DY = "0.255em";
export const FIGURES_DY = "0.35em";

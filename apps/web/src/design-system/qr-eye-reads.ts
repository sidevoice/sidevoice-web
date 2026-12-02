/* What three decoders read of each eye shape (Primitives/QrCode › Eye shapes), measured apart from the catalogue: T49,
 * 2026-12-02, paulmillr's qr 0.7.2 (the web's), jsQR 1.4.0 and @zxing/library 0.21.3 (QRCodeReader, TRY_HARDER; neither a
 * dependency of the web, so not in its tests). On 11 real-length pairing codes (the editor's sample codes of 215, 235 … 415
 * characters) at Q with the brand's tile as large as Q affords, over the square look: the tile as QrCode draws it, its colours
 * spelt out, rasterized by librsvg (sharp) the editor's three ways — sharp at four pixels a module, small at three, soft
 * (to half by the mean of four pixels, as a canvas does, and back up, cubic). Each: how many of the 11 each read
 * [sharp, small, soft]. A record of that run: a shape changed since reads as its own page says, not as this. */

/** How many of the 11 codes a decoder read: sharp, small, soft. */
export type EyeReads = readonly [sharp: number, small: number, soft: number];
/** The three decoders' counts for one shape. */
export type EyeDecoders = { paulmillr: EyeReads; jsqr: EyeReads; zxing: EyeReads };

/** The codes each count is out of. */
export const EYE_READS_OUT_OF = 11;

const d = ([paulmillr, jsqr, zxing]: readonly [EyeReads, EyeReads, EyeReads]): EyeDecoders => ({ paulmillr, jsqr, zxing });

/** Each frame × pupil (`frame × pupil`), over the square look in its own colours. */
export const EYE_READS: Readonly<Record<string, EyeDecoders>> = {
  "rounded × rounded": d([[11, 11, 11], [11, 11, 8], [10, 10, 5]]),
  "rounded × square": d([[11, 11, 11], [11, 10, 2], [10, 10, 0]]),
  "rounded × circle": d([[11, 11, 11], [10, 10, 9], [10, 10, 7]]),
  "rounded × leaf": d([[11, 11, 11], [11, 10, 6], [10, 10, 6]]),
  "rounded × diamond": d([[11, 11, 11], [10, 5, 6], [10, 10, 10]]),
  "rounded × sound": d([[11, 11, 11], [9, 10, 6], [10, 10, 10]]),
  "rounded × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "square × rounded": d([[11, 11, 11], [11, 10, 1], [10, 10, 0]]),
  "square × square": d([[11, 11, 11], [11, 11, 3], [10, 10, 0]]),
  "square × circle": d([[11, 11, 11], [0, 10, 5], [10, 10, 4]]),
  "square × leaf": d([[11, 11, 11], [5, 10, 1], [10, 10, 1]]),
  "square × diamond": d([[11, 11, 11], [0, 0, 0], [10, 10, 6]]),
  "square × sound": d([[11, 11, 11], [7, 6, 0], [10, 10, 8]]),
  "square × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "circle × rounded": d([[11, 11, 11], [11, 11, 4], [10, 10, 0]]),
  "circle × square": d([[11, 11, 11], [2, 4, 2], [10, 10, 0]]),
  "circle × circle": d([[11, 11, 11], [11, 11, 8], [10, 10, 7]]),
  "circle × leaf": d([[11, 11, 11], [2, 4, 4], [10, 10, 1]]),
  "circle × diamond": d([[11, 11, 11], [11, 10, 11], [10, 10, 6]]),
  "circle × sound": d([[11, 11, 11], [11, 11, 9], [10, 10, 7]]),
  "circle × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "squircle × rounded": d([[11, 11, 11], [11, 11, 3], [10, 10, 0]]),
  "squircle × square": d([[11, 11, 11], [10, 10, 1], [10, 10, 0]]),
  "squircle × circle": d([[11, 11, 11], [11, 11, 7], [10, 10, 6]]),
  "squircle × leaf": d([[11, 11, 11], [10, 10, 5], [10, 10, 2]]),
  "squircle × diamond": d([[11, 11, 11], [11, 5, 6], [10, 10, 9]]),
  "squircle × sound": d([[11, 11, 11], [9, 10, 6], [10, 10, 8]]),
  "squircle × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "leaf × rounded": d([[11, 11, 11], [11, 10, 2], [10, 10, 0]]),
  "leaf × square": d([[11, 11, 11], [8, 8, 1], [10, 10, 0]]),
  "leaf × circle": d([[11, 11, 11], [0, 10, 5], [10, 10, 6]]),
  "leaf × leaf": d([[11, 11, 11], [11, 11, 7], [10, 10, 1]]),
  "leaf × diamond": d([[11, 11, 11], [0, 0, 0], [10, 10, 8]]),
  "leaf × sound": d([[11, 11, 11], [7, 10, 0], [10, 10, 6]]),
  "leaf × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "pill × rounded": d([[11, 11, 11], [11, 11, 8], [10, 10, 2]]),
  "pill × square": d([[11, 11, 11], [9, 7, 2], [10, 10, 0]]),
  "pill × circle": d([[11, 11, 11], [11, 11, 10], [10, 10, 10]]),
  "pill × leaf": d([[11, 11, 11], [9, 7, 8], [10, 10, 6]]),
  "pill × diamond": d([[11, 11, 11], [10, 10, 9], [10, 10, 9]]),
  "pill × sound": d([[11, 11, 11], [10, 10, 10], [10, 10, 9]]),
  "pill × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "sound × rounded": d([[11, 11, 11], [0, 0, 0], [10, 10, 10]]),
  "sound × square": d([[11, 11, 11], [0, 0, 0], [10, 10, 10]]),
  "sound × circle": d([[11, 11, 11], [0, 0, 0], [10, 10, 11]]),
  "sound × leaf": d([[11, 11, 11], [0, 0, 0], [10, 10, 11]]),
  "sound × diamond": d([[11, 11, 11], [0, 0, 0], [10, 10, 10]]),
  "sound × sound": d([[11, 11, 11], [0, 0, 0], [10, 10, 10]]),
  "sound × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "tile × rounded": d([[11, 11, 11], [11, 11, 3], [10, 10, 0]]),
  "tile × square": d([[11, 11, 11], [11, 10, 4], [10, 10, 0]]),
  "tile × circle": d([[11, 11, 11], [11, 11, 7], [10, 10, 6]]),
  "tile × leaf": d([[11, 11, 11], [11, 10, 4], [10, 10, 0]]),
  "tile × diamond": d([[11, 11, 11], [11, 4, 6], [10, 10, 8]]),
  "tile × sound": d([[11, 11, 11], [8, 10, 6], [10, 10, 9]]),
  "tile × logo": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
};

/** Each eye preset in mustard (EYE_PRESETS, by name). */
export const EYE_PRESET_READS: Readonly<Record<string, EyeDecoders>> = {
  "Mustard pupils, berenjena frames": d([[11, 11, 11], [0, 0, 0], [0, 0, 0]]),
  "Logo pupils, the fourth bar mustard": d([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
  "One eye mustard (top right)": d([[11, 11, 11], [0, 7, 1], [0, 6, 0]]),
  "Mustard frames, berenjena pupils": d([[11, 11, 11], [0, 0, 0], [0, 2, 0]]),
  "Circles, mustard pupils": d([[11, 11, 11], [0, 0, 0], [0, 0, 0]]),
  "Leaves, one eye mustard": d([[11, 11, 11], [0, 7, 1], [0, 6, 0]]),
};

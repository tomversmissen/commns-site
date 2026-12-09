// Photos are made smaller in the browser before they are uploaded.
// Drawing the image on a canvas and saving it again as JPEG drops all metadata (EXIF), including the GPS location.
// The orientation from EXIF is applied first, so portrait photos stay upright.

export interface PreparedPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

export const THUMB_LONG_SIDE = 480;

/** Scales (w, h) down so the long side is at most maxLong. Never scales up. */
export function fitWithin(w: number, h: number, maxLong: number): { width: number; height: number } {
  const scale = Math.min(1, maxLong / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

type Drawable = ImageBitmap | HTMLImageElement;

async function decode(file: Blob): Promise<Drawable> {
  // createImageBitmap applies the EXIF orientation with imageOrientation "from-image".
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to <img>, which also applies the orientation in current browsers */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("photo_unreadable");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sizeOf(src: Drawable) {
  return "naturalWidth" in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height };
}

function encode(src: Drawable, maxLong: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const { w, h } = sizeOf(src);
  const { width, height } = fitWithin(w, h, maxLong);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("photo_unreadable");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve({ blob: b, width, height }) : reject(new Error("photo_unreadable"))), "image/jpeg", quality),
  );
}

/** Turns a chosen file into a resized JPEG plus a thumbnail, both without metadata. */
export async function preparePhoto(file: File, maxLong: number, maxBytes: number): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/") && file.type !== "") throw new Error("photo_unreadable");
  const src = await decode(file);
  try {
    let full = await encode(src, maxLong, 0.82);
    for (const q of [0.7, 0.6]) {
      if (full.blob.size <= maxBytes) break;
      full = await encode(src, maxLong, q);
    }
    if (full.blob.size > maxBytes) throw new Error("photo_too_large");
    const thumb = await encode(src, THUMB_LONG_SIDE, 0.75);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    if ("close" in src) src.close();
  }
}

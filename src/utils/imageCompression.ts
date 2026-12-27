/**
 * Client-side image downscaling for field evidence photos.
 *
 * A phone camera produces multi-megabyte JPEGs. When such a file is larger
 * than the server's PHP `upload_max_filesize`, PHP discards the upload and
 * Laravel reports the failure as "<field> failed to upload" — the request
 * never reaches application validation. Re-encoding the photo on the device
 * keeps every submission small enough to succeed on any hosting setup, and
 * also normalises camera-specific formats (e.g. HEIC) to plain JPEG.
 *
 * The encoder targets a soft `maxBytes` budget (quality is stepped down first)
 * and a hard `hardMaxBytes` ceiling: when quality reduction alone cannot reach
 * the ceiling, the image is progressively downscaled until it fits, so the
 * uploaded file can never exceed the hard ceiling.
 */

const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_MAX_BYTES = 1.5 * 1024 * 1024;
const DEFAULT_HARD_MAX_BYTES = 2 * 1024 * 1024;
const START_QUALITY = 0.82;
const MIN_QUALITY = 0.4;
const QUALITY_STEP = 0.15;
const MIN_DIMENSION = 640;
const DIMENSION_STEP = 0.75;

/** Formats that must be passed through untouched (canvas cannot re-encode them). */
const PASSTHROUGH_TYPES = ['image/gif', 'image/svg+xml'];

export interface CompressImageOptions {
  /** Longest edge of the output image, in pixels. */
  maxDimension?: number;
  /** Soft ceiling for the encoded output; quality is stepped down to fit. */
  maxBytes?: number;
  /** Absolute ceiling; the image is downscaled further until the output fits. */
  hardMaxBytes?: number;
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

function fitWithin(width: number, height: number, maxDimension: number): { width: number; height: number } {
  if (width <= maxDimension && height <= maxDimension) {
    return { width, height };
  }
  const ratio = maxDimension / Math.max(width, height);
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Some browsers refuse certain encodings here — fall back to <img> decoding.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const element = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to decode image'));
      image.src = url;
    });
    return {
      source: element,
      width: element.naturalWidth,
      height: element.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function encodeJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** Encode at the highest quality that fits `maxBytes`, down to the quality floor. */
async function encodeWithinBudget(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob | null> {
  let quality = START_QUALITY;
  let blob = await encodeJpeg(canvas, quality);
  while (blob !== null && blob.size > maxBytes && quality > MIN_QUALITY) {
    quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
    blob = await encodeJpeg(canvas, quality);
  }
  return blob;
}

function withJpegExtension(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '');
  return `${base || 'photo'}.jpg`;
}

/**
 * Downscale and re-encode `file` as JPEG. Resolves with the original file when
 * it is already small enough, cannot be decoded, or would not shrink — so the
 * caller can always upload the result.
 */
export async function compressImage(file: File, options: CompressImageOptions = {}): Promise<File> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const hardMaxBytes = Math.max(maxBytes, options.hardMaxBytes ?? DEFAULT_HARD_MAX_BYTES);

  if (!file.type.startsWith('image/') || PASSTHROUGH_TYPES.includes(file.type)) {
    return file;
  }

  let image: LoadedImage | null = null;
  try {
    image = await loadImage(file);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (context === null) {
      return file;
    }

    // Start from the longest-edge cap, then reduce the scale further only when
    // quality reduction alone cannot reach the hard ceiling (never enlarging).
    const initial = fitWithin(image.width, image.height, maxDimension);
    let scale = 1;
    let best: Blob | null = null;

    while (true) {
      const width = Math.max(1, Math.round(initial.width * scale));
      const height = Math.max(1, Math.round(initial.height * scale));
      canvas.width = width;
      canvas.height = height;
      context.drawImage(image.source, 0, 0, width, height);

      const blob = await encodeWithinBudget(canvas, maxBytes);
      if (blob !== null && (best === null || blob.size < best.size)) {
        best = blob;
      }

      if (best !== null && best.size <= hardMaxBytes) break;
      if (Math.max(width, height) <= MIN_DIMENSION) break;
      scale *= DIMENSION_STEP;
    }

    if (best === null) {
      return file;
    }
    // Keep the original only when it is already within the ceiling and smaller
    // than the re-encode; otherwise upload the compressed result so the hard
    // ceiling always holds.
    if (best.size >= file.size && file.size <= hardMaxBytes) {
      return file;
    }

    return new File([best], withJpegExtension(file.name), { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    // A browser that cannot decode the image must not block a field submission.
    return file;
  } finally {
    image?.release();
  }
}

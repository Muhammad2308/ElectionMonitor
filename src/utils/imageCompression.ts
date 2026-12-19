/**
 * Client-side image downscaling for field evidence photos.
 *
 * A phone camera produces multi-megabyte JPEGs. When such a file is larger
 * than the server's PHP `upload_max_filesize`, PHP discards the upload and
 * Laravel reports the failure as "<field> failed to upload" — the request
 * never reaches application validation. Re-encoding the photo on the device
 * keeps every submission small enough to succeed on any hosting setup, and
 * also normalises camera-specific formats (e.g. HEIC) to plain JPEG.
 */

const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_MAX_BYTES = 1.5 * 1024 * 1024;
const START_QUALITY = 0.82;
const MIN_QUALITY = 0.4;
const QUALITY_STEP = 0.15;

/** Formats that must be passed through untouched (canvas cannot re-encode them). */
const PASSTHROUGH_TYPES = ['image/gif', 'image/svg+xml'];

export interface CompressImageOptions {
  /** Longest edge of the output image, in pixels. */
  maxDimension?: number;
  /** Soft ceiling for the encoded output; quality is stepped down to fit. */
  maxBytes?: number;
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

  if (!file.type.startsWith('image/') || PASSTHROUGH_TYPES.includes(file.type)) {
    return file;
  }

  try {
    const image = await loadImage(file);
    const { width, height } = fitWithin(image.width, image.height, maxDimension);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context === null) {
      image.release();
      return file;
    }
    context.drawImage(image.source, 0, 0, width, height);
    image.release();

    let quality = START_QUALITY;
    let blob = await encodeJpeg(canvas, quality);
    while (blob !== null && blob.size > maxBytes && quality > MIN_QUALITY) {
      quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
      blob = await encodeJpeg(canvas, quality);
    }

    if (blob === null || blob.size >= file.size) {
      return file;
    }

    return new File([blob], withJpegExtension(file.name), { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    // A browser that cannot decode the image must not block a field submission.
    return file;
  }
}

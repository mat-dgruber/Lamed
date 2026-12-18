import { InjectionToken } from '@angular/core';

export interface WebpConversionOptions {
  readonly maxWidth?: number;
  readonly maxHeight?: number;
  readonly quality?: number;
  readonly maxInputBytes?: number;
  readonly decodeBitmap?: (file: File) => Promise<ImageBitmap>;
  readonly createCanvas?: () => HTMLCanvasElement;
}

export interface WebpConversionResult {
  readonly blob: Blob;
  readonly filename: string;
  readonly width: number;
  readonly height: number;
  readonly originalSizeBytes: number;
  readonly webpSizeBytes: number;
}

export type ImageWebpConverter = (
  file: File,
  options?: WebpConversionOptions,
) => Promise<WebpConversionResult>;

const DEFAULT_MAX_WIDTH = 1600;
const DEFAULT_MAX_HEIGHT = 900;
const DEFAULT_QUALITY = 0.84;
const DEFAULT_MAX_INPUT_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: maxWidth, height: maxHeight };
  }
  const scale = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

export function buildWebpFilename(originalName: string): string {
  const base = originalName
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'imagem'}.webp`;
}

async function decodeImageFallback(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Falha ao decodificar imagem selecionada.'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function convertImageToWebp(
  file: File,
  options: WebpConversionOptions = {},
): Promise<WebpConversionResult> {
  if (!file.type || !ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    throw new Error('Formato de imagem inválido. Utilize PNG, JPEG, WebP, GIF ou AVIF.');
  }

  const maxInputBytes = options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;
  if (file.size > maxInputBytes) {
    throw new Error('Arquivo excede o limite de 15 MB para conversão client-side.');
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const maxHeight = options.maxHeight ?? DEFAULT_MAX_HEIGHT;
  const quality = options.quality ?? DEFAULT_QUALITY;

  let drawable: CanvasImageSource;
  let sourceWidth = 0;
  let sourceHeight = 0;
  let bitmapToClose: ImageBitmap | null = null;

  if (options.decodeBitmap) {
    const bitmap = await options.decodeBitmap(file);
    drawable = bitmap;
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;
    bitmapToClose = bitmap;
  } else if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    drawable = bitmap;
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;
    bitmapToClose = bitmap;
  } else {
    const img = await decodeImageFallback(file);
    drawable = img;
    sourceWidth = img.naturalWidth || img.width;
    sourceHeight = img.naturalHeight || img.height;
  }

  try {
    const { width, height } = computeTargetDimensions(sourceWidth, sourceHeight, maxWidth, maxHeight);
    const canvas = options.createCanvas
      ? options.createCanvas()
      : document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto Canvas 2D indisponível neste navegador.');
    }

    ctx.drawImage(drawable, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Falha ao gerar imagem WebP no Canvas.'));
          }
        },
        'image/webp',
        quality,
      );
    });

    return {
      blob,
      filename: buildWebpFilename(file.name),
      width,
      height,
      originalSizeBytes: file.size,
      webpSizeBytes: blob.size,
    };
  } finally {
    if (bitmapToClose && typeof bitmapToClose.close === 'function') {
      bitmapToClose.close();
    }
  }
}

export const IMAGE_WEBP_CONVERTER = new InjectionToken<ImageWebpConverter>('IMAGE_WEBP_CONVERTER', {
  providedIn: 'root',
  factory: () => convertImageToWebp,
});

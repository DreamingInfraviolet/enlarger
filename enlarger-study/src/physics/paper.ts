import type { LinearRgbImage } from './projection';

export interface PaperResponse {
  /** Maps one linear exposure channel to linear display reflectance. */
  apply(exposure: number): number;
}

export interface LinearPhotographicPaperOptions {
  exposureGain?: number;
  contrast?: number;
  maximumDensity?: number;
}

function requirePositiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be finite and positive.`);
  }
}

function clamp01(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * An intentionally approximate, channel-independent photographic inversion.
 * It is for preview only; the canonical projection remains linear exposure.
 */
export class LinearPhotographicPaperResponse implements PaperResponse {
  readonly exposureGain: number;
  readonly contrast: number;
  readonly maximumDensity: number;

  constructor(options: LinearPhotographicPaperOptions = {}) {
    this.exposureGain = options.exposureGain ?? 1;
    this.contrast = options.contrast ?? 1.15;
    this.maximumDensity = options.maximumDensity ?? 2.2;
    requirePositiveFinite('Exposure gain', this.exposureGain);
    requirePositiveFinite('Contrast', this.contrast);
    requirePositiveFinite('Maximum density', this.maximumDensity);
  }

  apply(exposure: number): number {
    if (Number.isNaN(exposure) || exposure <= 0) return 1;
    if (exposure === Number.POSITIVE_INFINITY) return 10 ** -this.maximumDensity;

    const scaled = this.exposureGain * exposure;
    const shaped = scaled ** this.contrast;
    const normalizedDensity = Number.isFinite(shaped) ? shaped / (1 + shaped) : 1;
    const density = this.maximumDensity * normalizedDensity;
    return clamp01(10 ** -density);
  }
}

export const defaultPaperResponse: PaperResponse = new LinearPhotographicPaperResponse();

export function applyPaperResponse(
  image: LinearRgbImage,
  response: PaperResponse = defaultPaperResponse,
): LinearRgbImage {
  if (!Number.isInteger(image.width) || image.width <= 0 ||
      !Number.isInteger(image.height) || image.height <= 0 ||
      image.data.length !== image.width * image.height * 3) {
    throw new RangeError('Image dimensions and data length must describe a valid RGB image.');
  }

  const data = new Float64Array(image.data.length);
  for (let index = 0; index < image.data.length; index += 1) {
    const mapped = response.apply(image.data[index]!);
    data[index] = clamp01(mapped);
  }
  return { width: image.width, height: image.height, data };
}

export function linearToSrgb(linear: number): number {
  const value = clamp01(linear);
  return value <= 0.0031308
    ? 12.92 * value
    : 1.055 * value ** (1 / 2.4) - 0.055;
}

export function srgbToLinear(srgb: number): number {
  const value = clamp01(srgb);
  return value <= 0.04045
    ? value / 12.92
    : ((value + 0.055) / 1.055) ** 2.4;
}

export function linearImageToSrgb8(image: LinearRgbImage): Uint8ClampedArray {
  const output = new Uint8ClampedArray(image.data.length);
  for (let index = 0; index < image.data.length; index += 1) {
    output[index] = Math.round(linearToSrgb(image.data[index]!) * 255);
  }
  return output;
}

import { computeFocusDiagnostics, cos4Falloff } from './lens';
import type { EnlargerConfig, FocusDiagnostics, RgbTriplet } from './types';

export interface LinearRgbImage {
  width: number;
  height: number;
  /** Linear, row-major, interleaved RGB values. */
  data: Float64Array;
}

export interface ProjectionOptions {
  outputWidth?: number;
  outputHeight?: number;
  applyFalloff?: boolean;
  applyBlur?: boolean;
}

export interface ProjectionResult {
  image: LinearRgbImage;
  focus: FocusDiagnostics;
  /** Ideal in-focus thin-lens magnification. */
  magnification: number;
  paperWidthMm: number;
  paperHeightMm: number;
  blurSigmaPixels: number;
}

function requirePositiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be finite and positive.`);
  }
}

function validateImage(name: string, image: LinearRgbImage): void {
  if (!Number.isInteger(image.width) || image.width <= 0 ||
      !Number.isInteger(image.height) || image.height <= 0) {
    throw new RangeError(`${name} dimensions must be positive integers.`);
  }
  if (image.data.length !== image.width * image.height * 3) {
    throw new RangeError(`${name} data length does not match its dimensions.`);
  }
  for (const value of image.data) {
    if (!Number.isFinite(value)) throw new RangeError(`${name} data must be finite.`);
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function sampleImageBilinearValidated(image: LinearRgbImage, u: number, v: number): RgbTriplet {
  const x = clamp(u, 0, 1) * (image.width - 1);
  const y = clamp(v, 0, 1) * (image.height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, image.width - 1);
  const y1 = Math.min(y0 + 1, image.height - 1);
  const tx = x - x0;
  const ty = y - y0;
  const result: RgbTriplet = [0, 0, 0];

  for (let channel = 0; channel < 3; channel += 1) {
    const topLeft = image.data[(y0 * image.width + x0) * 3 + channel]!;
    const topRight = image.data[(y0 * image.width + x1) * 3 + channel]!;
    const bottomLeft = image.data[(y1 * image.width + x0) * 3 + channel]!;
    const bottomRight = image.data[(y1 * image.width + x1) * 3 + channel]!;
    const top = topLeft + (topRight - topLeft) * tx;
    const bottom = bottomLeft + (bottomRight - bottomLeft) * tx;
    result[channel] = top + (bottom - top) * ty;
  }
  return result;
}

export function sampleImageBilinear(image: LinearRgbImage, u: number, v: number): RgbTriplet {
  validateImage('Image', image);
  if (!Number.isFinite(u) || !Number.isFinite(v)) {
    throw new RangeError('Sample coordinates must be finite.');
  }
  return sampleImageBilinearValidated(image, u, v);
}

function gaussianBlur(image: LinearRgbImage, sigmaPixels: number): LinearRgbImage {
  if (sigmaPixels < 0.05) return image;
  const radius = Math.min(Math.ceil(sigmaPixels * 3), 128);
  const kernel = new Float64Array(radius * 2 + 1);
  let kernelSum = 0;
  for (let offset = -radius; offset <= radius; offset += 1) {
    const weight = Math.exp(-(offset * offset) / (2 * sigmaPixels * sigmaPixels));
    kernel[offset + radius] = weight;
    kernelSum += weight;
  }
  for (let index = 0; index < kernel.length; index += 1) kernel[index]! /= kernelSum;

  const horizontal = new Float64Array(image.data.length);
  const output = new Float64Array(image.data.length);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        let value = 0;
        for (let offset = -radius; offset <= radius; offset += 1) {
          const sampleX = clamp(x + offset, 0, image.width - 1);
          value += image.data[(y * image.width + sampleX) * 3 + channel]! *
            kernel[offset + radius]!;
        }
        horizontal[(y * image.width + x) * 3 + channel] = value;
      }
    }
  }
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        let value = 0;
        for (let offset = -radius; offset <= radius; offset += 1) {
          const sampleY = clamp(y + offset, 0, image.height - 1);
          value += horizontal[(sampleY * image.width + x) * 3 + channel]! *
            kernel[offset + radius]!;
        }
        output[(y * image.width + x) * 3 + channel] = value;
      }
    }
  }
  return { ...image, data: output };
}

function coordinate(index: number, count: number): number {
  return count === 1 ? 0.5 : index / (count - 1);
}

export function projectNegativeToPaper(
  config: EnlargerConfig,
  blankField: LinearRgbImage,
  negative: LinearRgbImage,
  options: ProjectionOptions = {},
): ProjectionResult {
  validateImage('Blank-field image', blankField);
  validateImage('Negative image', negative);

  const outputWidth = options.outputWidth ?? blankField.width;
  const outputHeight = options.outputHeight ?? blankField.height;
  if (!Number.isInteger(outputWidth) || outputWidth <= 0 ||
      !Number.isInteger(outputHeight) || outputHeight <= 0) {
    throw new RangeError('Output dimensions must be positive integers.');
  }
  requirePositiveFinite('Negative width', config.negative.widthMm);
  requirePositiveFinite('Negative height', config.negative.heightMm);
  requirePositiveFinite('Negative-to-lens distance', config.lens.negativeToLensMm);
  requirePositiveFinite('Lens-to-paper distance', config.lens.lensToPaperMm);
  if (!Number.isFinite(config.lens.baseBlurMicrons) || config.lens.baseBlurMicrons < 0) {
    throw new RangeError('Base blur must be finite and non-negative.');
  }

  const focus = computeFocusDiagnostics(config);
  const projectionMagnification = focus.magnification;
  const absoluteMagnification = Math.abs(projectionMagnification);
  const paperWidthMm = config.negative.widthMm * absoluteMagnification;
  const paperHeightMm = config.negative.heightMm * absoluteMagnification;
  requirePositiveFinite('Projected paper width', paperWidthMm);
  requirePositiveFinite('Projected paper height', paperHeightMm);

  const projected = new Float64Array(outputWidth * outputHeight * 3);
  for (let y = 0; y < outputHeight; y += 1) {
    const paperV = coordinate(y, outputHeight);
    const sourceV = 1 - paperV;
    const yPaperMm = (paperV - 0.5) * paperHeightMm;

    for (let x = 0; x < outputWidth; x += 1) {
      const paperU = coordinate(x, outputWidth);
      const sourceU = 1 - paperU;
      const xPaperMm = (paperU - 0.5) * paperWidthMm;
      const transmission = sampleImageBilinearValidated(negative, sourceU, sourceV);
      const illumination = sampleImageBilinearValidated(blankField, sourceU, sourceV);
      const falloff = options.applyFalloff === false
        ? 1
        : cos4Falloff(Math.atan2(Math.hypot(xPaperMm, yPaperMm), config.lens.lensToPaperMm));

      for (let channel = 0; channel < 3; channel += 1) {
        const sourceValue = clamp(transmission[channel]!, 0, 1);
        const effectiveTransmission = config.negative.inputMode === 'positive-image'
          ? 1 - sourceValue
          : sourceValue;
        projected[(y * outputWidth + x) * 3 + channel] =
          Math.max(0, illumination[channel]!) * effectiveTransmission * falloff;
      }
    }
  }

  const horizontalPitch = outputWidth > 1 ? paperWidthMm / (outputWidth - 1) : Number.POSITIVE_INFINITY;
  const verticalPitch = outputHeight > 1 ? paperHeightMm / (outputHeight - 1) : Number.POSITIVE_INFINITY;
  const pixelPitchMm = Math.min(horizontalPitch, verticalPitch);
  const combinedBlurDiameterMm = Math.hypot(
    focus.defocusCircleMm,
    config.lens.baseBlurMicrons / 1000,
  );
  const blurSigmaPixels = Number.isFinite(pixelPitchMm)
    ? combinedBlurDiameterMm / (2.355 * pixelPitchMm)
    : 0;
  if (!Number.isFinite(blurSigmaPixels)) {
    throw new RangeError('Projection blur must be finite.');
  }

  const unblurred: LinearRgbImage = { width: outputWidth, height: outputHeight, data: projected };
  const resultImage = options.applyBlur === false ? unblurred : gaussianBlur(unblurred, blurSigmaPixels);

  return {
    image: resultImage,
    focus,
    magnification: projectionMagnification,
    paperWidthMm,
    paperHeightMm,
    blurSigmaPixels,
  };
}

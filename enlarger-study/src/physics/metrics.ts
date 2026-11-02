import type { IrradianceMetrics } from './types';

export interface GridRoi {
  x: number;
  y: number;
  width: number;
  height: number;
}

function finiteValue(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) ? value : 0;
}

function validateRoi(gridSize: number, roi: GridRoi): void {
  const values = [roi.x, roi.y, roi.width, roi.height];
  if (values.some((value) => !Number.isInteger(value))) {
    throw new RangeError('ROI coordinates and dimensions must be integers.');
  }
  if (
    roi.x < 0 || roi.y < 0 || roi.width <= 0 || roi.height <= 0 ||
    roi.x + roi.width > gridSize || roi.y + roi.height > gridSize
  ) {
    throw new RangeError('ROI must be a non-empty rectangle inside the grid.');
  }
}

function patchMean(
  values: Float64Array,
  gridSize: number,
  xStart: number,
  yStart: number,
  width: number,
  height: number,
): number {
  let sum = 0;
  for (let y = yStart; y < yStart + height; y += 1) {
    for (let x = xStart; x < xStart + width; x += 1) {
      sum += finiteValue(values[y * gridSize + x]);
    }
  }
  return sum / (width * height);
}

export function computeIrradianceMetrics(
  values: Float64Array,
  gridSize: number,
  roi: GridRoi = { x: 0, y: 0, width: gridSize, height: gridSize },
): IrradianceMetrics {
  if (!Number.isInteger(gridSize) || gridSize <= 0 || values.length !== gridSize * gridSize) {
    throw new RangeError('Values must contain one square, non-empty irradiance grid.');
  }
  validateRoi(gridSize, roi);

  let sum = 0;
  let minimum = Number.POSITIVE_INFINITY;
  let maximum = Number.NEGATIVE_INFINITY;
  const count = roi.width * roi.height;

  for (let y = roi.y; y < roi.y + roi.height; y += 1) {
    for (let x = roi.x; x < roi.x + roi.width; x += 1) {
      const value = finiteValue(values[y * gridSize + x]);
      sum += value;
      minimum = Math.min(minimum, value);
      maximum = Math.max(maximum, value);
    }
  }

  const mean = sum / count;
  let squaredDeviationSum = 0;
  for (let y = roi.y; y < roi.y + roi.height; y += 1) {
    for (let x = roi.x; x < roi.x + roi.width; x += 1) {
      const deviation = finiteValue(values[y * gridSize + x]) - mean;
      squaredDeviationSum += deviation * deviation;
    }
  }

  const patchWidth = Math.max(1, Math.floor(roi.width * 0.2));
  const patchHeight = Math.max(1, Math.floor(roi.height * 0.2));
  const right = roi.x + roi.width - patchWidth;
  const bottom = roi.y + roi.height - patchHeight;
  const centerX = roi.x + Math.floor((roi.width - patchWidth) / 2);
  const centerY = roi.y + Math.floor((roi.height - patchHeight) / 2);
  const cornerMean = (
    patchMean(values, gridSize, roi.x, roi.y, patchWidth, patchHeight) +
    patchMean(values, gridSize, right, roi.y, patchWidth, patchHeight) +
    patchMean(values, gridSize, roi.x, bottom, patchWidth, patchHeight) +
    patchMean(values, gridSize, right, bottom, patchWidth, patchHeight)
  ) / 4;
  const centerMean = patchMean(
    values,
    gridSize,
    centerX,
    centerY,
    patchWidth,
    patchHeight,
  );

  return {
    mean,
    minimum,
    maximum,
    rmsDeviationPercent: mean > 0
      ? Math.sqrt(squaredDeviationSum / count) / mean * 100
      : 0,
    minMaxRatio: maximum > 0 ? minimum / maximum : 0,
    cornerToCenterRatio: centerMean > 0 ? cornerMean / centerMean : 0,
  };
}

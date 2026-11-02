import type { EnlargerConfig, FocusDiagnostics, RgbTriplet } from './types';

export const NOMINAL_WAVELENGTHS_NM: RgbTriplet = [660, 525, 455];

function requirePositiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be finite and positive.`);
  }
}

export function focusedImageDistance(focalLengthMm: number, objectDistanceMm: number): number {
  requirePositiveFinite('Focal length', focalLengthMm);
  requirePositiveFinite('Object distance', objectDistanceMm);
  if (objectDistanceMm <= focalLengthMm) {
    throw new RangeError('Object distance must be greater than focal length.');
  }

  const distance = (focalLengthMm * objectDistanceMm) / (objectDistanceMm - focalLengthMm);
  requirePositiveFinite('Focused image distance', distance);
  return distance;
}

export function magnification(objectDistanceMm: number, imageDistanceMm: number): number {
  requirePositiveFinite('Object distance', objectDistanceMm);
  requirePositiveFinite('Image distance', imageDistanceMm);
  return -imageDistanceMm / objectDistanceMm;
}

export function workingFNumber(fNumber: number, imageMagnification: number): number {
  requirePositiveFinite('F-number', fNumber);
  if (!Number.isFinite(imageMagnification)) {
    throw new RangeError('Magnification must be finite.');
  }
  return fNumber * (1 + Math.abs(imageMagnification));
}

export function defocusCircleDiameter(
  focalLengthMm: number,
  fNumber: number,
  actualImageDistanceMm: number,
  focusedImageDistanceMm: number,
): number {
  requirePositiveFinite('Focal length', focalLengthMm);
  requirePositiveFinite('F-number', fNumber);
  requirePositiveFinite('Actual image distance', actualImageDistanceMm);
  requirePositiveFinite('Focused image distance', focusedImageDistanceMm);

  return (focalLengthMm / fNumber) *
    Math.abs(1 - actualImageDistanceMm / focusedImageDistanceMm);
}

export function diffractionCutoff(wavelengthNm: number, finiteConjugateFNumber: number): number {
  requirePositiveFinite('Wavelength', wavelengthNm);
  requirePositiveFinite('Working f-number', finiteConjugateFNumber);
  return 1 / ((wavelengthNm * 1e-6) * finiteConjugateFNumber);
}

/** Ideal incoherent MTF of an unaberrated circular pupil. */
export function circularPupilMtf(
  spatialFrequencyCyclesPerMm: number,
  cutoffCyclesPerMm: number,
): number {
  if (!Number.isFinite(spatialFrequencyCyclesPerMm) || spatialFrequencyCyclesPerMm < 0) {
    throw new RangeError('Spatial frequency must be finite and non-negative.');
  }
  requirePositiveFinite('Diffraction cutoff', cutoffCyclesPerMm);

  const rho = spatialFrequencyCyclesPerMm / cutoffCyclesPerMm;
  if (rho >= 1) return 0;
  if (rho <= 0) return 1;
  return (2 / Math.PI) * (Math.acos(rho) - rho * Math.sqrt(1 - rho * rho));
}

export function mtf50(cutoffCyclesPerMm: number): number {
  requirePositiveFinite('Diffraction cutoff', cutoffCyclesPerMm);
  let low = 0;
  let high = cutoffCyclesPerMm;

  for (let iteration = 0; iteration < 64; iteration += 1) {
    const middle = (low + high) / 2;
    if (circularPupilMtf(middle, cutoffCyclesPerMm) > 0.5) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function cos4Falloff(fieldAngleRadians: number): number {
  if (!Number.isFinite(fieldAngleRadians)) {
    throw new RangeError('Field angle must be finite.');
  }
  const cosine = Math.cos(fieldAngleRadians);
  return cosine <= 0 ? 0 : cosine ** 4;
}

export function computeFocusDiagnostics(config: EnlargerConfig): FocusDiagnostics {
  const { focalLengthMm, fNumber, negativeToLensMm, lensToPaperMm } = config.lens;
  requirePositiveFinite('Actual image distance', lensToPaperMm);

  const focusedDistance = focusedImageDistance(focalLengthMm, negativeToLensMm);
  const imageMagnification = magnification(negativeToLensMm, focusedDistance);
  const finiteConjugateFNumber = workingFNumber(fNumber, imageMagnification);
  const defocusCircleMm = defocusCircleDiameter(
    focalLengthMm,
    fNumber,
    lensToPaperMm,
    focusedDistance,
  );
  const cutoffs = NOMINAL_WAVELENGTHS_NM.map((wavelengthNm) =>
    diffractionCutoff(wavelengthNm, finiteConjugateFNumber),
  ) as RgbTriplet;
  const mtf50Values = cutoffs.map((cutoff) => mtf50(cutoff)) as RgbTriplet;

  return {
    focusedImageDistanceMm: focusedDistance,
    actualImageDistanceMm: lensToPaperMm,
    magnification: imageMagnification,
    workingFNumber: finiteConjugateFNumber,
    defocusCircleMm,
    diffractionCutoffCyclesPerMm: cutoffs,
    mtf50CyclesPerMm: mtf50Values,
  };
}

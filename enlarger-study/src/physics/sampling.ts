import type { Vec3 } from './types';
import { localToWorld } from './vector';

const UNIT_UP: Vec3 = { x: 0, y: 0, z: 1 };
const OPEN_UNIT_MAX = 1 - Number.EPSILON;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('Samples must be finite.');
  return Math.min(OPEN_UNIT_MAX, Math.max(0, value));
}

export function cosinePowerExponent(halfIntensityAngleDeg: number): number {
  if (
    !Number.isFinite(halfIntensityAngleDeg) ||
    halfIntensityAngleDeg <= 0 ||
    halfIntensityAngleDeg >= 90
  ) {
    throw new RangeError('Half-intensity angle must be finite and between 0 and 90 degrees.');
  }

  const cosine = Math.cos(halfIntensityAngleDeg * Math.PI / 180);
  return Math.log(0.5) / Math.log(cosine);
}

export function sampleCosinePowerHemisphere(
  exponent: number,
  radialSample: number,
  azimuthSample: number,
  normal: Vec3 = UNIT_UP,
): Vec3 {
  if (!Number.isFinite(exponent) || exponent < 0) {
    throw new RangeError('Cosine-power exponent must be finite and non-negative.');
  }

  const cosineTheta = clampUnit(radialSample) ** (1 / (exponent + 1));
  const sineTheta = Math.sqrt(Math.max(0, 1 - cosineTheta * cosineTheta));
  const phi = 2 * Math.PI * clampUnit(azimuthSample);
  return localToWorld({
    x: sineTheta * Math.cos(phi),
    y: sineTheta * Math.sin(phi),
    z: cosineTheta,
  }, normal);
}

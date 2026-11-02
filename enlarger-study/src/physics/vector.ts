import type { Vec3 } from './types';

const NORMAL_EPSILON = 1e-15;

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function scale(vector: Vec3, factor: number): Vec3 {
  return { x: vector.x * factor, y: vector.y * factor, z: vector.z * factor };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function length(vector: Vec3): number {
  return Math.hypot(vector.x, vector.y, vector.z);
}

export function normalize(vector: Vec3): Vec3 {
  const magnitude = length(vector);
  if (!Number.isFinite(magnitude) || magnitude <= NORMAL_EPSILON) {
    throw new RangeError('Cannot normalize a zero or non-finite vector.');
  }
  return scale(vector, 1 / magnitude);
}

export function localToWorld(local: Vec3, normal: Vec3): Vec3 {
  const zAxis = normalize(normal);
  const helper = Math.abs(zAxis.z) < 0.999
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };
  const xAxis = normalize(cross(helper, zAxis));
  const yAxis = cross(zAxis, xAxis);
  return normalize({
    x: xAxis.x * local.x + yAxis.x * local.y + zAxis.x * local.z,
    y: xAxis.y * local.x + yAxis.y * local.y + zAxis.y * local.z,
    z: xAxis.z * local.x + yAxis.z * local.y + zAxis.z * local.z,
  });
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { computeIrradianceMetrics } from '../src/physics/metrics';

describe('irradiance metrics', () => {
  it('computes the reference grid over the active aperture ROI', () => {
    const values = new Float64Array(100).fill(1);
    for (const y of [0, 1, 8, 9]) {
      for (const x of [0, 1, 8, 9]) values[y * 10 + x] = 0.5;
    }
    for (const y of [4, 5]) {
      for (const x of [4, 5]) values[y * 10 + x] = 2;
    }

    const metrics = computeIrradianceMetrics(values, 10);
    assert.ok(Math.abs(metrics.mean - 0.96) < 1e-12);
    assert.equal(metrics.minimum, 0.5);
    assert.equal(metrics.maximum, 2);
    assert.ok(Math.abs(metrics.rmsDeviationPercent - 29.166666666666668) < 1e-12);
    assert.equal(metrics.minMaxRatio, 0.25);
    assert.equal(metrics.cornerToCenterRatio, 0.25);
  });

  it('can restrict statistics to a rectangular ROI', () => {
    const values = new Float64Array([
      100, 100, 100, 100,
      100, 2, 2, 100,
      100, 2, 2, 100,
      100, 100, 100, 100,
    ]);
    const metrics = computeIrradianceMetrics(values, 4, {
      x: 1,
      y: 1,
      width: 2,
      height: 2,
    });
    assert.deepEqual(metrics, {
      mean: 2,
      minimum: 2,
      maximum: 2,
      rmsDeviationPercent: 0,
      minMaxRatio: 1,
      cornerToCenterRatio: 1,
    });
  });

  it('returns finite zero metrics for a black field', () => {
    const metrics = computeIrradianceMetrics(new Float64Array(16), 4);
    assert.deepEqual(metrics, {
      mean: 0,
      minimum: 0,
      maximum: 0,
      rmsDeviationPercent: 0,
      minMaxRatio: 0,
      cornerToCenterRatio: 0,
    });
    assert.ok(Object.values(metrics).every(Number.isFinite));
  });

  it('does not leak non-finite input values into diagnostics', () => {
    const values = new Float64Array([Number.NaN, Number.POSITIVE_INFINITY, 1, 1]);
    const metrics = computeIrradianceMetrics(values, 2);
    assert.ok(Object.values(metrics).every(Number.isFinite));
  });

  it('rejects mismatched or invalid grids', () => {
    assert.throws(() => computeIrradianceMetrics(new Float64Array(15), 4), RangeError);
    assert.throws(
      () => computeIrradianceMetrics(new Float64Array(16), 4, { x: 3, y: 3, width: 2, height: 2 }),
      RangeError,
    );
  });
});

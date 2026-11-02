import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultConfig } from '../src/physics/config';
import { simulateHead } from '../src/physics/transport';
import type { EnlargerConfig } from '../src/physics/types';

function compactFixture(samplesPerChannel = 8_000): EnlargerConfig {
  const config = createDefaultConfig('6x6');
  config.simulation.gridSize = 16;
  config.simulation.samplesPerChannel = samplesPerChannel;
  config.simulation.maxBounces = 6;
  config.ledPanel.columns = 5;
  config.ledPanel.rows = 5;
  config.ledPanel.widthMm = 75;
  config.ledPanel.heightMm = 75;
  return config;
}

function halfSums(values: Float64Array, size: number): [number, number, number, number] {
  let left = 0;
  let right = 0;
  let top = 0;
  let bottom = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const value = values[y * size + x] ?? 0;
      if (x < size / 2) left += value;
      else right += value;
      if (y < size / 2) top += value;
      else bottom += value;
    }
  }
  return [left, right, top, bottom];
}

describe('mixing-head Monte Carlo transport', () => {
  it('is statistically symmetric for a centered symmetric fixture', () => {
    const config = compactFixture(30_000);
    const result = simulateHead(config);

    for (const channel of result.channels) {
      const [left, right, top, bottom] = halfSums(channel.values, result.gridSize);
      assert.ok(left + right > 0);
      assert.ok(Math.abs(left - right) / (left + right) < 0.06);
      assert.ok(Math.abs(top - bottom) / (top + bottom) < 0.06);
    }
  });

  it('doubles one channel map exactly when its power doubles with identical rays', () => {
    const base = compactFixture(4_000);
    base.ledPanel.powers = [0.5, 1, 1];
    const doubled = structuredClone(base);
    doubled.ledPanel.powers = [1, 1, 1];

    const first = simulateHead(base).channels[0];
    const second = simulateHead(doubled).channels[0];
    for (let index = 0; index < first.values.length; index += 1) {
      assert.equal(second.values[index], (first.values[index] ?? 0) * 2);
      assert.equal(second.variance[index], (first.variance[index] ?? 0) * 4);
    }
  });

  it('returns identical arrays for the same seed and configuration', () => {
    const config = compactFixture(3_000);
    const first = simulateHead(config);
    const second = simulateHead(structuredClone(config));

    assert.deepEqual(first.acceptedSamples, second.acceptedSamples);
    for (let channel = 0; channel < 3; channel += 1) {
      assert.deepEqual(first.channels[channel]?.values, second.channels[channel]?.values);
      assert.deepEqual(first.channels[channel]?.variance, second.channels[channel]?.variance);
    }
  });

  it('keeps black walls and zero-power channels finite', () => {
    const config = compactFixture(1_000);
    config.chamber.wallReflectance = [0, 0, 0];
    config.ledPanel.powers = [0, 0, 0];
    const result = simulateHead(config);

    for (const channel of result.channels) {
      assert.ok(channel.values.every((value) => value === 0 && Number.isFinite(value)));
      assert.ok(channel.variance.every((value) => value === 0 && Number.isFinite(value)));
      assert.ok(Object.values(channel.metrics).every(Number.isFinite));
    }
  });

  it('reports the expected map shape and channel metadata', () => {
    const config = compactFixture(500);
    const result = simulateHead(config);
    assert.equal(result.gridSize, 16);
    assert.equal(result.widthMm, 56);
    assert.equal(result.heightMm, 56);
    assert.equal(result.tracedSamples, 1_500);
    assert.deepEqual(result.channels.map(({ channel }) => channel), ['red', 'green', 'blue']);
    assert.deepEqual(result.channels.map(({ wavelengthNm }) => wavelengthNm), [660, 525, 455]);
    assert.ok(result.acceptedSamples.every((count) => count >= 0 && count <= 500));
  });

  it('rejects non-finite transport coefficients', () => {
    const config = compactFixture(500);
    config.diffusers[0].transmission = Number.NaN;
    assert.throws(() => simulateHead(config), RangeError);
  });
});

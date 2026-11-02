import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CounterSampler } from '../src/physics/prng';
import {
  cosinePowerExponent,
  sampleCosinePowerHemisphere,
} from '../src/physics/sampling';

describe('generalized cosine-lobe sampling', () => {
  it('matches the analytic expected cosine', () => {
    const exponent = 3.5;
    const sampleCount = 50_000;
    let cosineSum = 0;

    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex += 1) {
      const sampler = new CounterSampler(1234, 0, sampleIndex);
      const direction = sampleCosinePowerHemisphere(
        exponent,
        sampler.sample(0),
        sampler.sample(1),
      );
      cosineSum += direction.z;
      assert.ok(Math.abs(Math.hypot(direction.x, direction.y, direction.z) - 1) < 1e-12);
      assert.ok(direction.z >= 0);
    }

    const expected = (exponent + 1) / (exponent + 2);
    assert.ok(Math.abs(cosineSum / sampleCount - expected) < 0.004);
  });

  it('derives the exponent from the half-intensity angle', () => {
    const exponent = cosinePowerExponent(60);
    assert.ok(Math.abs(Math.cos(Math.PI / 3) ** exponent - 0.5) < 1e-12);
  });

  it('rejects invalid lobes instead of returning non-finite vectors', () => {
    assert.throws(() => cosinePowerExponent(0), RangeError);
    assert.throws(() => cosinePowerExponent(90), RangeError);
    assert.throws(() => sampleCosinePowerHemisphere(-1, 0.5, 0.5), RangeError);
  });
});

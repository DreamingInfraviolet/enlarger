import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CounterSampler, hashUint32 } from '../src/physics/prng';

describe('counter sampler', () => {
  it('has a stable golden sequence', () => {
    const sampler = new CounterSampler(42, 1, 7);
    assert.deepEqual(Array.from({ length: 5 }, (_, dimension) => sampler.sample(dimension)), [
      0.7887229451444,
      0.45557894208468497,
      0.4677213809918612,
      0.9623978075105697,
      0.6079476324375719,
    ]);
  });

  it('separates seed, stream, sample and dimension', () => {
    const base = new CounterSampler(9, 0, 0).sample(0);
    assert.notEqual(new CounterSampler(10, 0, 0).sample(0), base);
    assert.notEqual(new CounterSampler(9, 1, 0).sample(0), base);
    assert.notEqual(new CounterSampler(9, 0, 1).sample(0), base);
    assert.notEqual(new CounterSampler(9, 0, 0).sample(1), base);
  });

  it('returns unsigned hashes', () => {
    assert.ok(hashUint32(0) >= 0);
    assert.ok(hashUint32(0xffffffff) <= 0xffffffff);
  });
});

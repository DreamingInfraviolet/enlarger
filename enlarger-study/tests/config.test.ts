import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultConfig, validateConfig } from '../src/physics/config';

describe('default enlarger configuration', () => {
  it('starts as a valid 6x6 enlarger', () => {
    const config = createDefaultConfig();
    assert.deepEqual(validateConfig(config), []);
    assert.equal(config.negative.format, '6x6');
    assert.equal(config.lens.focalLengthMm, 80);
  });

  it('rejects impossible optical ordering', () => {
    const config = createDefaultConfig();
    config.lens.negativeToLensMm = 70;
    assert.ok(validateConfig(config).includes(
      'Negative-to-lens distance must be greater than focal length.',
    ));
  });

  it('rejects non-conserving diffuser coefficients', () => {
    const config = createDefaultConfig();
    config.diffusers[0]!.transmission = 0.9;
    config.diffusers[0]!.reflection = 0.2;
    assert.ok(validateConfig(config).includes(
      'Diffuser 1 transmission and reflection cannot exceed 1.',
    ));
  });
});

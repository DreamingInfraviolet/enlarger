import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  LinearPhotographicPaperResponse,
  applyPaperResponse,
  linearToSrgb,
  srgbToLinear,
} from '../src/physics/paper';
import type { LinearRgbImage } from '../src/physics/projection';

describe('display and approximate paper response', () => {
  it('round-trips linear values through sRGB', () => {
    for (const value of [0, 0.001, 0.01, 0.18, 0.5, 1]) {
      assert.ok(Math.abs(srgbToLinear(linearToSrgb(value)) - value) < 1e-12);
    }
  });

  it('is bounded and darkens monotonically with increasing exposure', () => {
    const response = new LinearPhotographicPaperResponse({ exposureGain: 2, contrast: 1.4 });
    const outputs = [0, 0.1, 0.5, 1, 10, Number.MAX_VALUE, Number.POSITIVE_INFINITY].map((exposure) =>
      response.apply(exposure),
    );

    for (const value of outputs) assert.ok(value >= 0 && value <= 1);
    for (let index = 1; index < outputs.length; index += 1) {
      assert.ok(outputs[index]! <= outputs[index - 1]!);
    }
  });

  it('applies the same replaceable response independently to all channels', () => {
    const source: LinearRgbImage = {
      width: 1,
      height: 1,
      data: new Float64Array([0.25, 0.5, 1]),
    };
    const mapped = applyPaperResponse(source, { apply: (exposure) => 1 - exposure });

    assert.deepEqual([...mapped.data], [0.75, 0.5, 0]);
    assert.deepEqual([...source.data], [0.25, 0.5, 1]);
  });
});

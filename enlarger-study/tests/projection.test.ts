import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultConfig } from '../src/physics/config';
import {
  projectNegativeToPaper,
  sampleImageBilinear,
  type LinearRgbImage,
} from '../src/physics/projection';

function image(width: number, height: number, pixels: number[]): LinearRgbImage {
  return { width, height, data: new Float64Array(pixels) };
}

const whiteBlank = image(2, 2, [
  1, 1, 1, 1, 1, 1,
  1, 1, 1, 1, 1, 1,
]);

describe('negative projection', () => {
  it('bilinearly samples an RGB image', () => {
    const source = image(2, 2, [
      1, 0, 0, 0, 1, 0,
      0, 0, 1, 1, 1, 1,
    ]);

    assert.deepEqual(sampleImageBilinear(source, 0.5, 0.5), [0.5, 0.5, 0.5]);
  });

  it('inverse-maps both axes and reports the projected physical scale', () => {
    const config = createDefaultConfig('35mm');
    config.lens.focalLengthMm = 50;
    config.lens.negativeToLensMm = 60;
    config.lens.lensToPaperMm = 300;
    config.lens.baseBlurMicrons = 0;
    const negative = image(2, 2, [
      1, 0, 0, 0, 1, 0,
      0, 0, 1, 1, 1, 1,
    ]);

    const result = projectNegativeToPaper(config, whiteBlank, negative, {
      outputWidth: 2,
      outputHeight: 2,
      applyFalloff: false,
      applyBlur: false,
    });

    assert.deepEqual([...result.image.data], [
      1, 1, 1, 0, 0, 1,
      0, 1, 0, 1, 0, 0,
    ]);
    assert.equal(result.image.width, 2);
    assert.equal(result.image.height, 2);
    assert.equal(result.magnification, -5);
    assert.equal(result.paperWidthMm, 180);
    assert.equal(result.paperHeightMm, 120);
  });

  it('multiplies white and black transmission by the blank-field RGB illumination', () => {
    const config = createDefaultConfig('6x6');
    config.lens.baseBlurMicrons = 0;
    const blank = image(1, 1, [0.25, 0.5, 0.75]);

    const white = projectNegativeToPaper(config, blank, image(1, 1, [1, 1, 1]), {
      outputWidth: 1,
      outputHeight: 1,
      applyFalloff: false,
      applyBlur: false,
    });
    const black = projectNegativeToPaper(config, blank, image(1, 1, [0, 0, 0]), {
      outputWidth: 1,
      outputHeight: 1,
      applyFalloff: false,
      applyBlur: false,
    });

    assert.deepEqual([...white.image.data], [0.25, 0.5, 0.75]);
    assert.deepEqual([...black.image.data], [0, 0, 0]);
  });

  it('keeps uniform fields uniform through its blur approximation', () => {
    const config = createDefaultConfig('6x6');
    config.lens.lensToPaperMm += 10;
    const uniform = image(3, 3, new Array(27).fill(0.5));

    const result = projectNegativeToPaper(config, uniform, uniform, {
      outputWidth: 3,
      outputHeight: 3,
      applyFalloff: false,
    });

    for (const value of result.image.data) assert.ok(Math.abs(value - 0.25) < 1e-12);
    assert.ok(result.blurSigmaPixels > 0);
  });

  it('rejects non-finite projection geometry instead of producing NaN output', () => {
    const config = createDefaultConfig('6x6');
    config.lens.lensToPaperMm = Number.NaN;

    assert.throws(
      () => projectNegativeToPaper(config, whiteBlank, whiteBlank),
      /finite and positive/,
    );
  });
});

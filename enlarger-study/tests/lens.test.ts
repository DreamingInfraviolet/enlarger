import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDefaultConfig } from '../src/physics/config';
import {
  circularPupilMtf,
  computeFocusDiagnostics,
  cos4Falloff,
  diffractionCutoff,
  focusedImageDistance,
  magnification,
} from '../src/physics/lens';

const closeTo = (actual: number, expected: number, tolerance = 1e-10) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
};

describe('thin-lens diagnostics', () => {
  it('places a 5x projection from a 50 mm lens at u=60 mm and v=300 mm', () => {
    const imageDistance = focusedImageDistance(50, 60);

    closeTo(imageDistance, 300);
    closeTo(magnification(60, imageDistance), -5);
  });

  it('has no defocus circle at focus and grows with paper displacement', () => {
    const config = createDefaultConfig('35mm');
    config.lens.focalLengthMm = 50;
    config.lens.negativeToLensMm = 60;
    config.lens.lensToPaperMm = 300;
    config.lens.fNumber = 8;

    const focused = computeFocusDiagnostics(config);
    closeTo(focused.defocusCircleMm, 0);
    closeTo(focused.workingFNumber, 48);

    config.lens.lensToPaperMm = 330;
    const displaced = computeFocusDiagnostics(config);
    closeTo(displaced.defocusCircleMm, 0.625);
    assert.ok(displaced.defocusCircleMm > focused.defocusCircleMm);
  });

  it('models ideal circular-pupil MTF endpoints and monotonic decline', () => {
    closeTo(circularPupilMtf(0, 100), 1);
    closeTo(circularPupilMtf(100, 100), 0);
    closeTo(circularPupilMtf(120, 100), 0);

    const samples = [0, 20, 40, 60, 80, 100].map((frequency) =>
      circularPupilMtf(frequency, 100),
    );
    for (let index = 1; index < samples.length; index += 1) {
      assert.ok(samples[index]! <= samples[index - 1]!);
    }
  });

  it('lowers diffraction cutoff and MTF50 when the aperture is stopped down', () => {
    const wavelengthNm = 525;
    const openCutoff = diffractionCutoff(wavelengthNm, 32);
    const stoppedCutoff = diffractionCutoff(wavelengthNm, 64);
    assert.ok(stoppedCutoff < openCutoff);

    const open = createDefaultConfig('35mm');
    open.lens.fNumber = 4;
    const stopped = createDefaultConfig('35mm');
    stopped.lens.fNumber = 8;

    const openDiagnostics = computeFocusDiagnostics(open);
    const stoppedDiagnostics = computeFocusDiagnostics(stopped);
    assert.ok(stoppedDiagnostics.mtf50CyclesPerMm[1] < openDiagnostics.mtf50CyclesPerMm[1]);
  });

  it('uses the cos^4 natural field falloff baseline', () => {
    closeTo(cos4Falloff(0), 1);
    closeTo(cos4Falloff(Math.PI / 3), 1 / 16);
    closeTo(cos4Falloff(Math.PI / 2), 0, 1e-12);
  });
});

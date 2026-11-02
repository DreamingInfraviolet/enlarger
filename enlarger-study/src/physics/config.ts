import type { EnlargerConfig, FilmFormat } from './types';

const filmDimensions: Record<FilmFormat, readonly [number, number]> = {
  '35mm': [36, 24],
  '6x6': [56, 56],
};

export function createDefaultConfig(format: FilmFormat = '6x6'): EnlargerConfig {
  const [widthMm, heightMm] = filmDimensions[format];
  const focalLengthMm = format === '6x6' ? 80 : 50;
  const magnification = format === '6x6' ? 5 : 8;
  const negativeToLensMm = focalLengthMm * (1 + 1 / magnification);
  const lensToPaperMm = focalLengthMm * (1 + magnification);

  return {
    ledPanel: {
      widthMm: 90,
      heightMm: 90,
      columns: 9,
      rows: 9,
      powers: [1, 1, 1],
      halfIntensityAngleDeg: 60,
      dieSizeMm: 3,
    },
    chamber: {
      widthMm: 100,
      heightMm: 100,
      depthMm: 60,
      wallReflectance: [0.88, 0.9, 0.92],
    },
    diffusers: [
      {
        distanceFromLedMm: 28,
        transmission: 0.72,
        reflection: 0.18,
        scatterHalfAngleDeg: 38,
      },
      {
        distanceFromLedMm: 46,
        transmission: 0.74,
        reflection: 0.16,
        scatterHalfAngleDeg: 45,
      },
    ],
    negative: {
      format,
      widthMm,
      heightMm,
      distanceFromLedMm: 56,
      inputMode: 'negative-transmittance',
    },
    lens: {
      focalLengthMm,
      fNumber: 8,
      negativeToLensMm,
      lensToPaperMm,
      baseBlurMicrons: 12,
    },
    simulation: {
      gridSize: 96,
      samplesPerChannel: 90_000,
      maxBounces: 8,
      seed: 20260905,
    },
  };
}

export function cloneConfig(config: EnlargerConfig): EnlargerConfig {
  return structuredClone(config);
}

export function applyFilmPreset(config: EnlargerConfig, format: FilmFormat): EnlargerConfig {
  const next = cloneConfig(config);
  const [widthMm, heightMm] = filmDimensions[format];
  const focalLengthMm = format === '6x6' ? 80 : 50;
  const magnification = format === '6x6' ? 5 : 8;

  next.negative = { ...next.negative, format, widthMm, heightMm };
  next.lens = {
    ...next.lens,
    focalLengthMm,
    negativeToLensMm: focalLengthMm * (1 + 1 / magnification),
    lensToPaperMm: focalLengthMm * (1 + magnification),
  };
  return next;
}

export function validateConfig(config: EnlargerConfig): string[] {
  const errors: string[] = [];
  const finitePositive = (value: number) => Number.isFinite(value) && value > 0;

  if (!finitePositive(config.chamber.widthMm) || !finitePositive(config.chamber.heightMm)) {
    errors.push('Chamber dimensions must be finite and positive.');
  }
  if (!finitePositive(config.negative.widthMm) || !finitePositive(config.negative.heightMm)) {
    errors.push('Negative dimensions must be finite and positive.');
  }
  if (
    config.negative.widthMm > config.chamber.widthMm ||
    config.negative.heightMm > config.chamber.heightMm
  ) {
    errors.push('Negative aperture must fit inside the mixing chamber.');
  }
  if (!finitePositive(config.ledPanel.columns) || !finitePositive(config.ledPanel.rows)) {
    errors.push('LED rows and columns must be positive.');
  }
  if (!Number.isInteger(config.ledPanel.columns) || !Number.isInteger(config.ledPanel.rows)) {
    errors.push('LED rows and columns must be integers.');
  }
  if (
    config.diffusers[0].distanceFromLedMm >= config.diffusers[1].distanceFromLedMm ||
    config.diffusers[1].distanceFromLedMm >= config.negative.distanceFromLedMm
  ) {
    errors.push('Optical planes must be ordered LED, diffuser 1, diffuser 2, negative.');
  }
  config.diffusers.forEach((diffuser, index) => {
    if (diffuser.transmission < 0 || diffuser.reflection < 0) {
      errors.push(`Diffuser ${index + 1} coefficients cannot be negative.`);
    }
    if (diffuser.transmission + diffuser.reflection > 1 + Number.EPSILON) {
      errors.push(`Diffuser ${index + 1} transmission and reflection cannot exceed 1.`);
    }
    if (diffuser.scatterHalfAngleDeg <= 0 || diffuser.scatterHalfAngleDeg >= 90) {
      errors.push(`Diffuser ${index + 1} scatter half-angle must be between 0 and 90 degrees.`);
    }
  });
  if (!finitePositive(config.lens.focalLengthMm)) {
    errors.push('Lens focal length must be finite and positive.');
  }
  if (config.lens.negativeToLensMm <= config.lens.focalLengthMm) {
    errors.push('Negative-to-lens distance must be greater than focal length.');
  }
  if (!finitePositive(config.lens.fNumber) || !finitePositive(config.lens.lensToPaperMm)) {
    errors.push('Lens aperture and paper distance must be finite and positive.');
  }
  if (
    !Number.isInteger(config.simulation.gridSize) ||
    config.simulation.gridSize < 16 ||
    config.simulation.gridSize > 512
  ) {
    errors.push('Simulation grid size must be an integer from 16 to 512.');
  }
  if (!Number.isInteger(config.simulation.samplesPerChannel) || config.simulation.samplesPerChannel < 100) {
    errors.push('Samples per channel must be an integer of at least 100.');
  }
  if (!Number.isInteger(config.simulation.seed)) {
    errors.push('Simulation seed must be an integer.');
  }

  const coefficientValues = [
    ...config.ledPanel.powers,
    ...config.chamber.wallReflectance,
  ];
  if (coefficientValues.some((value) => !Number.isFinite(value) || value < 0)) {
    errors.push('Power and reflectance values must be finite and non-negative.');
  }
  if (config.chamber.wallReflectance.some((value) => value > 1)) {
    errors.push('Wall reflectance cannot exceed 1.');
  }

  return errors;
}

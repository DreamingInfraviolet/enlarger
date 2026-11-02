import { validateConfig } from './config';
import { computeIrradianceMetrics } from './metrics';
import { CounterSampler } from './prng';
import { cosinePowerExponent, sampleCosinePowerHemisphere } from './sampling';
import type {
  Channel,
  ChannelMap,
  EnlargerConfig,
  HeadSimulationResult,
  Vec3,
} from './types';
import { add, scale } from './vector';

const CHANNELS: readonly Channel[] = ['red', 'green', 'blue'];
const WAVELENGTHS_NM = [660, 525, 455] as const;
const RAY_EPSILON_MM = 1e-8;
const DIRECTION_EPSILON = 1e-12;

type Surface =
  | { kind: 'diffuser'; index: 0 | 1 }
  | { kind: 'negative' }
  | { kind: 'wall'; normal: Vec3 };

interface Hit {
  distance: number;
  surface: Surface;
}

interface TraceResult {
  x: number;
  y: number;
  weight: number;
}

function nearestHit(config: EnlargerConfig, position: Vec3, direction: Vec3): Hit | undefined {
  let nearest: Hit | undefined;
  const consider = (distance: number, surface: Surface): void => {
    if (
      Number.isFinite(distance) &&
      distance > RAY_EPSILON_MM &&
      (nearest === undefined || distance < nearest.distance)
    ) {
      nearest = { distance, surface };
    }
  };

  if (direction.z > DIRECTION_EPSILON) {
    for (const index of [0, 1] as const) {
      consider(
        (config.diffusers[index].distanceFromLedMm - position.z) / direction.z,
        { kind: 'diffuser', index },
      );
    }
    consider(
      (config.negative.distanceFromLedMm - position.z) / direction.z,
      { kind: 'negative' },
    );
  } else if (direction.z < -DIRECTION_EPSILON) {
    for (const index of [0, 1] as const) {
      consider(
        (config.diffusers[index].distanceFromLedMm - position.z) / direction.z,
        { kind: 'diffuser', index },
      );
    }
    consider(-position.z / direction.z, { kind: 'wall', normal: { x: 0, y: 0, z: 1 } });
  }

  const halfWidth = config.chamber.widthMm / 2;
  if (direction.x > DIRECTION_EPSILON) {
    consider((halfWidth - position.x) / direction.x, {
      kind: 'wall', normal: { x: -1, y: 0, z: 0 },
    });
  } else if (direction.x < -DIRECTION_EPSILON) {
    consider((-halfWidth - position.x) / direction.x, {
      kind: 'wall', normal: { x: 1, y: 0, z: 0 },
    });
  }

  const halfHeight = config.chamber.heightMm / 2;
  if (direction.y > DIRECTION_EPSILON) {
    consider((halfHeight - position.y) / direction.y, {
      kind: 'wall', normal: { x: 0, y: -1, z: 0 },
    });
  } else if (direction.y < -DIRECTION_EPSILON) {
    consider((-halfHeight - position.y) / direction.y, {
      kind: 'wall', normal: { x: 0, y: 1, z: 0 },
    });
  }

  return nearest;
}

function initialPosition(config: EnlargerConfig, sampleIndex: number, sampler: CounterSampler): Vec3 {
  const ledCount = config.ledPanel.columns * config.ledPanel.rows;
  const ledIndex = sampleIndex % ledCount;
  const column = ledIndex % config.ledPanel.columns;
  const row = Math.floor(ledIndex / config.ledPanel.columns);
  const centerX = ((column + 0.5) / config.ledPanel.columns - 0.5) * config.ledPanel.widthMm;
  const centerY = ((row + 0.5) / config.ledPanel.rows - 0.5) * config.ledPanel.heightMm;
  return {
    x: centerX + (sampler.sample(0) - 0.5) * config.ledPanel.dieSizeMm,
    y: centerY + (sampler.sample(1) - 0.5) * config.ledPanel.dieSizeMm,
    z: 0,
  };
}

function traceRay(
  config: EnlargerConfig,
  channelIndex: number,
  sampleIndex: number,
  emissionExponent: number,
  diffuserExponents: readonly [number, number],
): TraceResult | undefined {
  const sampler = new CounterSampler(config.simulation.seed, channelIndex, sampleIndex);
  let dimension = 2;
  const next = (): number => sampler.sample(dimension++);
  let position = initialPosition(config, sampleIndex, sampler);
  let direction = sampleCosinePowerHemisphere(emissionExponent, next(), next());
  let weight = 1;
  let bounceCount = 0;
  const maxEvents = 16 + config.simulation.maxBounces * 4;

  for (let eventCount = 0; eventCount < maxEvents; eventCount += 1) {
    const hit = nearestHit(config, position, direction);
    if (hit === undefined) return undefined;
    position = add(position, scale(direction, hit.distance));

    if (hit.surface.kind === 'negative') {
      const inside =
        Math.abs(position.x) <= config.negative.widthMm / 2 &&
        Math.abs(position.y) <= config.negative.heightMm / 2;
      return inside ? { x: position.x, y: position.y, weight } : undefined;
    }

    if (hit.surface.kind === 'diffuser') {
      const diffuser = config.diffusers[hit.surface.index];
      const eventSample = next();
      const forward = direction.z >= 0 ? 1 : -1;
      if (eventSample < diffuser.transmission) {
        direction = sampleCosinePowerHemisphere(
          diffuserExponents[hit.surface.index],
          next(),
          next(),
          { x: 0, y: 0, z: forward },
        );
      } else if (eventSample < diffuser.transmission + diffuser.reflection) {
        bounceCount += 1;
        if (bounceCount > config.simulation.maxBounces) return undefined;
        direction = sampleCosinePowerHemisphere(
          diffuserExponents[hit.surface.index],
          next(),
          next(),
          { x: 0, y: 0, z: -forward },
        );
      } else {
        return undefined;
      }
    } else {
      weight *= config.chamber.wallReflectance[channelIndex] ?? 0;
      bounceCount += 1;
      if (weight <= 0 || bounceCount > config.simulation.maxBounces) return undefined;
      direction = sampleCosinePowerHemisphere(1, next(), next(), hit.surface.normal);
    }

    position = add(position, scale(direction, RAY_EPSILON_MM * 2));
  }

  return undefined;
}

function ensureValidConfig(config: EnlargerConfig): void {
  const errors = validateConfig(config);
  const finitePositive = (value: number): boolean => Number.isFinite(value) && value > 0;
  if (!finitePositive(config.ledPanel.widthMm) || !finitePositive(config.ledPanel.heightMm)) {
    errors.push('LED panel dimensions must be finite and positive.');
  }
  if (!finitePositive(config.chamber.depthMm)) {
    errors.push('Chamber depth must be finite and positive.');
  }
  if (!finitePositive(config.negative.distanceFromLedMm)) {
    errors.push('Negative distance must be finite and positive.');
  }
  if (config.diffusers.some(({ distanceFromLedMm }) => !finitePositive(distanceFromLedMm))) {
    errors.push('Diffuser distances must be finite and positive.');
  }
  if (config.diffusers.some(({ transmission, reflection }) =>
    !Number.isFinite(transmission) || !Number.isFinite(reflection))) {
    errors.push('Diffuser coefficients must be finite.');
  }
  if (!Number.isInteger(config.simulation.maxBounces) || config.simulation.maxBounces < 0) {
    errors.push('Maximum bounce count must be a non-negative integer.');
  }
  if (!Number.isFinite(config.ledPanel.dieSizeMm) || config.ledPanel.dieSizeMm <= 0) {
    errors.push('LED die size must be finite and positive.');
  }
  if (
    !Number.isFinite(config.ledPanel.halfIntensityAngleDeg) ||
    config.ledPanel.halfIntensityAngleDeg <= 0 ||
    config.ledPanel.halfIntensityAngleDeg >= 90
  ) {
    errors.push('LED half-intensity angle must be between 0 and 90 degrees.');
  }
  if (config.negative.distanceFromLedMm > config.chamber.depthMm) {
    errors.push('Negative plane must fit inside the chamber depth.');
  }
  const outerLedX = config.ledPanel.widthMm / 2 -
    config.ledPanel.widthMm / (2 * config.ledPanel.columns) + config.ledPanel.dieSizeMm / 2;
  const outerLedY = config.ledPanel.heightMm / 2 -
    config.ledPanel.heightMm / (2 * config.ledPanel.rows) + config.ledPanel.dieSizeMm / 2;
  if (outerLedX > config.chamber.widthMm / 2 || outerLedY > config.chamber.heightMm / 2) {
    errors.push('Every LED die must fit inside the chamber footprint.');
  }
  if (errors.length > 0) throw new RangeError(errors.join(' '));
}

function simulateChannel(
  config: EnlargerConfig,
  channelIndex: number,
  emissionExponent: number,
  diffuserExponents: readonly [number, number],
): {
  map: ChannelMap;
  accepted: number;
} {
  const { gridSize, samplesPerChannel } = config.simulation;
  const cellCount = gridSize * gridSize;
  const sums = new Float64Array(cellCount);
  const squaredSums = new Float64Array(cellCount);
  const cellArea = config.negative.widthMm * config.negative.heightMm / cellCount;
  let accepted = 0;

  for (let sampleIndex = 0; sampleIndex < samplesPerChannel; sampleIndex += 1) {
    const result = traceRay(
      config,
      channelIndex,
      sampleIndex,
      emissionExponent,
      diffuserExponents,
    );
    if (result === undefined) continue;
    accepted += 1;
    const normalizedX = (result.x / config.negative.widthMm) + 0.5;
    const normalizedY = (result.y / config.negative.heightMm) + 0.5;
    const x = Math.min(gridSize - 1, Math.max(0, Math.floor(normalizedX * gridSize)));
    const y = Math.min(gridSize - 1, Math.max(0, Math.floor(normalizedY * gridSize)));
    const index = y * gridSize + x;
    const density = result.weight / cellArea;
    sums[index] = (sums[index] ?? 0) + density;
    squaredSums[index] = (squaredSums[index] ?? 0) + density * density;
  }

  const power = config.ledPanel.powers[channelIndex] ?? 0;
  const values = new Float64Array(cellCount);
  const variance = new Float64Array(cellCount);
  for (let index = 0; index < cellCount; index += 1) {
    const sum = sums[index] ?? 0;
    const unitMean = sum / samplesPerChannel;
    const unitVarianceOfMean = samplesPerChannel > 1
      ? Math.max(0, ((squaredSums[index] ?? 0) / samplesPerChannel - unitMean * unitMean) /
        (samplesPerChannel - 1))
      : 0;
    values[index] = unitMean * power;
    variance[index] = unitVarianceOfMean * power * power;
  }

  return {
    map: {
      channel: CHANNELS[channelIndex] ?? 'red',
      wavelengthNm: WAVELENGTHS_NM[channelIndex] ?? 660,
      values,
      variance,
      metrics: computeIrradianceMetrics(values, gridSize),
    },
    accepted,
  };
}

export function simulateHead(config: EnlargerConfig): HeadSimulationResult {
  ensureValidConfig(config);
  const emissionExponent = cosinePowerExponent(config.ledPanel.halfIntensityAngleDeg);
  const diffuserExponents = config.diffusers.map(({ scatterHalfAngleDeg }) =>
    cosinePowerExponent(scatterHalfAngleDeg)) as [number, number];
  const red = simulateChannel(config, 0, emissionExponent, diffuserExponents);
  const green = simulateChannel(config, 1, emissionExponent, diffuserExponents);
  const blue = simulateChannel(config, 2, emissionExponent, diffuserExponents);

  return {
    gridSize: config.simulation.gridSize,
    widthMm: config.negative.widthMm,
    heightMm: config.negative.heightMm,
    channels: [red.map, green.map, blue.map],
    acceptedSamples: [red.accepted, green.accepted, blue.accepted],
    tracedSamples: config.simulation.samplesPerChannel * 3,
    seed: config.simulation.seed,
  };
}

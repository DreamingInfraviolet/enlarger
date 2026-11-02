const UINT32_SCALE = 1 / 0x1_0000_0000;

export function hashUint32(value: number): number {
  let state = (value + 0x9e3779b9) >>> 0;
  state = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
  state = Math.imul(state ^ (state >>> 15), 0x735a2d97);
  return (state ^ (state >>> 15)) >>> 0;
}

function combine(seed: number, stream: number, sample: number, dimension: number): number {
  let state = hashUint32(seed >>> 0);
  state = hashUint32(state ^ Math.imul(stream >>> 0, 0xa511e9b3));
  state = hashUint32(state ^ Math.imul(sample >>> 0, 0x63d83595));
  return hashUint32(state ^ Math.imul(dimension >>> 0, 0x9e3779b1));
}

export class CounterSampler {
  constructor(
    private readonly seed: number,
    private readonly stream: number,
    private readonly sampleIndex: number,
  ) {}

  sample(dimension: number): number {
    return combine(this.seed, this.stream, this.sampleIndex, dimension) * UINT32_SCALE;
  }
}

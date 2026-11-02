export type Channel = 'red' | 'green' | 'blue';
export type RgbTriplet = [red: number, green: number, blue: number];
export type FilmFormat = '35mm' | '6x6';

export interface LedPanelConfig {
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
  powers: RgbTriplet;
  halfIntensityAngleDeg: number;
  dieSizeMm: number;
}

export interface ChamberConfig {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  wallReflectance: RgbTriplet;
}

export interface DiffuserConfig {
  distanceFromLedMm: number;
  transmission: number;
  reflection: number;
  scatterHalfAngleDeg: number;
}

export interface NegativeConfig {
  format: FilmFormat;
  widthMm: number;
  heightMm: number;
  distanceFromLedMm: number;
  inputMode: 'negative-transmittance' | 'positive-image';
}

export interface LensConfig {
  focalLengthMm: number;
  fNumber: number;
  negativeToLensMm: number;
  lensToPaperMm: number;
  baseBlurMicrons: number;
}

export interface SimulationConfig {
  gridSize: number;
  samplesPerChannel: number;
  maxBounces: number;
  seed: number;
}

export interface EnlargerConfig {
  ledPanel: LedPanelConfig;
  chamber: ChamberConfig;
  diffusers: [DiffuserConfig, DiffuserConfig];
  negative: NegativeConfig;
  lens: LensConfig;
  simulation: SimulationConfig;
}

export interface IrradianceMetrics {
  mean: number;
  minimum: number;
  maximum: number;
  rmsDeviationPercent: number;
  minMaxRatio: number;
  cornerToCenterRatio: number;
}

export interface ChannelMap {
  channel: Channel;
  wavelengthNm: number;
  values: Float64Array;
  variance: Float64Array;
  metrics: IrradianceMetrics;
}

export interface HeadSimulationResult {
  gridSize: number;
  widthMm: number;
  heightMm: number;
  channels: [ChannelMap, ChannelMap, ChannelMap];
  acceptedSamples: [number, number, number];
  tracedSamples: number;
  seed: number;
}

export interface FocusDiagnostics {
  focusedImageDistanceMm: number;
  actualImageDistanceMm: number;
  magnification: number;
  workingFNumber: number;
  defocusCircleMm: number;
  diffractionCutoffCyclesPerMm: RgbTriplet;
  mtf50CyclesPerMm: RgbTriplet;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

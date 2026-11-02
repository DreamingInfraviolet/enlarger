# Enlarger Lab architecture

Enlarger Lab is a local-first engineering simulator for an RGB diffusion
enlarger. Its primary result is the relative irradiance arriving at an ideal
paper plane. The developed-paper chemistry is intentionally outside the first
version.

## Fidelity boundary

The simulator is intended to be quantitatively useful for relative design
comparisons: illumination uniformity, RGB channel balance, geometry, ideal
focus, diffraction, and natural falloff. It does not claim absolute exposure
time without measured optical flux, or the aberration performance of a named
multi-element lens without measured lens data.

The approximate print view applies a replaceable display response to linear
paper-plane exposure. It is a visualization of the engineering result, not a
prediction of developed RA-4 or variable-contrast paper.

## One source of geometry truth

`EnlargerConfig` is serializable and drives both the physics calculation and
the Three.js schematic. Optical code does not depend on Three.js or browser
APIs.

```text
EnlargerConfig
   |-- physics/  deterministic math and transport
   |-- worker/   batched simulation off the UI thread
   |-- scene/    Three.js schematic only
   `-- ui/       controls, plots, heatmaps, preview
```

## Physical model

- Three independent emitter channels use nominal wavelengths of 660, 525,
  and 455 nm. These are channel labels unless measured spectra are supplied.
- Emitters use a generalized Lambertian angular distribution derived from a
  configurable half-intensity angle.
- Chamber walls are diffuse reflectors with configurable RGB reflectance.
- Each diffuser is a thin empirical transmitting/scattering interface with
  transmission and scattering controls.
- Transport terminates at the negative plane and records per-channel relative
  irradiance plus sampling uncertainty.
- Detailed negative imagery is inverse-mapped through a paraxial thin lens and
  multiplied by the blank-field illumination. This separates expensive head
  transport from deterministic image projection.
- Lens diagnostics use the Gaussian lens equation, finite-conjugate working
  f-number, geometric defocus circle, ideal circular-aperture diffraction MTF,
  and baseline cos^4 field falloff.

## Numerical contracts

- A specified counter-based PRNG replaces `Math.random()`.
- Simulation identity includes the full config, quality, and seed.
- Superseded worker jobs may finish, but only the newest job may update UI
  state.
- Numeric maps remain linear. Heatmaps are false color; visual previews are
  converted to display sRGB only at the final presentation step.
- Invalid geometry never produces a new result containing NaN or infinity.

## Initial implementation units

1. Project scaffold, typed configuration, deterministic sampling primitives.
2. RGB mixing-head Monte Carlo model and irradiance metrics.
3. Thin-lens projection, focus/falloff/MTF diagnostics, and paper response.
4. Worker orchestration, interactive controls, 3D rig, plots, and print view.
5. Unit, integration, build, and browser verification.

## Explicitly deferred

- RA-4 or B&W sensitometry and development chemistry
- Measured spectral power distributions and continuous spectral transport
- Absolute seconds/lux/joules before physical calibration
- Optical interpretation of imported STL/3MF/CAD meshes
- Real enlarger-lens prescriptions, flare, distortion, and field curvature

import FFT from "fft.js";

const N = 64;
const ACTUATORS = 5;
const SENSOR = 4;

function gaussianRandom() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// A finite sum of spatial Fourier modes with Kolmogorov-like f^(-11/6)
// amplitude weighting. This is a teaching approximation, not a full
// von Karman screen generator with subharmonics or frozen-flow layers.
function makePhaseScreen(strength, r0) {
  const phase = Array.from({ length: N }, () => new Float32Array(N));
  const modes = [];
  for (let kx = -8; kx <= 8; kx++) {
    for (let ky = -8; ky <= 8; ky++) {
      const f2 = kx * kx + ky * ky;
      if (f2 === 0) continue;
      const amplitude = Math.pow(f2, -11 / 12) * gaussianRandom();
      const angle = Math.random() * Math.PI * 2;
      modes.push({ kx, ky, amplitude, angle });
    }
  }
  const scale = strength * Math.pow(0.15 / r0, 5 / 6);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let value = 0;
      for (const mode of modes) {
        value += mode.amplitude * Math.cos(
          2 * Math.PI * (mode.kx * x / N + mode.ky * y / N) + mode.angle
        );
      }
      phase[y][x] = value * scale * 5.5;
    }
  }
  // Remove piston (mean phase), which does not affect image quality.
  const mean = phase.flatMap((row) => Array.from(row)).reduce((a, b) => a + b, 0) / (N * N);
  for (const row of phase) for (let x = 0; x < N; x++) row[x] -= mean;
  return phase;
}

function sensorSlopes(phase) {
  const slopes = [];
  for (let sy = 0; sy < SENSOR; sy++) {
    for (let sx = 0; sx < SENSOR; sx++) {
      const x = Math.round((sx + 0.5) * N / SENSOR);
      const y = Math.round((sy + 0.5) * N / SENSOR);
      slopes.push((phase[y][Math.min(N - 1, x + 1)] - phase[y][Math.max(0, x - 1)]) / 2);
    }
  }
  return slopes;
}

function fitMirror(phase, enabled) {
  const commands = new Float32Array(ACTUATORS * ACTUATORS);
  const surface = Array.from({ length: N }, () => new Float32Array(N));
  if (!enabled) return { commands, surface, residual: phase.map((row) => Float32Array.from(row)) };

  const sigma = N / (ACTUATORS * 1.35);
  const bases = [];
  for (let ay = 0; ay < ACTUATORS; ay++) {
    for (let ax = 0; ax < ACTUATORS; ax++) {
      const cx = (ax + 0.5) * N / ACTUATORS;
      const cy = (ay + 0.5) * N / ACTUATORS;
      const basis = Array.from({ length: N }, (_, y) =>
        Float32Array.from({ length: N }, (_, x) =>
          Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sigma * sigma))
        )
      );
      bases.push(basis);
    }
  }

  // Coordinate-descent fit of actuator influence functions to the negative
  // atmospheric phase. Mirror commands are represented in phase radians;
  // surface displacement is converted using the reflective 4πh/λ relation.
  const residual = phase.map((row) => Float32Array.from(row));
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < bases.length; i++) {
      let numerator = 0, denominator = 0;
      const basis = bases[i];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        numerator += residual[y][x] * basis[y][x];
        denominator += basis[y][x] * basis[y][x];
      }
      const delta = denominator ? numerator / denominator : 0;
      commands[i] += delta;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        residual[y][x] -= delta * basis[y][x];
      }
    }
  }
  // Store the phase-equivalent mirror shape for visualization. Physical
  // surface height is h = phase * wavelength / (4π), applied in the UI label.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let value = 0;
      for (let i = 0; i < bases.length; i++) value += commands[i] * bases[i][y][x];
      surface[y][x] = -value;
    }
  }
  return { commands, surface, residual };
}

function fft2dIntensity(phase) {
  const fft = new FFT(N);
  const rowInput = fft.createComplexArray();
  const rowOutput = fft.createComplexArray();
  const grid = Array.from({ length: N }, () => new Float64Array(N * 2));
  const pupilRadius = N * 0.47;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - (N - 1) / 2, dy = y - (N - 1) / 2;
      const inside = dx * dx + dy * dy <= pupilRadius * pupilRadius;
      const i = x * 2;
      rowInput[i] = inside ? Math.cos(phase[y][x]) : 0;
      rowInput[i + 1] = inside ? Math.sin(phase[y][x]) : 0;
    }
    fft.transform(rowOutput, rowInput);
    grid[y].set(rowOutput);
  }
  const columnInput = fft.createComplexArray();
  const columnOutput = fft.createComplexArray();
  const output = Array.from({ length: N }, () => new Float32Array(N));
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      columnInput[y * 2] = grid[y][x * 2];
      columnInput[y * 2 + 1] = grid[y][x * 2 + 1];
    }
    fft.transform(columnOutput, columnInput);
    for (let y = 0; y < N; y++) {
      const re = columnOutput[y * 2], im = columnOutput[y * 2 + 1];
      // fftshift: move zero spatial frequency to the center of the displayed PSF.
      const shiftedY = (y + N / 2) % N;
      const shiftedX = (x + N / 2) % N;
      output[shiftedY][shiftedX] = re * re + im * im;
    }
  }
  // Normalize total energy, not peak intensity. This keeps peak ratios
  // meaningful when comparing turbulent and diffraction-limited PSFs.
  let total = 0;
  for (const row of output) for (const value of row) total += value;
  if (total > 0) for (const row of output) for (let x = 0; x < N; x++) row[x] /= total;
  return output;
}

function zeroPhase() {
  return Array.from({ length: N }, () => new Float32Array(N));
}

function rms(matrix) {
  let sum = 0, count = 0;
  for (const row of matrix) for (const value of row) { sum += value * value; count++; }
  return Math.sqrt(sum / count);
}

export function createAdaptiveOpticsSimulation() {
  return {
    run(config) {
      const phaseScreen = makePhaseScreen(config.turbulence, config.r0);
      const measured = sensorSlopes(phaseScreen);
      const mirror = fitMirror(phaseScreen, config.aoEnabled);
      const idealPSF = fft2dIntensity(zeroPhase());
      const beforePSF = fft2dIntensity(phaseScreen);
      const afterPSF = fft2dIntensity(mirror.residual);
      const residualRms = rms(mirror.residual);
      const idealPeak = Math.max(...idealPSF.flatMap((row) => Array.from(row)));
      const correctedPeak = Math.max(...afterPSF.flatMap((row) => Array.from(row)));
      const strehl = idealPeak > 0 ? Math.min(1, Math.max(0, correctedPeak / idealPeak)) : 0;
      return {
        phaseScreen,
        sensorSlopes: measured,
        actuatorCommands: Array.from(mirror.commands),
        mirrorSurface: mirror.surface,
        residualRms,
        strehl,
        idealPSF,
        beforePSF,
        afterPSF,
        wavelengthNm: config.wavelengthNm,
        aperture: config.aperture
      };
    }
  };
}
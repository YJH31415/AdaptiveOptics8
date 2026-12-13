import "./styles.css";
import { createAdaptiveOpticsSimulation } from "./optics/adaptive-optics.js";
import { createSurfaceView } from "./rendering/surface-view.js";
import { initializeStellarium } from "./astronomy/stellarium-engine.js";

const $ = (id) => document.getElementById(id);
const simulation = createAdaptiveOpticsSimulation();
let latestResult = null;
let wavefrontView = null;
let mirrorView = null;

const now = new Date();
$("date").value = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0")
].join("-");

function observationDate() {
  const [year, month, day] = $("date").value.split("-").map(Number);
  const [hour, minute, second = 0] = $("time").value.split(":").map(Number);
  // The form is interpreted in the observer's local time zone.
  return new Date(year, month - 1, day, hour, minute, second);
}

function drawPsf(canvas, psf, tint = [120, 190, 255]) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = "#050b16";
  ctx.fillRect(0, 0, w, h);
  const image = ctx.createImageData(w, h);
  const size = psf.length;
  const max = Math.max(...psf.flatMap((row) => Array.from(row)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.min(size - 1, Math.floor(x / w * size));
      const sy = Math.min(size - 1, Math.floor(y / h * size));
      const value = Math.pow(psf[sy][sx] / (max || 1), 0.42);
      const i = (y * w + x) * 4;
      image.data[i] = tint[0] * value;
      image.data[i + 1] = tint[1] * value;
      image.data[i + 2] = tint[2] * value;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function renderMatrix(target, values, columns) {
  const root = $(target);
  root.replaceChildren();
  values.forEach((value, index) => {
    const cell = document.createElement("span");
    cell.className = "matrix-cell";
    cell.textContent = Number(value).toFixed(2);
    const intensity = Math.min(1, Math.abs(value) / (Math.max(...values.map(Math.abs)) || 1));
    cell.style.background = value >= 0
      ? `rgba(63, 196, 190, ${0.08 + intensity * 0.48})`
      : `rgba(245, 117, 102, ${0.08 + intensity * 0.48})`;
    root.append(cell);
  });
  root.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
}

function readConfig() {
  return {
    turbulence: Number($("turbulence").value),
    r0: Number($("r0").value),
    wavelengthNm: Number($("wavelength").value),
    aperture: Number($("aperture").value),
    aoEnabled: $("ao-enabled").checked
  };
}

function updateLabels() {
  const t = Number($("turbulence").value);
  $("turbulence-value").textContent = t < 0.9 ? "약함" : t < 1.7 ? "보통" : "강함";
  $("r0-value").textContent = `${Number($("r0").value).toFixed(2)} m`;
  $("wavelength-value").textContent = `${$("wavelength").value} nm`;
  $("aperture-value").textContent = `${Number($("aperture").value).toFixed(1)} m`;
}

function runSimulation() {
  updateLabels();
  $("simulation-status").textContent = "파면·센서·거울·PSF 계산 중…";
  requestAnimationFrame(() => {
    try {
      latestResult = simulation.run(readConfig());
      drawPsf($("before-image"), latestResult.beforePSF, [255, 157, 115]);
      drawPsf($("after-image"), latestResult.afterPSF, [94, 224, 218]);
      drawPsf($("ideal-image"), latestResult.idealPSF, [190, 205, 255]);
      renderMatrix("sensor-matrix", latestResult.sensorSlopes, 4);
      renderMatrix("actuator-matrix", latestResult.actuatorCommands, 5);
      $("strehl-value").textContent = latestResult.strehl.toFixed(3);
      $("rms-value").textContent = `${latestResult.residualRms.toFixed(3)} rad`;
      $("simulation-status").textContent = $("ao-enabled").checked
        ? "적응 광학 보정 계산 완료"
        : "적응 광학 OFF — 보정 전 파면과 동일한 결과";
      wavefrontView?.update(latestResult.phaseScreen);
      mirrorView?.update(latestResult.mirrorSurface);
    } catch (error) {
      console.error(error);
      $("simulation-status").textContent = `계산 오류: ${error.message}`;
    }
  });
}

function applyObservation() {
  const date = observationDate();
  $("sky-time-label").textContent = date.toLocaleString("ko-KR");
  $("simulation-status").textContent = "관측 시각이 변경되었습니다. 천체 위치 연동은 엔진 연결 후 활성화됩니다.";
  window.dispatchEvent(new CustomEvent("observation-change", {
    detail: {
      location: $("location-name").value,
      latitude: Number($("latitude").value),
      longitude: Number($("longitude").value),
      date
    }
  }));
}

$("apply-observation").addEventListener("click", applyObservation);
$("run-simulation").addEventListener("click", runSimulation);
["turbulence", "r0", "wavelength", "aperture", "ao-enabled"].forEach((id) => {
  $(id).addEventListener("input", runSimulation);
  $(id).addEventListener("change", runSimulation);
});

wavefrontView = createSurfaceView($("wavefront-3d"), { color: 0x3dc6bd, title: "대기 파면" });
mirrorView = createSurfaceView($("mirror-3d"), { color: 0x8b9dff, title: "변형 거울" });

$("center-object").addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("stellarium-center-selection"));
});
$("reset-view").addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("stellarium-reset-view"));
});

initializeStellarium({
  canvas: $("stellarium-canvas"),
  onStatus(status, message) {
    $("stellarium-status").textContent = status;
    $("system-status").textContent = message;
  },
  onSelection(object) {
    $("object-name").textContent = object.name || "이름 없는 천체";
    $("object-type").textContent = object.type || "천체";
    $("object-altitude").textContent = object.altitude ?? "—";
    $("object-azimuth").textContent = object.azimuth ?? "—";
    $("object-ra").textContent = object.ra ?? "—";
    $("object-dec").textContent = object.dec ?? "—";
    $("center-object").disabled = false;
    $("selected-source").textContent = `선택 천체: ${object.name || "이름 없음"} · 영상 모델 연결 대기`;
  }
});

applyObservation();
runSimulation();

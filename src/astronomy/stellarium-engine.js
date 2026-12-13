/**
 * Stellarium Web Engine adapter.
 *
 * The engine is intentionally loaded from a local vendor directory. The
 * official engine requires its matching JavaScript + WASM build and sky data.
 * Do not replace a failed engine with a fake "loaded" state.
 */
export function initializeStellarium({ canvas, onStatus, onSelection }) {
  const base = import.meta.env.BASE_URL;
  const scriptUrl = `${base}vendor/stellarium/stellarium-web-engine.js`;
  const wasmUrl = `${base}vendor/stellarium/stellarium-web-engine.wasm`;

  const showFallback = (reason) => {
    onStatus?.("엔진 미연결", reason);
    const fallback = document.getElementById("sky-fallback");
    if (fallback) fallback.hidden = false;
  };

  onStatus?.("엔진 확인 중", "Stellarium 엔진 파일 확인 중");

  fetch(scriptUrl, { method: "HEAD" })
    .then((response) => {
      if (!response.ok) throw new Error("엔진 JavaScript 파일을 찾을 수 없습니다.");
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = scriptUrl;
        script.onload = resolve;
        script.onerror = () => reject(new Error("Stellarium 엔진 스크립트 로드 실패"));
        document.head.append(script);
      });
    })
    .then(() => {
      if (typeof window.StelWebEngine !== "function") {
        throw new Error("StelWebEngine 초기화 함수를 찾을 수 없습니다.");
      }
      window.StelWebEngine({
        wasmFile: wasmUrl,
        canvas,
        onReady: (stel) => {
          window.stellariumInstance = stel;
          const fallback = document.getElementById("sky-fallback");
          if (fallback) fallback.hidden = true;
          onStatus?.("엔진 준비 완료", "Stellarium 엔진 준비 완료");

          // Keep this adapter as the only place that talks to the engine API.
          // Sky data sources must be configured with the matching official data
          // bundle before the engine can render a complete sky.
          try {
            stel.change?.((obj) => {
              const selection = stel.core?.selection;
              if (!selection || obj?.attr === "hovered") return;
              const names = selection.designations?.() || [];
              const info = selection.getInfo?.("radec") || [];
              onSelection?.({
                name: names[0]?.replace(/^NAME /, "") || "선택 천체",
                type: selection.type || "천체",
                ra: Array.isArray(info) ? info[0]?.toFixed?.(3) : "—",
                dec: Array.isArray(info) ? info[1]?.toFixed?.(3) : "—"
              });
            });
          } catch (error) {
            console.warn("Stellarium selection listener setup:", error);
          }
        },
        onError: (error) => showFallback(`Stellarium 초기화 실패: ${String(error)}`)
      });
    })
    .catch((error) => showFallback(`${error.message} public/vendor/stellarium/ 경로에 공식 빌드 파일을 설치해야 합니다.`));

  window.addEventListener("observation-change", (event) => {
    const stel = window.stellariumInstance;
    if (!stel) return;
    const { latitude, longitude, date } = event.detail;
    try {
      // The official engine's observer/time APIs vary by engine build.
      // This hook is deliberately isolated until the pinned build is installed.
      console.info("Observation update requested", { latitude, longitude, date });
    } catch (error) {
      console.error("Stellarium observation update failed:", error);
    }
  });

  window.addEventListener("stellarium-center-selection", () => {
    const stel = window.stellariumInstance;
    if (!stel?.core?.selection) return;
    console.info("Center selected object using the pinned engine API.");
  });
  window.addEventListener("stellarium-reset-view", () => {
    console.info("Reset view requested.");
  });
}
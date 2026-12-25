// ============================================================
// HERO IMAGE — PUBLIC window.HeroFX API
// ============================================================

import { CONFIG } from "./config.js";
import { clamp } from "./utils.js";

export function createHeroFXApi({
  canvas,
  state,
  device,
  uniforms,
  effects,
  physics,
  callbacks,
}) {
  return {
    // Existing API.
    reassemble: effects.reassembleParticles,
    setReducedEffects: callbacks.setReducedEffects,

    // High-definition comparison mode.
    setPhotoMode: callbacks.setPhotoMode,

    // Morph controls.
    morphTo: effects.morphTo,
    toggleMorph: effects.toggleMorph,

    showPortrait() {
      effects.morphTo("portrait");
    },

    showInitials() {
      effects.morphTo("initials");
    },

    // Individual effects.
    triggerRipple: effects.triggerRipple,
    triggerLightSweep: effects.triggerLightSweep,

    setEdgeDust(enabled) {
      CONFIG.edgeDust.enabled = Boolean(enabled);
      if (!enabled) {
        uniforms.uEdgeDust.value = 0;
      }
      callbacks.start();
    },

    setSpotlight(enabled) {
      CONFIG.spotlight.enabled = Boolean(enabled);
      callbacks.start();
    },

    setMagnetic(enabled) {
      CONFIG.magnetic.enabled = Boolean(enabled);
      callbacks.start();
    },

    setBreathing(enabled) {
      CONFIG.idle.enabled = Boolean(enabled);
      callbacks.start();
    },

    setTilt(enabled) {
      CONFIG.tilt.enabled = Boolean(enabled);
      callbacks.start();
    },

    setScrollEffects(enabled) {
      CONFIG.scroll.enabled = Boolean(enabled);
      effects.updateScrollTarget();
      callbacks.start();
    },

    setColorMemoryDuration(seconds) {
      CONFIG.spotlight.memoryDuration = clamp(Number(seconds) || 1.35, 0.1, 8);
    },

    setSpotlightRadius(radius) {
      CONFIG.spotlight.radius = clamp(Number(radius) || 100, 15, 250);
    },

    // High-definition quality controls.
    setPointSize(size) {
      CONFIG.performance.pointSize = clamp(Number(size) || 1, 0.5, 4);
      uniforms.uPointSize.value = CONFIG.performance.pointSize;
      callbacks.requestStaticRender();
    },

    setMinimumCoverage(value) {
      CONFIG.performance.minimumCoverage = clamp(Number(value) || 1.08, 0.8, 2);
      uniforms.uMinimumCoverage.value = CONFIG.performance.minimumCoverage;
      callbacks.requestStaticRender();
    },

    setDepthRelief(value) {
      if (!state.geometry || !state.targetPositions) {
        return;
      }

      const depth = Number(value);
      if (!Number.isFinite(depth)) {
        return;
      }

      CONFIG.portrait.depthRelief = clamp(depth, 0, 15);
      CONFIG.portrait.flatPortrait = CONFIG.portrait.depthRelief === 0;

      const colors = state.geometry.attributes.aColor.array;
      const relief = CONFIG.portrait.depthRelief * state.originalImageScale;

      for (let i = 0; i < state.particleCount; i++) {
        const j = i * 3;
        const luminance =
          0.299 * colors[j] + 0.587 * colors[j + 1] + 0.114 * colors[j + 2];
        state.targetPositions[j + 2] = (luminance - 0.5) * relief;
      }

      state.geometry.attributes.position.needsUpdate = true;
      callbacks.requestStaticRender();
    },

    setRestingSaturation(value) {
      const saturation = Number(value);
      if (!Number.isFinite(saturation)) {
        return;
      }

      CONFIG.spotlight.restingSaturation = clamp(saturation, 0, 1);
      uniforms.uRestingSaturation.value = CONFIG.spotlight.restingSaturation;
      callbacks.requestStaticRender();
    },

    resetPortrait() {
      callbacks.resetInteractions();
      physics.clear();
      effects.clearWaves();
      effects.clearDisplacementEffects();
      effects.morphTo("portrait");
      callbacks.requestStaticRender();
      callbacks.start();
    },

    // Rendering diagnostics.
    getStats() {
      return {
        sourceResolution: `${state.sourceWidth} × ${state.sourceHeight}`,
        sampledResolution: `${state.sampledWidth} × ${state.sampledHeight}`,
        drawingBuffer: `${canvas.width} × ${canvas.height}`,
        displayResolution: `${canvas.clientWidth} × ${canvas.clientHeight}`,

        nativeSampling:
          state.sourceWidth > 0 &&
          state.sourceWidth === state.sampledWidth &&
          state.sourceHeight === state.sampledHeight,

        originalVisiblePixels: state.originalVisiblePixels,
        particleCount: state.particleCount,
        particleBudget: device.particleBudget,
        samplingInterval: state.samplingInterval,

        imageScale: state.imageScale,
        originalImageScale: state.originalImageScale,

        depthRelief: CONFIG.portrait.depthRelief,
        effectiveDepthRelief: CONFIG.portrait.flatPortrait
          ? 0
          : CONFIG.portrait.depthRelief * state.originalImageScale,

        pointSize: CONFIG.performance.pointSize,
        minimumCoverage: CONFIG.performance.minimumCoverage,

        mobile: device.isMobile,
        lowPower: device.isLowPower,
        pixelRatio: state.renderer?.getPixelRatio() || 1,

        photoMode: state.photoMode,
        reducedEffects: state.reducedEffectsMode,
        visible: state.isCanvasVisible,
        rendering: state.rafId !== null,

        assembling: state.assembly.active,
        morphing: state.morph.active,
        morphProgress: state.morph.progress,
        activeWaves: state.waves.length,

        physicsActive: state.physicsActive,
        memoryActive: state.memoryActive,
        discoveredInteractions: Array.from(state.discoveredHints),
      };
    },
  };
}

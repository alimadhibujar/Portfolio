// ============================================================
// HERO IMAGE — ASSEMBLY, WAVES, VORTEX, DISSOLVE, MORPH & IDLE
// ============================================================

import { CONFIG } from "./config.js";
import {
  clamp,
  lerp,
  damp,
  smoothstep,
  easeInOutCubic,
  degrees,
} from "./utils.js";

export function createEffectsController({
  canvas,
  state,
  uniforms,
  pointer,
  physics,
  callbacks,
}) {
  const { assembly, sweep, vortex, dissolve, morph, tilt, waves } = state;
  const waveUniforms = [uniforms.uWave0, uniforms.uWave1, uniforms.uWave2];

  // ----------------------------------------------------------
  // Shockwaves
  // ----------------------------------------------------------

  function triggerRipple(x = 0, y = 0) {
    if (
      !state.imageReady ||
      assembly.active ||
      state.reducedEffectsMode ||
      !CONFIG.ripple.enabled
    ) {
      return;
    }

    waves.push({ x, y, age: 0 });

    if (waves.length > Math.min(CONFIG.ripple.maxWaves, 3)) {
      waves.shift();
    }

    callbacks.recordInteraction();
    callbacks.start();
  }

  function updateWaves(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].age += dt;
      if (waves[i].age > CONFIG.ripple.duration) {
        waves.splice(i, 1);
      }
    }

    for (let i = 0; i < 3; i++) {
      const wave = waves[i];
      if (wave) {
        waveUniforms[i].value.set(wave.x, wave.y, wave.age);
      } else {
        waveUniforms[i].value.set(0, 0, -1);
      }
    }
  }

  function clearWaves() {
    waves.length = 0;
    for (const uniform of waveUniforms) {
      uniform.value.set(0, 0, -1);
    }
  }

  // ----------------------------------------------------------
  // Vortex & dissolve
  // ----------------------------------------------------------

  function updateVortex(dt) {
    const speed = pointer.dragging ? 15 : CONFIG.vortex.releaseDamping;
    vortex.intensity = damp(vortex.intensity, vortex.target, speed, dt);

    if (vortex.intensity < 0.001) {
      vortex.intensity = 0;
    }

    uniforms.uVortex.value.set(
      vortex.x,
      vortex.y,
      vortex.intensity,
      vortex.direction,
    );
  }

  function updateDissolve(dt) {
    if (pointer.holding) {
      dissolve.elapsed += dt;
      const progress = clamp(
        dissolve.elapsed / CONFIG.dissolve.expansionDuration,
        0,
        1,
      );
      dissolve.intensity = 0.08 + 0.92 * smoothstep(0, 1, progress);
    } else {
      dissolve.intensity = damp(
        dissolve.intensity,
        0,
        CONFIG.dissolve.returnDamping,
        dt,
      );
    }

    if (dissolve.intensity < 0.001) {
      dissolve.intensity = 0;
    }

    uniforms.uDissolve.value.set(dissolve.x, dissolve.y, dissolve.intensity);
  }

  function clearDisplacementEffects() {
    vortex.intensity = 0;
    vortex.target = 0;

    dissolve.intensity = 0;
    dissolve.elapsed = 0;

    uniforms.uVortex.value.set(0, 0, 0, 1);
    uniforms.uDissolve.value.set(0, 0, 0);
  }

  // ----------------------------------------------------------
  // Holographic light sweep
  // ----------------------------------------------------------

  function triggerLightSweep() {
    if (
      !state.imageReady ||
      state.reducedEffectsMode ||
      !CONFIG.lightSweep.enabled
    ) {
      return;
    }

    sweep.active = true;
    sweep.elapsed = 0;
    sweep.progress = 0;
    uniforms.uSweep.value = 0;

    callbacks.start();
  }

  function updateLightSweep(dt) {
    if (!sweep.active) return;

    sweep.elapsed += dt;
    sweep.progress = sweep.elapsed / CONFIG.lightSweep.duration;

    if (sweep.progress >= 1) {
      sweep.active = false;
      sweep.progress = 2;
    }

    uniforms.uSweep.value = sweep.progress;
  }

  // ----------------------------------------------------------
  // Cinematic assembly
  // ----------------------------------------------------------

  function dispatchHeroReady() {
    if (assembly.readyDispatched) return;
    assembly.readyDispatched = true;
    document.dispatchEvent(new CustomEvent("hero-image-ready"));
  }

  function finishAssemblyImmediately() {
    assembly.active = false;
    assembly.progress = 1;
    assembly.elapsed = 0;
    assembly.replay = false;

    uniforms.uAssembly.value = 1;
    uniforms.uSweep.value = 2;
    sweep.active = false;

    callbacks.updateHUD();
    dispatchHeroReady();
  }

  function updateAssembly(dt) {
    if (!assembly.active) return;

    const previousElapsed = assembly.elapsed;
    assembly.elapsed += dt;

    const burstDuration = assembly.replay ? CONFIG.assembly.burstDuration : 0;

    if (assembly.replay && assembly.elapsed < burstDuration) {
      const progress = clamp(assembly.elapsed / burstDuration, 0, 1);
      assembly.progress = 1 - easeInOutCubic(progress);
      uniforms.uAssembly.value = assembly.progress;
      return;
    }

    const localElapsed = assembly.elapsed - burstDuration;
    const previousLocalElapsed = previousElapsed - burstDuration;

    assembly.progress = clamp(localElapsed / CONFIG.assembly.duration, 0, 1);
    uniforms.uAssembly.value = assembly.progress;

    if (
      previousLocalElapsed < CONFIG.lightSweep.startAt &&
      localElapsed >= CONFIG.lightSweep.startAt
    ) {
      triggerLightSweep();
    }

    if (assembly.progress >= 1) {
      assembly.active = false;
      assembly.replay = false;
      uniforms.uAssembly.value = 1;

      callbacks.recordInteraction();
      callbacks.updateHUD();
      dispatchHeroReady();
    }
  }

  function reassembleParticles() {
    if (
      !state.imageReady ||
      !state.points ||
      assembly.active ||
      state.reducedEffectsMode
    ) {
      return;
    }

    callbacks.resetInteractions();
    clearWaves();
    physics.clear();
    clearDisplacementEffects();

    morph.active = false;
    morph.progress = 0;
    morph.target = 0;
    uniforms.uMorph.value = 0;

    sweep.active = false;
    uniforms.uSweep.value = 2;

    assembly.active = true;
    assembly.replay = true;
    assembly.elapsed = 0;
    assembly.progress = 1;
    assembly.readyDispatched = false;
    assembly.seed = Math.random() * 1000;

    uniforms.uAssemblySeed.value = assembly.seed;
    uniforms.uAssembly.value = 1;

    callbacks.recordInteraction();
    callbacks.updateHUD();
    callbacks.start();
  }

  // ----------------------------------------------------------
  // Portrait <-> initials morphing
  // ----------------------------------------------------------

  function morphTo(target) {
    if (!state.imageReady || assembly.active || !CONFIG.morph.enabled) {
      return;
    }

    const destination =
      target === "initials" || target === CONFIG.morph.initials || target === 1
        ? 1
        : 0;

    if (!morph.active && morph.progress === destination) {
      return;
    }

    state.geometry?.userData.prepareMorph?.();

    callbacks.resetInteractions();
    clearWaves();
    physics.clear();
    clearDisplacementEffects();

    morph.from = morph.progress;
    morph.target = destination;
    morph.elapsed = 0;

    if (state.reducedEffectsMode) {
      morph.progress = destination;
      morph.active = false;
      uniforms.uMorph.value = destination;

      callbacks.updateHUD();
      callbacks.requestStaticRender();
      return;
    }

    morph.active = true;
    callbacks.recordInteraction();
    callbacks.updateHUD();
    callbacks.start();
  }

  function toggleMorph() {
    morphTo(morph.target > 0.5 ? "portrait" : "initials");
  }

  function updateMorph(dt) {
    if (!morph.active) return;

    morph.elapsed += dt;
    const progress = clamp(morph.elapsed / CONFIG.morph.duration, 0, 1);
    const eased = easeInOutCubic(progress);

    morph.progress = lerp(morph.from, morph.target, eased);
    uniforms.uMorph.value = morph.progress;

    if (progress >= 1) {
      morph.active = false;
      morph.progress = morph.target;
      uniforms.uMorph.value = morph.target;

      triggerLightSweep();
      callbacks.recordInteraction();
      callbacks.updateHUD();
    }
  }

  // ----------------------------------------------------------
  // Idle animation, 3D tilt & scroll fragmentation
  // ----------------------------------------------------------

  function updateIdle(dt) {
    const inactiveDuration = state.elapsedTime - state.lastInteractionTime;

    const shouldIdle =
      !state.photoMode &&
      CONFIG.idle.enabled &&
      !assembly.active &&
      !pointer.down &&
      !morph.active &&
      inactiveDuration > CONFIG.idle.activationDelay;

    state.idleIntensity = damp(
      state.idleIntensity,
      shouldIdle ? 1 : 0,
      shouldIdle ? 1.4 : 5,
      dt,
    );

    if (state.idleIntensity < 0.0005) {
      state.idleIntensity = 0;
    }

    uniforms.uIdle.value = state.idleIntensity;
    uniforms.uEdgeDust.value =
      CONFIG.edgeDust.enabled && !state.photoMode ? state.idleIntensity : 0;
  }

  function updateTilt(dt) {
    if (!state.points) return;

    const canTilt =
      CONFIG.tilt.enabled &&
      !state.photoMode &&
      pointer.inside &&
      !assembly.active &&
      !pointer.holding &&
      !morph.active;

    const interactionWeight = 1 - vortex.intensity * 0.72;

    let targetX = canTilt
      ? -pointer.normalizedY * degrees(CONFIG.tilt.maxX) * interactionWeight
      : 0;

    let targetY = canTilt
      ? pointer.normalizedX * degrees(CONFIG.tilt.maxY) * interactionWeight
      : 0;

    if (
      !canTilt &&
      !state.photoMode &&
      CONFIG.idle.enabled &&
      CONFIG.tilt.enabled
    ) {
      targetX +=
        Math.sin(state.elapsedTime * 0.35) *
        degrees(CONFIG.idle.ambientTilt) *
        state.idleIntensity *
        0.45;

      targetY +=
        Math.sin(state.elapsedTime * 0.27) *
        degrees(CONFIG.idle.ambientTilt) *
        state.idleIntensity;
    }

    tilt.x = damp(tilt.x, targetX, CONFIG.tilt.damping, dt);
    tilt.y = damp(tilt.y, targetY, CONFIG.tilt.damping, dt);

    state.points.rotation.x = tilt.x;
    state.points.rotation.y = tilt.y;
  }

  function updateScrollTarget() {
    if (!CONFIG.scroll.enabled || state.reducedEffectsMode || state.photoMode) {
      state.scrollTarget = 0;
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;

    const progress = -rect.top / rect.height;
    state.scrollTarget = smoothstep(
      CONFIG.scroll.start,
      CONFIG.scroll.end,
      progress,
    );
  }

  function updateScroll(dt) {
    state.scrollProgress = damp(
      state.scrollProgress,
      state.scrollTarget,
      CONFIG.scroll.damping,
      dt,
    );

    if (state.scrollProgress < 0.0005) {
      state.scrollProgress = 0;
    }

    uniforms.uScroll.value = state.scrollProgress;
  }

  return {
    triggerRipple,
    updateWaves,
    clearWaves,
    updateVortex,
    updateDissolve,
    clearDisplacementEffects,
    triggerLightSweep,
    updateLightSweep,
    dispatchHeroReady,
    finishAssemblyImmediately,
    updateAssembly,
    reassembleParticles,
    morphTo,
    toggleMorph,
    updateMorph,
    updateIdle,
    updateTilt,
    updateScrollTarget,
    updateScroll,
  };
}

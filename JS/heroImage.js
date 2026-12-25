// ============================================================
// The Structure of HeroImage Files
// ============================================================

// heroImage.js          # Entry point: WebGL init, image loading, render loop & observers

//  /HeroImageModuls
//  config.js           # CONFIG object & device capability detection
//  utils.js            # Pure math & interpolation helpers
//  shaders.js          # Uniform factory, vertex shader & fragment shader
//  particles.js        # HD image sampling, edge detection, morph targets & point cloud
//  physics.js          # Elastic magnetic spring physics & liquid color memory
//  effects.js          # Assembly, sweep, waves, vortex, dissolve, morph, idle, tilt &   scroll
//  interactions.js     # Raycasting, pointer tracking, hold timer & unified input events
//  hud.js              # HUD buttons/hints, accessibility & theme morph color
//  api.js              # Public window.HeroFX interface & diagnostics
// ============================================================

// Features:
// - Native-resolution portrait sampling
// - High-quality adaptive image resizing
// - Photographic particle coverage at rest
// - Circular cinematic particles during effects
// - Original scaled depth relief
// - Cinematic spiral assembly
// - Holographic finishing sweep
// - Liquid color reveal with persistent memory
// - Elastic magnetic physics
// - Breathing animation
// - Dynamic silhouette dust
// - Cinematic shockwave ripples
// - Localized drag vortex
// - Press-and-hold dissolution
// - Portrait <-> BA morphing
// - Scroll-driven fragmentation
// - High-DPI rendering
// - Reduced motion support
// - Visibility-aware rendering
// - Photo comparison mode
// ============================================================

// ============================================================
// HERO IMAGE — HIGH-DEFINITION PARTICLE PORTRAIT
// ============================================================

import { imgData } from "./dataImage.js";
import { CONFIG, getDeviceQuality } from "./HeroImageModuls/config.js";
import { clamp, degrees } from "./HeroImageModuls/utils.js";
import { createUniforms } from "./HeroImageModuls/shaders.js";
import {
  samplePortraitImage,
  buildPointCloud,
} from "./HeroImageModuls/particles.js";
import { createParticlePhysics } from "./HeroImageModuls/physics.js";
import { createEffectsController } from "./HeroImageModuls/effects.js";
import {
  createPointerState,
  createInteractionController,
} from "./HeroImageModuls/interactions.js";
import { createHudController } from "./HeroImageModuls/hud.js";
import { createHeroFXApi } from "./HeroImageModuls/api.js";

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const canvas = document.getElementById("heroImage");
  if (!canvas) return;

  if (typeof THREE === "undefined") {
    console.error("HeroImage: Three.js is not available.");
    return;
  }

  const container = canvas.parentElement;
  const homeSection = document.getElementById("home");
  const hud = document.querySelector(".hero-fx-hud");
  const reassembleButton = document.getElementById("hero-reassemble-btn");

  const motionPreference = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  const coarsePointer = window.matchMedia("(pointer: coarse)");
  const device = getDeviceQuality(coarsePointer);

  // ============================================================
  // SHARED STATE
  // ============================================================

  const state = {
    renderer: null,
    camera: null,
    scene: null,
    points: null,
    geometry: null,
    material: null,

    particleCount: 0,
    samplingInterval: 1, // Always sample every processed image pixel.

    imageScale: 1,
    originalImageScale: 1,

    sourceWidth: 0,
    sourceHeight: 0,
    sampledWidth: 0,
    sampledHeight: 0,
    originalVisiblePixels: 0,

    targetPositions: null,
    particleOffsets: null,
    velocities: null,
    dynamicData: null,
    colorMemory: null,

    physicsActive: false,
    memoryActive: false,

    rafId: null,
    lastFrameTime: null,
    elapsedTime: 0,

    isCanvasVisible: false,
    imageReady: false,

    lastWidth: 0,
    lastHeight: 0,
    lastDpr: 0,

    reducedEffectsMode: motionPreference.matches,
    manualReducedEffects: false,
    photoMode: false,

    lastInteractionTime: 0,
    idleIntensity: 0,

    scrollTarget: 0,
    scrollProgress: 0,

    assembly: {
      active: true,
      replay: false,
      elapsed: 0,
      progress: 0,
      readyDispatched: false,
      seed: Math.random() * 100,
    },

    sweep: {
      active: false,
      elapsed: 0,
      progress: 2,
    },

    tilt: { x: 0, y: 0 },

    vortex: {
      x: 0,
      y: 0,
      intensity: 0,
      target: 0,
      direction: 1,
    },

    dissolve: {
      x: 0,
      y: 0,
      intensity: 0,
      elapsed: 0,
    },

    morph: {
      active: false,
      progress: 0,
      from: 0,
      target: 0,
      elapsed: 0,
    },

    waves: [],
    discoveredHints: new Set(),
  };

  const pointer = createPointerState();
  const uniforms = createUniforms(state.assembly.seed);

  // ============================================================
  // RENDER LOOP LIFECYCLE
  // ============================================================

  function recordInteraction() {
    state.lastInteractionTime = state.elapsedTime;
  }

  function shouldRender() {
    return (
      !document.hidden &&
      state.isCanvasVisible &&
      state.imageReady &&
      Boolean(state.points) &&
      !state.reducedEffectsMode
    );
  }

  function start() {
    if (state.rafId !== null || !shouldRender()) {
      return;
    }

    state.rafId = requestAnimationFrame(render);
  }

  function stop() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    state.lastFrameTime = null;
  }

  function requestStaticRender() {
    if (state.renderer && state.points && state.camera && !document.hidden) {
      state.renderer.render(state.scene, state.camera);
    }
  }

  function syncRenderLoop() {
    if (shouldRender()) {
      effects.updateScrollTarget();
      start();
    } else {
      stop();
      if (state.reducedEffectsMode && state.isCanvasVisible) {
        requestStaticRender();
      }
    }
  }

  // ============================================================
  // CONTROLLERS
  // ============================================================

  const physics = createParticlePhysics(state, pointer);

  const hudController = createHudController({
    canvas,
    hud,
    reassembleButton,
    isMobile: device.isMobile,
    state,
    uniforms,
    callbacks: {
      toggleMorph: () => effects.toggleMorph(),
      morphTo: (target) => effects.morphTo(target),
      reassembleParticles: () => effects.reassembleParticles(),
      triggerRipple: (x, y) => effects.triggerRipple(x, y),
      resetInteractions: () => interactions.reset(),
      requestStaticRender,
    },
  });

  const effects = createEffectsController({
    canvas,
    state,
    uniforms,
    pointer,
    physics,
    callbacks: {
      recordInteraction,
      start,
      updateHUD: () => hudController.update(),
      resetInteractions: () => interactions.reset(),
      requestStaticRender,
    },
  });

  const interactions = createInteractionController({
    canvas,
    state,
    pointer,
    callbacks: {
      recordInteraction,
      markHeroHint: (type) => hudController.markHeroHint(type),
      start,
      triggerRipple: (x, y) => effects.triggerRipple(x, y),
    },
  });

  // ============================================================
  // MAIN RENDER LOOP
  // ============================================================

  function render(now) {
    state.rafId = null;

    if (!shouldRender()) {
      state.lastFrameTime = null;
      return;
    }

    const dt =
      state.lastFrameTime === null
        ? 1 / 60
        : clamp((now - state.lastFrameTime) / 1000, 0.001, 0.05);

    state.lastFrameTime = now;
    state.elapsedTime += dt;
    uniforms.uTime.value = state.elapsedTime;

    effects.updateAssembly(dt);
    effects.updateMorph(dt);
    effects.updateLightSweep(dt);
    effects.updateIdle(dt);
    effects.updateTilt(dt);
    effects.updateVortex(dt);
    effects.updateDissolve(dt);
    effects.updateWaves(dt);
    effects.updateScroll(dt);
    physics.update(dt);

    state.renderer.render(state.scene, state.camera);
    start();
  }

  // ============================================================
  // CAMERA & HIGH-DPI RESPONSIVE SIZING
  // ============================================================

  function updatePointScale() {
    if (!state.renderer || !state.camera) return;

    const bufferHeight = state.renderer.domElement.height;
    if (bufferHeight <= 0) return;

    const halfFov = degrees(state.camera.fov / 2);
    const focalLength = bufferHeight / (2 * Math.tan(halfFov));

    // Original THREE.PointsMaterial equivalent size scale.
    uniforms.uOriginalPointScale.value = bufferHeight * 0.5;
    // Physical projected distance between adjacent pixels.
    uniforms.uPixelSpacingScale.value = focalLength * state.imageScale;
  }

  function fitCamera(width, height) {
    const aspect = width / height;
    const halfFov = degrees(state.camera.fov / 2);

    const visibleHeight = Math.max(
      (CONFIG.portrait.height * CONFIG.portrait.fitPadding) /
        (1 - 2 * CONFIG.portrait.verticalNudge),
      (CONFIG.portrait.width * CONFIG.portrait.fitPadding) / aspect,
    );

    state.camera.aspect = aspect;
    state.camera.position.set(
      0,
      visibleHeight * CONFIG.portrait.verticalNudge,
      visibleHeight / (2 * Math.tan(halfFov)),
    );
    state.camera.updateProjectionMatrix();
    state.camera.updateMatrixWorld();

    updatePointScale();
  }

  function onResize() {
    if (!state.renderer || !state.camera) return;

    const width = canvas.clientWidth || container.clientWidth;
    const height = canvas.clientHeight || container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const nativeDpr = window.devicePixelRatio || 1;
    const minimumDpr =
      device.isMobile || device.isLowPower
        ? 1
        : CONFIG.performance.minimumDesktopDpr;

    const resolutionLimit = Math.sqrt(
      CONFIG.performance.maxDrawingPixels / (width * height),
    );

    const dpr = Math.min(
      Math.max(nativeDpr, minimumDpr),
      device.maxPixelRatio,
      resolutionLimit,
    );

    if (
      width === state.lastWidth &&
      height === state.lastHeight &&
      dpr === state.lastDpr
    ) {
      return;
    }

    state.lastWidth = width;
    state.lastHeight = height;
    state.lastDpr = dpr;

    state.renderer.setPixelRatio(dpr);
    state.renderer.setSize(width, height, false);

    fitCamera(width, height);
    effects.updateScrollTarget();
    requestStaticRender();
  }

  // ============================================================
  // REDUCED EFFECTS & PHOTO MODE
  // ============================================================

  function setReducedEffects(reduced) {
    state.manualReducedEffects = Boolean(reduced);
    state.reducedEffectsMode =
      motionPreference.matches || state.manualReducedEffects;

    uniforms.uReduced.value = state.reducedEffectsMode ? 1 : 0;

    if (!state.imageReady || !state.points) {
      hudController.update();
      return;
    }

    if (state.reducedEffectsMode) {
      stop();
      interactions.reset();
      physics.clear();
      effects.clearWaves();
      effects.clearDisplacementEffects();
      effects.finishAssemblyImmediately();

      state.morph.active = false;
      state.morph.progress = state.morph.target;

      state.idleIntensity = 0;
      state.scrollProgress = 0;
      state.scrollTarget = 0;
      state.tilt.x = 0;
      state.tilt.y = 0;

      uniforms.uAssembly.value = 1;
      uniforms.uSweep.value = 2;
      uniforms.uIdle.value = 0;
      uniforms.uEdgeDust.value = 0;
      uniforms.uScroll.value = 0;
      uniforms.uMorph.value = state.morph.progress;

      state.points.rotation.set(0, 0, 0);
      requestStaticRender();
    } else {
      recordInteraction();
      effects.updateScrollTarget();
      start();
    }

    hudController.update();
  }

  function setPhotoMode(enabled) {
    state.photoMode = Boolean(enabled);

    if (!state.imageReady || !state.points) {
      hudController.update();
      return;
    }

    if (state.photoMode) {
      interactions.reset();
      effects.clearWaves();
      physics.clear();
      effects.clearDisplacementEffects();

      state.idleIntensity = 0;
      state.tilt.x = 0;
      state.tilt.y = 0;
      state.scrollProgress = 0;
      state.scrollTarget = 0;

      uniforms.uIdle.value = 0;
      uniforms.uEdgeDust.value = 0;
      uniforms.uScroll.value = 0;

      state.sweep.active = false;
      uniforms.uSweep.value = 2;
      state.points.rotation.set(0, 0, 0);
    }

    recordInteraction();
    effects.updateScrollTarget();
    hudController.update();
    requestStaticRender();
    start();
  }

  // ============================================================
  // OBSERVERS
  // ============================================================

  function setupObservers() {
    if ("IntersectionObserver" in window) {
      const visibilityObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;

          state.isCanvasVisible = entry.isIntersecting;
          if (!state.isCanvasVisible) {
            interactions.reset();
          }

          syncRenderLoop();
        },
        { threshold: 0 },
      );

      visibilityObserver.observe(canvas);
    } else {
      state.isCanvasVisible = true;
    }

    if ("ResizeObserver" in window) {
      const resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);
      resizeObserver.observe(canvas);
    }

    window.addEventListener("resize", onResize, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        interactions.reset();
      }
      syncRenderLoop();
    });

    window.addEventListener("scroll", () => effects.updateScrollTarget(), {
      passive: true,
      capture: true,
    });

    if ("MutationObserver" in window) {
      const themeObserver = new MutationObserver(() => {
        hudController.updateMorphColor();
        onResize();
      });

      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "style"],
      });

      if (document.body) {
        themeObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ["class", "data-theme"],
        });
      }

      if (homeSection) {
        themeObserver.observe(homeSection, {
          attributes: true,
          attributeFilter: ["class", "hidden"],
        });
      }
    }

    const motionHandler = () => {
      setReducedEffects(state.manualReducedEffects);
    };

    if (motionPreference.addEventListener) {
      motionPreference.addEventListener("change", motionHandler);
    } else {
      motionPreference.addListener(motionHandler);
    }
  }

  // ============================================================
  // PUBLIC API & INITIALIZATION
  // ============================================================

  window.HeroFX = createHeroFXApi({
    canvas,
    state,
    device,
    uniforms,
    effects,
    physics,
    callbacks: {
      setReducedEffects,
      setPhotoMode,
      resetInteractions: () => interactions.reset(),
      requestStaticRender,
      start,
    },
  });

  function showStaticFallback() {
    stop();
    canvas.style.backgroundImage = `url("${imgData}")`;
    canvas.style.backgroundRepeat = "no-repeat";
    canvas.style.backgroundPosition = "center";
    canvas.style.backgroundSize = "contain";

    if (hud) {
      hud.hidden = true;
    }

    effects.dispatchHeroReady();
  }

  function init() {
    hudController.setup();

    try {
      state.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: device.isLowPower ? "low-power" : "high-performance",
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      console.error("HeroImage: WebGL initialization failed.", error);
      showStaticFallback();
      return;
    }

    state.renderer.setClearColor(0x000000, 0);
    state.scene = new THREE.Scene();
    state.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 2000);
    state.scene.add(state.camera);

    uniforms.uReduced.value = state.reducedEffectsMode ? 1 : 0;

    onResize();
    hudController.updateMorphColor();
    setupObservers();
    interactions.bindEvents();

    const image = new Image();
    image.decoding = "async";

    image.onload = () => {
      try {
        const sampled = samplePortraitImage(image, device.particleBudget);

        state.sourceWidth = sampled.sourceWidth;
        state.sourceHeight = sampled.sourceHeight;
        state.sampledWidth = sampled.sampledWidth;
        state.sampledHeight = sampled.sampledHeight;
        state.originalImageScale = sampled.originalImageScale;
        state.originalVisiblePixels = sampled.originalVisiblePixels;

        const cloud = buildPointCloud(
          sampled.imageData,
          sampled.originalImageScale,
          uniforms,
          state.scene,
        );

        state.points = cloud.points;
        state.geometry = cloud.geometry;
        state.material = cloud.material;
        state.particleCount = cloud.particleCount;
        state.imageScale = cloud.imageScale;
        state.targetPositions = cloud.targetPositions;
        state.particleOffsets = cloud.particleOffsets;
        state.velocities = cloud.velocities;
        state.dynamicData = cloud.dynamicData;
        state.colorMemory = cloud.colorMemory;

        updatePointScale();
        state.imageReady = true;

        if (CONFIG.performance.debug) {
          console.table({
            sourceResolution: `${state.sourceWidth} × ${state.sourceHeight}`,
            sampledResolution: `${state.sampledWidth} × ${state.sampledHeight}`,
            originalVisiblePixels: state.originalVisiblePixels,
            particleCount: state.particleCount,
            particleBudget: device.particleBudget,
            samplingInterval: state.samplingInterval,
            originalImageScale: state.originalImageScale,
            imageScale: state.imageScale,
            scaledDepth: cloud.scaledDepth,
            pixelRatio: state.renderer.getPixelRatio(),
            drawingBuffer: `${canvas.width} × ${canvas.height}`,
          });
        }

        if (state.reducedEffectsMode) {
          effects.finishAssemblyImmediately();
        } else {
          state.assembly.active = true;
          state.assembly.elapsed = 0;
          state.assembly.progress = 0;
          uniforms.uAssembly.value = 0;
        }

        hudController.update();
        onResize();
        updatePointScale();
        effects.updateScrollTarget();
        recordInteraction();

        if (state.reducedEffectsMode) {
          setReducedEffects(state.manualReducedEffects);
        } else {
          syncRenderLoop();
        }
      } catch (error) {
        console.error("HeroImage: HD particle creation failed.", error);
        showStaticFallback();
      }
    };

    image.onerror = () => {
      console.error("HeroImage: Unable to load portrait image.");
      if (hud) {
        hud.hidden = true;
      }
      effects.dispatchHeroReady();
    };

    image.src = imgData;
  }

  init();
});

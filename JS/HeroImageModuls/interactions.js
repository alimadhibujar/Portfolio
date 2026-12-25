// ============================================================
// HERO IMAGE — RAYCASTING, POINTER TRACKING & INPUT EVENTS
// ============================================================

import { CONFIG } from "./config.js";
import { clamp } from "./utils.js";

export function createPointerState() {
  return {
    id: null,
    type: "mouse",

    inside: false,
    down: false,
    dragging: false,
    holding: false,

    startX: 0,
    startY: 0,

    clientX: 0,
    clientY: 0,

    normalizedX: 0,
    normalizedY: 0,

    worldX: 0,
    worldY: 0,

    previousX: 0,
    previousY: 0,

    velocityX: 0,
    velocityY: 0,

    previousTime: 0,

    pendingDX: 0,
    pendingDY: 0,

    holdTimer: null,

    spotlightX: 0,
    spotlightY: 0,
    spotlightInitialized: false,
  };
}

export function createInteractionController({
  canvas,
  state,
  pointer,
  callbacks,
}) {
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const portraitPlane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const planeOrigin = new THREE.Vector3();
  const intersection = new THREE.Vector3();

  function screenToLocal(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return null;
    }

    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;

    pointerNDC.set(x, y);
    raycaster.setFromCamera(pointerNDC, state.camera);

    if (state.points) {
      state.points.updateMatrixWorld(true);
      planeOrigin.set(0, 0, 0);
      state.points.localToWorld(planeOrigin);
      planeNormal.set(0, 0, 1).transformDirection(state.points.matrixWorld);
      portraitPlane.setFromNormalAndCoplanarPoint(planeNormal, planeOrigin);
    } else {
      planeNormal.set(0, 0, 1);
      portraitPlane.set(planeNormal, 0);
    }

    const hit = raycaster.ray.intersectPlane(portraitPlane, intersection);
    if (!hit) return null;

    if (state.points) {
      state.points.worldToLocal(intersection);
    }

    return {
      x: intersection.x,
      y: intersection.y,
      normalizedX: x,
      normalizedY: -y,
    };
  }

  function updatePointer(event, initialize = false) {
    const local = screenToLocal(event.clientX, event.clientY);
    if (!local) return;

    const now = performance.now();

    pointer.clientX = event.clientX;
    pointer.clientY = event.clientY;
    pointer.type = event.pointerType || "mouse";
    pointer.normalizedX = clamp(local.normalizedX, -1, 1);
    pointer.normalizedY = clamp(local.normalizedY, -1, 1);

    if (initialize || !pointer.previousTime) {
      pointer.previousX = local.x;
      pointer.previousY = local.y;
      pointer.velocityX = 0;
      pointer.velocityY = 0;
      pointer.pendingDX = 0;
      pointer.pendingDY = 0;
      pointer.previousTime = now;
    }

    const dt = Math.max(0.005, (now - pointer.previousTime) / 1000);
    const dx = local.x - pointer.previousX;
    const dy = local.y - pointer.previousY;
    const maxSpeed = CONFIG.magnetic.maxCursorSpeed;

    pointer.velocityX = clamp(dx / dt, -maxSpeed, maxSpeed);
    pointer.velocityY = clamp(dy / dt, -maxSpeed, maxSpeed);

    pointer.pendingDX += dx;
    pointer.pendingDY += dy;

    pointer.worldX = local.x;
    pointer.worldY = local.y;
    pointer.previousX = local.x;
    pointer.previousY = local.y;
    pointer.previousTime = now;

    if (!pointer.spotlightInitialized) {
      pointer.spotlightX = local.x;
      pointer.spotlightY = local.y;
      pointer.spotlightInitialized = true;
    }

    callbacks.recordInteraction();
  }

  function clearHoldTimer() {
    if (pointer.holdTimer !== null) {
      clearTimeout(pointer.holdTimer);
      pointer.holdTimer = null;
    }
  }

  function beginDissolve() {
    if (
      !pointer.down ||
      pointer.dragging ||
      state.assembly.active ||
      state.morph.active ||
      state.reducedEffectsMode ||
      !CONFIG.dissolve.enabled
    ) {
      return;
    }

    pointer.holding = true;
    state.dissolve.x = pointer.worldX;
    state.dissolve.y = pointer.worldY;
    state.dissolve.elapsed = 0;

    pointer.pendingDX = 0;
    pointer.pendingDY = 0;

    canvas.classList.add("is-dissolving");
    callbacks.markHeroHint("hold");
    callbacks.recordInteraction();
  }

  function reset() {
    clearHoldTimer();

    pointer.down = false;
    pointer.dragging = false;
    pointer.holding = false;
    pointer.inside = false;

    pointer.velocityX = 0;
    pointer.velocityY = 0;
    pointer.pendingDX = 0;
    pointer.pendingDY = 0;
    pointer.normalizedX = 0;
    pointer.normalizedY = 0;
    pointer.previousTime = 0;
    pointer.spotlightInitialized = false;

    if (pointer.id !== null && canvas.hasPointerCapture?.(pointer.id)) {
      canvas.releasePointerCapture(pointer.id);
    }

    pointer.id = null;
    state.vortex.target = 0;

    canvas.classList.remove("is-dragging", "is-dissolving", "is-interacting");
  }

  function bindEvents() {
    canvas.addEventListener("pointerenter", (event) => {
      if (
        !state.imageReady ||
        state.reducedEffectsMode ||
        state.assembly.active
      ) {
        return;
      }

      if (pointer.id !== null && pointer.id !== event.pointerId) {
        return;
      }

      pointer.inside = true;
      updatePointer(event, true);
      canvas.classList.add("is-interacting");

      if (event.pointerType !== "touch") {
        callbacks.markHeroHint("hover");
      }
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (
        !state.imageReady ||
        state.assembly.active ||
        state.reducedEffectsMode ||
        state.morph.active ||
        pointer.down ||
        !event.isPrimary
      ) {
        return;
      }

      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      pointer.id = event.pointerId;
      pointer.down = true;
      pointer.inside = true;
      pointer.dragging = false;
      pointer.holding = false;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;

      updatePointer(event, true);
      state.vortex.target = 0;

      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture may be unavailable.
      }

      clearHoldTimer();

      if (CONFIG.dissolve.enabled) {
        pointer.holdTimer = setTimeout(
          beginDissolve,
          CONFIG.dissolve.holdDelay,
        );
      }

      if (event.pointerType === "touch") {
        callbacks.markHeroHint("hover");
      }

      canvas.classList.add("is-interacting");
      callbacks.recordInteraction();
      callbacks.start();
    });

    canvas.addEventListener("pointermove", (event) => {
      if (
        !state.imageReady ||
        state.assembly.active ||
        state.reducedEffectsMode ||
        state.morph.active ||
        !event.isPrimary
      ) {
        return;
      }

      if (pointer.id !== null && pointer.id !== event.pointerId) {
        return;
      }

      pointer.inside = true;
      updatePointer(event);

      if (!pointer.down) {
        if (event.pointerType !== "touch") {
          callbacks.markHeroHint("hover");
        }
        return;
      }

      const dx = event.clientX - pointer.startX;
      const dy = event.clientY - pointer.startY;
      const distance = Math.hypot(dx, dy);

      if (pointer.holding) {
        state.dissolve.x = pointer.worldX;
        state.dissolve.y = pointer.worldY;
        return;
      }

      if (distance <= CONFIG.interaction.dragTolerance) {
        return;
      }

      clearHoldTimer();

      if (!CONFIG.vortex.enabled) {
        return;
      }

      pointer.dragging = true;
      canvas.classList.add("is-dragging");

      const responsiveThreshold = Math.min(
        CONFIG.vortex.dragThreshold,
        Math.max(110, canvas.clientWidth * 0.46),
      );

      state.vortex.x = pointer.worldX;
      state.vortex.y = pointer.worldY;
      state.vortex.target = clamp(
        (distance - CONFIG.interaction.dragTolerance) / responsiveThreshold,
        0,
        1,
      );
      state.vortex.direction =
        Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) || 1 : -Math.sign(dy) || 1;

      pointer.pendingDX = 0;
      pointer.pendingDY = 0;

      callbacks.markHeroHint("drag");
    });

    function finishPointer(event, cancelled = false) {
      if (!pointer.down || pointer.id !== event.pointerId) {
        return;
      }

      clearHoldTimer();

      const distance = Math.hypot(
        event.clientX - pointer.startX,
        event.clientY - pointer.startY,
      );

      const wasTap =
        !cancelled &&
        !pointer.dragging &&
        !pointer.holding &&
        distance <= CONFIG.interaction.dragTolerance;

      pointer.down = false;
      pointer.dragging = false;
      pointer.holding = false;
      state.vortex.target = 0;

      if (wasTap) {
        const local = screenToLocal(event.clientX, event.clientY);
        if (local) {
          callbacks.triggerRipple(local.x, local.y);
          callbacks.markHeroHint("click");
        }
      }

      if (canvas.hasPointerCapture?.(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }

      pointer.id = null;

      const rect = canvas.getBoundingClientRect();
      const remainsInside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;

      if (event.pointerType === "touch" || cancelled || !remainsInside) {
        pointer.inside = false;
        pointer.normalizedX = 0;
        pointer.normalizedY = 0;
        pointer.spotlightInitialized = false;
        pointer.previousTime = 0;
      }

      pointer.pendingDX = 0;
      pointer.pendingDY = 0;
      pointer.velocityX = 0;
      pointer.velocityY = 0;

      canvas.classList.remove("is-dragging", "is-dissolving");

      if (!pointer.inside) {
        canvas.classList.remove("is-interacting");
      }

      callbacks.recordInteraction();
    }

    canvas.addEventListener("pointerup", (event) => finishPointer(event));
    canvas.addEventListener("pointercancel", (event) =>
      finishPointer(event, true),
    );
    canvas.addEventListener("lostpointercapture", (event) => {
      if (pointer.down && pointer.id === event.pointerId) {
        finishPointer(event, true);
      }
    });

    canvas.addEventListener("pointerleave", () => {
      if (pointer.down) return;

      pointer.inside = false;
      pointer.normalizedX = 0;
      pointer.normalizedY = 0;
      pointer.velocityX = 0;
      pointer.velocityY = 0;
      pointer.pendingDX = 0;
      pointer.pendingDY = 0;
      pointer.previousTime = 0;
      pointer.spotlightInitialized = false;

      canvas.classList.remove("is-interacting");
      callbacks.recordInteraction();
    });

    canvas.addEventListener("contextmenu", (event) => {
      if (pointer.holding || pointer.type === "touch") {
        event.preventDefault();
      }
    });

    window.addEventListener("blur", reset);
  }

  return { screenToLocal, reset, bindEvents };
}

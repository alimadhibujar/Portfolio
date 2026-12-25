// ============================================================
// HERO IMAGE — ELASTIC PHYSICS & LIQUID COLOR MEMORY
// ============================================================

import { CONFIG } from "./config.js";
import { clamp, damp, smoothstep } from "./utils.js";

export function createParticlePhysics(state, pointer) {
  function update(dt) {
    const {
      geometry,
      particleOffsets,
      velocities,
      dynamicData,
      colorMemory,
      targetPositions,
      particleCount,
      assembly,
      morph,
      reducedEffectsMode,
    } = state;

    if (!geometry || !particleOffsets || !colorMemory) {
      return;
    }

    const hovering =
      pointer.inside &&
      !pointer.dragging &&
      !pointer.holding &&
      !assembly.active &&
      !morph.active &&
      morph.progress < 0.01 &&
      !reducedEffectsMode;

    const magneticActive = hovering && CONFIG.magnetic.enabled;
    const spotlightActive = hovering && CONFIG.spotlight.enabled;

    // Avoid looping over all particles when nothing is active.
    if (
      !magneticActive &&
      !spotlightActive &&
      !state.physicsActive &&
      !state.memoryActive
    ) {
      pointer.pendingDX = 0;
      pointer.pendingDY = 0;
      return;
    }

    if (spotlightActive) {
      pointer.spotlightX = damp(
        pointer.spotlightX,
        pointer.worldX,
        CONFIG.spotlight.cursorDamping,
        dt,
      );
      pointer.spotlightY = damp(
        pointer.spotlightY,
        pointer.worldY,
        CONFIG.spotlight.cursorDamping,
        dt,
      );
    }

    const cursorDX = clamp(pointer.pendingDX, -35, 35);
    const cursorDY = clamp(pointer.pendingDY, -35, 35);
    pointer.pendingDX = 0;
    pointer.pendingDY = 0;

    const cursorSpeed = Math.hypot(pointer.velocityX, pointer.velocityY);
    const speedInfluence = clamp(cursorSpeed / 1100, 0, 1);

    const magneticRadius = CONFIG.magnetic.radius;
    const magneticRadiusSq = magneticRadius * magneticRadius;

    const revealRadius = CONFIG.spotlight.radius * (1 - speedInfluence * 0.22);
    const outerRadius = revealRadius + CONFIG.spotlight.softness;
    const outerRadiusSq = outerRadius * outerRadius;

    const revealResponse = 1 - Math.exp(-CONFIG.spotlight.revealSpeed * dt);
    const memoryDecay = Math.exp(-dt / CONFIG.spotlight.memoryDuration);

    const spring = CONFIG.magnetic.spring;
    const damping = CONFIG.magnetic.damping;
    const maxDisplacement = CONFIG.magnetic.maxDisplacement;
    const physicsDt = Math.min(dt, 1 / 30);
    const swipeMultiplier = CONFIG.magnetic.swipeStrength * 60;
    const cursorDistance = Math.hypot(cursorDX, cursorDY);

    let hasMotion = false;
    let hasColor = false;
    let changed = false;

    for (let i = 0; i < particleCount; i++) {
      const j = i * 3;
      const k = i * 4;

      const px = targetPositions[j];
      const py = targetPositions[j + 1];

      let ox = particleOffsets[j];
      let oy = particleOffsets[j + 1];
      let oz = particleOffsets[j + 2];

      let vx = velocities[j];
      let vy = velocities[j + 1];
      let vz = velocities[j + 2];

      let localMotion =
        ox !== 0 || oy !== 0 || oz !== 0 || vx !== 0 || vy !== 0 || vz !== 0;

      // Magnetic displacement
      if (magneticActive) {
        const dx = px + ox - pointer.worldX;
        const dy = py + oy - pointer.worldY;
        const distanceSq = dx * dx + dy * dy;

        if (distanceSq < magneticRadiusSq) {
          const distance = Math.sqrt(distanceSq);
          let falloff = 1 - distance / magneticRadius;
          falloff *= falloff;

          const attraction = CONFIG.magnetic.attraction * falloff * physicsDt;

          vx -= dx * attraction;
          vy -= dy * attraction;
          vx += cursorDX * falloff * swipeMultiplier;
          vy += cursorDY * falloff * swipeMultiplier;
          vz += cursorDistance * falloff * CONFIG.magnetic.depthStrength * 60;

          localMotion = true;
        }
      }

      // Persistent spring physics
      if (localMotion) {
        vx += (-spring * ox - damping * vx) * physicsDt;
        vy += (-spring * oy - damping * vy) * physicsDt;
        vz += (-spring * oz - damping * vz) * physicsDt;

        ox += vx * physicsDt;
        oy += vy * physicsDt;
        oz += vz * physicsDt;

        ox = clamp(ox, -maxDisplacement, maxDisplacement);
        oy = clamp(oy, -maxDisplacement, maxDisplacement);
        oz = clamp(oz, -maxDisplacement, maxDisplacement);

        const motionEnergy =
          Math.abs(ox) +
          Math.abs(oy) +
          Math.abs(oz) +
          (Math.abs(vx) + Math.abs(vy) + Math.abs(vz)) * 0.05;

        if (motionEnergy > 0.012) {
          hasMotion = true;
        } else {
          ox = 0;
          oy = 0;
          oz = 0;
          vx = 0;
          vy = 0;
          vz = 0;
        }

        particleOffsets[j] = ox;
        particleOffsets[j + 1] = oy;
        particleOffsets[j + 2] = oz;

        velocities[j] = vx;
        velocities[j + 1] = vy;
        velocities[j + 2] = vz;
      }

      // Liquid color memory
      let memory = colorMemory[i] * memoryDecay;

      if (spotlightActive) {
        const dx = px - pointer.spotlightX;
        const dy = py - pointer.spotlightY;
        const distanceSq = dx * dx + dy * dy;

        if (distanceSq < outerRadiusSq) {
          const distance = Math.sqrt(distanceSq);
          const reveal = 1 - smoothstep(revealRadius, outerRadius, distance);
          memory += Math.max(0, reveal - memory) * revealResponse;
        }
      }

      if (memory < 0.005) {
        memory = 0;
      } else {
        hasColor = true;
      }

      colorMemory[i] = memory;

      // Update the combined dynamic buffer.
      if (
        dynamicData[k] !== ox ||
        dynamicData[k + 1] !== oy ||
        dynamicData[k + 2] !== oz ||
        dynamicData[k + 3] !== memory
      ) {
        dynamicData[k] = ox;
        dynamicData[k + 1] = oy;
        dynamicData[k + 2] = oz;
        dynamicData[k + 3] = memory;
        changed = true;
      }
    }

    state.physicsActive = hasMotion;
    state.memoryActive = hasColor;

    if (changed) {
      geometry.attributes.aDynamic.needsUpdate = true;
    }

    pointer.velocityX = damp(pointer.velocityX, 0, 16, dt);
    pointer.velocityY = damp(pointer.velocityY, 0, 16, dt);
  }

  function clear() {
    state.particleOffsets?.fill(0);
    state.velocities?.fill(0);
    state.dynamicData?.fill(0);
    state.colorMemory?.fill(0);

    state.physicsActive = false;
    state.memoryActive = false;

    if (state.geometry) {
      state.geometry.attributes.aDynamic.needsUpdate = true;
    }
  }

  return { update, clear };
}

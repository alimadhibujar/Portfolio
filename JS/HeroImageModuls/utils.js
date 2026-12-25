// ============================================================
// HERO IMAGE — MATH & INTERPOLATION UTILITIES
// ============================================================

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const lerp = (a, b, t) => a + (b - a) * t;

export const damp = (current, target, speed, dt) =>
  lerp(current, target, 1 - Math.exp(-speed * dt));

export const smoothstep = (min, max, value) => {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
};

export const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const degrees = (deg) => (deg * Math.PI) / 180;

export const random = (min, max) => min + Math.random() * (max - min);

// ============================================================
// HERO IMAGE — CONFIGURATION & DEVICE QUALITY
// ============================================================

export const CONFIG = {
  portrait: {
    width: 400,
    height: 360,

    // Restored original portrait framing.
    fitPadding: 0.95,
    verticalNudge: 0.05,

    // Original depth relief.
    // Multiplied by imageScale during particle creation.
    depthRelief: 5,

    // 1 = original photo, higher = more contrast.
    contrast: 1,

    // Set to true for a completely flat photographic portrait.
    flatPortrait: false,
  },

  assembly: {
    duration: 1.2,
    burstDuration: 0.38,
    scatterRange: 225,
    swirlStrength: 4.2,
    stagger: 0.24,
    depth: 85,
  },

  lightSweep: {
    enabled: true,
    duration: 0.95,
    startAt: 0.9,
    width: 19,
    intensity: 0.24,
  },

  tilt: {
    enabled: true,
    maxX: 5,
    maxY: 8,
    damping: 5.5,
  },

  spotlight: {
    enabled: true,
    radius: 100,
    softness: 65,
    revealSpeed: 15,
    memoryDuration: 1.35,
    cursorDamping: 16,

    // Original grayscale appearance at rest.
    restingSaturation: 0,

    brightness: 0.07,
  },

  magnetic: {
    enabled: true,
    radius: 88,
    spring: 92,
    damping: 14,
    swipeStrength: 0.22,
    depthStrength: 0.12,
    attraction: 0.75,
    maxDisplacement: 34,
    maxCursorSpeed: 1800,
  },

  idle: {
    enabled: true,
    activationDelay: 2.8,

    // Breathing animation
    breathingSpeed: 0.002, // Speed of breathing animation (radians per ms)
    breathingAmplitude: 5, // Amplitude of breathing effect
    ambientTilt: 0.22,
  },

  edgeDust: {
    enabled: true,
    driftDistance: 8,
    verticalDrift: 7,
    depthDrift: 5,
    speed: 0.16,
    density: 0.065,
  },

  ripple: {
    enabled: true,
    speed: 500,
    duration: 1.05,
    strength: 19,
    maxWaves: 3,
    brightness: 0.14,
  },

  vortex: {
    enabled: true,
    radius: 175,
    strength: 2.5,
    depth: 42,
    scatter: 36,
    releaseDamping: 6.5,
    dragThreshold: 210,
  },

  dissolve: {
    enabled: true,
    holdDelay: 400,
    expansionDuration: 1.45,
    radius: 245,
    wind: 78,
    turbulence: 28,
    depth: 55,
    returnDamping: 5.5,
  },

  morph: {
    enabled: true,
    initials: "BA",
    duration: 1.45,
    depth: 15,
    fontFamily: "Mr De Haviland, serif",
    fontWeight: 900,
  },

  scroll: {
    enabled: true,
    start: 0.08,
    end: 0.92,
    strength: 115,
    damping: 8,
  },

  interaction: {
    dragTolerance: 8,
  },

  performance: {
    // --------------------------------------------------------
    // HIGH-DEFINITION QUALITY SETTINGS
    // --------------------------------------------------------

    // No limits: shrinking the photo to save particles blurs
    // the fine detail. The original used every pixel.
    desktopParticles: Infinity,
    mobileParticles: Infinity,
    lowPowerParticles: Infinity,

    maxPixelRatio: 2,
    mobilePixelRatio: 2,

    // No supersampling: scaling a larger buffer down softens
    // fine detail such as the shirt stripes.
    minimumDesktopDpr: 1,

    // Protect against unnecessarily large drawing buffers.
    maxDrawingPixels: 5000000,

    // Original point-size multiplier.
    pointSize: 1,

    // Avoid holes between resting particles.
    minimumCoverage: 1.08,

    // Animated particle appearance.
    animatedPointSize: 1.45,

    // Preserve every nontransparent image pixel.
    alphaThreshold: 0,

    // Optional debugging information.
    debug: false,
  },
};

export function getDeviceQuality(coarsePointer) {
  const deviceMemory = navigator.deviceMemory || 8;
  const hardwareThreads = navigator.hardwareConcurrency || 8;

  const isMobile = coarsePointer.matches;
  const isLowPower = deviceMemory <= 4 || hardwareThreads <= 4;

  const particleBudget = isLowPower
    ? CONFIG.performance.lowPowerParticles
    : isMobile
      ? CONFIG.performance.mobileParticles
      : CONFIG.performance.desktopParticles;

  const maxPixelRatio = isMobile
    ? CONFIG.performance.mobilePixelRatio
    : CONFIG.performance.maxPixelRatio;

  return { isMobile, isLowPower, particleBudget, maxPixelRatio };
}

// ============================================================
// HERO IMAGE — SHADER UNIFORMS & GLSL SHADERS
// ============================================================

import { CONFIG } from "./config.js";

export function createUniforms(assemblySeed) {
  return {
    uTime: { value: 0 },

    uAssembly: { value: 0 },
    uAssemblySeed: { value: assemblySeed },
    uScatterRange: { value: CONFIG.assembly.scatterRange },
    uSwirlStrength: { value: CONFIG.assembly.swirlStrength },
    uAssemblyDepth: { value: CONFIG.assembly.depth },
    uStagger: { value: CONFIG.assembly.stagger },

    uSweep: { value: 2 },
    uSweepWidth: { value: CONFIG.lightSweep.width },
    uSweepIntensity: { value: CONFIG.lightSweep.intensity },

    uIdle: { value: 0 },
    uBreathing: { value: CONFIG.idle.breathingAmplitude },
    // uTime is in seconds, so convert from per-millisecond.
    uBreathingSpeed: { value: CONFIG.idle.breathingSpeed * 1000 },

    uEdgeDust: { value: 0 },
    uDustDistance: { value: CONFIG.edgeDust.driftDistance },
    uDustVertical: { value: CONFIG.edgeDust.verticalDrift },
    uDustDepth: { value: CONFIG.edgeDust.depthDrift },
    uDustSpeed: { value: CONFIG.edgeDust.speed },
    uDustDensity: { value: CONFIG.edgeDust.density },

    uVortex: { value: new THREE.Vector4(0, 0, 0, 1) },
    uVortexRadius: { value: CONFIG.vortex.radius },
    uVortexStrength: { value: CONFIG.vortex.strength },
    uVortexDepth: { value: CONFIG.vortex.depth },
    uVortexScatter: { value: CONFIG.vortex.scatter },

    uDissolve: { value: new THREE.Vector3(0, 0, 0) },
    uDissolveRadius: { value: CONFIG.dissolve.radius },
    uDissolveWind: { value: CONFIG.dissolve.wind },
    uDissolveTurbulence: { value: CONFIG.dissolve.turbulence },
    uDissolveDepth: { value: CONFIG.dissolve.depth },

    uMorph: { value: 0 },
    uMorphDepth: { value: CONFIG.morph.depth },

    uScroll: { value: 0 },
    uScrollStrength: { value: CONFIG.scroll.strength },

    uWave0: { value: new THREE.Vector3(0, 0, -1) },
    uWave1: { value: new THREE.Vector3(0, 0, -1) },
    uWave2: { value: new THREE.Vector3(0, 0, -1) },
    uWaveSpeed: { value: CONFIG.ripple.speed },
    uWaveDuration: { value: CONFIG.ripple.duration },
    uWaveStrength: { value: CONFIG.ripple.strength },
    uWaveBrightness: { value: CONFIG.ripple.brightness },

    // High-definition particle sizing.
    uOriginalPointScale: { value: 1 },
    uPixelSpacingScale: { value: 1 },
    uPointSize: { value: CONFIG.performance.pointSize },
    uMinimumCoverage: { value: CONFIG.performance.minimumCoverage },
    uAnimatedPointSize: { value: CONFIG.performance.animatedPointSize },

    uRestingSaturation: { value: CONFIG.spotlight.restingSaturation },
    uBrightness: { value: CONFIG.spotlight.brightness },
    uMorphColor: { value: new THREE.Vector3(0.35, 0.78, 1) },
    uReduced: { value: 0 },
    uContrast: { value: CONFIG.portrait.contrast },
  };
}

export const vertexShader = `
  precision highp float;

  attribute vec3 aColor;
  attribute vec3 aMorphTarget;
  attribute vec3 aRandom;
  attribute vec4 aDynamic;

  attribute float aEdge;
  attribute float aSourceAlpha;

  uniform float uTime;

  uniform float uAssembly;
  uniform float uAssemblySeed;
  uniform float uScatterRange;
  uniform float uSwirlStrength;
  uniform float uAssemblyDepth;
  uniform float uStagger;

  uniform float uSweep;
  uniform float uSweepWidth;
  uniform float uSweepIntensity;

  uniform float uIdle;
  uniform float uBreathing;
  uniform float uBreathingSpeed;

  uniform float uEdgeDust;
  uniform float uDustDistance;
  uniform float uDustVertical;
  uniform float uDustDepth;
  uniform float uDustSpeed;
  uniform float uDustDensity;

  uniform vec4 uVortex;
  uniform float uVortexRadius;
  uniform float uVortexStrength;
  uniform float uVortexDepth;
  uniform float uVortexScatter;

  uniform vec3 uDissolve;
  uniform float uDissolveRadius;
  uniform float uDissolveWind;
  uniform float uDissolveTurbulence;
  uniform float uDissolveDepth;

  uniform float uMorph;
  uniform float uMorphDepth;

  uniform float uScroll;
  uniform float uScrollStrength;

  uniform vec3 uWave0;
  uniform vec3 uWave1;
  uniform vec3 uWave2;

  uniform float uWaveSpeed;
  uniform float uWaveDuration;
  uniform float uWaveStrength;
  uniform float uWaveBrightness;

  uniform float uOriginalPointScale;
  uniform float uPixelSpacingScale;
  uniform float uPointSize;
  uniform float uMinimumCoverage;
  uniform float uAnimatedPointSize;

  uniform float uRestingSaturation;
  uniform float uBrightness;

  uniform vec3 uMorphColor;
  uniform float uReduced;
  uniform float uContrast;
  uniform float uSoftPass;

  varying vec3 vColor;
  varying float vOpacity;
  varying float vSoftness;
  varying float vParticleShape;

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  mat2 rotate2D(float angle) {
    float s = sin(angle);
    float c = cos(angle);

    return mat2(c, s, -s, c);
  }

  float bell(float value, float width) {
    return exp(
      -(value * value) /
      (2.0 * width * width)
    );
  }

  // ----------------------------------------------------------
  // Cinematic shockwave
  // ----------------------------------------------------------

  void applyWave(
    vec3 wave,
    vec3 base,
    inout vec3 p,
    inout float colorReveal,
    inout float brightness,
    inout float pointGrowth,
    inout float activity
  ) {
    if (
      wave.z < 0.0 ||
      wave.z > uWaveDuration
    ) {
      return;
    }

    vec2 delta = base.xy - wave.xy;

    float distanceToCenter = length(delta);

    float age = wave.z;
    float progress = age / uWaveDuration;

    float radius = age * uWaveSpeed;

    float offset = distanceToCenter - radius;

    float crest = bell(offset, 13.0);

    float trough = bell(
      offset + 25.0,
      17.0
    );

    float secondary = bell(
      offset + 48.0,
      11.0
    );

    float profile =
      crest -
      trough * 0.48 +
      secondary * 0.20;

    float energy =
      (1.0 - progress) *
      smoothstep(0.0, 0.055, age);

    float displacement =
      profile *
      uWaveStrength *
      energy;

    p.z += displacement;

    if (distanceToCenter > 0.001) {
      p.xy +=
        delta /
        distanceToCenter *
        displacement *
        0.22;
    }

    float colorTrail =
      bell(offset + 18.0, 34.0) *
      (1.0 - progress);

    colorReveal = max(
      colorReveal,
      colorTrail * 0.95
    );

    brightness +=
      crest *
      energy *
      uWaveBrightness;

    pointGrowth +=
      crest *
      energy *
      0.26;

    activity = max(
      activity,
      abs(profile) * energy
    );
  }

  // ----------------------------------------------------------
  // Main
  // ----------------------------------------------------------

  void main() {
    vec3 base = position;
    vec3 p = base;

    vec3 randomVector =
      aRandom * 2.0 - 1.0;

    float seed = aRandom.x;

    float opacity = 1.0;
    float brightness = 0.0;
    float pointGrowth = 0.0;
    float softness = 0.0;
    float activity = 0.0;

    float colorReveal = max(
      uRestingSaturation,
      aDynamic.w
    );

    float portraitWeight = 1.0 - uMorph;

    // --------------------------------------------------------
    // Portrait to initials morph
    // --------------------------------------------------------

    if (uMorph > 0.0) {
      float transition = max(
        0.0,
        sin(uMorph * PI)
      );

      vec2 curve = randomVector.xy * 35.0;

      p = mix(
        base,
        aMorphTarget,
        uMorph
      );

      p.xy += curve * transition;

      p.z +=
        randomVector.z *
        uMorphDepth *
        transition;

      p.z +=
        sin(
          aRandom.y * TAU +
          uMorph * PI
        ) *
        transition *
        12.0;

      pointGrowth += transition * 0.22;
      softness += transition * 0.25;

      activity = max(
        activity,
        max(transition, uMorph)
      );
    }

    // --------------------------------------------------------
    // Elastic particle displacement
    // --------------------------------------------------------

    p += aDynamic.xyz * portraitWeight;

    // Particles pushed by the hover stay solid squares, like the
    // resting photo. Soft edges here cause flickering shadows.
    // They grow slightly to close the gaps as they spread apart.
    pointGrowth += clamp(length(aDynamic.xyz) / 8.0, 0.0, 1.0) * 0.35;

    // --------------------------------------------------------
    // Breathing animation (idle state)
    // Diagonal spatial wave across X and Y, so each particle is
    // phase-offset by its position.
    // --------------------------------------------------------

    if (uIdle > 0.001) {
      p.z +=
        sin(
          uTime * uBreathingSpeed +
          base.x * 0.02 +
          base.y * 0.02
        ) *
        uBreathing *
        uIdle *
        portraitWeight;
    }

    // --------------------------------------------------------
    // Dynamic silhouette edge dust
    // --------------------------------------------------------

    if (
      aEdge > 0.001 &&
      uEdgeDust > 0.001 &&
      aRandom.z < uDustDensity
    ) {
      float cycle = fract(
        uTime *
        uDustSpeed *
        (0.75 + seed * 0.5) +
        aRandom.y
      );

      float dust = sin(cycle * PI);

      dust *= dust;

      float dustActivity =
        dust *
        aEdge *
        uEdgeDust *
        portraitWeight;

      vec2 outward =
        base.xy /
        max(length(base.xy), 0.001);

      float winding = sin(
        cycle * TAU +
        seed * 8.0
      );

      p.xy +=
        outward *
        uDustDistance *
        dustActivity *
        (0.5 + seed);

      p.x +=
        winding *
        4.0 *
        dustActivity;

      p.y +=
        uDustVertical *
        dustActivity *
        (0.5 + aRandom.y);

      p.z +=
        randomVector.z *
        uDustDepth *
        dustActivity;

      opacity *=
        1.0 - dustActivity * 0.46;

      pointGrowth += dustActivity * 0.32;
      softness += dustActivity * 0.55;

      activity = max(
        activity,
        dustActivity
      );
    }

    // --------------------------------------------------------
    // Shockwaves
    // --------------------------------------------------------

    vec3 waveBase = p;

    applyWave(
      uWave0,
      waveBase,
      p,
      colorReveal,
      brightness,
      pointGrowth,
      activity
    );

    applyWave(
      uWave1,
      waveBase,
      p,
      colorReveal,
      brightness,
      pointGrowth,
      activity
    );

    applyWave(
      uWave2,
      waveBase,
      p,
      colorReveal,
      brightness,
      pointGrowth,
      activity
    );

    // --------------------------------------------------------
    // Localized vortex
    // --------------------------------------------------------

    if (uVortex.z > 0.001) {
      vec2 delta = p.xy - uVortex.xy;

      float distanceToCenter =
        length(delta);

      float falloff =
        1.0 -
        smoothstep(
          0.0,
          uVortexRadius,
          distanceToCenter
        );

      float influence =
        falloff * uVortex.z;

      float angle =
        influence *
        uVortexStrength *
        uVortex.w;

      angle +=
        sin(
          distanceToCenter * 0.04 -
          uTime * 2.5
        ) *
        influence *
        0.19;

      vec2 rotated =
        rotate2D(angle) * delta;

      rotated *=
        1.0 + influence * 0.08;

      p.xy = uVortex.xy + rotated;

      p.xy +=
        randomVector.xy *
        uVortexScatter *
        influence *
        influence;

      p.z +=
        uVortexDepth *
        influence *
        (
          0.55 +
          0.45 *
          sin(
            distanceToCenter * 0.045 -
            uTime * 2.1
          )
        );

      p.z +=
        randomVector.z *
        16.0 *
        influence;

      colorReveal = max(
        colorReveal,
        influence * 0.95
      );

      brightness += influence * 0.07;
      pointGrowth += influence * 0.24;
      softness += influence * 0.35;

      activity = max(
        activity,
        influence
      );
    }

    // --------------------------------------------------------
    // Press-and-hold dissolution
    // --------------------------------------------------------

    if (uDissolve.z > 0.001) {
      vec2 delta =
        p.xy - uDissolve.xy;

      float distanceToCenter =
        length(delta);

      float radius =
        15.0 +
        uDissolve.z *
        uDissolveRadius;

      float irregularity =
        sin(
          base.x * 0.075 +
          base.y * 0.05
        ) * 8.0 +
        randomVector.y * 12.0;

      float influence =
        1.0 -
        smoothstep(
          radius * 0.32,
          radius,
          distanceToCenter +
          irregularity
        );

      influence *= uDissolve.z;

      float turbulence = sin(
        uTime * 2.0 +
        seed * TAU
      );

      vec2 outward =
        delta /
        max(distanceToCenter, 0.001);

      p.xy +=
        outward *
        influence *
        19.0;

      p.x +=
        (
          uDissolveWind *
          (0.25 + aRandom.x) +
          turbulence *
          uDissolveTurbulence
        ) *
        influence;

      p.y +=
        (
          20.0 +
          aRandom.y * 52.0 +
          cos(
            uTime * 1.6 +
            seed * TAU
          ) *
          uDissolveTurbulence
        ) *
        influence;

      p.z +=
        randomVector.z *
        uDissolveDepth *
        influence;

      opacity *=
        1.0 -
        influence *
        (0.35 + 0.48 * aRandom.y);

      colorReveal = max(
        colorReveal,
        influence * 0.9
      );

      pointGrowth += influence * 0.4;
      softness += influence * 0.65;

      activity = max(
        activity,
        influence
      );
    }

    // --------------------------------------------------------
    // Scroll-driven fragmentation
    // --------------------------------------------------------

    if (uScroll > 0.001) {
      float distanceFromCenter =
        length(base.xy) / 240.0;

      float delay =
        clamp(
          1.0 - distanceFromCenter,
          0.0,
          1.0
        ) * 0.32;

      float progress =
        smoothstep(
          delay,
          1.0,
          uScroll
        );

      float scatter =
        progress *
        uScrollStrength;

      p.x +=
        randomVector.x *
        scatter;

      p.y +=
        (
          aRandom.y * 1.45 +
          0.3
        ) *
        scatter;

      p.z +=
        randomVector.z *
        scatter *
        0.58;

      opacity *=
        1.0 -
        progress *
        0.92;

      pointGrowth += progress * 0.3;
      softness += progress * 0.5;

      activity = max(
        activity,
        progress
      );
    }

    // --------------------------------------------------------
    // Cinematic curved assembly
    // --------------------------------------------------------

    if (uAssembly < 0.99999) {
      float centerDistance =
        clamp(
          length(base.xy) / 235.0,
          0.0,
          1.0
        );

      float delay =
        (
          centerDistance * 0.74 +
          aRandom.y * 0.26
        ) *
        uStagger;

      float localProgress =
        clamp(
          (uAssembly - delay) /
          (1.0 - delay),
          0.0,
          1.0
        );

      float ease =
        1.0 -
        pow(
          1.0 - localProgress,
          3.0
        );

      float remaining =
        1.0 - ease;

      float freshSeed = hash(
        seed * 89.0 +
        uAssemblySeed
      );

      float startAngle =
        freshSeed * TAU;

      float radius =
        uScatterRange *
        (
          0.35 +
          aRandom.y * 0.85
        );

      float angle =
        startAngle +
        ease *
        uSwirlStrength *
        (
          0.65 +
          aRandom.z * 0.7
        );

      vec2 offset =
        vec2(
          cos(angle),
          sin(angle)
        ) *
        radius;

      p.xy += offset * remaining;

      p.z +=
        randomVector.z *
        uAssemblyDepth *
        remaining;

      p.z +=
        sin(ease * PI) *
        24.0 *
        (0.35 + aRandom.y);

      opacity *=
        0.22 +
        0.78 *
        ease;

      pointGrowth += remaining * 0.65;

      softness += remaining * 0.7;

      brightness +=
        sin(localProgress * PI) *
        0.085;

      activity = max(
        activity,
        remaining
      );
    }

    // --------------------------------------------------------
    // High-definition image color
    // --------------------------------------------------------

    float luminance = dot(
      aColor,
      vec3(0.299, 0.587, 0.114)
    );

    vec3 grayscale = vec3(luminance);

    if (uReduced > 0.5) {
      colorReveal = 0.68;
    }

    colorReveal = clamp(
      colorReveal,
      0.0,
      1.0
    );

    vec3 color = mix(
      grayscale,
      aColor,
      colorReveal
    );

    color +=
      vec3(1.0, 0.93, 0.84) *
      colorReveal *
      uBrightness *
      (1.0 - luminance * 0.7);

    // --------------------------------------------------------
    // Theme-colored initials
    // --------------------------------------------------------

    vec3 morphColor =
      uMorphColor *
      (
        0.75 +
        aRandom.y * 0.25
      );

    morphColor += vec3(
      0.08 +
      seed * 0.06
    );

    color = mix(
      color,
      morphColor,
      uMorph
    );

    // --------------------------------------------------------
    // Holographic finishing sweep
    // --------------------------------------------------------

    if (
      uSweep >= 0.0 &&
      uSweep <= 1.0
    ) {
      float sweepPosition = mix(
        -335.0,
        335.0,
        uSweep
      );

      float diagonalPosition =
        p.x + p.y * 0.48;

      float distanceFromSweep =
        diagonalPosition -
        sweepPosition;

      float reflection = bell(
        distanceFromSweep,
        uSweepWidth
      );

      float softReflection = bell(
        distanceFromSweep,
        uSweepWidth * 2.5
      );

      brightness +=
        reflection *
        uSweepIntensity;

      color +=
        uMorphColor *
        reflection *
        0.055;

      color +=
        softReflection *
        0.025;

      pointGrowth += reflection * 0.15;
    }

    // --------------------------------------------------------
    // Final high-definition photographic appearance
    // --------------------------------------------------------

    color += brightness;

    // Contrast around a 0.4 pivot: darks get darker, lights
    // get lighter. The initials keep their original color.

    vColor = clamp(
      (color - 0.4) * mix(uContrast, 1.0, uMorph) + 0.4,
      0.0,
      1.0
    );

    float sourceOpacity = mix(
      aSourceAlpha,
      1.0,
      uMorph
    );

    vOpacity = clamp(
      opacity * sourceOpacity,
      0.0,
      1.0
    );

    vSoftness = clamp(
      softness,
      0.0,
      1.0
    );

    // Resting photograph = solid square particles.
    // Animated effects = circular soft particles.

    vParticleShape = smoothstep(
      0.025,
      0.35,
      activity
    );

    vec4 mvPosition =
      modelViewMatrix *
      vec4(p, 1.0);

    gl_Position =
      projectionMatrix *
      mvPosition;

    // --------------------------------------------------------
    // Restore original THREE.PointsMaterial size attenuation.
    // Also guarantee sufficient photographic pixel coverage.
    // --------------------------------------------------------

    float cameraDepth = max(
      1.0,
      -mvPosition.z
    );

    float originalSize =
      uOriginalPointScale /
      cameraDepth;

    float gridSpacing =
      uPixelSpacingScale /
      cameraDepth;

    // Same size as the original PointsMaterial, without gaps.

    float photographicSize = max(
      originalSize,
      gridSpacing * uMinimumCoverage
    );

    float animatedSize = max(
      originalSize,
      gridSpacing * uAnimatedPointSize
    );

    float finalSize = mix(
      photographicSize,
      animatedSize,
      vParticleShape
    );

    finalSize *=
      uPointSize *
      (1.0 + pointGrowth);

    gl_PointSize = clamp(
      finalSize,
      1.0,
      32.0
    );

    // Solid and soft particles are drawn in separate passes.
    // Move the ones that belong to the other pass off screen.
    if ((vParticleShape > 0.15) != (uSoftPass > 0.5)) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }
  }
`;

export const fragmentShader = `
  precision highp float;

  varying vec3 vColor;
  varying float vOpacity;
  varying float vSoftness;
  varying float vParticleShape;

  void main() {
    float alpha = vOpacity;

    // At rest, render a solid photographic pixel.
    // Only calculate circular edges during particle effects.

    if (vParticleShape > 0.001) {
      vec2 uv =
        gl_PointCoord -
        vec2(0.5);

      float distanceToCenter =
        length(uv);

      float edgeStart = mix(
        0.40,
        0.10,
        vSoftness
      );

      float circularAlpha =
        1.0 -
        smoothstep(
          edgeStart,
          0.5,
          distanceToCenter
        );

      alpha *= mix(
        1.0,
        circularAlpha,
        vParticleShape
      );
    }

    if (alpha < 0.003) {
      discard;
    }

    // Image colors are already sampled in display-space RGB.

    gl_FragColor = vec4(
      vColor,
      alpha
    );
  }
`;

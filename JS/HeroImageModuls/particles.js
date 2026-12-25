// ============================================================
// HERO IMAGE — SAMPLING, EDGE DETECTION, MORPH TARGETS & CLOUD
// ============================================================

import { CONFIG } from "./config.js";
import { random } from "./utils.js";
import { vertexShader, fragmentShader } from "./shaders.js";

export function countVisiblePixels(imageData) {
  const { data } = imageData;
  const threshold = CONFIG.performance.alphaThreshold;
  let count = 0;

  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > threshold) {
      count++;
    }
  }

  return count;
}

export function samplePortraitImage(image, particleBudget) {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;

  if (!sourceWidth || !sourceHeight) {
    throw new Error("HeroImage: Invalid source image dimensions.");
  }

  const originalImageScale = Math.min(
    CONFIG.portrait.width / sourceWidth,
    CONFIG.portrait.height / sourceHeight,
  );

  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = sourceWidth;
  sourceCanvas.height = sourceHeight;

  const ctx = sourceCanvas.getContext("2d", {
    willReadFrequently: true,
    alpha: true,
  });

  if (!ctx) {
    throw new Error("HeroImage: Unable to create sampling context.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, sourceWidth, sourceHeight);

  const originalData = ctx.getImageData(0, 0, sourceWidth, sourceHeight);
  const originalVisiblePixels = countVisiblePixels(originalData);

  if (!originalVisiblePixels) {
    throw new Error("HeroImage: No visible portrait pixels.");
  }

  // Preserve the source at its original resolution.
  if (originalVisiblePixels <= particleBudget) {
    return {
      imageData: originalData,
      sourceWidth,
      sourceHeight,
      sampledWidth: sourceWidth,
      sampledHeight: sourceHeight,
      originalImageScale,
      originalVisiblePixels,
    };
  }

  // High-quality adaptive resizing.
  const sampledCanvas = document.createElement("canvas");
  const sampledContext = sampledCanvas.getContext("2d", {
    willReadFrequently: true,
    alpha: true,
  });

  if (!sampledContext) {
    throw new Error("HeroImage: Unable to create HD sampling context.");
  }

  let scale = Math.sqrt(particleBudget / originalVisiblePixels);
  let sampledData = originalData;
  let sampledWidth = sourceWidth;
  let sampledHeight = sourceHeight;

  // Filtering can create a few additional translucent pixels.
  // Refine the resolution if necessary.
  for (let attempt = 0; attempt < 4; attempt++) {
    sampledWidth = Math.max(1, Math.floor(sourceWidth * scale));
    sampledHeight = Math.max(1, Math.floor(sourceHeight * scale));

    sampledCanvas.width = sampledWidth;
    sampledCanvas.height = sampledHeight;

    sampledContext.imageSmoothingEnabled = true;
    sampledContext.imageSmoothingQuality = "high";
    sampledContext.drawImage(
      sourceCanvas,
      0,
      0,
      sourceWidth,
      sourceHeight,
      0,
      0,
      sampledWidth,
      sampledHeight,
    );

    sampledData = sampledContext.getImageData(
      0,
      0,
      sampledWidth,
      sampledHeight,
    );

    const visible = countVisiblePixels(sampledData);

    if (visible <= particleBudget) {
      break;
    }

    scale *= Math.sqrt(particleBudget / visible) * 0.995;
  }

  return {
    imageData: sampledData,
    sourceWidth,
    sourceHeight,
    sampledWidth,
    sampledHeight,
    originalImageScale,
    originalVisiblePixels,
  };
}

function getAlpha(data, width, height, x, y) {
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return 0;
  }

  return data[(y * width + x) * 4 + 3];
}

export function calculateEdgeWeight(data, width, height, x, y) {
  const near = 2;
  const far = 5;

  const nearAlpha = Math.min(
    getAlpha(data, width, height, x - near, y),
    getAlpha(data, width, height, x + near, y),
    getAlpha(data, width, height, x, y - near),
    getAlpha(data, width, height, x, y + near),
  );

  if (nearAlpha < 55) {
    return 1;
  }

  const farAlpha = Math.min(
    getAlpha(data, width, height, x - far, y),
    getAlpha(data, width, height, x + far, y),
    getAlpha(data, width, height, x, y - far),
    getAlpha(data, width, height, x, y + far),
  );

  return farAlpha < 55 ? 0.52 : 0;
}

export function generateMorphTargets(count, targetPositions) {
  const textCanvas = document.createElement("canvas");
  textCanvas.width = 800;
  textCanvas.height = 500;

  const ctx = textCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!ctx || !CONFIG.morph.enabled) {
    return new Float32Array(targetPositions);
  }

  const targets = new Float32Array(count * 3);
  const text = CONFIG.morph.initials;

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let fontSize = 400;

  const setFont = () => {
    ctx.font =
      `${CONFIG.morph.fontWeight} ` +
      `${fontSize}px ` +
      CONFIG.morph.fontFamily;
  };

  setFont();

  const measuredWidth = ctx.measureText(text).width;

  if (measuredWidth > 720) {
    fontSize *= 720 / measuredWidth;
    setFont();
  }

  ctx.fillText(text, textCanvas.width / 2, textCanvas.height / 2);

  const image = ctx.getImageData(0, 0, textCanvas.width, textCanvas.height);
  const samples = new Uint32Array(image.width * image.height);

  let available = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const pixel = y * image.width + x;
      const alpha = image.data[pixel * 4 + 3];

      if (alpha < 100) continue;

      samples[available++] = pixel;

      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  if (!available) {
    return new Float32Array(targetPositions);
  }

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  const scale = Math.min(
    320 / Math.max(1, maxX - minX),
    220 / Math.max(1, maxY - minY),
  );

  for (let i = 0; i < count; i++) {
    const sampleIndex = Math.floor((i / count) * available);
    const pixel = samples[sampleIndex];

    const x = pixel % image.width;
    const y = Math.floor(pixel / image.width);

    const j = i * 3;
    targets[j] = (x - centerX) * scale + random(-0.28, 0.28);
    targets[j + 1] = -(y - centerY) * scale + random(-0.28, 0.28);
    targets[j + 2] = random(-1.8, 1.8);
  }

  return targets;
}

export function buildPointCloud(
  imageData,
  originalImageScale,
  uniforms,
  scene,
) {
  const { width, height, data } = imageData;

  const imageScale = Math.min(
    CONFIG.portrait.width / width,
    CONFIG.portrait.height / height,
  );

  const alphaThreshold = CONFIG.performance.alphaThreshold;
  const particleCount = countVisiblePixels(imageData);

  if (!particleCount) {
    throw new Error("HeroImage: The image contains no visible pixels.");
  }

  const targetPositions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const randomValues = new Float32Array(particleCount * 3);
  const edgeWeights = new Float32Array(particleCount);
  const sourceAlpha = new Float32Array(particleCount);

  const particleOffsets = new Float32Array(particleCount * 3);
  const velocities = new Float32Array(particleCount * 3);
  const dynamicData = new Float32Array(particleCount * 4);
  const colorMemory = new Float32Array(particleCount);

  const halfWidth = width * 0.5;
  const halfHeight = height * 0.5;

  // Restore original Z scaling using original source scale even if downsampled.
  const scaledDepth = CONFIG.portrait.flatPortrait
    ? 0
    : CONFIG.portrait.depthRelief * originalImageScale;

  let particleIndex = 0;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const index = (rowOffset + x) * 4;
      const alpha = data[index + 3];

      if (alpha <= alphaThreshold) {
        continue;
      }

      const j = particleIndex * 3;
      const r = data[index] / 255;
      const g = data[index + 1] / 255;
      const b = data[index + 2] / 255;

      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

      // Pixel-center alignment.
      targetPositions[j] = (x + 0.5 - halfWidth) * imageScale;
      targetPositions[j + 1] = (halfHeight - y - 0.5) * imageScale;
      targetPositions[j + 2] = (luminance - 0.5) * scaledDepth;

      colors[j] = r;
      colors[j + 1] = g;
      colors[j + 2] = b;

      sourceAlpha[particleIndex] = alpha / 255;

      randomValues[j] = Math.random();
      randomValues[j + 1] = Math.random();
      randomValues[j + 2] = Math.random();

      edgeWeights[particleIndex] = calculateEdgeWeight(
        data,
        width,
        height,
        x,
        y,
      );

      particleIndex++;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(targetPositions, 3),
  );
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aRandom", new THREE.BufferAttribute(randomValues, 3));
  geometry.setAttribute("aEdge", new THREE.BufferAttribute(edgeWeights, 1));
  geometry.setAttribute(
    "aSourceAlpha",
    new THREE.BufferAttribute(sourceAlpha, 1),
  );
  const morphAttribute = new THREE.BufferAttribute(
    new Float32Array(particleCount * 3),
    3,
  );
  geometry.setAttribute("aMorphTarget", morphAttribute);

  // Build the initials only when first needed, so they don't delay the portrait.
  let morphReady = false;
  geometry.userData.prepareMorph = () => {
    if (morphReady) return;
    morphAttribute.array.set(
      generateMorphTargets(particleCount, targetPositions),
    );
    morphAttribute.needsUpdate = true;
    morphReady = true;
  };
  geometry.setAttribute(
    "aDynamic",
    new THREE.BufferAttribute(dynamicData, 4).setUsage(THREE.DynamicDrawUsage),
  );

  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uSoftPass: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    // Needed for the photo's contrast: brighter pixels sit
    // slightly nearer, so they cover their darker neighbors.
    depthWrite: true,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  // Second pass for soft particles. It shares the geometry and
  // uniforms, and follows the tilt as a child of "points".
  const softMaterial = material.clone();
  softMaterial.uniforms = { ...uniforms, uSoftPass: { value: 1 } };
  softMaterial.depthWrite = false;

  const softPoints = new THREE.Points(geometry, softMaterial);
  softPoints.frustumCulled = false;
  softPoints.renderOrder = 1;
  points.add(softPoints);

  return {
    points,
    geometry,
    material,
    particleCount,
    imageScale,
    scaledDepth,
    targetPositions,
    particleOffsets,
    velocities,
    dynamicData,
    colorMemory,
  };
}

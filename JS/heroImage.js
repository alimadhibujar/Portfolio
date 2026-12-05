import { imgData } from "./dataImage.js";

document.addEventListener("DOMContentLoaded", () => {
  let renderer, scene, camera, points, container;
  const samplingInterval = 1;

  let targetPositions = null; // clear image positions (centered & scaled)
  let startPositions = null; // scattered positions (used for reverse drag effect)
  let currentPositions = null; // current positions for the point cloud
  let originalColors = null; // store original colors for restoration
  let currentColors = null; // current colors for dynamic effects
  let velocities = null; // per-particle velocities for fluid magnetic effect

  // For the initial load animation (scatter -> clear)
  let animationStartTime = null;
  let loadAnimationDone = false;

  // Reduced effects mode (respects OS preference or FX Studio toggle)
  let reducedEffectsMode =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Helper to notify the Hint Pills when the user interacts with #heroImage
  const markHeroHint = (type) => {
    document.dispatchEvent(
      new CustomEvent("fx:hero-interaction", { detail: { type } })
    );
  };

  // Drag-related variables for reverse (clear -> scatter) animation
  let isDragging = false;
  let dragStart = { x: 0, y: 0 };
  let currentDragDelta = { x: 0, y: 0 };
  let initialDragDelta = { x: 0, y: 0 }; // To store drag delta at release start
  let currentDragProgress = 0; // 0 = clear image, 1 = fully scattered state
  let dragReleaseAnimating = false;
  let dragReleaseStartTime = null;
  const dragThreshold = 300; // drag distance (px) for full scatter effect
  const dragReleaseDuration = 700; // ms for the release animation

  // Vortex effect parameters
  const vortexStrength = 0.8; // Controls the intensity of the swirl
  const vortexRadius = 300; // Effective radius of the vortex
  const depthFactor = 60; // How much the particles move in Z direction during drag
  const dragDecayFactor = 0.92; // Decay factor for smooth animation when released

  // Tilt-related variables for mouseover effect
  let mouseX = 0; // Normalized X position [-1, 1]
  let mouseY = 0; // Normalized Y position [-1, 1]
  let mouseWorldX = 0; // Mouse position in world coordinates
  let mouseWorldY = 0;
  const maxTiltAngle = 20; // Maximum tilt in degrees
  let currentTiltX = 0;
  let currentTiltY = 0;

  // Magnetic cursor effect
  const magneticRadius = 120; // Radius of magnetic influence
  const magneticStrength = 0.3; // Strength of magnetic pull
  let isMagneticActive = false;
  // Fluid mouse-velocity tracking (world coords)
  let prevMouseWorldX = 0;
  let prevMouseWorldY = 0;
  let mouseVelX = 0;
  let mouseVelY = 0;

  // Wave/Ripple effect
  let waveAnimations = []; // Array to track multiple wave animations
  const waveSpeed = 0.8; // Speed of wave propagation
  const waveMaxRadius = 400; // Maximum radius of wave
  const waveStrength = 30; // Strength of wave displacement

  // Breathing animation
  const breathingSpeed = 0.001; // Speed of breathing animation
  const breathingAmplitude = 5; // Amplitude of breathing effect

  // Natural color enhancement (subtle glow/brightness)
  let colorEnhancement = 0; // Amount of color enhancement (0 to 1)
  const colorEnhanceSpeed = 0.03; // Speed of color transition

  // Spotlight color-reveal effect
  let grayscaleColors = null; // desaturated copy of original colors (resting state)
  let spotlightActive = false; // whether the spotlight follows the cursor
  let spotlightX = 0; // eased spotlight position (world coords)
  let spotlightY = 0;
  const spotlightEase = 0.12; // trailing smoothness of the spotlight
  const spotlightRadius = 140; // fully-colored core radius
  const spotlightSoftness = 70; // soft falloff band beyond the core
  // Respect reduced-motion: disable the animated spotlight entirely
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const maxBrightnessBoost = 0.15; // Maximum brightness increase (subtle)
  const warmthFactor = 0.05; // Slight warm tint during interaction

  // Portrait bounding box in world units. The point cloud is scaled to fit it
  // (see createPointCloud) and the camera is framed around it (see fitCamera).
  const PORTRAIT_W = 400;
  const PORTRAIT_H = 360;
  const FIT_PADDING = 0.95; // breathing room around the portrait (1 = edge to edge)
  const VERTICAL_NUDGE = 0.05; // portrait sits this fraction of the view height lower

  let imgWidth = 0;
  let imgHeight = 0;
  let imageScale = 1; // computed scale factor

  // Render-loop lifecycle: only animate while the tab is visible AND the hero
  // canvas is actually on screen (Home section). Otherwise the rAF loop keeps
  // burning CPU/GPU in the background.
  const MAX_PIXEL_RATIO = 2;
  let rafId = null;
  let isCanvasVisible = false;
  let visibilityObserver = null;
  let resizeObserver = null;
  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;

  const shouldRender = () =>
    !document.hidden && isCanvasVisible && points !== undefined;

  const start = () => {
    if (rafId === null && shouldRender()) {
      rafId = requestAnimationFrame(render);
    }
  };

  const stop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  // Re-evaluate on visibility / intersection changes
  const syncRenderLoop = () => {
    if (shouldRender()) start();
    else stop();
  };

  const init = () => {
    const canvas = document.getElementById("heroImage");
    // The canvas is sized from its container (.image-container), never from the
    // window, so the render aspect always matches the displayed aspect.
    container = canvas.parentElement;

    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
    });

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(75, 1, 0.1, 2000);
    scene.add(camera);

    // Sizes the renderer and frames the camera from the container's size.
    onResize();

    const image = new Image();
    image.onload = () => {
      imgWidth = image.width;
      imgHeight = image.height;
      createPointCloud(getImageData(image));
      // Start load animation: from scattered (startPositions) to clear (targetPositions)
      animationStartTime = performance.now();
      start();
    };
    image.onerror = () => {
      console.error("Error loading image!");
    };
    image.src = imgData;

    // Only run rAF while the hero canvas is on screen (Home section).
    if ("IntersectionObserver" in window) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isCanvasVisible = entry.isIntersecting;
          syncRenderLoop();
        },
        { threshold: 0 },
      );
      visibilityObserver.observe(container);
    } else {
      // Fallback: keep animating if IntersectionObserver is unavailable
      isCanvasVisible = true;
      syncRenderLoop();
    }

    // Pause the loop whenever the tab is hidden.
    document.addEventListener("visibilitychange", syncRenderLoop, false);

    // Track the container itself: it also changes on orientation change,
    // breakpoint changes and layout shifts that never fire a window resize.
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);
    } else {
      window.addEventListener("resize", onResize, false);
    }
    setupInteractionEvents(canvas);
  };

  const getImageData = (image) => {
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = image.width;
    tempCanvas.height = image.height;
    const ctx = tempCanvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
  };

  const createPointCloud = (imagedata) => {
    const positions = [];
    const colors = [];
    // Loop through the image data sampling every N pixels.
    for (let y = 0; y < imagedata.height; y += samplingInterval) {
      for (let x = 0; x < imagedata.width; x += samplingInterval) {
        const alphaIndex = (x + imagedata.width * y) * 4 + 3;
        if (imagedata.data[alphaIndex] > 0) {
          // Calculate clear image positions centered at (0,0)
          const px = x - imagedata.width / 2;
          const py = -y + imagedata.height / 2;

          const r = imagedata.data[(x + imagedata.width * y) * 4] / 255;
          const g = imagedata.data[(x + imagedata.width * y) * 4 + 1] / 255;
          const b = imagedata.data[(x + imagedata.width * y) * 4 + 2] / 255;

          // Brighter pixels pop forward in Z-space (2.5D hologram relief effect)
          const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
          const depthRelief = 5; // Adjust how "3D" the portrait feels
          const pz = (luminance - 0.5) * depthRelief;
          positions.push(px, py, pz);

          colors.push(r, g, b);
        }
      }
    }
    // Compute scale factor so that the clear image fits within PORTRAIT_W x PORTRAIT_H.
    imageScale = Math.min(
      PORTRAIT_W / imagedata.width,
      PORTRAIT_H / imagedata.height,
    );
    for (let i = 0; i < positions.length; i++) {
      positions[i] *= imageScale;
    }

    // Set targetPositions to the clear (centered & scaled) positions.
    targetPositions = new Float32Array(positions);
    // Create startPositions for the scattered state.
    startPositions = new Float32Array(positions.length);
    currentPositions = new Float32Array(positions.length);
    // Per-particle velocities for the fluid magnetic scatter effect.
    velocities = new Float32Array(positions.length); // initialized to 0
    // Store original colors, build grayscale resting colors, create current
    // colors (start desaturated – the spotlight reveals the real colors)
    originalColors = new Float32Array(colors);
    grayscaleColors = new Float32Array(colors.length);
    for (let i = 0; i < colors.length; i += 3) {
      const luminance =
        0.299 * originalColors[i] +
        0.587 * originalColors[i + 1] +
        0.114 * originalColors[i + 2];
      grayscaleColors[i] = luminance;
      grayscaleColors[i + 1] = luminance;
      grayscaleColors[i + 2] = luminance;
    }
    currentColors = new Float32Array(grayscaleColors);

    // Scatter range is relative to the clear image size.
    const scatterRange = 500 * imageScale;
    for (let i = 0; i < positions.length; i++) {
      startPositions[i] = positions[i] + (Math.random() - 0.5) * scatterRange;
      currentPositions[i] = startPositions[i];
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(currentPositions, 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(currentColors, 3),
    );
    geometry.computeVertexNormals();

    const material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      sizeAttenuation: true,
    });

    points = new THREE.Points(geometry, material);
    scene.add(points);
  };

  // Frame the camera so the whole portrait stays visible at any container
  // aspect ratio ("contain" fit). The FOV stays fixed and the camera dollies,
  // which keeps the point size proportional to the portrait at every size.
  const fitCamera = (w, h) => {
    const aspect = w / h;
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    // World-space height the view must cover: tall enough for the portrait's
    // height (plus the vertical nudge on both sides), and wide enough for its
    // width on narrow containers.
    const visibleH = Math.max(
      (PORTRAIT_H * FIT_PADDING) / (1 - 2 * VERTICAL_NUDGE),
      (PORTRAIT_W * FIT_PADDING) / aspect,
    );
    camera.aspect = aspect;
    camera.position.set(
      0,
      visibleH * VERTICAL_NUDGE,
      visibleH / (2 * Math.tan(halfFov)),
    );
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(); // screenToWorld may run before the next render
  };

  const onResize = () => {
    if (!renderer || !camera || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return; // hidden (display: none): keep last good size
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    if (w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w;
    lastH = h;
    lastDpr = dpr;

    renderer.setPixelRatio(dpr);
    // updateStyle=false: CSS (#heroImage { width/height: 100% }) owns the
    // display size, so the canvas can't drift away from the camera aspect.
    renderer.setSize(w, h, false);
    fitCamera(w, h);

    // setSize clears the drawing buffer; redraw now so there is no blank frame
    // before the next animation frame.
    if (points) renderer.render(scene, camera);
  };

  // Convert screen coordinates to world coordinates
  const screenToWorld = (screenX, screenY) => {
    const vector = new THREE.Vector3(screenX, screenY, 0.5);
    vector.unproject(camera);
    const dir = vector.sub(camera.position).normalize();
    const distance = -camera.position.z / dir.z;
    const pos = camera.position.clone().add(dir.multiplyScalar(distance));
    return { x: pos.x, y: pos.y };
  };

  // Setup mouse, touch, and click events for all interactions
  const setupInteractionEvents = (canvas) => {
    // Click event for wave ripple effect
    canvas.addEventListener("click", (e) => {
      if (!loadAnimationDone) return;
      const rect = canvas.getBoundingClientRect();
      const clickX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const clickY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const worldPos = screenToWorld(clickX, clickY);

      // Add new wave animation
      waveAnimations.push({
        centerX: worldPos.x,
        centerY: worldPos.y,
        startTime: performance.now(),
        radius: 0,
      });

      // Limit number of concurrent waves
      if (waveAnimations.length > 5) {
        waveAnimations.shift();
      }
      markHeroHint("click");
    });

    canvas.addEventListener("mousedown", (e) => {
      // Ignore drags until the intro finishes; otherwise the release state
      // (dragReleaseAnimating) can strand the load animation mid-scatter.
      if (!loadAnimationDone) return;
      isDragging = true;
      dragReleaseAnimating = false; // cancel any release animation
      dragStart = { x: e.clientX, y: e.clientY };
      currentDragDelta = { x: 0, y: 0 };
      isMagneticActive = false; // Disable magnetic effect during drag
      spotlightActive = false; // Disable spotlight during drag (vortex takes over)
    });

    canvas.addEventListener("mousemove", (e) => {
      if (isDragging) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        currentDragDelta = { x: dx, y: dy };
        const dragDistance = Math.sqrt(dx * dx + dy * dy);
        currentDragProgress = Math.min(1, dragDistance / dragThreshold);
        if (currentDragProgress > 0.08) markHeroHint("drag");
      }
      // Update mouse position for tilt and magnetic effects
      const rect = canvas.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;

      // Convert to world coordinates for magnetic effect
      const worldPos = screenToWorld(mouseX, -mouseY);
      // Track velocity: difference from last frame's world position
      prevMouseWorldX = mouseWorldX;
      prevMouseWorldY = mouseWorldY;
      mouseWorldX = worldPos.x;
      mouseWorldY = worldPos.y;
      mouseVelX = mouseWorldX - prevMouseWorldX;
      mouseVelY = mouseWorldY - prevMouseWorldY;

      // Enable magnetic + spotlight effects when not dragging
      if (!isDragging && loadAnimationDone) {
        isMagneticActive = true;
        spotlightActive = true;
        markHeroHint("hover");
        // Snap spotlight on first activation to avoid sweeping from (0,0)
        if (spotlightX === 0 && spotlightY === 0) {
          spotlightX = mouseWorldX;
          spotlightY = mouseWorldY;
        }
      }
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      // Capture drag delta at release for smooth return
      initialDragDelta.x = currentDragDelta.x;
      initialDragDelta.y = currentDragDelta.y;
      dragReleaseAnimating = true;
      dragReleaseStartTime = performance.now();
      isMagneticActive = true; // Re-enable magnetic effect
      spotlightActive = true; // Re-enable spotlight effect
    };

    canvas.addEventListener("mouseup", endDrag, false);
    canvas.addEventListener("mouseleave", () => {
      endDrag();
      // Reset tilt, magnetic and spotlight effects when mouse leaves canvas
      mouseX = 0;
      mouseY = 0;
      mouseVelX = 0;
      mouseVelY = 0;
      isMagneticActive = false;
      spotlightActive = false;
    });

    canvas.addEventListener("mouseenter", (e) => {
      if (!isDragging && loadAnimationDone) {
        isMagneticActive = true;
        spotlightActive = true;
      }
      // Sync prev position to the current cursor world position so the first
      // mousemove doesn't produce a large velocity spike from (0,0).
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const worldPos = screenToWorld(nx, -ny);
      mouseWorldX = worldPos.x;
      mouseWorldY = worldPos.y;
      prevMouseWorldX = mouseWorldX;
      prevMouseWorldY = mouseWorldY;
      mouseVelX = 0;
      mouseVelY = 0;
    });

    // Setup touch events for mobile/tablet support
    canvas.addEventListener("touchstart", (e) => {
      if (!loadAnimationDone) return;
      if (e.touches.length > 0) {
        isDragging = true;
        dragReleaseAnimating = false;
        const touch = e.touches[0];
        dragStart = { x: touch.clientX, y: touch.clientY };
        currentDragDelta = { x: 0, y: 0 };
        isMagneticActive = false;
        spotlightActive = false;

        // Trigger wave on touch
        const rect = canvas.getBoundingClientRect();
        const touchX = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
        const touchY = -((touch.clientY - rect.top) / rect.height) * 2 + 1;
        const worldPos = screenToWorld(touchX, touchY);
        waveAnimations.push({
          centerX: worldPos.x,
          centerY: worldPos.y,
          startTime: performance.now(),
          radius: 0,
        });
      }
    });

    canvas.addEventListener("touchmove", (e) => {
      if (!isDragging) return;
      const touch = e.touches[0];
      const dx = touch.clientX - dragStart.x;
      const dy = touch.clientY - dragStart.y;
      currentDragDelta = { x: dx, y: dy };
      const dragDistance = Math.sqrt(dx * dx + dy * dy);
      currentDragProgress = Math.min(1, dragDistance / dragThreshold);
      if (isDragging && currentDragProgress > 0.08) markHeroHint("drag");
      // Update mouse position for tilt
      const rect = canvas.getBoundingClientRect();
      mouseX = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
      mouseY = ((touch.clientY - rect.top) / rect.height) * 2 - 1;
    });

    canvas.addEventListener(
      "touchend",
      (e) => {
        spotlightActive = false;
        endDrag(e);
      },
      false,
    );
  };

  // Update particle history for trail effect)

  // Apply natural color enhancement (subtle brightness and warmth).
  // Blends from the grayscale resting state towards the original colors,
  // with a slight warm tint, proportional to `intensity` (0..1).
  const applyNaturalColorEnhancement = (intensity) => {
    for (let i = 0; i < grayscaleColors.length; i += 3) {
      // Blend between desaturated and original color
      let r =
        grayscaleColors[i] +
        (originalColors[i] - grayscaleColors[i]) * intensity;
      let g =
        grayscaleColors[i + 1] +
        (originalColors[i + 1] - grayscaleColors[i + 1]) * intensity;
      let b =
        grayscaleColors[i + 2] +
        (originalColors[i + 2] - grayscaleColors[i + 2]) * intensity;

      // Calculate luminance for adaptive enhancement
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

      // Apply subtle brightness boost (more for darker colors, less for bright ones)
      const brightnessBoost =
        maxBrightnessBoost * intensity * (1 - luminance * 0.5);

      // Add slight warm tint (increase red/yellow slightly)
      currentColors[i] = Math.min(
        1,
        r + brightnessBoost + warmthFactor * intensity,
      ); // Red
      currentColors[i + 1] = Math.min(
        1,
        g + brightnessBoost + warmthFactor * intensity * 0.7,
      ); // Green (less for warmth)
      currentColors[i + 2] = Math.min(1, b + brightnessBoost); // Blue (no warmth added)
    }
  };

  // Spotlight color-reveal: blend each particle between grayscale and its
  // original color based on distance to the (eased) cursor position.
  const applySpotlightReveal = () => {
    const outerRadius = spotlightRadius + spotlightSoftness;
    for (let i = 0; i < grayscaleColors.length; i += 3) {
      const dx = targetPositions[i] - spotlightX;
      const dy = targetPositions[i + 1] - spotlightY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance >= outerRadius) {
        currentColors[i] = grayscaleColors[i];
        currentColors[i + 1] = grayscaleColors[i + 1];
        currentColors[i + 2] = grayscaleColors[i + 2];
        continue;
      }

      // Smoothstep falloff: 1 inside the core, easing to 0 at the edge
      let falloff =
        distance <= spotlightRadius
          ? 1
          : 1 - (distance - spotlightRadius) / spotlightSoftness;
      falloff = falloff * falloff * (3 - 2 * falloff);

      currentColors[i] =
        grayscaleColors[i] + (originalColors[i] - grayscaleColors[i]) * falloff;
      currentColors[i + 1] =
        grayscaleColors[i + 1] +
        (originalColors[i + 1] - grayscaleColors[i + 1]) * falloff;
      currentColors[i + 2] =
        grayscaleColors[i + 2] +
        (originalColors[i + 2] - grayscaleColors[i + 2]) * falloff;
    }
  };

  const render = () => {
    rafId = null;
    const now = performance.now();

    // Initial load animation (scatter → clear) — Staggered Swirl + Ease-Out
    // Not gated on drag state: interactions are ignored until this finishes,
    // and the intro must always run to completion.
    if (!loadAnimationDone) {
      const duration = 2600;
      const elapsed = now - animationStartTime;
      let allDone = true;

      for (let i = 0; i < currentPositions.length; i += 3) {
        const tx = targetPositions[i];
        const ty = targetPositions[i + 1];
        const tz = targetPositions[i + 2];

        // Stagger delay based on distance from center (0 to 600 ms delay),
        // so the core forms first and the edges settle smoothly afterward.
        const distFromCenter = Math.sqrt(tx * tx + ty * ty);
        const delay = Math.min(600, distFromCenter * 2.2);

        const localProgress = Math.max(
          0,
          Math.min(1, (elapsed - delay) / (duration - 600)),
        );
        if (localProgress < 1) allDone = false;

        // Cubic ease-out: fast start, buttery smooth landing
        const ease = 1 - Math.pow(1 - localProgress, 3);

        currentPositions[i] =
          startPositions[i] + (tx - startPositions[i]) * ease;
        currentPositions[i + 1] =
          startPositions[i + 1] + (ty - startPositions[i + 1]) * ease;
        currentPositions[i + 2] =
          startPositions[i + 2] + (tz - startPositions[i + 2]) * ease;
      }

      if (allDone) {
        loadAnimationDone = true;
        // Notify other components (e.g. the digital clock) that the
        // hero image has finished its entrance animation.
        document.dispatchEvent(new CustomEvent("hero-image-ready"));
      }
      points.geometry.attributes.position.array.set(currentPositions);
      points.geometry.attributes.position.needsUpdate = true;
    }

    // After load animation is done, handle all effects
    if (loadAnimationDone && reducedEffectsMode) {
      renderer.render(scene, camera);
      return; // Stop continuous rAF loop in Reduced Effects mode once assembled
    }

    if (loadAnimationDone) {
      // Start with target positions
      for (let i = 0; i < currentPositions.length; i++) {
        currentPositions[i] = targetPositions[i];
      }

      // Apply 3D wave undulation (idle state) — diagonal spatial wave ripples
      // across X and Y so each particle is phase-offset by its position,
      // replacing the old "cardboard" breathing with an organic rolling wave.
      for (let i = 0; i < currentPositions.length; i += 3) {
        const px = targetPositions[i];
        const py = targetPositions[i + 1];
        // Diagonal spatial wave across X and Y
        currentPositions[i + 2] +=
          Math.sin(now * 0.002 + px * 0.02 + py * 0.02) * breathingAmplitude;
      }

      // Apply wave ripple effects
      waveAnimations = waveAnimations.filter((wave) => {
        const waveAge = now - wave.startTime;
        wave.radius = waveAge * waveSpeed;

        if (wave.radius > waveMaxRadius) {
          return false; // Remove completed waves
        }

        const waveProgress = wave.radius / waveMaxRadius;
        const waveAmplitude =
          waveStrength * (1 - waveProgress) * Math.sin(waveProgress * Math.PI);

        for (let i = 0; i < currentPositions.length; i += 3) {
          const dx = targetPositions[i] - wave.centerX;
          const dy = targetPositions[i + 1] - wave.centerY;
          const distance = Math.sqrt(dx * dx + dy * dy);

          // Create ring-like wave
          const waveDistance = Math.abs(distance - wave.radius);
          if (waveDistance < 50) {
            const waveFactor = 1 - waveDistance / 50;
            const waveEffect = waveAmplitude * waveFactor;

            // Displace particles perpendicular to wave
            currentPositions[i + 2] += waveEffect;

            // Add slight radial displacement (guard against distance === 0,
            // which would produce NaN and corrupt the particle position)
            if (distance > 0) {
              const radialFactor = waveEffect * 0.2;
              currentPositions[i] += (dx / distance) * radialFactor;
              currentPositions[i + 1] += (dy / distance) * radialFactor;
            }
          }
        }

        return true; // Keep active waves
      });

      // Apply fluid magnetic cursor effect with velocity-based scatter
      if (isMagneticActive && !isDragging) {
        for (let i = 0; i < currentPositions.length; i += 3) {
          const dx = currentPositions[i] - mouseWorldX;
          const dy = currentPositions[i + 1] - mouseWorldY;
          const distSq = dx * dx + dy * dy;

          if (distSq < magneticRadius * magneticRadius) {
            const dist = Math.sqrt(distSq);
            const falloff = Math.pow(1 - dist / magneticRadius, 2);
            // Impart cursor-swipe velocity to nearby particles (dust-in-wind)
            velocities[i] += mouseVelX * falloff * 0.45;
            velocities[i + 1] += mouseVelY * falloff * 0.45;
            velocities[i + 2] +=
              (Math.abs(mouseVelX) + Math.abs(mouseVelY)) * falloff * 0.3;
          }
        }
      }

      // Apply velocity, spring-decay toward target, and smooth friction every frame
      if (velocities !== null) {
        for (let i = 0; i < currentPositions.length; i += 3) {
          // Spring: gently pull displaced particles back toward their home position
          const springX = (targetPositions[i] - currentPositions[i]) * 0.04;
          const springY =
            (targetPositions[i + 1] - currentPositions[i + 1]) * 0.04;
          const springZ =
            (targetPositions[i + 2] - currentPositions[i + 2]) * 0.04;
          velocities[i] = (velocities[i] + springX) * 0.9;
          velocities[i + 1] = (velocities[i + 1] + springY) * 0.9;
          velocities[i + 2] = (velocities[i + 2] + springZ) * 0.9;

          currentPositions[i] += velocities[i];
          currentPositions[i + 1] += velocities[i + 1];
          currentPositions[i + 2] += velocities[i + 2];
        }
      }

      // Handle drag vortex effect
      if (isDragging || dragReleaseAnimating) {
        // Calculate vortex center in normalized coordinates
        const dragCenterX = currentDragDelta.x;
        const dragCenterY = currentDragDelta.y;
        const dragMagnitude = Math.sqrt(
          dragCenterX * dragCenterX + dragCenterY * dragCenterY,
        );

        // Get effective drag progress
        if (dragReleaseAnimating) {
          const releaseElapsed = now - dragReleaseStartTime;
          const releaseProgress = Math.min(
            releaseElapsed / dragReleaseDuration,
            1,
          );
          currentDragProgress = (1 - releaseProgress) * dragDecayFactor;
          currentDragDelta.x = initialDragDelta.x * (1 - releaseProgress);
          currentDragDelta.y = initialDragDelta.y * (1 - releaseProgress);
          if (releaseProgress === 1) {
            dragReleaseAnimating = false;
            currentDragDelta = { x: 0, y: 0 };
          }
        }

        // Apply vortex swirl effect to each point
        for (let i = 0; i < currentPositions.length; i += 3) {
          // Get target position (clear image)
          const targetX = targetPositions[i];
          const targetY = targetPositions[i + 1];
          const targetZ = targetPositions[i + 2];

          // Calculate distance from point to drag center
          const dx = targetX - dragCenterX * 0.25; // Scale down drag influence
          const dy = targetY - dragCenterY * 0.25;
          const distance = Math.sqrt(dx * dx + dy * dy);

          // Calculate vortex influence based on distance (stronger near center)
          const falloff = Math.max(0, 1 - distance / vortexRadius);
          const vortexInfluence =
            falloff * currentDragProgress * vortexStrength;

          // Calculate point angle relative to drag center
          const pointAngle = Math.atan2(dy, dx);

          // Determine rotation direction based on drag motion
          const dragDirectionAngle = Math.atan2(
            currentDragDelta.y,
            currentDragDelta.x,
          );

          // Calculate the angle between the point and drag direction
          const angleDifference = Math.atan2(
            Math.sin(pointAngle - dragDirectionAngle),
            Math.cos(pointAngle - dragDirectionAngle),
          );

          // Set direction multiplier based on which side of the drag vector the point is on
          const directionMultiplier = angleDifference > 0 ? 1 : -1;

          // Calculate swirl angle offset based on distance and drag magnitude
          const swirlAngle =
            directionMultiplier * dragMagnitude * 0.01 * vortexInfluence;

          // Apply rotation to point
          const rotatedAngle = pointAngle + swirlAngle;
          const rotationRadius = distance * (1 + vortexInfluence * 0.2); // Slight outward motion

          // Calculate new position with vortex effect applied
          currentPositions[i] =
            targetX +
            (Math.cos(rotatedAngle) - Math.cos(pointAngle)) *
              rotationRadius *
              vortexInfluence;
          currentPositions[i + 1] =
            targetY +
            (Math.sin(rotatedAngle) - Math.sin(pointAngle)) *
              rotationRadius *
              vortexInfluence;

          // Add depth movement (Z-axis) to create 3D effect
          const zOffset =
            falloff *
            currentDragProgress *
            depthFactor *
            (Math.sin(distance * 0.05 + now * 0.001) * 0.5 + 0.5);
          currentPositions[i + 2] = targetZ + zOffset;

          // Apply some scatter based on distance from center (weaker than the original)
          const scatterX = (startPositions[i] - targetX) * 0.3;
          const scatterY = (startPositions[i + 1] - targetY) * 0.3;
          const scatterZ = (startPositions[i + 2] - targetZ) * 0.3;

          currentPositions[i] += scatterX * currentDragProgress * falloff;
          currentPositions[i + 1] += scatterY * currentDragProgress * falloff;
          currentPositions[i + 2] += scatterZ * currentDragProgress * falloff;
        }

        // Increase color enhancement during drag
        colorEnhancement = Math.min(1, colorEnhancement + colorEnhanceSpeed);
      }

      // Update color enhancement
      if (isDragging || isMagneticActive || waveAnimations.length > 0) {
        colorEnhancement = Math.min(1, colorEnhancement + colorEnhanceSpeed);
      } else {
        colorEnhancement = Math.max(0, colorEnhancement - colorEnhanceSpeed);
      }

      // Ease spotlight position towards cursor for a slick trailing feel
      if (spotlightActive) {
        spotlightX += (mouseWorldX - spotlightX) * spotlightEase;
        spotlightY += (mouseWorldY - spotlightY) * spotlightEase;
      }

      // Apply natural color enhancement / spotlight reveal
      if (
        spotlightActive &&
        !prefersReducedMotion &&
        !isDragging &&
        !dragReleaseAnimating
      ) {
        applySpotlightReveal();
        points.geometry.attributes.color.array.set(currentColors);
        points.geometry.attributes.color.needsUpdate = true;
      } else if (colorEnhancement > 0) {
        applyNaturalColorEnhancement(colorEnhancement);
        points.geometry.attributes.color.array.set(currentColors);
        points.geometry.attributes.color.needsUpdate = true;
      } else {
        // Resting state: desaturated until the spotlight reveals colors.
        // Only re-upload the color buffer when we first enter the resting state
        // (colorEnhancement just hit 0); avoid redundant GPU uploads every frame.
        if (points.geometry.attributes.color.array !== grayscaleColors) {
          points.geometry.attributes.color.array.set(grayscaleColors);
          points.geometry.attributes.color.needsUpdate = true;
        }
      }

      // Update point cloud geometry
      points.geometry.attributes.position.array.set(currentPositions);
      points.geometry.attributes.position.needsUpdate = true;
    }

    const targetTiltY = mouseX * THREE.MathUtils.degToRad(maxTiltAngle);
    const targetTiltX = -mouseY * THREE.MathUtils.degToRad(maxTiltAngle);

    // Smooth damping (lerp) for buttery-smooth 3D tilt
    currentTiltX += (targetTiltX - currentTiltX) * 0.08;
    currentTiltY += (targetTiltY - currentTiltY) * 0.08;

    points.rotation.x = currentTiltX;
    points.rotation.y = currentTiltY;

    renderer.render(scene, camera);

    // Schedule the next frame only while we're allowed to animate.
    start();
  };

  // Re-scatter and replay the signature swirl-in reassembly animation
  const reassembleParticles = () => {
    if (!points || !targetPositions || !startPositions || !currentPositions) return;

    const scatterRange = 500 * imageScale;
    for (let i = 0; i < targetPositions.length; i += 3) {
      // Give a fresh radial/3D burst around each particle's target position
      const angle = Math.random() * Math.PI * 2;
      const radius = (0.25 + Math.random() * 0.75) * scatterRange;
      startPositions[i] = targetPositions[i] + Math.cos(angle) * radius;
      startPositions[i + 1] = targetPositions[i + 1] + Math.sin(angle) * radius;
      startPositions[i + 2] =
        targetPositions[i + 2] + (Math.random() - 0.5) * scatterRange;

      currentPositions[i] = startPositions[i];
      currentPositions[i + 1] = startPositions[i + 1];
      currentPositions[i + 2] = startPositions[i + 2];

      if (velocities) {
        velocities[i] = 0;
        velocities[i + 1] = 0;
        velocities[i + 2] = 0;
      }
    }

    waveAnimations = [];
    isDragging = false;
    dragReleaseAnimating = false;
    currentDragDelta = { x: 0, y: 0 };
    currentDragProgress = 0;
    loadAnimationDone = false;
    animationStartTime = performance.now();

    start();
  };

  // Expose API for the Reassemble button & FX Studio
  window.HeroFX = {
    reassemble: reassembleParticles,
    setReducedEffects(reduced) {
      reducedEffectsMode = Boolean(reduced);
      if (reducedEffectsMode && points && originalColors) {
        // Snap particles cleanly to target positions & full natural color
        currentPositions.set(targetPositions);
        points.geometry.attributes.position.array.set(currentPositions);
        points.geometry.attributes.position.needsUpdate = true;

        applyNaturalColorEnhancement(0.65);
        points.geometry.attributes.color.array.set(currentColors);
        points.geometry.attributes.color.needsUpdate = true;
        points.rotation.set(0, 0, 0);
        renderer.render(scene, camera);
      } else {
        start();
      }
    },
  };

  init();
});

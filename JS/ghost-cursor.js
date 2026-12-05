import GUI from "https://cdn.jsdelivr.net/npm/lil-gui@0.18.2/+esm";
import { vertexShaderSource, fragmentShaderSource } from "./ghost-shaders.js";

document.addEventListener("DOMContentLoaded", () => {
  const canvasEl = document.querySelector("#ghost");
  if (!canvasEl) return;

  const mouseThreshold = 0.1;
  const devicePixelRatio = Math.min(window.devicePixelRatio, 2);
  const mouse = {
    x: 0.25 * window.innerWidth,
    y: 0.8 * window.innerHeight,
    tX: 0.25 * window.innerWidth,
    tY: 0.8 * window.innerHeight,
    moving: false,
    controlsPadding: 0,
  };

  // Curated Mood / Color Presets
  const PRESETS = {
    spirit: {
      size: 0.03,
      smile: 1.0,
      mainColor: [0.98, 0.96, 0.96],
      borderColor: [0.2, 0.5, 0.7],
    },
    aurora: {
      size: 0.032,
      smile: 0.85,
      mainColor: [0.75, 0.82, 1.0],
      borderColor: [0.43, 0.28, 0.67],
    },
    solar: {
      size: 0.028,
      smile: 0.35,
      mainColor: [1.0, 0.82, 0.32],
      borderColor: [0.95, 0.35, 0.15],
    },
    ember: {
      size: 0.035,
      smile: -0.55,
      mainColor: [1.0, 0.42, 0.35],
      borderColor: [0.85, 0.12, 0.08],
    },
  };

  // Effect parameters
  const params = {
    size: 0.03,
    tail: {
      dotsNumber: 25,
      spring: 1.4,
      friction: 0.3,
      gravity: 0,
    },
    smile: 1,
    mainColor: [0.98, 0.96, 0.96],
    borderColor: [0.2, 0.5, 0.7],
    isFlatColor: false,
    angry: {
      isAngry: false,
      targetSize: 0.03,
      targetSmile: 1,
      targetMainColor: [0.98, 0.96, 0.96],
      targetBorderColor: [0.2, 0.5, 0.7],
      transitionSpeed: 0.1,
      releaseStartTime: 0,
      releaseDuration: 500,
    },
    curious: {
      isCurious: false,
      targetSize: 0.03,
      targetSmile: 1,
      targetMainColor: [0.98, 0.96, 0.96],
      targetBorderColor: [0.2, 0.5, 0.7],
      releaseStartTime: 0,
      releaseDuration: 300,
    },
  };

  // Store original values for reset
  const originalParams = {
    size: params.size,
    smile: params.smile,
    mainColor: [...params.mainColor],
    borderColor: [...params.borderColor],
  };

  const originalCuriousParams = {
    size: params.size * 0.8,
    smile: -0.02,
    mainColor: [1.0, 0.8, 0.3],
    borderColor: [0.3, 0.6, 0.8],
  };

  const textureEl = document.createElement("canvas");
  const textureCtx = textureEl.getContext("2d");
  const pointerTrail = new Array(params.tail.dotsNumber);
  const dotSize = (i) =>
    params.size *
    window.innerHeight *
    (1 - 0.2 * Math.pow((3 * i) / params.tail.dotsNumber - 1, 2));

  for (let i = 0; i < params.tail.dotsNumber; i++) {
    pointerTrail[i] = {
      x: mouse.x,
      y: mouse.y,
      vx: 0,
      vy: 0,
      opacity: 0.04 + 0.3 * Math.pow(1 - i / params.tail.dotsNumber, 4),
      bordered: 0.6 * Math.pow(1 - i / params.tail.dotsNumber, 1),
      r: dotSize(i),
    };
  }

  let uniforms;
  let guiInstance = null;
  let borderColorControl = null;
  let rafId = null;
  let isEnabled = true;

  const gl = initShader();
  if (!gl) return;
  createControls();
  setupDragEvents();
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  startLoop();

  window.addEventListener("mousemove", (e) => {
    updateMousePosition(e.clientX, e.clientY);
  });
  window.addEventListener("touchmove", (e) => {
    if (e.targetTouches[0]) {
      updateMousePosition(e.targetTouches[0].clientX, e.targetTouches[0].clientY);
    }
  });
  window.addEventListener("click", (e) => {
    updateMousePosition(e.clientX, e.clientY);
  });

  let movingTimer = setTimeout(() => (mouse.moving = false), 300);

  function startLoop() {
    if (rafId === null && isEnabled) {
      rafId = requestAnimationFrame(render);
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Expose Public API for FX Studio Popover
  window.GhostFX = {
    setEnabled(enabled) {
      isEnabled = Boolean(enabled);
      if (isEnabled) {
        startLoop();
      } else {
        stopLoop();
        gl.clearColor(0.0, 0.0, 0.0, 0.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
    setPreset(presetName) {
      const preset = PRESETS[presetName];
      if (!preset) return;
      params.size = preset.size;
      params.smile = preset.smile;
      params.mainColor = [...preset.mainColor];
      params.borderColor = [...preset.borderColor];

      originalParams.size = preset.size;
      originalParams.smile = preset.smile;
      originalParams.mainColor = [...preset.mainColor];
      originalParams.borderColor = [...preset.borderColor];

      for (let i = 0; i < params.tail.dotsNumber; i++) {
        pointerTrail[i].r = dotSize(i);
      }

      gl.uniform1f(uniforms.u_size, params.size);
      gl.uniform3f(uniforms.u_main_color, ...params.mainColor);
      gl.uniform3f(uniforms.u_border_color, ...params.borderColor);

      if (guiInstance) {
        guiInstance.controllersRecursive().forEach((c) => c.updateDisplay());
      }
    },
    setFlatStyle(isFlat) {
      params.isFlatColor = Boolean(isFlat);
      gl.uniform1f(uniforms.u_flat_color, params.isFlatColor ? 1 : 0);
      if (borderColorControl) {
        borderColorControl.disable(params.isFlatColor);
      }
      if (guiInstance) {
        guiInstance.controllersRecursive().forEach((c) => c.updateDisplay());
      }
    },
  };

  function updateMousePosition(eX, eY) {
    mouse.moving = true;
    if (mouse.controlsPadding < 0) {
      mouse.moving = false;
    }
    clearTimeout(movingTimer);
    movingTimer = setTimeout(() => {
      mouse.moving = false;
    }, 300);

    mouse.tX = eX;
    const size = params.size * window.innerHeight;
    eY -= 0.6 * size;
    mouse.tY = eY > size ? eY : size;
    mouse.tY -= mouse.controlsPadding;
  }

  function setupDragEvents() {
    const heroImage = document.querySelector("#heroImage");
    if (!heroImage) return;

    function makeGhostAngry() {
      params.angry.isAngry = true;
      params.angry.releaseStartTime = 0;
      params.angry.targetSize = originalParams.size * 1.3;
      params.angry.targetSmile = -0.8;
      params.angry.targetMainColor = [0.2, 0.4, 0.6];
      params.angry.targetBorderColor = [0.8, 0.2, 0.1];
    }

    function calmGhostDown() {
      if (params.angry.isAngry) {
        params.angry.releaseStartTime = performance.now();
        params.angry.isAngry = false;
        params.angry.targetSize = originalParams.size;
        params.angry.targetSmile = originalParams.smile;
        params.angry.targetMainColor = [...originalParams.mainColor];
        params.angry.targetBorderColor = [...originalParams.borderColor];
      }
    }

    function makeGhostCurious() {
      params.curious.isCurious = true;
      params.curious.releaseStartTime = 0;
      params.curious.targetSize = originalCuriousParams.size;
      params.curious.targetSmile = originalCuriousParams.smile;
      params.curious.targetMainColor = [...originalCuriousParams.mainColor];
      params.curious.targetBorderColor = [...originalCuriousParams.borderColor];
    }

    function calmCuriousDown() {
      if (params.curious.isCurious) {
        params.curious.releaseStartTime = performance.now();
        params.curious.isCurious = false;
        params.curious.targetSize = originalParams.size;
        params.curious.targetSmile = originalParams.smile;
        params.curious.targetMainColor = [...originalParams.mainColor];
        params.curious.targetBorderColor = [...originalParams.borderColor];
      }
    }

    heroImage.addEventListener("mousedown", () => {
      makeGhostAngry();
      const handleMouseUp = () => {
        calmGhostDown();
        document.removeEventListener("mouseup", handleMouseUp);
      };
      document.addEventListener("mouseup", handleMouseUp);
    });

    heroImage.addEventListener("touchstart", () => {
      makeGhostAngry();
      const handleTouchEnd = () => {
        calmGhostDown();
        document.removeEventListener("touchend", handleTouchEnd);
      };
      document.addEventListener("touchend", handleTouchEnd);
    });

    heroImage.addEventListener("dragstart", makeGhostAngry);
    heroImage.addEventListener("dragend", calmGhostDown);

    const links = document.querySelectorAll(
      'a[href*="#"], a[href="CV/cv.html"], .social-links a, #D3Cube a, .swiper-container a, .contact-text a, .animated-link, .modal__links a'
    );
    links.forEach((link) => {
      link.addEventListener("mouseenter", makeGhostCurious);
      link.addEventListener("mouseleave", calmCuriousDown);
    });
  }

  function updateAngryState(currentTime) {
    let progress = 1;
    if (!params.angry.isAngry && params.angry.releaseStartTime > 0) {
      const elapsed = currentTime - params.angry.releaseStartTime;
      progress = Math.max(0, 1 - elapsed / params.angry.releaseDuration);
      if (elapsed >= params.angry.releaseDuration) {
        params.angry.releaseStartTime = 0;
        progress = 0;
      }
    } else if (params.angry.isAngry) {
      progress = 1;
    } else {
      progress = 0;
    }

    const easeProgress = 1 - Math.pow(1 - progress, 3);
    const invProgress = 1 - easeProgress;

    params.size =
      params.angry.targetSize * easeProgress + originalParams.size * invProgress;
    params.smile =
      params.angry.targetSmile * easeProgress + originalParams.smile * invProgress;

    for (let i = 0; i < 3; i++) {
      params.mainColor[i] =
        params.angry.targetMainColor[i] * easeProgress +
        originalParams.mainColor[i] * invProgress;
      params.borderColor[i] =
        params.angry.targetBorderColor[i] * easeProgress +
        originalParams.borderColor[i] * invProgress;
    }

    for (let i = 0; i < params.tail.dotsNumber; i++) {
      pointerTrail[i].r = dotSize(i);
    }
  }

  function updateCuriousState(currentTime) {
    let progress = 1;
    if (!params.curious.isCurious && params.curious.releaseStartTime > 0) {
      const elapsed = currentTime - params.curious.releaseStartTime;
      progress = Math.max(0, 1 - elapsed / params.curious.releaseDuration);
      if (elapsed >= params.curious.releaseDuration) {
        params.curious.releaseStartTime = 0;
        progress = 0;
      }
    } else if (params.curious.isCurious) {
      progress = 1;
    } else {
      progress = 0;
    }

    const easeProgress = 1 - Math.pow(1 - progress, 3);
    const invProgress = 1 - easeProgress;

    if (!params.angry.isAngry) {
      params.size =
        params.curious.targetSize * easeProgress +
        originalParams.size * invProgress;
      params.smile =
        params.curious.targetSmile * easeProgress +
        originalParams.smile * invProgress;

      for (let i = 0; i < 3; i++) {
        params.mainColor[i] =
          params.curious.targetMainColor[i] * easeProgress +
          originalParams.mainColor[i] * invProgress;
        params.borderColor[i] =
          params.curious.targetBorderColor[i] * easeProgress +
          originalParams.borderColor[i] * invProgress;
      }
    }

    for (let i = 0; i < params.tail.dotsNumber; i++) {
      pointerTrail[i].r = dotSize(i);
    }
  }

  function initShader() {
    const gl =
      canvasEl.getContext("webgl") || canvasEl.getContext("experimental-webgl");
    if (!gl) return null;

    function createShader(gl, sourceCode, type) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, sourceCode);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vertexShader = createShader(gl, vertexShaderSource, gl.VERTEX_SHADER);
    const fragmentShader = createShader(gl, fragmentShaderSource, gl.FRAGMENT_SHADER);

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

    uniforms = {};
    const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < uniformCount; i++) {
      const uniformName = gl.getActiveUniform(program, i).name;
      uniforms[uniformName] = gl.getUniformLocation(program, uniformName);
    }

    const vertices = new Float32Array([-1.0, -1.0, 1.0, -1.0, -1.0, 1.0, 1.0, 1.0]);
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    gl.useProgram(program);
    const positionLocation = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(positionLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const canvasTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, canvasTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureEl);
    gl.uniform1i(uniforms.u_texture, 0);

    gl.uniform1f(uniforms.u_size, params.size);
    gl.uniform3f(uniforms.u_main_color, ...params.mainColor);
    gl.uniform3f(uniforms.u_border_color, ...params.borderColor);

    return gl;
  }

  function updateTexture() {
    textureCtx.fillStyle = "black";
    textureCtx.fillRect(0, 0, textureEl.width, textureEl.height);
    pointerTrail.forEach((p, pIdx) => {
      if (pIdx === 0) {
        p.x = mouse.x;
        p.y = mouse.y;
      } else {
        p.vx += (pointerTrail[pIdx - 1].x - p.x) * params.tail.spring;
        p.vx *= params.tail.friction;
        p.vy += (pointerTrail[pIdx - 1].y - p.y) * params.tail.spring;
        p.vy *= params.tail.friction;
        p.vy += params.tail.gravity;
        p.x += p.vx;
        p.y += p.vy;
      }
      const grd = textureCtx.createRadialGradient(
        p.x,
        p.y,
        p.r * p.bordered,
        p.x,
        p.y,
        p.r
      );
      grd.addColorStop(0, "rgba(255, 255, 255, " + p.opacity + ")");
      grd.addColorStop(1, "rgba(255, 255, 255, 0)");
      textureCtx.beginPath();
      textureCtx.fillStyle = grd;
      textureCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      textureCtx.fill();
    });
  }

  function render() {
    rafId = null;
    if (!isEnabled) return;

    const currentTime = performance.now();
    updateAngryState(currentTime);
    updateCuriousState(currentTime);

    gl.uniform1f(uniforms.u_time, currentTime);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (mouse.moving && !params.angry.isAngry && !params.curious.isCurious) {
      params.smile -= 0.05;
      params.smile = Math.max(params.smile, -0.1);
      params.tail.gravity -= 10 * params.size;
      params.tail.gravity = Math.max(params.tail.gravity, 0);
    } else if (
      !params.angry.isAngry &&
      !params.curious.isCurious &&
      params.angry.releaseStartTime === 0 &&
      params.curious.releaseStartTime === 0
    ) {
      params.smile += 0.01;
      params.smile = Math.min(params.smile, originalParams.smile);
      if (params.tail.gravity > 25 * params.size) {
        params.tail.gravity =
          (25 + 5 * (1 + Math.sin(0.002 * currentTime))) * params.size;
      } else {
        params.tail.gravity += params.size;
      }
    }

    mouse.x += (mouse.tX - mouse.x) * mouseThreshold;
    mouse.y += (mouse.tY - mouse.y) * mouseThreshold;

    gl.uniform1f(uniforms.u_size, params.size);
    gl.uniform1f(uniforms.u_smile, params.smile);
    gl.uniform3f(uniforms.u_main_color, ...params.mainColor);
    gl.uniform3f(uniforms.u_border_color, ...params.borderColor);
    gl.uniform2f(
      uniforms.u_pointer,
      mouse.x / window.innerWidth,
      1.0 - mouse.y / window.innerHeight
    );
    gl.uniform2f(
      uniforms.u_target_pointer,
      mouse.tX / window.innerWidth,
      1.0 - mouse.tY / window.innerHeight
    );

    updateTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureEl);

    startLoop();
  }

  function resizeCanvas() {
    canvasEl.width = window.innerWidth * devicePixelRatio;
    canvasEl.height = window.innerHeight * devicePixelRatio;
    textureEl.width = window.innerWidth;
    textureEl.height = window.innerHeight;
    gl.viewport(0, 0, canvasEl.width, canvasEl.height);
    gl.uniform1f(uniforms.u_ratio, canvasEl.width / canvasEl.height);
    for (let i = 0; i < params.tail.dotsNumber; i++) {
      pointerTrail[i].r = dotSize(i);
    }
  }

  function createControls() {
    guiInstance = new GUI({ title: "Ghost Uniforms" });
    guiInstance.open();
    guiInstance.add(params, "size", 0.02, 0.12, 0.005).onChange((v) => {
      originalParams.size = v;
      for (let i = 0; i < params.tail.dotsNumber; i++) {
        pointerTrail[i].r = dotSize(i);
      }
      gl.uniform1f(uniforms.u_size, params.size);
    });
    guiInstance.addColor(params, "mainColor").onChange((v) => {
      originalParams.mainColor = [...v];
      gl.uniform3f(uniforms.u_main_color, v[0], v[1], v[2]);
    });
    borderColorControl = guiInstance
      .addColor(params, "borderColor")
      .onChange((v) => {
        originalParams.borderColor = [...v];
        gl.uniform3f(uniforms.u_border_color, v[0], v[1], v[2]);
      });
    guiInstance.add(params, "isFlatColor").onFinishChange((v) => {
      borderColorControl.disable(v);
      gl.uniform1f(uniforms.u_flat_color, v ? 1 : 0);
    });

    const controlsEl = document.querySelector(".lil-gui");
    if (controlsEl) {
      controlsEl.addEventListener("mouseenter", () => {
        mouse.controlsPadding = -controlsEl.getBoundingClientRect().height;
      });
      controlsEl.addEventListener("mouseleave", () => {
        mouse.controlsPadding = 0;
      });
    }
  }
});

// // // // /* -----------------------------------------------
// // // // /* How to use? : Check the GitHub README
// // // // /* ----------------------------------------------- */

// // // // /* To load a config file (particles.json) you need to host this demo (MAMP/WAMP/local)... */

// // // // // particlesJS.load("particles-js", "particles.json", function () {
// // // // //   console.log("particles.json loaded - callback");
// // // // // });

// // // // /* Otherwise just put the config content (json): */

/* Interactive Atmosphere & Weather Engine (particles.js)
/* ----------------------------------------------- */

(function () {
  "use strict";

  // ===========================================================================
  // 1. HELPERS & UTILITIES
  // ===========================================================================
  const isMobile = () => window.innerWidth < 768;
  const isLightTheme = () =>
    document.documentElement.getAttribute("data-theme") === "light";
  const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

  // Fast O(1) removal for unordered particle pools
  const fastRemove = (arr, index) => {
    const last = arr.pop();
    if (index < arr.length) {
      arr[index] = last;
    }
  };

  // ===========================================================================
  // 2. ASSETS & PROCEDURAL SPRITES
  // ===========================================================================
  const assets = {
    snow: new Image(),
    pineNeedles: new Image(),
    leaves: [new Image(), new Image(), new Image()],
  };

  assets.snow.src = "img/snow.webp";
  assets.pineNeedles.src = "img/pine-needles.webp";
  assets.leaves[0].src = "img/gold-maple.webp";
  assets.leaves[1].src = "img/japanese-maple-leaf.webp";
  assets.leaves[2].src = "img/autumn-maple-leaf.webp";

  const leafSprites = {};

  const buildLeafSprites = () => {
    const palettes = [
      {
        id: "oak-russet",
        c1: "#fb923c",
        c2: "#c2410c",
        c3: "#7c2d12",
        vein: "#fdba74",
      },
      {
        id: "birch-amber",
        c1: "#fde047",
        c2: "#eab308",
        c3: "#a16207",
        vein: "#713f12",
      },
      {
        id: "forest-olive",
        c1: "#a3e635",
        c2: "#82a30d",
        c3: "#c7d450",
        vein: "#d9f99d",
      },
    ];

    palettes.forEach((pal, idx) => {
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(1.5, 1.5); // Scale 64x64 coords cleanly to 96x96

      const grad = ctx.createLinearGradient(8, 8, 56, 56);
      grad.addColorStop(0, pal.c1);
      grad.addColorStop(0.55, pal.c2);
      grad.addColorStop(1, pal.c3);
      ctx.fillStyle = grad;
      ctx.strokeStyle = pal.c3;
      ctx.lineWidth = 1.25;
      ctx.beginPath();

      if (idx % 2 === 0) {
        // 5-lobe Autumn Leaf
        ctx.moveTo(32, 4);
        ctx.lineTo(37, 18);
        ctx.lineTo(51, 11);
        ctx.lineTo(45, 25);
        ctx.lineTo(59, 28);
        ctx.lineTo(45, 38);
        ctx.lineTo(51, 49);
        ctx.lineTo(35, 45);
        ctx.lineTo(32, 54);
        ctx.lineTo(29, 45);
        ctx.lineTo(13, 49);
        ctx.lineTo(19, 38);
        ctx.lineTo(5, 28);
        ctx.lineTo(19, 25);
        ctx.lineTo(13, 11);
        ctx.lineTo(27, 18);
        ctx.closePath();
      } else {
        // Pointed Birch / Alder Autumn Leaf
        ctx.moveTo(32, 5);
        ctx.bezierCurveTo(48, 16, 54, 34, 32, 52);
        ctx.bezierCurveTo(10, 34, 16, 16, 32, 5);
        ctx.closePath();
      }

      ctx.fill();
      ctx.stroke();

      // Stem & Leaf Veins
      ctx.strokeStyle = pal.vein;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.35;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(32, 12);
      ctx.lineTo(32, 60);
      ctx.moveTo(32, 34);
      ctx.lineTo(45, 22);
      ctx.moveTo(32, 38);
      ctx.lineTo(19, 25);
      ctx.moveTo(32, 43);
      ctx.lineTo(42, 36);
      ctx.stroke();
      ctx.restore();

      leafSprites[pal.id] = c;
    });
  };
  buildLeafSprites();

  const leafSpriteKeys = Object.keys(leafSprites);

  // Combined pool: uploaded images + procedural variants
  const leafVariants = [
    ...assets.leaves.map((img, i) => ({
      type: "image",
      img,
      fallbackKey: leafSpriteKeys[i % leafSpriteKeys.length],
    })),
    ...leafSpriteKeys.map((key) => ({ type: "sprite", key })),
  ];

  // Firefly biological spectrums
  const FIREFLY_PALETTES = [
    {
      name: "amber-gold",
      core: "#ffffff",
      mantle: "#fef08a",
      halo: "245, 158, 11",
      lightHalo: "217, 119, 6",
      lightAura: "rgba(217, 119, 6, 0.4)",
    },
    {
      name: "chartreuse-emerald",
      core: "#ffffff",
      mantle: "#d9f99d",
      halo: "132, 204, 22",
      lightHalo: "77, 124, 15",
      lightAura: "rgba(101, 163, 13, 0.42)",
    },
    {
      name: "bioluminescent-cyan",
      core: "#ffffff",
      mantle: "#a7f3d0",
      halo: "20, 184, 166",
      lightHalo: "15, 118, 110",
      lightAura: "rgba(13, 148, 136, 0.4)",
    },
  ];

  // ===========================================================================
  // 3. WEATHER CONFIGURATION PRESETS
  // ===========================================================================
  const getWeatherConfig = (weather, windMode) => {
    const mobile = isMobile();
    const light = isLightTheme();
    const gale = windMode === "gale";
    const vortex = windMode === "vortex";
    const speedMult = gale ? 2.1 : vortex ? 1.35 : 1;

    const presets = {
      snow: {
        sublabel: "Snow & drifting clouds",
        number: mobile ? 40 : 50,
        color: "#ffffff",
        shapeType: "image",
        image: { src: "img/snow.webp", width: 100, height: 100 },
        opacity: {
          value: 0.7,
          random: true,
          anim: { enable: true, speed: 2, opacity_min: 0, sync: false },
        },
        size: {
          value: mobile ? 8 : 10,
          random: true,
          anim: { enable: true, speed: 4, size_min: 1, sync: false },
        },
        lineLinked: {
          enable: false,
          distance: 150,
          color: "#ffffff",
          opacity: 0.4,
          width: 1,
        },
        move: {
          enable: true,
          speed: (mobile ? 2 : 3) * speedMult,
          direction: gale ? "bottom-right" : "bottom",
          random: true,
          straight: false,
          out_mode: "out",
          bounce: false,
          attract: { enable: vortex, rotateX: 600, rotateY: 600 },
        },
        interactivity: {
          onhover: {
            enable: true,
            mode: vortex ? "bubble" : mobile ? "bubble" : "repulse",
          },
          onclick: {
            enable: true,
            mode: gale ? "push" : mobile ? "repulse" : "bubble",
          },
          bubble: {
            distance: 320,
            size: 12,
            duration: 2,
            opacity: 0.85,
            speed: 2,
          },
          repulse: { distance: 260, duration: 0.4 },
          grab: { distance: 220, line_linked: { opacity: 0.6 } },
        },
      },

      leaves: {
        sublabel: "Autumn leaves & breeze",
        number: mobile ? 16 : 25,
        color: "#f59e0b",
        shapeType: "circle",
        image: { src: "img/pine-needles.webp", width: 57, height: 234 },
        opacity: {
          value: 0.95,
          random: true,
          anim: { enable: false, speed: 1, opacity_min: 0.65, sync: false },
        },
        size: {
          value: mobile ? 15 : 21,
          random: true,
          anim: { enable: false, speed: 2, size_min: 14, sync: false },
        },
        lineLinked: {
          enable: false,
          distance: 150,
          color: "#f59e0b",
          opacity: 0.3,
          width: 1,
        },
        move: {
          enable: true,
          speed: (mobile ? 1.8 : 2.4) * speedMult,
          direction: gale ? "bottom-right" : "bottom-left",
          random: true,
          straight: false,
          out_mode: "out",
          bounce: false,
          attract: { enable: vortex, rotateX: 450, rotateY: 600 },
        },
        interactivity: {
          onhover: { enable: true, mode: vortex ? "bubble" : "repulse" },
          onclick: { enable: true, mode: "push" },
          bubble: {
            distance: 260,
            size: 30,
            duration: 1.5,
            opacity: 1,
            speed: 3,
          },
          repulse: { distance: 210, duration: 0.5 },
          grab: { distance: 200, line_linked: { opacity: 0.4 } },
        },
      },

      rain: {
        sublabel: "Atmospheric rain & umbrella shield",
        number: mobile ? 185 : 355,
        color: light ? "#647688" : "#a8bdd2",
        shapeType: "circle",
        image: { src: "img/snow.webp", width: 100, height: 100 },
        opacity: {
          value: 0.85,
          random: true,
          anim: { enable: true, speed: 1, opacity_min: 0.3, sync: false },
        },
        size: {
          value: mobile ? 3.2 : 4.2,
          random: true,
          anim: { enable: false, speed: 2, size_min: 1.5, sync: false },
        },
        lineLinked: {
          enable: false,
          distance: 120,
          color: light ? "#586a7e" : "#acc2d8",
          opacity: 0.3,
          width: 1,
        },
        move: {
          enable: true,
          speed: (mobile ? 18 : 25) * (gale ? 1.45 : 1),
          direction: gale ? "bottom-right" : "bottom",
          random: false,
          straight: !vortex,
          out_mode: "out",
          bounce: false,
          attract: { enable: vortex, rotateX: 550, rotateY: 550 },
        },
        interactivity: {
          onhover: { enable: true, mode: vortex ? "bubble" : "repulse" },
          onclick: { enable: true, mode: "repulse" },
          bubble: {
            distance: 200,
            size: 6,
            duration: 0.8,
            opacity: 0.9,
            speed: 3,
          },
          repulse: { distance: 130, duration: 0.25 },
          grab: { distance: 180, line_linked: { opacity: 0.5 } },
        },
      },

      fireflies: {
        sublabel: "Bioluminescent forest fireflies",
        number: mobile ? 28 : 36,
        color: ["#fef08a", "#a3e635", "#2dd4bf"],
        shapeType: "circle",
        image: { src: "img/snow.webp", width: 100, height: 100 },
        opacity: {
          value: 0.9,
          random: true,
          anim: { enable: false, speed: 1.5, opacity_min: 0.1, sync: false },
        },
        size: {
          value: mobile ? 2.5 : 3.4,
          random: true,
          anim: { enable: false, speed: 2, size_min: 1.6, sync: false },
        },
        lineLinked: {
          enable: vortex,
          distance: 140,
          color: "#fde047",
          opacity: 0.32,
          width: 1.2,
        },
        move: {
          enable: true,
          speed: (mobile ? 0.75 : 1.05) * speedMult,
          direction: gale ? "top-right" : "none",
          random: true,
          straight: false,
          out_mode: "out",
          bounce: false,
          attract: { enable: vortex, rotateX: 600, rotateY: 600 },
        },
        interactivity: {
          onhover: { enable: true, mode: vortex ? "bubble" : "grab" },
          onclick: { enable: true, mode: "push" },
          bubble: {
            distance: 240,
            size: 5.5,
            duration: 1.5,
            opacity: 1,
            speed: 2,
          },
          repulse: { distance: 190, duration: 0.4 },
          grab: { distance: 220, line_linked: { opacity: 0.7 } },
        },
      },
    };

    const p = presets[weather] || presets.snow;

    return {
      sublabel: p.sublabel,
      config: {
        particles: {
          number: {
            value: p.number,
            density: { enable: true, value_area: 1200 },
          },
          color: { value: p.color },
          shape: {
            type: p.shapeType,
            stroke: { width: 0, color: "#ffffff" },
            polygon: { nb_sides: 5 },
            image: p.image,
          },
          opacity: p.opacity,
          size: p.size,
          line_linked: p.lineLinked,
          move: p.move,
        },
        interactivity: {
          detect_on: "window",
          events: {
            onhover: p.interactivity.onhover,
            onclick: p.interactivity.onclick,
            resize: true,
          },
          modes: {
            grab: p.interactivity.grab,
            bubble: p.interactivity.bubble,
            repulse: p.interactivity.repulse,
            push: { particles_nb: 3 },
            remove: { particles_nb: 2 },
          },
        },
        retina_detect: true,
      },
    };
  };

  // ===========================================================================
  // 4. ATMOSPHERE STATE, BACKDROP & CLOUD PRESENTATION
  // ===========================================================================
  let currentWeather = "snow";
  let currentWind = "calm";
  let isEnabled = true;
  let lastFrameTime = performance.now();
  let umbrellaGlow = 0;
  let rainNeedsDepthSort = true;

  const CLOUD_CONTAINER_SELECTOR = [
    "[data-atmosphere-clouds]",
    "[data-cloud-layer]",
    "[data-clouds]",
    "#clouds",
    "#cloud-layer",
    "#cloudLayer",
    "#bg-clouds",
    "#weather-clouds",
    "#cloud-canvas",
    ".clouds",
    ".cloud-layer",
    ".clouds-layer",
    ".cloud-container",
    ".sky-clouds",
    ".weather-clouds",
    ".cloud-canvas",
  ].join(",");

  const cloudStyleCache = new WeakMap();
  const cloudStyleProperties = [
    "opacity",
    "visibility",
    "filter",
    "pointer-events",
  ];

  const getCloudLayers = () => {
    const containers = Array.from(
      document.querySelectorAll(CLOUD_CONTAINER_SELECTOR),
    );
    const topLevel = containers.filter((el) => {
      const parent = el.parentElement;
      return !parent || !parent.closest(CLOUD_CONTAINER_SELECTOR);
    });

    if (topLevel.length) return topLevel;

    return Array.from(
      document.querySelectorAll(".cloud, .cloud-puff, .cloud-wisp"),
    ).filter((el) => !el.closest("#fx-studio, .panel__main-side"));
  };

  const rememberCloudStyles = (el) => {
    if (cloudStyleCache.has(el)) return;
    const snapshot = {};
    cloudStyleProperties.forEach((prop) => {
      snapshot[prop] = {
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop),
      };
    });
    cloudStyleCache.set(el, snapshot);
  };

  const restoreCloudStyles = (el) => {
    const snapshot = cloudStyleCache.get(el);
    if (!snapshot) return;

    cloudStyleProperties.forEach((prop) => {
      const saved = snapshot[prop];
      if (saved.value) {
        el.style.setProperty(prop, saved.value, saved.priority);
      } else {
        el.style.removeProperty(prop);
      }
    });

    cloudStyleCache.delete(el);
  };

  const syncCloudLayers = () => {
    const mode =
      currentWeather === "fireflies" &&
      (currentWind === "calm" || currentWind === "vortex")
        ? "hidden"
        : currentWeather === "fireflies" && currentWind === "gale"
          ? "soft"
          : "default";

    document.documentElement.setAttribute("data-fx-cloud-mode", mode);

    getCloudLayers().forEach((el) => {
      if (mode === "default") {
        restoreCloudStyles(el);
        return;
      }

      restoreCloudStyles(el);
      rememberCloudStyles(el);

      if (mode === "hidden") {
        el.style.setProperty("opacity", "0", "important");
        el.style.setProperty("visibility", "hidden", "important");
        el.style.setProperty("pointer-events", "none", "important");
      } else {
        const computedFilter = window.getComputedStyle(el).filter;
        const baseFilter =
          computedFilter && computedFilter !== "none"
            ? `${computedFilter} `
            : "";

        el.style.setProperty("opacity", "0.42", "important");
        el.style.setProperty(
          "filter",
          `${baseFilter}contrast(0.68) saturate(0.8)`,
          "important",
        );
      }
    });

    window.dispatchEvent(
      new CustomEvent("atmosphere:clouds", {
        detail: { mode, weather: currentWeather, wind: currentWind },
      }),
    );
  };

  // Darker background for fireflies

  const ensureFireflyBackdropStyles = () => {
    if (document.getElementById("fx-fireflies-backdrop-style")) return;
    const style = document.createElement("style");
    style.id = "fx-fireflies-backdrop-style";
    style.textContent = `
      .panel__main .fx-fireflies-backdrop {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        opacity: 0;
        background-color: rgba(2, 6, 16, 0.3);
        transition: opacity 0.45s cubic-bezier(0.4, 0, 0.2, 1),
                    background-color 0.45s cubic-bezier(0.4, 0, 0.2, 1);
      }
      html[data-theme="light"] .panel__main .fx-fireflies-backdrop {
        background-color: rgba(15, 23, 42, 0.3);
      }
      html[data-fx-weather="fireflies"] .panel__main .fx-fireflies-backdrop {
        opacity: 1;
      }
      html[data-fx-atmosphere="off"] .panel__main .fx-fireflies-backdrop,
      html[data-fx-reduced="true"] .panel__main .fx-fireflies-backdrop {
        opacity: 0 !important;
      }
    `;
    document.head.appendChild(style);
  };

  const syncFireflyBackdrop = () => {
    const panel = document.querySelector(".panel__main");
    if (!panel) return;

    ensureFireflyBackdropStyles();

    let backdrop = panel.querySelector(":scope > .fx-fireflies-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.className = "fx-fireflies-backdrop";
      backdrop.setAttribute("aria-hidden", "true");
      panel.prepend(backdrop);
    }

    backdrop.style.opacity =
      currentWeather === "fireflies" && isEnabled ? "" : "0";
  };

  // ===========================================================================
  // 5. SECONDARY FX POOLS (Rain Splashes, Ripples & Drips)
  // ===========================================================================
  const rainSplashes = [];
  const rainRipples = [];
  const umbrellaDrips = [];
  const MAX_SPLASHES = 120;
  const MAX_RIPPLES = 45;
  const MAX_DRIPS = 25;

  const getBgPJS = () => {
    if (!window.pJSDom || !window.pJSDom.length) return null;
    const match = window.pJSDom.find(
      (item) => item.pJS && item.pJS.canvas?.el?.parentElement?.id === "bg-js",
    );
    return (match || window.pJSDom[0])?.pJS || null;
  };

  // Metadata factory with preallocated trail buffers
  const ensureParticleMeta = (p) => {
    if (p._fx && p._fx.weather === currentWeather) return p._fx;

    const depth =
      currentWeather === "leaves"
        ? 0.78 + Math.random() * 0.54
        : currentWeather === "rain"
          ? Math.random() < 0.25
            ? 0.35 + Math.random() * 0.3
            : Math.random() < 0.7
              ? 0.65 + Math.random() * 0.4
              : 1.05 + Math.random() * 0.3
          : 0.55 + Math.random() * 0.65;

    const isPineNeedle = Math.random() < 0.35;
    const leafVariant =
      leafVariants[Math.floor(Math.random() * leafVariants.length)];
    const ffColor =
      FIREFLY_PALETTES[Math.floor(Math.random() * FIREFLY_PALETTES.length)];

    // Preallocated fixed ring buffer for firefly flight trail (zero allocations in loop)
    const trailBuffer = Array.from({ length: 8 }, () => ({ x: 0, y: 0 }));

    p._fx = {
      weather: currentWeather,
      depth,
      seed: Math.random() * Math.PI * 2,

      // Leaves
      isPineNeedle,
      leafVariant,
      angle: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 1.6,
      flutterPhase: Math.random() * Math.PI * 2,
      flutterSpeed: 1.6 + Math.random() * 2.2,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 1.0 + Math.random() * 1.3,
      swayAmp: 0.75 + Math.random() * 1.15,

      // Fireflies
      ffColor,
      pulsePhase: Math.random() * 10,
      pulsePeriod: 1.8 + Math.random() * 2.6,
      pulseDuty: 0.28 + Math.random() * 0.12,
      hoverSpeedX: 0.6 + Math.random() * 0.7,
      hoverSpeedY: 0.8 + Math.random() * 0.9,
      hoverAmpX: 18 + Math.random() * 22,
      hoverAmpY: 14 + Math.random() * 18,
      wingCycle: Math.random() * Math.PI * 2,
      trail: trailBuffer,
      trailIndex: 0,
      trailCount: 0,

      // Rain
      streakLen: 5 + Math.random() * 18,
      lastCanopyContact: 0,
    };

    return p._fx;
  };

  const spawnRainImpact = (
    x,
    y,
    pxratio,
    isUmbrella,
    baseAngle = -Math.PI / 2,
  ) => {
    const count = isUmbrella
      ? 2 + Math.floor(Math.random() * 3)
      : 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < count && rainSplashes.length < MAX_SPLASHES; i++) {
      const spread = (Math.random() - 0.5) * (isUmbrella ? 1.2 : 1.1);
      const angle = baseAngle + spread;
      const speed = (2.2 + Math.random() * 3.4) * pxratio;

      rainSplashes.push({
        x,
        y,
        vx: Math.cos(angle) * speed * (isUmbrella ? 1.25 : 0.9),
        vy: Math.sin(angle) * speed - (isUmbrella ? 0.8 : 0.4) * pxratio,
        radius: (0.75 + Math.random() * 1.1) * pxratio,
        alpha: 0.9,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.2,
      });
    }

    if (
      !isUmbrella &&
      rainRipples.length < MAX_RIPPLES &&
      Math.random() < 0.4
    ) {
      rainRipples.push({
        x,
        y: y - (1 + Math.random() * 3) * pxratio,
        rx: 1.2 * pxratio,
        maxRx: (12 + Math.random() * 16) * pxratio,
        alpha: 0.65,
        growth: (28 + Math.random() * 18) * pxratio,
      });
    }
  };

  const spawnUmbrellaDrip = (x, y, pxratio) => {
    if (umbrellaDrips.length >= MAX_DRIPS) return;

    umbrellaDrips.push({
      x: x + (Math.random() - 0.5) * 4 * pxratio,
      y,
      vy: 1.5 * pxratio,
      radius: (1.1 + Math.random() * 0.8) * pxratio,
      length: (3.5 + Math.random() * 3) * pxratio,
      alpha: 0.85,
    });
  };

  // ===========================================================================
  // 6. SPECIALIZED SUB-RENDERERS
  // ===========================================================================

  // 6.1 LEAVES RENDERER
  const renderLeaves = (ctx, arr, pxratio, light, dt, timeSec, gale) => {
    const windGust =
      Math.sin(timeSec * 0.9) * 0.45 +
      Math.sin(timeSec * 2.1) * 0.25 +
      (gale ? 1.4 : 0);

    const shadowColor = light ? "rgba(15, 23, 42, 0.72)" : "rgba(0, 0, 0, 0.5)";
    const shadowBlur = (light ? 6 : 8) * pxratio;
    const shadowOffsetY = 2.5 * pxratio;

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const fx = ensureParticleMeta(p);

      fx.swayPhase += fx.swaySpeed * dt * (gale ? 1.6 : 1);
      fx.flutterPhase += fx.flutterSpeed * dt * (gale ? 1.5 : 1);

      const swayVel = Math.sin(fx.swayPhase) * fx.swayAmp * pxratio;
      p.x += (swayVel + windGust * pxratio) * fx.depth;
      p.y -= Math.abs(Math.cos(fx.swayPhase)) * 0.22 * pxratio;

      fx.angle += (fx.spinSpeed + Math.cos(fx.swayPhase) * 0.8) * dt;

      const tumbleX = Math.cos(fx.flutterPhase);
      const scaleX =
        Math.sign(tumbleX || 1) * Math.max(0.22, Math.abs(tumbleX));
      const scaleY = 0.8 + 0.2 * Math.sin(fx.flutterPhase);

      const rawRadius = Math.max(
        14 * pxratio,
        p.radius_bubble || p.radius || 10,
      );
      const baseSize = rawRadius * fx.depth;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(fx.angle);
      ctx.scale(scaleX, scaleY);
      ctx.globalAlpha = light ? 0.96 : 0.92;

      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetY = shadowOffsetY;

      if (
        fx.isPineNeedle &&
        assets.pineNeedles.complete &&
        assets.pineNeedles.naturalWidth > 0
      ) {
        const pw = baseSize * 1.15;
        const ph = pw * 3.6;
        ctx.drawImage(assets.pineNeedles, -pw * 0.5, -ph * 0.5, pw, ph);
      } else if (
        fx.leafVariant?.type === "image" &&
        fx.leafVariant.img.complete &&
        fx.leafVariant.img.naturalWidth > 0
      ) {
        const img = fx.leafVariant.img;
        const s = baseSize * 2.3;
        const aspect = img.naturalWidth / img.naturalHeight || 1;
        const drawW = aspect >= 1 ? s : s * aspect;
        const drawH = aspect >= 1 ? s / aspect : s;
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      } else {
        const key =
          fx.leafVariant?.type === "sprite"
            ? fx.leafVariant.key
            : fx.leafVariant?.fallbackKey;
        const sprite = leafSprites[key];
        const s = baseSize * 2.45;

        if (sprite) {
          ctx.drawImage(sprite, -s * 0.5, -s * 0.5, s, s);
          if (tumbleX < 0) {
            ctx.globalCompositeOperation = "source-atop";
            ctx.fillStyle = light
              ? "rgba(30, 41, 59, 0.18)"
              : "rgba(255, 237, 213, 0.12)";
            ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
          }
        }
      }
      ctx.restore();
    }
  };

  // 6.2 RAIN RENDERER
  const RAIN_FALLBACK_PALETTES = {
    light: {
      mist: "112, 128, 144",
      tail: "126, 142, 158",
      body: "100, 118, 136",
      shoulder: "78, 96, 115",
      head: "58, 74, 92",
      glint: "232, 240, 248",
      drip: "86, 104, 124",
      splash: "92, 110, 130",
      ripple: "88, 106, 126",
      rippleEcho: "154, 170, 186",
      canopyInner: "116, 134, 152",
      canopyMid: "88, 106, 126",
      canopyOuter: "64, 82, 102",
      canopyRim: "74, 92, 112",
    },
    dark: {
      mist: "148, 170, 194",
      tail: "148, 170, 194",
      body: "168, 189, 210",
      shoulder: "203, 219, 234",
      head: "234, 242, 250",
      glint: "244, 248, 252",
      drip: "192, 210, 228",
      splash: "196, 214, 232",
      ripple: "172, 194, 216",
      rippleEcho: "222, 234, 246",
      canopyInner: "176, 198, 220",
      canopyMid: "148, 174, 200",
      canopyOuter: "216, 230, 244",
      canopyRim: "206, 222, 238",
    },
  };

  let cachedRainTheme = null;
  let cachedRainPalette = null;

  const getRainPalette = (light) => {
    if (cachedRainPalette && cachedRainTheme === light) {
      return cachedRainPalette;
    }

    const fallback = light
      ? RAIN_FALLBACK_PALETTES.light
      : RAIN_FALLBACK_PALETTES.dark;
    const styles = getComputedStyle(document.documentElement);
    const readVar = (name, def) => styles.getPropertyValue(name).trim() || def;

    cachedRainTheme = light;
    cachedRainPalette = {
      mist: readVar("--rain-mist", fallback.mist),
      tail: readVar("--rain-tail", fallback.tail),
      body: readVar("--rain-body", fallback.body),
      shoulder: readVar("--rain-shoulder", fallback.shoulder),
      head: readVar("--rain-head", fallback.head),
      glint: readVar("--rain-glint", fallback.glint),
      drip: readVar("--rain-drip", fallback.drip),
      splash: readVar("--rain-splash", fallback.splash),
      ripple: readVar("--rain-ripple", fallback.ripple),
      rippleEcho: readVar("--rain-ripple-echo", fallback.rippleEcho),
      canopyInner: readVar("--rain-canopy-inner", fallback.canopyInner),
      canopyMid: readVar("--rain-canopy-mid", fallback.canopyMid),
      canopyOuter: readVar("--rain-canopy-outer", fallback.canopyOuter),
      canopyRim: readVar("--rain-canopy-rim", fallback.canopyRim),
    };

    return cachedRainPalette;
  };

  const renderRain = (
    ctx,
    pJS,
    w,
    h,
    pxratio,
    light,
    dt,
    timeSec,
    gale,
    vortex,
    hasMouse,
    mouseX,
    mouseY,
    now,
  ) => {
    const arr = pJS.particles.array;
    const umbrellaRadius = 118 * pxratio;
    const umbrellaDomeHeight = 58 * pxratio;
    let umbrellaHitCount = 0;

    const rainPalette = getRainPalette(light);

    const windGust = Math.sin(timeSec * 2.4) * 0.65 * pxratio;
    const windSlantX = (gale ? 6.2 : -1.8) * pxratio + windGust;

    ctx.save();
    ctx.lineCap = "round";

    // Ground mist
    const mistHeight = 70 * pxratio;
    const mistGrad = ctx.createLinearGradient(0, h - mistHeight, 0, h);
    mistGrad.addColorStop(0, `rgba(${rainPalette.mist}, 0)`);
    mistGrad.addColorStop(
      1,
      `rgba(${rainPalette.mist}, ${light ? 0.075 : 0.065})`,
    );
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, h - mistHeight, w, mistHeight);

    // Sort depth strictly on demand instead of every animation frame
    if (rainNeedsDepthSort) {
      arr.sort((a, b) => (a._fx?.depth ?? 1) - (b._fx?.depth ?? 1));
      rainNeedsDepthSort = false;
    }

    const moveSpeed = pJS.particles.move.speed;

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const fx = ensureParticleMeta(p);

      const layerSpeedMult = 0.55 + fx.depth * 0.65;
      p.x += windSlantX * layerSpeedMult;
      p.y += (gale ? 5.2 : 2.8) * pxratio * layerSpeedMult;

      let vx = p.vx * moveSpeed * layerSpeedMult + windSlantX;
      let vy = Math.max(
        12 * pxratio,
        Math.abs(p.vy * moveSpeed * layerSpeedMult),
      );

      // Umbrella Dome Collision
      if (hasMouse && !vortex) {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;

        if (dy < 12 * pxratio && dy > -umbrellaDomeHeight - 8 * pxratio) {
          const ex = dx / umbrellaRadius;
          const ey = dy / umbrellaDomeHeight;

          if (ex * ex + ey * ey < 1.02) {
            umbrellaHitCount++;
            const theta = Math.atan2(ey, ex);
            const side =
              ex >= 0.04 ? 1 : ex <= -0.04 ? -1 : Math.random() < 0.5 ? -1 : 1;

            p.x = mouseX + Math.cos(theta) * umbrellaRadius * 1.02;
            p.y = mouseY + Math.sin(theta) * umbrellaDomeHeight * 1.02;

            const slideSpeed = (3.2 + Math.random() * 3.2) * pxratio;
            const tx = -Math.sin(theta) * side;
            const ty = Math.cos(theta) * side;

            vx = tx * slideSpeed + Math.cos(theta) * side * 1.2 * pxratio;
            vy = Math.max(1.2, ty * slideSpeed);

            const isFreshImpact = now - (fx.lastCanopyContact || 0) > 350;
            fx.lastCanopyContact = now;

            if (isFreshImpact && Math.random() < 0.55) {
              spawnRainImpact(
                p.x,
                p.y,
                pxratio,
                true,
                side > 0 ? -Math.PI / 3 : (-Math.PI * 2) / 3,
              );
            }

            if (Math.abs(ex) > 0.75 && Math.random() < 0.22) {
              spawnUmbrellaDrip(
                mouseX + side * umbrellaRadius,
                mouseY - 2 * pxratio,
                pxratio,
              );
            }
          }
        }
      }

      // Ground Splash
      if (
        p.y >= h - 6 * pxratio &&
        Math.random() < (fx.depth > 0.8 ? 0.42 : 0.18)
      ) {
        spawnRainImpact(p.x, h - 2 * pxratio, pxratio, false);
      }

      // Rain Streak Vector
      const speedMag = Math.hypot(vx, vy) || 1e-4;
      const dirX = vx / speedMag;
      const dirY = vy / speedMag;
      const speedNorm = clamp((speedMag - 3 * pxratio) / (14 * pxratio), 0, 1);
      const len =
        fx.streakLen *
        fx.depth *
        (gale ? 1.4 : 1.1) *
        (0.3 + 0.7 * speedNorm) *
        pxratio;

      const tailX = p.x - dirX * len;
      const tailY = p.y - dirY * len;

      const grad = ctx.createLinearGradient(tailX, tailY, p.x, p.y);
      const alpha = Math.min(
        0.88,
        (0.22 + fx.depth * 0.48) * (light ? 0.88 : 0.86),
      );

      grad.addColorStop(0, `rgba(${rainPalette.tail}, 0)`);
      grad.addColorStop(0.5, `rgba(${rainPalette.body}, ${alpha * 0.52})`);
      grad.addColorStop(0.85, `rgba(${rainPalette.shoulder}, ${alpha * 0.84})`);
      grad.addColorStop(1, `rgba(${rainPalette.head}, ${alpha})`);

      ctx.strokeStyle = grad;
      const lineWidth = Math.max(
        0.75 * pxratio,
        (0.8 + fx.depth * 1.1) * pxratio,
      );
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      // Specular Glint Highlight
      if (fx.depth > 0.95 && speedNorm > 0.5) {
        ctx.strokeStyle = `rgba(${rainPalette.glint}, ${alpha * (light ? 0.45 : 0.58)})`;
        ctx.lineWidth = Math.max(0.6 * pxratio, lineWidth * 0.45);
        ctx.beginPath();
        ctx.moveTo(p.x - dirX * len * 0.3, p.y - dirY * len * 0.3);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    // Hydro Canopy Dome
    if (hasMouse && !vortex) {
      umbrellaGlow +=
        ((umbrellaHitCount > 0 ? 1 : 0) - umbrellaGlow) * Math.min(1, dt * 5);
    } else {
      umbrellaGlow = Math.max(0, umbrellaGlow - dt * 3);
    }

    if (hasMouse && !vortex && umbrellaGlow > 0.02) {
      ctx.save();
      const domeCY = mouseY - 4 * pxratio;
      const canopyGrad = ctx.createRadialGradient(
        mouseX,
        domeCY - umbrellaDomeHeight * 0.3,
        umbrellaRadius * 0.2,
        mouseX,
        domeCY,
        umbrellaRadius,
      );

      canopyGrad.addColorStop(
        0,
        `rgba(${rainPalette.canopyInner}, ${0.025 * umbrellaGlow})`,
      );
      canopyGrad.addColorStop(
        0.7,
        `rgba(${rainPalette.canopyMid}, ${(light ? 0.12 : 0.13) * umbrellaGlow})`,
      );
      canopyGrad.addColorStop(
        1,
        `rgba(${rainPalette.canopyOuter}, ${(light ? 0.24 : 0.28) * umbrellaGlow})`,
      );

      ctx.fillStyle = canopyGrad;
      ctx.beginPath();
      ctx.ellipse(
        mouseX,
        domeCY,
        umbrellaRadius,
        umbrellaDomeHeight,
        0,
        Math.PI,
        Math.PI * 2,
        false,
      );
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(${rainPalette.canopyRim}, ${(light ? 0.52 : 0.62) * umbrellaGlow})`;
      ctx.lineWidth = 1.6 * pxratio;
      ctx.beginPath();
      ctx.ellipse(
        mouseX,
        domeCY,
        umbrellaRadius,
        umbrellaDomeHeight,
        0,
        Math.PI,
        Math.PI * 2,
        false,
      );
      ctx.stroke();
      ctx.restore();
    }

    // Process Drips (O(1) prune)
    for (let i = umbrellaDrips.length - 1; i >= 0; i--) {
      const d = umbrellaDrips[i];
      d.vy += 9.8 * pxratio * dt;
      d.y += d.vy;
      d.alpha -= 0.6 * dt;

      if (d.y >= h - 4 * pxratio) {
        spawnRainImpact(d.x, h - 2 * pxratio, pxratio, false);
        fastRemove(umbrellaDrips, i);
        continue;
      }

      if (d.alpha <= 0) {
        fastRemove(umbrellaDrips, i);
        continue;
      }

      ctx.fillStyle = `rgba(${rainPalette.drip}, ${d.alpha * (light ? 0.78 : 0.85)})`;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.radius, d.length, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Process Splashes (O(1) prune)
    for (let i = rainSplashes.length - 1; i >= 0; i--) {
      const s = rainSplashes[i];
      s.life += dt;

      if (s.life >= s.maxLife) {
        fastRemove(rainSplashes, i);
        continue;
      }

      s.vy += 14 * pxratio * dt;
      s.vx *= 0.985;
      s.x += s.vx;
      s.y += s.vy;

      const a = (1 - s.life / s.maxLife) * s.alpha;
      ctx.fillStyle = `rgba(${rainPalette.splash}, ${a * (light ? 0.88 : 0.95)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Process Ripples (O(1) prune)
    for (let i = rainRipples.length - 1; i >= 0; i--) {
      const rp = rainRipples[i];
      rp.rx += rp.growth * dt;
      rp.alpha -= 1.15 * dt;

      if (rp.alpha <= 0 || rp.rx >= rp.maxRx) {
        fastRemove(rainRipples, i);
        continue;
      }

      ctx.strokeStyle = `rgba(${rainPalette.ripple}, ${rp.alpha * (light ? 0.65 : 0.55)})`;
      ctx.lineWidth = 1.1 * pxratio;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.rx, rp.rx * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (rp.rx > 4 * pxratio) {
        ctx.strokeStyle = `rgba(${rainPalette.rippleEcho}, ${rp.alpha * 0.35})`;
        ctx.lineWidth = 0.7 * pxratio;
        ctx.beginPath();
        ctx.ellipse(
          rp.x,
          rp.y,
          rp.rx * 0.55,
          rp.rx * 0.55 * 0.25,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  // 6.3 FIREFLIES RENDERER
  const renderFireflies = (
    ctx,
    pJS,
    pxratio,
    light,
    dt,
    timeSec,
    gale,
    vortex,
    hasMouse,
    mouseX,
    mouseY,
  ) => {
    const arr = pJS.particles.array;
    ctx.save();
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = light ? "source-over" : "lighter";

    const grabDist = pJS.interactivity.modes.grab.distance * pxratio;
    const glowGain = light ? 0.64 : 0.84;

    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const fx = ensureParticleMeta(p);

      // Flash Chemistry
      fx.pulsePhase += dt;
      const cycleProgress = (fx.pulsePhase % fx.pulsePeriod) / fx.pulsePeriod;
      let pulse = 0.06;

      if (cycleProgress < fx.pulseDuty) {
        const fp = cycleProgress / fx.pulseDuty;
        if (fp < 0.3) {
          pulse =
            0.06 + 0.94 * Math.pow(Math.sin((fp / 0.3) * (Math.PI / 2)), 2.2);
        } else if (fp < 0.55) {
          pulse = 0.95 + Math.sin(timeSec * 22.0) * 0.05;
        } else {
          const dp = (fp - 0.55) / 0.45;
          pulse = 0.06 + 0.94 * Math.pow(1 - dp, 2.5);
        }
      }

      // Proximity Stimulation
      let distToMouse = Infinity;
      if (hasMouse) {
        distToMouse = Math.hypot(p.x - mouseX, p.y - mouseY);
        if (distToMouse < grabDist) {
          pulse = Math.min(1, pulse + (1 - distToMouse / grabDist) * 0.45);
        }
      }

      // Lissajous Hover Flight
      fx.wingCycle += dt * 32;
      const hoverX =
        Math.cos(timeSec * fx.hoverSpeedX + fx.seed) *
        fx.hoverAmpX *
        0.035 *
        pxratio;
      const hoverY =
        Math.sin(timeSec * fx.hoverSpeedY + fx.seed * 1.5) *
        fx.hoverAmpY *
        0.045 *
        pxratio;

      p.x += hoverX * fx.depth;
      p.y += (hoverY - (gale ? 0.3 : 0.05 + pulse * 0.1) * pxratio) * fx.depth;

      // Update Zero-GC Ring Buffer Trail
      fx.trail[fx.trailIndex].x = p.x;
      fx.trail[fx.trailIndex].y = p.y;
      fx.trailIndex = (fx.trailIndex + 1) % 8;
      if (fx.trailCount < 8) fx.trailCount++;

      const baseR = (p.radius_bubble || p.radius || 2) * fx.depth * 0.92;
      const haloRGB = light ? fx.ffColor.lightHalo : fx.ffColor.halo;
      const mantleR = baseR * (2.15 + pulse * 2.55);
      const bloomR = baseR * (3.35 + pulse * 3.9);

      // Interactive Courting Silk Filament
      if (hasMouse && !vortex && distToMouse < grabDist) {
        const lineAlpha =
          (1 - distToMouse / grabDist) * (light ? 0.55 : 0.7) * glowGain;
        const wave = Math.sin(timeSec * 6 + fx.seed) * 8 * pxratio;
        const ctrlX = (p.x + mouseX) * 0.5 + wave;
        const ctrlY = (p.y + mouseY) * 0.5 - 12 * pxratio;

        const threadGrad = ctx.createLinearGradient(p.x, p.y, mouseX, mouseY);
        threadGrad.addColorStop(0, `rgba(${haloRGB}, ${lineAlpha * pulse})`);
        threadGrad.addColorStop(0.5, `rgba(${haloRGB}, ${lineAlpha * 0.45})`);
        threadGrad.addColorStop(1, `rgba(${haloRGB}, 0.05)`);

        ctx.strokeStyle = threadGrad;
        ctx.lineWidth = (0.9 + pulse * 0.6) * pxratio;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, mouseX, mouseY);
        ctx.stroke();
      }

      // Draw Zero-GC Ring Buffer Trail
      if (fx.trailCount > 2 && pulse > 0.15) {
        ctx.beginPath();
        const startIdx = (fx.trailIndex - fx.trailCount + 8) % 8;
        ctx.moveTo(fx.trail[startIdx].x, fx.trail[startIdx].y);

        for (let step = 1; step < fx.trailCount; step++) {
          const idx = (startIdx + step) % 8;
          ctx.lineTo(fx.trail[idx].x, fx.trail[idx].y);
        }

        ctx.strokeStyle = `rgba(${haloRGB}, ${pulse * glowGain * (light ? 0.32 : 0.25)})`;
        ctx.lineWidth = Math.max(0.6 * pxratio, baseR * 0.55);
        ctx.stroke();
      }

      // Dual-Stage Bloom
      const glowGate = (0.28 + pulse * 0.72) * glowGain;
      ctx.save();
      ctx.globalAlpha = glowGate;

      const bloom = ctx.createRadialGradient(
        p.x,
        p.y,
        mantleR * 0.3,
        p.x,
        p.y,
        bloomR,
      );
      const bloomAlpha = (0.18 + pulse * 0.5) * glowGain;
      const bloomScale = light ? 0.58 : 0.42;

      bloom.addColorStop(0, `rgba(${haloRGB}, ${bloomAlpha * bloomScale})`);
      bloom.addColorStop(
        0.55,
        `rgba(${haloRGB}, ${bloomAlpha * 0.35 * bloomScale})`,
      );
      bloom.addColorStop(1, `rgba(${haloRGB}, 0)`);

      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(p.x, p.y, bloomR, 0, Math.PI * 2);
      ctx.fill();

      const mantle = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, mantleR);
      mantle.addColorStop(0, fx.ffColor.mantle);
      mantle.addColorStop(
        0.45,
        `rgba(${haloRGB}, ${(0.45 + pulse * 0.45) * glowGain})`,
      );
      mantle.addColorStop(1, `rgba(${haloRGB}, 0)`);

      ctx.fillStyle = mantle;
      ctx.beginPath();
      ctx.arc(p.x, p.y, mantleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Insect Chitin Anatomy & Lantern
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      const heading = Math.sin(timeSec * fx.hoverSpeedX + fx.seed) * 0.35;

      ctx.translate(p.x, p.y);
      ctx.rotate(heading);

      const wingSpan = baseR * (1.05 + Math.sin(fx.wingCycle) * 0.28);
      ctx.fillStyle = light
        ? "rgba(100, 116, 139, 0.42)"
        : "rgba(226, 232, 240, 0.35)";
      ctx.beginPath();
      ctx.ellipse(
        -baseR * 0.35,
        -baseR * 0.55,
        wingSpan,
        baseR * 0.36,
        -0.6,
        0,
        Math.PI * 2,
      );
      ctx.ellipse(
        baseR * 0.35,
        -baseR * 0.55,
        wingSpan,
        baseR * 0.36,
        0.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      ctx.fillStyle = light
        ? "rgba(15, 23, 42, 0.85)"
        : "rgba(15, 23, 42, 0.9)";
      ctx.beginPath();
      ctx.arc(0, -baseR * 0.7, baseR * 0.28, 0, Math.PI * 2);
      ctx.ellipse(
        0,
        -baseR * 0.3,
        baseR * 0.34,
        baseR * 0.38,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      ctx.globalAlpha = (0.4 + pulse * 0.5) * (light ? 0.98 : 0.86);
      ctx.fillStyle = light ? fx.ffColor.mantle : fx.ffColor.core;
      ctx.shadowColor = light ? `rgba(${haloRGB}, 0.95)` : fx.ffColor.mantle;
      ctx.shadowBlur = (light ? 5 : 6) * pxratio;

      ctx.beginPath();
      ctx.ellipse(
        0,
        baseR * 0.25,
        baseR * (0.38 + pulse * 0.28),
        baseR * (0.45 + pulse * 0.32),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      if (light) {
        ctx.strokeStyle = `rgba(${haloRGB}, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 0.65 * pxratio;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  };

  // ===========================================================================
  // 7. PARTICLES.JS CUSTOM RENDER PIPELINE
  // ===========================================================================
  const attachCustomRenderer = (pJS) => {
    if (!pJS || pJS._customRendererAttached) return;
    pJS._customRendererAttached = true;

    const origParticlesDraw = pJS.fn.particlesDraw.bind(pJS.fn);

    pJS.fn.particlesDraw = function () {
      if (currentWeather === "snow") {
        origParticlesDraw();
        return;
      }

      const ctx = pJS.canvas.ctx;
      const w = pJS.canvas.w;
      const h = pJS.canvas.h;
      const pxratio = pJS.canvas.pxratio || 1;
      const light = isLightTheme();

      const now = performance.now();
      const dt = clamp((now - lastFrameTime) / 1000, 0.001, 0.05);
      lastFrameTime = now;
      const timeSec = now * 0.001;

      ctx.clearRect(0, 0, w, h);
      pJS.fn.particlesUpdate();

      const mouseX = pJS.interactivity.mouse.pos_x;
      const mouseY = pJS.interactivity.mouse.pos_y;
      const hasMouse = mouseX !== null && mouseY !== null;
      const gale = currentWind === "gale";
      const vortex = currentWind === "vortex";

      if (currentWeather === "leaves") {
        renderLeaves(
          ctx,
          pJS.particles.array,
          pxratio,
          light,
          dt,
          timeSec,
          gale,
        );
      } else if (currentWeather === "rain") {
        renderRain(
          ctx,
          pJS,
          w,
          h,
          pxratio,
          light,
          dt,
          timeSec,
          gale,
          vortex,
          hasMouse,
          mouseX,
          mouseY,
          now,
        );
      } else if (currentWeather === "fireflies") {
        renderFireflies(
          ctx,
          pJS,
          pxratio,
          light,
          dt,
          timeSec,
          gale,
          vortex,
          hasMouse,
          mouseX,
          mouseY,
        );
      }
    };
  };

  // ===========================================================================
  // 8. ATMOSPHERE ORCHESTRATION & INITIALIZATION
  // ===========================================================================
  const applyAtmosphere = () => {
    const pJS = getBgPJS();
    const { config, sublabel } = getWeatherConfig(currentWeather, currentWind);

    document.documentElement.setAttribute("data-fx-weather", currentWeather);
    document.documentElement.setAttribute("data-fx-wind", currentWind);

    syncCloudLayers();
    syncFireflyBackdrop();

    const sublabelEl = document.getElementById("fx-atmosphere-sublabel");
    if (sublabelEl) {
      sublabelEl.textContent = sublabel;
    }

    rainSplashes.length = 0;
    rainRipples.length = 0;
    umbrellaDrips.length = 0;
    umbrellaGlow = 0;
    rainNeedsDepthSort = true;

    if (!pJS) return;

    attachCustomRenderer(pJS);

    Object.assign(pJS.particles.number, config.particles.number);
    pJS.particles.color = config.particles.color;
    pJS.particles.shape = config.particles.shape;
    pJS.particles.opacity = config.particles.opacity;
    pJS.particles.size = config.particles.size;
    pJS.particles.line_linked = config.particles.line_linked;
    pJS.particles.move = config.particles.move;
    pJS.particles.move.enable = isEnabled;

    pJS.interactivity.events.onhover = config.interactivity.events.onhover;
    pJS.interactivity.events.onclick = config.interactivity.events.onclick;
    pJS.interactivity.modes = config.interactivity.modes;

    pJS.tmp.img_type = "png";
    if (currentWeather === "snow" && assets.snow.complete) {
      pJS.tmp.img_obj = assets.snow;
    }

    if (pJS.fn?.particlesRefresh) {
      pJS.fn.particlesRefresh();
      attachCustomRenderer(pJS);
    }
  };

  // Bootstrap initial weather setup
  const initial = getWeatherConfig(currentWeather, currentWind);
  document.documentElement.setAttribute("data-fx-weather", currentWeather);
  document.documentElement.setAttribute("data-fx-wind", currentWind);
  syncCloudLayers();
  syncFireflyBackdrop();

  if (typeof window.particlesJS === "function") {
    window.particlesJS("bg-js", initial.config);
    const initialPJS = getBgPJS();
    if (initialPJS) attachCustomRenderer(initialPJS);
  }

  // Observe HTML Theme switches
  const themeObserver = new MutationObserver(() => {
    cachedRainPalette = null;
    const pJS = getBgPJS();
    if (pJS && !isEnabled && pJS.fn?.particlesDraw) {
      pJS.fn.particlesDraw();
    }
  });

  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  // ===========================================================================
  // 9. LIGHTNING & AUDIO INTERACTIVITY
  // ===========================================================================
  const thunderAudio = new Audio("img/storm-rain-thunder.mp3");
  thunderAudio.preload = "auto";
  let pendingLightningCleanup = null;

  const clearPendingLightning = () => {
    if (pendingLightningCleanup) {
      pendingLightningCleanup();
      pendingLightningCleanup = null;
    }
  };

  const stopThunderAudio = () => {
    clearPendingLightning();
    thunderAudio.pause();
    thunderAudio.currentTime = 0;
  };

  window.addEventListener("click", (e) => {
    if (!isEnabled || currentWeather !== "rain") return;
    if (
      e.target.closest(
        "#fx-studio, .panel__main-side, a, button, input, textarea, .modal",
      )
    ) {
      return;
    }

    const panel = e.target.closest(".panel__main");
    if (!panel) return;

    clearPendingLightning();

    const onAnimationEnd = (animEvent) => {
      if (
        animEvent.target !== panel ||
        animEvent.animationName !== "fx-thunder-flash"
      ) {
        return;
      }

      clearPendingLightning();
      if (!isEnabled || currentWeather !== "rain") return;

      thunderAudio.currentTime = 0;
      thunderAudio.play().catch(() => {});
    };

    panel.addEventListener("animationend", onAnimationEnd);
    pendingLightningCleanup = () => {
      panel.removeEventListener("animationend", onAnimationEnd);
    };

    panel.classList.remove("is-lightning");
    panel.offsetWidth; // Clean reflow trigger
    panel.classList.add("is-lightning");
  });

  // ===========================================================================
  // 10. PUBLIC ATMOSPHERE API
  // ===========================================================================
  window.AtmosphereFX = {
    setEnabled(enabled) {
      isEnabled = Boolean(enabled);
      syncFireflyBackdrop();
      const pJS = getBgPJS();
      if (!pJS) return;

      attachCustomRenderer(pJS);

      if (isEnabled) {
        lastFrameTime = performance.now();
        pJS.particles.move.enable = true;
        pJS.fn?.vendors?.draw();
      } else {
        stopThunderAudio();
        pJS.particles.move.enable = false;
        if (pJS.fn?.drawAnimFrame) {
          cancelAnimationFrame(pJS.fn.drawAnimFrame);
        }
      }
    },

    setWeather(weather) {
      currentWeather = weather;
      if (weather !== "rain") stopThunderAudio();
      applyAtmosphere();
    },

    setWindMode(wind) {
      currentWind = wind;
      applyAtmosphere();
    },
  };
})();

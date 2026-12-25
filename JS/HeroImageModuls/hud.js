// ============================================================
// HERO IMAGE — HUD, ACCESSIBILITY & THEME MORPH COLOR
// ============================================================

import { CONFIG } from "./config.js";

export function createHudController({
  canvas,
  hud,
  reassembleButton,
  isMobile,
  state,
  uniforms,
  callbacks,
}) {
  let morphButton = null;

  function markHeroHint(type) {
    if (state.discoveredHints.has(type)) return;

    state.discoveredHints.add(type);

    document.dispatchEvent(
      new CustomEvent("fx:hero-interaction", {
        detail: { type },
      }),
    );

    const hint = document.querySelector(`[data-hint="${type}"]`);
    hint?.classList.add("is-triggered");
  }

  function updateExistingHints() {
    const labels = {
      hover: "Reveal",
      click: "Shockwave",
      drag: "Vortex",
    };

    for (const [type, label] of Object.entries(labels)) {
      const element = document.querySelector(`[data-hint="${type}"] strong`);
      if (element) {
        element.textContent = label;
      }
    }

    if (!isMobile) return;

    const mobileLabels = [
      ["hover", "Hover:", "Touch:"],
      ["click", "Click:", "Tap:"],
    ];

    for (const [type, before, after] of mobileLabels) {
      const pill = document.querySelector(`[data-hint="${type}"]`);
      if (!pill) continue;

      Array.from(pill.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.textContent = node.textContent.replace(before, after);
        }
      });
    }
  }

  function createMorphButton() {
    if (!hud || !CONFIG.morph.enabled) return;

    morphButton = document.getElementById("hero-morph-btn");

    if (!morphButton) {
      morphButton = document.createElement("button");
      morphButton.type = "button";
      morphButton.id = "hero-morph-btn";
      morphButton.className = "hero-reassemble-btn hero-morph-btn";

      morphButton.innerHTML = `
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3 3 12l9 9 9-9-9-9Z"/>
          <path d="M12 7v10"/>
          <path d="M7 12h10"/>
        </svg>

        <span>Morph</span>
      `;

      hud.appendChild(morphButton);
    }

    morphButton.addEventListener("click", callbacks.toggleMorph);
  }

  function createHoldHint() {
    const hintContainer = document.getElementById("hero-fx-hints");

    if (!hintContainer || hintContainer.querySelector('[data-hint="hold"]')) {
      return;
    }

    const separator = document.createElement("span");
    separator.className = "hero-fx-sep";
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = "·";

    const hint = document.createElement("span");
    hint.className = "hero-fx-pill";
    hint.dataset.hint = "hold";
    hint.innerHTML = `
      <i class="hero-fx-pill__dot"></i>
      Hold: <strong>Dissolve</strong>
    `;

    hintContainer.append(separator, hint);
  }

  function update() {
    if (reassembleButton) {
      reassembleButton.disabled =
        !state.imageReady || state.assembly.active || state.reducedEffectsMode;

      reassembleButton.classList.toggle(
        "is-assembling",
        state.imageReady && state.assembly.active && !state.reducedEffectsMode,
      );

      const label = reassembleButton.querySelector("span");
      if (label) {
        label.textContent =
          state.assembly.active && state.assembly.replay
            ? "Assembling"
            : "Reassemble";
      }
    }

    if (morphButton) {
      morphButton.disabled =
        !state.imageReady || state.assembly.active || state.morph.active;

      const showingInitials = state.morph.target > 0.5;
      morphButton.setAttribute("aria-pressed", String(showingInitials));
      morphButton.classList.toggle("is-active", showingInitials);

      const label = morphButton.querySelector("span");
      if (label) {
        label.textContent = showingInitials ? "Portrait" : "Morph";
      }

      morphButton.title = showingInitials
        ? "Return to portrait"
        : "Transform portrait into initials";
      morphButton.setAttribute("aria-label", morphButton.title);
    }

    canvas.classList.toggle("is-reduced", state.reducedEffectsMode);
    canvas.classList.toggle("is-assembling", state.assembly.active);
    canvas.classList.toggle("is-morphed", state.morph.target > 0.5);
    canvas.classList.toggle("is-photo-mode", state.photoMode);
  }

  function setup() {
    updateExistingHints();
    createHoldHint();
    createMorphButton();

    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      "Interactive particle portrait of Bujar Alimadhi. " +
        "Move to reveal colors, drag to create a vortex, " +
        "press and hold to dissolve, or press Enter to create a ripple.",
    );

    reassembleButton?.addEventListener("click", callbacks.reassembleParticles);

    canvas.addEventListener("keydown", (event) => {
      if (!state.imageReady) return;

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        callbacks.triggerRipple(0, 0);
        markHeroHint("click");
      }

      if (event.key.toLowerCase() === "m" && !event.repeat) {
        callbacks.toggleMorph();
      }

      if (event.key.toLowerCase() === "r" && !event.repeat) {
        callbacks.reassembleParticles();
      }

      if (event.key === "Escape") {
        callbacks.resetInteractions();
        if (state.morph.target > 0.5) {
          callbacks.morphTo("portrait");
        }
      }
    });

    update();
  }

  function updateMorphColor() {
    const morphColor = getComputedStyle(document.documentElement)
      .getPropertyValue("--nav-link-color")
      .trim();

    if (!morphColor) return;

    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = 1;
    colorCanvas.height = 1;

    const ctx = colorCanvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#66bfff";
    ctx.fillStyle = morphColor;
    ctx.fillRect(0, 0, 1, 1);

    const pixel = ctx.getImageData(0, 0, 1, 1).data;

    uniforms.uMorphColor.value.set(
      pixel[0] / 255,
      pixel[1] / 255,
      pixel[2] / 255,
    );

    callbacks.requestStaticRender();
  }

  return { markHeroHint, update, setup, updateMorphColor };
}

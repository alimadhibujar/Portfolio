document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const studio = document.getElementById("fx-studio");
  const triggerBtn = document.getElementById("fx-studio-toggle");
  const popover = document.getElementById("fx-studio-popover");
  const statusBadge = document.getElementById("fx-status-badge");

  const ghostToggle = document.getElementById("fx-ghost-toggle");
  const ghostControlsGroup = document.getElementById("fx-ghost-controls");
  const atmosphereToggle = document.getElementById("fx-atmosphere-toggle");
  const atmosphereControlsGroup = document.getElementById(
    "fx-atmosphere-controls",
  );
  const reducedToggle = document.getElementById("fx-reduced-toggle");
  const guiToggleBtn = document.getElementById("fx-gui-toggle");

  // Scoped buttons for Ghost Shader vs. Atmosphere Weather
  const presetBtns = document.querySelectorAll(".fx-preset[data-preset]");
  const styleBtns = document.querySelectorAll(".fx-style-btn[data-style]");
  const weatherBtns = document.querySelectorAll(".fx-preset[data-weather]");
  const windBtns = document.querySelectorAll(".fx-style-btn[data-wind]");

  const hintsBar = document.getElementById("hero-fx-hints");
  const reassembleBtn = document.getElementById("hero-reassemble-btn");

  // 1. Popover Open / Close
  const setPopoverOpen = (open) => {
    if (!triggerBtn || !popover) return;
    triggerBtn.setAttribute("aria-expanded", String(open));
    popover.hidden = !open;
  };

  if (triggerBtn && popover) {
    triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = triggerBtn.getAttribute("aria-expanded") === "true";
      setPopoverOpen(!isOpen);
    });

    document.addEventListener("click", (e) => {
      if (studio && !studio.contains(e.target)) {
        setPopoverOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setPopoverOpen(false);
    });
  }

  // Helper to pause/resume particles.js atmosphere canvas
  const setSnowEnabled = (enabled) => {
    if (window.AtmosphereFX) {
      window.AtmosphereFX.setEnabled(enabled);
      return;
    }
    const pJSInstance =
      window.pJSDom && window.pJSDom[0] && window.pJSDom[0].pJS;
    if (!pJSInstance) return;

    if (enabled) {
      pJSInstance.particles.move.enable = true;
      if (pJSInstance.fn && pJSInstance.fn.vendors) {
        pJSInstance.fn.vendors.draw();
      }
    } else {
      pJSInstance.particles.move.enable = false;
      if (pJSInstance.fn && pJSInstance.fn.drawAnimFrame) {
        cancelAnimationFrame(pJSInstance.fn.drawAnimFrame);
      }
    }
  };

  const syncStatusBadge = () => {
    if (!statusBadge) return;
    if (reducedToggle && reducedToggle.checked) {
      statusBadge.textContent = "Eco Mode";
    } else if (
      (ghostToggle && !ghostToggle.checked) ||
      (atmosphereToggle && !atmosphereToggle.checked) ||
      root.getAttribute("data-fx-weather") !== "snow"
    ) {
      statusBadge.textContent = "Custom FX";
    } else {
      statusBadge.textContent = "WebGL Active";
    }
  };

  // 2. Ghost Cursor Toggle
  if (ghostToggle) {
    ghostToggle.addEventListener("change", () => {
      const enabled =
        ghostToggle.checked && !(reducedToggle && reducedToggle.checked);
      root.setAttribute("data-fx-ghost", ghostToggle.checked ? "on" : "off");
      if (ghostControlsGroup) {
        ghostControlsGroup.classList.toggle(
          "is-disabled",
          !ghostToggle.checked,
        );
      }
      if (window.GhostFX) window.GhostFX.setEnabled(enabled);
      syncStatusBadge();
    });
  }

  // 3. Ghost Mood / Color Presets
  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      presetBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const preset = btn.getAttribute("data-preset");
      if (window.GhostFX) window.GhostFX.setPreset(preset);
    });
  });

  // 4. Ghost Shader Style (Glow vs Flat)
  styleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      styleBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const isFlat = btn.getAttribute("data-style") === "flat";
      if (window.GhostFX) window.GhostFX.setFlatStyle(isFlat);
    });
  });

  // 5. Atmosphere Toggle, Weather Modes (Snow / Leaves / Rain / Fireflies) & Wind Physics
  if (atmosphereToggle) {
    atmosphereToggle.addEventListener("change", () => {
      const on =
        atmosphereToggle.checked && !(reducedToggle && reducedToggle.checked);
      root.setAttribute(
        "data-fx-atmosphere",
        atmosphereToggle.checked ? "on" : "off",
      );
      if (atmosphereControlsGroup) {
        atmosphereControlsGroup.classList.toggle(
          "is-disabled",
          !atmosphereToggle.checked,
        );
      }
      setSnowEnabled(on);
      syncStatusBadge();
    });
  }

  weatherBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      weatherBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const weather = btn.getAttribute("data-weather");
      if (window.AtmosphereFX) window.AtmosphereFX.setWeather(weather);
      syncStatusBadge();
    });
  });

  windBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      windBtns.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const wind = btn.getAttribute("data-wind");
      if (window.AtmosphereFX) window.AtmosphereFX.setWindMode(wind);
    });
  });

  // 6. Performance / Reduced Effects Switch
  if (reducedToggle) {
    // Respect OS reduced-motion preference initially
    if (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      reducedToggle.checked = true;
      root.setAttribute("data-fx-reduced", "true");
    }

    reducedToggle.addEventListener("change", () => {
      const isReduced = reducedToggle.checked;
      root.setAttribute("data-fx-reduced", String(isReduced));

      if (window.GhostFX) {
        window.GhostFX.setEnabled(
          !isReduced && (!ghostToggle || ghostToggle.checked),
        );
      }
      if (window.HeroFX) {
        window.HeroFX.setReducedEffects(isReduced);
      }
      setSnowEnabled(
        !isReduced && (!atmosphereToggle || atmosphereToggle.checked),
      );
      syncStatusBadge();
    });
  }

  // 7. Optional Raw Shader Inspector (lil-gui) Toggle
  if (guiToggleBtn) {
    guiToggleBtn.addEventListener("click", () => {
      const isVisible = root.getAttribute("data-fx-gui") === "visible";
      root.setAttribute("data-fx-gui", isVisible ? "hidden" : "visible");
      guiToggleBtn.classList.toggle("is-active", !isVisible);
    });
  }

  // 8. Hero Interactive Hint Pills (Highlight & Fade Away After First Interaction)
  let hintFadeTimer = null;
  document.addEventListener("fx:hero-interaction", (e) => {
    if (!hintsBar || hintsBar.classList.contains("is-dismissed")) return;
    const type = e.detail && e.detail.type;
    const pill = hintsBar.querySelector(`[data-hint="${type}"]`);
    if (pill) pill.classList.add("is-triggered");

    // Fade away smoothly 1.4s after first deliberate interaction
    if (!hintFadeTimer) {
      hintFadeTimer = setTimeout(() => {
        hintsBar.classList.add("is-dismissed");
      }, 1400);
    }
  });

  // 9. Reset / Reassemble Button
  if (reassembleBtn) {
    reassembleBtn.addEventListener("click", () => {
      if (window.HeroFX) {
        window.HeroFX.reassemble();
      }
    });
  }
});

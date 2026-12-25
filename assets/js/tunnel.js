/* ==========================================================================
   Perspective tunnel hero — vanilla-JS port
   Platinum Fitness Club Unisex, Malakpet

   Wheel / swipe drives a spring-smoothed progress value; each card sits on a
   golden-angle ring and flies toward the camera as progress approaches 1.
   Pointer position adds a parallax pan. No dependencies.
   ========================================================================== */

(function () {
  "use strict";

  var root = document.querySelector("[data-tunnel]");
  if (!root) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --------------------------------------------------------------------- */
  /* Card data — real gym photography, ordered for a balanced first frame. */
  /* --------------------------------------------------------------------- */
  var IMAGES = [
    { src: "assets/img/gym-social-1.jpg", title: "The floor", alt: "8,000 sq ft strength and cardio gym floor at Platinum Fitness Club Unisex, Malakpet Hyderabad" },
    { src: "assets/img/gym-new-1.jpg", title: "Real results", alt: "Real member fitness results at unisex gym near Dilsukhnagar, New Malakpet" },
    { src: "assets/img/gym-new-3.jpg", title: "Coaches", alt: "Certified gym trainers guiding members at Platinum Fitness Club Malakpet" },
    { src: "assets/img/gym-brand-wall.jpg", title: "Platinum wall", alt: "Platinum Fitness Club Unisex brand wall, best gym in Malakpet Hyderabad" },
    { src: "assets/img/gym-new-2.jpg", title: "Strength", alt: "Strength training and free weights zone at Platinum Fitness Club Unisex, Malakpet" },
    { src: "assets/img/gym-social-4.jpg", title: "Cardio", alt: "Cardio zone with treadmills at unisex gym in New Malakpet, Hyderabad" },
    { src: "assets/img/gym-social-6.jpg", title: "Community", alt: "Members training together at Platinum Fitness Club Unisex gym Malakpet" },
    { src: "assets/img/gym-new-4.jpg", title: "Members", alt: "Working professionals and families at gym near Metro Pillar 1456, Malakpet" },
    { src: "assets/img/gym-social-7.jpg", title: "Train here", alt: "Train at Platinum Fitness Club Unisex, opposite Zudio Metro Pillar 1456 Malakpet" }
  ];

  /* Same golden-angle ring as the original component. */
  var TUNNEL_CARDS = IMAGES.map(function (item, i) {
    var goldenAngle = i * 137.5 * (Math.PI / 180);
    return {
      item: item,
      angleCos: Math.cos(goldenAngle),
      angleSin: Math.sin(goldenAngle),
      radiusFactorX: 0.28 + (i % 3) * 0.08,
      radiusFactorY: 0.26 + (i % 2) * 0.09,
      rotationZ: (i % 2 === 0 ? 1 : -1) * (3 + (i % 5) * 2),
      index: i
    };
  });

  var total = TUNNEL_CARDS.length;
  var STAGGER_SPAN = 0.55;

  var stage = root.querySelector(".tunnel__stage");
  var plane = root.querySelector(".tunnel__plane");
  var anchor = root.querySelector(".tunnel__anchor");
  var prompt = root.querySelector(".tunnel__prompt");
  var railFill = root.querySelector(".tunnel__rail i");

  /* --------------------------------------------------------------------- */
  /* Build the cards once.                                                  */
  /* --------------------------------------------------------------------- */
  var nodes = TUNNEL_CARDS.map(function (card) {
    var el = document.createElement("div");
    el.className = "tunnel-card";
    el.innerHTML =
      '<img class="tunnel-card__img" alt="' + card.item.alt + '" ' +
      'src="' + card.item.src + '" loading="lazy" decoding="async" draggable="false">' +
      '<div class="tunnel-card__veil"><span class="tunnel-card__label">' + card.item.title + "</span></div>";
    el.style.zIndex = String(card.index + 1);
    plane.appendChild(el);

    el.addEventListener("pointerenter", function () { el.classList.add("is-hovered"); });
    el.addEventListener("pointerleave", function () { el.classList.remove("is-hovered"); });

    return el;
  });

  /* --------------------------------------------------------------------- */
  /* Viewport metrics — recomputed on resize.                              */
  /* --------------------------------------------------------------------- */
  var view = { width: 0, height: 0, isMobile: false, cardWidth: 200 };

  function measure() {
    var rect = root.getBoundingClientRect();
    view.width = rect.width;
    view.height = rect.height;
    view.isMobile = view.width < 768;
    view.cardWidth = view.isMobile
      ? Math.max(108, Math.min(150, view.width * 0.33))
      : Math.max(150, Math.min(230, view.width * 0.15));
    stage.style.perspective = view.isMobile ? "900px" : "1200px";
    nodes.forEach(function (el) { el.style.width = view.cardWidth + "px"; });
  }

  /* --------------------------------------------------------------------- */
  /* Motion state                                                          */
  /* --------------------------------------------------------------------- */
  // raw = wheel target, smooth = spring-smoothed value driving the tunnel
  var rawProgress = 0;
  var smoothProgress = 0;
  var velocity = 0;
  var pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  var lastTime = 0;
  var rafId = null;

  var RENDERED_WIDTH = 0;

  function lerp(a, b, t) { return a + (b - a) * t; }

  /* Spring integration, mirroring framer-motion's used config. */
  function stepSpring(dt) {
    var stiffness = 80;
    var damping = 30;
    // Sub-step for stability at low frame rates.
    var steps = Math.max(1, Math.ceil(dt / 8));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var delta = rawProgress - smoothProgress;
      velocity += (stiffness * delta - damping * velocity) * (h / 1000);
      smoothProgress += velocity * (h / 1000);
    }
    // Settle cleanly so we do not jitter forever.
    if (Math.abs(rawProgress - smoothProgress) < 0.0002 && Math.abs(velocity) < 0.002) {
      smoothProgress = rawProgress;
      velocity = 0;
    }
  }

  function render() {
    var p = smoothProgress;

    nodes.forEach(function (el, i) {
      var card = TUNNEL_CARDS[i];
      var start = (card.index / total) * (1 - STAGGER_SPAN);
      var end = start + STAGGER_SPAN;

      // Local progress for this card within the tunnel window.
      var local = (p - start) / (end - start);
      local = local < 0 ? 0 : local > 1 ? 1 : local;

      var farZ = view.isMobile ? -1200 : -1700;
      var nearZ = view.isMobile ? 350 : 500;
      var z = lerp(farZ, nearZ, local);

      // Fade in quickly, hold, fade out as it passes the camera.
      // Cards start partially visible so the opening frame reads as a ring of
      // photos in the distance rather than an empty backdrop.
      var opacity;
      if (local <= 0) {
        opacity = 0.5;
      } else if (local < 0.18) {
        opacity = lerp(0.5, 1, local / 0.18);
      } else if (local <= 0.82) {
        opacity = 1;
      } else if (local < 0.98) {
        opacity = 1 - (local - 0.82) / 0.16;
        if (opacity < 0) opacity = 0;
      } else {
        opacity = 0;
      }

      var baseX = card.angleCos * (view.width * card.radiusFactorX);
      var baseY = card.angleSin * (view.height * card.radiusFactorY);
      var panStrength = view.isMobile ? 20 : 45;
      var offsetX = baseX - pointer.x * panStrength;
      var offsetY = baseY - pointer.y * panStrength;

      el.style.opacity = opacity.toFixed(3);
      el.style.transform =
        "translate3d(calc(-50% + " + offsetX.toFixed(2) + "px), calc(-50% + " +
        offsetY.toFixed(2) + "px), " + z.toFixed(1) + "px) rotateZ(" +
        card.rotationZ + "deg)";
    });

    // Anchor typography breathes with progress.
    if (anchor) {
      var scale = lerp(0.7, 1, Math.min(1, p / 0.5));
      if (p > 0.5) scale = lerp(1, 1.35, (p - 0.5) / 0.5);
      var anchorOpacity;
      if (p <= 0) anchorOpacity = 0.25;
      else if (p < 0.12) anchorOpacity = lerp(0.25, 1, p / 0.12);
      else if (p <= 0.85) anchorOpacity = 1;
      else anchorOpacity = lerp(1, 0, (p - 0.85) / 0.15);

      anchor.style.transform = "translate(-50%, -50%) scale(" + scale.toFixed(3) + ")";
      anchor.style.opacity = Math.max(0, anchorOpacity).toFixed(3);
    }

    if (prompt) {
      prompt.style.opacity = p < 0.12 ? (1 - p / 0.12).toFixed(3) : "0";
    }

    if (railFill) {
      railFill.style.transform = "scaleY(" + p.toFixed(3) + ")";
    }
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!lastTime) { lastTime = now; return; }
    var dt = now - lastTime;
    lastTime = now;
    if (dt > 100) dt = 100; // clamp after tab switches

    stepSpring(dt);

    // Smooth the parallax pan as well.
    pointer.x = lerp(pointer.x, pointer.targetX, 0.09);
    pointer.y = lerp(pointer.y, pointer.targetY, 0.09);

    if (document.hidden) return;
    render();
  }

  function startLoop() {
    if (rafId || reduceMotion) return;
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  /* --------------------------------------------------------------------- */
  /* Input                                                                 */
  /* --------------------------------------------------------------------- */
  var SPEED = 0.0008;

  function clampProgress(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function handleWheel(e) {
    // Only capture the gesture while the hero is on screen, and never when the
    // user is already scrolling the page past it.
    var rect = root.getBoundingClientRect();
    var onScreen = rect.bottom > 0 && rect.top < window.innerHeight;
    if (!onScreen) return;

    var goingForward = e.deltaY > 0;
    var atEnd = rawProgress >= 1;
    var atStart = rawProgress <= 0;

    // Let the page scroll once the tunnel is exhausted in that direction.
    if ((goingForward && atEnd) || (!goingForward && atStart)) return;

    e.preventDefault();
    rawProgress = clampProgress(rawProgress + e.deltaY * SPEED);
  }

  // Drag / swipe support for touch and trackpads.
  var dragging = false;
  var dragStartY = 0;
  var dragStartProgress = 0;
  var dragMoved = 0;

  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true;
    dragMoved = 0;
    dragStartY = e.clientY;
    dragStartProgress = rawProgress;
    root.classList.add("is-dragging");
  }

  function onPointerMove(e) {
    // Global parallax regardless of dragging.
    if (!reduceMotion) {
      pointer.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.targetY = (e.clientY / (root.getBoundingClientRect().height || window.innerHeight) - 0.5) * 2;
    }

    if (!dragging) return;
    var dy = dragStartY - e.clientY;
    dragMoved = Math.abs(dy);
    // 1px of drag ≈ 0.0016 progress, so a ~600px swipe completes the tunnel.
    rawProgress = clampProgress(dragStartProgress + dy * 0.0016);
  }

  function onPointerUp() {
    if (!dragging) return;
    dragging = false;
    root.classList.remove("is-dragging");
  }

  /* --------------------------------------------------------------------- */
  /* Wire up                                                               */
  /* --------------------------------------------------------------------- */
  measure();
  render();

  window.addEventListener("resize", function () {
    measure();
    render();
  });

  window.addEventListener("wheel", handleWheel, { passive: false });
  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  // Keep the loop running only while visible.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopLoop(); else startLoop();
  });

  if (reduceMotion) {
    // Reduced motion: show a calm static frame instead of a moving tunnel.
    root.classList.add("tunnel--static");
    if (anchor) { anchor.style.transform = "translate(-50%, -50%)"; anchor.style.opacity = "1"; }
    if (prompt) prompt.style.display = "none";
  } else {
    startLoop();
  }
})();

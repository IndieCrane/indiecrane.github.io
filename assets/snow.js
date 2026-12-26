
(() => {
  const root = document.documentElement;
  const canvasId = "crane-pixel-snow";

  if (document.getElementById(canvasId)) return;

  let canvas;
  let ctx;
  let particles = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let lastTime = 0;
  let active = false;

  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  const random = (min, max) =>
    min + Math.random() * (max - min);

  function createParticle(initial = false) {
    const size = random(1.5, 3.2);

    return {
      x: random(0, width),
      y: initial ? random(-height, height) : -random(10, height * 0.2),
      size,
      speed: random(100, 220),
      drift: random(-12, 12),
      phase: random(0, Math.PI * 2),
      sway: random(3, 13),
      tail: Math.floor(random(4, 10)),
      alpha: random(0.38, 0.88),
      tint: Math.random() < 0.18
    };
  }

  function resize() {
    if (!canvas) return;

    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    canvas.style.width = width + "px";
    canvas.style.height = height + "px";

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mobile = width < 700;
    const count = mobile ? 22 : 44;

    particles = Array.from(
      { length: count },
      () => createParticle(true)
    );

    drawStatic();
  }

  function drawStatic() {
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
      ctx.fillStyle = p.tint
        ? `rgba(184,217,194,${p.alpha})`
        : `rgba(255,255,255,${p.alpha})`;

      ctx.fillRect(
        Math.round(p.x),
        Math.round(p.y),
        p.size,
        p.size
      );
    });
  }

  function draw(delta) {
    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
      const seconds = delta / 1000;

      p.y += p.speed * seconds;
      p.x += (
        p.drift +
        Math.sin(p.phase + p.y * 0.012) * p.sway
      ) * seconds;

      if (p.y > height + p.tail * p.size * 2) {
        Object.assign(p, createParticle());
      }

      if (p.x < -20) p.x = width + 10;
      if (p.x > width + 20) p.x = -10;

      const x = Math.round(p.x);
      const y = Math.round(p.y);

      const color = p.tint
        ? "184,217,194"
        : "255,255,255";

      // 渐隐拖尾：每一段像素逐渐透明
      for (let i = p.tail; i >= 1; i--) {
        const alpha =
          p.alpha * 0.48 * (1 - i / (p.tail + 1));

        const tailY = Math.round(
          y - i * p.size * 1.45
        );

        ctx.fillStyle = `rgba(${color},${alpha})`;
        ctx.fillRect(x, tailY, p.size, p.size);
      }

      // 雪粒子主体
      ctx.fillStyle = `rgba(${color},${p.alpha})`;
      ctx.fillRect(x, y, p.size, p.size);
    });
  }

  function animate(time) {
    if (!active) return;

    if (!document.hidden) {
      const delta = Math.min(
        time - (lastTime || time),
        40
      );

      lastTime = time;
      draw(delta);
    }

    raf = requestAnimationFrame(animate);
  }

  function start() {
    if (!canvas || active) return;

    canvas.style.display = "block";
    active = true;
    lastTime = 0;

    if (reduceMotion.matches) {
      drawStatic();
      return;
    }

    raf = requestAnimationFrame(animate);
  }

  function stop() {
    active = false;

    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastTime = 0;

    if (ctx) ctx.clearRect(0, 0, width, height);
    if (canvas) canvas.style.display = "none";
  }

  function updateTheme() {
    if (root.dataset.theme === "christmas") {
      start();
    } else {
      stop();
    }
  }

  function init() {
    if (canvas) return;

    canvas = document.createElement("canvas");
    canvas.id = canvasId;
    canvas.setAttribute("aria-hidden", "true");

    canvas.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      display: none;
    `;

    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d", { alpha: true });

    if (!ctx) {
      canvas.remove();
      canvas = null;
      return;
    }

    resize();

    new MutationObserver(updateTheme).observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });

    window.addEventListener("resize", resize, {
      passive: true
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else if (active && !reduceMotion.matches) {
        lastTime = 0;
        raf = requestAnimationFrame(animate);
      }
    });

    reduceMotion.addEventListener("change", () => {
      if (!active) return;

      if (reduceMotion.matches) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        drawStatic();
      } else {
        lastTime = 0;
        raf = requestAnimationFrame(animate);
      }
    });

    updateTheme();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {
      once: true
    });
  } else {
    init();
  }
})();

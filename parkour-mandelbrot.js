// parkour-mandelbrot.js — Beat-Reactive Parkour Silhouette Running into Infinite Mandelbrot Fractal Zoom
// Drop into Netlify folder and include <script src="parkour-mandelbrot.js"></script> at the bottom of index.html

(function () {
  if (window.__parkourMandelbrotLoaded) return;
  window.__parkourMandelbrotLoaded = true;

  let active = false;
  let rafId = null;
  let overlay = null;
  let canvas = null;
  let ctx2d = null;
  let hudEl = null;

  // Low-res offscreen Mandelbrot buffer for silky 60fps real-time fractal zoom
  const FRAC_W = 240;
  const FRAC_H = 144;
  let fracCanvas = null;
  let fracCtx = null;
  let fracImgData = null;

  // Famous high-detail Mandelbrot Seahorse / Elephant Valley dive targets
  const ZOOM_TARGETS = [
    { name: 'Seahorse Valley', re: -0.7436438870371587, im: 0.13182590420531197 },
    { name: 'Triple Spiral', re: -0.088, im: 0.654 },
    { name: 'Elephant Valley', re: 0.281717921930775, im: 0.5771052841488505 },
    { name: 'Mini-Brot Needle', re: -1.7497591451303665, im: 0.0 }
  ];

  let targetIdx = 0;
  let zoomScale = 2.6;
  let colorShift = 0;

  // Audio & Beat state
  let freqData = null;
  let beatPulse = 0;
  let lastBass = 0;

  // Parkour Runner & Procedural Rooftop/Block Geometry state
  let runPhase = 0;
  let runnerY = 0;
  let runnerVy = 0;
  let actionTimer = 0;
  let currentMove = 'sprint'; // 'sprint' | 'vault' | 'kong' | 'flip' | 'dive'
  let flipAngle = 0;
  let worldScroll = 0;
  const blocks = [];
  const afterImages = [];

  function getAudioAnalyser() {
    if (window.analyser && typeof window.analyser.getByteFrequencyData === 'function') return window.analyser;
    if (window.audioEngine && window.audioEngine.analyser) return window.audioEngine.analyser;
    if (window.Audio && window.Audio.analyser) return window.Audio.analyser;
    return null;
  }

  function resumeAudioSafe() {
    try {
      const ac = window.ctx || window.audioCtx || (window.audioEngine && window.audioEngine.ctx);
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (_) {}
  }

  function getAudioMetrics() {
    const an = getAudioAnalyser();
    if (!an) {
      const t = performance.now() * 0.0025;
      return {
        bass: 0.25 + Math.sin(t) * 0.1,
        mid: 0.2 + Math.cos(t * 1.4) * 0.08,
        high: 0.15 + Math.sin(t * 2.2) * 0.06
      };
    }

    const n = an.frequencyBinCount;
    if (!freqData || freqData.length !== n) freqData = new Uint8Array(n);
    an.getByteFrequencyData(freqData);

    const bEnd = Math.max(1, Math.floor(n * 0.15));
    const mEnd = Math.max(bEnd + 1, Math.floor(n * 0.5));
    let b = 0, m = 0, h = 0;
    for (let i = 0; i < n; i++) {
      const v = freqData[i] / 255;
      if (i < bEnd) b += v;
      else if (i < mEnd) m += v;
      else h += v;
    }
    return {
      bass: b / bEnd,
      mid: m / (mEnd - bEnd),
      high: h / Math.max(1, n - mEnd)
    };
  }

  function initFractalBuffer() {
    if (fracCanvas) return;
    fracCanvas = document.createElement('canvas');
    fracCanvas.width = FRAC_W;
    fracCanvas.height = FRAC_H;
    fracCtx = fracCanvas.getContext('2d');
    fracImgData = fracCtx.createImageData(FRAC_W, FRAC_H);
  }

  function renderMandelbrot(audio) {
    initFractalBuffer();
    const target = ZOOM_TARGETS[targetIdx];
    const data = fracImgData.data;

    // Continuous exponential zoom driven by tempo + bass energy
    const zoomFactor = 0.985 - audio.bass * 0.022 - beatPulse * 0.015;
    zoomScale *= zoomFactor;

    // Seamless reset into next fractal valley before float64 precision limit (~1e-13)
    if (zoomScale < 2.5e-12) {
      zoomScale = 2.6;
      targetIdx = (targetIdx + 1) % ZOOM_TARGETS.length;
    }

    colorShift = (colorShift + 1.4 + audio.mid * 6.5 + beatPulse * 5) % 360;

    // Dynamic iteration depth increases as we dive deeper
    const depthBoost = Math.floor(Math.max(0, -Math.log10(zoomScale)) * 7);
    const maxIter = Math.min(140, 44 + depthBoost);

    const aspect = FRAC_W / FRAC_H;
    const spanY = zoomScale;
    const spanX = zoomScale * aspect;
    const minRe = target.re - spanX * 0.5;
    const minIm = target.im - spanY * 0.5;
    const stepRe = spanX / FRAC_W;
    const stepIm = spanY / FRAC_H;

    let ptr = 0;
    for (let py = 0; py < FRAC_H; py++) {
      const cIm = minIm + py * stepIm;
      for (let px = 0; px < FRAC_W; px++) {
        const cRe = minRe + px * stepRe;
        let zRe = 0;
        let zIm = 0;
        let iter = 0;

        while (zRe * zRe + zIm * zIm <= 4 && iter < maxIter) {
          const nextRe = zRe * zRe - zIm * zIm + cRe;
          zIm = 2 * zRe * zIm + cIm;
          zRe = nextRe;
          iter++;
        }

        if (iter === maxIter) {
          // Deep fractal interior portal
          data[ptr++] = 4;
          data[ptr++] = 6;
          data[ptr++] = 14;
          data[ptr++] = 255;
        } else {
          // Smooth psychedelic neon acid palette
          const smooth = iter + 1 - Math.log2(Math.log2(zRe * zRe + zIm * zIm + 1e-9));
          const hue = (colorShift + smooth * 9.5) % 360;
          const lum = Math.min(82, 22 + (smooth / maxIter) * 70 + beatPulse * 16);
          const [r, g, b] = hslToRgb(hue / 360, 0.94, lum / 100);
          data[ptr++] = r;
          data[ptr++] = g;
          data[ptr++] = b;
          data[ptr++] = 255;
        }
      }
    }

    fracCtx.putImageData(fracImgData, 0, 0);
  }

  function hslToRgb(h, s, l) {
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function initParkourCourse() {
    blocks.length = 0;
    let x = -100;
    for (let i = 0; i < 12; i++) {
      const w = 150 + Math.random() * 180;
      const gap = 75 + Math.random() * 95;
      const hOffset = (Math.random() - 0.5) * 70;
      const hasVaultBox = Math.random() > 0.45;
      blocks.push({ x, w, gap, hOffset, hasVaultBox });
      x += w + gap;
    }
  }

  function updateParkour(w, h, audio) {
    if (blocks.length === 0) initParkourCourse();

    const speed = (6.5 + audio.bass * 7.5 + beatPulse * 4.5);
    worldScroll += speed;
    runPhase += speed * 0.042;

    const runnerScreenX = w * 0.34;
    const baseGroundY = h * 0.74;

    // Scroll platforms & recycle
    for (let i = 0; i < blocks.length; i++) {
      blocks[i].x -= speed;
    }
    if (blocks[0].x + blocks[0].w + blocks[0].gap < -200) {
      const first = blocks.shift();
      const last = blocks[blocks.length - 1];
      first.x = last.x + last.w + last.gap;
      first.w = 150 + Math.random() * 190;
      first.gap = 80 + Math.random() * 105;
      first.hOffset = (Math.random() - 0.5) * 75;
      first.hasVaultBox = Math.random() > 0.4;
      blocks.push(first);
    }

    // Find block under or immediately ahead of the runner
    let currentBlock = null;
    let upcomingGap = false;
    let nearVaultBox = false;

    for (const b of blocks) {
      const topY = baseGroundY + b.hOffset;
      if (runnerScreenX >= b.x - 10 && runnerScreenX <= b.x + b.w + 10) {
        currentBlock = b;
        // Approaching right edge -> launch parkour leap / front flip
        if (b.x + b.w - runnerScreenX < 68) {
          upcomingGap = true;
        }
        // Approaching rooftop AC/vault box -> Kong / Speed Vault
        const boxX = b.x + b.w * 0.48;
        if (b.hasVaultBox && boxX - runnerScreenX > 0 && boxX - runnerScreenX < 65) {
          nearVaultBox = true;
        }
        break;
      }
    }

    const targetGroundY = currentBlock ? baseGroundY + currentBlock.hOffset : baseGroundY + 180;

    // Trigger parkour moves automatically on gaps, obstacles, or heavy kick transients
    if (runnerY >= targetGroundY - 4 && runnerVy >= 0) {
      runnerY = targetGroundY;
      runnerVy = 0;
      flipAngle = 0;
      currentMove = 'sprint';

      if (upcomingGap) {
        runnerVy = -14.5 - audio.bass * 3.5;
        currentMove = Math.random() > 0.42 ? 'flip' : 'dive';
      } else if (nearVaultBox) {
        runnerVy = -10.5;
        currentMove = 'kong';
      } else if (beatPulse > 0.72 && Math.random() > 0.65) {
        runnerVy = -11.5;
        currentMove = 'vault';
      }
    } else {
      // Airborne gravity & acrobatic rotation
      runnerVy += 0.76;
      runnerY += runnerVy;
      if (currentMove === 'flip') {
        flipAngle += 0.24;
      } else if (currentMove === 'dive') {
        flipAngle = Math.min(0.65, flipAngle + 0.05);
      }
    }

    // Keep runner from falling off screen if between wide gaps
    if (runnerY > h * 0.88) {
      runnerY = h * 0.88;
      runnerVy = -13;
      currentMove = 'flip';
    }

    // Store glowing silhouette ghost trail
    afterImages.push({
      x: runnerScreenX,
      y: runnerY,
      phase: runPhase,
      move: currentMove,
      flip: flipAngle,
      hue: (colorShift + 170) % 360
    });
    if (afterImages.length > 10) afterImages.shift();

    return { runnerScreenX, baseGroundY };
  }

  // Draws an articulated, dynamic parkour human silhouette
  function drawRunnerSilhouette(ctx, x, y, phase, move, flip, fillStyle, glowColor) {
    ctx.save();
    ctx.translate(x, y - 42);
    if (flip) ctx.rotate(flip);

    // Dynamic forward lean for sprint / dive
    const lean = move === 'kong' ? 0.85 : move === 'dive' ? 0.65 : 0.26;
    ctx.rotate(lean);

    ctx.fillStyle = fillStyle;
    ctx.strokeStyle = fillStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 18;
    }

    // Limb kinematics by parkour state
    let lHip, lKnee, rHip, rKnee, lShoulder, lElbow, rShoulder, rElbow;
    if (move === 'flip') {
      // Tucked mid-air somersault pose
      lHip = -1.3; lKnee = 2.1;
      rHip = -1.1; rKnee = 2.0;
      lShoulder = -1.4; lElbow = -1.2;
      rShoulder = -1.2; rElbow = -1.1;
    } else if (move === 'kong' || move === 'dive') {
      // Horizontal dive / Kong vault pose
      lHip = 0.35; lKnee = 0.5;
      rHip = 0.55; rKnee = 0.7;
      lShoulder = -2.2; lElbow = -0.2;
      rShoulder = -2.0; rElbow = -0.3;
    } else {
      // High-energy athletic sprint cycle
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      lHip = s * 0.95;
      lKnee = Math.max(0.15, -c * 1.15 + 0.55);
      rHip = -s * 0.95;
      rKnee = Math.max(0.15, c * 1.15 + 0.55);

      lShoulder = -s * 0.95;
      lElbow = -0.7 - Math.max(0, -s * 0.7);
      rShoulder = s * 0.95;
      rElbow = -0.7 - Math.max(0, s * 0.7);
    }

    // Head
    ctx.beginPath();
    ctx.arc(4, -26, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Athletic Torso (tapered polygon)
    ctx.beginPath();
    ctx.moveTo(-4, -17);
    ctx.lineTo(7, -16);
    ctx.lineTo(4, 6);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();

    // Helper for 2-segment articulated limb
    const drawLimb = (ox, oy, a1, len1, a2, len2, w1, w2) => {
      const jx = ox + Math.sin(a1) * len1;
      const jy = oy + Math.cos(a1) * len1;
      const ex = jx + Math.sin(a1 + a2) * len2;
      const ey = jy + Math.cos(a1 + a2) * len2;

      ctx.lineWidth = w1;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(jx, jy);
      ctx.stroke();

      ctx.lineWidth = w2;
      ctx.beginPath();
      ctx.moveTo(jx, jy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    };

    // Back arm & back leg
    drawLimb(0, -14, rShoulder, 15, rElbow, 14, 5.2, 4.2);
    drawLimb(0, 5, rHip, 19, rKnee, 19, 6.8, 5.2);

    // Front arm & front leg
    drawLimb(2, -14, lShoulder, 15, lElbow, 14, 5.5, 4.5);
    drawLimb(1, 5, lHip, 19, lKnee, 19, 7.2, 5.5);

    ctx.restore();
  }

  function renderFrame() {
    if (!active) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const audio = getAudioMetrics();

    // Kick transient detector
    const delta = audio.bass - lastBass;
    if (delta > 0.07 && audio.bass > 0.34) {
      beatPulse = Math.min(1, beatPulse + delta * 3.2);
    } else {
      beatPulse *= 0.88;
    }
    lastBass = audio.bass;

    // 1. Render deep Mandelbrot fractal zoom to full viewport
    renderMandelbrot(audio);
    ctx2d.save();
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.drawImage(fracCanvas, 0, 0, w, h);

    // Subtle radial vignette pulling focus toward the Mandelbrot infinity center
    const vig = ctx2d.createRadialGradient(w * 0.5, h * 0.45, h * 0.12, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0.05)');
    vig.addColorStop(1, 'rgba(3, 5, 12, 0.68)');
    ctx2d.fillStyle = vig;
    ctx2d.fillRect(0, 0, w, h);
    ctx2d.restore();

    // 2. Update & Draw Perspective Parkour Rooftop Blocks leading into the fractal portal
    const { baseGroundY } = updateParkour(w, h, audio);

    for (const b of blocks) {
      const topY = baseGroundY + b.hOffset;
      // Dark architectural silhouette block with glowing neon rim
      ctx2d.fillStyle = 'rgba(4, 6, 13, 0.92)';
      ctx2d.fillRect(b.x, topY, b.w, h - topY + 40);

      // Top edge laser rim synced to fractal hue
      ctx2d.strokeStyle = `hsla(${(colorShift + 160) % 360}, 100%, 62%, 0.85)`;
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.moveTo(b.x, topY);
      ctx2d.lineTo(b.x + b.w, topY);
      ctx2d.stroke();

      // Rooftop vault obstacle box
      if (b.hasVaultBox) {
        const boxW = 34;
        const boxH = 24;
        const boxX = b.x + b.w * 0.48;
        ctx2d.fillStyle = '#070a14';
        ctx2d.fillRect(boxX, topY - boxH, boxW, boxH);
        ctx2d.strokeStyle = `hsla(${(colorShift + 210) % 360}, 95%, 65%, 0.75)`;
        ctx2d.lineWidth = 1.5;
        ctx2d.strokeRect(boxX, topY - boxH, boxW, boxH);
      }
    }

    // 3. Draw motion-blur neon after-images behind the parkour runner
    for (let i = 0; i < afterImages.length - 1; i++) {
      const g = afterImages[i];
      const alpha = ((i + 1) / afterImages.length) * 0.28;
      // Offset ghost slightly left to accentuate forward velocity
      const ghostX = g.x - (afterImages.length - i) * 7;
      drawRunnerSilhouette(
        ctx2d,
        ghostX,
        g.y,
        g.phase,
        g.move,
        g.flip,
        `hsla(${g.hue}, 100%, 60%, ${alpha.toFixed(3)})`,
        null
      );
    }

    // 4. Draw crisp foreground Parkour Runner Silhouette with rim glow
    const cur = afterImages[afterImages.length - 1];
    if (cur) {
      drawRunnerSilhouette(
        ctx2d,
        cur.x,
        cur.y,
        cur.phase,
        cur.move,
        cur.flip,
        '#030409',
        `hsla(${(colorShift + 175) % 360}, 100%, 65%, 0.95)`
      );
    }

    // Update live HUD
    if (hudEl) {
      const target = ZOOM_TARGETS[targetIdx];
      const magExp = Math.max(0, Math.log10(2.6 / zoomScale)).toFixed(1);
      hudEl.textContent = `FRACTAL: ${target.name.toUpperCase()}  •  ZOOM: 10^${magExp}x  •  MOVE: ${currentMove.toUpperCase()}`;
    }

    rafId = requestAnimationFrame(renderFrame);
  }

  function resizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function openVisualizer() {
    resumeAudioSafe();
    buildOverlay();
    active = true;
    overlay.classList.add('is-open');
    resizeCanvas();
    if (blocks.length === 0) initParkourCourse();
    if (!rafId) renderFrame();
  }

  function closeVisualizer() {
    active = false;
    if (overlay) overlay.classList.remove('is-open');
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function injectStyles() {
    if (document.getElementById('parkour-mandelbrot-styles')) return;
    const style = document.createElement('style');
    style.id = 'parkour-mandelbrot-styles';
    style.textContent = `
      .pm-viz-btn {
        background: linear-gradient(135deg, #ec4899 0%, #8b5cf6 50%, #06b6d4 100%);
        color: #ffffff;
        border: none;
        border-radius: 6px;
        padding: 6px 11px;
        font-weight: 800;
        font-size: 11px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 12px rgba(236, 72, 153, 0.45);
        margin-left: 6px;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
      }
      .pm-viz-btn:hover {
        transform: translateY(-1px);
        box-shadow: 0 0 18px rgba(6, 182, 212, 0.7);
      }
      #pm-viz-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: #030409;
        display: none;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        user-select: none;
      }
      #pm-viz-overlay.is-open {
        display: block;
      }
      #pm-viz-canvas {
        width: 100%;
        height: 100%;
        display: block;
      }
      .pm-hud-bar {
        position: absolute;
        top: 16px;
        left: 20px;
        right: 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        pointer-events: none;
      }
      .pm-hud-pill {
        background: rgba(6, 9, 18, 0.74);
        border: 1px solid rgba(236, 72, 153, 0.45);
        backdrop-filter: blur(8px);
        color: #f8fafc;
        padding: 8px 14px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.06em;
      }
      .pm-hud-actions {
        display: flex;
        gap: 8px;
        pointer-events: auto;
      }
      .pm-action-btn {
        background: rgba(15, 23, 42, 0.82);
        color: #e2e8f0;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 7px;
        padding: 7px 12px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
      }
      .pm-action-btn:hover {
        border-color: #06b6d4;
        color: #ffffff;
      }
      .pm-exit-btn {
        background: rgba(244, 63, 94, 0.25);
        color: #fda4af;
        border: 1px solid rgba(244, 63, 94, 0.55);
      }
      .pm-exit-btn:hover {
        background: #f43f5e;
        color: #ffffff;
      }
    `;
    document.head.appendChild(style);
  }

  function buildOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'pm-viz-overlay';

    canvas = document.createElement('canvas');
    canvas.id = 'pm-viz-canvas';
    ctx2d = canvas.getContext('2d');
    overlay.appendChild(canvas);

    const hudBar = document.createElement('div');
    hudBar.className = 'pm-hud-bar';

    hudEl = document.createElement('div');
    hudEl.className = 'pm-hud-pill';
    hudEl.textContent = 'FRACTAL: SEAHORSE VALLEY  •  ZOOM: 10^0.0x';
    hudBar.appendChild(hudEl);

    const actions = document.createElement('div');
    actions.className = 'pm-hud-actions';

    const nextValleyBtn = document.createElement('button');
    nextValleyBtn.type = 'button';
    nextValleyBtn.className = 'pm-action-btn';
    nextValleyBtn.textContent = 'Next Fractal Valley [V]';
    nextValleyBtn.addEventListener('click', () => {
      zoomScale = 2.6;
      targetIdx = (targetIdx + 1) % ZOOM_TARGETS.length;
    });

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'pm-action-btn pm-exit-btn';
    exitBtn.textContent = 'Exit [ESC]';
    exitBtn.addEventListener('click', closeVisualizer);

    actions.appendChild(nextValleyBtn);
    actions.appendChild(exitBtn);
    hudBar.appendChild(actions);
    overlay.appendChild(hudBar);

    document.body.appendChild(overlay);
  }

  function mountTrigger() {
    const container =
      document.querySelector('.topbar .transport') ||
      document.querySelector('.topbar') ||
      document.querySelector('header') ||
      document.body;

    if (!container || container.querySelector('.pm-viz-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pm-viz-btn';
    btn.title = 'Launch Parkour Silhouette into Mandelbrot Fractal Zoom Visualizer';
    btn.textContent = 'Fractal Runner';
    btn.addEventListener('click', openVisualizer);
    container.appendChild(btn);
  }

  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeVisualizer();
    } else if (e.key === 'v' || e.key === 'V') {
      zoomScale = 2.6;
      targetIdx = (targetIdx + 1) % ZOOM_TARGETS.length;
    }
  }, true);

  window.addEventListener('resize', () => {
    if (active) resizeCanvas();
  });

  function init() {
    injectStyles();
    mountTrigger();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.ParkourMandelbrot = {
    open: openVisualizer,
    close: closeVisualizer
  };
})();

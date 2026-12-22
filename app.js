(() => {
  const params = new URLSearchParams(window.location.search);
  const isScreenshot = params.get('screenshot') === '1';
  const forceReduced = params.get('reducedMotion') === '1';
  const paramP = params.has('p') ? Math.max(0, Math.min(1, parseFloat(params.get('p')) || 0)) : null;

  const mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mediaCoarse = window.matchMedia('(pointer: coarse)');
  const reducedMotion = () => forceReduced || mediaReduced.matches;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeInOutCubic = (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const seg = (p, a, b) => clamp01((p - a) / (b - a));

  const el = {
    loader: document.getElementById('stage-loader'),
    progressFill: document.getElementById('scroll-progress-fill'),
    header: document.getElementById('corner-header'),
    brandHome: document.getElementById('brand-home'),
    langToggle: document.getElementById('lang-toggle'),
    stepPills: Array.from(document.querySelectorAll('.step-pill')),
    dialog: document.getElementById('download-dialog'),
    openTop: document.getElementById('open-download-top'),
    openFinale: document.getElementById('open-download-finale'),
    closeDialog: document.getElementById('close-download'),
    heroOverlay: document.getElementById('hero-overlay'),
    flare: document.getElementById('cinema-flare'),
    morphCanvas: document.getElementById('morph-canvas'),
    scenes: [1, 2, 3, 4, 5].map((n) => document.getElementById(`scene-${n}`)),
    layers: {
      s1Scene: document.getElementById('s1-scene'),
      s1Title: document.getElementById('s1-title-wrap'),
      s1Mid: document.getElementById('s1-mid'),
      s1Near: document.getElementById('s1-near'),
      s2Scene: document.getElementById('s2-scene'),
      s2Near: document.getElementById('s2-near'),
      s3Scene: document.getElementById('s3-scene'),
      s3Mid: document.getElementById('s3-mid'),
      s3Near: document.getElementById('s3-near'),
      s4Scene: document.getElementById('s4-scene'),
      s4Near: document.getElementById('s4-near'),
      s5Scene: document.getElementById('s5-scene'),
      s5Mid: document.getElementById('s5-mid'),
      s5Near: document.getElementById('s5-near'),
    },
    curtainWrap: document.getElementById('curtain-wrap'),
    curtainL: document.getElementById('curtain-left'),
    curtainR: document.getElementById('curtain-right'),
    objs: {
      mp3: document.getElementById('obj-mp3'),
      finalePhone: document.getElementById('finale-iphone'),
    },
    beats: {
      b2: document.getElementById('beat-2'),
      b3: document.getElementById('beat-3'),
      b4: document.getElementById('beat-4'),
      b5: document.getElementById('beat-5'),
      b6: document.getElementById('beat-6'),
    },
  };

  // Split kinetic headings into masked word spans
  document.querySelectorAll('.kinetic-heading').forEach((h) => {
    const words = h.textContent.trim().split(/\s+/);
    h.innerHTML = words
      .map((w, i) => `<span class="k-mask"><span class="k-word" data-wi="${i}">${w}</span></span>`)
      .join(' ');
  });

  const beatMeta = {};
  Object.entries(el.beats).forEach(([key, node]) => {
    beatMeta[key] = {
      words: Array.from(node.querySelectorAll('.k-word')),
      bodies: Array.from(node.querySelectorAll('.kinetic-body')),
      chips: Array.from(node.querySelectorAll('.chip')),
      eyebrow: node.querySelector('.chapter-eyebrow'),
    };
  });

  // Bilingual sync
  function applyLang(lang) {
    const isEn = lang === 'en';
    document.body.classList.toggle('en', isEn);
    document.documentElement.lang = isEn ? 'en' : 'vi';
    el.langToggle.textContent = isEn ? 'VI' : 'EN';
    localStorage.setItem('pg_lang', isEn ? 'en' : 'vi');
  }
  applyLang(localStorage.getItem('pg_lang') === 'en' ? 'en' : 'vi');
  el.langToggle.addEventListener('click', () => {
    applyLang(document.body.classList.contains('en') ? 'vi' : 'en');
  });

  // 6-stage interactive story stepper
  const ACT_STOPS = [0.0, 0.24, 0.43, 0.60, 0.76, 0.95];
  el.stepPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.act, 10) || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: maxScroll * ACT_STOPS[idx],
        behavior: reducedMotion() ? 'auto' : 'smooth',
      });
    });
  });

  // Finale iPhone live screen switcher
  const screenTabs = Array.from(document.querySelectorAll('.screen-tab'));
  const finaleImg = document.getElementById('finale-screen-img');
  screenTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      screenTabs.forEach((t) => t.classList.remove('is-active'));
      tab.classList.add('is-active');
      if (finaleImg && tab.dataset.src) finaleImg.src = tab.dataset.src;
    });
  });

  // Dialog wiring
  const openDialog = () => {
    if (el.dialog && typeof el.dialog.showModal === 'function') el.dialog.showModal();
  };
  el.openTop.addEventListener('click', openDialog);
  el.openFinale.addEventListener('click', openDialog);
  el.closeDialog.addEventListener('click', () => el.dialog.close());
  el.dialog.addEventListener('click', (e) => {
    const rect = el.dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      el.dialog.close();
    }
  });
  el.brandHome.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });

  // ==============================================================
  // Live WebAudio Concert Grand Mini-Piano in Act 6 Finale
  // ==============================================================
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playGrandTone(freq) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.24, now + 0.012);
    master.gain.exponentialRampToValueAtTime(0.09, now + 0.28);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5400, freq * 8), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(650, freq * 2.2), now + 1.1);
    master.connect(filter);
    filter.connect(ctx.destination);

    [
      { mult: 1, gain: 1.0, type: 'triangle' },
      { mult: 2, gain: 0.42, type: 'sine' },
      { mult: 3, gain: 0.16, type: 'sine' },
      { mult: 4, gain: 0.06, type: 'sine' },
    ].forEach(({ mult, gain, type }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult, now);
      g.gain.setValueAtTime(gain, now);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 1.7);
    });
  }

  const pianoEl = document.getElementById('mini-piano');
  const readoutEl = document.getElementById('piano-readout');
  const arpBtn = document.getElementById('play-cmaj9');
  const pianoKeys = pianoEl ? Array.from(pianoEl.querySelectorAll('.pk')) : [];

  function triggerPianoKey(btn) {
    if (!btn) return;
    const freq = parseFloat(btn.dataset.freq);
    const note = btn.dataset.note;
    if (freq) playGrandTone(freq);
    if (readoutEl && note) readoutEl.textContent = `${note} · Live Piano`;
    btn.classList.add('is-lit');
    clearTimeout(btn._litTimer);
    btn._litTimer = setTimeout(() => btn.classList.remove('is-lit'), 320);
  }

  pianoKeys.forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      triggerPianoKey(btn);
    });
  });

  if (arpBtn) {
    arpBtn.addEventListener('click', () => {
      ['C4', 'E4', 'G4', 'B4', 'C5'].forEach((n, idx) => {
        setTimeout(() => {
          triggerPianoKey(pianoKeys.find((b) => b.dataset.note === n));
        }, idx * 145);
      });
    });
  }

  window.addEventListener('keydown', (e) => {
    if (currentP < 0.85 || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const match = pianoKeys.find((b) => b.dataset.key === e.key.toLowerCase());
    if (match) triggerPianoKey(match);
  });

  // =========================================================================
  // UNIFIED 60FPS CONTINUOUS MORPH ENGINE ON #morph-canvas:
  // Act 1: Acoustic Strings -> Act 2: MP3 Bars -> Act 3: Exact Key-Locked
  // Falling Notes -> Act 4: Live Keyboard Glides Right + Articulated Hands
  // & Wait Mode -> Act 5: Notes Arc & Crystallize into Ink A4 Sheet Music ->
  // Act 6: Entire A4 Sheet Flies Directly Into the 3D Titanium iPhone!
  // =========================================================================
  const morphCtx = el.morphCanvas ? el.morphCanvas.getContext('2d') : null;
  let cW = window.innerWidth;
  let cH = window.innerHeight;

  function resizeMorphCanvas() {
    if (!el.morphCanvas || !morphCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cW = window.innerWidth;
    cH = window.innerHeight;
    el.morphCanvas.width = Math.floor(cW * dpr);
    el.morphCanvas.height = Math.floor(cH * dpr);
    morphCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeMorphCanvas();
  window.addEventListener('resize', resizeMorphCanvas, { passive: true });

  // 14 White Keys across 2 octaves: C3(0) D3(1) E3(2) F3(3) G3(4) A3(5) B3(6) | C4(7) D4(8) E4(9) F4(10) G4(11) A4(12) B4(13)
  const WHITE_COUNT = 14;
  const KEY_NAMES = ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4'];

  // 16 Unified Musical Notes — 100% EXACT integer `key` (0..13) AND exact Grand Staff target!
  // Left Hand (6 bass notes, keys 0..5) + Right Hand (10 treble notes, keys 7..13)
  const SIGNAL_NOTES = [
    // Left Hand (Bass Staff) — System 0 (3 notes) & System 1 (3 notes)
    { key: 0, hand: 'L', finger: '5', h: 0.23, phase: 0.02, barH: 0.44, sys: 0, col: 0, step: 3, beam: -1 },
    { key: 4, hand: 'L', finger: '1', h: 0.22, phase: 0.22, barH: 0.66, sys: 0, col: 2, step: 1, beam: -1 },
    { key: 2, hand: 'L', finger: '3', h: 0.21, phase: 0.42, barH: 0.54, sys: 0, col: 4, step: 2, beam: -1 },
    { key: 3, hand: 'L', finger: '2', h: 0.22, phase: 0.60, barH: 0.80, sys: 1, col: 0, step: 2, beam: -1 },
    { key: 1, hand: 'L', finger: '4', h: 0.20, phase: 0.78, barH: 0.60, sys: 1, col: 2, step: 3, beam: -1 },
    { key: 4, hand: 'L', finger: '1', h: 0.24, phase: 0.92, barH: 0.74, sys: 1, col: 4, step: 1, beam: -1 },
    // Right Hand (Treble Staff) — System 0 (5 notes, beamed 0..2 and 3..4) & System 1 (5 notes)
    { key: 7, hand: 'R', finger: '1', h: 0.24, phase: 0.02, barH: 0.92, sys: 0, col: 0, step: 4, beam: 0 },
    { key: 9, hand: 'R', finger: '3', h: 0.22, phase: 0.14, barH: 0.76, sys: 0, col: 1, step: 3, beam: 0 },
    { key: 11, hand: 'R', finger: '5', h: 0.25, phase: 0.26, barH: 0.88, sys: 0, col: 2, step: 2, beam: 0 },
    { key: 10, hand: 'R', finger: '4', h: 0.21, phase: 0.42, barH: 0.66, sys: 0, col: 3, step: 2.5, beam: 1 },
    { key: 9, hand: 'R', finger: '3', h: 0.23, phase: 0.54, barH: 0.96, sys: 0, col: 4, step: 3, beam: 1 },
    { key: 8, hand: 'R', finger: '2', h: 0.21, phase: 0.64, barH: 0.78, sys: 1, col: 0, step: 3.5, beam: 2 },
    { key: 10, hand: 'R', finger: '4', h: 0.22, phase: 0.74, barH: 0.62, sys: 1, col: 1, step: 2.5, beam: 2 },
    { key: 12, hand: 'R', finger: '5', h: 0.25, phase: 0.84, barH: 0.84, sys: 1, col: 2, step: 1.5, beam: 2 },
    { key: 11, hand: 'R', finger: '4', h: 0.21, phase: 0.92, barH: 0.68, sys: 1, col: 3, step: 2, beam: 3 },
    { key: 9, hand: 'R', finger: '2', h: 0.23, phase: 0.36, barH: 0.52, sys: 1, col: 4, step: 3, beam: 3 },
  ];

  // Ambient golden dust motes
  const dust = Array.from({ length: 26 }, (_, i) => ({
    x: ((i * 137.5) % 100) / 100,
    y: ((i * 73.1) % 100) / 100,
    r: 0.9 + (i % 4) * 0.45,
    speed: 0.008 + (i % 5) * 0.004,
    phase: i * 0.8,
  }));

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function lerpRgb(c1, c2, t, a) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }

  // Draw a translucent sculpted pianist hand (Left Amber or Right Glacier Cyan) with 5 articulated fingers
  // aligned directly onto exact white keys `keys[0..4]`, depressing & glowing whenever struck!
  function drawArticulatedHand(ctx, opts) {
    const { isRight, wfLeft, kw, ky, kbH, alpha, slideY, struckWhite, activeKeys } = opts;
    if (alpha <= 0.01) return;

    // 5 finger key targets (Left: C3,D3,E3,F3,G3 -> fingers 5,4,3,2,1; Right: C4,D4,E4,F4,G4 -> fingers 1,2,3,4,5)
    const fingerSpecs = isRight
      ? [
          { f: '1', k: 7, len: 0.46, w: 0.62, tipY: 0.72 },
          { f: '2', k: 8, len: 0.68, w: 0.56, tipY: 0.48 },
          { f: '3', k: 9, len: 0.74, w: 0.56, tipY: 0.43 },
          { f: '4', k: 10, len: 0.68, w: 0.54, tipY: 0.49 },
          { f: '5', k: 11, len: 0.56, w: 0.50, tipY: 0.60 },
        ]
      : [
          { f: '5', k: 0, len: 0.56, w: 0.50, tipY: 0.60 },
          { f: '4', k: 1, len: 0.68, w: 0.54, tipY: 0.49 },
          { f: '3', k: 2, len: 0.74, w: 0.56, tipY: 0.43 },
          { f: '2', k: 3, len: 0.68, w: 0.56, tipY: 0.48 },
          { f: '1', k: 4, len: 0.46, w: 0.62, tipY: 0.72 },
        ];

    const rgbHi = isRight ? [138, 228, 255] : [255, 212, 130];
    const rgbLo = isRight ? [32, 134, 214] : [214, 126, 36];

    const firstCx = wfLeft + (fingerSpecs[0].k + 0.5) * kw;
    const lastCx = wfLeft + (fingerSpecs[4].k + 0.5) * kw;
    const palmCx = (firstCx + lastCx) * 0.5;
    const palmY = ky + kbH * 0.96 + slideY;
    const palmW = (lastCx - firstCx) * 0.92;
    const palmH = kbH * 0.58;

    ctx.save();

    // Soft sculpted translucent palm base below the fingers
    const palmGrad = ctx.createLinearGradient(palmCx, palmY - palmH * 0.4, palmCx, palmY + palmH * 0.7);
    palmGrad.addColorStop(0, `rgba(${rgbHi[0]}, ${rgbHi[1]}, ${rgbHi[2]}, ${(alpha * 0.58).toFixed(3)})`);
    palmGrad.addColorStop(1, `rgba(${rgbLo[0]}, ${rgbLo[1]}, ${rgbLo[2]}, ${(alpha * 0.16).toFixed(3)})`);
    ctx.beginPath();
    ctx.ellipse(palmCx, palmY + palmH * 0.12, palmW * 0.54, palmH * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = palmGrad;
    ctx.fill();
    ctx.strokeStyle = `rgba(${rgbHi[0]}, ${rgbHi[1]}, ${rgbHi[2]}, ${(alpha * 0.44).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 5 articulated sculpted fingers reaching to exact key centers
    fingerSpecs.forEach((fs) => {
      const pressed = struckWhite.has(fs.k) || activeKeys.has(fs.k);
      const dip = pressed ? 5.5 : 0;
      const fx = wfLeft + (fs.k + 0.5) * kw;
      const fw = Math.max(10, kw * fs.w);
      const tipY = ky + kbH * fs.tipY + slideY + dip;
      const baseY = palmY + 2;
      const fh = Math.max(18, baseY - tipY);

      // Finger glow aura when pressing a key
      if (pressed) {
        const halo = ctx.createRadialGradient(fx, tipY + 6, 2, fx, tipY + 6, fw * 1.5);
        halo.addColorStop(0, `rgba(${rgbHi[0]}, ${rgbHi[1]}, ${rgbHi[2]}, ${(alpha * 0.65).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(fx, tipY + 6, fw * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sculpted finger capsule
      roundRectPath(ctx, fx - fw * 0.5, tipY, fw, fh, fw * 0.48);
      const fg = ctx.createLinearGradient(fx, tipY, fx, baseY);
      fg.addColorStop(0, `rgba(${rgbHi[0]}, ${rgbHi[1]}, ${rgbHi[2]}, ${(alpha * (pressed ? 0.94 : 0.72)).toFixed(3)})`);
      fg.addColorStop(1, `rgba(${rgbLo[0]}, ${rgbLo[1]}, ${rgbLo[2]}, ${(alpha * (pressed ? 0.66 : 0.38)).toFixed(3)})`);
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * (pressed ? 0.68 : 0.28)).toFixed(3)})`;
      ctx.lineWidth = pressed ? 1.4 : 0.9;
      ctx.stroke();

      // Numbered fingertip badge (1..5)
      const badgeR = Math.max(7.2, Math.min(9.5, fw * 0.42));
      ctx.beginPath();
      ctx.arc(fx, tipY + badgeR + 2, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = pressed
        ? `rgba(10, 14, 22, ${(alpha * 0.92).toFixed(3)})`
        : `rgba(10, 14, 22, ${(alpha * 0.66).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgbHi[0]}, ${rgbHi[1]}, ${rgbHi[2]}, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = `rgba(252, 248, 240, ${alpha.toFixed(3)})`;
      ctx.font = `700 ${Math.round(badgeR * 1.15)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fs.f, fx, tipY + badgeR + 2.5);
    });

    ctx.restore();
  }

  function drawMorphCanvas(p, timeSec, px, py) {
    if (!morphCtx) return;
    morphCtx.clearRect(0, 0, cW, cH);

    const narrow = cW <= 980;
    const t = isScreenshot ? 1.28 : timeSec;

    // 0. Whisper-subtle golden concert dust across all acts
    if (!isScreenshot && !reducedMotion()) {
      for (const m of dust) {
        const yy = ((m.y - t * m.speed) % 1 + 1) % 1;
        const xx = m.x + Math.sin(t * 0.6 + m.phase) * 0.008;
        const shimmer = 0.55 + 0.45 * Math.sin(t * 1.8 + m.phase);
        morphCtx.beginPath();
        morphCtx.arc(xx * cW - px * 16, yy * cH - py * 10, m.r, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(244, 212, 138, ${(0.24 * shimmer).toFixed(3)})`;
        morphCtx.fill();
      }
    }

    // 1. ACT 1 (p = 0.00 -> 0.20): Vibrating Golden Piano Strings & Expanding Acoustic Waves -> Compressing into MP3!
    const act1WaveAlpha = 1 - smoothstep(0.11, 0.21, p);
    if (act1WaveAlpha > 0.01) {
      const originX = cW * 0.5 - px * 10;
      const originY = cH * 0.64 - py * 8;
      for (let i = 0; i < 4; i++) {
        const ringPhase = (t * 0.34 + i * 0.25) % 1;
        const radius = lerp(48, Math.min(cW, cH) * 0.44, ringPhase);
        const a = act1WaveAlpha * (1 - ringPhase) * 0.36;
        morphCtx.beginPath();
        morphCtx.ellipse(originX, originY, radius * 1.35, radius * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
        morphCtx.strokeStyle = i % 2 === 0
          ? `rgba(240, 194, 96, ${a.toFixed(3)})`
          : `rgba(110, 218, 255, ${(a * 0.75).toFixed(3)})`;
        morphCtx.lineWidth = 1.6;
        morphCtx.stroke();
      }

      const compressToMp3 = smoothstep(0.10, 0.20, p);
      for (let s = 0; s < 5; s++) {
        const baseY = lerp(cH * (0.48 + s * 0.032), cH * 0.50, compressToMp3);
        const leftX = lerp(cW * 0.10, narrow ? cW * 0.14 : cW * 0.56, compressToMp3);
        const rightX = lerp(cW * 0.90, narrow ? cW * 0.86 : cW * 0.86, compressToMp3);
        const amp = (1 - compressToMp3 * 0.4) * (10 + s * 3.5) * Math.sin(t * (2.6 + s * 0.45) + s);
        morphCtx.beginPath();
        morphCtx.moveTo(leftX, baseY);
        const steps = 40;
        for (let k = 1; k <= steps; k++) {
          const u = k / steps;
          const env = Math.sin(u * Math.PI);
          const waveY = baseY + Math.sin(u * Math.PI * (3 + s) + t * 3.2) * amp * env;
          morphCtx.lineTo(lerp(leftX, rightX, u), waveY);
        }
        morphCtx.strokeStyle = s === 2
          ? `rgba(246, 214, 134, ${(act1WaveAlpha * 0.58).toFixed(3)})`
          : `rgba(224, 173, 72, ${(act1WaveAlpha * 0.30).toFixed(3)})`;
        morphCtx.lineWidth = s === 2 ? 1.8 : 1.1;
        morphCtx.stroke();
      }
    }

    // =========================================================================
    // MASTER CONTINUOUS METAMORPHOSIS (p = 0.14 -> 0.92):
    // MP3 Bars -> Key-Locked Falling Notes -> Gliding Practice Console w/ Hands
    // -> Arcing Into Live Ink A4 Sheet Music -> Flying Straight Into iPhone!
    // =========================================================================
    if (p < 0.14 || p > 0.935) return;

    const mp3In = smoothstep(0.14, 0.22, p);
    const toNotes = smoothstep(0.30, 0.40, p);       // 0 = MP3 spectrum, 1 = Falling notes (Left)
    const toPractice = smoothstep(0.49, 0.58, p);    // 0 = Falling notes (Left), 1 = Practice w/ Hands (Right)
    const toSheet = smoothstep(0.66, 0.75, p);       // 0 = Practice notes (Right), 1 = Ink notes on A4 Sheet (Left)
    const toPhone = smoothstep(0.81, 0.91, p);       // 0 = A4 Sheet (Left), 1 = Converged into Finale iPhone (Right)
    const masterAlpha = mp3In * (1 - smoothstep(0.895, 0.932, p));
    if (masterAlpha <= 0.005) return;

    // --- 2A. Measure MP3 Wave Slot (Act 2) ---
    const slotEl = el.objs.mp3 ? el.objs.mp3.querySelector('.mp3-wave-slot') : null;
    const slotRect = slotEl && el.objs.mp3.classList.contains('is-active') ? slotEl.getBoundingClientRect() : null;
    const hasSlot = slotRect && slotRect.width > 80 && toNotes < 0.35;
    const mp3Cx = hasSlot ? (slotRect.left + slotRect.width * 0.5) : (narrow ? cW * 0.50 : cW * 0.72);
    const mp3Cy = hasSlot ? (slotRect.top + slotRect.height * 0.5) : (narrow ? cH * 0.65 : cH * 0.515);
    const mp3W = hasSlot ? (slotRect.width - 24) : (narrow ? Math.min(280, cW * 0.74) : Math.min(350, cW * 0.27));
    const mp3H = hasSlot ? (slotRect.height - 20) : 86;

    // --- 2B. Continuous Living Piano Console Geometry (Glides smoothly Left [Act 3] -> Right [Act 4]!) ---
    const glideP = easeInOutCubic(toPractice);
    const leftX3 = narrow ? cW * 0.06 : cW * 0.055;
    const w3 = narrow ? cW * 0.88 : Math.min(540, cW * 0.425);
    const leftX4 = narrow ? cW * 0.06 : cW * 0.495;
    const w4 = narrow ? cW * 0.88 : Math.min(585, cW * 0.455);

    const wfLeft = lerp(leftX3, leftX4, glideP) - px * (10 * (1 - toSheet));
    const wfW = lerp(w3, w4, glideP);
    const wfTop = narrow ? cH * 0.46 : lerp(cH * 0.16, cH * 0.18, glideP);
    const wfKbY = narrow ? cH * 0.79 : lerp(cH * 0.74, cH * 0.70, glideP);
    const wfLaneH = wfKbY - wfTop;
    const kbH = narrow ? 72 : lerp(100, 112, glideP);
    const kw = wfW / WHITE_COUNT;

    // Precompute exact falling note vertical positions & struck white keys (100% key-locked!)
    const flowOffset = (p - 0.36) * 2.55 + (isScreenshot ? 0.18 : t * 0.15);
    const struckWhite = new Map();
    const activeHandKeys = new Set();
    const activeChordNames = [];
    const notePositions = SIGNAL_NOTES.map((n) => {
      const flow = ((flowOffset + n.phase) % 1 + 1) % 1;
      const rawBot = wfTop + flow * (wfLaneH + 62);
      const tW = kw * 0.76; // Crisp breathing margin inside exact white key `kw`
      const tX = wfLeft + (n.key + 0.5) * kw - tW * 0.5; // DEAD-CENTER ON WHITE KEY n.key!
      const tH = Math.max(44, n.h * wfLaneH);
      const clampedBot = Math.min(wfKbY - 2, rawBot);
      const tY = Math.max(wfTop, clampedBot - tH);
      const visH = Math.max(0, clampedBot - tY);
      const hitting = rawBot >= wfKbY - 6 && (rawBot - tH) <= wfKbY + 10;
      if (hitting) {
        struckWhite.set(n.key, n.hand);
        activeHandKeys.add(n.key);
        const nm = KEY_NAMES[n.key];
        if (!activeChordNames.includes(nm)) activeChordNames.push(nm);
      }
      return { tX, tY, tW, tH, visH, hitting, rawBot };
    });

    // --- 2C. Draw Living Piano Console + Wait-Mode HUD + Articulated 3D Hands (Acts 3 & 4) ---
    const kbAlpha = smoothstep(0.33, 0.41, p) * (1 - smoothstep(0.65, 0.72, p));
    if (kbAlpha > 0.01) {
      const enterSlide = lerp(38, 0, smoothstep(0.33, 0.42, p));
      const exitSlide = lerp(0, 44, smoothstep(0.65, 0.73, p));
      const ky = wfKbY + enterSlide + exitSlide;
      const laneTop = wfTop + enterSlide * 0.4 + exitSlide * 0.4;

      // Translucent obsidian console frame (evolves subtle cyan/gold glow border in Act 4 Practice)
      const consolePadTop = lerp(14, 52, glideP);
      roundRectPath(morphCtx, wfLeft - 12, laneTop - consolePadTop, wfW + 24, (ky - laneTop) + kbH + consolePadTop + 18, 24);
      morphCtx.fillStyle = `rgba(9, 13, 21, ${(kbAlpha * 0.86).toFixed(3)})`;
      morphCtx.fill();
      morphCtx.strokeStyle = lerpRgb([224, 173, 72], [92, 211, 255], glideP * 0.45, kbAlpha * 0.34);
      morphCtx.lineWidth = 1.3;
      morphCtx.stroke();

      // Act 4 Live Wait-Mode Acoustic Mic Header Bar inside the console!
      const hudA = smoothstep(0.51, 0.58, p) * kbAlpha;
      if (hudA > 0.02) {
        const barY = laneTop - 38;
        // Pulsing acoustic mic dot
        const pulseR = 4.5 + Math.sin(t * 5) * 1.2;
        morphCtx.beginPath();
        morphCtx.arc(wfLeft + 10, barY + 13, pulseR, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(62, 224, 158, ${hudA.toFixed(3)})`;
        morphCtx.fill();

        // Live 7-bar acoustic waveform next to Wait Mode label
        for (let b = 0; b < 7; b++) {
          const bh = 5 + Math.abs(Math.sin(t * 4.5 + b * 0.85)) * 13;
          morphCtx.fillStyle = b % 2 === 0
            ? `rgba(92, 211, 255, ${(hudA * 0.9).toFixed(3)})`
            : `rgba(224, 173, 72, ${(hudA * 0.9).toFixed(3)})`;
          roundRectPath(morphCtx, wfLeft + 24 + b * 5.5, barY + 13 - bh * 0.5, 3, bh, 1.5);
          morphCtx.fill();
        }

        const chordText = activeChordNames.length
          ? `${activeChordNames.slice(0, 3).join(' · ')}  ✓`
          : 'C4 · E4 · G4  ✓';
        morphCtx.fillStyle = `rgba(245, 239, 228, ${hudA.toFixed(3)})`;
        morphCtx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        morphCtx.textAlign = 'left';
        morphCtx.textBaseline = 'middle';
        morphCtx.fillText(`Wait Mode  ·  ${chordText}`, wfLeft + 70, barY + 13);

        // Right badge: 23 Units · 74 Lessons
        morphCtx.fillStyle = `rgba(245, 216, 150, ${(hudA * 0.92).toFixed(3)})`;
        morphCtx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        morphCtx.textAlign = 'right';
        morphCtx.fillText('23 Units · 74 Lessons', wfLeft + wfW - 6, barY + 13);
      }

      // Faint vertical lane dividers aligned EXACTLY with white-key boundaries
      morphCtx.strokeStyle = `rgba(245, 239, 228, ${(kbAlpha * 0.055).toFixed(3)})`;
      morphCtx.lineWidth = 1;
      for (let g = 1; g < WHITE_COUNT; g++) {
        const gx = wfLeft + g * kw;
        morphCtx.beginPath();
        morphCtx.moveTo(gx, laneTop);
        morphCtx.lineTo(gx, ky);
        morphCtx.stroke();
      }

      // Steinway crimson felt rail above keys
      morphCtx.fillStyle = `rgba(176, 36, 48, ${(kbAlpha * 0.95).toFixed(3)})`;
      morphCtx.fillRect(wfLeft, ky - 3, wfW, 3.5);

      // 14 White keys (exact 0..13 alignment!)
      for (let k = 0; k < WHITE_COUNT; k++) {
        const kx = wfLeft + k * kw + 1;
        const hitHand = struckWhite.get(k);
        const keyDip = hitHand ? 2.5 : 0;
        roundRectPath(morphCtx, kx, ky + keyDip, kw - 2, kbH - keyDip, 5);
        const g = morphCtx.createLinearGradient(0, ky, 0, ky + kbH);
        if (hitHand === 'R') {
          g.addColorStop(0, `rgba(140, 234, 255, ${kbAlpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(48, 174, 238, ${kbAlpha.toFixed(3)})`);
        } else if (hitHand === 'L') {
          g.addColorStop(0, `rgba(255, 216, 130, ${kbAlpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(222, 146, 48, ${kbAlpha.toFixed(3)})`);
        } else {
          g.addColorStop(0, `rgba(249, 245, 236, ${kbAlpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(222, 214, 198, ${kbAlpha.toFixed(3)})`);
        }
        morphCtx.fillStyle = g;
        morphCtx.fill();

        // Impact light bloom & rising hit sparkles at key strike line!
        if (hitHand) {
          const cx = kx + (kw - 2) * 0.5;
          const bloom = morphCtx.createRadialGradient(cx, ky, 2, cx, ky, 36);
          bloom.addColorStop(0, hitHand === 'R'
            ? `rgba(128, 232, 255, ${(kbAlpha * 0.78).toFixed(3)})`
            : `rgba(255, 202, 98, ${(kbAlpha * 0.78).toFixed(3)})`);
          bloom.addColorStop(1, 'rgba(0,0,0,0)');
          morphCtx.fillStyle = bloom;
          morphCtx.fillRect(cx - 36, ky - 36, 72, 48);

          // Crisp upward spark droplets in Act 4 Practice!
          if (glideP > 0.2) {
            for (let sp = 0; sp < 4; sp++) {
              const sPhase = ((t * 2.2 + k * 0.37 + sp * 0.25) % 1);
              const sx = cx + Math.sin(sp * 2.4 + k) * (10 + sPhase * 14);
              const sy = ky - 4 - sPhase * 34;
              morphCtx.beginPath();
              morphCtx.arc(sx, sy, (1 - sPhase) * 2.6, 0, Math.PI * 2);
              morphCtx.fillStyle = hitHand === 'R'
                ? `rgba(175, 242, 255, ${(kbAlpha * glideP * (1 - sPhase)).toFixed(3)})`
                : `rgba(255, 228, 152, ${(kbAlpha * glideP * (1 - sPhase)).toFixed(3)})`;
              morphCtx.fill();
            }
          }
        }
      }

      // 10 Black keys (2 octaves: C#, D#, F#, G#, A#)
      [1, 2, 4, 5, 6, 8, 9, 11, 12, 13].forEach((bp) => {
        const bw = kw * 0.58;
        const bh = kbH * 0.58;
        const bx = wfLeft + bp * kw - bw * 0.5;
        roundRectPath(morphCtx, bx, ky, bw, bh, 4);
        morphCtx.fillStyle = `rgba(16, 21, 32, ${kbAlpha.toFixed(3)})`;
        morphCtx.fill();
        morphCtx.strokeStyle = `rgba(224, 173, 72, ${(kbAlpha * 0.28).toFixed(3)})`;
        morphCtx.lineWidth = 0.85;
        morphCtx.stroke();
      });

      // --- ARTICULATED SCULPTED 3D HANDS GLIDING IN FOR ACT 4 PRACTICE! ---
      const handsA = smoothstep(0.50, 0.58, p) * kbAlpha;
      const handsSlide = lerp(42, 0, smoothstep(0.50, 0.59, p));
      if (handsA > 0.01) {
        drawArticulatedHand(morphCtx, {
          isRight: false, wfLeft, kw, ky, kbH, alpha: handsA, slideY: handsSlide, struckWhite, activeKeys: activeHandKeys,
        });
        drawArticulatedHand(morphCtx, {
          isRight: true, wfLeft, kw, ky, kbH, alpha: handsA, slideY: handsSlide, struckWhite, activeKeys: activeHandKeys,
        });
      }
    }

    // --- 2D. LIVE SELF-DRAWING A4 SHEET MUSIC (Act 5 -> Flies Directly Into Finale iPhone in Act 6!) ---
    const sheetEnter = smoothstep(0.66, 0.74, p);
    const sheetAlpha = sheetEnter * (1 - smoothstep(0.885, 0.92, p));

    // Measure live Finale iPhone screen target for Act 5 -> Act 6 flight!
    const phoneRect = el.objs.finalePhone ? el.objs.finalePhone.getBoundingClientRect() : null;
    const targetPhoneCx = phoneRect && phoneRect.width > 80 ? (phoneRect.left + phoneRect.width * 0.5) : (narrow ? cW * 0.5 : cW * 0.74);
    const targetPhoneCy = phoneRect && phoneRect.height > 80 ? (phoneRect.top + phoneRect.height * 0.5) : (cH * 0.50);

    const baseSheetW = narrow ? Math.min(250, cW * 0.70) : Math.min(340, cW * 0.27);
    const baseSheetH = baseSheetW * 1.30;
    const baseSheetCx = narrow ? cW * 0.50 : cW * 0.26;
    const baseSheetCy = narrow ? cH * 0.68 : cH * 0.51;

    const flyT = easeInOutCubic(toPhone);
    const curSheetCx = lerp(baseSheetCx, targetPhoneCx, flyT) - px * (8 * (1 - flyT));
    const curSheetCy = lerp(baseSheetCy, targetPhoneCy, flyT) - Math.sin(flyT * Math.PI) * 34 - py * (6 * (1 - flyT));
    const curSheetScale = lerp(0.82, 1.0, easeOutCubic(sheetEnter)) * lerp(1.0, 0.36, flyT);
    const curSheetRot = lerp(-0.055, 0.08, flyT);

    // Helper: compute exact canvas coordinates of note `n` on the live A4 Sheet!
    function getSheetNoteCoords(n) {
      const sw = baseSheetW * curSheetScale;
      const sh = baseSheetH * curSheetScale;
      const localLeft = -sw * 0.5;
      const localTop = -sh * 0.5;
      const sysTop = localTop + sh * (n.sys === 0 ? 0.26 : 0.63);
      const staffSpacing = sh * 0.019;
      const bassOffset = sh * 0.145;
      const colFrac = (n.col + 0.65) / 5.4;
      const lx = localLeft + sw * 0.12 + colFrac * (sw * 0.76);
      const ly = sysTop + (n.hand === 'L' ? bassOffset : 0) + n.step * staffSpacing;
      // Rotate by curSheetRot around (curSheetCx, curSheetCy)
      const cosR = Math.cos(curSheetRot);
      const sinR = Math.sin(curSheetRot);
      return {
        x: curSheetCx + lx * cosR - ly * sinR,
        y: curSheetCy + lx * sinR + ly * cosR,
        lx, ly, sw, sh, staffSpacing,
      };
    }

    // Draw the A4 Sheet parchment + self-drawing staff lines + headers BEFORE the 16 morphing notes land on it!
    if (sheetAlpha > 0.01) {
      const sw = baseSheetW * curSheetScale;
      const sh = baseSheetH * curSheetScale;
      const lineDraw = smoothstep(0.68, 0.75, p);

      morphCtx.save();
      morphCtx.translate(curSheetCx, curSheetCy);
      morphCtx.rotate(curSheetRot);

      // Soft concert drop shadow
      morphCtx.shadowColor = `rgba(0, 0, 0, ${(sheetAlpha * 0.55).toFixed(3)})`;
      morphCtx.shadowBlur = 34 * curSheetScale;
      morphCtx.shadowOffsetY = 18 * curSheetScale;

      // Warm ivory archival A4 paper
      roundRectPath(morphCtx, -sw * 0.5, -sh * 0.5, sw, sh, 12 * curSheetScale);
      morphCtx.fillStyle = `rgba(252, 248, 240, ${sheetAlpha.toFixed(3)})`;
      morphCtx.fill();
      morphCtx.shadowColor = 'transparent';
      morphCtx.strokeStyle = `rgba(214, 202, 180, ${sheetAlpha.toFixed(3)})`;
      morphCtx.lineWidth = 1.5 * curSheetScale;
      morphCtx.stroke();

      // Sheet Header typography
      morphCtx.fillStyle = `rgba(21, 25, 34, ${(sheetAlpha * lineDraw).toFixed(3)})`;
      morphCtx.font = `700 ${Math.max(8, Math.round(17 * curSheetScale))}px "Cormorant Garamond", Georgia, serif`;
      morphCtx.textAlign = 'center';
      morphCtx.textBaseline = 'middle';
      morphCtx.fillText('Nocturne in C', 0, -sh * 0.5 + sh * 0.088);

      morphCtx.fillStyle = `rgba(108, 100, 88, ${(sheetAlpha * lineDraw).toFixed(3)})`;
      morphCtx.font = `600 ${Math.max(6, Math.round(8.5 * curSheetScale))}px "Plus Jakarta Sans", sans-serif`;
      morphCtx.fillText('ETUDIA · PRINTABLE A4 PDF', 0, -sh * 0.5 + sh * 0.132);

      // Draw 2 Grand Staff Systems (Treble + Bass) sweeping cleanly left-to-right!
      const marginX = sw * 0.095;
      const staffW = (sw - marginX * 2) * lineDraw;
      const staffSpacing = sh * 0.019;
      const bassOffset = sh * 0.145;

      [0.26, 0.63].forEach((frac) => {
        const y0 = -sh * 0.5 + sh * frac;
        morphCtx.strokeStyle = `rgba(34, 40, 52, ${(sheetAlpha * 0.72).toFixed(3)})`;
        morphCtx.lineWidth = Math.max(0.6, 0.95 * curSheetScale);
        for (let ln = 0; ln < 5; ln++) {
          // Treble line
          morphCtx.beginPath();
          morphCtx.moveTo(-sw * 0.5 + marginX, y0 + ln * staffSpacing);
          morphCtx.lineTo(-sw * 0.5 + marginX + staffW, y0 + ln * staffSpacing);
          morphCtx.stroke();
          // Bass line
          morphCtx.beginPath();
          morphCtx.moveTo(-sw * 0.5 + marginX, y0 + bassOffset + ln * staffSpacing);
          morphCtx.lineTo(-sw * 0.5 + marginX + staffW, y0 + bassOffset + ln * staffSpacing);
          morphCtx.stroke();
        }
        // Barlines (left brace, mid measure, right measure)
        if (lineDraw > 0.2) {
          const totalH = bassOffset + 4 * staffSpacing;
          [0, 0.52, 1.0].forEach((bx, bi) => {
            if (lineDraw < bx) return;
            const pxLine = -sw * 0.5 + marginX + (sw - marginX * 2) * bx;
            morphCtx.lineWidth = (bi === 0 ? 1.7 : bi === 2 ? 2.0 : 0.9) * curSheetScale;
            morphCtx.beginPath();
            morphCtx.moveTo(pxLine, y0);
            morphCtx.lineTo(pxLine, y0 + totalH);
            morphCtx.stroke();
          });
        }
      });

      // Footer
      morphCtx.fillStyle = `rgba(132, 123, 110, ${(sheetAlpha * lineDraw).toFixed(3)})`;
      morphCtx.font = `600 ${Math.max(5.5, Math.round(8 * curSheetScale))}px "Plus Jakarta Sans", sans-serif`;
      morphCtx.textAlign = 'left';
      morphCtx.fillText('ALVIN MUSIC', -sw * 0.5 + marginX, sh * 0.5 - sh * 0.048);
      morphCtx.textAlign = 'right';
      morphCtx.fillText('A4 · 300 DPI', sw * 0.5 - marginX, sh * 0.5 - sh * 0.048);

      morphCtx.restore();
    }

    // --- 2E. DRAW THE 16 UNIFIED MORPHING NOTES ACROSS EVERY STAGE (MP3 -> Falling -> Practice -> Ink A4 -> Fly to iPhone!) ---
    const stemReveal = smoothstep(0.71, 0.76, p) * (1 - smoothstep(0.88, 0.92, p));
    const beamEndpoints = new Map();

    SIGNAL_NOTES.forEach((n, idx) => {
      // Stage 1: MP3 Spectrum Bar
      const barPitch = mp3W / SIGNAL_NOTES.length;
      const pulse = 0.72 + 0.28 * Math.sin(t * 3.4 + idx * 0.65);
      const sW = Math.max(6, barPitch * 0.52);
      const sH = mp3H * n.barH * pulse;
      const sX = mp3Cx - mp3W * 0.5 + idx * barPitch + (barPitch - sW) * 0.5;
      const sY = mp3Cy - sH * 0.5;

      // Stage 2 & 3: Exact Key-Locked Falling Note (smoothly glides Left -> Right with console!)
      const np = notePositions[idx];
      const fX = np.tX;
      const fY = np.tY;
      const fW = np.tW;
      const fH = Math.max(12, np.visH);

      // Blend MP3 -> Falling Note
      let curX = lerp(sX, fX, toNotes);
      let curY = lerp(sY, fY, toNotes);
      let curW = lerp(sW, fW, toNotes);
      let curH = lerp(sH, fH, toNotes);
      let curR = lerp(4, 7.5, toNotes);
      let curRot = 0;

      // Stage 4 & 5: Arc Smoothly From Falling Note -> Exact Grand Staff Ink Notehead on A4 Sheet -> Fly Into iPhone!
      const sheetPos = getSheetNoteCoords(n);
      if (toSheet > 0.001) {
        const shT = easeInOutCubic(toSheet);
        const noteHeadW = 11.8 * curSheetScale;
        const noteHeadH = 8.4 * curSheetScale;
        const arcLift = -Math.sin(shT * Math.PI) * (narrow ? 28 : 68 + (idx % 4) * 14);
        const targetX = sheetPos.x - noteHeadW * 0.5;
        const targetY = sheetPos.y - noteHeadH * 0.5;
        curX = lerp(curX, targetX, shT);
        curY = lerp(curY, targetY, shT) + arcLift;
        curW = lerp(curW, noteHeadW, shT);
        curH = lerp(curH, noteHeadH, shT);
        curR = lerp(curR, noteHeadH * 0.5, shT);
        curRot = lerp(0, -0.32 + curSheetRot, shT);
      } else if (toNotes > 0.85 && np.visH < 8) {
        return; // cleanly clipped below keyboard during active falling phase
      }

      // Color smoothly morphs from luminous Cyan / Amber -> Conservatory Black Ink (#151a26) on A4 Sheet!
      const colorTop = n.hand === 'R' ? [116, 224, 255] : [252, 202, 102];
      const colorBot = n.hand === 'R' ? [24, 134, 218] : [218, 122, 34];
      const inkRgb = [21, 26, 38];
      const inkMix = smoothstep(0.35, 0.90, toSheet);

      morphCtx.save();
      const cx = curX + curW * 0.5;
      const cy = curY + curH * 0.5;
      morphCtx.translate(cx, cy);
      morphCtx.rotate(curRot);

      roundRectPath(morphCtx, -curW * 0.5, -curH * 0.5, curW, curH, curR);
      const grad = morphCtx.createLinearGradient(0, -curH * 0.5, 0, curH * 0.5);
      grad.addColorStop(0, lerpRgb(colorTop, inkRgb, inkMix, masterAlpha * 0.96));
      grad.addColorStop(1, lerpRgb(colorBot, inkRgb, inkMix, masterAlpha * 0.95));
      morphCtx.fillStyle = grad;
      morphCtx.fill();

      if (inkMix < 0.8) {
        morphCtx.strokeStyle = `rgba(255, 255, 255, ${(masterAlpha * (1 - inkMix) * 0.28).toFixed(3)})`;
        morphCtx.lineWidth = 0.9;
        morphCtx.stroke();
      }
      morphCtx.restore();

      // Falling-note finger badge (visible during Act 3 & Act 4, fades smoothly as notes morph into sheet!)
      const fallingBadgeA = smoothstep(0.55, 0.88, toNotes) * (1 - smoothstep(0.15, 0.45, toSheet)) * masterAlpha;
      if (fallingBadgeA > 0.02 && curH > 28) {
        const bx = curX + curW * 0.5;
        const by = curY + 13;
        morphCtx.beginPath();
        morphCtx.arc(bx, by, 8.2, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(10, 14, 22, ${(fallingBadgeA * 0.86).toFixed(3)})`;
        morphCtx.fill();
        morphCtx.fillStyle = `rgba(250, 246, 238, ${fallingBadgeA.toFixed(3)})`;
        morphCtx.font = '700 10px "Plus Jakarta Sans", sans-serif';
        morphCtx.textAlign = 'center';
        morphCtx.textBaseline = 'middle';
        morphCtx.fillText(n.finger, bx, by + 0.5);
      }

      // Ink Stem + Sheet Fingering Circle drawing cleanly around each transformed notehead on the A4 Sheet!
      if (stemReveal > 0.02) {
        const stemLen = 28 * curSheetScale * stemReveal;
        const cosR = Math.cos(curSheetRot);
        const sinR = Math.sin(curSheetRot);
        const isUp = n.hand === 'R';
        const sxLocal = (isUp ? 4.8 : -4.8) * curSheetScale;
        const syEnd = (isUp ? -stemLen : stemLen);

        const x1 = sheetPos.x + sxLocal * cosR;
        const y1 = sheetPos.y + sxLocal * sinR;
        const x2 = sheetPos.x + sxLocal * cosR - syEnd * sinR;
        const y2 = sheetPos.y + sxLocal * sinR + syEnd * cosR;

        morphCtx.strokeStyle = `rgba(21, 26, 38, ${(stemReveal * masterAlpha).toFixed(3)})`;
        morphCtx.lineWidth = Math.max(0.8, 1.45 * curSheetScale);
        morphCtx.beginPath();
        morphCtx.moveTo(x1, y1);
        morphCtx.lineTo(x2, y2);
        morphCtx.stroke();

        // Collect beam endpoints for connected eighth-note groups
        if (n.beam >= 0) {
          if (!beamEndpoints.has(n.beam)) beamEndpoints.set(n.beam, []);
          beamEndpoints.get(n.beam).push({ x: x2, y: y2 });
        }

        // Colored conservatory fingering badge (Cyan RH above stem, Amber LH below stem)
        if (curSheetScale > 0.55) {
          const badgeOff = (isUp ? -(stemLen + 11 * curSheetScale) : (stemLen + 11 * curSheetScale));
          const bpx = sheetPos.x - badgeOff * sinR;
          const bpy = sheetPos.y + badgeOff * cosR;
          const br = 6.8 * curSheetScale;
          morphCtx.beginPath();
          morphCtx.arc(bpx, bpy, br, 0, Math.PI * 2);
          morphCtx.fillStyle = isUp
            ? `rgba(13, 114, 178, ${(stemReveal * masterAlpha).toFixed(3)})`
            : `rgba(201, 122, 22, ${(stemReveal * masterAlpha).toFixed(3)})`;
          morphCtx.fill();
          morphCtx.fillStyle = `rgba(255, 255, 255, ${(stemReveal * masterAlpha).toFixed(3)})`;
          morphCtx.font = `700 ${Math.max(6, Math.round(8.2 * curSheetScale))}px "Plus Jakarta Sans", sans-serif`;
          morphCtx.textAlign = 'center';
          morphCtx.textBaseline = 'middle';
          morphCtx.fillText(n.finger, bpx, bpy + 0.5);
        }
      }
    });

    // Draw slanted ink eighth-note beams connecting grouped treble notes!
    if (stemReveal > 0.25) {
      morphCtx.strokeStyle = `rgba(21, 26, 38, ${(stemReveal * masterAlpha).toFixed(3)})`;
      morphCtx.lineWidth = Math.max(1.8, 3.6 * curSheetScale);
      morphCtx.lineCap = 'butt';
      beamEndpoints.forEach((pts) => {
        if (pts.length >= 2) {
          morphCtx.beginPath();
          morphCtx.moveTo(pts[0].x, pts[0].y);
          morphCtx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          morphCtx.stroke();
        }
      });
    }

    // --- 2F. GOLDEN CONVERGENCE PULSE RING WHEN A4 SHEET LANDS INSIDE FINALE IPHONE! ---
    const arrivePulse = Math.sin(seg(p, 0.86, 0.935) * Math.PI);
    if (arrivePulse > 0.02 && !narrow) {
      const r = lerp(42, 168, seg(p, 0.86, 0.935));
      morphCtx.beginPath();
      morphCtx.arc(targetPhoneCx, targetPhoneCy, r, 0, Math.PI * 2);
      morphCtx.strokeStyle = `rgba(245, 214, 142, ${(arrivePulse * 0.52).toFixed(3)})`;
      morphCtx.lineWidth = 2.2;
      morphCtx.stroke();
    }
  }

  // Pointer parallax
  let ptrX = 0;
  let ptrY = 0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;
  if (!mediaCoarse.matches && !isScreenshot) {
    window.addEventListener('pointermove', (e) => {
      ptrX = (e.clientX / window.innerWidth - 0.5) * 2;
      ptrY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  let currentP = paramP !== null ? paramP : 0;
  let targetP = currentP;

  function setScene(sceneEl, opacity, scale, blurPx = 0) {
    const active = opacity > 0.004;
    sceneEl.classList.toggle('is-active', active);
    sceneEl.style.opacity = opacity.toFixed(3);
    sceneEl.style.transform = `scale(${scale.toFixed(4)})`;
    sceneEl.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(1)}px)` : 'none';
  }

  function animateBeat(key, inT, outT, rm) {
    const beatEl = el.beats[key];
    const meta = beatMeta[key];
    const alpha = inT * (1 - outT);
    const visible = alpha > 0.01;

    beatEl.classList.toggle('is-active', visible);
    beatEl.style.opacity = alpha.toFixed(3);

    const exitY = rm ? 0 : -outT * 26;
    if (key !== 'b6') {
      const mobile = window.innerWidth <= 980;
      beatEl.style.transform = mobile
        ? `translate3d(0, ${exitY.toFixed(1)}px, 0)`
        : `translate3d(0, calc(-50% + ${exitY.toFixed(1)}px), 0)`;
    } else {
      beatEl.style.transform = `translate3d(0, ${(rm ? 0 : lerp(22, 0, inT)).toFixed(1)}px, 0)`;
    }

    if (!visible) return;

    if (meta.eyebrow) {
      const ruleP = rm || isScreenshot ? 1 : easeOutCubic(clamp01(inT * 1.4));
      meta.eyebrow.style.setProperty('--rule-p', ruleP.toFixed(3));
    }

    meta.words.forEach((wordEl) => {
      if (rm || isScreenshot) {
        wordEl.style.transform = 'translate3d(0, 0, 0)';
        wordEl.style.opacity = '1';
        wordEl.style.filter = 'none';
        return;
      }
      const wi = parseInt(wordEl.dataset.wi, 10) || 0;
      const delay = Math.min(0.42, wi * 0.06);
      const wt = easeOutCubic(clamp01((inT - delay) / Math.max(0.25, 1 - delay)));
      const ty = lerp(112, 0, wt);
      const bl = lerp(5, 0, wt);
      wordEl.style.transform = `translate3d(0, ${ty.toFixed(1)}%, 0)`;
      wordEl.style.opacity = clamp01(wt * 1.25).toFixed(3);
      wordEl.style.filter = bl > 0.2 ? `blur(${bl.toFixed(1)}px)` : 'none';
    });

    meta.bodies.forEach((bodyEl) => {
      if (rm || isScreenshot) {
        bodyEl.style.transform = 'none';
        bodyEl.style.opacity = '1';
        return;
      }
      const bt = easeOutCubic(clamp01((inT - 0.16) / 0.72));
      bodyEl.style.transform = `translate3d(0, ${lerp(20, 0, bt).toFixed(1)}px, 0)`;
      bodyEl.style.opacity = bt.toFixed(3);
    });

    meta.chips.forEach((chip, ci) => {
      if (rm || isScreenshot) {
        chip.style.transform = 'none';
        chip.style.opacity = '1';
        return;
      }
      const ct = easeOutCubic(clamp01((inT - 0.24 - ci * 0.08) / 0.56));
      chip.style.transform = `translate3d(0, ${lerp(16, 0, ct).toFixed(1)}px, 0) scale(${lerp(0.95, 1, ct).toFixed(3)})`;
      chip.style.opacity = ct.toFixed(3);
    });
  }

  function render(p, nowSec = 1.28) {
    const rm = reducedMotion();
    const px = rm ? 0 : smoothPtrX;
    const py = rm ? 0 : smoothPtrY;
    const narrow = window.innerWidth <= 980;

    if (el.progressFill) el.progressFill.style.transform = `scaleX(${p.toFixed(4)})`;

    const showHeader = p > 0.035;
    el.header.classList.toggle('is-visible', showHeader);
    el.header.inert = !showHeader;

    const actIdx = p < 0.16 ? 0 : p < 0.34 ? 1 : p < 0.52 ? 2 : p < 0.69 ? 3 : p < 0.85 ? 4 : 5;
    el.stepPills.forEach((btn, idx) => btn.classList.toggle('is-active', idx === actIdx));

    // Smooth 4K concert-hall backdrop cross-dissolves
    const t12 = smoothstep(0.12, 0.20, p);
    const t23 = smoothstep(0.49, 0.57, p);
    const t34 = smoothstep(0.66, 0.74, p);
    const t45 = seg(p, 0.81, 0.89);

    const flareAmt = rm ? 0 : Math.max(
      Math.sin(t12 * Math.PI),
      Math.sin(smoothstep(0.30, 0.40, p) * Math.PI) * 0.70,
      Math.sin(t23 * Math.PI) * 0.75,
      Math.sin(t34 * Math.PI) * 0.80
    );
    if (el.flare) el.flare.style.opacity = (flareAmt * 0.58).toFixed(3);

    // Act 1 Hero Overlay
    const heroA = 1 - smoothstep(0.035, 0.13, p);
    el.heroOverlay.classList.toggle('is-active', heroA > 0.01);
    el.heroOverlay.style.opacity = heroA.toFixed(3);
    el.heroOverlay.style.transform = rm ? 'none' : `translate3d(0, ${(-seg(p, 0, 0.13) * 26).toFixed(1)}px, 0)`;

    // Scene 1: Concert Piano Opening
    const s1Op = 1 - t12;
    setScene(el.scenes[0], s1Op, rm ? 1.0 : lerp(1.0, 1.11, t12), rm ? 0 : t12 * 4.5);
    if (s1Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0, 0.20);
      el.layers.s1Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(-drift * 18 - py * 5).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.06).toFixed(3)})`;
      el.layers.s1Title.style.transform = `translate3d(${(-px * 12).toFixed(1)}px, ${(-drift * 92 - py * 8).toFixed(1)}px, 0) scale(${(1 + drift * 0.07).toFixed(3)})`;
      el.layers.s1Title.style.opacity = (1 - smoothstep(0.05, 0.15, p)).toFixed(3);
      el.layers.s1Mid.style.transform = `translate3d(${(px * 16).toFixed(1)}px, ${(drift * 48 + py * 10).toFixed(1)}px, 0) scale(${(1.0 + drift * 0.10).toFixed(3)})`;
      el.layers.s1Near.style.transform = `translate3d(${(px * 26 + drift * 22).toFixed(1)}px, ${(drift * 64 + py * 14).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.10).toFixed(3)})`;
    }

    // Scene 2: Golden Piano Strings (Acts 2 & 3)
    const s2Op = t12 * (1 - t23);
    setScene(el.scenes[1], s2Op, rm ? 1.0 : lerp(1.10, 1.0, t12) + t23 * 0.10, rm ? 0 : (1 - t12) * 3.5 + t23 * 4.5);
    if (s2Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.12, 0.57);
      el.layers.s2Scene.style.transform = `translate3d(${(lerp(22, -22, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s2Near.style.transform = `translate3d(${(lerp(-34, 8, drift) + px * 22).toFixed(1)}px, ${(lerp(16, 44, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 3: Concert Keyboard (Act 4 Live Hands Practice)
    const s3Op = t23 * (1 - t34);
    setScene(el.scenes[2], s3Op, rm ? 1.0 : lerp(1.10, 1.0, t23) + t34 * 0.10, rm ? 0 : (1 - t23) * 3.5 + t34 * 4.5);
    if (s3Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.49, 0.74);
      el.layers.s3Scene.style.transform = `translate3d(${(lerp(-18, 16, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s3Mid.style.transform = `translate3d(${(lerp(-28, 16, drift) + px * 16).toFixed(1)}px, ${(lerp(22, 6, drift) + py * 9).toFixed(1)}px, 0)`;
      el.layers.s3Near.style.transform = `translate3d(${(lerp(-34, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(12, 38, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 4: Mahogany Desk (Act 5 Live Self-Drawing A4 Sheet)
    const s4Op = p < 0.852 ? t34 : 0;
    setScene(el.scenes[3], s4Op, rm ? 1.0 : lerp(1.10, 1.0, t34), rm ? 0 : (1 - t34) * 3.5);
    if (s4Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.66, 0.85);
      el.layers.s4Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(lerp(18, -18, drift) - py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s4Near.style.transform = `translate3d(${(lerp(28, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(-16, 22, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 5: Concert Hall Finale (Act 6)
    const s5Op = p >= 0.85 ? 1 : 0;
    setScene(el.scenes[4], s5Op, 1.0, 0);
    if (s5Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.85, 1.0);
      el.layers.s5Scene.style.transform = `translate3d(${(-px * 5).toFixed(1)}px, ${(-64 - drift * 12 - py * 4).toFixed(1)}px, 0) scale(${(1.06 - drift * 0.03).toFixed(3)})`;
      el.layers.s5Mid.style.transform = `translate3d(${(px * 12).toFixed(1)}px, ${(lerp(116, 94, drift) + py * 7).toFixed(1)}px, 0)`;
      el.layers.s5Near.style.transform = `translate3d(${(px * 18).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
    }

    // Velvet curtains parting cleanly onto Act 6 Finale
    if (p >= 0.81 && p < 0.895) {
      el.curtainWrap.classList.add('is-active');
      const openAmt = t45 <= 0.5 ? lerp(56, 0, smoothstep(0, 0.5, t45)) : lerp(0, 56, smoothstep(0.5, 1.0, t45));
      el.curtainL.style.transform = `translate3d(${(-openAmt).toFixed(2)}%, 0, 0)`;
      el.curtainR.style.transform = `translate3d(${openAmt.toFixed(2)}%, 0, 0)`;
    } else {
      el.curtainWrap.classList.remove('is-active');
    }

    // MP3 Glass Capsule Shell (Act 2: 0.14 -> 0.36, dissolves as its 16 bars leap into Falling Notes!)
    const mp3In = smoothstep(0.14, 0.22, p);
    const mp3Out = smoothstep(0.30, 0.36, p);
    const mp3Op = mp3In * (1 - mp3Out);
    el.objs.mp3.classList.toggle('is-active', mp3Op > 0.01);
    el.objs.mp3.style.opacity = mp3Op.toFixed(3);
    if (mp3Op > 0.01) {
      const txVw = narrow ? 0 : lerp(24, 22, mp3In) - mp3Out * 22;
      const tyVh = narrow ? 15 : lerp(6, 0, mp3In);
      const ry = rm ? -7 : lerp(-18, -5, mp3In) + mp3Out * 14 + px * 6;
      const rx = rm ? 2 : lerp(6, 1, mp3In) - py * 5;
      const sc = lerp(0.86, 1.0, mp3In) * lerp(1.0, 0.88, mp3Out);
      el.objs.mp3.style.transform = `translate3d(calc(-50% + ${txVw.toFixed(2)}vw), calc(-50% + ${tyVh.toFixed(2)}vh), 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    }

    // Finale 3D Titanium iPhone wakes up cleanly right as the A4 Sheet lands inside it!
    if (el.objs.finalePhone && p > 0.84) {
      const fIn = smoothstep(0.865, 0.935, p);
      const ry = rm ? -5 : lerp(-20, -5, fIn) + px * 6;
      const rx = rm ? 2 : lerp(8, 1, fIn) - py * 4;
      el.objs.finalePhone.style.opacity = fIn.toFixed(3);
      el.objs.finalePhone.style.transform = `rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${lerp(0.88, 1.0, fIn).toFixed(3)})`;
    }

    // Story copy beats (Acts 2..6)
    animateBeat('b2', smoothstep(0.16, 0.225, p), smoothstep(0.30, 0.34, p), rm);
    animateBeat('b3', smoothstep(0.35, 0.415, p), smoothstep(0.49, 0.525, p), rm);
    animateBeat('b4', smoothstep(0.53, 0.59, p), smoothstep(0.66, 0.695, p), rm);
    animateBeat('b5', smoothstep(0.695, 0.75, p), smoothstep(0.81, 0.845, p), rm);
    animateBeat('b6', smoothstep(0.875, 0.935, p), 0, rm);

    // Draw the 60fps continuous morph engine AFTER DOM layout updates so getBoundingClientRect() is pixel-exact!
    drawMorphCanvas(p, nowSec, px, py);
  }

  function updateTargetFromScroll() {
    if (paramP !== null) {
      targetP = paramP;
      return;
    }
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetP = clamp01(window.scrollY / maxScroll);
  }

  function warmDecodeOffscreen() {
    Array.from(document.querySelectorAll('#stage img, .iphone-frame img')).forEach((img) => {
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    });
  }

  function boot() {
    if (paramP !== null) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, maxScroll * paramP);
      currentP = paramP;
      targetP = paramP;
    }

    const beat0 = [el.layers.s1Scene, el.layers.s1Mid, el.layers.s1Near].filter(Boolean);
    const waitImg = (img) => new Promise((resolve) => {
      if (img.complete && img.naturalWidth > 0) return resolve();
      const done = () => {
        img.removeEventListener('load', done);
        img.removeEventListener('error', done);
        resolve();
      };
      img.addEventListener('load', done);
      img.addEventListener('error', done);
      setTimeout(done, 4500);
    });

    if (isScreenshot) {
      document.body.classList.add('is-screenshot');
      el.loader.style.display = 'none';
      render(currentP, 1.28);
      const visibleImgs = Array.from(document.querySelectorAll('#stage img, .finale-split.is-active img')).filter((img) => {
        const s = img.closest('.scene, .wipe-layer');
        return !s || s.classList.contains('is-active');
      });
      Promise.all([
        ...visibleImgs.map(waitImg),
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      ]).then(() => {
        render(currentP, 1.28);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          document.body.id = 'screenshot-ready';
        }));
      });
      return;
    }

    render(currentP, 0);
    Promise.all(beat0.map(waitImg)).then(() => {
      el.loader.classList.add('is-ready');
      setTimeout(warmDecodeOffscreen, 250);
    });

    window.addEventListener('scroll', updateTargetFromScroll, { passive: true });
    window.addEventListener('resize', () => render(currentP, performance.now() / 1000), { passive: true });

    let lastTime = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (reducedMotion()) {
        currentP = targetP;
        smoothPtrX = 0;
        smoothPtrY = 0;
      } else {
        const k = 1 - Math.exp(-9.0 * dt);
        currentP += (targetP - currentP) * k;
        smoothPtrX += (ptrX - smoothPtrX) * (1 - Math.exp(-6.5 * dt));
        smoothPtrY += (ptrY - smoothPtrY) * (1 - Math.exp(-6.5 * dt));
      }
      render(currentP, now / 1000);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  boot();
})();

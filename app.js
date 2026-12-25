(() => {
  const params = new URLSearchParams(window.location.search);
  const isScreenshot = params.get('screenshot') === '1';
  const forceReduced = params.get('reducedMotion') === '1';
  const paramP = params.has('p') ? Math.max(0, Math.min(1, parseFloat(params.get('p')) || 0)) : null;

  const mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mediaCoarse = window.matchMedia('(pointer: coarse)');
  const reducedMotion = () => forceReduced || mediaReduced.matches;
  const isMobileGPU = () => mediaCoarse.matches || window.innerWidth <= 980;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  // The practice act (p 0.44 → 0.54) holds five beats: it gets more of the scroll than its share of p,
  // so each beat has about a screen of scrolling (see #scroll-track height).
  const WARP_Q1 = 607 / 1740, WARP_Q2 = 1107 / 1740;
  const warpP = (q) => q < WARP_Q1 ? q / WARP_Q1 * 0.44
    : q < WARP_Q2 ? 0.44 + (q - WARP_Q1) / (WARP_Q2 - WARP_Q1) * 0.10
    : 0.54 + (q - WARP_Q2) / (1 - WARP_Q2) * 0.46;
  const unwarpP = (p) => p < 0.44 ? p / 0.44 * WARP_Q1
    : p < 0.54 ? WARP_Q1 + (p - 0.44) / 0.10 * (WARP_Q2 - WARP_Q1)
    : WARP_Q2 + (p - 0.54) / 0.46 * (1 - WARP_Q2);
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
    waitlistIntro: document.getElementById('waitlist-intro'),
    waitlistForm: document.getElementById('waitlist-form'),
    waitlistEmail: document.getElementById('waitlist-email'),
    waitlistError: document.getElementById('waitlist-error'),
    waitlistConfirmed: document.getElementById('waitlist-confirmed'),
    waitlistConfirmedMsg: document.getElementById('waitlist-confirmed-msg'),
    waitlistChangeEmail: document.getElementById('waitlist-change-email'),
    heroOverlay: document.getElementById('hero-overlay'),
    flare: document.getElementById('cinema-flare'),
    morphCanvas: document.getElementById('morph-canvas'),
    scenes: {
      s1: document.getElementById('scene-1'),
      s2: document.getElementById('scene-2'),
      s3: document.getElementById('scene-3'),
      s4: document.getElementById('scene-4'),
      s6: document.getElementById('scene-6'),
      s5: document.getElementById('scene-5'),
    },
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
      s6Frame: document.getElementById('s6-frame'),
      s6Scene: document.getElementById('s6-scene'),
      s6TeacherGroup: document.getElementById('s6-teacher-group'),
      s6Teacher: document.getElementById('s6-teacher'),
      s6Sheet: document.getElementById('s6-sheet'),
      s6Student: document.getElementById('s6-student'),
      s5Scene: document.getElementById('s5-scene'),
      s5Mid: document.getElementById('s5-mid'),
      s5Near: document.getElementById('s5-near'),
    },
    objs: {
      mp3: document.getElementById('obj-mp3'),
      launchLogoE: document.getElementById('launch-logo-e'),
      finaleWordTail: document.getElementById('finale-word-tail'),
      finaleTailChars: Array.from(document.querySelectorAll('.ft-char')),
      finaleRule: document.getElementById('finale-gold-rule'),
      finaleCopy: document.getElementById('finale-copy-block'),
    },
    beats: {
      b2: document.getElementById('beat-2'),
      b3: document.getElementById('beat-3'),
      b4: document.getElementById('beat-4'),
      b4b: document.getElementById('beat-4b'),
      b4c: document.getElementById('beat-4c'),
      b4d: document.getElementById('beat-4d'),
      b4e: document.getElementById('beat-4e'),
      b5: document.getElementById('beat-5'),
      b6: document.getElementById('beat-6'),
      b7: document.getElementById('beat-7'),
    },
  };

  // Split kinetic headings into masked word spans while preserving <em> gold italic accents!
  document.querySelectorAll('.kinetic-heading').forEach((h) => {
    let wi = 0;
    const pieces = [];
    h.childNodes.forEach((node) => {
      const isEm = node.nodeType === 1 && node.tagName === 'EM';
      const txt = (node.textContent || '').trim();
      if (!txt) return;
      txt.split(/\s+/).forEach((w) => {
        pieces.push(`<span class="k-mask"><span class="k-word${isEm ? ' is-em' : ''}" data-wi="${wi++}">${w}</span></span>`);
      });
    });
    h.innerHTML = pieces.join(' ');
  });

  const beatMeta = {};
  Object.entries(el.beats).forEach(([key, node]) => {
    if (!node) return;
    beatMeta[key] = {
      words: Array.from(node.querySelectorAll('.k-word')),
      bodies: Array.from(node.querySelectorAll('.kinetic-body')),
      chips: Array.from(node.querySelectorAll('.spec-item, .chip')),
      eyebrow: node.querySelector('.chapter-eyebrow'),
    };
  });

  // Bilingual sync
  function applyLang(lang) {
    const isEn = lang === 'en';
    document.body.classList.toggle('en', isEn);
    document.documentElement.lang = isEn ? 'en' : 'vi';
    if (el.langToggle) el.langToggle.textContent = isEn ? 'VI' : 'EN';
    localStorage.setItem('pg_lang', isEn ? 'en' : 'vi');
    if (typeof syncWaitlistUI === 'function') syncWaitlistUI();
  }
  applyLang(localStorage.getItem('pg_lang') === 'en' ? 'en' : 'vi');
  if (el.langToggle) {
    el.langToggle.addEventListener('click', () => {
      applyLang(document.body.classList.contains('en') ? 'vi' : 'en');
    });
  }

  // Minimal 5-section product navigation stops (Import, Practice, Sheets, Curriculum, Try Piano)
  const ACT_STOPS = [0.21, 0.452, 0.63, 0.78, 0.96];
  el.stepPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.act, 10) || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: maxScroll * unwarpP(ACT_STOPS[idx]),
        behavior: reducedMotion() ? 'auto' : 'smooth',
      });
    });
  });

  // How much of each showcase is on screen (0…1), eased toward the active one so they crossfade.
  const modeWeights = [1, 0, 0, 0, 0, 0];
  let lastModeTime = null;
  const easeModeWeights = (targets, t) => {
    const dt = lastModeTime === null ? 1 : Math.min(0.1, Math.max(0, t - lastModeTime));
    lastModeTime = t;
    const k = isScreenshot ? 1 : 1 - Math.exp(-dt * 6.5);
    for (let i = 0; i < modeWeights.length; i++) {
      modeWeights[i] += ((targets[i] || 0) - modeWeights[i]) * k;
      if (Math.abs(modeWeights[i] - (targets[i] || 0)) < 0.002) modeWeights[i] = targets[i] || 0;
    }
  };
  // Last drawn 3D hands, for the skeleton the hand-check showcase draws over them.
  const handRigs = { L: null, R: null };

  // Waitlist & App Store Dialog wiring (only shows "Added to waitlist" AFTER submitting a valid email)
  function syncWaitlistUI(forceEdit = false) {
    const savedEmail = forceEdit ? '' : (localStorage.getItem('etudia_waitlist_email') || '');
    const isEn = document.body.classList.contains('en');
    const hasEmail = Boolean(savedEmail);

    if (el.waitlistIntro) el.waitlistIntro.hidden = hasEmail;
    if (el.waitlistForm) el.waitlistForm.hidden = hasEmail;
    if (el.waitlistConfirmed) el.waitlistConfirmed.hidden = !hasEmail;

    if (el.waitlistConfirmedMsg && hasEmail) {
      el.waitlistConfirmedMsg.textContent = '';
      const strong = document.createElement('strong');
      strong.textContent = savedEmail;
      if (isEn) {
        el.waitlistConfirmedMsg.append('We have recorded ', strong, ' and will notify you as soon as Esprivo launches on the App Store.');
      } else {
        el.waitlistConfirmedMsg.append('Chúng tôi đã ghi nhận ', strong, ' và sẽ gửi thông báo ngay khi Esprivo chính thức lên App Store.');
      }
    }
    if (el.waitlistError) el.waitlistError.textContent = '';
  }
  syncWaitlistUI();

  const openDialog = () => {
    syncWaitlistUI();
    if (el.dialog && typeof el.dialog.showModal === 'function') el.dialog.showModal();
  };
  if (el.openTop) el.openTop.addEventListener('click', openDialog);
  if (el.openFinale) el.openFinale.addEventListener('click', openDialog);
  if (el.closeDialog) el.closeDialog.addEventListener('click', () => el.dialog.close());
  if (el.dialog) {
    el.dialog.addEventListener('click', (e) => {
      const rect = el.dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
        el.dialog.close();
      }
    });
  }
  if (el.waitlistChangeEmail) {
    el.waitlistChangeEmail.addEventListener('click', () => {
      const prev = localStorage.getItem('etudia_waitlist_email') || '';
      syncWaitlistUI(true);
      if (el.waitlistEmail) {
        el.waitlistEmail.value = prev;
        el.waitlistEmail.focus();
        el.waitlistEmail.select();
      }
    });
  }
  if (el.waitlistForm) {
    el.waitlistForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = (el.waitlistEmail ? el.waitlistEmail.value : '').trim();
      const isEn = document.body.classList.contains('en');
      if (!raw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        if (el.waitlistError) {
          el.waitlistError.textContent = isEn
            ? 'Please enter a valid email address.'
            : 'Vui lòng nhập địa chỉ email hợp lệ.';
        }
        if (el.waitlistEmail) el.waitlistEmail.focus();
        return;
      }
      localStorage.setItem('etudia_waitlist_email', raw);
      syncWaitlistUI();
    });
  }
  if (el.brandHome) {
    el.brandHome.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
  }

  // ==============================================================
  // Live WebAudio Concert Grand Mini-Piano in Act 7 Finale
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
      arpBtn.classList.add('is-playing');
      clearTimeout(arpBtn._playTimer);
      ['C4', 'E4', 'G4', 'B4', 'C5'].forEach((n, idx) => {
        setTimeout(() => {
          triggerPianoKey(pianoKeys.find((b) => b.dataset.note === n));
        }, idx * 145);
      });
      arpBtn._playTimer = setTimeout(() => arpBtn.classList.remove('is-playing'), 900);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (currentP < 0.88 || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const match = pianoKeys.find((b) => b.dataset.key === e.key.toLowerCase());
    if (match) triggerPianoKey(match);
  });

  // =========================================================================
  // UNIFIED 7-ACT 60FPS CONTINUOUS MORPH ENGINE ON #morph-canvas:
  // Act 1 (0.00-0.13): Acoustic Strings & Soundwaves
  // Act 2 (0.13-0.27): 16 MP3 Spectrum Bars inside Nocturne in C Card
  // Act 3 (0.27-0.41): 16 Bars Detach -> Exact Key-Locked Falling Piano Notes
  // Act 4 (0.41-0.55): Keyboard Glides Right + Live Articulated Hands + Chờ nốt
  // Act 5 (0.55-0.69): 16 Notes Arc Into Self-Drawing Ink A4 Sheet Music
  // Act 6 (0.69-0.83): A4 Sheet Glides Into Teacher's Hands -> Golden Light
  //                    Arcs Across Grand Piano Into Student's iPhone!
  // Act 7 (0.83-1.00): Camera Dollies Into Student's iPhone -> Esprivo 5-Key
  //                    Logo Zooms & Rotates -90° Out Into [E]SPRIVO Finale!
  // =========================================================================
  const morphCtx = el.morphCanvas ? el.morphCanvas.getContext('2d') : null;
  let cW = window.innerWidth;
  let cH = window.innerHeight;

  function resizeMorphCanvas() {
    if (!el.morphCanvas || !morphCtx) return;
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    const dpr = isMobileGPU()
      ? Math.min(window.devicePixelRatio || 1, 1.5)
      : Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(nextW * dpr);
    const targetH = Math.floor(nextH * dpr);
    if (el.morphCanvas.width === targetW && el.morphCanvas.height === targetH) {
      cW = nextW;
      cH = nextH;
      return;
    }
    cW = nextW;
    cH = nextH;
    el.morphCanvas.width = targetW;
    el.morphCanvas.height = targetH;
    morphCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeMorphCanvas();
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeMorphCanvas, isMobileGPU() ? 140 : 0);
  }, { passive: true });

  const WHITE_COUNT = 14;
  const KEY_NAMES = ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4'];

  const SIGNAL_NOTES = [
    { key: 0, hand: 'L', finger: '5', h: 0.23, phase: 0.02, barH: 0.44, sys: 0, col: 0, step: 3, beam: -1 },
    { key: 4, hand: 'L', finger: '1', h: 0.22, phase: 0.22, barH: 0.66, sys: 0, col: 2, step: 1, beam: -1 },
    { key: 2, hand: 'L', finger: '3', h: 0.21, phase: 0.42, barH: 0.54, sys: 0, col: 4, step: 2, beam: -1 },
    { key: 3, hand: 'L', finger: '2', h: 0.22, phase: 0.60, barH: 0.80, sys: 1, col: 0, step: 2, beam: -1 },
    { key: 1, hand: 'L', finger: '4', h: 0.20, phase: 0.78, barH: 0.60, sys: 1, col: 2, step: 3, beam: -1 },
    { key: 4, hand: 'L', finger: '1', h: 0.24, phase: 0.92, barH: 0.74, sys: 1, col: 4, step: 1, beam: -1 },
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

  // =========================================================================
  // PHOTOREALISTIC 3D ARTICULATED HAND RIG (Exact 1:1 port of Esprivo iOS HandGuideViews.swift!)
  // Uses the real 6-part sculpted 3D hand sprites pre-tinted in warm honey-amber (L) & glacier sky-blue (R),
  // composited into a single offscreen layer for seamless knuckle blending with zero double-alpha darkening.
  // =========================================================================
  const HAND_RIG = {
    palmSize: { w: 467, h: 516 },
    palmArchWidth: 244,
    palmPivotsNorm: [
      { x: 0.1370, y: 0.4031 }, // 1: thumb CMC/thenar
      { x: 0.3490, y: 0.1667 }, // 2: index MCP
      { x: 0.5396, y: 0.1202 }, // 3: middle MCP
      { x: 0.7109, y: 0.1434 }, // 4: ring MCP
      { x: 0.8715, y: 0.2093 }, // 5: pinky MCP
    ],
    fingers: [
      { key: 'f1', w: 112, h: 298, px: 0.5268, py: 0.8389, restLen: 224.56 },
      { key: 'f2', w: 105, h: 450, px: 0.5048, py: 0.9022, restLen: 393.04 },
      { key: 'f3', w: 106, h: 474, px: 0.5000, py: 0.9072, restLen: 417.02 },
      { key: 'f4', w: 97,  h: 433, px: 0.4639, py: 0.8984, restLen: 375.47 },
      { key: 'f5', w: 85,  h: 342, px: 0.3882, py: 0.8713, restLen: 283.38 },
    ],
    minRelDeg: [-60, -26, -13, -9, -6],
    maxRelDeg: [-8, 8, 13, 20, 34],
    restRelDeg: [-26, -6, 0, 6, 16],
    minLenFactor: [0.84, 0.78, 0.76, 0.78, 0.80],
    maxLenFactor: [1.04, 1.03, 1.03, 1.03, 1.04],
    whiteRatios: [0.84, 0.72, 0.68, 0.70, 0.76],
  };

  const handSprites = { l: {}, r: {} };
  const handSpritePromises = [];
  ['l', 'r'].forEach((sideKey) => {
    ['palm', 'f1', 'f2', 'f3', 'f4', 'f5'].forEach((part) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = `assets/hands/hand-${part}-${sideKey}.webp`;
      handSprites[sideKey][part] = img;
      handSpritePromises.push(
        new Promise((res) => {
          if (img.complete && img.naturalWidth > 0) return res();
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
        })
      );
    });
  });

  const handOffCanvas = document.createElement('canvas');
  const handOffCtx = handOffCanvas.getContext('2d');

  function drawArticulatedHand(ctx, opts) {
    const { isRight, wfLeft, kw, ky, kbH, stageH, alpha, slideY, struckWhite, activeKeys } = opts;
    if (alpha <= 0.01) return;

    const sideKey = isRight ? 'r' : 'l';
    const sprites = handSprites[sideKey];
    const palmImg = sprites.palm;
    if (!palmImg || !palmImg.complete || palmImg.naturalWidth === 0) return;

    const side = isRight ? 1 : -1;
    // Finger 1..5 mapped to white keys (Right: C4..G4 [7..11], Left: G3..C3 [4..0])
    const keyIndices = isRight ? [7, 8, 9, 10, 11] : [4, 3, 2, 1, 0];

    const targetTips = [];
    const pressStates = [];
    for (let i = 0; i < 5; i++) {
      const kIdx = keyIndices[i];
      const pressed = struckWhite.has(kIdx) || activeKeys.has(kIdx);
      const pressDip = pressed ? Math.min(3.5, kw * 0.10) : 0;
      targetTips.push({
        x: wfLeft + (kIdx + 0.5) * kw,
        y: ky + kbH * HAND_RIG.whiteRatios[i] + slideY + pressDip,
      });
      pressStates.push(pressed ? 1 : 0);
    }

    const xs = targetTips.map((pt) => pt.x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const spanAll = maxX - minX;
    const splayOpen = clamp01((spanAll - kw * 4.2) / (kw * 4.0));
    const knuckleSpan = kw * (2.96 + 0.42 * splayOpen);
    const rawScale = knuckleSpan / HAND_RIG.palmArchWidth;
    const maxBoneScale = (kbH * 0.64) / HAND_RIG.fingers[2].restLen;
    const boneScale = Math.min(rawScale, maxBoneScale);
    const squat = Math.min(1.0, boneScale / Math.max(0.001, rawScale));

    const effectiveStage = stageH || kbH * 0.72;
    const bottomMargin = Math.min(6.0, effectiveStage * 0.10);
    const availPalmBelow = Math.max(36.0, effectiveStage - bottomMargin);
    const maxPalmScaleY = availPalmBelow / (HAND_RIG.palmSize.h * 0.86);

    const scaleX = rawScale * (0.74 + 0.24 * squat);
    const scaleY = Math.min(rawScale * 0.64, Math.max(rawScale * 0.48, maxPalmScaleY));
    const widthScaleBase = Math.min(scaleX, Math.max(boneScale * 1.12, scaleX * 0.78));

    const palmDrawW = HAND_RIG.palmSize.w * scaleX;
    const palmDrawH = HAND_RIG.palmSize.h * scaleY;

    const spanMidX = (minX + maxX) * 0.5;
    const activeIndices = [];
    for (let i = 0; i < 5; i++) if (pressStates[i] > 0) activeIndices.push(i);
    let anchorX = spanMidX;
    if (activeIndices.length) {
      const actMid = activeIndices.reduce((s, idx) => s + targetTips[idx].x, 0) / activeIndices.length;
      anchorX = spanMidX + (actMid - spanMidX) * 0.18;
    }

    const knuckleDrop = Math.min(kw * 0.14, Math.max(1.5, kbH * 0.025));
    const midKnuckleY = ky + kbH + slideY + knuckleDrop;

    let palmAngle = 0;
    if (activeIndices.length === 1) {
      const fDx = (targetTips[activeIndices[0]].x - anchorX) / Math.max(1, kw);
      palmAngle = Math.max(-0.16, Math.min(0.16, fDx * 0.042));
    }

    const midPn = HAND_RIG.palmPivotsNorm[2];
    const midLx = (midPn.x - 0.5) * palmDrawW * side;
    const midLy = (midPn.y - 0.5) * palmDrawH;
    let palmCenter = {
      x: anchorX - (midLx * Math.cos(palmAngle) - midLy * Math.sin(palmAngle)),
      y: midKnuckleY - (midLx * Math.sin(palmAngle) + midLy * Math.cos(palmAngle)),
    };

    function solveHand(center) {
      const cA = Math.cos(palmAngle);
      const sA = Math.sin(palmAngle);
      const solved = [];
      for (let idx = 0; idx < 5; idx++) {
        const spec = HAND_RIG.fingers[idx];
        const pn = HAND_RIG.palmPivotsNorm[idx];
        const lx = (pn.x - 0.5) * palmDrawW * side;
        const ly = (pn.y - 0.5) * palmDrawH;
        const pivot = {
          x: center.x + lx * cA - ly * sA,
          y: center.y + lx * sA + ly * cA,
        };
        const tip = targetTips[idx];
        const dx = tip.x - pivot.x;
        const dy = tip.y - pivot.y;
        const dist = Math.hypot(dx, dy);
        const rawWorldAngle = Math.atan2(dx, -dy);
        const relDeg = ((rawWorldAngle - palmAngle) * side * 180) / Math.PI;
        const clampedDeg = Math.max(HAND_RIG.minRelDeg[idx], Math.min(HAND_RIG.maxRelDeg[idx], relDeg));
        const worldAngle = palmAngle + side * ((clampedDeg * Math.PI) / 180);

        const effBone = Math.hypot(Math.sin(worldAngle) * scaleX, Math.cos(worldAngle) * boneScale);
        const rawLenFactor = dist / Math.max(1, spec.restLen * effBone);
        const lenFactor = Math.max(HAND_RIG.minLenFactor[idx], Math.min(HAND_RIG.maxLenFactor[idx], rawLenFactor));
        const lenScale = effBone * lenFactor;
        const widthScale = widthScaleBase * (0.94 + 0.06 * clamp01((lenFactor - 0.80) / 0.24));
        const boneLen = spec.restLen * lenScale;
        solved.push({
          pivot,
          worldAngle,
          widthScale,
          lenScale,
          renderedTip: {
            x: pivot.x + Math.sin(worldAngle) * boneLen,
            y: pivot.y - Math.cos(worldAngle) * boneLen,
          },
        });
      }
      return { palmCenter: center, fingers: solved };
    }

    let sol = solveHand(palmCenter);
    if (activeIndices.length) {
      let sumDx = 0;
      let sumDy = 0;
      for (const idx of activeIndices) {
        sumDx += targetTips[idx].x - sol.fingers[idx].renderedTip.x;
        sumDy += targetTips[idx].y - sol.fingers[idx].renderedTip.y;
      }
      const avgDx = sumDx / activeIndices.length;
      const avgDy = sumDy / activeIndices.length;
      const pullX = Math.max(-kw * 1.4, Math.min(kw * 1.4, avgDx * 0.78));
      const pullY = Math.max(-kbH * 0.14, Math.min(kw * 0.36, avgDy * 0.72));
      palmCenter = { x: palmCenter.x + pullX, y: palmCenter.y + pullY };
      sol = solveHand(palmCenter);
    }

    const rgbAccent = isRight ? [92, 211, 255] : [255, 200, 100];

    // 1. Soft additive key-glow directly UNDER active fingertips on the keys
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let idx = 0; idx < 5; idx++) {
      if (!pressStates[idx]) continue;
      const tip = sol.fingers[idx].renderedTip;
      const r = kw * 1.15;
      const g = ctx.createRadialGradient(tip.x, tip.y, 1, tip.x, tip.y, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.56).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(${rgbAccent[0]}, ${rgbAccent[1]}, ${rgbAccent[2]}, ${(alpha * 0.34).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Composite all 6 photorealistic 3D hand parts onto ONE offscreen buffer so joints blend with zero seam darkening!
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const boxPad = Math.max(44, kw * 1.6);
    const boxLeft = Math.floor(Math.min(minX, sol.palmCenter.x - palmDrawW * 0.55) - boxPad);
    const boxRight = Math.ceil(Math.max(maxX, sol.palmCenter.x + palmDrawW * 0.55) + boxPad);
    const boxTop = Math.floor(ky + slideY - 12);
    const boxBot = Math.ceil(Math.max(ky + slideY + kbH + effectiveStage, sol.palmCenter.y + palmDrawH * 0.58) + 16);
    const boxW = Math.max(64, boxRight - boxLeft);
    const boxH = Math.max(64, boxBot - boxTop);
    const needW = Math.max(64, Math.ceil(boxW * dpr));
    const needH = Math.max(64, Math.ceil(boxH * dpr));
    if (handOffCanvas.width < needW || handOffCanvas.height < needH) {
      handOffCanvas.width = Math.max(handOffCanvas.width, needW);
      handOffCanvas.height = Math.max(handOffCanvas.height, needH);
    }

    handOffCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    handOffCtx.clearRect(0, 0, boxW, boxH);
    handOffCtx.save();
    handOffCtx.translate(-boxLeft, -boxTop);

    // Draw sculpted 3D palm
    handOffCtx.save();
    handOffCtx.translate(sol.palmCenter.x, sol.palmCenter.y);
    handOffCtx.rotate(palmAngle);
    if (side < 0) handOffCtx.scale(-1, 1);
    handOffCtx.drawImage(palmImg, -palmDrawW * 0.5, -palmDrawH * 0.5, palmDrawW, palmDrawH);
    handOffCtx.restore();

    // Draw all 5 rigid photorealistic 3D fingers pivoting smoothly from their exact knuckle sockets
    for (let idx = 0; idx < 5; idx++) {
      const spec = HAND_RIG.fingers[idx];
      const fImg = sprites[spec.key];
      if (!fImg || !fImg.complete || fImg.naturalWidth === 0) continue;
      const sf = sol.fingers[idx];
      const drawW = spec.w * sf.widthScale;
      const drawH = spec.h * sf.lenScale;
      handOffCtx.save();
      handOffCtx.translate(sf.pivot.x, sf.pivot.y);
      handOffCtx.rotate(sf.worldAngle);
      if (side < 0) handOffCtx.scale(-1, 1);
      handOffCtx.drawImage(fImg, -spec.px * drawW, -spec.py * drawH, drawW, drawH);
      handOffCtx.restore();
    }
    handOffCtx.restore();

    // Blit unified frosted 3D hand onto main canvas with soft studio drop shadow
    // Soft studio shadow: a gradient under the palm. A canvas shadowBlur over the whole hand image
    // cost a full blur pass for each hand on every frame.
    ctx.save();
    const shR = palmDrawW * 0.62;
    const shY = sol.palmCenter.y + Math.max(2.5, kw * 0.14) + palmDrawH * 0.08;
    const sh = ctx.createRadialGradient(sol.palmCenter.x, shY, shR * 0.15, sol.palmCenter.x, shY, shR);
    sh.addColorStop(0, `rgba(0, 0, 0, ${(alpha * 0.34).toFixed(3)})`);
    sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sh;
    ctx.fillRect(sol.palmCenter.x - shR, shY - shR, shR * 2, shR * 2);
    ctx.globalAlpha = alpha * 0.84;
    ctx.drawImage(handOffCanvas, 0, 0, boxW * dpr, boxH * dpr, boxLeft, boxTop, boxW, boxH);
    ctx.restore();

    // 3. Crisp fingertip halo + numeral disc (1–5) anchored right on each actual 3D fingertip
    ctx.save();
    for (let idx = 0; idx < 5; idx++) {
      const tip = sol.fingers[idx].renderedTip;
      const pressed = pressStates[idx] > 0;
      const r = Math.min(8.4, Math.max(6.2, kw * 0.28));

      if (pressed) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const auraR = kw * 0.54;
        const ag = ctx.createRadialGradient(tip.x, tip.y, 1, tip.x, tip.y, auraR);
        ag.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.76).toFixed(3)})`);
        ag.addColorStop(0.5, `rgba(${rgbAccent[0]}, ${rgbAccent[1]}, ${rgbAccent[2]}, ${(alpha * 0.30).toFixed(3)})`);
        ag.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, auraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const badgeColor = isRight ? 'rgb(14, 96, 188)' : 'rgb(188, 96, 14)';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pressed
        ? `rgba(255, 255, 255, ${(alpha * 0.96).toFixed(3)})`
        : isRight
          ? `rgba(14, 96, 188, ${(alpha * 0.78).toFixed(3)})`
          : `rgba(188, 96, 14, ${(alpha * 0.78).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = pressed ? badgeColor : `rgba(255, 255, 255, ${(alpha * 0.88).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = pressed ? badgeColor : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.font = `800 ${Math.round(r * 1.24)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), tip.x, tip.y + 0.5);
    }
    ctx.restore();
    return {
      palmCenter: sol.palmCenter, palmAngle, palmDrawH, isRight,
      fingers: sol.fingers.map((f) => ({ pivot: f.pivot, tip: f.renderedTip })),
    };
  }

  // Helper: Draw a calligraphic Grand Staff curly brace (authentic Henle/Urtext engraving)
  function drawGrandStaffBrace(ctx, x, yTop, yBot, scale, alpha) {
    const h = yBot - yTop;
    const midY = (yTop + yBot) * 0.5;
    const w = 9.5 * scale;
    ctx.save();
    ctx.fillStyle = `rgba(26, 30, 38, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, yTop);
    ctx.bezierCurveTo(x - w * 0.85, yTop + h * 0.14, x + w * 0.55, midY - h * 0.14, x - w * 0.85, midY);
    ctx.bezierCurveTo(x + w * 0.55, midY + h * 0.14, x - w * 0.85, yBot - h * 0.14, x + w * 0.25, yBot);
    ctx.bezierCurveTo(x - w * 0.45, yBot - h * 0.16, x + w * 0.82, midY + h * 0.12, x - w * 0.52, midY);
    ctx.bezierCurveTo(x + w * 0.82, midY - h * 0.12, x - w * 0.45, yTop + h * 0.16, x + w * 0.25, yTop);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Helper: Draw clean engraved Treble (G) Clef & Bass (F) Clef using crisp vector paths (no font fallback bugs!)
  function drawTrebleClef(ctx, x, yStaffTop, sp, alpha) {
    ctx.save();
    ctx.strokeStyle = `rgba(24, 28, 36, ${alpha.toFixed(3)})`;
    ctx.fillStyle = `rgba(24, 28, 36, ${alpha.toFixed(3)})`;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const gLine = yStaffTop + sp * 3;
    ctx.lineWidth = Math.max(1.0, sp * 0.22);
    ctx.beginPath();
    // Spiral around G-line -> sweep down to bottom hook -> tall S-loop up above staff -> descending stem
    ctx.moveTo(x + sp * 0.28, gLine + sp * 0.42);
    ctx.bezierCurveTo(x - sp * 0.72, gLine + sp * 0.20, x - sp * 0.55, gLine - sp * 1.15, x + sp * 0.45, gLine - sp * 0.78);
    ctx.bezierCurveTo(x + sp * 1.20, gLine - sp * 0.42, x + sp * 1.05, gLine + sp * 1.10, x - sp * 0.10, gLine + sp * 1.12);
    ctx.bezierCurveTo(x - sp * 1.15, gLine + sp * 1.10, x - sp * 1.10, yStaffTop + sp * 0.65, x + sp * 0.28, yStaffTop - sp * 0.38);
    ctx.bezierCurveTo(x + sp * 0.86, yStaffTop - sp * 0.92, x + sp * 0.68, yStaffTop - sp * 1.82, x + sp * 0.12, yStaffTop - sp * 1.88);
    ctx.bezierCurveTo(x - sp * 0.42, yStaffTop - sp * 1.82, x - sp * 0.22, yStaffTop - sp * 0.55, x + sp * 0.18, yStaffTop + sp * 4.95);
    ctx.bezierCurveTo(x + sp * 0.28, yStaffTop + sp * 5.65, x - sp * 0.42, yStaffTop + sp * 5.85, x - sp * 0.62, yStaffTop + sp * 5.30);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - sp * 0.58, yStaffTop + sp * 5.26, sp * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBassClef(ctx, x, yStaffTop, sp, alpha) {
    ctx.save();
    ctx.strokeStyle = `rgba(24, 28, 36, ${alpha.toFixed(3)})`;
    ctx.fillStyle = `rgba(24, 28, 36, ${alpha.toFixed(3)})`;
    ctx.lineCap = 'round';
    const fLine = yStaffTop + sp;
    ctx.beginPath();
    ctx.arc(x - sp * 0.36, fLine + sp * 0.12, sp * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, sp * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - sp * 0.42, fLine);
    ctx.bezierCurveTo(x - sp * 0.45, yStaffTop - sp * 0.12, x + sp * 0.82, yStaffTop - sp * 0.18, x + sp * 0.86, yStaffTop + sp * 1.05);
    ctx.bezierCurveTo(x + sp * 0.90, yStaffTop + sp * 2.25, x + sp * 0.12, yStaffTop + sp * 3.10, x - sp * 0.68, yStaffTop + sp * 3.45);
    ctx.stroke();
    // Two F-line dots
    ctx.beginPath();
    ctx.arc(x + sp * 1.38, yStaffTop + sp * 0.55, sp * 0.18, 0, Math.PI * 2);
    ctx.arc(x + sp * 1.38, yStaffTop + sp * 1.55, sp * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Preload teacher's foreground gripping hands (11 KB) so they wrap OVER the unfolding A4 booklet on #morph-canvas!
  const teacherHandsImg = new Image();
  teacherHandsImg.decoding = 'async';
  teacherHandsImg.src = 'assets/layers/s6-teacher-hands-fg.webp';
  handSpritePromises.push(
    new Promise((res) => {
      if (teacherHandsImg.complete && teacherHandsImg.naturalWidth > 0) return res();
      teacherHandsImg.addEventListener('load', res, { once: true });
      teacherHandsImg.addEventListener('error', res, { once: true });
    })
  );

  // Compute exact viewport screen coords of (u, v) on the 16:9 room plate OR live transparent actor cutouts!
  function getStudioPoint(u, v) {
    const ar = 16 / 9;
    const frameW = Math.max(cW * 1.10, cH * 1.10 * ar);
    const frameH = frameW / ar;
    return {
      x: (cW - frameW) * 0.5 + frameW * u,
      y: (cH - frameH) * 0.5 + frameH * v,
    };
  }

  function getActorPoint(imgEl, u, v, fallbackU, fallbackV) {
    if (imgEl) {
      const r = imgEl.getBoundingClientRect();
      if (r.width > 24 && r.height > 24) {
        return { x: r.left + r.width * u, y: r.top + r.height * v };
      }
    }
    return getStudioPoint(fallbackU, fallbackV);
  }

  function getTeacherBookletTarget() {
    const grp = el.layers.s6TeacherGroup || el.layers.s6Teacher;
    const r = grp ? grp.getBoundingClientRect() : null;
    if (r && r.width > 40 && r.height > 40) {
      return {
        rect: r,
        cx: r.left + r.width * 0.7891,
        cy: r.top + r.height * 0.3646,
        bookW: r.width * 0.3619,
        bookH: r.height * 0.2293,
        rot: 0.0226,
        skewX: -0.1406,
      };
    }
    const fallback = getStudioPoint(0.38, 0.52);
    const fw = cW * 0.16;
    return { rect: null, cx: fallback.x, cy: fallback.y, bookW: fw, bookH: fw * 0.70, rot: 0.0226, skewX: -0.1406 };
  }

  function getTeacherEmitPt() {
    return getActorPoint(el.layers.s6TeacherGroup || el.layers.s6Teacher, 0.875, 0.362, 0.410, 0.515);
  }

  function getStudentPhonePt() {
    return getActorPoint(el.layers.s6Student, 0.2086, 0.4214, 0.705, 0.595);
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

    // Shared Luxury Vinyl Disc & Frameless Soundwave Anchor (Act 1 coiling -> Act 2 spinning vinyl -> Act 3 falling notes)
    const discR = narrow
      ? Math.min(100, Math.max(72, Math.min(cW * 0.175, cH * 0.118)))
      : Math.min(144, Math.max(106, Math.min(cW * 0.106, cH * 0.172)));
    const discCx = (narrow ? cW * 0.50 : cW * 0.715) - px * (narrow ? 6 : 11);
    const discCy = (narrow ? Math.max(cH * 0.525, 396) : cH * 0.405) - py * (narrow ? 4 : 8);
    const spinAngle = (isScreenshot ? 0.52 : t * 0.88) + p * 9.5;

    // 1. ACT 1 -> ACT 2 (0.00 -> 0.185): Acoustic Soundwave Rings + 5 Golden Melody Strings Physically Coiling Into Vinyl Grooves!
    const act1RingAlpha = 1 - smoothstep(0.06, 0.145, p);
    if (act1RingAlpha > 0.01) {
      const originX = cW * 0.5 - px * 10;
      const originY = cH * 0.64 - py * 8;
      for (let i = 0; i < 4; i++) {
        const ringPhase = (t * 0.34 + i * 0.25) % 1;
        const radius = lerp(48, Math.min(cW, cH) * 0.44, ringPhase);
        const a = act1RingAlpha * (1 - ringPhase) * 0.36;
        morphCtx.beginPath();
        morphCtx.ellipse(originX, originY, radius * 1.35, radius * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
        morphCtx.strokeStyle = i % 2 === 0
          ? `rgba(240, 194, 96, ${a.toFixed(3)})`
          : `rgba(110, 218, 255, ${(a * 0.75).toFixed(3)})`;
        morphCtx.lineWidth = 1.6;
        morphCtx.stroke();
      }
    }

    const coilRibbonAlpha = 1 - smoothstep(0.145, 0.188, p);
    if (coilRibbonAlpha > 0.01) {
      const coilT = easeInOutCubic(smoothstep(0.045, 0.155, p));
      for (let s = 0; s < 5; s++) {
        const baseY = cH * (0.48 + s * 0.032);
        const leftX = cW * 0.10;
        const rightX = cW * 0.90;
        const amp = (1 - coilT * 0.72) * (10 + s * 3.5) * Math.sin(t * (2.6 + s * 0.45) + s);
        const grooveR = discR * (0.47 + s * 0.118);
        const arcSpan = Math.PI * (2.05 + s * 0.06);
        const angOffset = spinAngle + s * 0.85;

        morphCtx.beginPath();
        const steps = 48;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const env = Math.sin(u * Math.PI);
          const lx = lerp(leftX, rightX, u);
          const ly = baseY + Math.sin(u * Math.PI * (3 + s) + t * 3.2) * amp * env;

          const theta = angOffset + (u - 0.5) * arcSpan;
          const spiralR = grooveR * (1 + (1 - coilT) * 0.25 * (u - 0.5));
          const cxPt = discCx + Math.cos(theta) * spiralR;
          const cyPt = discCy + Math.sin(theta) * spiralR;

          const xPt = lerp(lx, cxPt, coilT);
          const yPt = lerp(ly, cyPt, coilT);
          if (k === 0) morphCtx.moveTo(xPt, yPt);
          else morphCtx.lineTo(xPt, yPt);
        }
        morphCtx.strokeStyle = s === 2
          ? `rgba(248, 218, 142, ${(coilRibbonAlpha * lerp(0.58, 0.84, coilT)).toFixed(3)})`
          : s % 2 === 1
            ? `rgba(116, 224, 255, ${(coilRibbonAlpha * lerp(0.28, 0.54, coilT)).toFixed(3)})`
            : `rgba(224, 173, 72, ${(coilRibbonAlpha * lerp(0.32, 0.62, coilT)).toFixed(3)})`;
        morphCtx.lineWidth = s === 2 ? 2.0 : 1.25;
        morphCtx.stroke();

        // Luminous melody spark riding the coiling string into the vinyl grooves
        if (coilT > 0.08) {
          const su = ((isScreenshot ? 0.58 : t * 0.55) + s * 0.19) % 1;
          const sTheta = angOffset + (su - 0.5) * arcSpan;
          const sxPt = lerp(lerp(leftX, rightX, su), discCx + Math.cos(sTheta) * grooveR, coilT);
          const syPt = lerp(baseY, discCy + Math.sin(sTheta) * grooveR, coilT);
          morphCtx.beginPath();
          morphCtx.arc(sxPt, syPt, 2.8, 0, Math.PI * 2);
          morphCtx.fillStyle = `rgba(255, 240, 198, ${(coilRibbonAlpha * coilT * 0.92).toFixed(3)})`;
          morphCtx.fill();
        }
      }
    }

    // 2. ACTS 2 -> 6 CONTINUOUS METAMORPHOSIS (p = 0.10 -> 0.78)
    // Coiled Vinyl Record + Glowing Stylus -> Frameless 16-Bar Soundwave Sculpture -> Key-Locked Falling Notes -> Live 3D Hands -> Ink A4 Sheet -> Teacher's Left Page!
    if (p >= 0.10 && p <= 0.78) {
      const discIn = easeOutCubic(smoothstep(0.105, 0.165, p));
      const discOut = smoothstep(0.24, 0.30, p);
      const discAlpha = discIn * (1 - discOut);
      const mp3In = smoothstep(0.12, 0.15, p);
      const waveBloom = easeOutCubic(smoothstep(0.12, 0.17, p));
      const lineGrow = easeOutCubic(smoothstep(0.145, 0.208, p));
      const captionFade = smoothstep(0.165, 0.208, p);
      const toNotes = smoothstep(0.24, 0.32, p);       // Act 2 -> Act 3
      const toPractice = smoothstep(0.39, 0.47, p);    // Act 3 -> Act 4
      const toSheet = smoothstep(0.54, 0.62, p);       // Act 4 -> Act 5
      const toTeacher = smoothstep(0.655, 0.745, p);   // Act 5 -> Act 6 (Sheet lands pixel-exact onto teacher's left page!)
      const masterAlpha = mp3In * (1 - smoothstep(0.71, 0.76, p));

      // Frameless soundwave row directly beneath the spinning vinyl record
      const mp3Cx = discCx;
      const mp3Cy = discCy + discR + (narrow ? 66 : 86);
      const mp3W = narrow ? Math.min(310, cW * 0.80) : Math.min(388, cW * 0.295);
      const mp3H = narrow ? 62 : 84;

      // Exact diamond stylus contact point on the spinning vinyl groove (shared with sequential bar emission!)
      const curDiscR = discR * lerp(0.84, 1.0, discIn) * lerp(1.0, 0.86, discOut);
      const discLiftY = lerp(18, 0, discIn) - discOut * 22;
      const stylusPt = {
        x: discCx + curDiscR * 0.66,
        y: discCy + curDiscR * 0.28 + discLiftY,
      };

      // Draw Luxury Spinning Vinyl Record + Glowing Studio Tonearm + Stylus-to-Soundwave Filament (Act 2)
      if (discAlpha > 0.01) {
        const isEn = document.body.classList.contains('en');
        const vCx = discCx;
        const vCy = discCy + discLiftY;
        const vStylus = stylusPt;

        morphCtx.save();

        // Warm concert halo glowing behind the vinyl
        const backHalo = morphCtx.createRadialGradient(vCx, vCy, curDiscR * 0.35, vCx, vCy, curDiscR * 1.55);
        backHalo.addColorStop(0, `rgba(224, 173, 72, ${(discAlpha * 0.22).toFixed(3)})`);
        backHalo.addColorStop(0.55, `rgba(92, 211, 255, ${(discAlpha * 0.08).toFixed(3)})`);
        backHalo.addColorStop(1, 'rgba(0,0,0,0)');
        morphCtx.fillStyle = backHalo;
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, curDiscR * 1.55, 0, Math.PI * 2);
        morphCtx.fill();

        // Deep obsidian lacquer vinyl body with soft studio drop shadow
        morphCtx.save();
        morphCtx.shadowColor = `rgba(0, 0, 0, ${(discAlpha * 0.72).toFixed(3)})`;
        morphCtx.shadowBlur = 42;
        morphCtx.shadowOffsetY = 18;
        const bodyGrad = morphCtx.createRadialGradient(vCx - curDiscR * 0.18, vCy - curDiscR * 0.22, curDiscR * 0.06, vCx, vCy, curDiscR);
        bodyGrad.addColorStop(0, `rgba(34, 39, 52, ${(discAlpha * 0.98).toFixed(3)})`);
        bodyGrad.addColorStop(0.45, `rgba(14, 17, 25, ${(discAlpha * 0.99).toFixed(3)})`);
        bodyGrad.addColorStop(0.86, `rgba(9, 12, 19, ${(discAlpha * 0.99).toFixed(3)})`);
        bodyGrad.addColorStop(1, `rgba(24, 28, 39, ${(discAlpha * 0.98).toFixed(3)})`);
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, curDiscR, 0, Math.PI * 2);
        morphCtx.fillStyle = bodyGrad;
        morphCtx.fill();
        morphCtx.restore();

        // Rotating anisotropic satin specular light cones (makes it unmistakably real glossy vinyl!)
        morphCtx.save();
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, curDiscR - 1, 0, Math.PI * 2);
        morphCtx.clip();
        const sheenAngle = -0.62 + Math.sin(spinAngle * 0.45) * 0.14;
        [sheenAngle, sheenAngle + Math.PI].forEach((ang, idx) => {
          morphCtx.save();
          morphCtx.translate(vCx, vCy);
          morphCtx.rotate(ang);
          const coneGrad = morphCtx.createLinearGradient(0, -curDiscR * 0.42, 0, curDiscR * 0.42);
          coneGrad.addColorStop(0, 'rgba(255, 240, 200, 0)');
          coneGrad.addColorStop(0.45, idx === 0
            ? `rgba(248, 224, 168, ${(discAlpha * 0.14).toFixed(3)})`
            : `rgba(130, 220, 255, ${(discAlpha * 0.10).toFixed(3)})`);
          coneGrad.addColorStop(0.55, idx === 0
            ? `rgba(255, 246, 222, ${(discAlpha * 0.18).toFixed(3)})`
            : `rgba(160, 232, 255, ${(discAlpha * 0.12).toFixed(3)})`);
          coneGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
          morphCtx.beginPath();
          morphCtx.moveTo(0, 0);
          morphCtx.arc(0, 0, curDiscR, -0.34, 0.34);
          morphCtx.closePath();
          morphCtx.fillStyle = coneGrad;
          morphCtx.fill();
          morphCtx.restore();
        });

        // 16 ultra-fine concentric micro-grooves catching champagne & glacier highlights
        for (let g = 0; g < 16; g++) {
          const gr = curDiscR * (0.43 + g * 0.033);
          const isAccent = g === 4 || g === 9 || g === 13;
          morphCtx.beginPath();
          morphCtx.arc(vCx, vCy, gr, 0, Math.PI * 2);
          morphCtx.strokeStyle = isAccent
            ? `rgba(236, 190, 102, ${(discAlpha * 0.24).toFixed(3)})`
            : `rgba(245, 239, 228, ${(discAlpha * (0.055 + (g % 3) * 0.02)).toFixed(3)})`;
          morphCtx.lineWidth = isAccent ? 1.05 : 0.7;
          morphCtx.stroke();
        }
        // Subtle rotating golden groove glint arcs (makes vinyl rotation visibly alive!)
        for (let a = 0; a < 3; a++) {
          const ar = curDiscR * (0.56 + a * 0.14);
          const aStart = spinAngle + a * 2.1;
          morphCtx.beginPath();
          morphCtx.arc(vCx, vCy, ar, aStart, aStart + 0.65);
          morphCtx.strokeStyle = a === 1
            ? `rgba(116, 224, 255, ${(discAlpha * 0.42).toFixed(3)})`
            : `rgba(246, 212, 134, ${(discAlpha * 0.48).toFixed(3)})`;
          morphCtx.lineWidth = 1.4;
          morphCtx.stroke();
        }
        morphCtx.restore();

        // Outer champagne bevel rim
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, curDiscR, 0, Math.PI * 2);
        morphCtx.strokeStyle = `rgba(238, 194, 108, ${(discAlpha * 0.42).toFixed(3)})`;
        morphCtx.lineWidth = 1.5;
        morphCtx.stroke();

        // Sculpted Brushed-Gold & Obsidian Center Label
        const labelR = curDiscR * 0.37;
        const lblGrad = morphCtx.createRadialGradient(vCx - labelR * 0.25, vCy - labelR * 0.25, 2, vCx, vCy, labelR);
        lblGrad.addColorStop(0, `rgba(232, 182, 86, ${(discAlpha * 0.96).toFixed(3)})`);
        lblGrad.addColorStop(0.52, `rgba(164, 114, 38, ${(discAlpha * 0.96).toFixed(3)})`);
        lblGrad.addColorStop(0.86, `rgba(38, 28, 18, ${(discAlpha * 0.98).toFixed(3)})`);
        lblGrad.addColorStop(1, `rgba(16, 18, 26, ${(discAlpha * 0.98).toFixed(3)})`);
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, labelR, 0, Math.PI * 2);
        morphCtx.fillStyle = lblGrad;
        morphCtx.fill();
        morphCtx.strokeStyle = `rgba(255, 232, 178, ${(discAlpha * 0.65).toFixed(3)})`;
        morphCtx.lineWidth = 1.2;
        morphCtx.stroke();

        // Dark inner ring for crisp label legibility
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, labelR * 0.84, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(12, 15, 23, ${(discAlpha * 0.88).toFixed(3)})`;
        morphCtx.fill();
        morphCtx.strokeStyle = `rgba(224, 173, 72, ${(discAlpha * 0.45).toFixed(3)})`;
        morphCtx.lineWidth = 0.8;
        morphCtx.stroke();

        // Label typography + brass center spindle
        morphCtx.textAlign = 'center';
        morphCtx.textBaseline = 'middle';
        morphCtx.fillStyle = `rgba(245, 214, 146, ${(discAlpha * 0.95).toFixed(3)})`;
        morphCtx.font = `700 ${Math.max(7, Math.round(curDiscR * 0.068))}px "Plus Jakarta Sans", sans-serif`;
        morphCtx.fillText('ESPRIVO', vCx, vCy - labelR * 0.42);
        morphCtx.fillStyle = `rgba(252, 248, 240, ${discAlpha.toFixed(3)})`;
        morphCtx.font = `600 ${Math.max(9, Math.round(curDiscR * 0.095))}px "Cormorant Garamond", Georgia, serif`;
        morphCtx.fillText('Nocturne', vCx, vCy + labelR * 0.36);

        // Gleaming brass spindle hole
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, Math.max(4, curDiscR * 0.042), 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(246, 214, 138, ${discAlpha.toFixed(3)})`;
        morphCtx.fill();
        morphCtx.beginPath();
        morphCtx.arc(vCx, vCy, Math.max(2, curDiscR * 0.02), 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(10, 13, 20, ${discAlpha.toFixed(3)})`;
        morphCtx.fill();

        // Articulated Golden Studio Tonearm pivoting onto the groove
        const armSwing = (1 - discIn) * 0.32 + discOut * 0.36;
        const pivotX = vCx + curDiscR * 0.96;
        const pivotY = vCy - curDiscR * 0.70;
        const elbowX = vCx + curDiscR * (0.90 + armSwing * 0.25);
        const elbowY = vCy + curDiscR * (0.04 - armSwing * 0.28);
        const tipX = lerp(vStylus.x, vCx + curDiscR * 1.15, armSwing);
        const tipY = lerp(vStylus.y, vCy - curDiscR * 0.02, armSwing);

        // Gimbal pivot base
        morphCtx.beginPath();
        morphCtx.arc(pivotX, pivotY, curDiscR * 0.125, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(18, 22, 32, ${(discAlpha * 0.95).toFixed(3)})`;
        morphCtx.fill();
        morphCtx.strokeStyle = `rgba(236, 190, 102, ${(discAlpha * 0.72).toFixed(3)})`;
        morphCtx.lineWidth = 1.6;
        morphCtx.stroke();
        morphCtx.beginPath();
        morphCtx.arc(pivotX, pivotY, curDiscR * 0.048, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(248, 218, 148, ${discAlpha.toFixed(3)})`;
        morphCtx.fill();

        // Brushed-gold arm tube
        morphCtx.save();
        morphCtx.strokeStyle = `rgba(244, 208, 132, ${(discAlpha * 0.92).toFixed(3)})`;
        morphCtx.lineWidth = Math.max(2.6, curDiscR * 0.028);
        morphCtx.lineCap = 'round';
        morphCtx.lineJoin = 'round';
        morphCtx.shadowColor = `rgba(0, 0, 0, ${(discAlpha * 0.55).toFixed(3)})`;
        morphCtx.shadowBlur = 10;
        morphCtx.beginPath();
        morphCtx.moveTo(pivotX, pivotY);
        morphCtx.quadraticCurveTo(elbowX, elbowY, tipX, tipY);
        morphCtx.stroke();
        morphCtx.restore();

        // Stylus diamond contact spark & micro-ripple when engaged on the groove
        const engaged = clamp01(1 - armSwing * 2.5) * discAlpha;
        if (engaged > 0.05) {
          const sparkR = 14 + Math.sin(t * 7) * 3;
          const spGrad = morphCtx.createRadialGradient(vStylus.x, vStylus.y, 1, vStylus.x, vStylus.y, sparkR);
          spGrad.addColorStop(0, `rgba(255, 250, 232, ${engaged.toFixed(3)})`);
          spGrad.addColorStop(0.42, `rgba(246, 202, 102, ${(engaged * 0.68).toFixed(3)})`);
          spGrad.addColorStop(1, 'rgba(0,0,0,0)');
          morphCtx.fillStyle = spGrad;
          morphCtx.beginPath();
          morphCtx.arc(vStylus.x, vStylus.y, sparkR, 0, Math.PI * 2);
          morphCtx.fill();

          // Silky golden-cyan sound filament flowing FROM the diamond stylus DOWN into the 16 soundwave bars!
          const beamAlpha = engaged * waveBloom * (1 - smoothstep(0.23, 0.275, p));
          if (beamAlpha > 0.02) {
            const beamGrad = morphCtx.createLinearGradient(vStylus.x, vStylus.y, mp3Cx, mp3Cy);
            beamGrad.addColorStop(0, `rgba(255, 224, 146, ${(beamAlpha * 0.85).toFixed(3)})`);
            beamGrad.addColorStop(0.55, `rgba(116, 224, 255, ${(beamAlpha * 0.58).toFixed(3)})`);
            beamGrad.addColorStop(1, `rgba(224, 173, 72, ${(beamAlpha * 0.22).toFixed(3)})`);
            morphCtx.strokeStyle = beamGrad;
            morphCtx.lineWidth = 1.8;
            morphCtx.beginPath();
            morphCtx.moveTo(vStylus.x, vStylus.y);
            morphCtx.bezierCurveTo(
              vStylus.x + 28, (vStylus.y + mp3Cy) * 0.5,
              mp3Cx + mp3W * 0.22, mp3Cy - mp3H * 0.72,
              mp3Cx, mp3Cy
            );
            morphCtx.stroke();

            // 3 luminous signal motes riding from the vinyl stylus into the soundwave
            for (let m = 0; m < 3; m++) {
              const u = ((isScreenshot ? 0.25 : t * 0.75) + m / 3) % 1;
              const inv = 1 - u;
              const bx = inv * inv * inv * vStylus.x
                + 3 * inv * inv * u * (vStylus.x + 28)
                + 3 * inv * u * u * (mp3Cx + mp3W * 0.22)
                + u * u * u * mp3Cx;
              const by = inv * inv * inv * vStylus.y
                + 3 * inv * inv * u * ((vStylus.y + mp3Cy) * 0.5)
                + 3 * inv * u * u * (mp3Cy - mp3H * 0.72)
                + u * u * u * mp3Cy;
              morphCtx.beginPath();
              morphCtx.arc(bx, by, 2.6, 0, Math.PI * 2);
              morphCtx.fillStyle = `rgba(255, 246, 218, ${(beamAlpha * Math.sin(u * Math.PI)).toFixed(3)})`;
              morphCtx.fill();
            }

            // Razor-thin glossy piano-lid horizon line expands smoothly left-to-right as the 16 bars line up!
            const baseLineY = mp3Cy + mp3H * 0.52;
            const lineLeft = mp3Cx - mp3W * 0.56;
            const lineRight = lerp(lineLeft, mp3Cx + mp3W * 0.56, lineGrow);
            if (lineGrow > 0.02) {
              const lineGrad = morphCtx.createLinearGradient(lineLeft, baseLineY, mp3Cx + mp3W * 0.56, baseLineY);
              lineGrad.addColorStop(0, 'rgba(224, 173, 72, 0)');
              lineGrad.addColorStop(0.25, `rgba(246, 206, 120, ${(beamAlpha * 0.55).toFixed(3)})`);
              lineGrad.addColorStop(0.75, `rgba(110, 218, 255, ${(beamAlpha * 0.55).toFixed(3)})`);
              lineGrad.addColorStop(1, 'rgba(110, 218, 255, 0)');
              morphCtx.strokeStyle = lineGrad;
              morphCtx.lineWidth = 1.1;
              morphCtx.beginPath();
              morphCtx.moveTo(lineLeft, baseLineY);
              morphCtx.lineTo(lineRight, baseLineY);
              morphCtx.stroke();
            }

            if (captionFade > 0.02) {
              morphCtx.fillStyle = `rgba(238, 232, 220, ${(beamAlpha * captionFade * 0.84).toFixed(3)})`;
              morphCtx.font = '600 11px "Plus Jakarta Sans", sans-serif';
              morphCtx.textAlign = 'center';
              morphCtx.textBaseline = 'middle';
              morphCtx.fillText(
                isEn ? 'Nocturne in C  ·  MP3 / WAV / MIDI  ·  AI Two-Hand Split' : 'Nocturne in C  ·  MP3 / WAV / MIDI  ·  Tách hai tay AI',
                mp3Cx,
                baseLineY + 22
              );
            }
          }
        }

        // Dissolving golden stardust halo when transitioning from Vinyl -> Falling Notes
        if (discOut > 0.05) {
          morphCtx.beginPath();
          morphCtx.arc(vCx, vCy, curDiscR * (1 + discOut * 0.45), 0, Math.PI * 2);
          morphCtx.strokeStyle = `rgba(245, 212, 134, ${(discAlpha * discOut * 0.7).toFixed(3)})`;
          morphCtx.lineWidth = 1.6;
          morphCtx.stroke();
        }

        morphCtx.restore();
      }

      if (masterAlpha > 0.005) {

        // Continuous Living Piano Console (Glides Left [Act 3] -> Right [Act 4])
        const glideP = easeInOutCubic(toPractice);
        // Which practice beat is on: 0 Wait Mode (arcs + score), 1 sections, 3 hand check, 4 iPhone Duo, 5 two devices.
        const activeMode = p < 0.458 ? 0 : p < 0.475 ? 1 : p < 0.492 ? 3 : p < 0.509 ? 4 : 5;
        const modeTargets = activeMode === 0 ? [1, 0, 1] : [];
        if (activeMode !== 0) modeTargets[activeMode] = 1;
        easeModeWeights(glideP > 0.2 ? modeTargets : [1, 0, 1], t);
        // The console is an iPhone 17 screen, grows into iPhone Duo's inner display, then splits in two.
        const duoT = Math.min(1, modeWeights[4] + modeWeights[5]);
        const splitT = modeWeights[5];
        const leftX3 = narrow ? cW * 0.06 : cW * 0.055;
        const w3 = narrow ? cW * 0.88 : Math.min(540, cW * 0.425);
        const leftX4o = narrow ? cW * 0.06 : cW * 0.495;
        const w4o = narrow ? cW * 0.88 : Math.min(585, cW * 0.455);
        // Act 3 console (glideP = 0), as before.
        const wfTop3 = narrow ? Math.max(cH * 0.48, 378) : cH * 0.16;
        const kbH3 = narrow ? Math.min(82, Math.max(66, cH * 0.095)) : 100;
        const palm3 = 18;
        const wfKbY3 = narrow ? Math.min(cH - kbH3 - palm3 - 14, Math.max(wfTop3 + 150, cH * 0.73)) : cH * 0.74;
        // Act 4: the console is a device. An iPhone 17 held sideways, iPhone Duo's inner display stood
        // half open, or two iPhones of the same size: the notes on one, the keyboard on the other.
        const PAD_TOP = 48, GAP = narrow ? 18 : 26;
        const centerX = leftX4o + w4o / 2;
        const areaTop = narrow ? Math.max(cH * 0.48, 378) - PAD_TOP : cH * 0.11;
        const areaBot = narrow ? cH - 10 : cH * 0.93;
        const areaH = areaBot - areaTop;
        const phone = { w: narrow ? cW * 0.88 : Math.min(700, cW * 0.48) };
        phone.h = Math.min(areaH, phone.w * (narrow ? 0.62 : 0.47));
        const duo = { w: narrow ? cW * 0.88 : Math.min(w4o, areaH * 0.8) };
        duo.h = Math.min(areaH, duo.w / 0.8);
        const twin = { w: narrow ? cW * 0.84 : Math.min(640, cW * 0.44) };
        twin.h = Math.min((areaH - GAP) / 2, twin.w * (narrow ? 0.56 : 0.46));
        const wPhone = Math.max(0, 1 - modeWeights[4] - modeWeights[5]);
        const wDuoL = modeWeights[4], wTwinL = modeWeights[5];
        const mix = (a, b, c) => wPhone * a + wDuoL * b + wTwinL * c;
        const w4 = mix(phone.w, duo.w, twin.w);
        // The hand check shows the whole hand and wrist in the camera's view: the frame grows to fit them.
        const handRoom = modeWeights[3] * (narrow ? 70 : 96);
        const totalH = mix(phone.h, duo.h, twin.h * 2 + GAP) + handRoom;
        const frameTop4 = areaTop + (areaH - totalH) / 2;
        // On iPhone Duo the fold is across the middle: the keys fill the lower half, as in the app.
        const duoPalm = narrow ? 56 : 82;
        // Keys about a third of the phone's height, like the practice screen held sideways.
        const kbH4 = mix(phone.h * 0.33, Math.max(70, duo.h * 0.5 - duoPalm), twin.h * 0.4);
        const palm4 = mix(narrow ? 38 : 50, duoPalm, twin.h * 0.6 - 8) + handRoom;
        // one device: keys at the bottom above the hands; two: lane fills the top phone, keys start the bottom one
        const laneBot1 = frameTop4 + totalH - palm4 - kbH4;
        const laneBot2 = frameTop4 + twin.h - 10;
        const keysTop2 = frameTop4 + twin.h + GAP + 8;
        const laneBot4 = lerp(laneBot1, laneBot2, wTwinL);
        const keysOff4 = Math.max(0, lerp(laneBot1, keysTop2, wTwinL) - laneBot4);
        const leftX4 = centerX - w4 / 2;
        const wfLeft = lerp(leftX3, leftX4, glideP) - px * (10 * (1 - toSheet));
        const wfW = lerp(w3, w4, glideP);
        const wfTop = lerp(wfTop3, frameTop4 + PAD_TOP, glideP);
        const kbH = lerp(kbH3, kbH4, glideP);
        const palmStageH = lerp(palm3, palm4, glideP);
        const wfKbY = lerp(wfKbY3, laneBot4, glideP);
        const keysOffG = keysOff4 * glideP;
        const wfLaneH = Math.max(120, wfKbY - wfTop);
        const kw = wfW / WHITE_COUNT;

        // Determine active visual showcase mode inside Act 4 (auto-cycles 1 row per scroll stop or user dot click!)
        // Exact key-locked falling notes (visibly slows down when A-B Loop 75% Tempo mode is active!)
        const tempoScale = (glideP > 0.4 && activeMode === 1) ? 0.52 : 1.0;
        const flowOffset = (p - 0.30) * 3.1 * tempoScale + (isScreenshot ? 0.18 : t * 0.15 * tempoScale);
        const struckWhite = new Map();
        const activeHandKeys = new Set();
        const activeChordNames = [];
        const notePositions = SIGNAL_NOTES.map((n) => {
          const flow = ((flowOffset + n.phase) % 1 + 1) % 1;
          const rawBot = wfTop + flow * (wfLaneH + 62);
          const tW = kw * 0.76;
          const tX = wfLeft + (n.key + 0.5) * kw - tW * 0.5;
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
          return { tX, tY, tW, tH, visH };
        });

        // Draw Living Piano Console + Chờ nốt HUD + Articulated Hands (Acts 3 & 4)
        const kbAlpha = smoothstep(0.26, 0.33, p) * (1 - smoothstep(0.53, 0.59, p));
        let drawShowcases345 = () => {};
        {
          // ---- Showcases 3–5: hand check, iPhone Duo, two devices. Drawn above the falling notes
          // (called from the foreground overlays) and crossfaded by modeWeights. ----
          drawShowcases345 = (ky, laneTop) => {
          const consolePadTop = lerp(14, 48, glideP);
          const consolePadBot = palmStageH;
          const isEnS = document.body.classList.contains('en');
          const showA = kbAlpha * smoothstep(0.42, 0.46, p);
          const conL = wfLeft - 12, conT = laneTop - consolePadTop, conW = wfW + 24;
          const conH = (ky - laneTop) + kbH + consolePadTop + consolePadBot + keysOffG;
          // Captions in the page's own voice: a short hairline and spaced mono capitals, like the
          // chapter eyebrows, over a soft shade instead of an outlined badge.
          const pill = (text, x, y, color, a, align = 'center') => {
            morphCtx.save();
            morphCtx.font = '500 10.5px "JetBrains Mono", ui-monospace, monospace';
            if ('letterSpacing' in morphCtx) morphCtx.letterSpacing = '1.6px';
            const label = text.toLocaleUpperCase('vi');
            const tw = morphCtx.measureText(label).width;
            const rule = 18, gap = 10;
            const w = rule + gap + tw;
            const left = align === 'center' ? x - w / 2 : x;
            const shade = morphCtx.createRadialGradient(left + w / 2, y, 4, left + w / 2, y, w * 0.7);
            shade.addColorStop(0, `rgba(6, 9, 15, ${(a * 0.72).toFixed(3)})`);
            shade.addColorStop(1, 'rgba(6, 9, 15, 0)');
            morphCtx.fillStyle = shade;
            morphCtx.fillRect(left - 30, y - 22, w + 60, 44);
            morphCtx.fillStyle = `rgba(${color}, ${(a * 0.9).toFixed(3)})`;
            morphCtx.fillRect(left, y - 0.5, rule, 1);
            morphCtx.fillStyle = `rgba(245, 239, 228, ${(a * 0.94).toFixed(3)})`;
            morphCtx.textAlign = 'left';
            morphCtx.textBaseline = 'middle';
            morphCtx.fillText(label, left + rule + gap, y + 0.5);
            morphCtx.restore();
          };
          const GREEN = '62, 224, 158', ROSE = '255, 96, 128', GOLD = '245, 214, 142', SKY = '110, 218, 255';

          const keysOff = keysOffG;
          const kyK = ky + keysOff;

          // 3 · Hand check: a camera frame around the console and the hand-pose skeleton over the
          // two 3D hands on the keys. The right wrist sags and recovers every 4 s (red, then green).
          const wHand = modeWeights[3] * showA;
          if (wHand > 0.01) {
            morphCtx.save();
            // dim the notes, not the hands
            morphCtx.fillStyle = `rgba(5, 8, 14, ${(wHand * 0.5).toFixed(3)})`;
            morphCtx.fillRect(wfLeft, laneTop, wfW, ky - laneTop);
            const vfL = conL + 14, vfT = conT + 14, vfR = conL + conW - 14, vfB = conT + conH - 14, c = 22;
            morphCtx.strokeStyle = `rgba(245, 239, 228, ${(wHand * 0.8).toFixed(3)})`;
            morphCtx.lineWidth = 2;
            morphCtx.lineCap = 'round';
            [[vfL, vfT, 1, 1], [vfR, vfT, -1, 1], [vfL, vfB, 1, -1], [vfR, vfB, -1, -1]].forEach(([x, y, sx, sy]) => {
              morphCtx.beginPath();
              morphCtx.moveTo(x, y + sy * c); morphCtx.lineTo(x, y); morphCtx.lineTo(x + sx * c, y);
              morphCtx.stroke();
            });
            morphCtx.beginPath();
            morphCtx.arc(vfR - 12, vfB - 12, 3.5 + (isScreenshot ? 0 : Math.sin(t * 4) * 0.8), 0, Math.PI * 2);
            morphCtx.fillStyle = `rgba(${ROSE}, ${wHand.toFixed(3)})`;
            morphCtx.fill();

            const cyc = (t % 4) / 4;
            const sag = isScreenshot ? 1 : smoothstep(0.12, 0.3, cyc) * (1 - smoothstep(0.6, 0.78, cyc));
            const bone = (a, b, color, w) => {
              morphCtx.strokeStyle = `rgba(0, 0, 0, ${(wHand * 0.5).toFixed(3)})`;
              morphCtx.lineWidth = w + 3;
              morphCtx.beginPath(); morphCtx.moveTo(a.x, a.y); morphCtx.lineTo(b.x, b.y); morphCtx.stroke();
              morphCtx.strokeStyle = `rgba(${color}, ${wHand.toFixed(3)})`;
              morphCtx.lineWidth = w;
              morphCtx.beginPath(); morphCtx.moveTo(a.x, a.y); morphCtx.lineTo(b.x, b.y); morphCtx.stroke();
            };
            const dot = (q, r, color) => {
              morphCtx.beginPath(); morphCtx.arc(q.x, q.y, r + 1.4, 0, Math.PI * 2);
              morphCtx.fillStyle = `rgba(0, 0, 0, ${(wHand * 0.45).toFixed(3)})`; morphCtx.fill();
              morphCtx.beginPath(); morphCtx.arc(q.x, q.y, r, 0, Math.PI * 2);
              morphCtx.fillStyle = `rgba(${color}, ${wHand.toFixed(3)})`; morphCtx.fill();
            };
            let warnAt = null;
            [handRigs.L, handRigs.R].forEach((rig) => {
              if (!rig) return;
              const sagHere = rig.isRight ? sag : 0;
              const wristCol = sagHere > 0.4 ? ROSE : GREEN;
              // the wrist: below the palm along its axis, lower while it sags
              const drop = rig.palmDrawH * (0.42 + sagHere * 0.22);
              const wrist = {
                x: rig.palmCenter.x - Math.sin(rig.palmAngle) * drop,
                y: Math.min(vfB - 8, rig.palmCenter.y + Math.cos(rig.palmAngle) * drop),
              };
              rig.fingers.forEach((f, i) => {
                // a middle joint part way along each finger, as the app's skeleton has
                const mid = { x: lerp(f.pivot.x, f.tip.x, 0.55), y: lerp(f.pivot.y, f.tip.y, 0.55) };
                bone(wrist, f.pivot, wristCol, 2.6);
                bone(f.pivot, mid, i === 0 ? '255, 255, 255' : GREEN, 3);
                bone(mid, f.tip, i === 0 ? '255, 255, 255' : GREEN, 3);
                dot(f.pivot, 2.6, '255, 255, 255');
                dot(mid, 2.6, '255, 255, 255');
              });
              dot(wrist, 5.5, wristCol);
              if (sagHere > 0.4) warnAt = wrist;
            });
            if (warnAt) {
              pill(isEnS ? 'Wrist low' : 'Cổ tay thấp', warnAt.x, Math.min(warnAt.y + 22, vfB - 18), ROSE, wHand);
            }
            const good = !warnAt;
            pill(isEnS ? (good ? 'Wrist level  ·  fingers curved' : 'Right wrist sagging  ·  lift it level') : (good ? 'Cổ tay ngang  ·  ngón cong' : 'Cổ tay phải võng  ·  nâng lên ngang'),
                 conL + conW / 2, laneTop + (ky - laneTop) * 0.5, good ? GREEN : ROSE, wHand);
            morphCtx.restore();
          }

          // 4 · iPhone Duo: the fold across the inner display between notes and keys, the upright
          // half shaded as it leans back, and a small side view of the phone stood half open.
          const wDuo = modeWeights[4] * showA * (1 - splitT);
          if (wDuo > 0.01) {
            morphCtx.save();
            const foldY = ky - 2;
            const lean = morphCtx.createLinearGradient(0, conT, 0, foldY);
            lean.addColorStop(0, `rgba(0, 0, 0, ${(wDuo * 0.3).toFixed(3)})`);
            lean.addColorStop(1, 'rgba(0, 0, 0, 0)');
            morphCtx.fillStyle = lean;
            morphCtx.fillRect(wfLeft, laneTop, wfW, foldY - laneTop);
            const band = morphCtx.createLinearGradient(0, foldY - 12, 0, foldY + 12);
            band.addColorStop(0, 'rgba(0,0,0,0)');
            band.addColorStop(0.5, `rgba(0, 0, 0, ${(wDuo * 0.6).toFixed(3)})`);
            band.addColorStop(1, 'rgba(0,0,0,0)');
            morphCtx.fillStyle = band;
            morphCtx.fillRect(conL, foldY - 12, conW, 24);
            const gx = conL + (isScreenshot ? 0.5 : (t * 0.35) % 1) * conW;
            const glint = morphCtx.createLinearGradient(gx - 70, 0, gx + 70, 0);
            glint.addColorStop(0, 'rgba(255,255,255,0)');
            glint.addColorStop(0.5, `rgba(${GOLD}, ${(wDuo * 0.85).toFixed(3)})`);
            glint.addColorStop(1, 'rgba(255,255,255,0)');
            morphCtx.fillStyle = glint;
            morphCtx.fillRect(conL, foldY - 1, conW, 2);
            // side view, drawn in hairlines like the page's diagrams
            const sx = conL + 44, sy = foldY - 22;
            const open = (isScreenshot ? 110 : 110 + Math.sin(t * 1.3) * 10) * Math.PI / 180;
            const shadeS = morphCtx.createRadialGradient(sx + 30, sy - 16, 4, sx + 30, sy - 16, 80);
            shadeS.addColorStop(0, `rgba(6, 9, 15, ${(wDuo * 0.7).toFixed(3)})`);
            shadeS.addColorStop(1, 'rgba(6, 9, 15, 0)');
            morphCtx.fillStyle = shadeS;
            morphCtx.fillRect(sx - 50, sy - 90, 200, 120);
            morphCtx.lineCap = 'round';
            morphCtx.strokeStyle = `rgba(245, 239, 228, ${(wDuo * 0.9).toFixed(3)})`;
            morphCtx.lineWidth = 1.6;
            morphCtx.beginPath();
            morphCtx.moveTo(sx + 44, sy); morphCtx.lineTo(sx, sy);
            morphCtx.lineTo(sx + Math.cos(open) * 44, sy - Math.sin(open) * 44);
            morphCtx.stroke();
            // the angle, as a dotted gold arc
            morphCtx.setLineDash([2, 3]);
            morphCtx.strokeStyle = `rgba(${GOLD}, ${(wDuo * 0.9).toFixed(3)})`;
            morphCtx.beginPath(); morphCtx.arc(sx, sy, 16, -open, 0); morphCtx.stroke();
            morphCtx.setLineDash([]);
            morphCtx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
            morphCtx.fillStyle = `rgba(${GOLD}, ${wDuo.toFixed(3)})`;
            morphCtx.textAlign = 'left'; morphCtx.textBaseline = 'middle';
            morphCtx.fillText(`${Math.round(open * 180 / Math.PI)}°`, sx + 50, sy - 8);
            pill(isEnS ? 'Notes on the stand  ·  keys on the table' : 'Nốt rơi phía trên  ·  phím nằm trên bàn',
                 conL + conW / 2, conT + 44, SKY, wDuo);
            morphCtx.restore();
          }

          // 5 · Two devices: the keyboard is now its own phone (the frame splits it off); each key
          // pressed there sends a light up to the notes, through a link badge in the gap.
          const wTwo = modeWeights[5] * showA;
          if (wTwo > 0.01) {
            morphCtx.save();
            for (let i = 0; i < 3; i++) {
              const ph = isScreenshot ? 0.25 + i * 0.25 : ((t * 0.7 + i / 3) % 1);
              const keyIdx = [3, 7, 10][i];
              const x = wfLeft + (keyIdx + 0.5) * kw;
              const y0 = kyK + kbH * 0.45, y1 = laneTop + (ky - laneTop) * 0.55;
              const y = lerp(y0, y1, easeInOutCubic(ph));
              const a = wTwo * Math.sin(ph * Math.PI);
              const g = morphCtx.createRadialGradient(x, y, 0, x, y, 16);
              g.addColorStop(0, `rgba(${GREEN}, ${a.toFixed(3)})`);
              g.addColorStop(1, 'rgba(62,224,158,0)');
              morphCtx.fillStyle = g;
              morphCtx.fillRect(x - 16, y - 16, 32, 32);
            }
            // between the two phones: a dotted gold hairline and what links them
            const by = ky + keysOff / 2 + 1;
            morphCtx.setLineDash([2, 4]);
            morphCtx.strokeStyle = `rgba(${GOLD}, ${(wTwo * 0.8).toFixed(3)})`;
            morphCtx.lineWidth = 1;
            morphCtx.lineDashOffset = isScreenshot ? 0 : -t * 14;
            morphCtx.beginPath(); morphCtx.moveTo(conL + 24, by); morphCtx.lineTo(conL + conW - 24, by); morphCtx.stroke();
            morphCtx.setLineDash([]);
            morphCtx.font = '500 9.5px "JetBrains Mono", ui-monospace, monospace';
            if ('letterSpacing' in morphCtx) morphCtx.letterSpacing = '1.6px';
            const linkText = (isEnS ? 'Wi-Fi · Bluetooth' : 'Wi-Fi · Bluetooth').toUpperCase();
            const ltw = morphCtx.measureText(linkText).width;
            morphCtx.fillStyle = `rgba(7, 10, 17, ${wTwo.toFixed(3)})`;
            morphCtx.fillRect(conL + conW / 2 - ltw / 2 - 12, by - 8, ltw + 24, 16);
            morphCtx.fillStyle = `rgba(${GOLD}, ${wTwo.toFixed(3)})`;
            morphCtx.textAlign = 'center'; morphCtx.textBaseline = 'middle';
            morphCtx.fillText(linkText, conL + conW / 2, by + 0.5);
            if ('letterSpacing' in morphCtx) morphCtx.letterSpacing = '0px';
            pill(isEnS ? 'Phone 1: notes  ·  Phone 2: keyboard' : 'Máy 1: nốt rơi  ·  Máy 2: phím đàn',
                 conL + conW / 2, conT + 44, GREEN, wTwo);
            morphCtx.restore();
          }
          };
        }
        if (kbAlpha > 0.01) {
          const enterSlide = lerp(38, 0, smoothstep(0.26, 0.34, p));
          const exitSlide = lerp(0, 44, smoothstep(0.53, 0.60, p));
          const ky = wfKbY + enterSlide + exitSlide;
          const laneTop = wfTop + enterSlide * 0.4 + exitSlide * 0.4;
          const consolePadTop = lerp(14, 48, glideP);
          const consolePadBot = palmStageH;

          // The device: an iPhone 17 screen, iPhone Duo's inner display, then two phones
          // (notes above, keyboard below) as the keys slide away.
          const keysOff = keysOffG;
          const frameL = wfLeft - 12, frameW = wfW + 24, frameT = laneTop - consolePadTop;
          const frameB = ky + kbH + consolePadBot + keysOff;
          const radius = lerp(24, lerp(34, 28, duoT), glideP);
          const frameStroke = lerpRgb([224, 173, 72], [196, 204, 220], glideP * 0.8, kbAlpha * lerp(0.34, 0.6, glideP));
          const shells = splitT > 0.01
            ? [[frameT, ky + 10], [ky + keysOff - 8, frameB]]
            : [[frameT, frameB]];
          shells.forEach(([top, bottom]) => {
            roundRectPath(morphCtx, frameL, top, frameW, bottom - top, radius);
            morphCtx.fillStyle = `rgba(9, 13, 21, ${(kbAlpha * 0.86).toFixed(3)})`;
            morphCtx.fill();
            morphCtx.strokeStyle = frameStroke;
            morphCtx.lineWidth = lerp(1.3, 2.2, glideP);
            morphCtx.stroke();
          });

          // Act 4 Bilingual Chờ nốt HUD
          const hudA = smoothstep(0.41, 0.47, p) * kbAlpha;
          if (hudA > 0.02) {
            const barY = laneTop - 38;
            const pulseR = 4.5 + Math.sin(t * 5) * 1.2;
            morphCtx.beginPath();
            morphCtx.arc(wfLeft + 10, barY + 13, pulseR, 0, Math.PI * 2);
            morphCtx.fillStyle = `rgba(62, 224, 158, ${hudA.toFixed(3)})`;
            morphCtx.fill();

            for (let b = 0; b < 7; b++) {
              const bh = 5 + Math.abs(Math.sin(t * 4.5 + b * 0.85)) * 13;
              morphCtx.fillStyle = b % 2 === 0
                ? `rgba(92, 211, 255, ${(hudA * 0.9).toFixed(3)})`
                : `rgba(224, 173, 72, ${(hudA * 0.9).toFixed(3)})`;
              roundRectPath(morphCtx, wfLeft + 24 + b * 5.5, barY + 13 - bh * 0.5, 3, bh, 1.5);
              morphCtx.fill();
            }

      // Live progress & accuracy badge right inside Act 4 Practice Console (top right)
      const isEn = document.body.classList.contains('en');
      // On a phone-width console there is room for two chord names and the percentage only.
      const roomy = wfW > 420;
      const chordText = activeChordNames.length ? `${activeChordNames.slice(0, roomy ? 3 : 2).join(' · ')}  ✓` : 'C4 · E4 · G4  ✓';
      morphCtx.fillStyle = `rgba(245, 239, 228, ${hudA.toFixed(3)})`;
      morphCtx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      morphCtx.textAlign = 'left';
      morphCtx.textBaseline = 'middle';
      morphCtx.fillText(`${isEn ? 'Wait Mode' : 'Chờ nốt'}  ·  ${chordText}`, wfLeft + 70, barY + 13);

      // Animated mini emerald accuracy ring + percentage (96% · 12p)
      const ringCx = wfLeft + wfW - (roomy ? 118 : 46);
      const ringCy = barY + 13;
      morphCtx.beginPath();
      morphCtx.arc(ringCx, ringCy, 7.5, 0, Math.PI * 2);
      morphCtx.strokeStyle = `rgba(245, 239, 228, ${(hudA * 0.16).toFixed(3)})`;
      morphCtx.lineWidth = 2.2;
      morphCtx.stroke();
      morphCtx.beginPath();
      morphCtx.arc(ringCx, ringCy, 7.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * 0.96 * hudA);
      morphCtx.strokeStyle = `rgba(62, 224, 158, ${hudA.toFixed(3)})`;
      morphCtx.lineWidth = 2.2;
      morphCtx.stroke();

      morphCtx.fillStyle = `rgba(245, 216, 150, ${(hudA * 0.94).toFixed(3)})`;
      morphCtx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      morphCtx.textAlign = 'right';
      morphCtx.fillText(roomy ? (isEn ? '96% · 23 Units' : '96% · 23 Chặng') : '96%', wfLeft + wfW - 6, barY + 13);
          }

          morphCtx.strokeStyle = `rgba(245, 239, 228, ${(kbAlpha * 0.055).toFixed(3)})`;
          morphCtx.lineWidth = 1;
          for (let g = 1; g < WHITE_COUNT; g++) {
            const gx = wfLeft + g * kw;
            morphCtx.beginPath();
            morphCtx.moveTo(gx, laneTop);
            morphCtx.lineTo(gx, ky);
            morphCtx.stroke();
          }

          const kyK = ky + keysOff;
          morphCtx.fillStyle = `rgba(176, 36, 48, ${(kbAlpha * 0.95).toFixed(3)})`;
          morphCtx.fillRect(wfLeft, kyK - 3, wfW, 3.5);

          for (let k = 0; k < WHITE_COUNT; k++) {
            const kx = wfLeft + k * kw + 1;
            const hitHand = struckWhite.get(k);
            const keyDip = hitHand ? 2.5 : 0;
            roundRectPath(morphCtx, kx, kyK + keyDip, kw - 2, kbH - keyDip, 5);
            const g = morphCtx.createLinearGradient(0, kyK, 0, kyK + kbH);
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

            if (hitHand) {
              const cx = kx + (kw - 2) * 0.5;
              const bloom = morphCtx.createRadialGradient(cx, kyK, 2, cx, kyK, 36);
              bloom.addColorStop(0, hitHand === 'R'
                ? `rgba(128, 232, 255, ${(kbAlpha * 0.78).toFixed(3)})`
                : `rgba(255, 202, 98, ${(kbAlpha * 0.78).toFixed(3)})`);
              bloom.addColorStop(1, 'rgba(0,0,0,0)');
              morphCtx.fillStyle = bloom;
              morphCtx.fillRect(cx - 36, kyK - 36, 72, 48);
            }
          }

          [1, 2, 4, 5, 6, 8, 9, 11, 12, 13].forEach((bp) => {
            const bw = kw * 0.58;
            const bh = kbH * 0.58;
            const bx = wfLeft + bp * kw - bw * 0.5;
            roundRectPath(morphCtx, bx, kyK, bw, bh, 4);
            morphCtx.fillStyle = `rgba(16, 21, 32, ${kbAlpha.toFixed(3)})`;
            morphCtx.fill();
            morphCtx.strokeStyle = `rgba(224, 173, 72, ${(kbAlpha * 0.28).toFixed(3)})`;
            morphCtx.lineWidth = 0.85;
            morphCtx.stroke();
          });

          const handsA = smoothstep(0.40, 0.46, p) * kbAlpha;
          const handsSlide = lerp(38, 0, smoothstep(0.40, 0.47, p));
          handRigs.L = handRigs.R = null;
          if (handsA > 0.01) {
            // The hands stay on the screen of the device, as in the app.
            morphCtx.save();
            if (glideP > 0.5) {
              morphCtx.beginPath();
              shells.forEach(([top, bottom]) => roundRectPath(morphCtx, frameL, top, frameW, bottom - top, radius));
              morphCtx.clip();
            }
            handRigs.L = drawArticulatedHand(morphCtx, {
              isRight: false, wfLeft, kw, ky: kyK, kbH, stageH: palmStageH, alpha: handsA, slideY: handsSlide, struckWhite, activeKeys: activeHandKeys,
            });
            handRigs.R = drawArticulatedHand(morphCtx, {
              isRight: true, wfLeft, kw, ky: kyK, kbH, stageH: palmStageH, alpha: handsA, slideY: handsSlide, struckWhite, activeKeys: activeHandKeys,
            });
            morphCtx.restore();
          }

          // Translucent A-B Loop background band sits cleanly BEHIND the falling notes
          const loopBandVis = smoothstep(0.415, 0.448, p) * kbAlpha;
          if (loopBandVis > 0.02 && activeMode === 1) {
            const loopTop = laneTop + (ky - laneTop) * 0.24;
            const loopBot = laneTop + (ky - laneTop) * 0.68;
            morphCtx.fillStyle = `rgba(224, 173, 72, ${(loopBandVis * 0.12).toFixed(3)})`;
            morphCtx.fillRect(wfLeft, loopTop, wfW, loopBot - loopTop);
            morphCtx.save();
            morphCtx.strokeStyle = `rgba(245, 214, 142, ${(loopBandVis * 0.82).toFixed(3)})`;
            morphCtx.lineWidth = 1.6;
            morphCtx.setLineDash([6, 4]);
            morphCtx.beginPath();
            morphCtx.moveTo(wfLeft, loopTop); morphCtx.lineTo(wfLeft + wfW, loopTop);
            morphCtx.moveTo(wfLeft, loopBot); morphCtx.lineTo(wfLeft + wfW, loopBot);
            morphCtx.stroke();
            morphCtx.restore();
          }

        }

        // Authentic Concert-Engraved A4 PDF Sheet (Act 5 -> Physically Unfolds Along Center Spine Into a 2-Page Booklet & Locks Pixel-Exact Between Teacher's Gripping Hands in Act 6!)
        const sheetEnter = smoothstep(0.54, 0.61, p);
        const sheetCrossfadeOut = smoothstep(0.728, 0.756, p);
        const sheetAlpha = sheetEnter * (1 - sheetCrossfadeOut);
        const targetBook = getTeacherBookletTarget();

        const baseSheetW = narrow ? Math.min(265, cW * 0.72) : Math.min(358, cW * 0.285);
        const baseSheetH = baseSheetW * 1.36;
        const baseSheetCx = narrow ? cW * 0.50 : cW * 0.27;
        const baseSheetCy = narrow ? Math.max(cH * 0.66, 480) : cH * 0.51;

        const teachT = easeInOutCubic(toTeacher);
        const openT = easeInOutCubic(smoothstep(0.668, 0.742, p)); // Right page smoothly swings open 0 -> 1 from spine!
        const enterScale = lerp(0.84, 1.0, easeOutCubic(sheetEnter));

        const targetPageW = targetBook.bookW * 0.505;
        const targetPageH = targetBook.bookH * 1.02;
        const pageW = lerp(baseSheetW * enterScale, targetPageW, teachT);
        const pageH = lerp(baseSheetH * enterScale, targetPageH, teachT);
        const curSheetScale = pageW / baseSheetW;
        const curSheetRot = lerp(-0.045, targetBook.rot, teachT);
        const curSheetSkew = lerp(0, targetBook.skewX, teachT);

        // Spine glides smoothly from the right edge of the single Act 5 page straight to the EXACT center fold of the teacher's open booklet!
        const startSpineX = baseSheetCx + (baseSheetW * enterScale) * 0.5;
        const startSpineY = baseSheetCy;
        const spineX = lerp(startSpineX, targetBook.cx, teachT) - px * (8 * (1 - teachT));
        const spineY = lerp(startSpineY, targetBook.cy, teachT) - Math.sin(teachT * Math.PI) * 18 - py * (6 * (1 - teachT));

        // Transform helper matching canvas.translate(spineX, spineY) -> rotate(curSheetRot) -> transform(1, 0, curSheetSkew, 1, 0, 0)
        function bookletLocalToWorld(lx, ly) {
          const sx = lx + ly * curSheetSkew;
          const sy = ly;
          const cosR = Math.cos(curSheetRot);
          const sinR = Math.sin(curSheetRot);
          return {
            x: spineX + sx * cosR - sy * sinR,
            y: spineY + sx * sinR + sy * cosR,
          };
        }

        function getSheetNoteCoords(n) {
          // Left page spans local x = [-pageW .. 0], y = [-pageH*0.5 .. +pageH*0.5]
          const localLeft = -pageW;
          const localTop = -pageH * 0.5;
          const sysTop = localTop + pageH * (n.sys === 0 ? 0.285 : 0.635);
          const staffSpacing = pageH * 0.0175;
          const bassOffset = pageH * 0.132;
          const noteStartX = localLeft + pageW * 0.235;
          const noteSpanW = pageW * 0.655;
          const colFrac = (n.col + 0.42) / 5.1;
          return bookletLocalToWorld(noteStartX + colFrac * noteSpanW, sysTop + (n.hand === 'L' ? bassOffset : 0) + n.step * staffSpacing);
        }

        if (sheetAlpha > 0.01) {
          const sw = pageW;
          const sh = pageH;
          const lineDraw = easeOutCubic(smoothstep(0.555, 0.62, p));
          const inkA = sheetAlpha * lineDraw;

          morphCtx.save();
          morphCtx.translate(spineX, spineY);
          morphCtx.rotate(curSheetRot);
          morphCtx.transform(1, 0, curSheetSkew, 1, 0, 0);

          // 1. RIGHT PAGE HINGING OPEN FROM CENTER SPINE (x = 0 .. sw * openT)
          if (openT > 0.01) {
            const rw = sw * openT;
            morphCtx.save();
            morphCtx.shadowColor = `rgba(0, 0, 0, ${(sheetAlpha * (1 - teachT * 0.6) * 0.46).toFixed(3)})`;
            morphCtx.shadowBlur = 28 * curSheetScale;
            morphCtx.shadowOffsetY = 14 * curSheetScale;

            roundRectPath(morphCtx, 0, -sh * 0.5, rw, sh, 4 * curSheetScale);
            // Realistic 3D page-turn lighting: darker near spine crease, brighter toward open edge!
            const shade = lerp(0.84, 1.0, openT);
            const rPaper = morphCtx.createLinearGradient(0, 0, rw, 0);
            rPaper.addColorStop(0, `rgba(${Math.round(218 * shade)}, ${Math.round(208 * shade)}, ${Math.round(190 * shade)}, ${sheetAlpha.toFixed(3)})`);
            rPaper.addColorStop(0.14, `rgba(${Math.round(245 * shade)}, ${Math.round(239 * shade)}, ${Math.round(226 * shade)}, ${sheetAlpha.toFixed(3)})`);
            rPaper.addColorStop(1, `rgba(${Math.round(250 * shade)}, ${Math.round(244 * shade)}, ${Math.round(232 * shade)}, ${sheetAlpha.toFixed(3)})`);
            morphCtx.fillStyle = rPaper;
            morphCtx.fill();
            morphCtx.shadowColor = 'transparent';
            morphCtx.strokeStyle = `rgba(186, 174, 152, ${(sheetAlpha * 0.65).toFixed(3)})`;
            morphCtx.lineWidth = Math.max(0.6, 1.0 * curSheetScale);
            morphCtx.stroke();

            // Engraved continuation staves scaling cleanly onto the opening right page!
            if (rw > 20) {
              const rMargin = rw * 0.11;
              const rStaffW = Math.max(8, rw - rMargin * 2);
              const rSp = sh * 0.0175;
              const rBass = sh * 0.132;
              morphCtx.strokeStyle = `rgba(34, 38, 48, ${(sheetAlpha * openT * 0.58).toFixed(3)})`;
              morphCtx.lineWidth = Math.max(0.45, 0.72 * curSheetScale);
              [0.21, 0.48, 0.75].forEach((frac) => {
                const ry0 = -sh * 0.5 + sh * frac;
                for (let ln = 0; ln < 5; ln++) {
                  morphCtx.beginPath();
                  morphCtx.moveTo(rMargin, ry0 + ln * rSp);
                  morphCtx.lineTo(rMargin + rStaffW, ry0 + ln * rSp);
                  morphCtx.stroke();
                  if (frac < 0.7) {
                    morphCtx.beginPath();
                    morphCtx.moveTo(rMargin, ry0 + rBass * 0.75 + ln * rSp);
                    morphCtx.lineTo(rMargin + rStaffW, ry0 + rBass * 0.75 + ln * rSp);
                    morphCtx.stroke();
                  }
                }
                // Tiny subtle printed ink note-dots across the right page staves so it cross-fades seamlessly into the photo!
                morphCtx.fillStyle = `rgba(36, 40, 48, ${(sheetAlpha * openT * 0.62).toFixed(3)})`;
                for (let d = 0; d < 7; d++) {
                  const dx = rMargin + rStaffW * (0.10 + d * 0.13);
                  const dy = ry0 + (((d * 3 + Math.round(frac * 10)) % 5) * rSp);
                  morphCtx.beginPath();
                  morphCtx.ellipse(dx, dy, Math.max(1.2, 2.3 * curSheetScale), Math.max(0.9, 1.6 * curSheetScale), -0.35, 0, Math.PI * 2);
                  morphCtx.fill();
                }
              });
            }
            morphCtx.restore();
          }

          // 2. LEFT PAGE (x = -sw .. 0) — carries the live engraved Nocturne in C score!
          morphCtx.save();
          morphCtx.translate(-sw * 0.5, 0);

          morphCtx.shadowColor = `rgba(0, 0, 0, ${(sheetAlpha * (1 - teachT * 0.55) * 0.58).toFixed(3)})`;
          morphCtx.shadowBlur = 38 * curSheetScale;
          morphCtx.shadowOffsetY = 20 * curSheetScale;

          if (openT < 0.35) {
            roundRectPath(morphCtx, -sw * 0.5 + 3.5 * curSheetScale, -sh * 0.5 + 4 * curSheetScale, sw, sh, 6 * curSheetScale);
            morphCtx.fillStyle = `rgba(222, 213, 196, ${(sheetAlpha * (1 - openT / 0.35) * 0.68).toFixed(3)})`;
            morphCtx.fill();
            morphCtx.shadowColor = 'transparent';
          }

          roundRectPath(morphCtx, -sw * 0.5, -sh * 0.5, sw, sh, 5 * curSheetScale);
          const paperGrad = morphCtx.createLinearGradient(-sw * 0.5, -sh * 0.5, sw * 0.5, sh * 0.5);
          paperGrad.addColorStop(0, `rgba(252, 248, 239, ${sheetAlpha.toFixed(3)})`);
          paperGrad.addColorStop(0.75, `rgba(246, 240, 227, ${sheetAlpha.toFixed(3)})`);
          paperGrad.addColorStop(1, openT > 0.05
            ? `rgba(224, 215, 198, ${sheetAlpha.toFixed(3)})`
            : `rgba(238, 229, 212, ${sheetAlpha.toFixed(3)})`);
          morphCtx.fillStyle = paperGrad;
          morphCtx.fill();
          morphCtx.shadowColor = 'transparent';

          morphCtx.strokeStyle = `rgba(186, 174, 152, ${(sheetAlpha * 0.72).toFixed(3)})`;
          morphCtx.lineWidth = Math.max(0.6, 1.1 * curSheetScale);
          morphCtx.stroke();

          // Editorial Title Block (Henle / Conservatory Score Engraving)
          morphCtx.fillStyle = `rgba(22, 26, 34, ${inkA.toFixed(3)})`;
          morphCtx.font = `600 ${Math.max(7, Math.round(19.5 * curSheetScale))}px "Cormorant Garamond", Georgia, serif`;
          morphCtx.textAlign = 'center';
          morphCtx.textBaseline = 'middle';
          morphCtx.fillText('Nocturne in C', 0, -sh * 0.5 + sh * 0.088);

          morphCtx.strokeStyle = `rgba(176, 146, 88, ${(inkA * 0.55).toFixed(3)})`;
          morphCtx.lineWidth = Math.max(0.5, 0.8 * curSheetScale);
          morphCtx.beginPath();
          morphCtx.moveTo(-sw * 0.14, -sh * 0.5 + sh * 0.125);
          morphCtx.lineTo(sw * 0.14, -sh * 0.5 + sh * 0.125);
          morphCtx.stroke();

          const marginX = sw * 0.105;
          if (curSheetScale > 0.52) {
            morphCtx.fillStyle = `rgba(48, 52, 62, ${(inkA * 0.90).toFixed(3)})`;
            morphCtx.font = `italic 600 ${Math.max(6, Math.round(9.8 * curSheetScale))}px "Cormorant Garamond", Georgia, serif`;
            morphCtx.textAlign = 'left';
            morphCtx.fillText('Andante espressivo', -sw * 0.5 + marginX, -sh * 0.5 + sh * 0.195);

            morphCtx.fillStyle = `rgba(114, 104, 88, ${(inkA * 0.85).toFixed(3)})`;
            morphCtx.font = `600 ${Math.max(5.5, Math.round(7.6 * curSheetScale))}px "Plus Jakarta Sans", sans-serif`;
            morphCtx.textAlign = 'right';
            morphCtx.fillText('ESPRIVO · A4', sw * 0.5 - marginX, -sh * 0.5 + sh * 0.195);
          }

          const fullStaffW = sw - marginX * 2;
          const staffW = fullStaffW * lineDraw;
          const staffSpacing = sh * 0.0175;
          const bassOffset = sh * 0.132;
          const clefX = -sw * 0.5 + marginX + sw * 0.048;
          const meterX = -sw * 0.5 + marginX + sw * 0.105;

          [0.285, 0.635].forEach((frac, sysIdx) => {
            const y0 = -sh * 0.5 + sh * frac;
            const totalH = bassOffset + 4 * staffSpacing;

            morphCtx.strokeStyle = `rgba(34, 38, 48, ${(sheetAlpha * 0.68).toFixed(3)})`;
            morphCtx.lineWidth = Math.max(0.45, 0.78 * curSheetScale);
            for (let ln = 0; ln < 5; ln++) {
              morphCtx.beginPath();
              morphCtx.moveTo(-sw * 0.5 + marginX, y0 + ln * staffSpacing);
              morphCtx.lineTo(-sw * 0.5 + marginX + staffW, y0 + ln * staffSpacing);
              morphCtx.stroke();
              morphCtx.beginPath();
              morphCtx.moveTo(-sw * 0.5 + marginX, y0 + bassOffset + ln * staffSpacing);
              morphCtx.lineTo(-sw * 0.5 + marginX + staffW, y0 + bassOffset + ln * staffSpacing);
              morphCtx.stroke();
            }

            if (lineDraw > 0.15) {
              drawGrandStaffBrace(morphCtx, -sw * 0.5 + marginX - 3.5 * curSheetScale, y0, y0 + totalH, curSheetScale, inkA * 0.92);
              drawTrebleClef(morphCtx, clefX, y0, staffSpacing, inkA * 0.92);
              drawBassClef(morphCtx, clefX, y0 + bassOffset, staffSpacing, inkA * 0.92);

              if (sysIdx === 0 && curSheetScale > 0.52) {
                morphCtx.fillStyle = `rgba(24, 28, 36, ${(inkA * 0.92).toFixed(3)})`;
                morphCtx.font = `700 ${Math.max(7, Math.round(staffSpacing * 2.35))}px "Cormorant Garamond", Georgia, serif`;
                morphCtx.textAlign = 'center';
                morphCtx.textBaseline = 'middle';
                morphCtx.fillText('4', meterX, y0 + staffSpacing * 1.05);
                morphCtx.fillText('4', meterX, y0 + staffSpacing * 3.05);
                morphCtx.fillText('4', meterX, y0 + bassOffset + staffSpacing * 1.05);
                morphCtx.fillText('4', meterX, y0 + bassOffset + staffSpacing * 3.05);

                morphCtx.font = `italic 700 ${Math.max(7, Math.round(12 * curSheetScale))}px "Cormorant Garamond", Georgia, serif`;
                morphCtx.fillStyle = `rgba(38, 42, 52, ${(inkA * 0.82).toFixed(3)})`;
                morphCtx.fillText('p', meterX + sw * 0.055, y0 + bassOffset * 0.64);
              }

              [0, 0.56, 1.0].forEach((bx, bi) => {
                if (lineDraw < bx) return;
                const pxLine = -sw * 0.5 + marginX + fullStaffW * bx;
                morphCtx.strokeStyle = `rgba(26, 30, 38, ${(inkA * 0.86).toFixed(3)})`;
                morphCtx.lineWidth = (bi === 0 ? 1.25 : bi === 2 && sysIdx === 1 ? 2.4 : 0.85) * curSheetScale;
                morphCtx.beginPath();
                morphCtx.moveTo(pxLine, y0);
                morphCtx.lineTo(pxLine, y0 + totalH);
                morphCtx.stroke();
                if (bi === 2 && sysIdx === 1) {
                  morphCtx.lineWidth = 0.85 * curSheetScale;
                  morphCtx.beginPath();
                  morphCtx.moveTo(pxLine - 3.8 * curSheetScale, y0);
                  morphCtx.lineTo(pxLine - 3.8 * curSheetScale, y0 + totalH);
                  morphCtx.stroke();
                }
              });

              if (lineDraw > 0.72) {
                const slurA = smoothstep(0.72, 1.0, lineDraw) * sheetAlpha * 0.68;
                const sx1 = -sw * 0.5 + sw * 0.27;
                const sx2 = -sw * 0.5 + sw * 0.83;
                const sy = y0 - staffSpacing * 2.55;
                morphCtx.strokeStyle = `rgba(28, 32, 42, ${slurA.toFixed(3)})`;
                morphCtx.lineWidth = Math.max(0.55, 1.05 * curSheetScale);
                morphCtx.beginPath();
                morphCtx.moveTo(sx1, sy + staffSpacing * 0.9);
                morphCtx.quadraticCurveTo((sx1 + sx2) * 0.5, sy - staffSpacing * 1.15, sx2, sy + staffSpacing * 0.8);
                morphCtx.stroke();
              }
            }
          });

          if (curSheetScale > 0.58) {
            morphCtx.fillStyle = `rgba(132, 122, 106, ${(inkA * 0.78).toFixed(3)})`;
            morphCtx.font = `500 ${Math.max(5.5, Math.round(7.4 * curSheetScale))}px "Plus Jakarta Sans", sans-serif`;
            morphCtx.textAlign = 'center';
            morphCtx.fillText('— 1 —', 0, sh * 0.5 - sh * 0.055);
          }

          morphCtx.restore();

          // Soft vertical spine crease shadow along x = 0 while unfolding into 2 pages!
          if (openT > 0.04) {
            const creaseW = Math.max(4, sw * 0.08 * openT);
            const creaseGrad = morphCtx.createLinearGradient(-creaseW, 0, creaseW, 0);
            creaseGrad.addColorStop(0, 'rgba(38, 30, 20, 0)');
            creaseGrad.addColorStop(0.5, `rgba(38, 30, 20, ${(sheetAlpha * openT * 0.22).toFixed(3)})`);
            creaseGrad.addColorStop(1, 'rgba(38, 30, 20, 0)');
            morphCtx.fillStyle = creaseGrad;
            morphCtx.fillRect(-creaseW, -sh * 0.5, creaseW * 2, sh);
          }

          morphCtx.restore();
        }

        // Draw all 16 unified morphing notes across Acts 2 -> 5 -> seamlessly settling into Teacher's left page
        const stemReveal = smoothstep(0.58, 0.63, p) * (1 - smoothstep(0.708, 0.755, p));
        const beamEndpoints = new Map();

        SIGNAL_NOTES.forEach((n, idx) => {
          // Sequential single-file emission: each bar emerges one-by-one from the glowing vinyl stylus,
          // rides along the curved golden sound-filament, and lines up cleanly from left to right!
          const emitStart = 0.124 + (idx / (SIGNAL_NOTES.length - 1)) * 0.058;
          const emitEnd = emitStart + 0.026;
          const barProg = toNotes > 0.01 ? 1.0 : smoothstep(emitStart, emitEnd, p);
          if (barProg <= 0.004) return;
          const barEase = easeOutCubic(barProg);
          const barAlpha = masterAlpha * smoothstep(0.0, 0.16, barProg);

          const barPitch = mp3W / SIGNAL_NOTES.length;
          const pulse = 0.72 + 0.28 * Math.sin(t * 3.4 + idx * 0.65);
          const fullW = Math.max(6, barPitch * 0.52);
          const fullH = mp3H * n.barH * pulse;
          const targetCx = mp3Cx - mp3W * 0.5 + idx * barPitch + barPitch * 0.5;
          const targetCy = mp3Cy;

          // Cubic Bezier trajectory from diamond stylus -> graceful filament arc -> exact lined-up slot
          const u = barEase;
          const inv = 1 - u;
          const cp1x = stylusPt.x + 28;
          const cp1y = (stylusPt.y + targetCy) * 0.5;
          const cp2x = lerp(mp3Cx + mp3W * 0.24, targetCx, 0.65);
          const cp2y = targetCy - mp3H * 0.60;
          const flowCx = inv * inv * inv * stylusPt.x
            + 3 * inv * inv * u * cp1x
            + 3 * inv * u * u * cp2x
            + u * u * u * targetCx;
          const flowCy = inv * inv * inv * stylusPt.y
            + 3 * inv * inv * u * cp1y
            + 3 * inv * u * u * cp2y
            + u * u * u * targetCy;

          // Inflates gracefully from a tiny glowing droplet at the needle into a crisp vertical soundwave bar
          const sW = lerp(3.8, fullW, smoothstep(0.15, 0.95, barProg));
          const sH = lerp(4.2, fullH, smoothstep(0.35, 1.0, barProg));
          const sX = flowCx - sW * 0.5;
          const sY = flowCy - sH * 0.5;

          const np = notePositions[idx];
          let curX = lerp(sX, np.tX, toNotes);
          let curY = lerp(sY, np.tY, toNotes);
          let curW = lerp(sW, np.tW, toNotes);
          let curH = lerp(sH, Math.max(12, np.visH), toNotes);
          let curR = lerp(lerp(2.2, 4, barEase), 7.5, toNotes);
          let curRot = lerp(0.34 * (1 - barEase), 0, toNotes);

          // Subtle lacquer mirror reflection fades in right as each individual bar seats into the line!
          const barSettle = smoothstep(0.72, 1.0, barProg);
          const reflA = barSettle * (1 - toNotes) * barAlpha * 0.22;
          if (reflA > 0.015) {
            const baseLineY = mp3Cy + mp3H * 0.52;
            const refH = curH * 0.32;
            const refGrad = morphCtx.createLinearGradient(0, baseLineY + 2, 0, baseLineY + 2 + refH);
            refGrad.addColorStop(0, n.hand === 'R'
              ? `rgba(116, 224, 255, ${reflA.toFixed(3)})`
              : `rgba(252, 202, 102, ${reflA.toFixed(3)})`);
            refGrad.addColorStop(1, 'rgba(0,0,0,0)');
            roundRectPath(morphCtx, curX, baseLineY + 2, curW, refH, 3);
            morphCtx.fillStyle = refGrad;
            morphCtx.fill();
          }

          const sheetPos = getSheetNoteCoords(n);
          if (toSheet > 0.001) {
            const shT = easeInOutCubic(toSheet);
            // Authentic slanted oval engraved notehead (tilted -24 deg like real Urtext sheet music!)
            const noteHeadW = 10.2 * curSheetScale;
            const noteHeadH = 7.2 * curSheetScale;
            const arcLift = -Math.sin(shT * Math.PI) * (narrow ? 28 : 68 + (idx % 4) * 14);
            curX = lerp(curX, sheetPos.x - noteHeadW * 0.5, shT);
            curY = lerp(curY, sheetPos.y - noteHeadH * 0.5, shT) + arcLift;
            curW = lerp(curW, noteHeadW, shT);
            curH = lerp(curH, noteHeadH, shT);
            curR = lerp(curR, noteHeadH * 0.5, shT);
            curRot = lerp(curRot, -0.38 + curSheetRot, shT);
          } else if (toNotes > 0.85 && np.visH < 8) {
            return;
          }

          const colorTop = n.hand === 'R' ? [116, 224, 255] : [252, 202, 102];
          const colorBot = n.hand === 'R' ? [24, 134, 218] : [218, 122, 34];
          const inkRgb = [22, 26, 34];
          const inkMix = smoothstep(0.35, 0.90, toSheet);

          morphCtx.save();
          morphCtx.translate(curX + curW * 0.5, curY + curH * 0.5);
          morphCtx.rotate(curRot);
          roundRectPath(morphCtx, -curW * 0.5, -curH * 0.5, curW, curH, curR);
          const grad = morphCtx.createLinearGradient(0, -curH * 0.5, 0, curH * 0.5);
          grad.addColorStop(0, lerpRgb(colorTop, inkRgb, inkMix, barAlpha * 0.96));
          grad.addColorStop(1, lerpRgb(colorBot, inkRgb, inkMix, barAlpha * 0.95));
          morphCtx.fillStyle = grad;
          morphCtx.fill();
          if (inkMix < 0.78) {
            morphCtx.strokeStyle = `rgba(255, 255, 255, ${(barAlpha * (1 - inkMix) * 0.28).toFixed(3)})`;
            morphCtx.lineWidth = 0.9;
            morphCtx.stroke();
          }
          morphCtx.restore();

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

          // Engraved vertical stems, sloped eighth-note beams, and refined Urtext italic fingering numerals (ZERO chunky cartoon bubbles!)
          if (stemReveal > 0.02) {
            const stemLen = 24 * curSheetScale * stemReveal;
            const cosR = Math.cos(curSheetRot);
            const sinR = Math.sin(curSheetRot);
            const isUp = n.hand === 'R';
            const sxLocal = (isUp ? 4.3 : -4.3) * curSheetScale;
            const syEnd = isUp ? -stemLen : stemLen;
            const x1 = sheetPos.x + sxLocal * cosR;
            const y1 = sheetPos.y + sxLocal * sinR;
            const x2 = sheetPos.x + sxLocal * cosR - syEnd * sinR;
            const y2 = sheetPos.y + sxLocal * sinR + syEnd * cosR;

            morphCtx.strokeStyle = `rgba(22, 26, 34, ${(stemReveal * masterAlpha).toFixed(3)})`;
            morphCtx.lineWidth = Math.max(0.7, 1.18 * curSheetScale);
            morphCtx.beginPath();
            morphCtx.moveTo(x1, y1);
            morphCtx.lineTo(x2, y2);
            morphCtx.stroke();

            if (n.beam >= 0) {
              if (!beamEndpoints.has(n.beam)) beamEndpoints.set(n.beam, []);
              beamEndpoints.get(n.beam).push({ x: x2, y: y2 });
            }

            // Refined Urtext fingering numeral (deep conservatory sapphire for RH, warm burnt amber for LH — no sticker circles!)
            if (curSheetScale > 0.56) {
              const numOff = isUp ? -(stemLen + 8.5 * curSheetScale) : (stemLen + 9.5 * curSheetScale);
              const npx = sheetPos.x - numOff * sinR;
              const npy = sheetPos.y + numOff * cosR;
              morphCtx.fillStyle = isUp
                ? `rgba(18, 92, 152, ${(stemReveal * masterAlpha * 0.92).toFixed(3)})`
                : `rgba(164, 90, 18, ${(stemReveal * masterAlpha * 0.92).toFixed(3)})`;
              morphCtx.font = `italic 700 ${Math.max(7, Math.round(10.5 * curSheetScale))}px "Cormorant Garamond", Georgia, serif`;
              morphCtx.textAlign = 'center';
              morphCtx.textBaseline = 'middle';
              morphCtx.fillText(n.finger, npx, npy);
            }
          }
        });

        if (stemReveal > 0.25) {
          morphCtx.strokeStyle = `rgba(22, 26, 34, ${(stemReveal * masterAlpha).toFixed(3)})`;
          morphCtx.lineWidth = Math.max(1.6, 3.1 * curSheetScale);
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

        // Teacher's REAL foreground left thumb & right hand wrap OVER the unfolding booklet edges right as it seats into his hands!
        const handsGripA = smoothstep(0.718, 0.742, p) * (1 - smoothstep(0.754, 0.77, p));
        if (handsGripA > 0.01 && targetBook.rect && teacherHandsImg.complete && teacherHandsImg.naturalWidth > 0) {
          morphCtx.save();
          morphCtx.globalAlpha = handsGripA;
          morphCtx.drawImage(
            teacherHandsImg,
            targetBook.rect.left,
            targetBook.rect.top,
            targetBook.rect.width,
            targetBook.rect.height
          );
          morphCtx.restore();
        }

        // =================================================================
        // FOREGROUND ACT 4 FEATURE OVERLAYS (Drawn ABOVE Falling Notes for 100% crisp legibility!)
        // Mode 0: 3D Finger-Transition Arcs | Mode 1: A-B Loop Pills + 75% Tempo Slider | Mode 2: +100 Hit Scores & Progress Card
        // =================================================================
        const fgDemoVis = smoothstep(0.415, 0.448, p) * kbAlpha;
        if (fgDemoVis > 0.02) {
          const isEn = document.body.classList.contains('en');
          const enterSlide = lerp(38, 0, smoothstep(0.26, 0.34, p));
          const exitSlide = lerp(0, 44, smoothstep(0.53, 0.60, p));
          const ky = wfKbY + enterSlide + exitSlide;
          const laneTop = wfTop + enterSlide * 0.4 + exitSlide * 0.4;

          // Each showcase fades with its weight, so moving between them is a crossfade.
          morphCtx.save();
          if (modeWeights[0] > 0.01) {
            morphCtx.globalAlpha = modeWeights[0];
            const arcPairs = [
              { fromK: 0, toK: 4, hand: 'L', label: '5 → 1' },
              { fromK: 9, toK: 11, hand: 'R', label: '3 → 5' },
            ];
            arcPairs.forEach((ap) => {
              const x1 = wfLeft + (ap.fromK + 0.5) * kw;
              const x2 = wfLeft + (ap.toK + 0.5) * kw;
              const yBase = ky - 10;
              const yPeak = yBase - 46;
              const pulse = 0.72 + 0.28 * Math.sin(t * 4.2);

              morphCtx.save();
              morphCtx.setLineDash([5, 4]);
              morphCtx.lineDashOffset = -(isScreenshot ? 0 : t * 24);
              morphCtx.strokeStyle = ap.hand === 'R'
                ? `rgba(120, 228, 255, ${(fgDemoVis * pulse * 0.94).toFixed(3)})`
                : `rgba(252, 206, 114, ${(fgDemoVis * pulse * 0.94).toFixed(3)})`;
              morphCtx.lineWidth = 2.1;
              morphCtx.beginPath();
              morphCtx.moveTo(x1, yBase);
              morphCtx.quadraticCurveTo((x1 + x2) * 0.5, yPeak, x2, yBase);
              morphCtx.stroke();
              morphCtx.setLineDash([]);

              const mx = (x1 + x2) * 0.5;
              roundRectPath(morphCtx, mx - 25, yPeak - 11, 50, 21, 10.5);
              morphCtx.fillStyle = `rgba(9, 13, 21, ${(fgDemoVis * 0.96).toFixed(3)})`;
              morphCtx.fill();
              morphCtx.strokeStyle = ap.hand === 'R'
                ? `rgba(92, 211, 255, ${(fgDemoVis * 0.80).toFixed(3)})`
                : `rgba(224, 173, 72, ${(fgDemoVis * 0.80).toFixed(3)})`;
              morphCtx.lineWidth = 1.1;
              morphCtx.stroke();
              morphCtx.fillStyle = `rgba(250, 246, 238, ${fgDemoVis.toFixed(3)})`;
              morphCtx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
              morphCtx.textAlign = 'center';
              morphCtx.textBaseline = 'middle';
              morphCtx.fillText(ap.label, mx, yPeak - 0.5);
              morphCtx.restore();
            });
          }
          if (modeWeights[1] > 0.01) {
            morphCtx.globalAlpha = modeWeights[1];
            const loopTop = laneTop + (ky - laneTop) * 0.24;
            const loopBot = laneTop + (ky - laneTop) * 0.68;

            [['A', loopTop], ['B', loopBot]].forEach(([lbl, ly]) => {
              roundRectPath(morphCtx, wfLeft + 8, ly - 10, 22, 20, 6);
              morphCtx.fillStyle = `rgba(224, 173, 72, ${(fgDemoVis * 0.96).toFixed(3)})`;
              morphCtx.fill();
              morphCtx.fillStyle = '#11151f';
              morphCtx.font = '800 10px "Plus Jakarta Sans", sans-serif';
              morphCtx.textAlign = 'center';
              morphCtx.textBaseline = 'middle';
              morphCtx.fillText(lbl, wfLeft + 19, ly + 0.5);
            });

            const pillW = 216;
            const pillX = wfLeft + wfW - pillW - 10;
            const pillY = loopTop + 12;
            morphCtx.save();
            morphCtx.shadowColor = 'rgba(0,0,0,0.6)';
            morphCtx.shadowBlur = 18;
            roundRectPath(morphCtx, pillX, pillY, pillW, 40, 12);
            morphCtx.fillStyle = `rgba(9, 13, 21, ${(fgDemoVis * 0.97).toFixed(3)})`;
            morphCtx.fill();
            morphCtx.shadowColor = 'transparent';
            morphCtx.strokeStyle = `rgba(224, 173, 72, ${(fgDemoVis * 0.68).toFixed(3)})`;
            morphCtx.lineWidth = 1.2;
            morphCtx.stroke();

            const tempoPct = isScreenshot ? 75 : Math.round(75 + Math.sin(t * 2.2) * 10);
            morphCtx.fillStyle = `rgba(245, 216, 150, ${fgDemoVis.toFixed(3)})`;
            morphCtx.font = '700 11px "Plus Jakarta Sans", sans-serif';
            morphCtx.textAlign = 'left';
            morphCtx.textBaseline = 'middle';
            morphCtx.fillText(isEn ? `Loop 1/4 · ${tempoPct}%` : `Đoạn 1/4 · ${tempoPct}%`, pillX + 12, pillY + 14);

            const trX = pillX + 12;
            const trY = pillY + 29;
            const trW = pillW - 24;
            const knobU = (tempoPct - 50) / 50;
            roundRectPath(morphCtx, trX, trY - 2, trW, 4, 2);
            morphCtx.fillStyle = `rgba(245, 239, 228, ${(fgDemoVis * 0.20).toFixed(3)})`;
            morphCtx.fill();
            roundRectPath(morphCtx, trX, trY - 2, trW * knobU, 4, 2);
            morphCtx.fillStyle = `rgba(224, 173, 72, ${fgDemoVis.toFixed(3)})`;
            morphCtx.fill();
            morphCtx.beginPath();
            morphCtx.arc(trX + trW * knobU, trY, 5.2, 0, Math.PI * 2);
            morphCtx.fillStyle = '#fff8eb';
            morphCtx.fill();
            morphCtx.restore();
          }
          if (modeWeights[2] > 0.01) {
            morphCtx.globalAlpha = modeWeights[2];
            const shownHands = new Set();
            struckWhite.forEach((hand, k) => {
              if (shownHands.has(hand)) return;
              shownHands.add(hand);
              const bx = Math.max(wfLeft + 44, Math.min(wfLeft + wfW - 44, wfLeft + (k + 0.5) * kw));
              const floatY = ky - 38 - ((isScreenshot ? 0.35 : (t * 1.4 + k * 0.2) % 1) * 26);
              const text = isEn ? 'Perfect +100' : 'Chuẩn! +100';
              morphCtx.save();
              morphCtx.shadowColor = 'rgba(0,0,0,0.55)';
              morphCtx.shadowBlur = 12;
              roundRectPath(morphCtx, bx - 42, floatY - 11.5, 84, 23, 11.5);
              morphCtx.fillStyle = `rgba(10, 26, 22, ${(fgDemoVis * 0.97).toFixed(3)})`;
              morphCtx.fill();
              morphCtx.shadowColor = 'transparent';
              morphCtx.strokeStyle = `rgba(62, 224, 158, ${(fgDemoVis * 0.85).toFixed(3)})`;
              morphCtx.lineWidth = 1.2;
              morphCtx.stroke();
              morphCtx.fillStyle = `rgba(170, 250, 218, ${fgDemoVis.toFixed(3)})`;
              morphCtx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
              morphCtx.textAlign = 'center';
              morphCtx.textBaseline = 'middle';
              morphCtx.fillText(text, bx, floatY + 0.5);
              morphCtx.restore();
            });

            const cardW = 216;
            const cardX = wfLeft + wfW - cardW - 10;
            const cardY = laneTop + 14;
            morphCtx.save();
            morphCtx.shadowColor = 'rgba(0,0,0,0.62)';
            morphCtx.shadowBlur = 20;
            roundRectPath(morphCtx, cardX, cardY, cardW, 56, 14);
            morphCtx.fillStyle = `rgba(9, 13, 21, ${(fgDemoVis * 0.97).toFixed(3)})`;
            morphCtx.fill();
            morphCtx.shadowColor = 'transparent';
            morphCtx.strokeStyle = `rgba(62, 224, 158, ${(fgDemoVis * 0.65).toFixed(3)})`;
            morphCtx.lineWidth = 1.2;
            morphCtx.stroke();

            const rCx = cardX + 26;
            const rCy = cardY + 28;
            const pctAnim = isScreenshot ? 0.96 : (0.86 + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.8)));
            morphCtx.beginPath();
            morphCtx.arc(rCx, rCy, 15, 0, Math.PI * 2);
            morphCtx.strokeStyle = `rgba(245, 239, 228, ${(fgDemoVis * 0.14).toFixed(3)})`;
            morphCtx.lineWidth = 3.2;
            morphCtx.stroke();
            morphCtx.beginPath();
            morphCtx.arc(rCx, rCy, 15, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pctAnim);
            morphCtx.strokeStyle = `rgba(62, 224, 158, ${fgDemoVis.toFixed(3)})`;
            morphCtx.lineWidth = 3.2;
            morphCtx.stroke();
            morphCtx.fillStyle = `rgba(250, 246, 238, ${fgDemoVis.toFixed(3)})`;
            morphCtx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
            morphCtx.textAlign = 'center';
            morphCtx.textBaseline = 'middle';
            morphCtx.fillText(`${Math.round(pctAnim * 100)}%`, rCx, rCy + 0.5);

            morphCtx.textAlign = 'left';
            morphCtx.fillStyle = `rgba(250, 246, 238, ${fgDemoVis.toFixed(3)})`;
            morphCtx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
            morphCtx.fillText(isEn ? '12 / 10 min today' : '12 / 10 phút hôm nay', cardX + 50, cardY + 20);
            morphCtx.fillStyle = `rgba(245, 216, 150, ${(fgDemoVis * 0.94).toFixed(3)})`;
            morphCtx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
            morphCtx.fillText(isEn ? '7-day streak · Synced' : 'Chuỗi 7 ngày · iCloud', cardX + 50, cardY + 37);
            morphCtx.restore();
          }
          morphCtx.restore();
          drawShowcases345(ky, laneTop);
        }
      }
    }

    // 3. ACT 6 -> ACT 7 CINEMATIC FLOW (p = 0.71 -> 0.93):
    // Step A: Luminous musical notes & silky double-ribbon stream physically flow from the Teacher's A4 Sheet
    //         across the grand piano straight INTO the Student's iPhone screen (70.5%, 59.5%).
    // Step B: As her iPhone charges with golden-cyan light and the camera dollies in, a glowing golden
    //         comet arc & expanding harmonic portal rings trace the exact Esprivo Logo launching out of her phone!
    const studioActive = smoothstep(0.70, 0.75, p) * (1 - smoothstep(0.86, 0.91, p));
    const sheetPt = getTeacherEmitPt();
    const phonePt = getStudentPhonePt();

    if (studioActive > 0.01) {
      const flowIn = smoothstep(0.72, 0.78, p);
      const flowOut = 1 - smoothstep(0.83, 0.88, p);
      const flowA = flowIn * flowOut;
      if (flowA > 0.01) {
        const mx = (sheetPt.x + phonePt.x) * 0.5;
        const my = sheetPt.y - 58;

        // Soft glowing double light stream connecting Teacher's Sheet -> Student's iPhone
        const g1 = morphCtx.createLinearGradient(sheetPt.x, sheetPt.y, phonePt.x, phonePt.y);
        g1.addColorStop(0, 'rgba(245, 216, 150, 0.0)');
        g1.addColorStop(0.45, `rgba(245, 216, 150, ${(flowA * 0.55).toFixed(3)})`);
        g1.addColorStop(1, `rgba(116, 224, 255, ${(flowA * 0.78).toFixed(3)})`);
        morphCtx.strokeStyle = g1;
        morphCtx.lineWidth = 2.0;
        morphCtx.beginPath();
        morphCtx.moveTo(sheetPt.x, sheetPt.y);
        morphCtx.quadraticCurveTo(mx, my, phonePt.x, phonePt.y);
        morphCtx.stroke();

        morphCtx.strokeStyle = `rgba(245, 216, 150, ${(flowA * 0.22).toFixed(3)})`;
        morphCtx.lineWidth = 1.1;
        morphCtx.beginPath();
        morphCtx.moveTo(sheetPt.x, sheetPt.y + 16);
        morphCtx.quadraticCurveTo(mx, my + 26, phonePt.x, phonePt.y + 4);
        morphCtx.stroke();

        // 7 luminous musical note droplets physically flowing from Teacher's paper sheet into Student's iPhone!
        const scrollDrive = seg(p, 0.72, 0.85) * 1.4 + (isScreenshot ? 0.22 : t * 0.42);
        for (let i = 0; i < 7; i++) {
          const u = ((scrollDrive + i * 0.145) % 1 + 1) % 1;
          const env = Math.sin(u * Math.PI);
          const bx = (1 - u) * (1 - u) * sheetPt.x + 2 * (1 - u) * u * mx + u * u * phonePt.x;
          const by = (1 - u) * (1 - u) * sheetPt.y + 2 * (1 - u) * u * (my + (i % 2 === 0 ? -8 : 10)) + u * u * phonePt.y;

          // Soft glow halo
          const halo = morphCtx.createRadialGradient(bx, by, 1, bx, by, 16);
          halo.addColorStop(0, i % 2 === 0
            ? `rgba(255, 232, 162, ${(flowA * env * 0.85).toFixed(3)})`
            : `rgba(128, 230, 255, ${(flowA * env * 0.85).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          morphCtx.fillStyle = halo;
          morphCtx.beginPath();
          morphCtx.arc(bx, by, 16, 0, Math.PI * 2);
          morphCtx.fill();

          // Tiny tilted musical notehead + micro stem flowing into the iPhone!
          morphCtx.save();
          morphCtx.translate(bx, by);
          morphCtx.rotate(-0.28);
          morphCtx.fillStyle = `rgba(255, 250, 238, ${(flowA * env * 0.96).toFixed(3)})`;
          morphCtx.beginPath();
          morphCtx.ellipse(0, 0, 4.0, 2.8, 0, 0, Math.PI * 2);
          morphCtx.fill();
          morphCtx.rotate(0.28);
          morphCtx.fillRect(3.2, -10, 1.1, 10);
          morphCtx.restore();
        }
      }

      // Warm charging aura & concentric listening ripples awakening on the Student's iPhone screen
      const phoneCharge = smoothstep(0.74, 0.83, p) * studioActive;
      const glowR = lerp(26, 132, smoothstep(0.78, 0.87, p));
      const pg = morphCtx.createRadialGradient(phonePt.x, phonePt.y, 2, phonePt.x, phonePt.y, glowR);
      pg.addColorStop(0, `rgba(252, 224, 152, ${(phoneCharge * 0.72).toFixed(3)})`);
      pg.addColorStop(0.45, `rgba(92, 211, 255, ${(phoneCharge * 0.28).toFixed(3)})`);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      morphCtx.fillStyle = pg;
      morphCtx.beginPath();
      morphCtx.arc(phonePt.x, phonePt.y, glowR, 0, Math.PI * 2);
      morphCtx.fill();

      // Subtle expanding ripple from phone right before launch
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const rp = ((t * 0.65 + rIdx * 0.5) % 1);
        const rr = lerp(16, 78, rp);
        morphCtx.beginPath();
        morphCtx.arc(phonePt.x, phonePt.y, rr, 0, Math.PI * 2);
        morphCtx.strokeStyle = `rgba(245, 216, 150, ${(phoneCharge * (1 - rp) * 0.42).toFixed(3)})`;
        morphCtx.lineWidth = 1.2;
        morphCtx.stroke();
      }
    }

    // Golden Comet Trail & Expanding Portal Ring tracing the EXACT Logo Launch from Student's iPhone -> Center Stage!
    const launchT = seg(p, 0.805, 0.905);
    const launchArcVis = Math.sin(launchT * Math.PI);
    if (launchArcVis > 0.02) {
      const endX = cW * 0.43;
      const endY = cH * 0.16;
      const ctrlX = lerp(phonePt.x, endX, 0.45) + 46;
      const ctrlY = lerp(phonePt.y, endY, 0.55) - 52;
      const curU = easeInOutCubic(launchT);

      // Trail curve behind the soaring Esprivo logo
      const trailGrad = morphCtx.createLinearGradient(phonePt.x, phonePt.y, endX, endY);
      trailGrad.addColorStop(0, 'rgba(245, 216, 150, 0)');
      trailGrad.addColorStop(0.55, `rgba(245, 216, 150, ${(launchArcVis * 0.50).toFixed(3)})`);
      trailGrad.addColorStop(1, `rgba(128, 228, 255, ${(launchArcVis * 0.35).toFixed(3)})`);
      morphCtx.strokeStyle = trailGrad;
      morphCtx.lineWidth = 2.2;
      morphCtx.beginPath();
      morphCtx.moveTo(phonePt.x, phonePt.y);
      morphCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      morphCtx.stroke();

      // Expanding portal ring following the soaring logo
      const cx = (1 - curU) * (1 - curU) * phonePt.x + 2 * (1 - curU) * curU * ctrlX + curU * curU * endX;
      const cy = (1 - curU) * (1 - curU) * phonePt.y + 2 * (1 - curU) * curU * ctrlY + curU * curU * endY;
      const r = lerp(24, 190, launchT);
      morphCtx.beginPath();
      morphCtx.arc(cx, cy, r, 0, Math.PI * 2);
      morphCtx.strokeStyle = `rgba(245, 216, 150, ${(launchArcVis * 0.48).toFixed(3)})`;
      morphCtx.lineWidth = 1.8;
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

  // Writes a style only when it changes: rewriting the same value on every frame still makes the
  // browser recalculate styles for that element.
  const lastStyle = new WeakMap();
  function setStyle(node, prop, value) {
    let cache = lastStyle.get(node);
    if (!cache) { cache = {}; lastStyle.set(node, cache); }
    if (cache[prop] === value) return;
    cache[prop] = value;
    node.style[prop] = value;
  }
  // Scenes near the scroll position are kept laid out (at opacity 0) so their pictures are already
  // drawn when they fade in: switching from display:none to visible mid-scroll cost a long frame.
  const SCENE_WARM = { s1: [0, 0.2], s2: [0.04, 0.5], s3: [0.33, 0.65], s4: [0.48, 0.78], s6: [0.6, 0.94], s5: [0.76, 1.01] };
  let warmP = 0;
  function setScene(sceneEl, opacity, scale, blurPx = 0) {
    if (!sceneEl) return;
    const key = Object.keys(el.scenes).find((k) => el.scenes[k] === sceneEl);
    const range = SCENE_WARM[key];
    const warm = !!range && warmP >= range[0] && warmP <= range[1];
    const active = opacity > 0.004 || warm;
    sceneEl.classList.toggle('is-active', active);
    if (!active) return;
    setStyle(sceneEl, 'opacity', opacity.toFixed(3));
    setStyle(sceneEl, 'transform', `scale(${scale.toFixed(4)})`);
    // Dynamic full-scene CSS blur forces huge Retina GPU render targets that trigger iOS WebKit OOM crashes
    // No animated blur: changing a blur re-rasters the whole full-screen 3840 px layer on every frame,
    // which is what made scrolling between scenes stutter. Opacity and scale stay on the compositor.
    if (sceneEl.style.filter) sceneEl.style.filter = '';
  }

  function animateBeat(key, inT, outT, rm) {
    const beatEl = el.beats[key];
    const meta = beatMeta[key];
    if (!beatEl || !meta) return;
    const alpha = inT * (1 - outT);
    const visible = alpha > 0.01;

    beatEl.classList.toggle('is-active', visible);
    setStyle(beatEl, 'opacity', alpha.toFixed(3));

    const exitY = rm ? 0 : -outT * 24;
    if (key === 'b6') {
      setStyle(beatEl, 'transform', `translate3d(0, ${exitY.toFixed(1)}px, 0)`);
    } else if (key !== 'b7') {
      const mobile = window.innerWidth <= 980;
      setStyle(beatEl, 'transform', mobile
        ? `translate3d(0, ${exitY.toFixed(1)}px, 0)`
        : `translate3d(0, calc(-50% + ${exitY.toFixed(1)}px), 0)`);
    }

    if (!visible) return;

    if (meta.eyebrow) {
      const ruleP = rm || isScreenshot ? 1 : easeOutCubic(clamp01(inT * 1.4));
      meta.eyebrow.style.setProperty('--rule-p', ruleP.toFixed(3));
    }

    meta.words.forEach((wordEl) => {
      if (rm || isScreenshot) {
        setStyle(wordEl, 'transform', 'translate3d(0, 0, 0)');
        setStyle(wordEl, 'opacity', '1');
        setStyle(wordEl, 'filter', 'none');
        return;
      }
      const wi = parseInt(wordEl.dataset.wi, 10) || 0;
      const delay = Math.min(0.42, wi * 0.06);
      const wt = easeOutCubic(clamp01((inT - delay) / Math.max(0.25, 1 - delay)));
      const ty = lerp(112, 0, wt);
      // Transform and opacity only: a per-word blur repainted every heading on every frame.
      setStyle(wordEl, 'transform', `translate3d(0, ${ty.toFixed(1)}%, 0)`);
      setStyle(wordEl, 'opacity', clamp01(wt * 1.25).toFixed(3));
    });

    meta.bodies.forEach((bodyEl) => {
      if (rm || isScreenshot) {
        setStyle(bodyEl, 'transform', 'none');
        setStyle(bodyEl, 'opacity', '1');
        return;
      }
      const bt = easeOutCubic(clamp01((inT - 0.16) / 0.72));
      setStyle(bodyEl, 'transform', `translate3d(0, ${lerp(20, 0, bt).toFixed(1)}px, 0)`);
      setStyle(bodyEl, 'opacity', bt.toFixed(3));
    });

    meta.chips.forEach((chip, ci) => {
      if (rm || isScreenshot) {
        setStyle(chip, 'transform', 'none');
        setStyle(chip, 'opacity', '1');
        return;
      }
      const ct = easeOutCubic(clamp01((inT - 0.24 - ci * 0.08) / 0.56));
      setStyle(chip, 'transform', `translate3d(0, ${lerp(16, 0, ct).toFixed(1)}px, 0) scale(${lerp(0.95, 1, ct).toFixed(3)})`);
      setStyle(chip, 'opacity', ct.toFixed(3));
    });
  }

  function render(p, nowSec = 1.28) {
    const rm = reducedMotion();
    const px = rm ? 0 : smoothPtrX;
    const py = rm ? 0 : smoothPtrY;
    const narrow = window.innerWidth <= 980;

    if (el.progressFill) el.progressFill.style.transform = `scaleX(${p.toFixed(4)})`;

    const showHeader = p > 0.035;
    if (el.header) {
      el.header.classList.toggle('is-visible', showHeader);
      el.header.inert = !showHeader;
    }

    const navIdx = p < 0.27 ? 0 : p < 0.55 ? 1 : p < 0.69 ? 2 : p < 0.84 ? 3 : 4;
    el.stepPills.forEach((btn, idx) => btn.classList.toggle('is-active', idx === navIdx));

    // Smooth camera cross-dissolves across all 6 scenic backgrounds
    warmP = p;
    const t12 = smoothstep(0.10, 0.16, p);   // S1 -> S2 (Acoustic -> MP3 & Falling Notes)
    const t23 = smoothstep(0.39, 0.46, p);   // S2 -> S3 (Falling Notes -> Practice)
    const t34 = smoothstep(0.54, 0.61, p);   // S3 -> S4 (Practice -> Sheet Desk)
    const t46 = smoothstep(0.665, 0.745, p); // S4 -> S6 (Sheet Desk -> Teacher & Student Studio!)
    const t65 = smoothstep(0.825, 0.905, p); // S6 -> S5 (Camera Dollies Into Student's iPhone -> Grand Hall Finale!)

    const flareAmt = rm ? 0 : Math.max(
      Math.sin(t12 * Math.PI) * 0.65,
      Math.sin(t46 * Math.PI) * 0.65,
      Math.sin(t65 * Math.PI) * 0.88
    );
    if (el.flare) el.flare.style.opacity = (flareAmt * 0.62).toFixed(3);

    // Act 1 Hero Overlay
    if (el.heroOverlay) {
      const heroA = 1 - smoothstep(0.03, 0.11, p);
      el.heroOverlay.classList.toggle('is-active', heroA > 0.01);
      el.heroOverlay.style.opacity = heroA.toFixed(3);
      el.heroOverlay.style.transform = rm ? 'none' : `translate3d(0, ${(-seg(p, 0, 0.11) * 24).toFixed(1)}px, 0)`;
    }

    // Scene 1: Concert Opening
    const s1Op = 1 - t12;
    setScene(el.scenes.s1, s1Op, rm ? 1.0 : lerp(1.0, 1.11, t12), rm ? 0 : t12 * 4.5);
    if (s1Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0, 0.16);
      el.layers.s1Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(-drift * 18 - py * 5).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.06).toFixed(3)})`;
      el.layers.s1Title.style.transform = `translate3d(${(-px * 12).toFixed(1)}px, ${(-drift * 90 - py * 8).toFixed(1)}px, 0) scale(${(1 + drift * 0.07).toFixed(3)})`;
      el.layers.s1Title.style.opacity = (1 - smoothstep(0.04, 0.13, p)).toFixed(3);
      el.layers.s1Mid.style.transform = `translate3d(${(px * 16).toFixed(1)}px, ${(drift * 48 + py * 10).toFixed(1)}px, 0) scale(${(1.0 + drift * 0.10).toFixed(3)})`;
      el.layers.s1Near.style.transform = `translate3d(${(px * 26 + drift * 22).toFixed(1)}px, ${(drift * 64 + py * 14).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.10).toFixed(3)})`;
    }

    // Scene 2: Golden Piano Strings (Acts 2 & 3)
    const s2Op = t12 * (1 - t23);
    setScene(el.scenes.s2, s2Op, rm ? 1.0 : lerp(1.10, 1.0, t12) + t23 * 0.10, rm ? 0 : (1 - t12) * 3.5 + t23 * 4.5);
    if (s2Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.10, 0.46);
      el.layers.s2Scene.style.transform = `translate3d(${(lerp(20, -20, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s2Near.style.transform = `translate3d(${(lerp(-32, 8, drift) + px * 22).toFixed(1)}px, ${(lerp(16, 44, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 3: Concert Keyboard (Act 4 Practice)
    const s3Op = t23 * (1 - t34);
    setScene(el.scenes.s3, s3Op, rm ? 1.0 : lerp(1.10, 1.0, t23) + t34 * 0.10, rm ? 0 : (1 - t23) * 3.5 + t34 * 4.5);
    if (s3Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.39, 0.61);
      el.layers.s3Scene.style.transform = `translate3d(${(lerp(-18, 16, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s3Mid.style.transform = `translate3d(${(lerp(-28, 16, drift) + px * 16).toFixed(1)}px, ${(lerp(22, 6, drift) + py * 9).toFixed(1)}px, 0)`;
      el.layers.s3Near.style.transform = `translate3d(${(lerp(-34, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(12, 38, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 4: Mahogany Desk (Act 5 A4 Sheet — subtle warm depth drift behind the engraved archival PDF!)
    const s4Op = t34 * (1 - t46);
    setScene(el.scenes.s4, s4Op, rm ? 1.0 : lerp(1.10, 1.0, t34) + t46 * 0.08, rm ? 0 : (1 - t34) * 3.5 + t46 * 3.5);
    if (s4Op > 0.004 && el.layers.s4Scene) {
      const drift = rm ? 0 : seg(p, 0.54, 0.75);
      el.layers.s4Scene.style.transformOrigin = 'center center';
      el.layers.s4Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(lerp(18, -18, drift) - py * 5).toFixed(1)}px, 0) scale(1.06)`;
      if (el.layers.s4Near) {
        el.layers.s4Near.style.transform = `translate3d(${(lerp(28, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(-16, 22, drift) + py * 12).toFixed(1)}px, 0)`;
      }
    }

    // Scene 6: 3-Layer Responsive Conservatory Studio (Empty Grand Piano Room + Transparent Teacher + Transparent Student!)
    const s6Op = t46 * (1 - t65);
    const phoneZoom = easeInOutCubic(smoothstep(0.79, 0.89, p));
    if (el.scenes.s6) {
      const active = s6Op > 0.004;
      el.scenes.s6.classList.toggle('is-active', active);
      if (active) {
        el.scenes.s6.style.opacity = s6Op.toFixed(3);
        if (el.scenes.s6.style.filter) el.scenes.s6.style.filter = '';
        if (el.layers.s6Scene) {
          el.layers.s6Scene.style.transformOrigin = '70% 60%';
          const bgSc = rm ? 1.02 : lerp(1.06, 1.01, t46) + phoneZoom * 1.25;
          el.layers.s6Scene.style.transform = `translate3d(${(-px * 6 * (1 - phoneZoom)).toFixed(1)}px, ${(-py * 4 * (1 - phoneZoom)).toFixed(1)}px, 0) scale(${bgSc.toFixed(3)})`;
        }
        if (el.layers.s6TeacherGroup) {
          const tIn = rm ? 1 : easeOutCubic(t46);
          const tX = rm ? 0 : lerp(-26, 0, tIn) + px * 11 * (1 - phoneZoom) - phoneZoom * (narrow ? 90 : 180);
          const tY = rm ? 0 : lerp(12, 0, tIn) + py * 6 * (1 - phoneZoom);
          el.layers.s6TeacherGroup.style.opacity = (1 - smoothstep(0.80, 0.87, p)).toFixed(3);
          el.layers.s6TeacherGroup.style.transform = `translate3d(${tX.toFixed(1)}px, ${tY.toFixed(1)}px, 0)`;
        }
        if (el.layers.s6Sheet) {
          // Real photographed sheet appears pixel-for-pixel ONLY once our unfolding A4 booklet finishes opening in his hands!
          const realSheetA = smoothstep(0.724, 0.752, p);
          el.layers.s6Sheet.style.opacity = realSheetA.toFixed(3);
        }
        if (el.layers.s6Student) {
          const sIn = rm ? 1 : easeOutCubic(t46);
          const sX = rm ? 0 : lerp(28, 0, sIn) + px * 15 * (1 - phoneZoom);
          const sY = rm ? 0 : lerp(14, 0, sIn) + py * 7 * (1 - phoneZoom);
          const sSc = rm ? 1.0 : 1.0 + phoneZoom * 1.45;
          el.layers.s6Student.style.transform = `translate3d(${sX.toFixed(1)}px, ${sY.toFixed(1)}px, 0) scale(${sSc.toFixed(3)})`;
        }
      }
    }

    // Scene 5: Grand Concert Hall Finale (Act 7)
    const s5Op = t65;
    setScene(el.scenes.s5, s5Op, rm ? 1.0 : lerp(1.08, 1.0, t65), 0);
    if (s5Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.82, 1.0);
      el.layers.s5Scene.style.transform = `translate3d(${(-px * 5).toFixed(1)}px, ${(-64 - drift * 12 - py * 4).toFixed(1)}px, 0) scale(${(1.06 - drift * 0.03).toFixed(3)})`;
      el.layers.s5Mid.style.transform = `translate3d(${(px * 12).toFixed(1)}px, ${(lerp(122, 100, drift) + py * 7).toFixed(1)}px, 0)`;
      el.layers.s5Near.style.transform = `translate3d(${(px * 18).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
    }

    // Story copy beats (Acts 2 -> 6)
    animateBeat('b2', smoothstep(0.13, 0.18, p), smoothstep(0.24, 0.275, p), rm);
    animateBeat('b3', smoothstep(0.28, 0.335, p), smoothstep(0.39, 0.425, p), rm);
    // Practice act: five beats in turn over the same console.
    animateBeat('b4', smoothstep(0.415, 0.448, p), smoothstep(0.456, 0.460, p), rm);
    animateBeat('b4b', smoothstep(0.460, 0.464, p), smoothstep(0.473, 0.477, p), rm);
    animateBeat('b4c', smoothstep(0.477, 0.481, p), smoothstep(0.490, 0.494, p), rm);
    animateBeat('b4d', smoothstep(0.494, 0.498, p), smoothstep(0.507, 0.511, p), rm);
    animateBeat('b4e', smoothstep(0.511, 0.515, p), smoothstep(0.54, 0.57, p), rm);
    animateBeat('b5', smoothstep(0.57, 0.62, p), smoothstep(0.68, 0.71, p), rm);
    const b6In = smoothstep(0.715, 0.76, p);
    animateBeat('b6', b6In, smoothstep(0.81, 0.845, p), rm);
    // Delayed gentle spring-glide entrance for Studio Companion Card AFTER the A4 sheet settles into the teacher's hands
    const compCard = document.getElementById('studio-companion');
    if (compCard) {
      const compIn = rm || isScreenshot ? (b6In > 0.2 ? 1 : 0) : easeOutCubic(smoothstep(0.735, 0.785, p));
      const compOut = smoothstep(0.805, 0.84, p);
      const compA = compIn * (1 - compOut);
      compCard.style.opacity = compA.toFixed(3);
      compCard.style.transform = rm || isScreenshot
        ? 'none'
        : `translate3d(0, ${lerp(22, 0, compIn).toFixed(1)}px, 0) scale(${lerp(0.94, 1.0, compIn).toFixed(3)})`;
    }
    const goalArc = document.getElementById('goal-ring-arc');
    if (goalArc && b6In > 0.01) {
      const fillP = rm || isScreenshot ? 1 : easeOutCubic(smoothstep(0.74, 0.79, p));
      goalArc.style.strokeDashoffset = lerp(113.1, 15, fillP).toFixed(1);
    }

    // =========================================================================
    // ACT 7 FINALE: PIXEL-LOCKED LOGO LAUNCH RIGHT OUT OF STUDENT'S IPHONE
    // -> CURVED S-ARC + -90° ROTATION -> [E]SPRIVO + SLOGAN + MINI PIANO!
    // =========================================================================
    if (el.beats.b7) {
      const b7Active = p >= 0.795;
      const launchP = smoothstep(0.805, 0.905, p); // 0 = sitting ON student's iPhone, 1 = landed center-stage as E!
      const b7Op = smoothstep(0.795, 0.83, p);
      el.beats.b7.classList.toggle('is-active', b7Active && b7Op > 0.01);
      el.beats.b7.style.opacity = b7Op.toFixed(3);

      if (b7Active && el.objs.launchLogoE) {
        // Measure settled target center of #launch-logo-e (without its transform) so start point locks 100% onto student's iPhone!
        const phonePt = getStudentPhonePt();
        const stageEl = document.getElementById('finale-brand-stage');
        const stageRect = stageEl ? stageEl.getBoundingClientRect() : null;
        const logoRestX = stageRect ? (stageRect.left + 38) : (cW * 0.42);
        const logoRestY = stageRect ? (stageRect.top + stageRect.height * 0.5) : (cH * 0.16);
        const dxStart = phonePt.x - logoRestX;
        const dyStart = phonePt.y - logoRestY;

        const easeL = easeInOutCubic(launchP);
        // Smooth parabolic lift arc from student's phone -> monumental E position
        const arcLiftX = Math.sin(launchP * Math.PI) * 32;
        const arcLiftY = -Math.sin(launchP * Math.PI) * 44;
        const overshoot = Math.sin(launchP * Math.PI) * 0.30;
        const curScale = rm ? 1.0 : lerp(0.18, 1.0, easeL) + overshoot;
        const curRot = rm ? 0 : lerp(90, 0, easeL);
        const curDx = rm ? 0 : lerp(dxStart, 0, easeL) + arcLiftX;
        const curDy = rm ? 0 : lerp(dyStart, 0, easeL) + arcLiftY;
        const logoAlpha = smoothstep(0.80, 0.835, p);

        el.objs.launchLogoE.style.opacity = logoAlpha.toFixed(3);
        el.objs.launchLogoE.style.transform = `translate3d(${curDx.toFixed(1)}px, ${curDy.toFixed(1)}px, 0) rotate(${curRot.toFixed(2)}deg) scale(${curScale.toFixed(3)})`;

        // Staggered "T · U · D · I · A" unfolding directly out of the E logo!
        const tailP = smoothstep(0.88, 0.945, p);
        el.objs.finaleTailChars.forEach((ch, idx) => {
          if (rm || isScreenshot) {
            const show = p >= 0.90 ? 1 : smoothstep(0.88, 0.93, p);
            ch.style.opacity = show.toFixed(3);
            ch.style.transform = 'none';
            ch.style.filter = 'none';
            return;
          }
          const delay = idx * 0.10;
          const ct = easeOutCubic(clamp01((tailP - delay) / Math.max(0.28, 1 - delay)));
          ch.style.opacity = ct.toFixed(3);
          ch.style.transform = `translate3d(${lerp(-18, 0, ct).toFixed(1)}px, ${lerp(10, 0, ct).toFixed(1)}px, 0)`;

        });

        if (el.objs.finaleRule) {
          el.objs.finaleRule.style.transform = `scaleX(${easeOutCubic(smoothstep(0.90, 0.95, p)).toFixed(3)})`;
        }

        if (el.objs.finaleCopy) {
          const cOp = easeOutCubic(smoothstep(0.905, 0.958, p));
          el.objs.finaleCopy.style.opacity = cOp.toFixed(3);
          el.objs.finaleCopy.style.transform = rm || isScreenshot
            ? 'none'
            : `translate3d(0, ${lerp(22, 0, cOp).toFixed(1)}px, 0)`;
        }
      }
    }

    drawMorphCanvas(p, nowSec, px, py);
  }

  function updateTargetFromScroll() {
    if (paramP !== null) {
      targetP = paramP;
      return;
    }
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetP = warpP(clamp01(window.scrollY / maxScroll));
  }

  function warmDecodeOffscreen() {
    // Never force-decode all 6 scene backdrops simultaneously on mobile/iOS (causes WebKit Jetsam OOM crashes)
    if (isMobileGPU()) return;
    Array.from(document.querySelectorAll('#stage img')).forEach((img) => {
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    });
  }

  function boot() {
    if (paramP !== null) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, maxScroll * unwarpP(paramP));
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
      if (el.loader) el.loader.style.display = 'none';
      render(currentP, 1.28);
      const visibleImgs = Array.from(document.querySelectorAll('#stage img, #beat-7.is-active img')).filter((img) => {
        const s = img.closest('.scene');
        return !s || s.classList.contains('is-active');
      });
      Promise.all([
        ...visibleImgs.map(waitImg),
        ...handSpritePromises,
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      ]).then(() => {
        render(currentP, 1.28);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          document.body.id = 'screenshot-ready';
        }));
      });
      return;
    }

    const dismissLoader = () => {
      if (el.loader) el.loader.classList.add('is-ready');
    };
    const failsafeTimer = setTimeout(dismissLoader, 1200);
    try {
      render(currentP, 0);
    } catch (_) {
      dismissLoader();
    }
    Promise.all(beat0.map(waitImg)).then(() => {
      clearTimeout(failsafeTimer);
      dismissLoader();
      // Decode every scene's pictures ahead of time, one after another while the page is idle: a
      // scene coming into view then only has to be drawn, not decoded (that caused the long frames).
      const pending = Array.from(document.querySelectorAll('.scene img')).filter((img) => !beat0.includes(img));
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60));
      const next = () => {
        const img = pending.shift();
        if (!img) return;
        const go = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => idle(next));
        if (img.complete) go(); else img.addEventListener('load', go, { once: true });
      };
      idle(next);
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
        const k = 1 - Math.exp(-7.5 * dt);
        currentP += (targetP - currentP) * k;
        smoothPtrX += (ptrX - smoothPtrX) * (1 - Math.exp(-6.0 * dt));
        smoothPtrY += (ptrY - smoothPtrY) * (1 - Math.exp(-6.0 * dt));
      }
      render(currentP, now / 1000);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  boot();
})();

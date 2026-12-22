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
      practice: document.getElementById('obj-practice'),
      sheet: document.getElementById('obj-sheet'),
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

  // Interactive 6-stage story stepper clicks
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

  // Finale iPhone live screen tabs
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

  // ==============================================================
  // CONTINUOUS 60FPS SIGNAL -> MP3 -> FALLING NOTES -> SPARKS CANVAS
  // ==============================================================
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

  // 20 Musical Signal Elements that physically transform:
  // Act 1 (Vibrating acoustic particles) -> Act 2 (MP3 Spectrum Bars) -> Act 3 (Falling Cyan/Amber Piano Notes!)
  const SIGNAL_NOTES = [
    { col: 0, hand: 'L', finger: '5', lane: 0.08, h: 0.24, phase: 0.05, barH: 0.42 },
    { col: 1, hand: 'L', finger: '3', lane: 0.16, h: 0.18, phase: 0.42, barH: 0.68 },
    { col: 2, hand: 'L', finger: '1', lane: 0.24, h: 0.28, phase: 0.78, barH: 0.52 },
    { col: 3, hand: 'L', finger: '2', lane: 0.31, h: 0.20, phase: 0.22, barH: 0.84 },
    { col: 4, hand: 'L', finger: '5', lane: 0.12, h: 0.22, phase: 0.60, barH: 0.62 },
    { col: 5, hand: 'L', finger: '1', lane: 0.28, h: 0.25, phase: 0.92, barH: 0.75 },
    { col: 6, hand: 'R', finger: '1', lane: 0.46, h: 0.26, phase: 0.12, barH: 0.94 },
    { col: 7, hand: 'R', finger: '2', lane: 0.54, h: 0.22, phase: 0.36, barH: 0.72 },
    { col: 8, hand: 'R', finger: '3', lane: 0.62, h: 0.30, phase: 0.56, barH: 0.88 },
    { col: 9, hand: 'R', finger: '4', lane: 0.70, h: 0.20, phase: 0.82, barH: 0.64 },
    { col: 10, hand: 'R', finger: '5', lane: 0.78, h: 0.28, phase: 0.18, barH: 0.96 },
    { col: 11, hand: 'R', finger: '2', lane: 0.58, h: 0.22, phase: 0.68, barH: 0.78 },
    { col: 12, hand: 'R', finger: '4', lane: 0.74, h: 0.24, phase: 0.48, barH: 0.58 },
    { col: 13, hand: 'R', finger: '5', lane: 0.86, h: 0.26, phase: 0.90, barH: 0.82 },
    { col: 14, hand: 'R', finger: '1', lane: 0.50, h: 0.20, phase: 0.28, barH: 0.66 },
    { col: 15, hand: 'R', finger: '3', lane: 0.66, h: 0.22, phase: 0.02, barH: 0.50 },
  ];

  // Ambient golden dust motes
  const dust = Array.from({ length: 28 }, (_, i) => ({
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

  function drawMorphCanvas(p, timeSec, px, py) {
    if (!morphCtx) return;
    morphCtx.clearRect(0, 0, cW, cH);

    const narrow = cW <= 980;
    const t = isScreenshot ? 1.25 : timeSec;

    // 0. Whisper-subtle golden concert dust across all acts
    if (!isScreenshot && !reducedMotion()) {
      for (const m of dust) {
        const yy = ((m.y - t * m.speed) % 1 + 1) % 1;
        const xx = m.x + Math.sin(t * 0.6 + m.phase) * 0.008;
        const shimmer = 0.55 + 0.45 * Math.sin(t * 1.8 + m.phase);
        morphCtx.beginPath();
        morphCtx.arc(xx * cW - px * 16, yy * cH - py * 10, m.r, 0, Math.PI * 2);
        morphCtx.fillStyle = `rgba(244, 212, 138, ${(0.26 * shimmer).toFixed(3)})`;
        morphCtx.fill();
      }
    }

    // 1. ACT 1 (p = 0.00 -> 0.19): Vibrating Golden Piano Strings & Expanding Acoustic Soundwaves
    const act1WaveAlpha = (1 - smoothstep(0.11, 0.21, p));
    if (act1WaveAlpha > 0.01) {
      const originX = cW * 0.5 - px * 10;
      const originY = cH * 0.64 - py * 8;
      // Expanding harmonic soundwave rings rising from the Steinway keys
      for (let i = 0; i < 4; i++) {
        const ringPhase = (t * 0.34 + i * 0.25) % 1;
        const radius = lerp(48, Math.min(cW, cH) * 0.44, ringPhase);
        const a = act1WaveAlpha * (1 - ringPhase) * 0.34;
        morphCtx.beginPath();
        morphCtx.ellipse(originX, originY, radius * 1.35, radius * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
        morphCtx.strokeStyle = i % 2 === 0
          ? `rgba(240, 194, 96, ${a.toFixed(3)})`
          : `rgba(110, 218, 255, ${(a * 0.72).toFixed(3)})`;
        morphCtx.lineWidth = 1.6;
        morphCtx.stroke();
      }

      // 5 vibrating brass acoustic strings spanning the lower concert hall, bending toward MP3 as p rises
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
          ? `rgba(246, 214, 134, ${(act1WaveAlpha * 0.55).toFixed(3)})`
          : `rgba(224, 173, 72, ${(act1WaveAlpha * 0.28).toFixed(3)})`;
        morphCtx.lineWidth = s === 2 ? 1.8 : 1.1;
        morphCtx.stroke();
      }
    }

    // 2. CONTINUOUS MORPH: ACT 2 (MP3 Spectrum Bars) ===> ACT 3 (Luminous Falling Piano Notes + Live Keyboard!)
    const showSignal = p >= 0.14 && p <= 0.58;
    if (showSignal) {
      const mp3In = smoothstep(0.14, 0.22, p);
      const toNotes = smoothstep(0.31, 0.41, p);      // 0 = MP3 spectrum inside capsule, 1 = Falling notes waterfall!
      const notesOut = smoothstep(0.50, 0.57, p);     // dissolves cleanly into Act 4 Real 3D Landscape iPhone
      const alpha = mp3In * (1 - notesOut);

      if (alpha > 0.01) {
        // Target box for MP3 wave slot — measured live from the actual DOM slot so spectrum bars sit PIXEL-EXACT inside!
        const slotEl = el.objs.mp3 ? el.objs.mp3.querySelector('.mp3-wave-slot') : null;
        const slotRect = slotEl && el.objs.mp3.classList.contains('is-active') ? slotEl.getBoundingClientRect() : null;
        const hasSlot = slotRect && slotRect.width > 80 && toNotes < 0.35;
        const mp3Cx = hasSlot ? (slotRect.left + slotRect.width * 0.5) : (narrow ? cW * 0.50 : cW * 0.72);
        const mp3Cy = hasSlot ? (slotRect.top + slotRect.height * 0.5) : (narrow ? cH * 0.65 : cH * 0.515);
        const mp3W = hasSlot ? (slotRect.width - 26) : (narrow ? Math.min(280, cW * 0.74) : Math.min(350, cW * 0.27));
        const mp3H = hasSlot ? (slotRect.height - 22) : 86;

        // Target stage for Act 3 Falling Notes Waterfall (Left half on desktop, bottom half on mobile)
        const wfLeft = narrow ? cW * 0.08 : cW * 0.055;
        const wfW = narrow ? cW * 0.84 : Math.min(560, cW * 0.43);
        const wfTop = narrow ? cH * 0.48 : cH * 0.16;
        const wfKbY = narrow ? cH * 0.81 : cH * 0.74;
        const wfLaneH = wfKbY - wfTop;

        // Draw subtle dark framed glass lane & glowing 2-octave piano keyboard rising in Act 3
        const kbAlpha = smoothstep(0.34, 0.42, p) * (1 - notesOut);
        if (kbAlpha > 0.01) {
          const kbSlideY = lerp(42, 0, smoothstep(0.34, 0.43, p));
          const ky = wfKbY + kbSlideY;
          const kbH = narrow ? 74 : 104;

          // Subtle translucent falling-note lane backdrop
          roundRectPath(morphCtx, wfLeft - 10, wfTop - 12, wfW + 20, wfLaneH + kbH + 22, 22);
          morphCtx.fillStyle = `rgba(9, 13, 21, ${(kbAlpha * 0.82).toFixed(3)})`;
          morphCtx.fill();
          morphCtx.strokeStyle = `rgba(224, 173, 72, ${(kbAlpha * 0.28).toFixed(3)})`;
          morphCtx.lineWidth = 1.2;
          morphCtx.stroke();

          // Vertical faint octave guide lines inside note lane
          morphCtx.strokeStyle = `rgba(245, 239, 228, ${(kbAlpha * 0.06).toFixed(3)})`;
          morphCtx.lineWidth = 1;
          for (let g = 1; g < 14; g++) {
            const gx = wfLeft + (wfW / 14) * g;
            morphCtx.beginPath();
            morphCtx.moveTo(gx, wfTop);
            morphCtx.lineTo(gx, ky);
            morphCtx.stroke();
          }

          // Steinway crimson felt line right above keyboard
          morphCtx.fillStyle = `rgba(176, 36, 48, ${(kbAlpha * 0.95).toFixed(3)})`;
          morphCtx.fillRect(wfLeft, ky - 3, wfW, 3.5);

          // 14 White keys (2 octaves)
          const whiteCount = 14;
          const kw = wfW / whiteCount;
          // Determine which keys are currently struck by falling notes
          const struckWhite = new Map();
          SIGNAL_NOTES.forEach((n) => {
            const scrollFlow = ((p - 0.36) * 2.8 + t * 0.16 + n.phase) % 1;
            const noteBot = wfTop + scrollFlow * (wfLaneH + 60);
            const noteTop = noteBot - n.h * wfLaneH;
            if (noteBot >= ky - 6 && noteTop <= ky + 10) {
              const kIdx = Math.min(whiteCount - 1, Math.max(0, Math.floor(n.lane * whiteCount)));
              struckWhite.set(kIdx, n.hand);
            }
          });

          for (let k = 0; k < whiteCount; k++) {
            const kx = wfLeft + k * kw + 1;
            const hitHand = struckWhite.get(k);
            roundRectPath(morphCtx, kx, ky, kw - 2, kbH, 5);
            if (hitHand === 'R') {
              const g = morphCtx.createLinearGradient(0, ky, 0, ky + kbH);
              g.addColorStop(0, `rgba(130, 232, 255, ${kbAlpha.toFixed(3)})`);
              g.addColorStop(1, `rgba(52, 178, 240, ${kbAlpha.toFixed(3)})`);
              morphCtx.fillStyle = g;
            } else if (hitHand === 'L') {
              const g = morphCtx.createLinearGradient(0, ky, 0, ky + kbH);
              g.addColorStop(0, `rgba(255, 214, 126, ${kbAlpha.toFixed(3)})`);
              g.addColorStop(1, `rgba(222, 146, 48, ${kbAlpha.toFixed(3)})`);
              morphCtx.fillStyle = g;
            } else {
              const g = morphCtx.createLinearGradient(0, ky, 0, ky + kbH);
              g.addColorStop(0, `rgba(249, 245, 236, ${kbAlpha.toFixed(3)})`);
              g.addColorStop(1, `rgba(224, 216, 200, ${kbAlpha.toFixed(3)})`);
              morphCtx.fillStyle = g;
            }
            morphCtx.fill();

            // Key strike bloom halo!
            if (hitHand) {
              const bloom = morphCtx.createRadialGradient(kx + kw * 0.5, ky, 2, kx + kw * 0.5, ky, 34);
              bloom.addColorStop(0, hitHand === 'R'
                ? `rgba(120, 228, 255, ${(kbAlpha * 0.72).toFixed(3)})`
                : `rgba(255, 198, 92, ${(kbAlpha * 0.72).toFixed(3)})`);
              bloom.addColorStop(1, 'rgba(0,0,0,0)');
              morphCtx.fillStyle = bloom;
              morphCtx.fillRect(kx - 28, ky - 34, kw + 56, 48);
            }
          }

          // Black keys (2 octaves: C#, D#, F#, G#, A#)
          const blackPos = [1, 2, 4, 5, 6, 8, 9, 11, 12, 13];
          blackPos.forEach((bp) => {
            const bw = kw * 0.60;
            const bh = kbH * 0.58;
            const bx = wfLeft + bp * kw - bw * 0.5;
            roundRectPath(morphCtx, bx, ky, bw, bh, 4);
            morphCtx.fillStyle = `rgba(16, 21, 32, ${kbAlpha.toFixed(3)})`;
            morphCtx.fill();
            morphCtx.strokeStyle = `rgba(224, 173, 72, ${(kbAlpha * 0.25).toFixed(3)})`;
            morphCtx.lineWidth = 0.8;
            morphCtx.stroke();
          });
        }

        // Draw the 16 Morphing Bars (MP3 Spectrum -> Falling Piano Notes with Finger Numbers!)
        SIGNAL_NOTES.forEach((n, idx) => {
          // Source rect: MP3 spectrum bar inside capsule
          const barPitch = mp3W / SIGNAL_NOTES.length;
          const pulse = 0.72 + 0.28 * Math.sin(t * 3.4 + idx * 0.65);
          const sW = Math.max(6, barPitch * 0.52);
          const sH = mp3H * n.barH * pulse;
          const sX = mp3Cx - mp3W * 0.5 + idx * barPitch + (barPitch - sW) * 0.5;
          const sY = mp3Cy - sH * 0.5;

          // Target rect: Falling Note inside Act 3 Piano Waterfall
          const scrollFlow = ((p - 0.36) * 2.8 + t * 0.16 + n.phase) % 1;
          const tW = Math.max(16, (wfW / 14) * 0.78);
          const tH = Math.max(46, n.h * wfLaneH);
          const tX = wfLeft + n.lane * (wfW - tW);
          const rawBot = wfTop + scrollFlow * (wfLaneH + 60);
          const clampedBot = Math.min(wfKbY - 2, rawBot);
          const tY = Math.max(wfTop, clampedBot - tH);
          const visibleTH = Math.max(0, clampedBot - tY);

          // Interpolate smoothly between MP3 Spectrum Bar and Falling Note!
          const curX = lerp(sX, tX, toNotes);
          const curY = lerp(sY, tY, toNotes);
          const curW = lerp(sW, tW, toNotes);
          const curH = lerp(sH, Math.max(12, visibleTH), toNotes);

          if (toNotes > 0.85 && visibleTH < 8) return;

          roundRectPath(morphCtx, curX, curY, curW, curH, lerp(4, 8, toNotes));
          const grad = morphCtx.createLinearGradient(curX, curY, curX, curY + curH);
          if (n.hand === 'R') {
            grad.addColorStop(0, `rgba(116, 224, 255, ${(alpha * 0.96).toFixed(3)})`);
            grad.addColorStop(1, `rgba(24, 134, 218, ${(alpha * 0.94).toFixed(3)})`);
          } else {
            grad.addColorStop(0, `rgba(252, 202, 102, ${(alpha * 0.96).toFixed(3)})`);
            grad.addColorStop(1, `rgba(218, 122, 34, ${(alpha * 0.94).toFixed(3)})`);
          }
          morphCtx.fillStyle = grad;
          morphCtx.fill();

          // Subtle top gloss edge
          morphCtx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.28).toFixed(3)})`;
          morphCtx.lineWidth = 0.9;
          morphCtx.stroke();

          // Finger number badge materializing on each falling note in Act 3!
          if (toNotes > 0.55 && curH > 32) {
            const badgeA = smoothstep(0.55, 0.88, toNotes) * alpha;
            const cx = curX + curW * 0.5;
            const cy = curY + 13;
            morphCtx.beginPath();
            morphCtx.arc(cx, cy, 8.5, 0, Math.PI * 2);
            morphCtx.fillStyle = `rgba(10, 14, 22, ${(badgeA * 0.84).toFixed(3)})`;
            morphCtx.fill();
            morphCtx.fillStyle = `rgba(250, 246, 238, ${badgeA.toFixed(3)})`;
            morphCtx.font = '700 10px "Plus Jakarta Sans", sans-serif';
            morphCtx.textAlign = 'center';
            morphCtx.textBaseline = 'middle';
            morphCtx.fillText(n.finger, cx, cy + 0.5);
          }
        });
      }
    }

    // 3. ACT 4 -> ACT 5 BRIDGE (p = 0.65 -> 0.75): Luminous notes arcing out of practice screen into A4 Sheet!
    const bridge45 = Math.sin(seg(p, 0.64, 0.74) * Math.PI);
    if (bridge45 > 0.02 && !narrow) {
      for (let i = 0; i < 7; i++) {
        const u = clamp01(seg(p, 0.64, 0.74) * 1.15 - i * 0.04);
        const x = lerp(cW * 0.68, cW * 0.26, easeOutCubic(u));
        const arcY = -Math.sin(u * Math.PI) * (70 + i * 14);
        const y = lerp(cH * 0.52, cH * (0.42 + i * 0.028), u) + arcY;
        morphCtx.beginPath();
        morphCtx.arc(x, y, 4.5, 0, Math.PI * 2);
        morphCtx.fillStyle = i % 2 === 0
          ? `rgba(116, 224, 255, ${(bridge45 * 0.82).toFixed(3)})`
          : `rgba(246, 202, 102, ${(bridge45 * 0.82).toFixed(3)})`;
        morphCtx.fill();
      }
    }

    // 4. ACT 5 -> ACT 6 CONVERGENCE HALO (p = 0.80 -> 0.92): Golden trajectory beam pulling Sheet A4 into iPhone!
    const bridge56 = Math.sin(seg(p, 0.81, 0.91) * Math.PI);
    if (bridge56 > 0.02 && !narrow) {
      const grad = morphCtx.createLinearGradient(cW * 0.28, cH * 0.5, cW * 0.74, cH * 0.5);
      grad.addColorStop(0, 'rgba(224, 173, 72, 0)');
      grad.addColorStop(0.5, `rgba(245, 216, 150, ${(bridge56 * 0.36).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(92, 211, 255, 0)');
      morphCtx.strokeStyle = grad;
      morphCtx.lineWidth = 2;
      morphCtx.beginPath();
      morphCtx.moveTo(cW * 0.26, cH * 0.52);
      morphCtx.quadraticCurveTo(cW * 0.50, cH * 0.36, cW * 0.74, cH * 0.50);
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

  function render(p, nowSec = 1.25) {
    const rm = reducedMotion();
    const px = rm ? 0 : smoothPtrX;
    const py = rm ? 0 : smoothPtrY;
    const narrow = window.innerWidth <= 980;

    // Top golden progress wire
    if (el.progressFill) el.progressFill.style.transform = `scaleX(${p.toFixed(4)})`;

    // Header + active story stepper pill
    const showHeader = p > 0.035;
    el.header.classList.toggle('is-visible', showHeader);
    el.header.inert = !showHeader;

    const actIdx = p < 0.16 ? 0 : p < 0.34 ? 1 : p < 0.52 ? 2 : p < 0.69 ? 3 : p < 0.85 ? 4 : 5;
    el.stepPills.forEach((btn, idx) => btn.classList.toggle('is-active', idx === actIdx));

    // Smooth camera dolly cross-dissolves across the 5 concert backdrops
    const t12 = smoothstep(0.12, 0.20, p);  // S1 -> S2 (Acoustic -> MP3 & Falling Notes)
    const t23 = smoothstep(0.49, 0.57, p);  // S2 -> S3 (Falling Notes -> Pianist Practice)
    const t34 = smoothstep(0.66, 0.74, p);  // S3 -> S4 (Practice -> Sheet A4 Desk)
    const t45 = seg(p, 0.81, 0.89);         // S4 -> S5 (Velvet Curtains -> Concert Hall Finale)

    // Anamorphic golden light flare at camera shifts
    const flareAmt = rm ? 0 : Math.max(
      Math.sin(t12 * Math.PI),
      Math.sin(smoothstep(0.31, 0.40, p) * Math.PI) * 0.75,
      Math.sin(t23 * Math.PI),
      Math.sin(t34 * Math.PI)
    );
    if (el.flare) {
      el.flare.style.opacity = (flareAmt * 0.65).toFixed(3);
    }

    // Act 1 Hero Overlay
    const heroA = 1 - smoothstep(0.035, 0.13, p);
    el.heroOverlay.classList.toggle('is-active', heroA > 0.01);
    el.heroOverlay.style.opacity = heroA.toFixed(3);
    el.heroOverlay.style.transform = rm ? 'none' : `translate3d(0, ${(-seg(p, 0, 0.13) * 26).toFixed(1)}px, 0)`;

    // Scene 1: Concert Piano Opening (0.00 -> 0.20)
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

    // Scene 2: Golden Piano Strings (Acts 2 & 3: 0.12 -> 0.57)
    const s2Op = t12 * (1 - t23);
    setScene(el.scenes[1], s2Op, rm ? 1.0 : lerp(1.10, 1.0, t12) + t23 * 0.10, rm ? 0 : (1 - t12) * 3.5 + t23 * 4.5);
    if (s2Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.12, 0.57);
      el.layers.s2Scene.style.transform = `translate3d(${(lerp(22, -22, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s2Near.style.transform = `translate3d(${(lerp(-34, 8, drift) + px * 22).toFixed(1)}px, ${(lerp(16, 44, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 3: Concert Keyboard (Act 4 Practice: 0.49 -> 0.74)
    const s3Op = t23 * (1 - t34);
    setScene(el.scenes[2], s3Op, rm ? 1.0 : lerp(1.10, 1.0, t23) + t34 * 0.10, rm ? 0 : (1 - t23) * 3.5 + t34 * 4.5);
    if (s3Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.49, 0.74);
      el.layers.s3Scene.style.transform = `translate3d(${(lerp(-18, 16, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s3Mid.style.transform = `translate3d(${(lerp(-28, 16, drift) + px * 16).toFixed(1)}px, ${(lerp(22, 6, drift) + py * 9).toFixed(1)}px, 0)`;
      el.layers.s3Near.style.transform = `translate3d(${(lerp(-34, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(12, 38, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 4: Mahogany Sheet Music Desk (Act 5 A4 Sheet: 0.66 -> 0.85)
    const s4Op = p < 0.852 ? t34 : 0;
    setScene(el.scenes[3], s4Op, rm ? 1.0 : lerp(1.10, 1.0, t34), rm ? 0 : (1 - t34) * 3.5);
    if (s4Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.66, 0.85);
      el.layers.s4Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(lerp(18, -18, drift) - py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s4Near.style.transform = `translate3d(${(lerp(28, 4, drift) + px * 22).toFixed(1)}px, ${(lerp(-16, 22, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 5: Concert Hall Finale (Act 6: 0.85 -> 1.00)
    const s5Op = p >= 0.85 ? 1 : 0;
    setScene(el.scenes[4], s5Op, 1.0, 0);
    if (s5Op > 0.004) {
      const drift = rm ? 0 : seg(p, 0.85, 1.0);
      el.layers.s5Scene.style.transform = `translate3d(${(-px * 5).toFixed(1)}px, ${(-64 - drift * 12 - py * 4).toFixed(1)}px, 0) scale(${(1.06 - drift * 0.03).toFixed(3)})`;
      el.layers.s5Mid.style.transform = `translate3d(${(px * 12).toFixed(1)}px, ${(lerp(116, 94, drift) + py * 7).toFixed(1)}px, 0)`;
      el.layers.s5Near.style.transform = `translate3d(${(px * 18).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
    }

    // Velvet concert curtains closing over Act 5 & parting grandly for Act 6 Finale
    if (p >= 0.81 && p < 0.895) {
      el.curtainWrap.classList.add('is-active');
      const openAmt = t45 <= 0.5 ? lerp(56, 0, smoothstep(0, 0.5, t45)) : lerp(0, 56, smoothstep(0.5, 1.0, t45));
      el.curtainL.style.transform = `translate3d(${(-openAmt).toFixed(2)}%, 0, 0)`;
      el.curtainR.style.transform = `translate3d(${openAmt.toFixed(2)}%, 0, 0)`;
    } else {
      el.curtainWrap.classList.remove('is-active');
    }

    // ==============================================================
    // 3D TRAVELING HERO OBJECTS CHOREOGRAPHY
    // ==============================================================

    // Object A: MP3 Capsule (Act 2: 0.14 -> 0.37, glides left & dissolves as its spectrum morphs into Falling Notes!)
    const mp3In = smoothstep(0.14, 0.22, p);
    const mp3Out = smoothstep(0.31, 0.37, p);
    const mp3Op = mp3In * (1 - mp3Out);
    el.objs.mp3.classList.toggle('is-active', mp3Op > 0.01);
    el.objs.mp3.style.opacity = mp3Op.toFixed(3);
    if (mp3Op > 0.01) {
      const txVw = narrow ? 0 : lerp(24, 22, mp3In) - mp3Out * 24;
      const tyVh = narrow ? 15 : lerp(6, 0, mp3In);
      const ry = rm ? -7 : lerp(-18, -5, mp3In) + mp3Out * 14 + px * 6;
      const rx = rm ? 2 : lerp(6, 1, mp3In) - py * 5;
      const sc = lerp(0.86, 1.0, mp3In) * lerp(1.0, 0.88, mp3Out);
      el.objs.mp3.style.transform = `translate3d(calc(-50% + ${txVw.toFixed(2)}vw), calc(-50% + ${tyVh.toFixed(2)}vh), 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    }

    // Object B: 3D Widescreen Practice iPhone (Act 4: 0.50 -> 0.72, emerges from Falling Notes on Left -> settles Right!)
    const pracIn = smoothstep(0.50, 0.58, p);
    const pracOut = smoothstep(0.66, 0.73, p);
    const pracOp = pracIn * (1 - pracOut);
    el.objs.practice.classList.toggle('is-active', pracOp > 0.01);
    el.objs.practice.style.opacity = pracOp.toFixed(3);
    if (pracOp > 0.01) {
      const txVw = narrow ? 0 : lerp(-12, 22, easeOutCubic(pracIn)) + pracOut * 8;
      const tyVh = narrow ? 18 : lerp(8, 0, pracIn);
      const ry = rm ? -6 : lerp(18, -6, easeOutCubic(pracIn)) + px * 5;
      const rx = rm ? 2 : lerp(8, 1, pracIn) - py * 4;
      const sc = lerp(0.76, 1.0, easeOutCubic(pracIn)) * lerp(1.0, 0.88, pracOut);
      el.objs.practice.style.transform = `translate3d(calc(-50% + ${txVw.toFixed(2)}vw), calc(-50% + ${tyVh.toFixed(2)}vh), 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    }

    // Object C: 3D Printable A4 Sheet Music (Act 5: 0.67 -> 0.89, unfolds on Left -> FLIES RIGHTWARD INTO FINALE IPHONE!)
    const sheetIn = smoothstep(0.67, 0.74, p);
    const flyToPhone = smoothstep(0.81, 0.895, p);
    const sheetOp = sheetIn * (1 - smoothstep(0.86, 0.905, p));
    el.objs.sheet.classList.toggle('is-active', sheetOp > 0.01);
    el.objs.sheet.style.opacity = sheetOp.toFixed(3);
    if (sheetOp > 0.01) {
      const txVw = narrow ? 0 : lerp(-22, 23, easeOutCubic(flyToPhone));
      const tyVh = narrow ? 18 : lerp(4, 0, sheetIn);
      const ry = rm ? 7 : lerp(22, 7, sheetIn) - flyToPhone * 26 + px * 6;
      const rx = rm ? 2 : lerp(10, 2, sheetIn) - py * 4;
      const rz = rm ? -3 : lerp(-8, -3, sheetIn) + flyToPhone * 6;
      const sc = lerp(0.78, 1.0, sheetIn) * lerp(1.0, 0.42, flyToPhone);
      el.objs.sheet.style.transform = `translate3d(calc(-50% + ${txVw.toFixed(2)}vw), calc(-50% + ${tyVh.toFixed(2)}vh), 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    }

    // Finale iPhone 3D tilt (Act 6)
    if (el.objs.finalePhone && p > 0.84) {
      const fIn = smoothstep(0.86, 0.94, p);
      const ry = rm ? -5 : lerp(-22, -5, fIn) + px * 6;
      const rx = rm ? 2 : lerp(8, 1, fIn) - py * 4;
      el.objs.finalePhone.style.transform = `rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${lerp(0.88, 1.0, fIn).toFixed(3)})`;
    }

    // ==============================================================
    // KINETIC STORY COPY BEATS (ACTS 2 -> 6)
    // ==============================================================
    animateBeat('b2', smoothstep(0.16, 0.225, p), smoothstep(0.31, 0.345, p), rm);
    animateBeat('b3', smoothstep(0.35, 0.415, p), smoothstep(0.495, 0.53, p), rm);
    animateBeat('b4', smoothstep(0.53, 0.59, p), smoothstep(0.665, 0.70, p), rm);
    animateBeat('b5', smoothstep(0.695, 0.75, p), smoothstep(0.815, 0.845, p), rm);
    animateBeat('b6', smoothstep(0.875, 0.935, p), 0, rm);

    // Draw 60fps continuous morph canvas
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
      render(currentP, 1.25);
      const visibleImgs = Array.from(document.querySelectorAll('#stage img, #morph-objects .is-active img, .finale-split.is-active img')).filter((img) => {
        const s = img.closest('.scene, .wipe-layer');
        return !s || s.classList.contains('is-active');
      });
      Promise.all([
        ...visibleImgs.map(waitImg),
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      ]).then(() => {
        render(currentP, 1.25);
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

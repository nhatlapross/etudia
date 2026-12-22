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
    header: document.getElementById('corner-header'),
    brandHome: document.getElementById('brand-home'),
    langToggle: document.getElementById('lang-toggle'),
    rail: document.getElementById('chapter-rail'),
    railDots: Array.from(document.querySelectorAll('.rail-dot')),
    dialog: document.getElementById('download-dialog'),
    openTop: document.getElementById('open-download-top'),
    openFinale: document.getElementById('open-download-finale'),
    closeDialog: document.getElementById('close-download'),
    heroOverlay: document.getElementById('hero-overlay'),
    flare: document.getElementById('cinema-flare'),
    dustCanvas: document.getElementById('dust-canvas'),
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
    beats: {
      b2: document.getElementById('beat-2'),
      b3: document.getElementById('beat-3'),
      b4: document.getElementById('beat-4'),
      b5: document.getElementById('beat-5'),
    },
    phones: {
      p2: document.getElementById('phone-2'),
      p3: document.getElementById('phone-3'),
      p4: document.getElementById('phone-4'),
      sheet: document.getElementById('sheet-card'),
    },
  };

  // Split every .kinetic-heading into masked per-word spans for staggered kinetic reveals
  function prepareKineticHeadings() {
    document.querySelectorAll('.kinetic-heading').forEach((h) => {
      const words = h.textContent.trim().split(/\s+/);
      h.innerHTML = words
        .map((w, i) => `<span class="k-mask"><span class="k-word" data-wi="${i}">${w}</span></span>`)
        .join(' ');
    });
  }
  prepareKineticHeadings();

  // Cache animated word/chip elements per beat
  const beatMeta = {};
  Object.entries(el.beats).forEach(([key, node]) => {
    beatMeta[key] = {
      words: Array.from(node.querySelectorAll('.k-word')),
      bodies: Array.from(node.querySelectorAll('.kinetic-body')),
      chips: Array.from(node.querySelectorAll('.chip')),
      visual: node.querySelector('.beat-visual'),
      eyebrow: node.querySelector('.chapter-eyebrow'),
    };
  });

  // Language sync shared with privacy.html & support.html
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

  // Chapter rail smooth scroll targets
  const CHAPTER_STOPS = [0.0, 0.28, 0.50, 0.72, 0.95];
  el.railDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const idx = parseInt(dot.dataset.chapter, 10) || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: maxScroll * CHAPTER_STOPS[idx],
        behavior: reducedMotion() ? 'auto' : 'smooth',
      });
    });
  });

  // Dialog & scroll-home wiring
  const openDialog = () => {
    if (el.dialog && typeof el.dialog.showModal === 'function') el.dialog.showModal();
  };
  el.openTop.addEventListener('click', openDialog);
  el.openFinale.addEventListener('click', openDialog);
  el.closeDialog.addEventListener('click', () => el.dialog.close());
  el.dialog.addEventListener('click', (e) => {
    const rect = el.dialog.getBoundingClientRect();
    const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!inside) el.dialog.close();
  });
  el.brandHome.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });

  // ==========================================================
  // Live WebAudio Concert Grand Mini-Piano in Chapter 5 Finale
  // ==========================================================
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

    // Rich warm grand-piano harmonic stack (fundamental + 2nd + 3rd + subtle 4th)
    const harmonics = [
      { mult: 1, gain: 1.0, type: 'triangle' },
      { mult: 2, gain: 0.42, type: 'sine' },
      { mult: 3, gain: 0.16, type: 'sine' },
      { mult: 4, gain: 0.06, type: 'sine' },
    ];
    harmonics.forEach(({ mult, gain, type }) => {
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
      const seq = ['C4', 'E4', 'G4', 'B4', 'C5'];
      seq.forEach((n, idx) => {
        setTimeout(() => {
          const k = pianoKeys.find((b) => b.dataset.note === n);
          triggerPianoKey(k);
        }, idx * 145);
      });
    });
  }

  window.addEventListener('keydown', (e) => {
    if (currentP < 0.84 || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const match = pianoKeys.find((b) => b.dataset.key === e.key.toLowerCase());
    if (match) triggerPianoKey(match);
  });

  // ==========================================================
  // Ambient Golden Concert Dust Motes (Canvas2D, ultra-light)
  // ==========================================================
  let dustMotes = [];
  let dustCtx = null;
  function initDust() {
    if (!el.dustCanvas || isScreenshot || reducedMotion()) return;
    dustCtx = el.dustCanvas.getContext('2d');
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      el.dustCanvas.width = Math.floor(window.innerWidth * dpr);
      el.dustCanvas.height = Math.floor(window.innerHeight * dpr);
      dustCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });
    dustMotes = Array.from({ length: 34 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.9 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 8,
      vy: -6 - Math.random() * 12,
      a: 0.14 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function stepDust(dt, nowSec, px, py) {
    if (!dustCtx || !dustMotes.length) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    dustCtx.clearRect(0, 0, w, h);
    for (const m of dustMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -12) { m.y = h + 12; m.x = Math.random() * w; }
      if (m.x < -12) m.x = w + 12;
      if (m.x > w + 12) m.x = -12;
      const shimmer = 0.65 + 0.35 * Math.sin(nowSec * 1.6 + m.phase);
      const dx = m.x - px * 18;
      const dy = m.y - py * 12;
      dustCtx.beginPath();
      dustCtx.arc(dx, dy, m.r, 0, Math.PI * 2);
      dustCtx.fillStyle = `rgba(244, 212, 138, ${(m.a * shimmer).toFixed(3)})`;
      dustCtx.fill();
    }
  }

  // Pointer parallax (desktop fine pointer only)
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

  // Kinetic staggered text & device entrance per beat
  function animateBeat(key, inT, outT, rm) {
    const beatEl = el.beats[key];
    const meta = beatMeta[key];
    const alpha = inT * (1 - outT);
    const visible = alpha > 0.01;

    beatEl.classList.toggle('is-active', visible);
    beatEl.style.opacity = alpha.toFixed(3);

    const exitY = rm ? 0 : -outT * 24;
    if (key === 'b5') {
      beatEl.style.transform = `translate3d(-50%, ${exitY.toFixed(1)}px, 0)`;
    } else {
      beatEl.style.transform = `translate3d(0, ${exitY.toFixed(1)}px, 0)`;
    }

    if (!visible) return;

    // Eyebrow hairline rule draw
    if (meta.eyebrow) {
      const ruleP = rm || isScreenshot ? 1 : easeOutCubic(clamp01(inT * 1.35));
      meta.eyebrow.style.setProperty('--rule-p', ruleP.toFixed(3));
    }

    // Per-word kinetic masked rise
    meta.words.forEach((wordEl) => {
      if (rm || isScreenshot) {
        wordEl.style.transform = 'translate3d(0, 0, 0)';
        wordEl.style.opacity = '1';
        wordEl.style.filter = 'none';
        return;
      }
      const wi = parseInt(wordEl.dataset.wi, 10) || 0;
      const delay = Math.min(0.42, wi * 0.065);
      const wt = easeOutCubic(clamp01((inT - delay) / Math.max(0.25, 1 - delay)));
      const ty = lerp(112, 0, wt);
      const bl = lerp(5, 0, wt);
      wordEl.style.transform = `translate3d(0, ${ty.toFixed(1)}%, 0)`;
      wordEl.style.opacity = clamp01(wt * 1.25).toFixed(3);
      wordEl.style.filter = bl > 0.2 ? `blur(${bl.toFixed(1)}px)` : 'none';
    });

    // Body copy gentle glide
    meta.bodies.forEach((bodyEl) => {
      if (rm || isScreenshot) {
        bodyEl.style.transform = 'none';
        bodyEl.style.opacity = '1';
        return;
      }
      const bt = easeOutCubic(clamp01((inT - 0.16) / 0.72));
      bodyEl.style.transform = `translate3d(0, ${lerp(22, 0, bt).toFixed(1)}px, 0)`;
      bodyEl.style.opacity = bt.toFixed(3);
    });

    // Feature chips cascade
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

  function render(p) {
    const rm = reducedMotion();
    const px = rm ? 0 : smoothPtrX;
    const py = rm ? 0 : smoothPtrY;

    // Header & Chapter Rail visibility
    const showHeader = p > 0.04;
    el.header.classList.toggle('is-visible', showHeader);
    el.header.inert = !showHeader;
    if (el.rail) el.rail.classList.toggle('is-visible', showHeader);

    // Highlight active chapter pip
    const activeChapter = p < 0.17 ? 0 : p < 0.39 ? 1 : p < 0.61 ? 2 : p < 0.83 ? 3 : 4;
    el.railDots.forEach((dot, idx) => dot.classList.toggle('is-active', idx === activeChapter));

    // Smooth cinematic cross-dolly transition windows:
    // T1: 0.13 -> 0.21 (S1 -> S2)
    // T2: 0.35 -> 0.43 (S2 -> S3)
    // T3: 0.57 -> 0.65 (S3 -> S4)
    // T4: 0.79 -> 0.87 (S4 -> S5 velvet concert curtains)
    const t1 = smoothstep(0.13, 0.21, p);
    const t2 = smoothstep(0.35, 0.43, p);
    const t3 = smoothstep(0.57, 0.65, p);
    const t4 = seg(p, 0.79, 0.87);

    // Anamorphic champagne light sweep peaking at T1, T2, T3 midpoints
    const flare1 = Math.sin(t1 * Math.PI);
    const flare2 = Math.sin(t2 * Math.PI);
    const flare3 = Math.sin(t3 * Math.PI);
    const flareAmt = rm ? 0 : Math.max(flare1, flare2, flare3);
    if (el.flare) {
      el.flare.style.opacity = (flareAmt * 0.72).toFixed(3);
      const shiftX = flare1 >= flare2 && flare1 >= flare3
        ? lerp(-24, 24, t1)
        : flare2 >= flare3
          ? lerp(24, -24, t2)
          : 0;
      el.flare.style.transform = `translate3d(${shiftX.toFixed(1)}vw, 0, 0)`;
    }

    // Hero cover overlay (p = 0.00 -> 0.13)
    const heroAlpha = 1 - smoothstep(0.035, 0.125, p);
    el.heroOverlay.classList.toggle('is-active', heroAlpha > 0.01);
    el.heroOverlay.style.opacity = heroAlpha.toFixed(3);
    el.heroOverlay.style.transform = rm ? 'none' : `translate3d(0, ${(-seg(p, 0, 0.125) * 26).toFixed(1)}px, 0)`;

    // Scene 1: Cover (0.00 -> 0.21)
    const s1Op = 1 - t1;
    const s1Scale = rm ? 1.0 : lerp(1.0, 1.11, t1);
    setScene(el.scenes[0], s1Op, s1Scale, rm ? 0 : t1 * 4.5);
    if (s1Op > 0.004) {
      const lp = seg(p, 0.0, 0.21);
      const drift = rm ? 0 : lp;
      el.layers.s1Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(-drift * 20 - py * 5).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.06).toFixed(3)})`;
      el.layers.s1Title.style.transform = `translate3d(${(-px * 12).toFixed(1)}px, ${(-drift * 96 - py * 8).toFixed(1)}px, 0) scale(${(1 + drift * 0.08).toFixed(3)})`;
      el.layers.s1Title.style.opacity = (1 - smoothstep(0.055, 0.155, p)).toFixed(3);
      el.layers.s1Mid.style.transform = `translate3d(${(px * 16).toFixed(1)}px, ${(drift * 48 + py * 10).toFixed(1)}px, 0) scale(${(1.0 + drift * 0.10).toFixed(3)})`;
      el.layers.s1Near.style.transform = `translate3d(${(px * 26 + drift * 24).toFixed(1)}px, ${(drift * 68 + py * 14).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.11).toFixed(3)})`;
    }

    // Scene 2: Mic & MIDI (0.13 -> 0.43)
    const s2Op = t1 * (1 - t2);
    const s2Scale = rm ? 1.0 : lerp(1.10, 1.0, t1) + t2 * 0.10;
    setScene(el.scenes[1], s2Op, s2Scale, rm ? 0 : (1 - t1) * 3.5 + t2 * 4.5);
    if (s2Op > 0.004) {
      const lp = seg(p, 0.13, 0.43);
      const drift = rm ? 0 : lp;
      el.layers.s2Scene.style.transform = `translate3d(${(lerp(18, -18, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s2Near.style.transform = `translate3d(${(lerp(-34, -4, drift) + px * 24).toFixed(1)}px, ${(lerp(18, 46, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 3: 3D Hands & 23 Units (0.35 -> 0.65)
    const s3Op = t2 * (1 - t3);
    const s3Scale = rm ? 1.0 : lerp(1.10, 1.0, t2) + t3 * 0.10;
    setScene(el.scenes[2], s3Op, s3Scale, rm ? 0 : (1 - t2) * 3.5 + t3 * 4.5);
    if (s3Op > 0.004) {
      const lp = seg(p, 0.35, 0.65);
      const drift = rm ? 0 : lp;
      el.layers.s3Scene.style.transform = `translate3d(${(lerp(-18, 16, drift) - px * 7).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s3Mid.style.transform = `translate3d(${(lerp(-30, 18, drift) + px * 16).toFixed(1)}px, ${(lerp(24, 6, drift) + py * 9).toFixed(1)}px, 0)`;
      el.layers.s3Near.style.transform = `translate3d(${(lerp(-38, 0, drift) + px * 24).toFixed(1)}px, ${(lerp(10, 40, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 4: Import & Printable A4 (0.57 -> 0.83)
    const s4Op = p < 0.832 ? t3 : 0;
    const s4Scale = rm ? 1.0 : lerp(1.10, 1.0, t3);
    setScene(el.scenes[3], s4Op, s4Scale, rm ? 0 : (1 - t3) * 3.5);
    if (s4Op > 0.004) {
      const lp = seg(p, 0.57, 0.83);
      const drift = rm ? 0 : lp;
      el.layers.s4Scene.style.transform = `translate3d(${(-px * 7).toFixed(1)}px, ${(lerp(18, -18, drift) - py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s4Near.style.transform = `translate3d(${(lerp(32, 4, drift) + px * 24).toFixed(1)}px, ${(lerp(-16, 22, drift) + py * 12).toFixed(1)}px, 0)`;
    }

    // Scene 5: Concert Hall Finale (swaps cleanly behind closed velvet curtains at p = 0.83)
    const s5Op = p >= 0.83 ? 1 : 0;
    setScene(el.scenes[4], s5Op, 1.0, 0);
    if (s5Op > 0.004) {
      const lp = seg(p, 0.83, 1.0);
      const drift = rm ? 0 : lp;
      el.layers.s5Scene.style.transform = `translate3d(${(-px * 5).toFixed(1)}px, ${(-66 - drift * 12 - py * 4).toFixed(1)}px, 0) scale(${(1.06 - drift * 0.03).toFixed(3)})`;
      el.layers.s5Mid.style.transform = `translate3d(${(px * 12).toFixed(1)}px, ${(lerp(114, 90, drift) + py * 7).toFixed(1)}px, 0)`;
      el.layers.s5Near.style.transform = `translate3d(${(px * 20).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
    }

    // Symmetrical velvet curtains closing over S4 & parting grandly for S5
    if (p >= 0.79 && p < 0.875) {
      el.curtainWrap.classList.add('is-active');
      const openAmt = t4 <= 0.5 ? lerp(56, 0, smoothstep(0, 0.5, t4)) : lerp(0, 56, smoothstep(0.5, 1.0, t4));
      el.curtainL.style.transform = `translate3d(${(-openAmt).toFixed(2)}%, 0, 0)`;
      el.curtainR.style.transform = `translate3d(${openAmt.toFixed(2)}%, 0, 0)`;
    } else {
      el.curtainWrap.classList.remove('is-active');
    }

    // Story copy + kinetic typography + 3D device choreography
    const b2In = smoothstep(0.18, 0.255, p);
    const b2Out = smoothstep(0.33, 0.365, p);
    animateBeat('b2', b2In, b2Out, rm);
    if (el.phones.p2 && b2In > 0.01) {
      const lp = seg(p, 0.18, 0.365);
      const ry = rm ? -6 : lerp(-16, -2, lp) + px * 6;
      const rx = rm ? 2 : lerp(6, -2, lp) - py * 5;
      const ty = rm ? 0 : lerp(28, -10, lp);
      el.phones.p2.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
    }

    const b3In = smoothstep(0.40, 0.475, p);
    const b3Out = smoothstep(0.55, 0.585, p);
    animateBeat('b3', b3In, b3Out, rm);
    if (el.phones.p3 && b3In > 0.01) {
      const lp = seg(p, 0.40, 0.585);
      const ry = rm ? 6 : lerp(15, 2, lp) + px * 6;
      const rx = rm ? 2 : lerp(7, -1, lp) - py * 4;
      const ty = rm ? 0 : lerp(26, -8, lp);
      el.phones.p3.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
    }

    const b4In = smoothstep(0.62, 0.695, p);
    const b4Out = smoothstep(0.77, 0.80, p);
    animateBeat('b4', b4In, b4Out, rm);
    if (el.phones.p4 && b4In > 0.01) {
      const lp = seg(p, 0.62, 0.80);
      const ry = rm ? -5 : lerp(-14, -2, lp) + px * 5;
      const rx = rm ? 2 : lerp(6, -1, lp) - py * 4;
      const ty = rm ? 0 : lerp(26, -10, lp);
      el.phones.p4.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
      if (el.phones.sheet) {
        const fan = rm ? 7 : lerp(2, 9.5, lp);
        const sx = rm ? 0 : lerp(-16, 8, lp);
        el.phones.sheet.style.transform = `translate3d(${sx.toFixed(1)}px, 0, 48px) rotate(${fan.toFixed(2)}deg)`;
      }
    }

    const b5In = smoothstep(0.85, 0.915, p);
    animateBeat('b5', b5In, 0, rm);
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
    const imgs = Array.from(document.querySelectorAll('#stage img, .iphone-frame img'));
    for (const img of imgs) {
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    }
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
      render(currentP);
      const visibleImgs = Array.from(document.querySelectorAll('#stage img, .chapter-grid.is-active img')).filter((img) => {
        const s = img.closest('.scene, .wipe-layer');
        return !s || s.classList.contains('is-active');
      });
      Promise.all([
        ...visibleImgs.map(waitImg),
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      ]).then(() => {
        render(currentP);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          document.body.id = 'screenshot-ready';
        }));
      });
      return;
    }

    initDust();
    render(currentP);
    Promise.all(beat0.map(waitImg)).then(() => {
      el.loader.classList.add('is-ready');
      setTimeout(warmDecodeOffscreen, 250);
    });

    window.addEventListener('scroll', updateTargetFromScroll, { passive: true });
    window.addEventListener('resize', () => render(currentP), { passive: true });

    let lastTime = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (reducedMotion()) {
        currentP = targetP;
        smoothPtrX = 0;
        smoothPtrY = 0;
      } else {
        const k = 1 - Math.exp(-9.5 * dt);
        currentP += (targetP - currentP) * k;
        smoothPtrX += (ptrX - smoothPtrX) * (1 - Math.exp(-6.5 * dt));
        smoothPtrY += (ptrY - smoothPtrY) * (1 - Math.exp(-6.5 * dt));
        stepDust(dt, now / 1000, smoothPtrX, smoothPtrY);
      }
      render(currentP);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  boot();
})();

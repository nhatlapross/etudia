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
  const seg = (p, a, b) => clamp01((p - a) / (b - a));

  const el = {
    loader: document.getElementById('stage-loader'),
    header: document.getElementById('corner-header'),
    brandHome: document.getElementById('brand-home'),
    langToggle: document.getElementById('lang-toggle'),
    dialog: document.getElementById('download-dialog'),
    openTop: document.getElementById('open-download-top'),
    openFinale: document.getElementById('open-download-finale'),
    closeDialog: document.getElementById('close-download'),
    scenes: [1, 2, 3, 4, 5].map((n) => document.getElementById(`scene-${n}`)),
    layers: {
      s1Scene: document.getElementById('s1-scene'),
      s1Title: document.getElementById('s1-title-wrap'),
      s1Mid: document.getElementById('s1-mid'),
      s1Near: document.getElementById('s1-near'),
      s2Scene: document.getElementById('s2-scene'),
      s2Mid: document.getElementById('s2-mid'),
      s2Near: document.getElementById('s2-near'),
      s3Scene: document.getElementById('s3-scene'),
      s3Mid: document.getElementById('s3-mid'),
      s3Near: document.getElementById('s3-near'),
      s4Scene: document.getElementById('s4-scene'),
      s4Mid: document.getElementById('s4-mid'),
      s4Near: document.getElementById('s4-near'),
      s5Scene: document.getElementById('s5-scene'),
      s5Mid: document.getElementById('s5-mid'),
      s5Near: document.getElementById('s5-near'),
    },
    pillarWrap: document.getElementById('wipe-pillar-wrap'),
    pillar: document.getElementById('wipe-pillar'),
    lipWrap: document.getElementById('wipe-lip-wrap'),
    lip: document.getElementById('wipe-lip'),
    curtainWrap: document.getElementById('curtain-wrap'),
    curtainL: document.getElementById('curtain-left'),
    curtainR: document.getElementById('curtain-right'),
    beats: {
      b2: document.getElementById('beat-2'),
      b3: document.getElementById('beat-3'),
      b4: document.getElementById('beat-4'),
      b5: document.getElementById('beat-5'),
    },
  };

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

  function setSceneState(sceneEl, active, clipPath = 'none') {
    sceneEl.classList.toggle('is-active', active);
    sceneEl.style.clipPath = active ? clipPath : 'none';
    sceneEl.style.visibility = active ? 'visible' : 'hidden';
  }

  function setBeat(beatEl, alpha, ty) {
    const visible = alpha > 0.01;
    beatEl.classList.toggle('is-active', visible);
    beatEl.style.opacity = alpha.toFixed(3);
    beatEl.style.transform = beatEl.id === 'beat-5'
      ? (window.innerWidth <= 720
        ? `translate3d(0, ${ty.toFixed(1)}px, 0)`
        : `translate3d(-50%, ${ty.toFixed(1)}px, 0)`)
      : `translate3d(0, ${ty.toFixed(1)}px, 0)`;
  }

  function clearFilter(node) {
    if (node.style.filter !== 'none') node.style.filter = 'none';
  }

  function render(p) {
    const rm = reducedMotion();
    const px = rm ? 0 : smoothPtrX;
    const py = rm ? 0 : smoothPtrY;

    // Minimal bar-free header hidden cleanly at p = 0
    const showHeader = p > 0.04;
    el.header.classList.toggle('is-visible', showHeader);
    el.header.inert = !showHeader;

    // Transitions (strictly one-way wipes or symmetrical parting curtains)
    // T1: 0.13 -> 0.21 (S1 -> S2 lateral pillar wipe L->R)
    // T2: 0.35 -> 0.43 (S2 -> S3 lateral pillar wipe R->L)
    // T3: 0.57 -> 0.65 (S3 -> S4 vertical music-rail lift wipe)
    // T4: 0.79 -> 0.87 (S4 -> S5 symmetrical parting velvet curtains)
    const t1 = seg(p, 0.13, 0.21);
    const t2 = seg(p, 0.35, 0.43);
    const t3 = seg(p, 0.57, 0.65);
    const t4 = seg(p, 0.79, 0.87);

    // Scene 1: Cover (0.00 -> 0.21)
    const s1Active = p < 0.21;
    setSceneState(el.scenes[0], s1Active);
    if (s1Active) {
      const lp = seg(p, 0.0, 0.21);
      const drift = rm ? 0 : lp;
      el.layers.s1Scene.style.transform = `translate3d(${(-px * 6).toFixed(1)}px, ${(-drift * 18 - py * 4).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.06).toFixed(3)})`;
      el.layers.s1Title.style.transform = `translate3d(${(-px * 11).toFixed(1)}px, ${(-drift * 88 - py * 7).toFixed(1)}px, 0)`;
      el.layers.s1Title.style.opacity = (1 - smoothstep(0.05, 0.15, p)).toFixed(3);
      // Outward +tx / +ty allowed; inward kept grounded
      el.layers.s1Mid.style.transform = `translate3d(${(px * 14).toFixed(1)}px, ${(drift * 42 + py * 9).toFixed(1)}px, 0) scale(${(1.0 + drift * 0.09).toFixed(3)})`;
      el.layers.s1Near.style.transform = `translate3d(${(px * 24 + drift * 22).toFixed(1)}px, ${(drift * 64 + py * 14).toFixed(1)}px, 0) scale(${(1.02 + drift * 0.10).toFixed(3)})`;
      clearFilter(el.layers.s1Mid);
      clearFilter(el.layers.s1Near);
    }

    // Scene 2: Mic & MIDI (0.13 -> 0.43)
    const s2Active = p >= 0.13 && p < 0.43;
    let s2Clip = 'none';
    if (p >= 0.13 && p < 0.21) {
      const pct = lerp(100, 0, t1);
      s2Clip = `inset(0 ${pct.toFixed(2)}% 0 0)`;
    }
    setSceneState(el.scenes[1], s2Active, s2Clip);
    if (s2Active) {
      const lp = seg(p, 0.13, 0.43);
      const drift = rm ? 0 : lp;
      el.layers.s2Scene.style.transform = `translate3d(${(lerp(18, -18, drift) - px * 6).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s2Near.style.transform = `translate3d(${(lerp(-36, -6, drift) + px * 25).toFixed(1)}px, ${(lerp(18, 48, drift) + py * 14).toFixed(1)}px, 0)`;
    }

    // Scene 3: 3D Hands & 23 Units (0.35 -> 0.65)
    const s3Active = p >= 0.35 && p < 0.65;
    let s3Clip = 'none';
    if (p >= 0.35 && p < 0.43) {
      const pct = lerp(100, 0, t2);
      s3Clip = `inset(0 0 0 ${pct.toFixed(2)}%)`;
    }
    setSceneState(el.scenes[2], s3Active, s3Clip);
    if (s3Active) {
      const lp = seg(p, 0.35, 0.65);
      const drift = rm ? 0 : lp;
      el.layers.s3Scene.style.transform = `translate3d(${(lerp(-18, 16, drift) - px * 6).toFixed(1)}px, ${(-py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s3Mid.style.transform = `translate3d(${(lerp(-34, 18, drift) + px * 16).toFixed(1)}px, ${(lerp(24, 6, drift) + py * 9).toFixed(1)}px, 0)`;
      el.layers.s3Near.style.transform = `translate3d(${(lerp(-40, 0, drift) + px * 26).toFixed(1)}px, ${(lerp(10, 42, drift) + py * 14).toFixed(1)}px, 0)`;
    }

    // Scene 4: Import & A4 PDF (0.57 -> 0.83)
    const s4Active = p >= 0.57 && p < 0.832;
    let s4Clip = 'none';
    if (p >= 0.57 && p < 0.65) {
      const pct = lerp(100, 0, t3);
      s4Clip = `inset(${pct.toFixed(2)}% 0 0 0)`;
    }
    setSceneState(el.scenes[3], s4Active, s4Clip);
    if (s4Active) {
      const lp = seg(p, 0.57, 0.83);
      const drift = rm ? 0 : lp;
      el.layers.s4Scene.style.transform = `translate3d(${(-px * 6).toFixed(1)}px, ${(lerp(18, -18, drift) - py * 5).toFixed(1)}px, 0) scale(1.06)`;
      el.layers.s4Near.style.transform = `translate3d(${(lerp(34, 4, drift) + px * 26).toFixed(1)}px, ${(lerp(-18, 24, drift) + py * 14).toFixed(1)}px, 0)`;
    }

    // Scene 5: Concert Hall Finale (swaps cleanly behind closed curtains at p = 0.83)
    const s5Active = p >= 0.83;
    setSceneState(el.scenes[4], s5Active);
    if (s5Active) {
      const lp = seg(p, 0.83, 1.0);
      const drift = rm ? 0 : lp;
      el.layers.s5Scene.style.transform = `translate3d(${(-px * 5).toFixed(1)}px, ${(-64 - drift * 12 - py * 4).toFixed(1)}px, 0) scale(${(1.06 - drift * 0.03).toFixed(3)})`;
      el.layers.s5Mid.style.transform = `translate3d(${(px * 12).toFixed(1)}px, ${(lerp(110, 86, drift) + py * 7).toFixed(1)}px, 0)`;
      el.layers.s5Near.style.transform = `translate3d(${(px * 20).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
    }

    // Opaque vertical pillar wipe (T1: L->R, T2: R->L)
    if (p >= 0.13 && p < 0.21) {
      el.pillarWrap.classList.add('is-active');
      const xVw = lerp(-36, 136, t1);
      el.pillar.style.transform = `translate3d(calc(${xVw.toFixed(2)}vw - 50vw - 50%), 0, 0)`;
    } else if (p >= 0.35 && p < 0.43) {
      el.pillarWrap.classList.add('is-active');
      const xVw = lerp(136, -36, t2);
      el.pillar.style.transform = `translate3d(calc(${xVw.toFixed(2)}vw - 50vw - 50%), 0, 0)`;
    } else {
      el.pillarWrap.classList.remove('is-active');
    }

    // Opaque horizontal music-rail lift wipe (T3: bottom -> top)
    if (p >= 0.57 && p < 0.65) {
      el.lipWrap.classList.add('is-active');
      const yVh = lerp(136, -36, t3);
      el.lip.style.transform = `translate3d(0, calc(${yVh.toFixed(2)}vh - 50vh - 50%), 0)`;
    } else {
      el.lipWrap.classList.remove('is-active');
    }

    // Symmetrical velvet curtains closing over S4, swapping to S5 at t4 = 0.5, parting cleanly
    if (p >= 0.79 && p < 0.875) {
      el.curtainWrap.classList.add('is-active');
      const openAmt = t4 <= 0.5 ? lerp(56, 0, smoothstep(0, 0.5, t4)) : lerp(0, 56, smoothstep(0.5, 1.0, t4));
      el.curtainL.style.transform = `translate3d(${(-openAmt).toFixed(2)}%, 0, 0)`;
      el.curtainR.style.transform = `translate3d(${openAmt.toFixed(2)}%, 0, 0)`;
    } else {
      el.curtainWrap.classList.remove('is-active');
    }

    // Copy beat visibility strictly inside calm rest windows
    const b2a = smoothstep(0.195, 0.23, p) * (1 - smoothstep(0.325, 0.355, p));
    const b3a = smoothstep(0.415, 0.45, p) * (1 - smoothstep(0.545, 0.575, p));
    const b4a = smoothstep(0.635, 0.67, p) * (1 - smoothstep(0.765, 0.795, p));
    const b5a = smoothstep(0.855, 0.89, p);

    setBeat(el.beats.b2, b2a, rm ? 0 : lerp(18, -10, seg(p, 0.195, 0.355)));
    setBeat(el.beats.b3, b3a, rm ? 0 : lerp(18, -10, seg(p, 0.415, 0.575)));
    setBeat(el.beats.b4, b4a, rm ? 0 : lerp(18, -10, seg(p, 0.635, 0.795)));
    setBeat(el.beats.b5, b5a, rm ? 0 : lerp(14, 0, seg(p, 0.855, 0.94)));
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
    const imgs = Array.from(document.querySelectorAll('img.layer, img.wipe-pillar, img.wipe-lip, img.curtain-half'));
    for (const img of imgs) {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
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
      const visibleImgs = Array.from(document.querySelectorAll('#stage img')).filter((img) => {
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
        const k = 1 - Math.exp(-10 * dt);
        currentP += (targetP - currentP) * k;
        smoothPtrX += (ptrX - smoothPtrX) * (1 - Math.exp(-7 * dt));
        smoothPtrY += (ptrY - smoothPtrY) * (1 - Math.exp(-7 * dt));
      }
      render(currentP);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  boot();
})();

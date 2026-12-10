/* Samiha Farhat Fiza — portfolio interactions */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- year ---------- */
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- nav: background on scroll + active section ---------- */
  const nav = document.querySelector('.nav');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 30);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const toggle = document.querySelector('.nav__toggle');
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open);
    toggle.textContent = open ? 'close' : 'menu';
  });

  const links = [...document.querySelectorAll('.nav__links a')];
  links.forEach(l => l.addEventListener('click', () => {
    nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.textContent = 'menu';
  }));
  const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(l => l.classList.toggle('is-active', l.getAttribute('href') === '#' + e.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach(s => sectionObserver.observe(s));

  /* ---------- reveal on scroll ---------- */
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); revealObserver.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = (i % 4) * 70 + 'ms';
    revealObserver.observe(el);
  });

  /* ---------- typed interests ---------- */
  const words = ['cybersecurity', 'robotics', 'research', 'computational biology', 'binary exploitation', 'embedded systems'];
  const typed = document.getElementById('typed');
  if (!reduceMotion && typed) {
    let w = 0, c = words[0].length, deleting = true;
    const tick = () => {
      const word = words[w];
      c += deleting ? -1 : 1;
      typed.textContent = word.slice(0, c);
      let delay = deleting ? 45 : 85;
      if (!deleting && c === word.length) { deleting = true; delay = 1900; }
      else if (deleting && c === 0) { deleting = false; w = (w + 1) % words.length; delay = 300; }
      setTimeout(tick, delay);
    };
    setTimeout(tick, 2200);
  }

  /* ---------- DNA double helix (backbones of binary, paired bases) ---------- */
  const canvas = document.getElementById('helix');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, t = 0;
    let tiltTarget = 0, tilt = 0;
    const bits = Array.from({ length: 400 }, () => (Math.random() > 0.5 ? '1' : '0'));

    const SILVER = [232, 236, 241], TEAL = [79, 209, 197], GOLD = [201, 169, 110];
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    // base pairs: each rung is two coloured halves that meet in the middle (like A–T / G–C)
    const PAIRS = [[TEAL, SILVER], [SILVER, TEAL], [GOLD, SILVER], [SILVER, GOLD], [SILVER, SILVER]];
    const pairOf = Array.from({ length: 400 }, () => {
      const r = Math.random();
      return r < 0.22 ? 0 : r < 0.44 ? 1 : r < 0.56 ? 2 : r < 0.68 ? 3 : 4;
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', e => {
      tiltTarget = (e.clientX / window.innerWidth - 0.5) * 0.25;
    }, { passive: true });

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      tilt += (tiltTarget - tilt) * 0.05;

      const R = Math.max(50, Math.min(W * 0.16, 104));  // helix radius
      const pitch = R * 2 * 1.75;           // one full turn; real B-DNA is ~1.7× as long as it is wide
      const twist = (Math.PI * 2) / pitch;
      const dy = 5;                         // backbone sampling (smooth curves)
      const every = Math.max(2, Math.round(pitch / 10.5 / dy)); // ~10.5 base pairs per turn
      const len = H * 1.35;
      const groove = Math.PI * 0.72;        // strands offset < 180° → major & minor grooves

      ctx.save();
      ctx.translate(W * 0.55, H * 0.5);
      ctx.rotate(-0.2 + tilt);             // diagonal lean, follows the mouse a little

      // 1. sample both strands
      const A = [], B = [];
      for (let y = -len / 2, i = 0; y <= len / 2; y += dy, i++) {
        const a = y * twist + t;
        const fade = Math.max(0, 1 - Math.pow(Math.abs(y) / (len / 2), 2.2));
        A.push({ x: Math.sin(a) * R, z: Math.cos(a), y, fade, i });
        B.push({ x: Math.sin(a + groove) * R, z: Math.cos(a + groove), y, fade, i });
      }

      // 2. collect everything as depth-sorted items so the near side draws over the far side
      const items = [];
      const strand = (P, off) => {
        for (let k = 0; k < P.length - 1; k++) {
          const p = P[k], q = P[k + 1];
          items.push({ z: (p.z + q.z) / 2, kind: 'seg', p, q });
          if (k % every === 0) items.push({ z: p.z + 0.01, kind: 'bit', p, ch: bits[(p.i + off) % bits.length], off });
        }
      };
      strand(A, 0); strand(B, 200);
      for (let k = 0; k < A.length; k += every) {
        items.push({ z: (A[k].z + B[k].z) / 2 - 0.02, kind: 'rung', a: A[k], b: B[k], pair: PAIRS[pairOf[(k / every) % pairOf.length]] });
      }
      items.sort((m, n) => m.z - n.z);

      // 3. paint
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineCap = 'round';
      for (const it of items) {
        const depth = (it.z + 1) / 2;       // 0 = back … 1 = front
        if (it.kind === 'seg') {
          // sugar-phosphate backbone: thicker and brighter in front
          const f = it.p.fade;
          ctx.strokeStyle = rgba(SILVER, (0.22 + depth * 0.5) * f);
          ctx.lineWidth = 0.8 + depth * 2.2;
          ctx.beginPath(); ctx.moveTo(it.p.x, it.p.y); ctx.lineTo(it.q.x, it.q.y); ctx.stroke();
        } else if (it.kind === 'rung') {
          // base pair: two halves, small nodes where each base meets its backbone
          const { a, b, pair } = it, f = a.fade;
          const mx = (a.x + b.x) / 2, my = a.y;
          const al = (0.2 + depth * 0.45) * f;
          ctx.lineWidth = 1 + depth * 1.6;
          ctx.strokeStyle = rgba(pair[0], al);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mx - 1.5, my); ctx.stroke();
          ctx.strokeStyle = rgba(pair[1], al);
          ctx.beginPath(); ctx.moveTo(mx + 1.5, my); ctx.lineTo(b.x, b.y); ctx.stroke();
        } else {
          // binary "nucleotides" riding on the backbone
          const p = it.p, f = p.fade;
          const n = p.i / every + it.off / 10;
          const accent = n % 13 === 0 ? TEAL : n % 17 === 0 ? GOLD : SILVER;
          const s = 0.65 + depth * 0.6;
          ctx.save();
          ctx.translate(p.x, p.y); ctx.scale(s, s);
          ctx.lineWidth = 4; ctx.strokeStyle = rgba([7, 8, 10], 0.9 * f);   // dark halo keeps digits legible
          ctx.strokeText(it.ch, 0, 0);
          ctx.fillStyle = rgba(accent, (0.15 + depth * 0.8) * f);
          ctx.fillText(it.ch, 0, 0);
          ctx.restore();
        }
      }
      ctx.restore();

      // occasional bit flips keep it "alive"
      if (Math.random() < 0.3) {
        const k = Math.floor(Math.random() * bits.length);
        bits[k] = bits[k] === '1' ? '0' : '1';
      }
      t += 0.008;
      if (!reduceMotion) requestAnimationFrame(draw);
    };

    // wait for the mono font so glyphs render in it
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => draw());
  }

  /* ---------- lightbox: certificates & video ---------- */
  const dialog = document.getElementById('lightbox');
  const content = document.getElementById('lightbox-content');
  const open = node => { content.replaceChildren(node); dialog.showModal(); };
  const close = () => { dialog.close(); };

  document.querySelectorAll('[data-cert]').forEach(btn => btn.addEventListener('click', () => {
    const img = new Image();
    img.src = btn.dataset.cert;
    img.alt = 'Certificate: ' + btn.closest('.tl__body').querySelector('h3').textContent;
    open(img);
  }));
  document.querySelectorAll('[data-video]').forEach(btn => btn.addEventListener('click', () => {
    const v = document.createElement('video');
    v.src = btn.dataset.video; v.controls = true; v.autoplay = true; v.playsInline = true;
    open(v);
  }));
  dialog.querySelector('.lightbox__close').addEventListener('click', close);
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => content.replaceChildren());
})();

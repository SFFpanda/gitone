/* Samiha Farhat Fiza — portfolio interactions */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- gold sparkle: a four-point glint with a bright core and soft glow ---------- */
  const sparkle = (c, r, a) => {
    if (a <= 0.01) return;
    c.save();
    c.shadowColor = `rgba(240,205,140,${Math.min(1, a)})`; c.shadowBlur = r * 3;
    c.fillStyle = `rgba(226,192,128,${Math.min(1, a)})`;
    c.beginPath();
    c.moveTo(0, -r * 2); c.quadraticCurveTo(0, 0, r * 2, 0); c.quadraticCurveTo(0, 0, 0, r * 2);
    c.quadraticCurveTo(0, 0, -r * 2, 0); c.quadraticCurveTo(0, 0, 0, -r * 2); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = `rgba(255,248,230,${Math.min(1, a * 1.1)})`;           // white-hot core
    c.beginPath(); c.arc(0, 0, Math.max(0.6, r * 0.28), 0, Math.PI * 2); c.fill();
    if (r > 3.2) {                                                        // thin flare on the bigger ones
      c.strokeStyle = `rgba(240,210,150,${a * 0.45})`; c.lineWidth = 0.6;
      c.beginPath(); c.moveTo(-r * 4, 0); c.lineTo(r * 4, 0); c.moveTo(0, -r * 4); c.lineTo(0, r * 4); c.stroke();
    }
    c.restore();
  };

  /* ---------- year ---------- */
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- back to top (the nav is fixed, so scroll the window itself) ---------- */
  document.querySelectorAll('a[href="#top"]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    if (location.hash) history.replaceState(null, '', location.pathname);
  }));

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
  const words = ['cybersecurity', 'robotics', 'machine learning', 'research', 'computational biology', 'data science', 'binary exploitation', 'embedded systems'];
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

    const SILVER = [232, 236, 241], TEAL = [79, 209, 197], GOLD = [222, 186, 120];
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
        const pi = pairOf[(k / every) % pairOf.length];
        items.push({ z: (A[k].z + B[k].z) / 2 - 0.02, kind: 'rung', a: A[k], b: B[k], pair: PAIRS[pi] });
        // gold bases get a glint where they meet their strand
        if (pi === 2) items.push({ z: A[k].z + 0.03, kind: 'glint', p: A[k], ph: k * 1.7 });
        if (pi === 3) items.push({ z: B[k].z + 0.03, kind: 'glint', p: B[k], ph: k * 1.7 });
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
          const half = (c, x0, x1) => {
            const gold = c === GOLD;
            if (gold) { ctx.shadowColor = rgba(GOLD, 0.8 * f); ctx.shadowBlur = 6 + depth * 6; ctx.lineWidth = 1.4 + depth * 1.8; }
            ctx.strokeStyle = rgba(c, gold ? Math.min(1, al * 1.9) : al);
            ctx.beginPath(); ctx.moveTo(x0, my); ctx.lineTo(x1, my); ctx.stroke();
            if (gold) { ctx.shadowBlur = 0; ctx.lineWidth = 1 + depth * 1.6; }
          };
          half(pair[0], a.x, mx - 1.5);
          half(pair[1], mx + 1.5, b.x);
        } else if (it.kind === 'glint') {
          // slow pulse with brief bright flashes
          const p = it.p, w = (Math.sin(t * 9 + it.ph) + 1) / 2;
          const a = (0.25 + 0.75 * Math.pow(w, 4)) * p.fade * (0.45 + depth * 0.55);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(0.38);
          sparkle(ctx, 2.2 + depth * 2.2 + Math.pow(w, 4) * 1.6, a);
          ctx.restore();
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
          if (accent === GOLD) { ctx.shadowColor = rgba(GOLD, 0.9 * f); ctx.shadowBlur = 8; }
          ctx.fillStyle = rgba(accent, (0.15 + depth * 0.8) * f * (accent === GOLD ? 1.25 : 1));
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


  /* ---------- ambient background: gold stars, bits, and tiny CS / bio / security marks ---------- */
  const amb = document.getElementById('ambient');
  if (amb) {
    const g = amb.getContext('2d');
    let W = 0, H = 0, items = [];
    // seeded random so the layout is the same on every visit
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // a balanced mix so every interest shows up: stars, bits, biology, security, CS and robotics
    const KINDS = [
      'star', 'star', 'star', 'star', 'star', 'star', 'bit', 'bit', 'bit',
      'hex', 'cell', 'helix',                                   // biology
      'lock', 'shield', 'glider', 'key', 'print', 'keyhole',    // cybersecurity
      'terminal', 'net', 'wifi', 'txt', 'txt',
      'chip', 'chip', 'cpu', 'cpu', 'brace', 'node', 'tree', 'branch', 'txt', // computer science
      'gear', 'gear', 'arm', 'bot', 'servo',                    // robotics
      'nn', 'nn', 'plot'                                        // machine learning
    ];
    const TEXTS = ['>_', 'flag{ }', '</>', 'λ', '0x7F', '#!', 'sudo', '&&', 'ssh', 'nmap', 'root#', 'XOR', 'AES-256', 'RSA', '****', '0xFF'];

    const build = () => {
      seed = 7;
      const n = Math.round((W * H) / 21000);
      items = Array.from({ length: n }, () => {
        const kind = KINDS[Math.floor(rnd() * KINDS.length)];
        return {
          kind, x: rnd() * W, y: rnd() * H,
          s: kind === 'star' ? 1.6 + Math.pow(rnd(), 2) * 3.6 : 11 + rnd() * 6,
          depth: 0.15 + rnd() * 0.5,                 // parallax strength
          phase: rnd() * Math.PI * 2, speed: 0.4 + rnd() * 0.8,
          rot: (rnd() - 0.5) * 0.6, ch: rnd() > 0.5 ? '1' : '0', str: TEXTS[Math.floor(rnd() * TEXTS.length)],
          tint: rnd() < 0.18 ? 'teal' : rnd() < 0.3 ? 'gold' : 'silver'
        };
      });
    };
    const size = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      amb.width = W * d; amb.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      build();
    };
    const col = (t, a) => t === 'teal' ? `rgba(79,209,197,${a})` : t === 'gold' ? `rgba(201,169,110,${a})` : `rgba(232,236,241,${a})`;

    const glyph = (it, a) => {
      const s = it.s;
      g.strokeStyle = col(it.tint, a); g.fillStyle = col(it.tint, a); g.lineWidth = 1.1;
      g.beginPath();
      switch (it.kind) {
        case 'star': sparkle(g, s, a); return;
        case 'bit': g.font = `500 ${s + 3}px "JetBrains Mono", monospace`; g.fillText(it.ch, 0, 0); return;
        case 'brace': g.font = `400 ${s + 2}px "JetBrains Mono", monospace`; g.fillText('{ }', 0, 0); return;
        case 'hex':               // benzene-style ring with one bond
          for (let k = 0; k < 6; k++) { const t = Math.PI / 3 * k + Math.PI / 6; g.lineTo(Math.cos(t) * s, Math.sin(t) * s); }
          g.closePath(); g.moveTo(s * 0.87, -s * 0.5); g.lineTo(s * 1.7, -s); break;
        case 'cell':              // membrane + nucleus
          g.ellipse(0, 0, s, s * 0.78, 0, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(s * 0.2, -s * 0.05, s * 0.3, 0, Math.PI * 2); break;
        case 'helix': {           // tiny double strand: two turns with base-pair rungs
          const w = s * 0.42, L = s * 1.2, f = y => Math.sin((y / L) * Math.PI * 2) * w;
          for (let y = -L; y <= L; y += 1) g.lineTo(f(y), y);
          g.moveTo(-f(-L), -L);
          for (let y = -L; y <= L; y += 1) g.lineTo(-f(y), y);
          for (let y = -L + L / 4; y < L; y += L / 4) { g.moveTo(f(y), y); g.lineTo(-f(y), y); }
          break;
        }
        case 'lock':
          g.rect(-s * 0.6, -s * 0.1, s * 1.2, s * 0.95);
          g.moveTo(-s * 0.38, -s * 0.1); g.arc(0, -s * 0.1, s * 0.38, Math.PI, 0); break;
        case 'shield':
          g.moveTo(0, -s); g.lineTo(s * 0.8, -s * 0.65); g.lineTo(s * 0.75, s * 0.1);
          g.quadraticCurveTo(s * 0.5, s * 0.75, 0, s); g.quadraticCurveTo(-s * 0.5, s * 0.75, -s * 0.75, s * 0.1);
          g.lineTo(-s * 0.8, -s * 0.65); g.closePath(); break;
        case 'txt': g.font = `400 ${s + 1}px "JetBrains Mono", monospace`; g.fillText(it.str, 0, 0); return;
        case 'glider': {          // the hacker emblem (Game of Life glider)
          const c = s * 0.55;
          [[0, -1], [1, 0], [-1, 1], [0, 1], [1, 1]].forEach(([x, y]) => { g.moveTo(x * c + c * 0.28, y * c); g.arc(x * c, y * c, c * 0.28, 0, Math.PI * 2); });
          g.fill(); g.beginPath();
          for (let k = -1.5; k <= 1.5; k++) { g.moveTo(k * c, -1.5 * c); g.lineTo(k * c, 1.5 * c); g.moveTo(-1.5 * c, k * c); g.lineTo(1.5 * c, k * c); }
          g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1; return;
        }
        case 'key':
          g.arc(-s * 0.55, 0, s * 0.42, 0, Math.PI * 2);
          g.moveTo(-s * 0.13, 0); g.lineTo(s * 1.1, 0); g.moveTo(s * 0.75, 0); g.lineTo(s * 0.75, s * 0.35);
          g.moveTo(s * 1.05, 0); g.lineTo(s * 1.05, s * 0.28); break;
        case 'print':             // fingerprint arcs
          for (let k = 1; k <= 4; k++) { g.moveTo(Math.cos(3.6) * s * k * 0.25, Math.sin(3.6) * s * k * 0.3); g.ellipse(0, 0, s * k * 0.25, s * k * 0.3, 0, 3.6, 3.6 + 4.6); }
          break;
        case 'chip':
          g.rect(-s * 0.55, -s * 0.55, s * 1.1, s * 1.1); g.rect(-s * 0.22, -s * 0.22, s * 0.44, s * 0.44);
          [-0.3, 0, 0.3].forEach(k => {
            g.moveTo(k * s, -s * 0.55); g.lineTo(k * s, -s * 0.85); g.moveTo(k * s, s * 0.55); g.lineTo(k * s, s * 0.85);
            g.moveTo(-s * 0.55, k * s); g.lineTo(-s * 0.85, k * s); g.moveTo(s * 0.55, k * s); g.lineTo(s * 0.85, k * s);
          }); break;
        case 'cpu': {             // processor: package, die and dense pins
          g.rect(-s * 0.75, -s * 0.75, s * 1.5, s * 1.5);
          g.rect(-s * 0.38, -s * 0.38, s * 0.76, s * 0.76);
          g.moveTo(-s * 0.38, -s * 0.15); g.lineTo(-s * 0.1, -s * 0.15); g.lineTo(-s * 0.1, s * 0.1); // tiny trace on the die
          for (let k = -0.6; k <= 0.61; k += 0.2) {
            g.moveTo(k * s, -s * 0.75); g.lineTo(k * s, -s); g.moveTo(k * s, s * 0.75); g.lineTo(k * s, s);
            g.moveTo(-s * 0.75, k * s); g.lineTo(-s, k * s); g.moveTo(s * 0.75, k * s); g.lineTo(s, k * s);
          }
          g.stroke(); g.beginPath(); g.arc(-s * 0.58, -s * 0.58, s * 0.06, 0, Math.PI * 2); g.fill(); return; // pin-1 dot
        }
        case 'terminal':          // window with a prompt
          g.rect(-s, -s * 0.7, s * 2, s * 1.4); g.moveTo(-s, -s * 0.38); g.lineTo(s, -s * 0.38);
          g.moveTo(-s * 0.7, -s * 0.05); g.lineTo(-s * 0.4, s * 0.17); g.lineTo(-s * 0.7, s * 0.39);
          g.moveTo(-s * 0.25, s * 0.39); g.lineTo(s * 0.25, s * 0.39); break;
        case 'keyhole':
          g.arc(0, 0, s * 0.85, 0, Math.PI * 2); g.stroke(); g.beginPath();
          g.arc(0, -s * 0.18, s * 0.22, 0, Math.PI * 2); g.moveTo(-s * 0.12, 0); g.lineTo(-s * 0.2, s * 0.45); g.lineTo(s * 0.2, s * 0.45); g.lineTo(s * 0.12, 0);
          g.fill(); return;
        case 'net': {             // small network graph
          const pts = [[0, -0.8], [-0.8, 0.1], [0.75, -0.1], [-0.2, 0.8], [0.6, 0.75]];
          [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 4]].forEach(([a, b]) => { g.moveTo(pts[a][0] * s, pts[a][1] * s); g.lineTo(pts[b][0] * s, pts[b][1] * s); });
          g.stroke(); g.beginPath();
          pts.forEach(([x, y]) => { g.moveTo(x * s + s * 0.15, y * s); g.arc(x * s, y * s, s * 0.15, 0, Math.PI * 2); });
          g.fill(); return;
        }
        case 'wifi':
          [0.35, 0.65, 0.95].forEach(r => { g.moveTo(Math.cos(-2.4) * r * s, Math.sin(-2.4) * r * s + s * 0.45); g.arc(0, s * 0.45, r * s, -2.4, -0.74); });
          g.stroke(); g.beginPath(); g.arc(0, s * 0.45, s * 0.09, 0, Math.PI * 2); g.fill(); return;
        case 'nn': {              // tiny neural network: 2 → 3 → 1
          const L = [[[-0.9, -0.4], [-0.9, 0.4]], [[0, -0.7], [0, 0], [0, 0.7]], [[0.9, 0]]];
          for (let l = 0; l < 2; l++) L[l].forEach(([x1, y1]) => L[l + 1].forEach(([x2, y2]) => { g.moveTo(x1 * s, y1 * s); g.lineTo(x2 * s, y2 * s); }));
          g.globalAlpha = 0.6; g.stroke(); g.globalAlpha = 1; g.beginPath();
          L.flat().forEach(([x, y]) => { g.moveTo(x * s + s * 0.15, y * s); g.arc(x * s, y * s, s * 0.15, 0, Math.PI * 2); });
          g.fill(); return;
        }
        case 'plot':              // scatter with a fitted trend line
          g.moveTo(-s, -s); g.lineTo(-s, s); g.lineTo(s, s);
          g.moveTo(-s * 0.8, s * 0.65); g.lineTo(s * 0.9, -s * 0.75); g.stroke(); g.beginPath();
          [[-0.6, 0.3], [-0.35, 0.55], [-0.1, 0.05], [0.15, 0.1], [0.4, -0.45], [0.65, -0.3]].forEach(([x, y]) => { g.moveTo(x * s + s * 0.09, y * s); g.arc(x * s, y * s, s * 0.09, 0, Math.PI * 2); });
          g.fill(); return;
        case 'tree': {            // small binary tree
          const pts = [[0, -0.8], [-0.6, 0], [0.6, 0], [-0.9, 0.8], [-0.3, 0.8], [0.9, 0.8]];
          [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]].forEach(([a, b]) => { g.moveTo(pts[a][0] * s, pts[a][1] * s); g.lineTo(pts[b][0] * s, pts[b][1] * s); });
          g.stroke(); g.beginPath();
          pts.forEach(([x, y]) => { g.moveTo(x * s + s * 0.14, y * s); g.arc(x * s, y * s, s * 0.14, 0, Math.PI * 2); });
          g.fill(); return;
        }
        case 'branch':            // git branch & merge
          g.moveTo(-s * 0.4, -s); g.lineTo(-s * 0.4, s);
          g.moveTo(-s * 0.4, -s * 0.3); g.quadraticCurveTo(s * 0.5, -s * 0.3, s * 0.5, s * 0.3); g.stroke(); g.beginPath();
          [[-0.4, -1], [-0.4, 1], [0.5, 0.3]].forEach(([x, y]) => { g.moveTo(x * s + s * 0.16, y * s); g.arc(x * s, y * s, s * 0.16, 0, Math.PI * 2); });
          g.fill(); return;
        case 'gear': {            // eight square teeth
          const teeth = 8, R = s * 0.85, r = s * 0.64, hw = Math.PI / teeth * 0.45;
          for (let k = 0; k < teeth; k++) {
            const t = (Math.PI * 2 * k) / teeth;
            g.lineTo(Math.cos(t - hw * 1.25) * r, Math.sin(t - hw * 1.25) * r);
            g.lineTo(Math.cos(t - hw) * R, Math.sin(t - hw) * R);
            g.lineTo(Math.cos(t + hw) * R, Math.sin(t + hw) * R);
            g.lineTo(Math.cos(t + hw * 1.25) * r, Math.sin(t + hw * 1.25) * r);
          }
          g.closePath(); g.moveTo(s * 0.25, 0); g.arc(0, 0, s * 0.25, 0, Math.PI * 2); break;
        }
        case 'arm':               // base, two links and a gripper
          g.moveTo(-s, s * 0.9); g.lineTo(-s * 0.2, s * 0.9);
          g.moveTo(-s * 0.6, s * 0.9); g.lineTo(-s * 0.6, s * 0.1); g.lineTo(s * 0.3, -s * 0.5); g.lineTo(s * 0.85, -s * 0.1);
          g.moveTo(s * 0.85, -s * 0.1); g.lineTo(s * 1.15, -s * 0.35); g.moveTo(s * 0.85, -s * 0.1); g.lineTo(s * 1.15, s * 0.15);
          g.stroke(); g.beginPath();
          [[-0.6, 0.1], [0.3, -0.5]].forEach(([x, y]) => { g.moveTo(x * s + s * 0.13, y * s); g.arc(x * s, y * s, s * 0.13, 0, Math.PI * 2); });
          g.fill(); return;
        case 'bot':               // little robot head with antenna
          g.roundRect ? g.roundRect(-s * 0.7, -s * 0.4, s * 1.4, s * 1.05, s * 0.25) : g.rect(-s * 0.7, -s * 0.4, s * 1.4, s * 1.05);
          g.moveTo(0, -s * 0.4); g.lineTo(0, -s * 0.8); g.moveTo(s * 0.12, -s * 0.9); g.arc(0, -s * 0.9, s * 0.12, 0, Math.PI * 2);
          g.moveTo(-s * 0.15, s * 0.05); g.arc(-s * 0.3, s * 0.05, s * 0.15, 0, Math.PI * 2);
          g.moveTo(s * 0.45, s * 0.05); g.arc(s * 0.3, s * 0.05, s * 0.15, 0, Math.PI * 2);
          g.moveTo(-s * 0.3, s * 0.4); g.lineTo(s * 0.3, s * 0.4); break;
        case 'servo':             // servo body with horn
          g.rect(-s * 0.8, -s * 0.35, s * 1.6, s * 0.8); g.moveTo(-s * 0.95, -s * 0.1); g.lineTo(s * 0.95, -s * 0.1);
          g.moveTo(s * 0.55, -s * 0.35); g.arc(s * 0.4, -s * 0.35, s * 0.15, 0, Math.PI * 2);
          g.moveTo(s * 0.4, -s * 0.5); g.lineTo(-s * 0.2, -s * 0.75); break;
        case 'node':              // circuit trace ending in a via
          g.moveTo(-s * 1.4, s * 0.6); g.lineTo(-s * 0.2, s * 0.6); g.lineTo(s * 0.6, -s * 0.2); g.lineTo(s * 1.2, -s * 0.2); g.stroke();
          g.beginPath(); g.arc(s * 1.45, -s * 0.2, s * 0.25, 0, Math.PI * 2); break;
      }
      g.stroke();
    };

    let time = 0;
    const paint = () => {
      g.clearRect(0, 0, W, H);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const sy = window.scrollY;
      for (const it of items) {
        // drift with scroll (parallax) and wrap around the screen
        let y = (it.y - sy * it.depth) % (H + 40); if (y < -20) y += H + 40;
        const x = it.x + Math.sin(time * 0.15 * it.speed + it.phase) * 6;
        const twinkle = 0.55 + 0.45 * Math.sin(time * it.speed + it.phase);
        g.save(); g.translate(x, y);
        if (it.kind === 'star') {
          // soft glow most of the time, with an occasional bright flash
          const w = (Math.sin(time * it.speed * 1.3 + it.phase) + 1) / 2;
          const flash = Math.pow(w, 6);
          sparkle(g, it.s * (0.85 + flash * 0.45), 0.22 + 0.2 * w + 0.5 * flash);
          g.restore(); continue;
        }
        g.rotate(it.rot);
        const base = it.kind === 'bit' || it.kind === 'brace' || it.kind === 'txt' ? 0.12 : 0.165;
        glyph(it, base * (0.7 + twinkle * 0.3));
        g.restore();
      }
    };
    const loop = () => { time += 0.016; paint(); requestAnimationFrame(loop); };

    size();
    window.addEventListener('resize', size);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      if (reduceMotion) { paint(); window.addEventListener('scroll', paint, { passive: true }); }
      else loop();
    });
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

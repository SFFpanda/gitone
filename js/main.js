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

  /* ---------- DNA helix made of binary ---------- */
  const canvas = document.getElementById('helix');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, t = 0;
    let tiltTarget = 0, tilt = 0;
    const bits = Array.from({ length: 400 }, () => (Math.random() > 0.5 ? '1' : '0'));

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

    const SILVER = [232, 236, 241], TEAL = [79, 209, 197], GOLD = [201, 169, 110];
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      tilt += (tiltTarget - tilt) * 0.05;

      const cx = W * 0.55, cy = H * 0.5;
      const R = Math.min(W * 0.2, 120);
      const step = 15;
      const len = H * 1.25;
      const twist = 0.032;
      const angleBase = -0.38 + tilt;  // diagonal lean

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angleBase);
      ctx.font = '500 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

      let i = 0;
      for (let y = -len / 2; y <= len / 2; y += step, i++) {
        const a = y * twist + t;
        const xA = Math.sin(a) * R, zA = Math.cos(a);
        const xB = Math.sin(a + Math.PI) * R, zB = -zA;
        const fade = 1 - Math.pow(Math.abs(y) / (len / 2), 2);

        // base-pair rung
        if (i % 2 === 0) {
          const accent = i % 12 === 0 ? TEAL : i % 18 === 6 ? GOLD : SILVER;
          const ra = (accent === SILVER ? 0.2 : 0.5) * fade;
          const g = ctx.createLinearGradient(xA, y, xB, y);
          g.addColorStop(0, rgba(accent, ra * (0.5 + zA * 0.5 + 0.2)));
          g.addColorStop(1, rgba(accent, ra * (0.5 + zB * 0.5 + 0.2)));
          ctx.strokeStyle = g; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(xA, y); ctx.lineTo(xB, y); ctx.stroke();
        }

        // strands: binary glyphs, size & brightness by depth
        [[xA, zA, 0], [xB, zB, 200]].forEach(([x, z, off]) => {
          const depth = (z + 1) / 2;               // 0 back … 1 front
          const alpha = (0.12 + depth * 0.78) * fade;
          const col = (i + off / 10) % 23 === 0 ? TEAL : (i + off / 10) % 31 === 0 ? GOLD : SILVER;
          ctx.fillStyle = rgba(col, alpha);
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(0.7 + depth * 0.55, 0.7 + depth * 0.55);
          ctx.fillText(bits[(i + off) % bits.length], 0, 0);
          ctx.restore();
        });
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

(() => {
  const lights = document.createElement('div');
  lights.className = 'xmas-lights'; lights.setAttribute('aria-hidden', 'true');
  const colors = ['#e5484d', '#f0c65c', '#46a56a', '#f4f3ee'];
  for (let i = 0; i < Math.min(40, Math.round(innerWidth / 36)); i++) {
    const b = document.createElement('i');
    b.style.setProperty('--c', colors[i % 4]); b.style.setProperty('--d', (i % 5) * -0.5 + 's');
    lights.appendChild(b);
  }
  document.body.appendChild(lights);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.className = 'xmas-snow'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c);
  let w, h;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight; c.width = w * d; c.height = h * d; x.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size);
  const flakes = Array.from({ length: w < 700 ? 35 : 70 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: .8 + Math.random() * 2, v: 18 + Math.random() * 30, p: Math.random() * 6 }));
  let last = 0;
  const draw = t => {
    const dt = Math.min((t - last) / 1000, .05); last = t;
    x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.65)';
    for (const f of flakes) {
      f.y += f.v * dt; f.x += Math.sin(t / 1400 + f.p) * 10 * dt;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283); x.fill();
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();

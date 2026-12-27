// Грошова пушка в «Друзях»: постріли з віддачею й купюри з фізикою паперу.
// Купюра — гнучкий аркуш у псевдо-3D: повітря гальмує її впоперек значно сильніше, ніж уздовж,
// тому після пострілу вона летить ребром, різко «ловить повітря», а далі планерує з боку в бік.
(() => {
  const card = document.querySelector('.bonus');
  const canvas = card?.querySelector('canvas');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = canvas.getContext('2d');
  const muzzle = card.querySelector('#muzzle');
  const aim = card.querySelector('#aim');
  const kick = card.querySelector('.recoil');
  const feed = card.querySelector('.feed');

  const LENGTH = 50, WIDTH = 26, STRIPS = 7;
  const GRAVITY = 480;               // px/с²
  const DRAG_FLAT = GRAVITY / 92 ** 2;   // пласкою стороною: гранична швидкість ~90 px/с
  const DRAG_EDGE = GRAVITY / 330 ** 2;  // ребром: майже не гальмує
  const STEP = 1 / 120, EVERY = 0.23, FIRST = 0.95;

  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };

  // текстура купюри без написів: рамка, портрет-силует, розетки, тонкі лінії
  function texture(paper, ink, field, back) {
    const c = document.createElement('canvas');
    c.width = 200; c.height = 104;
    const g = c.getContext('2d');
    g.fillStyle = paper; g.fillRect(0, 0, 200, 104);
    g.fillStyle = field; g.fillRect(9, 9, 182, 86);
    g.strokeStyle = paper; g.lineWidth = 1.2;
    for (let y = 16; y < 92; y += 7) {
      g.beginPath();
      for (let x = 9; x <= 191; x += 4) g.lineTo(x, y + Math.sin(x / 11 + y) * 2.6);
      g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1;
    }
    g.lineWidth = 2; g.strokeRect(14, 14, 172, 76);
    const oval = (x, y, rx, ry, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
    oval(back ? 100 : 128, 52, 30, 34, paper);
    if (back) {                        // на звороті замість портрета — орнамент
      for (let r = 26; r > 5; r -= 7) { g.strokeStyle = ink; g.beginPath(); g.ellipse(100, 52, r, r * 1.15, 0, 0, 7); g.stroke(); }
    } else {
      oval(128, 42, 12, 14, ink);
      g.fillStyle = ink; g.beginPath(); g.moveTo(104, 76); g.bezierCurveTo(106, 54, 150, 54, 152, 76);
      g.quadraticCurveTo(128, 92, 104, 76); g.fill();
    }
    for (const x of [44, back ? 156 : 172]) { oval(x, 52, 13, 13, paper); oval(x, 52, 7, 7, ink); }
    for (let i = 0; i < 700; i++) {    // зерно паперу
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(30,40,20,.09)';
      g.fillRect(rand(0, 200), rand(0, 104), 1.4, 1.4);
    }
    return c;
  }
  const KINDS = [
    { front: texture('#E4F1DA', '#2C6B41', '#8DC486'), back: texture('#E4F1DA', '#3F7F52', '#A9D29F', true), edge: '#2F5A38' },
    { front: texture('#E9E2F5', '#523A86', '#A996CF'), back: texture('#E9E2F5', '#66509A', '#BFB0DD', true), edge: '#4A3872' },
  ];

  let notes = [], sparks = [], running = false, clock = 0, last = 0, carry = 0, shotAt = -9, next = FIRST, count = 0;

  function fire() {
    const box = canvas.getBoundingClientRect();
    const scale = box.width / canvas.offsetWidth || 1;
    const m = muzzle.getBoundingClientRect(), a = aim.getBoundingClientRect();
    const x = (m.x + m.width / 2 - box.x) / scale, y = (m.y + m.height / 2 - box.y) / scale;
    const dir = Math.atan2(a.y - m.y, a.x - m.x) + rand(-0.22, 0.5);
    const speed = rand(230, 640);
    notes.push({
      x, y, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed - rand(10, 90),
      age: 0, depth: rand(0.84, 1.14), kind: KINDS[count++ % 2],
      angle: dir - Math.PI,              // з дула виходить уздовж ствола
      phase: rand(0, 7), rate: rand(3.6, 5.8), swing: rand(0.38, 0.78),
      roll: rand(-0.3, 0.3), spin: Math.random() < 0.3 ? rand(4, 7) * (Math.random() < 0.5 ? -1 : 1) : 0,
      yaw: rand(-0.3, 0.3), turn: rand(-1.1, 1.1), tip: rand(0.62, 1.1),
      curl: rand(-5, 5), ripple: rand(0, 7),
    });
    sparks.push({ x, y, dir, age: 0, seed: rand(0, 7) });
    shotAt = clock;
  }

  function move(n, dt) {
    n.age += dt;
    n.phase += n.rate * dt;
    const loose = smooth((n.age - 0.1) / 0.32);       // 0 — летить ребром, 1 — вільно пурхає
    const flutter = Math.sin(n.phase) * n.swing;
    let target = flutter;
    // найкоротший поворот від напрямку пострілу до пурхання (аркуш симетричний: крок π)
    const from = n.angle - Math.round((n.angle - target) / Math.PI) * Math.PI;
    n.angle = from + (target - from) * Math.min(1, dt * 9 * loose);

    const tx = Math.cos(n.angle), ty = Math.sin(n.angle), nx = -ty, ny = tx;
    const along = n.vx * tx + n.vy * ty, across = n.vx * nx + n.vy * ny;
    const flat = DRAG_EDGE + (DRAG_FLAT - DRAG_EDGE) * (0.18 + 0.82 * loose);
    const ft = along * Math.exp(-(DRAG_EDGE * Math.abs(along) + 2.6) * dt);
    const fn = across / (1 + flat * Math.abs(across) * dt + 0.7 * dt);
    n.vx = ft * tx + fn * nx + Math.sin(n.phase * 0.47 + n.ripple) * 16 * loose * dt;
    n.vy = ft * ty + fn * ny + GRAVITY * dt;
    n.x += n.vx * dt;
    n.y += n.vy * dt;
    n.roll += n.spin * loose * dt;
    n.yaw += n.turn * loose * dt;
  }

  // вершини аркуша: вигин уздовж, далі нахил до глядача, перекид, поворот і проєкція
  function mesh(n) {
    const speed = Math.hypot(n.vx, n.vy);
    const loose = smooth((n.age - 0.1) / 0.32);
    const wave = 1.4 + Math.min(speed / 90, 4.5);
    const droop = n.curl * loose + Math.sin(n.phase * 2 + n.ripple) * 2.2;
    const tip = n.tip + Math.cos(n.phase) * 0.35 * loose;
    const roll = n.roll + Math.cos(n.phase) * 0.45 * loose;
    const grow = 0.3 + 0.7 * smooth(n.age / 0.07);    // вилазить зі щілини
    const beta = tip + roll;
    const cb = Math.cos(beta), sb = Math.sin(beta), cy = Math.cos(n.yaw * 0.55), sy = Math.sin(n.yaw * 0.55);
    const ca = Math.cos(n.angle), sa = Math.sin(n.angle);
    const top = [], bottom = [];
    for (let i = 0; i <= STRIPS; i++) {
      const s = i / STRIPS * 2 - 1;
      const bend = droop * (s * s - 0.33) + wave * 0.8 * Math.sin(s * 3.4 + n.ripple + n.age * 13);
      for (const [row, v] of [[top, -1], [bottom, 1]]) {
        const u = s * LENGTH / 2 * grow;
        const w = v * WIDTH / 2;
        const h = bend + v * s * Math.sin(n.phase + n.ripple) * 2;   // легке скручування
        const y1 = h * sb + w * cb, z1 = w * sb - h * cb;           // нахил і перекид
        const x2 = u * cy + z1 * sy, z2 = z1 * cy - u * sy;          // поворот у глибину
        const p = 300 / (300 - z2) * n.depth;
        row.push({ x: n.x + (x2 * ca - y1 * sa) * p, y: n.y + (x2 * sa + y1 * ca) * p, z: z2, h: bend });
      }
    }
    return { top, bottom };
  }

  function triangle(img, s, d) {
    const [[sx0, sy0], [sx1, sy1], [sx2, sy2]] = s, [p0, p1, p2] = d;
    const det = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
    const a = ((p1.x - p0.x) * (sy2 - sy0) - (p2.x - p0.x) * (sy1 - sy0)) / det;
    const b = ((p1.y - p0.y) * (sy2 - sy0) - (p2.y - p0.y) * (sy1 - sy0)) / det;
    const c = ((p2.x - p0.x) * (sx1 - sx0) - (p1.x - p0.x) * (sx2 - sx0)) / det;
    const e = ((p2.y - p0.y) * (sx1 - sx0) - (p1.y - p0.y) * (sx2 - sx0)) / det;
    // трохи роздуваємо трикутник, щоб між клаптями не просвічували шви
    const mx = (p0.x + p1.x + p2.x) / 3, my = (p0.y + p1.y + p2.y) / 3;
    ctx.save();
    ctx.beginPath();
    for (const p of d) {
      const len = Math.hypot(p.x - mx, p.y - my) || 1;
      ctx.lineTo(p.x + (p.x - mx) / len * 0.7, p.y + (p.y - my) / len * 0.7);
    }
    ctx.clip();
    ctx.transform(a, b, c, e, p0.x - a * sx0 - c * sy0, p0.y - b * sx0 - e * sy0);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function draw(n) {
    const { top, bottom } = mesh(n);
    const w = n.kind.front.width / STRIPS, h = n.kind.front.height;
    for (let i = 0; i < STRIPS; i++) {
      const q = [top[i], top[i + 1], bottom[i + 1], bottom[i]];
      const area = (q[2].x - q[0].x) * (q[3].y - q[1].y) - (q[3].x - q[1].x) * (q[2].y - q[0].y);
      const img = area > 0 ? n.kind.front : n.kind.back;
      const x0 = i * w, x1 = x0 + w;
      triangle(img, [[x0, 0], [x1, 0], [x1, h]], [q[0], q[1], q[2]]);
      triangle(img, [[x0, 0], [x1, h], [x0, h]], [q[0], q[2], q[3]]);
      // світло зверху: ухил клаптя затемнює або підсвічує його
      const lean = (q[1].h - q[0].h) / (LENGTH / STRIPS) * 0.55 + (area > 0 ? 0 : 0.12);
      const thin = 1 - Math.min(Math.abs(area) / (2 * LENGTH / STRIPS * WIDTH), 1);
      const shade = Math.max(-0.22, Math.min(0.32, lean * 0.5 + thin * 0.16 - 0.04));
      ctx.beginPath();
      for (const p of q) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fillStyle = shade > 0 ? `rgba(30,24,40,${shade})` : `rgba(255,255,255,${-shade})`;
      ctx.fill();
    }
    ctx.beginPath();
    for (const p of top) ctx.lineTo(p.x, p.y);
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i].x, bottom[i].y);
    ctx.closePath();
    ctx.strokeStyle = n.kind.edge;
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // спалах і штрихи біля дула
  function flash(f) {
    const t = f.age / 0.11, fade = 1 - t;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.dir);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.36 + Math.sin(f.seed + i * 3) * 0.1;
      const from = 5 + t * 18, to = from + (13 - Math.abs(i) * 3) * fade;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      ctx.strokeStyle = i % 2 ? '#FF6B35' : '#FFFFFF';
      ctx.lineWidth = 2.6 * fade + 0.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function gun() {
    const k = Math.exp(-(clock - shotAt) / 0.045);
    kick.style.transform = k > 0.01 ? `translate(${-3.4 * k}%, ${1.5 * k}%) rotate(${-6 * k}deg)` : '';
    const ready = smooth(1 - (next - clock) / (EVERY * 0.7));   // наступна купюра виповзає зі щілини
    feed.style.transform = `translateX(${-22 + 30 * ready}px)`;
  }

  function step(dt) {
    clock += dt;
    if (clock >= next) { fire(); next = clock + EVERY * rand(0.82, 1.2); }
    for (const n of notes) move(n, dt);
    for (const f of sparks) f.age += dt;
    const floor = canvas.offsetHeight + LENGTH;
    notes = notes.filter(n => n.y < floor && n.x > -LENGTH * 2);
    sparks = sparks.filter(f => f.age < 0.11);
  }

  function frame(now) {
    if (!running) return;
    carry += Math.min((now - last) / 1000, 0.05);
    last = now;
    while (carry >= STEP) { step(STEP); carry -= STEP; }
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const width = Math.round(canvas.offsetWidth * ratio), height = Math.round(canvas.offsetHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const n of [...notes].sort((a, b) => a.depth - b.depth)) draw(n);
    sparks.forEach(flash);
    gun();
    requestAnimationFrame(frame);
  }

  // крутимо лише поки картку видно; після повернення в розділ Креслик залітає й стріляє спочатку
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === running) return;
    running = entry.isIntersecting;
    if (!running) return;
    if (!canvas.offsetParent) return;
    last = performance.now();
    requestAnimationFrame(frame);
  }).observe(card);

  new MutationObserver(() => {       // розділ сховали — починаємо з чистого аркуша
    if (card.closest('.screen').hidden) { notes = []; sparks = []; clock = 0; carry = 0; shotAt = -9; next = FIRST; }
  }).observe(card.closest('.screen'), { attributes: true, attributeFilter: ['hidden'] });
})();

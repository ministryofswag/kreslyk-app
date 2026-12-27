// Живе обличчя Креслика: кліпає, роздивляється, ворушить бровами, підморгує й підстрибує.
// Очі й брови намальовані поверх картинки в тих самих координатах кадру 427×620.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SKIN = '#FD7927', INK = '#171919', WHITE = '#FDFBF7';
  const EYES = [
    { c: [128.5, 217.5], r: [28, 35], pupil: [119.5, 219.5, 18, 28.5], shine: [123, 204] },
    { c: [197.5, 194.5], r: [25, 35.5], pupil: [189.5, 196, 16.5, 28.5], shine: [193, 181] },
  ];
  const BROWS = ['M96 169Q115 165 135 175', 'M171 161Q180 143 195 136'];
  const rand = (a, b) => a + Math.random() * (b - a);

  const oval = (cx, cy, rx, ry, attrs) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(-18 ${cx} ${cy})" ${attrs}/>`;

  function eye({ c: [x, y], r: [rx, ry], pupil: [px, py, prx, pry], shine: [sx, sy] }, id) {
    return `<clipPath id="${id}">${oval(x, y, rx + 3, ry + 3, '')}</clipPath>
      ${oval(x, y, rx + 0.5, ry + 0.5, `fill="${INK}"`)}
      ${oval(x + 1.5, y + 1.5, rx - 6, ry - 5, `fill="${WHITE}"`)}
      <g clip-path="url(#${id})">
        <g class="gaze">${oval(px, py, prx, pry, `fill="${INK}"`)}<circle cx="${sx}" cy="${sy}" r="5.5" fill="${WHITE}"/><circle cx="${sx + 3}" cy="${sy + 7}" r="3" fill="${WHITE}"/></g>
        <g class="lid" style="transform: translateY(-90px)">
          <path fill="${SKIN}" d="M${x - 50} ${y - 60}H${x + 50}V${y + 40}Q${x} ${y + 56} ${x - 50} ${y + 40}Z"/>
          <path fill="none" stroke="${INK}" stroke-width="7.5" stroke-linecap="round" d="M${x - rx + 5} ${y + 6}Q${x} ${y + 22} ${x + rx - 5} ${y - 4}"/>
        </g>
      </g>`;
  }

  function face(n) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'l face');
    svg.setAttribute('viewBox', '0 0 427 620');
    const brows = BROWS.map(d => `<path d="${d}" fill="none" stroke="${SKIN}" stroke-width="17" stroke-linecap="round"/>`).join('')
      + BROWS.map(d => `<path class="brow" d="${d}" fill="none" stroke="${INK}" stroke-width="10.5" stroke-linecap="round"/>`).join('');
    svg.innerHTML = brows + EYES.map((e, i) => eye(e, `eye${n}-${i}`)).join('');
    return svg;
  }

  function live(layers, n) {
    const body = layers.querySelector('img[src^="kreslyk-body"], img[src^="kreslyk-peek"]');
    if (!body) return;
    const svg = face(n);
    body.after(svg);
    const lids = [...svg.querySelectorAll('.lid')], gazes = [...svg.querySelectorAll('.gaze')], brows = [...svg.querySelectorAll('.brow')];
    const mirrored = layers.classList.contains('flip');
    const visible = () => !document.hidden && layers.offsetParent !== null;
    // дія повторюється з випадковою паузою, поки Креслика видно
    const every = (min, max, act) => {
      const next = () => setTimeout(() => { if (visible()) act(); next(); }, rand(min, max));
      next();
    };

    const shut = (lid, hold, delay = 0) => lid.animate(
      [{ transform: 'translateY(-90px)' }, { transform: 'translateY(0)', offset: 70 / (hold + 170) },
        { transform: 'translateY(0)', offset: (70 + hold) / (hold + 170) }, { transform: 'translateY(-90px)' }],
      { duration: hold + 170, delay, easing: 'ease-in-out' });
    const blink = () => {
      lids.forEach(l => shut(l, 40));
      if (Math.random() < 0.22) lids.forEach(l => shut(l, 30, 270));   // інколи двічі поспіль
    };
    const wink = () => shut(lids[1], 260);
    const happy = () => lids.forEach(l => shut(l, 420));

    // погляд: x — праворуч у кадрі картинки, y — вниз
    const look = (x, y) => gazes.forEach(g => { g.style.transform = `translate(${x}px, ${y}px)`; });
    const glance = () => {
      // у «Друзях» частіше дивиться туди, куди стріляє
      const spots = mirrored ? [[9, -3], [10, 3], [8, 0], [0, 0], [4, -5]] : [[0, 0], [0, 0], [9, -2], [-2, 3], [6, 5], [4, -5]];
      look(...spots[Math.floor(Math.random() * spots.length)]);
    };

    const frown = () => brows.forEach((b, i) => b.animate(
      [{ transform: 'translateY(0)' }, { transform: `translateY(${-9 - i * 2}px)`, offset: 0.25 },
        { transform: `translateY(${-8 - i * 2}px)`, offset: 0.7 }, { transform: 'translateY(0)' }],
      { duration: rand(600, 1100), easing: 'ease-in-out' }));

    // присів — стрибнув — пружно приземлився
    const hop = () => layers.animate([
      { translate: '0 0', scale: '1 1' }, { translate: '0 3%', scale: '1.07 .92', offset: 0.18 },
      { translate: '0 -11%', scale: '.95 1.07', offset: 0.45 }, { translate: '0 0', scale: '1.08 .91', offset: 0.72 },
      { translate: '0 -2%', scale: '.98 1.02', offset: 0.86 }, { translate: '0 0', scale: '1 1' },
    ], { duration: 760, easing: 'ease-in-out', composite: 'replace' });
    layers.style.transformOrigin = '45% 95%';
    if (mirrored) layers.style.transformOrigin = '';

    every(1600, 4200, blink);
    every(1200, 3200, glance);
    every(3500, 8000, frown);
    every(9000, 17000, wink);
    if (!mirrored) every(7000, 13000, () => { hop(); frown(); });

    // дотик: дивиться на палець, а якщо зачепили самого — радіє
    addEventListener('pointerdown', e => {
      if (!visible()) return;
      const box = svg.getBoundingClientRect();
      const dx = (e.clientX - (box.x + box.width / 2)) * (mirrored ? -1 : 1);
      const dy = e.clientY - (box.y + box.height * 0.33);
      const far = Math.hypot(dx, dy) || 1;
      look(3.5 + 6.5 * dx / far, 5 * dy / far);
    }, { passive: true });
    (mirrored ? layers.closest('.peek') : layers).addEventListener('click', () => { hop(); happy(); frown(); });
  }

  document.querySelectorAll('.layers').forEach(live);
})();

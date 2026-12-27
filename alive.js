// Живе обличчя Креслика: кліпає, ворушить бровами й зрідка підморгує.
// Очі лишаються намальованими на картинці й не зсуваються; домальовані лише повіки.
// Брови — шматки тієї ж картинки. Координати кадру 427×620.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SKIN = '#FD7927', CREASE = '#D9601A', INK = '#171919';
  const EYES = [{ c: [128.5, 217.5], r: [28, 35] }, { c: [197.5, 194.5], r: [25, 35.5] }];
  const BROWS = ['M96 169Q115 165 135 175', 'M171 161Q180 143 195 136'];
  const rand = (a, b) => a + Math.random() * (b - a);

  const oval = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(-18 ${x} ${y})"/>`;
  const picture = src => `<image href="${src}" width="427" height="620"/>`;

  function eye({ c: [x, y], r: [rx, ry] }, id) {
    // лінія змикання повік: ліворуч нижче, праворуч вище, прогнута донизу
    const l = [x - rx - 4, y + 5], r = [x + rx + 4, y - 9];
    const curve = drop => `Q${x} ${y + drop} ${l}`;
    return `<clipPath id="${id}">${oval(x, y, rx + 3, ry + 3)}</clipPath>
      <g clip-path="url(#${id})">
        <g class="lid low" style="transform: translateY(60px)">
          <path fill="${SKIN}" d="M${l}Q${x} ${y + 26} ${r}V${y + 60}H${l[0]}Z"/>
        </g>
        <g class="lid up" style="transform: translateY(-90px)">
          <path fill="${SKIN}" d="M${l[0]} ${y - 60}H${r[0]}V${r[1]}${curve(26)}Z"/>
          <path fill="none" stroke="${CREASE}" stroke-width="3" stroke-linecap="round" d="M${x - rx + 8} ${y - 6}Q${x} ${y + 6} ${x + rx - 8} ${y - 15}"/>
          <path fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round" d="M${l}Q${x} ${y + 24} ${r}${curve(39)}Z"/>
        </g>
      </g>`;
  }

  function face(n, src) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'l face');
    svg.setAttribute('viewBox', '0 0 427 620');
    const brows = BROWS.map((d, i) => `<mask id="brow${n}-${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="427" height="620"><path d="${d}" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/></mask>
      <path d="${d}" fill="none" stroke="${SKIN}" stroke-width="16" stroke-linecap="round"/>
      <g class="brow"><g mask="url(#brow${n}-${i})">${picture(src)}</g></g>`).join('');
    svg.innerHTML = brows + EYES.map((e, i) => eye(e, `eye${n}-${i}`)).join('');
    return svg;
  }

  function live(layers, n) {
    const body = layers.querySelector('img[src^="kreslyk-body"], img[src^="kreslyk-peek"]');
    if (!body) return;
    const svg = face(n, body.getAttribute('src'));
    body.after(svg);
    const ups = [...svg.querySelectorAll('.up')], lows = [...svg.querySelectorAll('.low')];
    const brows = [...svg.querySelectorAll('.brow')];
    const mirrored = layers.classList.contains('flip');
    const visible = () => !document.hidden && layers.offsetParent !== null;
    // дія повторюється з випадковою паузою, поки Креслика видно
    const every = (min, max, act) => {
      const next = () => setTimeout(() => { if (visible()) act(); next(); }, rand(min, max));
      next();
    };

    // повіки сходяться швидко, а розплющуються трохи повільніше
    const shut = (i, hold, delay = 0) => {
      const close = 140, open = 210, all = close + hold + open;
      const move = (lid, away) => lid.animate(
        [{ transform: `translateY(${away}px)`, easing: 'cubic-bezier(.5, 0, .9, .6)' },
          { transform: 'translateY(0)', offset: close / all },
          { transform: 'translateY(0)', offset: (close + hold) / all, easing: 'cubic-bezier(.2, .5, .4, 1)' },
          { transform: `translateY(${away}px)` }],
        { duration: all, delay });
      move(ups[i], -90);
      move(lows[i], 60);
    };
    const both = (hold, delay) => { shut(0, hold, delay); shut(1, hold, delay); };
    const blink = () => {
      both(70);
      if (Math.random() < 0.15) both(50, 520);   // інколи двічі поспіль
    };
    const wink = () => shut(1, 320);

    const raise = () => brows.forEach((b, i) => b.animate(
      [{ transform: 'translateY(0)' }, { transform: `translateY(${-6 - i}px)`, offset: 0.25 },
        { transform: `translateY(${-5 - i}px)`, offset: 0.7 }, { transform: 'translateY(0)' }],
      { duration: rand(700, 1200), easing: 'ease-in-out' }));

    every(2400, 5200, blink);
    every(4500, 9000, raise);
    every(10000, 18000, wink);

    // дотик по Креслику — радісно мружиться
    (mirrored ? layers.closest('.peek') : layers).addEventListener('click', () => { both(450); raise(); });
  }

  document.querySelectorAll('.layers').forEach(live);
})();

'use strict';

const tg = window.Telegram?.WebApp;
const screens = [...document.querySelectorAll('[data-screen]')];
const tabs = [...document.querySelectorAll('[data-tab]')];

// головна дія кожного екрана — вона ж на MainButton (null — кнопки немає)
const MAIN = {
  home: { text: 'Замовити креслення', go: 'new' },
  balance: { text: 'Поповнити баланс', run: topUp },
};

// бот відкриває застосунок з #розділом; Telegram дописує до hash свої параметри
function screenFromHash() {
  const id = location.hash.slice(1).split(/[?&]/)[0];
  return screens.some(s => s.dataset.screen === id) ? id : 'home';
}

let current = 'home';

function show(id) {
  current = id;
  screens.forEach(s => { s.hidden = s.dataset.screen !== id; });
  tabs.forEach(t => {
    if (t.dataset.tab === id) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (!tg) return;
  if (tg.isVersionAtLeast('6.1')) id === 'home' ? tg.BackButton.hide() : tg.BackButton.show();
  const main = MAIN[id];
  if (main) tg.MainButton.setParams({ text: main.text, color: '#FF6B35', text_color: '#FFFFFF', is_visible: true });
  else tg.MainButton.hide();
}

function haptic(kind) {
  if (!tg?.isVersionAtLeast('6.1')) return;
  kind === 'tab' ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.impactOccurred('light');
}

document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const { go, tab } = button.dataset;
  haptic(tab ? 'tab' : 'tap');
  if (go || tab) show(go || tab);
});

// поповнення: поки що лише вигляд (+20% за промокодом показується на прикладі)
const promo = document.getElementById('promo');
let amount = 250;

function showCredit() {
  const bonus = promo.value.trim() ? 0.2 : 0;
  document.getElementById('credit').textContent = `${Math.round(amount * (1 + bonus))} грн`;
}

function topUp() {
  const text = 'Поповнення ще не підключене.';
  tg?.isVersionAtLeast('6.2') ? tg.showAlert(text) : alert(text);
}

promo.addEventListener('input', showCredit);
document.querySelectorAll('[data-amount]').forEach(button => button.addEventListener('click', () => {
  amount = Number(button.dataset.amount);
  document.querySelectorAll('[data-amount]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  showCredit();
}));

const first = screenFromHash();

if (tg) {
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast('6.1')) {
    tg.setHeaderColor('#FFFFFF');
    tg.setBackgroundColor('#FFFFFF');
    tg.BackButton.onClick(() => { haptic('tap'); show('home'); });
  }
  tg.MainButton.onClick(() => {
    haptic('tap');
    const main = MAIN[current];
    if (main) main.run ? main.run() : show(main.go);
  });
}

show(first);

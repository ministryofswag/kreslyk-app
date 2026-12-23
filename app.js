'use strict';

const tg = window.Telegram?.WebApp;
const screens = [...document.querySelectorAll('[data-screen]')];
const tabs = [...document.querySelectorAll('[data-tab]')];

// головна дія кожного екрана — вона ж на MainButton (null — кнопки немає)
const MAIN = {
  home: { text: 'Замовити креслення', go: 'new' },
  balance: { text: 'Поповнити баланс', run: topUp },
  new: { text: 'Далі до оплати', run: submitOrder },
  friends: { text: 'Копіювати посилання', run: copyLink },
  support: { text: 'Надіслати', run: sendSupport },
};

function notify(text) {
  tg?.isVersionAtLeast('6.2') ? tg.showAlert(text) : alert(text);
}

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

// кнопки-перемикачі: у групі натиснута одна
function choose(selector, button) {
  document.querySelectorAll(selector).forEach(b => b.setAttribute('aria-pressed', String(b === button)));
}

// поповнення й замовлення: поки що лише вигляд, сервера ще немає
function topUp() {
  notify('Поповнення звідси ще не підключене. Поки що — кнопка «Баланс» у чаті бота.');
}

document.querySelectorAll('[data-amount]').forEach(button => button.addEventListener('click', () => {
  choose('[data-amount]', button);
  document.getElementById('credit').textContent = `${button.dataset.amount} грн`;
}));
document.querySelectorAll('[data-theme]').forEach(button =>
  button.addEventListener('click', () => choose('[data-theme]', button)));

document.querySelectorAll('.uploads input').forEach(input => input.addEventListener('change', () => {
  const label = input.closest('label');
  const note = label.querySelector('small');
  const files = input.files;
  label.classList.toggle('filled', files.length > 0);
  note.textContent = !files.length ? note.dataset.default : files.length === 1 ? files[0].name : `обрано: ${files.length}`;
}));

function submitOrder() {
  if (!document.querySelector('[data-theme][aria-pressed="true"]')) return notify('Обери тему.');
  if (![...document.querySelectorAll('.uploads input')].some(i => i.files.length)) {
    return notify('Додай методичку або фото завдання.');
  }
  notify('Замовлення звідси ще не надсилається. Поки що оформи його в чаті бота.');
}

document.querySelectorAll('[data-file]').forEach(button =>
  button.addEventListener('click', () => notify('Це приклад: файли з’являться тут після підключення сервера.')));

// профіль і реферальне посилання: ім'я та id дає Telegram
const user = tg?.initDataUnsafe?.user;
const refLink = user ? `https://t.me/kreslykrgz_bot?start=ref_${user.id}` : '';
if (user) {
  document.getElementById('name').textContent = user.first_name;
  document.getElementById('avatar').textContent = user.first_name.slice(0, 1).toUpperCase();
  document.getElementById('reflink').textContent = refLink;
}

function copyLink() {
  if (!refLink) return notify('Відкрий застосунок із бота, щоб отримати посилання.');
  navigator.clipboard.writeText(refLink).then(
    () => notify('Посилання скопійовано.'),
    () => notify('Не вдалося скопіювати. Виділи посилання й скопіюй вручну.'));
}

document.getElementById('copy').addEventListener('click', copyLink);

// підтримка: текст і файли йдуть на сервер бота, адресу якого бот передає в ?api=
const query = new URLSearchParams(location.search);
const server = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(query.get('api')) ? query.get('api') : '';
const message = document.getElementById('message');
const fileInput = document.getElementById('files');
let files = [];
let sending = false;

function chooseKind(kind) {
  choose('[data-kind]', document.querySelector(`[data-kind="${kind}"]`));
}
chooseKind(query.get('type') === 'problem' ? 'problem' : 'question');
document.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => chooseKind(b.dataset.kind)));

function showFiles() {
  document.getElementById('picked').replaceChildren(...files.map((file, i) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = file.name;
    const remove = document.createElement('button');
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Прибрати ${file.name}`);
    remove.addEventListener('click', () => { files.splice(i, 1); showFiles(); });
    item.append(name, remove);
    return item;
  }));
}

fileInput.addEventListener('change', () => {
  files = files.concat([...fileInput.files]);
  fileInput.value = '';
  if (files.length > 5) notify('Не більше 5 файлів.');
  files = files.slice(0, 5);
  showFiles();
});

async function sendSupport() {
  if (sending) return;
  const text = message.value.trim();
  if (!text && !files.length) return notify('Напиши, що сталося, або додай файл.');
  if (files.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024) return notify('Файли завеликі: разом до 20 МБ.');
  if (!server || !tg?.initData) return notify('Зв’язку з ботом зараз немає. Відкрий застосунок з нового меню (/start).');

  const form = new FormData();
  form.append('initData', tg.initData);
  form.append('type', document.querySelector('[data-kind][aria-pressed="true"]').dataset.kind);
  form.append('text', text);
  files.forEach(f => form.append('files', f, f.name));

  const button = document.getElementById('send');
  sending = button.disabled = true;
  button.textContent = 'Надсилаю…';
  tg.MainButton.showProgress();
  try {
    const answer = await fetch(`${server}/support`, { method: 'POST', body: form, signal: AbortSignal.timeout?.(120000) });
    const result = await answer.json();
    if (!result.ok) return notify(result.error);
    message.value = '';
    files = [];
    showFiles();
    notify('Надіслано. Відповідь прийде в чат з ботом.');
  } catch {
    notify('Не вдалося надіслати. Відкрий застосунок з нового меню (/start) і спробуй ще раз.');
  } finally {
    sending = button.disabled = false;
    button.textContent = 'Надіслати';
    tg.MainButton.hideProgress();
  }
}

document.getElementById('send').addEventListener('click', sendSupport);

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

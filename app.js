'use strict';

const tg = window.Telegram?.WebApp;
const screens = [...document.querySelectorAll('[data-screen]')];
const tabs = [...document.querySelectorAll('[data-tab]')];

// головна дія кожного екрана — вона ж на MainButton (null — кнопки немає)
const MAIN = {
  home: { text: 'Замовити креслення', go: 'new' },
  balance: { text: 'Поповнити', run: topUp },
  new: { text: 'Надіслати', run: submitOrder },
  friends: { text: 'Надіслати другу', run: shareLink },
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
  if (id !== 'new' && !ordered.hidden) {   // пішли з екрана очікування — наступного разу знову форма
    ordered.hidden = true;
    orderForm.hidden = false;
  }
  screens.forEach(s => { s.hidden = s.dataset.screen !== id; });
  tabs.forEach(t => {
    if (t.dataset.tab === id) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (id === 'admin') loadAdmin();
  if (id === 'profile' || id === 'balance' || id === 'friends') loadMe();
  if (id === 'new') { loadMe(); refreshOrder(); }
  if (!tg) return;
  if (tg.isVersionAtLeast('6.1')) id === 'home' ? tg.BackButton.hide() : tg.BackButton.show();
  const main = id === 'new' && !ordered.hidden ? null : MAIN[id];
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

const custom = document.getElementById('custom');
const credit = document.getElementById('credit');
document.querySelectorAll('[data-amount]').forEach(button => button.addEventListener('click', () => {
  choose('[data-amount]', button);
  document.getElementById('payment').hidden = true;
  custom.value = '';
  credit.textContent = `${button.dataset.amount} грн`;
}));
custom.addEventListener('input', () => {
  document.getElementById('payment').hidden = true;
  custom.value = custom.value.replace(/\D/g, '').slice(0, 5);
  choose('[data-amount]', null);
  const sum = Number(custom.value);
  credit.textContent = sum >= 50 && sum <= 20000 ? `${sum} грн` : '—';
});
document.querySelectorAll('[data-theme]').forEach(button =>
  button.addEventListener('click', () => choose('[data-theme]', button)));

// одна зона для завдання: або одна методичка PDF, або до 10 фото (так приймає бот)
const task = document.getElementById('task');
const drop = document.getElementById('drop');
let taskFiles = [];

const isPdf = file => /\.pdf$/i.test(file.name);

function showTask() {
  const thumbs = document.getElementById('thumbs');
  thumbs.querySelectorAll('img').forEach(img => URL.revokeObjectURL(img.src));
  thumbs.replaceChildren(...taskFiles.map((file, i) => {
    const preview = isPdf(file)
      ? el('span', { className: 'doc' }, el('b', { textContent: 'PDF' }), el('small', { textContent: file.name }))
      : el('img', { src: URL.createObjectURL(file), alt: file.name });
    const remove = el('button', { type: 'button', textContent: '×' });
    remove.setAttribute('aria-label', `Прибрати ${file.name}`);
    remove.addEventListener('click', () => { taskFiles.splice(i, 1); showTask(); });
    return el('li', {}, preview, remove);
  }));
  drop.classList.toggle('filled', taskFiles.length > 0);
  drop.querySelector('b').textContent = taskFiles.length ? 'Додати ще' : 'Кинь сюди завдання';
}

function addTask(added) {
  const fit = added.filter(f => isPdf(f) || f.type.startsWith('image/'));
  if (fit.length < added.length) notify('Підходять тільки PDF і фото.');
  if (!fit.length) return;
  const pdf = fit.find(isPdf);
  if (pdf) {
    if (taskFiles.length || fit.length > 1) notify('Методичка PDF іде одна, без фото. Залишив тільки її.');
    taskFiles = [pdf];
  } else {
    const photos = taskFiles.filter(f => !isPdf(f)).concat(fit);
    if (photos.length > 10) notify('Не більше 10 фото.');
    taskFiles = photos.slice(0, 10);
  }
  showTask();
  haptic('tap');
}

task.addEventListener('change', () => { addTask([...task.files]); task.value = ''; });
['dragenter', 'dragover'].forEach(type => drop.addEventListener(type, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(type => drop.addEventListener(type, () => drop.classList.remove('over')));
drop.addEventListener('drop', e => { e.preventDefault(); addTask([...e.dataTransfer.files]); });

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

// вікно Telegram «переслати» з готовим текстом
function shareLink() {
  if (!refLink) return notify('Відкрий застосунок із бота, щоб отримати посилання.');
  const text = 'Креслик накреслить твоє креслення з нарисної геометрії. Замовляй тут:';
  const url = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(text)}`;
  tg.openTelegramLink(url);
}
document.getElementById('share').addEventListener('click', shareLink);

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

// ---------- тема: світла за замовчуванням, вибір запам'ятовується
function setMode(mode) {
  const dark = mode === 'dark';
  document.documentElement.dataset.mode = mode;
  document.querySelectorAll('.theme').forEach(b => b.setAttribute('aria-pressed', String(dark)));
  const color = dark ? '#151618' : '#FFFFFF';
  if (tg?.isVersionAtLeast('6.1')) {
    tg.setHeaderColor(color);
    tg.setBackgroundColor(color);
  }
  if (tg?.isVersionAtLeast('7.10')) tg.setBottomBarColor(color);
  try { localStorage.setItem('mode', mode); } catch { /* сховище вимкнене — тема до закриття */ }
}
document.querySelectorAll('.theme').forEach(b => b.addEventListener('click',
  () => setMode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark')));

// ---------- дані з бота
async function api(path, fields = {}, files = []) {
  if (!server || !tg?.initData) throw new Error('offline');
  const form = new FormData();
  form.append('initData', tg.initData);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  files.forEach(([key, file]) => form.append(key, file, file.name));
  const answer = await fetch(`${server}${path}`, { method: 'POST', body: form, signal: AbortSignal.timeout?.(files.length ? 120000 : 30000) });
  return answer.json();
}

// імена й тексти з бази — лише через textContent
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const money = n => `${n.toLocaleString('uk-UA')} грн`;

const STATUS = {
  new: ['Чекає оплати', 1], waiting_payment: ['Чекає оплати', 1], rejected: ['Не оплачено', 1],
  paid: ['Креслимо', 2], done: ['Готово', 4], refunded: ['Повернено', 0],
};

function orderCard(order) {
  const [label, done] = STATUS[order.status] || [order.status, 0];
  const card = el('article', { className: 'order' },
    el('header', {},
      el('b', { textContent: `Замовлення №${order.id}` }),
      el('span', { className: `status${order.status === 'done' ? ' ready' : ''}`, textContent: label })),
    el('p', { textContent: order.title + (order.variant ? `, варіант ${order.variant}` : '') }),
    el('ol', { className: 'steps' }, ...['Прийнято', 'Креслимо', 'Перевірка', 'Готово']
      .map((step, i) => el('li', { className: i < done ? 'done' : '', textContent: step }))));
  if (order.status === 'done') {
    const send = el('button', { className: 'redo send', textContent: 'Надіслати PDF і DXF у чат' });
    send.addEventListener('click', async () => {
      send.disabled = true;
      try {
        const result = await api('/files', { oid: order.id });
        notify(result.ok ? 'Надіслав у чат з ботом.' : result.error);
      } catch {
        notify('Не вдалося. Відкрий застосунок з нового меню (/start).');
      }
      send.disabled = false;
    });
    card.append(send);
  }
  if (['new', 'waiting_payment', 'rejected'].includes(order.status)) {
    const pay = el('button', { className: 'redo', textContent: `Оплатити з балансу · ${money(price)}` });
    pay.addEventListener('click', () => payOrder(order.id, pay));
    card.append(pay);
  }
  return card;
}

async function loadMe() {
  let me;
  try {
    me = await api('/me');
    if (!me.ok) throw new Error(me.error);
  } catch {
    document.getElementById('offline').hidden = false;
    return;
  }
  document.getElementById('offline').hidden = true;
  price = me.price;
  balanceNow = me.balance;
  const values = { price: money(me.price), balance: money(me.balance), count: me.count, friends: me.friends.length, earned: money(me.earned) };
  Object.entries(values).forEach(([key, value]) =>
    document.querySelectorAll(`[data-me="${key}"]`).forEach(node => { node.textContent = value; }));
  document.getElementById('orders').replaceChildren(...(me.orders.length
    ? me.orders.map(orderCard)
    : [el('p', { className: 'empty', textContent: 'Замовлень ще немає.' })]));
  document.getElementById('friends-list').replaceChildren(...me.friends.map(f => el('li', {},
    el('span', {}, f.name || 'Друг', el('small', { textContent: f.paid ? 'замовив' : 'ще не замовив' })))));
  if (!me.friends.length) {
    document.getElementById('friends-list').append(el('li', { className: 'none', textContent: 'Поки нікого. Надішли посилання першому другу.' }));
  }
  document.getElementById('to-admin').hidden = !me.admin;
  document.getElementById('history').replaceChildren(...me.history.map(h => el('li', {},
    el('span', {}, h.delta > 0 ? 'Зараховано' : 'Списано', el('small', {
      textContent: `${new Date(h.created * 1000).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' })} · залишок ${money(h.balance)}`,
    })),
    el('b', { textContent: `${h.delta > 0 ? '+' : '−'}${money(Math.abs(h.delta))}` }))));
  if (!me.history.length) {
    document.getElementById('history').append(el('li', { className: 'empty', textContent: 'Операцій ще не було.' }));
  }
}

// ---------- дії з ботом: кнопка неактивна, доки триває запит
let price = 250;
let balanceNow = 0;

async function act(button, work) {
  if (button.disabled) return;
  button.disabled = true;
  tg?.MainButton.showProgress();
  try {
    await work();
  } catch {
    notify('Зв’язку з ботом немає. Закрий застосунок і відкрий його з меню (/start).');
  } finally {
    button.disabled = false;
    tg?.MainButton.hideProgress();
  }
}

// відповідь сервера: помилку показуємо, успіх — true
function ok(result) {
  if (result.error) notify(result.error);
  return result.ok;
}

async function payOrder(oid, button) {
  if (!await confirmAction(`Списати ${money(price)} з балансу за замовлення №${oid}?`)) return;
  await act(button, async () => {
    if (!ok(await api('/pay', { oid }))) return;
    orderDone();
    orderForm.hidden = true;
    ordered.hidden = false;
    show('new');
  });
}

// ---------- замовлення
const orderForm = document.getElementById('form');
const dialog = document.getElementById('dialog');
let poll;
const ordered = document.getElementById('ordered');

// аркуш на екранах очікування: силует справжнього креслення (піраміда й пряма, три проєкції, штамп 185×55)
// [контур, клас] — у порядку, в якому креслять
const SHEET = [
  ['M6 6H414V291H6ZM24 12H408V285H24Z', 'thin'],                                  // аркуш і рамка
  ['M223 208H408M223 208V285', ''],                                                // штамп
  ['M223 222H408M223 236H408M353 236V285M353 250H408M353 264H408M368 250V264M381 250V264M392 250V264', ''],
  ['M223 215H278M223 229H278M223 243H353M223 250H278M223 257H278M223 264H353M223 271H278M223 278H278M232 208V236M240 208V285M258 208V285M270 208V285M278 208V285M353 208V285', 'thin'],
  ['M282 252H340M290 259H332M357 246H362M372 246H377M395 246H403M396 258H404M357 275H372M383 275H396', 'thin'],
  ['M34 143H390M204 16V204M204 143L292 231', 'thin'],                              // осі
  ['M46 128L112 20L172 128Z', ''],                                                 // фронтальна проєкція
  ['M112 20L108 128', ''],
  ['M46 158H172L104 262Z', ''],                                                    // горизонтальна
  ['M46 158L110 192L172 158M110 192L104 262', ''],
  ['M222 128L256 20L336 128Z', ''],                                                // профільна
  ['M58 136L150 40', 'cut'],                                                       // пряма
  ['M74 120V222M96 96V238M126 65V208M140 50V176', 'thin'],                         // лінії зв'язку
  ['M96 96H312M126 65H283M96 238H292V143M126 208H262V143', 'thin'],
  ['M96 238L126 208M300 112L312 96M262 44L283 65', 'cut'],
  ['M92 96a4 4 0 1 0 8 0a4 4 0 1 0-8 0M122 65a4 4 0 1 0 8 0a4 4 0 1 0-8 0M92 238a4 4 0 1 0 8 0a4 4 0 1 0-8 0M122 208a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'cut'],
  ['M106 14h6M40 134h6M175 134h6M38 154h6M176 154h6M100 272h6M250 14h6M340 134h6M30 138h7M386 152h7M84 90h6M130 58h6M84 242h6M132 210h6', ''], // позначення точок
  ['M36 268H150M36 277H178', 'thin'],                                              // напис під кресленням
];
document.querySelectorAll('.draft').forEach(sheet => sheet.append(...SHEET.map(([d, kind], i) => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  path.setAttribute('class', kind);
  path.setAttribute('pathLength', '1');
  path.style.setProperty('--i', i);
  return path;
})));
document.getElementById('to-chat').addEventListener('click', () => tg?.close());

function submitOrder() {
  if (!dialog.hidden) return;
  const files = taskFiles;
  const comment = document.getElementById('comment').value.trim();
  if (!files.length && comment.length < 20) return notify('Додай методичку чи фото або докладно опиши умову в коментарі.');
  if (files.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024) return notify('Файли завеликі: разом до 20 МБ.');
  const theme = document.querySelector('[data-theme][aria-pressed="true"]');
  act(document.getElementById('order-send'), async () => {
    const sent = await api('/order', {
      variant: document.getElementById('variant').value.trim(),
      theme: theme ? theme.textContent.trim() : '',
      comment,
    }, files.map(f => ['files', f]));
    if (ok(sent)) await refreshOrder();
  });
}

function bubble(message) {
  const node = el('div', { className: 'bubble' }, el('p', { textContent: message.text }));
  message.buttons.forEach(button => {
    const control = el('button', { className: 'btn wide soft', textContent: button.text });
    control.addEventListener('click', () => {
      if (button.data.startsWith('pay:')) return payOrder(Number(button.data.slice(4)), control);
      if (button.data === 'bal') return show('balance');
      act(control, async () => {
        if (ok(await api('/order/press', { data: button.data }))) await refreshOrder();
      });
    });
    node.append(control);
  });
  return node;
}

async function refreshOrder() {
  clearTimeout(poll);
  if (!ordered.hidden) return;
  let state;
  try {
    state = await api('/order/state');
  } catch {
    if (!dialog.hidden) poll = setTimeout(refreshOrder, 4000);
    return;
  }
  if (!state.ok) return;
  const active = state.busy || state.messages.length > 0;
  orderForm.hidden = active;
  dialog.hidden = !active;
  document.getElementById('wait').hidden = !state.busy;
  document.getElementById('reply').hidden = !state.input;
  document.getElementById('bubbles').replaceChildren(...state.messages.map(bubble));
  if (current === 'new' && tg) active ? tg.MainButton.hide() : tg.MainButton.show();
  if (state.busy) poll = setTimeout(refreshOrder, 2000);
}

function orderDone() {
  clearTimeout(poll);
  dialog.hidden = true;
  orderForm.hidden = false;
  taskFiles = [];
  showTask();
  document.getElementById('variant').value = document.getElementById('comment').value = '';
}

document.getElementById('order-send').addEventListener('click', submitOrder);
const restart = document.getElementById('restart');
restart.addEventListener('click', () => act(restart, async () => {
  if (!ok(await api('/order/reset'))) return;
  orderDone();
  if (tg) tg.MainButton.show();
}));
const answer = document.getElementById('answer');
const answerSend = document.getElementById('answer-send');
answerSend.addEventListener('click', () => {
  const text = answer.value.trim();
  if (!text) return;
  act(answerSend, async () => {
    if (!ok(await api('/order/text', { text }))) return;
    answer.value = '';
    await refreshOrder();
  });
});
answer.addEventListener('keydown', e => { if (e.key === 'Enter') answerSend.click(); });

// ---------- поповнення
const payment = document.getElementById('payment');
const card = document.getElementById('card');
const receipt = document.getElementById('receipt');
let top_up = null;

function topUp() {
  const picked = document.querySelector('[data-amount][aria-pressed="true"]');
  const uah = picked ? Number(picked.dataset.amount) : Number(custom.value);
  if (!(uah >= 50 && uah <= 20000)) return notify('Сума — від 50 до 20000 грн.');
  act(document.getElementById('topup'), async () => {
    const result = await api('/topup', { uah, promo: document.getElementById('promo').value.trim() });
    if (!ok(result)) return;
    top_up = result;
    if (result.promo_error) notify(result.promo_error);
    credit.textContent = money(result.credit);
    document.getElementById('payment-title').textContent =
      `Поповнення №${result.tid}: ${money(result.uah)}, на баланс прийде ${money(result.credit)}.`;
    document.getElementById('pay-stars').textContent = `Оплатити зірками: ${result.stars} ⭐`;
    document.getElementById('pay-card').hidden = !result.card;
    card.hidden = true;
    payment.hidden = false;
    payment.scrollIntoView({ behavior: 'smooth' });
  });
}
document.getElementById('topup').addEventListener('click', topUp);

document.getElementById('pay-stars').addEventListener('click', e => act(e.currentTarget, async () => {
  const result = await api('/topup/stars', { tid: top_up.tid });
  if (!ok(result)) return;
  tg.openInvoice(result.link, status => {
    if (status !== 'paid') return;
    payment.hidden = true;
    notify('Оплачено. Баланс поповнено.');
    setTimeout(loadMe, 1500);
  });
}));

document.getElementById('pay-card').addEventListener('click', e => act(e.currentTarget, async () => {
  const result = await api('/topup/card', { tid: top_up.tid });
  if (!ok(result)) return;
  document.getElementById('card-number').textContent = result.number;
  document.getElementById('card-details').textContent = [
    `Сума: ${money(result.uah)}`, result.holder && `Отримувач: ${result.holder}`, result.bank && `Банк: ${result.bank}`,
    `Коментар до переказу: ${result.comment}`].filter(Boolean).join('\n');
  card.hidden = false;
}));

document.getElementById('card-copy').addEventListener('click', () => {
  const number = document.getElementById('card-number').textContent.replace(/\s/g, '');
  navigator.clipboard.writeText(number).then(
    () => notify('Номер скопійовано.'),
    () => notify('Не вдалося скопіювати. Виділи номер вручну.'));
});

receipt.addEventListener('change', () => {
  document.getElementById('receipt-name').textContent = receipt.files[0]?.name || 'фото або PDF';
});

document.getElementById('receipt-send').addEventListener('click', e => {
  if (!receipt.files[0]) return notify('Прикріпи квитанцію.');
  act(e.currentTarget, async () => {
    if (!ok(await api('/topup/receipt', { tid: top_up.tid }, [['file', receipt.files[0]]]))) return;
    receipt.value = '';
    receipt.dispatchEvent(new Event('change'));
    payment.hidden = true;
    notify('Квитанцію отримано. Після перевірки гроші з’являться на балансі.');
  });
});

// ---------- адмінка (права перевіряє сервер)
const search = document.getElementById('search');
let openUser = null;
let searchTimer;

async function loadAdmin() {
  const list = document.getElementById('users');
  let data;
  try {
    data = await api('/admin/users', { q: search.value });
    if (!data.ok) return list.replaceChildren(el('p', { className: 'empty', textContent: data.error }));
  } catch {
    return list.replaceChildren(el('p', { className: 'empty', textContent: 'Зв’язку з ботом немає. Відкрий застосунок з нового меню (/start).' }));
  }
  const totals = [[data.total.users, 'людей'], [data.total.paid, 'оплачених замовлень'], [money(data.total.money), 'на балансах']];
  document.getElementById('totals').replaceChildren(...totals.map(([value, label]) =>
    el('div', { className: 'card' }, el('strong', { textContent: value }), el('span', { textContent: label }))));
  list.replaceChildren(...data.users.map(person));
  if (!data.users.length) list.replaceChildren(el('p', { className: 'empty', textContent: 'Нікого не знайдено.' }));
  else if (data.found > data.users.length) {
    list.append(el('p', { className: 'empty', textContent: `Показано ${data.users.length} з ${data.found} — уточни пошук.` }));
  }
  const names = new Map(data.users.map(u => [u.uid, u.name]));
  document.getElementById('log').replaceChildren(...data.log.map(entry => el('li', {},
    el('span', {}, names.get(entry.uid) || `id ${entry.uid}`, el('small', {
      textContent: new Date(entry.created * 1000).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' })
        + (entry.reason ? ` · ${entry.reason}` : ''),
    })),
    el('b', { textContent: `${entry.delta > 0 ? '+' : '−'}${money(Math.abs(entry.delta))}` }))));
}

function person(user) {
  const name = user.name || 'Без імені';
  const head = el('button', {},
    el('span', {}, name, el('small', { textContent: `${user.username ? '@' + user.username : 'id ' + user.uid} · замовлень: ${user.orders}` })),
    el('b', { textContent: money(user.balance) }));
  const box = el('div', { className: 'person' }, head);
  head.addEventListener('click', () => {
    const opened = box.querySelector('.edit');
    document.querySelectorAll('.person .edit').forEach(node => node.remove());
    openUser = opened ? null : user.uid;
    if (!opened) box.append(editor(user, name));
  });
  if (user.uid === openUser) box.append(editor(user, name));
  return box;
}

function editor(user, name) {
  const amount = el('input', { type: 'text', inputMode: 'numeric', placeholder: 'Сума, грн', autocomplete: 'off' });
  const reason = el('input', { type: 'text', placeholder: 'Причина (необов’язково)', maxLength: 200 });
  const tell = el('input', { type: 'checkbox', checked: true });
  const add = el('button', { className: 'btn add', textContent: 'Нарахувати' });
  const take = el('button', { className: 'btn', textContent: 'Списати' });

  async function change(sign) {
    const sum = Number(amount.value.trim());
    if (!Number.isInteger(sum) || sum <= 0) return notify('Введи суму цілим числом гривень.');
    const question = `${sign > 0 ? 'Нарахувати' : 'Списати'} ${money(sum)} — ${name} (id ${user.uid})?`;
    if (!await confirmAction(question)) return;
    add.disabled = take.disabled = true;
    try {
      const result = await api('/admin/balance', {
        uid: user.uid, delta: sign * sum, reason: reason.value, notify: tell.checked ? '1' : '0',
      });
      if (!result.ok) notify(result.error);
      else {
        notify(`Готово. На балансі ${money(result.balance)}.` + (tell.checked && !result.told ? ' Повідомлення людині не дійшло.' : ''));
        openUser = null;
        await loadAdmin();
      }
    } catch {
      notify('Немає відповіді. Перевір баланс у списку, перш ніж повторювати.');
    }
    add.disabled = take.disabled = false;
  }
  add.addEventListener('click', () => change(1));
  take.addEventListener('click', () => change(-1));

  return el('div', { className: 'edit' }, amount, reason,
    el('label', { className: 'check' }, tell, 'Повідомити людину в боті'),
    el('div', { className: 'actions' }, add, take));
}

function confirmAction(question) {
  if (!tg?.isVersionAtLeast('6.2')) return Promise.resolve(confirm(question));
  return new Promise(resolve => tg.showConfirm(question, resolve));
}

search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadAdmin, 350);
});

const first = screenFromHash();

if (tg) {
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast('6.1')) tg.BackButton.onClick(() => { haptic('tap'); show('home'); });
  tg.MainButton.onClick(() => {
    haptic('tap');
    const main = MAIN[current];
    if (main) main.run ? main.run() : show(main.go);
  });
}

let saved = null;
try { saved = localStorage.getItem('mode'); } catch { /* без сховища — світла */ }
setMode(saved === 'dark' ? 'dark' : 'light');

show(first);

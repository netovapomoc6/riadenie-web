'use strict';
const API = 'https://netovapomoc.app.n8n.cloud/webhook/noc-dashboard';
const KLUC = 'riadenie-relacia';
const PROJEKTY = [['aid', 'AI destinácie'], ['yanify', 'Yanify'], ['horeca', 'AI Horeca'], ['licencie', 'Licencie'], ['investor', 'Stránka pre investorov']];
const NAZVY = { lic_stav: 'Dopyty od partnerov' };
const TYPY = { n8n: ['v noci kontroluje', 'ok'], claude: ['v noci tvorí návrhy', 'ok'], nepripravene: ['nepripravené', 'pozor'] };
const obsah = document.getElementById('obsah');
const odhlasit = document.getElementById('odhlasit');
let data = null;
let hlaska = '';

function el(znacka, atributy, ...deti) {
  const e = document.createElement(znacka);
  for (const [k, v] of Object.entries(atributy || {})) {
    if (k === 'onclick') e.addEventListener('click', v);
    else if (v !== false && v !== null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const d of deti) if (d !== null && d !== undefined) e.append(d);
  return e;
}

const relacia = () => localStorage.getItem(KLUC) || '';

async function volaj(telo) {
  let r;
  try {
    r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) });
  } catch (e) {
    return { ok: false, chyba: 'Spojenie zlyhalo. Skúste znova.' };
  }
  const j = await r.json().catch(() => ({ ok: false, chyba: 'Server neodpovedal správne.' }));
  if (r.status === 401 && telo.akcia !== 'over') {
    localStorage.removeItem(KLUC);
    prihlasenie('Prihlásenie vypršalo.');
  }
  return j;
}

function prihlasenie(sprava) {
  data = null;
  odhlasit.hidden = true;
  const info = el('p', { class: 'hlaska', role: 'status' }, sprava || '');
  const tlacidlo = el('button', { onclick: async () => {
    tlacidlo.disabled = true;
    const j = await volaj({ akcia: 'link' });
    info.textContent = j.ok ? 'Odkaz je v schránke jan@netovapomoc.sk. Platí 30 minút.' : j.chyba;
    tlacidlo.disabled = false;
  } }, 'Poslať prihlasovací odkaz');
  obsah.replaceChildren(el('section', {}, el('h1', {}, 'Prihlásenie'), el('p', {}, 'Pošleme jednorazový odkaz na váš e-mail. Heslo netreba.'), el('div', { class: 'rad' }, tlacidlo), info));
}

function potvrdOdkaz(token) {
  const info = el('p', { class: 'hlaska', role: 'status' });
  const tlacidlo = el('button', { onclick: async () => {
    tlacidlo.disabled = true;
    const j = await volaj({ akcia: 'over', token });
    history.replaceState(null, '', location.pathname);
    if (!j.ok) return prihlasenie(j.chyba);
    localStorage.setItem(KLUC, j.session);
    nacitaj();
  } }, 'Prihlásiť sa');
  obsah.replaceChildren(el('section', {}, el('h1', {}, 'Prihlásenie'), el('div', { class: 'rad' }, tlacidlo), info));
}

async function nacitaj() {
  const j = await volaj({ akcia: 'prehlad', token: relacia() });
  if (!j.ok) {
    if (relacia()) obsah.replaceChildren(el('section', {}, el('p', { class: 'chyba' }, j.chyba), el('button', { onclick: nacitaj }, 'Skúsiť znova')));
    return;
  }
  data = j;
  kresli();
}

const datum = s => new Date(s + 'T12:00:00').toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
const hodina = s => new Date(s).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
const zapnuty = id => data.prepinace.some(p => p.projekt === id && p.zapnute);

async function prepni(id, zapnute, tlacidlo) {
  tlacidlo.disabled = true;
  const j = await volaj({ akcia: 'prepni', token: relacia(), projekt: id, zapnute });
  if (!j.ok && !relacia()) return;
  hlaska = j.ok ? (zapnute ? 'Nočná prevádzka zapnutá.' : 'Nočná prevádzka vypnutá.') : j.chyba;
  await nacitaj();
}

async function skuska(tlacidlo) {
  tlacidlo.disabled = true;
  tlacidlo.textContent = 'Skúšam…';
  const j = await volaj({ akcia: 'spusti', token: relacia() });
  if (!j.ok && !relacia()) return;
  hlaska = j.ok ? (j.riadkov ? 'Skúška hotová, report je nižšie.' : 'Nie je zapnutý žiadny projekt, nič sa nespustilo.') : j.chyba;
  await nacitaj();
}

function sprava(text) {
  if (text.length <= 300) return el('p', { class: 'sede text' }, text);
  const prvy = text.split('\n')[0].slice(0, 140);
  return el('details', {}, el('summary', {}, prvy), el('p', { class: 'text' }, text));
}

function report(id) {
  const riadky = data.reporty.filter(r => r.projekt === id);
  if (!riadky.length) return [el('p', { class: 'sede' }, 'Zatiaľ žiadny report. Vznikne po prvej noci so zapnutou prevádzkou.')];
  const skupiny = new Map();
  for (const r of riadky) {
    const kluc = r.noc + '|' + r.rezim;
    if (!skupiny.has(kluc)) skupiny.set(kluc, []);
    skupiny.get(kluc).push(r);
  }
  return [...skupiny.values()].slice(0, 7).flatMap(s => [
    el('h3', {}, datum(s[0].noc) + (s[0].rezim === 'noc' ? ' – noc' : ' – skúška') + ' (' + hodina(s[0].cas) + ')'),
    el('ul', {}, ...s.slice(0, 20).map(r => el('li', {},
      el('strong', { class: r.stav }, r.stav === 'ok' ? '✓ ' : r.stav === 'chyba' ? '✕ ' : '! '),
      el('strong', {}, r.proces),
      sprava(r.sprava))))
  ]);
}

function kresli() {
  odhlasit.hidden = false;
  const id = PROJEKTY.some(p => '#' + p[0] === location.hash) ? location.hash.slice(1) : PROJEKTY[0][0];
  const nazov = PROJEKTY.find(p => p[0] === id)[1];
  const on = zapnuty(id);
  const nav = el('nav', {}, ...PROJEKTY.map(([p, n]) => el('a', { href: '#' + p, 'aria-current': p === id ? 'page' : false }, el('span', { class: 'bod' + (zapnuty(p) ? ' zap' : '') }), n)));
  const prepinac = el('button', { class: on ? 'zapnute' : 'vypnute', 'aria-pressed': String(on), onclick: () => prepni(id, !on, prepinac) }, on ? 'Zapnuté – vypnúť' : 'Vypnuté – zapnúť');
  const test = el('button', { class: 'slabe', onclick: () => skuska(test) }, 'Vyskúšať teraz');
  const procesy = data.procesy.filter(p => p.projekt === id).map(p => {
    const [text, farba] = TYPY[p.typ] || [p.typ, 'pozor'];
    return el('li', {}, el('strong', {}, NAZVY[p.kod] || p.nazov), el('span', { class: 'stitok ' + farba }, text), el('p', { class: 'sede' }, p.popis));
  });
  obsah.replaceChildren(
    nav,
    el('section', {}, el('h1', {}, nazov),
      el('p', { class: 'sede' }, 'Zapnutý projekt beží každú noc. Nič neposiela, nezverejňuje ani neplatí – iba kontroluje a pripravuje návrhy.'),
      el('div', { class: 'rad' }, prepinac, test),
      el('p', { class: 'sede' }, 'Skúška skontroluje všetky zapnuté projekty, návrhy vznikajú len v noci.'),
      el('p', { class: 'hlaska', role: 'status' }, hlaska)),
    el('section', {}, el('h2', {}, 'Ranný report'), ...report(id)),
    el('section', {}, el('h2', {}, 'Napojené procesy'), el('ul', {}, ...procesy))
  );
}

odhlasit.addEventListener('click', async () => {
  await volaj({ akcia: 'odhlas', token: relacia() });
  localStorage.removeItem(KLUC);
  prihlasenie('Odhlásené.');
});

function start() {
  const m = location.hash.match(/^#login=([0-9a-f]{64})$/);
  if (m) return potvrdOdkaz(m[1]);
  if (relacia()) return nacitaj();
  prihlasenie('');
}

window.addEventListener('hashchange', () => {
  hlaska = '';
  if (location.hash.startsWith('#login=')) return start();
  if (data) kresli();
});
start();

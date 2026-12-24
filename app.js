'use strict';
const API = 'https://netovapomoc.app.n8n.cloud/webhook/noc-dashboard';
const KLUC = 'riadenie-relacia';
const PROJEKTY = [
  ['aid', 'AI destinácie', 'Appka, ktorá zostaví program výletu'],
  ['yanify', 'Yanify', 'Web a online firma pre malé firmy'],
  ['horeca', 'AI Horeca', 'Denné menu a reklama pre reštaurácie'],
  ['licencie', 'Licencie', 'Prenájom nášho systému partnerom v zahraničí'],
  ['investor', 'Stránka pre investorov', 'Predstavenie našich appiek investorom']
];
const ZNAKY = { ok: '✓', pozor: '!', chyba: '✕' };
const obsah = document.getElementById('obsah');
const nav = document.getElementById('nav');
const podtitul = document.getElementById('podtitul');
const odhlasit = document.getElementById('odhlasit');
const oznamEl = document.getElementById('oznam');
let data = null;
let oznamCas = 0;

function el(znacka, atributy, ...deti) {
  const e = document.createElement(znacka);
  for (const [k, v] of Object.entries(atributy || {})) {
    if (k === 'onclick') e.addEventListener('click', v);
    else if (v !== false && v !== null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const d of deti) if (d !== null && d !== undefined) e.append(d);
  return e;
}

function oznam(text, zle) {
  clearTimeout(oznamCas);
  oznamEl.textContent = text;
  oznamEl.className = 'vidno' + (zle ? ' zle' : '');
  oznamCas = setTimeout(() => { oznamEl.className = ''; }, 5000);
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

function bezPrihlasenia() {
  data = null;
  odhlasit.hidden = true;
  nav.hidden = true;
  podtitul.textContent = '';
}

function prihlasenie(sprava) {
  bezPrihlasenia();
  const info = el('p', { class: 'info', role: 'status' }, sprava || '');
  const tlacidlo = el('button', { onclick: async () => {
    tlacidlo.disabled = true;
    const j = await volaj({ akcia: 'link' });
    info.textContent = j.ok ? 'Odkaz je v schránke jan@netovapomoc.sk. Platí 30 minút.' : j.chyba;
    tlacidlo.disabled = false;
  } }, 'Poslať prihlasovací odkaz');
  obsah.replaceChildren(el('section', { class: 'karta prihlasenie' },
    el('span', { class: 'mesiac', 'aria-hidden': 'true' }),
    el('h1', {}, 'Prihlásenie'),
    el('p', { class: 'sede' }, 'Pošleme jednorazový odkaz na váš e-mail. Heslo netreba.'),
    tlacidlo, info));
}

function potvrdOdkaz(token) {
  bezPrihlasenia();
  const tlacidlo = el('button', { onclick: async () => {
    tlacidlo.disabled = true;
    const j = await volaj({ akcia: 'over', token });
    history.replaceState(null, '', location.pathname);
    if (!j.ok) return prihlasenie(j.chyba);
    localStorage.setItem(KLUC, j.session);
    nacitaj();
  } }, 'Prihlásiť sa');
  obsah.replaceChildren(el('section', { class: 'karta prihlasenie' },
    el('span', { class: 'mesiac', 'aria-hidden': 'true' }),
    el('h1', {}, 'Vitajte späť'),
    el('p', { class: 'sede' }, 'Odkaz je pripravený. Potvrďte prihlásenie.'),
    tlacidlo));
}

async function nacitaj() {
  const j = await volaj({ akcia: 'prehlad', token: relacia() });
  if (!j.ok) {
    if (relacia()) obsah.replaceChildren(el('section', { class: 'karta prihlasenie' }, el('p', { class: 'info' }, j.chyba), el('button', { onclick: nacitaj }, 'Skúsiť znova')));
    return;
  }
  data = j;
  kresli();
}

const datum = s => new Date(s + 'T12:00:00').toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'numeric' });
const kratkyDatum = s => new Date(s + 'T12:00:00').toLocaleDateString('sk-SK', { day: 'numeric', month: 'numeric' });
const hodina = s => new Date(s).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' });
const zapnuty = id => data.prepinace.some(p => p.projekt === id && p.zapnute);

async function prepni(id, zapnute, tlacidlo) {
  tlacidlo.disabled = true;
  const j = await volaj({ akcia: 'prepni', token: relacia(), projekt: id, zapnute });
  if (!j.ok && !relacia()) return;
  const nazov = PROJEKTY.find(p => p[0] === id)[1];
  oznam(j.ok ? nazov + ': nočná prevádzka ' + (zapnute ? 'zapnutá.' : 'vypnutá.') : j.chyba, !j.ok);
  await nacitaj();
}

async function skuska(tlacidlo) {
  tlacidlo.disabled = true;
  tlacidlo.textContent = 'Skúšam…';
  const j = await volaj({ akcia: 'spusti', token: relacia() });
  if (!j.ok && !relacia()) return;
  oznam(j.ok ? (j.riadkov ? 'Skúška hotová, report je doplnený.' : 'Nie je zapnutý žiadny projekt, nič sa nespustilo.') : j.chyba, !j.ok);
  await nacitaj();
}

function prepinac(id, velky) {
  const on = zapnuty(id);
  const nazov = PROJEKTY.find(p => p[0] === id)[1];
  const b = el('button', { class: 'prepinac' + (velky ? ' velky' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': 'Nočná prevádzka – ' + nazov, onclick: () => prepni(id, !on, b) });
  return b;
}

function skupiny(id) {
  const mapa = new Map();
  for (const r of data.reporty.filter(x => x.projekt === id)) {
    const kluc = r.noc + '|' + r.rezim;
    if (!mapa.has(kluc)) mapa.set(kluc, []);
    mapa.get(kluc).push(r);
  }
  return [...mapa.values()];
}

function pocty(riadky) {
  const p = { ok: 0, pozor: 0, chyba: 0 };
  for (const r of riadky) p[r.stav in p ? r.stav : 'pozor']++;
  const slova = { ok: 'v poriadku', pozor: 'na pozretie', chyba: 'chyby' };
  return el('span', { class: 'pocty' }, ...['chyba', 'pozor', 'ok'].filter(k => p[k]).map(k =>
    el('span', { class: 'stitok ' + k }, ZNAKY[k] + ' ' + p[k], el('span', { class: 'sr' }, ' ' + slova[k]))));
}

function sprava(text) {
  if (text.length <= 300) return el('p', { class: 'sede text' }, text);
  const prvy = text.split('\n')[0].slice(0, 140);
  return el('details', {}, el('summary', {}, prvy), el('p', { class: 'text' }, text));
}

function report(id) {
  const s = skupiny(id);
  if (!s.length) return [el('p', { class: 'prazdne' }, 'Zatiaľ žiadny report. Vznikne po prvej noci so zapnutou prevádzkou.')];
  return s.slice(0, 7).flatMap(g => [
    el('div', { class: 'noc-hlava' },
      el('h3', {}, datum(g[0].noc) + ' · ' + hodina(g[0].cas)),
      el('span', { class: 'pocty' }, el('span', { class: 'stitok' }, g[0].rezim === 'noc' ? 'noc' : 'skúška'), pocty(g))),
    el('ul', {}, ...g.slice(0, 20).map(r => {
      const stav = r.stav in ZNAKY ? r.stav : 'pozor';
      return el('li', { class: 'riadok' },
        el('span', { class: 'znak ' + stav, 'aria-label': stav }, ZNAKY[stav]),
        el('div', {}, el('strong', {}, r.proces), sprava(r.sprava)));
    }))
  ]);
}

function prehlad() {
  const zapnute = PROJEKTY.filter(p => zapnuty(p[0])).length;
  const test = el('button', { class: 'obrys', onclick: () => skuska(test) }, 'Vyskúšať teraz');
  const karty = PROJEKTY.map(([id, nazov, popis]) => {
    const on = zapnuty(id);
    const posledna = skupiny(id)[0];
    return el('article', { class: 'karta projekt' + (on ? ' zap' : '') },
      el('div', { class: 'hore' },
        el('div', {}, el('h2', {}, el('a', { href: '#' + id }, nazov)), el('p', { class: 'sede' }, popis)),
        prepinac(id)),
      el('div', {}, el('span', { class: 'stitok' + (on ? ' zap' : '') }, on ? 'Beží každú noc' : 'Vypnuté')),
      el('div', { class: 'spodok' },
        posledna ? el('span', { class: 'pocty' }, el('span', {}, kratkyDatum(posledna[0].noc) + (posledna[0].rezim === 'noc' ? '' : ' skúška')), pocty(posledna)) : el('span', {}, 'Zatiaľ bez reportu'),
        el('a', { class: 'viac', href: '#' + id }, 'Otvoriť →')));
  });
  return [
    el('section', { class: 'karta uvod' },
      el('div', {},
        el('h1', {}, zapnute ? 'V noci pracuje ' + zapnute + ' z ' + PROJEKTY.length + ' projektov' : 'Nočná prevádzka je vypnutá'),
        el('p', { class: 'sede' }, 'Zapnutý projekt sa každú noc skontroluje a pripraví sa jeden návrh na schválenie. Nič sa neposiela, nezverejňuje ani neplatí.')),
      test),
    el('div', { class: 'mriezka' }, ...karty)
  ];
}

function detail(id) {
  const [, nazov, popis] = PROJEKTY.find(p => p[0] === id);
  const on = zapnuty(id);
  const vsetky = data.procesy.filter(p => p.projekt === id);
  const typ = t => vsetky.filter(p => p.typ === t);
  const test = el('button', { class: 'obrys', onclick: () => skuska(test) }, 'Vyskúšať teraz');
  const polozka = (p, text, farba) => el('li', { class: 'proces' + (p.typ === 'nepripravene' ? ' nepripravene' : '') },
    el('div', { class: 'hore' }, el('strong', {}, p.nazov), el('span', { class: 'stitok ' + farba }, text)),
    el('p', { class: 'sede' }, p.popis));
  const bezia = [...typ('n8n').map(p => polozka(p, 'kontroluje', 'ok')), ...typ('claude').map(p => polozka(p, 'tvorí návrhy', 'ok'))];
  const cakaju = typ('nepripravene').map(p => polozka(p, 'nepripravené', 'pozor'));
  return [
    el('section', { class: 'karta hrdina' },
      el('div', { class: 'hore' },
        el('div', { class: 'nadpis' },
          el('h1', {}, nazov),
          el('p', { class: 'sede' }, popis),
          el('div', { class: 'stav-riadok' }, el('span', { class: 'stitok' + (on ? ' zap' : '') }, on ? 'Beží každú noc' : 'Vypnuté'))),
        prepinac(id, true)),
      el('div', { class: 'akcie' }, test,
        el('p', { class: 'sede' }, 'Skúška hneď skontroluje všetky zapnuté projekty. Návrhy vznikajú len v noci.'))),
    el('div', { class: 'dlazdice' },
      el('div', { class: 'dlazdica' }, el('b', {}, String(typ('n8n').length)), el('span', {}, 'nočné kontroly')),
      el('div', { class: 'dlazdica' }, el('b', {}, String(typ('claude').length)), el('span', {}, 'tvorba návrhov')),
      el('div', { class: 'dlazdica' }, el('b', {}, String(typ('nepripravene').length)), el('span', {}, 'nepripravené'))),
    el('div', { class: 'dvojica' },
      el('section', { class: 'karta sekcia' }, el('h2', {}, 'Ranný report'), ...report(id)),
      el('section', { class: 'karta sekcia' }, el('h2', {}, 'Napojené procesy'),
        bezia.length ? el('p', { class: 'podnadpis' }, 'Beží po zapnutí') : null,
        bezia.length ? el('ul', {}, ...bezia) : null,
        cakaju.length ? el('p', { class: 'podnadpis' }, 'Zatiaľ nepripravené') : null,
        cakaju.length ? el('ul', {}, ...cakaju) : null))
  ];
}

function kresli() {
  odhlasit.hidden = false;
  nav.hidden = false;
  const id = PROJEKTY.some(p => '#' + p[0] === location.hash) ? location.hash.slice(1) : '';
  const zapnute = PROJEKTY.filter(p => zapnuty(p[0])).length;
  podtitul.textContent = zapnute ? 'Zapnuté: ' + zapnute + ' z ' + PROJEKTY.length : 'Všetko vypnuté';
  nav.replaceChildren(
    el('a', { href: '#prehlad', 'aria-current': id ? false : 'page' }, 'Prehľad'),
    ...PROJEKTY.map(([p, n]) => el('a', { href: '#' + p, 'aria-current': p === id ? 'page' : false }, el('span', { class: 'bod' + (zapnuty(p) ? ' zap' : '') }), n)));
  obsah.replaceChildren(...(id ? detail(id) : prehlad()));
  const aktivny = nav.querySelector('[aria-current="page"]');
  if (aktivny && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = aktivny.offsetLeft - nav.offsetLeft - 20;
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
  if (location.hash.startsWith('#login=')) return start();
  if (data) { kresli(); window.scrollTo(0, 0); }
});
start();

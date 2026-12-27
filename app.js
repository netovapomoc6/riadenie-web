'use strict';
const API = 'https://netovapomoc.app.n8n.cloud/webhook/noc-dashboard';
const KLUC = 'riadenie-relacia';
const PROJEKTY = [
  ['np', 'Netová pomoc', 'Agentúra: weby, marketing a hosting pre firmy'],
  ['aid', 'AI destinácie', 'Appka, ktorá zostaví program výletu'],
  ['yanify', 'Yanify', 'Web a online firma pre malé firmy'],
  ['horeca', 'AI Horeca', 'Denné menu a reklama pre reštaurácie'],
  ['licencie', 'Licencie', 'Prenájom nášho systému partnerom v zahraničí'],
  ['investor', 'Stránka pre investorov', 'Predstavenie našich appiek investorom']
];
const NOCNE = PROJEKTY.filter(p => p[0] !== 'np');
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

/* Financie */
const MESIACE = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
const nazovMesiaca = m => MESIACE[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4);
const eur = v => v.toLocaleString('sk-SK', { style: 'currency', currency: 'EUR' });
const pct = v => v.toLocaleString('sk-SK', { maximumFractionDigits: 1 }) + ' %';
const cislo = v => v.toLocaleString('sk-SK');
const vyber = { mesiac: '', porovnat: '' };

function financie(id) {
  const mapa = {};
  for (const r of (data.financie || [])) {
    if (r.projekt !== id || typeof r.hodnota !== 'number') continue;
    (mapa[r.mesiac] = mapa[r.mesiac] || {})[r.metrika] = r.hodnota;
  }
  for (const v of Object.values(mapa)) {
    if (v.trzby > 0 && v.zisk !== undefined) v.marza = v.zisk / v.trzby * 100;
    if (v.klienti > 0 && v.trzby !== undefined) v.na_klienta = v.trzby / v.klienti;
    if (v.prijate !== undefined && v.vydavky !== undefined && v.dane !== undefined && v.osobne !== undefined) v.zmena = v.prijate - v.vydavky - v.dane - v.osobne - (v.sporne || 0);
  }
  return mapa;
}

/* posledný mesiac, ktorý má aj výdavky; inak posledný mesiac */
function poslednyUplny(mapa) {
  const m = Object.keys(mapa).sort();
  return m.filter(k => mapa[k].vydavky !== undefined).pop() || m[m.length - 1];
}

/* metrika, názov, formát, je viac lepšie (null = bez hodnotenia) */
const DLAZDICE = [
  ['trzby', 'Vyfakturované bez DPH', eur, true],
  ['zisk', 'Zisk (orientačný)', eur, true],
  ['marza', 'Marža', pct, true],
  ['prijate', 'Peniaze prijaté na účty', eur, true],
  ['vydavky', 'Prevádzkové výdavky', eur, false],
  ['zmena', 'Zostalo z prijatých po výdavkoch, daniach a výberoch', eur, true],
  ['po_splatnosti', 'Po splatnosti (z faktúr mesiaca)', eur, false],
  ['opakovane_pct', 'Podiel opakovaných príjmov (odhad)', pct, true],
  ['klienti', 'Fakturovaní klienti', cislo, true],
  ['na_klienta', 'Priemer na klienta', eur, true],
  ['najvacsi_klient_pct', 'Podiel najväčšieho klienta', pct, false]
];
const TABULKA = [
  ['trzby', 'Vyfakturované bez DPH', eur], ['trzby_s_dph', 'Vyfakturované s DPH', eur], ['prijate', 'Prijaté na účty', eur], ['prijate_sf', 'Úhrady zapísané vo faktúrach', eur],
  ['vydavky', 'Prevádzkové výdavky', eur], ['zisk', 'Zisk (orientačný)', eur], ['marza', 'Marža', pct],
  ['naklady_ai', '– AI nástroje', eur], ['naklady_softver', '– ostatný softvér a cloud', eur], ['naklady_hosting', '– hosting a domény', eur], ['naklady_externe', '– externé služby', eur],
  ['naklady_uctovnictvo', '– účtovníctvo', eur], ['naklady_reklama', '– reklama', eur], ['naklady_telefon', '– telefón a cestovné', eur], ['naklady_banka', '– banka a transakčná daň', eur],
  ['dane', 'Dane a úroky daňovému úradu', eur], ['osobne', 'Prevody spoločníkovi / Revolut', eur], ['sporne', 'Platba bez popisu', eur], ['zmena', 'Zostalo po výdavkoch, daniach a výberoch', eur],
  ['po_splatnosti', 'Po splatnosti', eur], ['po_splatnosti_pocet', 'Faktúr po splatnosti', cislo], ['opakovane', 'Opakované príjmy (odhad)', eur], ['opakovane_pct', 'Podiel opakovaných (odhad)', pct],
  ['faktury', 'Faktúry', cislo], ['dobropisy', 'Dobropisy', cislo], ['klienti', 'Klienti', cislo], ['najvacsi_klient_pct', 'Najväčší klient', pct]
];

function zmenaStitok(a, b, format, lepsie) {
  if (a === undefined || b === undefined) return el('span', { class: 'sede' }, 'nie je s čím porovnať');
  const r = a - b;
  if (Math.abs(r) < 0.005) return el('span', { class: 'sede' }, 'bez zmeny');
  const text = (r > 0 ? '▲ ' : '▼ ') + (format === pct ? Math.abs(r).toLocaleString('sk-SK', { maximumFractionDigits: 1 }) + ' b.' : format(Math.abs(r)));
  return el('span', { class: 'zmena ' + (lepsie === null ? '' : (r > 0) === lepsie ? 'dobre' : 'zle') }, text);
}

function volba(popis, hodnota, mesiace, zmen) {
  const s = el('select', {}, ...mesiace.map(m => el('option', { value: m }, nazovMesiaca(m))));
  s.value = hodnota;
  s.addEventListener('change', () => { zmen(s.value); kresli(); });
  return el('label', { class: 'volba' }, popis, s);
}

function graf(mapa, mesiace) {
  const rady = [['trzby', 'Vyfakturované', 'f-trzby'], ['vydavky', 'Výdavky', 'f-vydavky'], ['zisk', 'Zisk', 'f-zisk']];
  const max = Math.max(1, ...mesiace.flatMap(m => rady.map(r => mapa[m][r[0]] || 0)));
  return el('div', { class: 'graf' }, ...mesiace.map(m => el('div', { class: 'graf-mesiac' },
    el('strong', {}, nazovMesiaca(m)),
    ...rady.map(([k, popis, farba]) => {
      const v = mapa[m][k];
      const pas = el('span', { class: 'pas ' + farba });
      pas.style.width = (v === undefined ? 0 : Math.max(0, v) / max * 100) + '%';
      return el('div', { class: 'graf-riadok' }, el('span', {}, popis), el('span', { class: 'drazka' }, pas), el('span', {}, v === undefined ? 'chýba' : eur(v)));
    }))));
}

function financnySekcia(id) {
  const mapa = financie(id);
  const mesiace = Object.keys(mapa).sort();
  if (!mesiace.length) return el('section', { class: 'karta sekcia' }, el('h2', {}, 'Finančné zdravie'), el('p', { class: 'prazdne' }, 'Zatiaľ bez čísel. Projekt nemá tržby ani priradené náklady.'));
  if (!mapa[vyber.mesiac]) vyber.mesiac = poslednyUplny(mapa);
  if (!mapa[vyber.porovnat]) vyber.porovnat = mesiace[Math.max(0, mesiace.indexOf(vyber.mesiac) - 1)];
  const a = mapa[vyber.mesiac];
  const b = vyber.porovnat === vyber.mesiac ? {} : mapa[vyber.porovnat];
  return el('section', { class: 'karta sekcia' },
    el('h2', {}, 'Finančné zdravie'),
    el('div', { class: 'volby' },
      volba('Mesiac', vyber.mesiac, mesiace, v => { vyber.mesiac = v; }),
      volba('Porovnať s', vyber.porovnat, mesiace, v => { vyber.porovnat = v; })),
    a.vydavky === undefined ? el('p', { class: 'upozornenie' }, 'Mesiac ešte nie je uzavretý: bankové výpisy chýbajú, preto nie sú výdavky a zisk a tržby nemusia byť konečné.') : null,
    el('div', { class: 'fin-dlazdice' }, ...DLAZDICE.map(([k, popis, format, lepsie]) => el('div', { class: 'dlazdica' },
      el('span', {}, popis),
      el('b', {}, a[k] === undefined ? 'chýba' : format(a[k])),
      zmenaStitok(a[k], b[k], format, lepsie)))),
    el('h3', {}, 'Po mesiacoch'),
    graf(mapa, mesiace),
    el('div', { class: 'tab-obal' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Ukazovateľ'), ...mesiace.map(m => el('th', { scope: 'col' }, nazovMesiaca(m))))),
      el('tbody', {}, ...TABULKA.filter(t => mesiace.some(m => mapa[m][t[0]] !== undefined)).map(([k, popis, format]) =>
        el('tr', {}, el('th', { scope: 'row' }, popis), ...mesiace.map(m => el('td', {}, mapa[m][k] === undefined ? 'chýba' : format(mapa[m][k])))))))),
    id === 'np' ? el('details', {}, el('summary', {}, 'Ako tieto čísla čítať'), el('p', { class: 'text' },
      'Zisk nie je účtovný: je to vyfakturované bez DPH mínus prevádzkové výdavky z bankových výpisov (vrátane DPH), bez miezd, odpisov a nákupov z Revolutu.\n' +
      'Október nie je celý porovnateľný: chýbajú české tržby z 1. – 9. 10., opakované príjmy a úhrady vo faktúrach neobsahujú faktúry z 1. – 9. 10. Opakované príjmy sú odhad podľa názvov položiek.\n' +
      '„Zostalo po výdavkoch“ nie je zostatok na účte: nepočíta vklady a prevody medzi účtami.\n' +
      'Novembrová platba 163,87 € bez popisu nie je vo výdavkoch ani v zisku. Po splatnosti je stav ku dňu poslednej mesačnej aktualizácie.\n' +
      'Zatiaľ nemeriame: zostatok na účtoch a na koľko mesiacov vystačí, za koľko dní klienti platia a cenu za získaného klienta.')) : null);
}

function financieNaKarte(id) {
  const mapa = financie(id);
  const m = poslednyUplny(mapa);
  if (!m) return el('p', { class: 'sede' }, 'Financie: zatiaľ bez čísel');
  const v = mapa[m];
  return el('dl', { class: 'karta-cisla' },
    el('div', {}, el('dt', {}, 'Tržby, ' + MESIACE[Number(m.slice(5)) - 1]), el('dd', {}, v.trzby === undefined ? 'chýba' : eur(v.trzby))),
    el('div', {}, el('dt', {}, 'Zisk (orient.)'), el('dd', {}, v.zisk === undefined ? 'chýba' : eur(v.zisk))));
}

function prehlad() {
  const zapnute = NOCNE.filter(p => zapnuty(p[0])).length;
  const test = el('button', { class: 'obrys', onclick: () => skuska(test) }, 'Vyskúšať teraz');
  const karty = PROJEKTY.map(([id, nazov, popis]) => {
    const on = zapnuty(id);
    const posledna = skupiny(id)[0];
    return el('article', { class: 'karta projekt' + (on ? ' zap' : '') },
      el('div', { class: 'hore' },
        el('div', {}, el('h2', {}, el('a', { href: '#' + id }, nazov)), el('p', { class: 'sede' }, popis)),
        id === 'np' ? null : prepinac(id)),
      id === 'np' ? null : el('div', {}, el('span', { class: 'stitok' + (on ? ' zap' : '') }, on ? 'Beží každú noc' : 'Vypnuté')),
      financieNaKarte(id),
      el('div', { class: 'spodok' },
        id === 'np' ? el('span', {}, 'Finančný dashboard') : posledna ? el('span', { class: 'pocty' }, el('span', {}, kratkyDatum(posledna[0].noc) + (posledna[0].rezim === 'noc' ? '' : ' skúška')), pocty(posledna)) : el('span', {}, 'Zatiaľ bez reportu'),
        el('a', { class: 'viac', href: '#' + id }, 'Otvoriť →')));
  });
  return [
    el('section', { class: 'karta uvod' },
      el('div', {},
        el('h1', {}, zapnute ? 'V noci pracuje ' + zapnute + ' z ' + NOCNE.length + ' projektov' : 'Nočná prevádzka je vypnutá'),
        el('p', { class: 'sede' }, 'Zapnutý projekt sa každú noc skontroluje a pripraví sa jeden návrh na schválenie. Nič sa neposiela, nezverejňuje ani neplatí.')),
      test),
    el('div', { class: 'mriezka' }, ...karty)
  ];
}

function detail(id) {
  const [, nazov, popis] = PROJEKTY.find(p => p[0] === id);
  if (id === 'np') return [el('section', { class: 'karta hrdina' }, el('div', { class: 'nadpis' }, el('h1', {}, nazov), el('p', { class: 'sede' }, popis))), financnySekcia(id)];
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
    financnySekcia(id),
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
  const zapnute = NOCNE.filter(p => zapnuty(p[0])).length;
  podtitul.textContent = zapnute ? 'V noci zapnuté: ' + zapnute + ' z ' + NOCNE.length : 'Nočná prevádzka vypnutá';
  nav.replaceChildren(
    el('a', { href: '#prehlad', 'aria-current': id ? false : 'page' }, 'Prehľad'),
    ...PROJEKTY.map(([p, n]) => el('a', { href: '#' + p, 'aria-current': p === id ? 'page' : false }, p === 'np' ? null : el('span', { class: 'bod' + (zapnuty(p) ? ' zap' : '') }), n)));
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
  if (data) { vyber.mesiac = ''; vyber.porovnat = ''; kresli(); window.scrollTo(0, 0); }
});
start();

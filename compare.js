/* Compare models tab of the Sales staff dashboard: two models side by side for a customer who is stuck between them.
   Size and capability come from specs.json (Ford's technical specification sheets and Ford.com spec pages, source named per model).
   Engines, drive and the feature rows are read from pkg_build.csv and pkg_build_desc.csv (Ford's Build & Price site), for the trim picked.
   Nothing here is typed in by hand per vehicle: a feature row only says what Ford's own wording for that trim says. */
(() => {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  const money = (n) => '$' + Math.round(+n).toLocaleString('en-US');
  const MODELS = ['F-150', 'Super Duty', 'Ranger', 'Maverick', 'Explorer', 'Expedition', 'Bronco', 'Bronco Sport', 'Mustang', 'Mustang Mach-E', 'Transit'];
  /* What a customer asks about, and the words Ford uses for it. `no` rules out look-alikes (a leather steering wheel is not leather seats). */
  const FEATURES = [
    ['Leather seats', /leather/i, /steering|shift|activex|wrapped|leather-?like|leatherette|key ?fob|armrest|door|trim panel|console lid/i],
    ['ActiveX seats (leather-look)', /activex/i],
    ['Heated front seats', /heated[^|]*seat|seats?[^|]*heated/i, /second|rear|2nd|steering wheel$/i],
    ['Ventilated or cooled front seats', /ventilated|cooled seat|heated and cooled|heated\/cooled/i, /second|rear|2nd/i],
    ['Heated steering wheel', /heated[^|]*steering wheel/i],
    ['Power driver seat', /\d+-way power[^|]*driver|power[^|]*driver[^|]*seat|driver[^|]*\d+-way power/i],
    ['Dual-zone automatic climate control', /dual[- ]zone|tri-zone/i],
    ['B&O or other premium sound system', /b&o|bang\s*&\s*olufsen|premium (audio|sound)/i],
    ['Moonroof or panoramic roof', /moonroof|panoramic|vista roof|twin-panel/i, /without moonroof|less moonroof/i],
    ['Wireless phone charging', /wireless charg/i],
    ['Remote start', /remote start/i],
    ['360-degree camera', /360[- ]degree camera/i],
    ['Adaptive cruise control', /adaptive cruise/i],
    ['BlueCruise hands-free driving', /bluecruise/i, /subscription|one-time purchase|years?\)/i],
    ['Power liftgate or power tailgate', /power (liftgate|tailgate)|hands-free[^|]*liftgate/i],
    ['Trailer tow package or hitch', /trailer tow package|\btow package|tow\/haul package|hitch receiver/i, /prep/i],
    ['Locking or limited-slip rear axle', /locking (rear )?(differential|axle)|electronic[- ]locking|e-locking|limited-slip|torsen/i, /non-limited/i],
    ['Pro Power Onboard outlets', /pro power onboard/i],
    ['Off-road package or suspension', /fx4|off-road (package|suspension|tuned)|sasquatch|hoss|skid plate/i],
  ];
  const DATA = { build: [], desc: new Map(), specs: null };
  const S = { a: { m: 'Ranger', y: '', t: '' }, b: { m: 'Maverick', y: '', t: '' } };
  const rowsFor = (s) => DATA.build.filter(r => r.Model === s.m && r.Year === s.y && r.Trim === s.t);
  const yearsOf = (m) => [...new Set(DATA.build.filter(r => r.Model === m).map(r => r.Year))].sort().reverse();
  const trimsOf = (m, y) => [...new Set(DATA.build.filter(r => r.Model === m && r.Year === y).map(r => r.Trim))];
  const settle = (s) => { const ys = yearsOf(s.m); if (!ys.includes(s.y)) s.y = ys[0] || ''; const ts = trimsOf(s.m, s.y); if (!ts.includes(s.t)) s.t = ts.find(t => /^XLT$|^Active$|^Big Bend$|Premium$|F-250 XLT/.test(t)) || ts[0] || ''; };
  const statusText = (r) => { const p = +r.Price ? ', ' + money(r.Price) : ''; return r.Status === 'Standard' ? 'standard' : r.Status === 'Available' ? 'available' + p : r.Status === 'Needs other equipment' ? 'needs other equipment first' + p : r.Status.toLowerCase() + p; };
  /* The lines of Ford's description that say what a package contains: skips who can order it, what it requires and what it cannot be combined with. */
  const contentLines = (text) => { const out = []; let skip = false;
    for (const raw of String(text || '').split(' | ')) { const t = raw.trim(); if (!t) { skip = false; continue; }
      if (/:$/.test(t)) { skip = /not available|requir|optional|available equipment|note|restrict|must|order/i.test(t); continue; }
      if (skip || /^[•–\-\s]*(available on|available with|not available|requires|required|note|standard on|included on|included with|\*|see |when )/i.test(t)) continue;
      out.push(t.replace(/^[•–\-]\s*/, '')); }
    return out; };
  const findFeature = (rows, f) => { const hits = [];
    for (const r of rows) { const ok = (t) => f[1].test(t) && !(f[2] && f[2].test(t));
      if (ok(r.Item)) { hits.push({ r, line: '' }); continue; }
      if (!/^(Equipment groups|Packages|Discount packages)$/.test(r.Group)) continue;
      const line = contentLines(DATA.desc.get(r.D)).find(ok); if (line) hits.push({ r, line }); }
    const seen = new Set(), uniq = hits.filter(h => { const k = h.r.Item + '|' + h.r.Status + '|' + h.r.Price; if (seen.has(k)) return false; seen.add(k); return true; });
    const std = uniq.filter(h => h.r.Status === 'Standard'), some = uniq.filter(h => /^Standard o/.test(h.r.Status)), add = uniq.filter(h => !/^Standard/.test(h.r.Status));
    return { level: std.length ? 'std' : some.length ? 'some' : add.length ? 'add' : 'none', std, some, add }; };
  const cellFeature = (s, f) => { const td = el('td'), res = findFeature(rowsFor(s), f), names = (L) => L.map(h => h.r.Item + (/^Standard$/.test(h.r.Status) ? '' : ' (' + statusText(h.r) + ')'));
    if (res.level === 'std') { td.className = 'yes'; td.append(el('div', '', 'Standard on the ' + s.t)); const via = res.std.filter(h => h.line).map(h => h.r.Item); if (via.length) td.append(el('div', 'cm-sub', 'Part of ' + via.slice(0, 2).join(', '))); }
    else if (res.level === 'some') { td.append(el('div', '', 'Standard on some ' + s.t + ' builds')); td.append(el('div', 'cm-sub', names(res.some).slice(0, 3).join(' · '))); }
    else if (res.level === 'add') { td.append(el('div', 'cm-add', 'Not standard. Comes with:')); const L = names(res.add); for (const n of L.slice(0, 5)) td.append(el('div', 'cm-li', n)); if (L.length > 5) td.append(el('div', 'cm-sub', 'and ' + (L.length - 5) + ' more: see the Packages tab')); }
    else { td.className = 'no'; td.append(el('div', '', 'Not listed for the ' + s.t)); }
    if (res.level !== 'std') { const others = trimsOf(s.m, s.y).filter(t => t !== s.t && findFeature(DATA.build.filter(r => r.Model === s.m && r.Year === s.y && r.Trim === t), f).level === 'std'); if (others.length) td.append(el('div', 'cm-sub', 'Standard on: ' + others.join(', '))); }
    const said = [...res.std, ...res.some, ...res.add].filter(h => h.line).slice(0, 6);
    if (said.length) { const d = el('details', 'ft'), sm = el('summary', '', 'Ford’s wording'); d.append(sm); for (const h of said) d.append(el('div', 'ft-b', h.r.Item + ': ' + h.line)); td.append(d); }
    return { td, level: res.level }; };
  const cellPower = (s, sub) => { const td = el('td'), L = rowsFor(s).filter(r => r.Group === 'Powertrain' && r.Sub === sub); if (!L.length) { td.className = 'no'; td.textContent = '—'; return td; }
    const seen = new Set();
    for (const r of L) { if (seen.has(r.Item)) continue; seen.add(r.Item); const d = el('div', 'cm-li', r.Item + ' '); d.append(el('span', 'cm-sub', statusText(r)));
      if (sub === 'Engine') { const t = String(DATA.desc.get(r.D) || ''), hp = (t.match(/(\d{3})\s*(?:hp|horsepower)\b/i) || [])[1], tq = (t.match(/(\d{3,4})\s*lb\.?-ft/i) || [])[1]; if (hp || tq) d.append(el('div', 'cm-sub', [hp ? hp + ' hp' : '', tq ? tq + ' lb.-ft.' : ''].filter(Boolean).join(', '))); }
      td.append(d); } return td; };
  const table = (heads) => { const wrap = el('div', 'tablebox'), t = el('table', 'cmp cm-t'), th = el('thead'), tr = el('tr'), tb = el('tbody'); tr.append(el('th', '', '')); for (const h of heads) tr.append(el('th', '', h)); th.append(tr); t.append(th, tb); wrap.append(t); return { wrap, tb }; };
  const head = (s) => s.y + ' ' + s.m + ' ' + s.t;

  function draw() {
    const pg = document.getElementById('cmpm'); pg.replaceChildren(); settle(S.a); settle(S.b);
    const top = el('div', 'card'); top.append(el('h2', '', 'Compare two models'), el('p', 'hint', 'For the customer who is stuck between two vehicles. Pick each model, year and trim. Size and capability come from Ford’s specification sheets; engines and features are what Ford’s Build & Price site lists for that exact trim, so a feature shows as standard, or names the package that brings it.'));
    const grid = el('div', 'cm-pick');
    for (const k of ['a', 'b']) { const s = S[k], box = el('div', 'cm-side'); box.append(el('div', 'cm-cap', k === 'a' ? 'First vehicle' : 'Second vehicle'));
      const mk = (label, opts, val, on) => { const l = el('label', 'cm-lab', label + ' '), sel = el('select', 'cm-sel'); for (const o of opts) { const op = el('option', '', o); op.value = o; sel.append(op); } sel.value = val; sel.addEventListener('change', () => { on(sel.value); draw(); }); l.append(sel); return l; };
      box.append(mk('Model', MODELS, s.m, v => { s.m = v; s.y = ''; s.t = ''; }), mk('Year', yearsOf(s.m), s.y, v => { s.y = v; }), mk('Trim', trimsOf(s.m, s.y), s.t, v => { s.t = v; })); grid.append(box); }
    top.append(grid); pg.append(top);
    const sides = [S.a, S.b], heads = sides.map(head);

    { const c = el('div', 'card'); c.append(el('h2', '', 'Size and capability'));
      const src = el('p', 'hint'); for (const s of sides) { const sp = DATA.specs && DATA.specs.models[s.m]; if (!sp) { src.append(document.createTextNode(s.m + ': no Ford figures loaded yet. ')); continue; } src.append(document.createTextNode(s.m + ': ')); const a = el('a', 'link', sp.source); a.href = sp.url; a.target = '_blank'; a.rel = 'noopener'; src.append(a); src.append(document.createTextNode(sp.year !== s.y ? ' (Ford’s ' + sp.year + ' figures; the ' + s.y + ' sheet is not loaded). ' : '. ')); }
      src.append(document.createTextNode('These are model-wide figures, so a cell names the trim or build where it changes. Towing and payload are maximums when properly equipped: the door-jamb label on the actual vehicle is the final word.')); c.append(src);
      const { wrap, tb } = table(sides.map(s => s.m));
      for (const label of (DATA.specs ? DATA.specs.rows : [])) { const vals = sides.map(s => { const sp = DATA.specs.models[s.m]; return (sp && sp.v[label]) || ''; }); if (!vals.some(Boolean)) continue; const tr = el('tr'); tr.append(el('th', '', label)); for (const v of vals) tr.append(el('td', v ? '' : 'no', v || 'Not in Ford’s sheet')); tb.append(tr); }
      c.append(wrap); pg.append(c); }

    if (window.salesScreens) { const SCR = window.salesScreens, recs = sides.map(s => SCR.trim(s.m, s.y, s.t)), rows = ['center', 'cluster'].map(k => [SCR.names[k], recs.map(r => SCR.line(r, k)), recs.map(r => r && r[k].base)]).filter(r => r[1].some(Boolean));
      if (rows.length) { const c = el('div', 'card'); c.append(el('h2', '', 'Screens'), el('p', 'hint', 'The size each trim starts with, then the equipment group or package that changes it. Only sizes Ford states are shown.'));
        const { wrap, tb } = table(heads); for (const [label, vals, bases] of rows) { const tr = el('tr', bases[0] !== bases[1] ? 'diff' : ''); tr.append(el('th', '', label)); for (const v of vals) tr.append(el('td', v ? '' : 'no', v || 'Ford lists no size for this trim')); tb.append(tr); } c.append(wrap); pg.append(c); } }

    { const c = el('div', 'card'); c.append(el('h2', '', 'Engine, transmission and drive'), el('p', 'hint', 'What Ford lists for each trim: standard, or available at the price shown. Horsepower and torque are from Ford’s engine description.'));
      const { wrap, tb } = table(heads);
      for (const [label, sub] of [['Engines', 'Engine'], ['Transmission', 'Transmission'], ['Drive', 'Drive'], ['Axle', 'Axle']]) { const tds = sides.map(s => cellPower(s, sub)); if (tds.every(t => t.className === 'no')) continue; const tr = el('tr'); tr.append(el('th', '', label)); tr.append(...tds); tb.append(tr); }
      c.append(wrap); pg.append(c); }

    { const c = el('div', 'card'); c.append(el('h2', '', 'Comfort and features: standard, or which package brings it'), el('p', 'hint', 'Each row is found by searching Ford’s own wording for that trim, so open “Ford’s wording” to see the exact line. “Not listed” means Ford’s build site does not mention it for that trim. Rows where the two vehicles differ are highlighted. For everything a package includes, use the Packages tab.'));
      const { wrap, tb } = table(heads);
      for (const f of FEATURES) { const cells = sides.map(s => cellFeature(s, f)); if (cells.every(x => x.level === 'none')) continue; const tr = el('tr', cells[0].level !== cells[1].level ? 'diff' : ''); tr.append(el('th', '', f[0])); tr.append(...cells.map(x => x.td)); tb.append(tr); }
      c.append(wrap); pg.append(c); }
  }

  let state = '';
  window.salesCompare = () => { const pg = document.getElementById('cmpm'); if (!pg || state) return; state = 'loading';
    const note = el('div', 'card'); note.append(el('p', 'hint', 'Loading Ford’s data…')); pg.append(note);
    const text = (f) => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.text(); });
    Promise.all([text('pkg_build.csv'), text('pkg_build_desc.csv'), fetch('specs.json').then(r => r.ok ? r.json() : null).catch(() => null), window.salesScreens ? window.salesScreens.ready : null])
      .then(([b, d, sp]) => { DATA.build = csv(b); DATA.desc = new Map(csv(d).map(r => [r.D, r.Text])); DATA.specs = sp; state = 'ready'; draw(); })
      .catch(() => { state = ''; note.replaceChildren(el('p', 'hint', 'Ford’s data could not be loaded. Switch tabs and come back to try again.')); });
  };
})();

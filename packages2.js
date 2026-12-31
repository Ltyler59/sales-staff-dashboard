/* Packages tab of the Sales staff dashboard, rebuilt as one build-up per model: lowest trim first, each trim's equipment groups in
   order from the standard one up, then the packages that trim can add, then single options.
   One combined list per group or package. It is put together from three sources without showing the seams:
     pkg_build.csv + pkg_build_desc.csv  Ford's Build & Price site (which trims, prices, Ford's wording)   <- the backbone
     pkg_lists.csv  Src=Yours            Logan's lists copied from Ford's order builder (same model year only)
     pkg_lists.csv  Src=Guide            Ford's order guide (fills in where the other two have nothing, and the standard-equipment lists)
   Lines that say the same thing in two sources are shown once. Nothing is carried from one model year or trim to another. */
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
  const DATA = { build: [], desc: new Map(), lists: [], changes: [] };
  const S = { m: 'F-150', y: '', q: '' };

  /* ---------- reading Ford's wording ---------- */
  const clean = (t) => String(t || '').replace(/^[•–\-\s]+/, '').replace(/\s+/g, ' ').trim();
  const cap = (t) => t ? t[0].toUpperCase() + t.slice(1) : t;
  const INFO = /requires|required|not available|available (with|on|equipment)|included (in|with|on)|standard on|optional equipment|upgradeable|availability|deletes/i;
  /* Splits one description into what the item contains (in titled sections) and what a salesperson should know about ordering it. */
  const parse = (text, itemName) => { const out = { lead: '', sections: [], info: [] }; let cur = null, mode = 'content';
    const push = (title) => { cur = { title, items: [] }; out.sections.push(cur); };
    for (const raw of String(text || '').split(' | ')) { const t = raw.trim(); if (!t) { mode = 'content'; cur = null; continue; }
      if (/shown\.?$/i.test(t) && t.length < 60) continue;
      if (/:$/.test(t) && !/^[•–-]/.test(t)) { let h = t.replace(/:$/, '').trim(); if (itemName && h.toLowerCase().startsWith(itemName.toLowerCase())) h = h.slice(itemName.length).trim();
        if (/features?,? plus$/i.test(h) || /^includes all/i.test(h) || /^all .* plus$/i.test(h)) { out.lead = cap(h) + ':'; mode = 'content'; cur = null; continue; }
        if (INFO.test(h)) { mode = 'info'; out.info.push({ title: cap(h), items: [] }); continue; }
        mode = 'content'; push(/^(includes|features|package features|standard features include)$/i.test(h) ? '' : cap(h)); continue; }
      const line = clean(t); if (!line) continue;
      if (!/^[•–-]/.test(t) && /^(available|standard|included|not available|requires|optional|only available|late availability|n\/a)\b/i.test(line)) { out.info.push({ title: '', items: [line] }); continue; }
      if (mode === 'info') { out.info[out.info.length - 1].items.push(line); continue; }
      if (!cur) push(''); cur.items.push(line); }
    out.sections = out.sections.filter(s => s.items.length); out.info = out.info.filter(s => s.items.length); return out; };
  const STOP = new Set(['with', 'and', 'the', 'a', 'an', 'of', 'w', 'incl', 'includes', 'included', 'including', 'in', 'on', 'for', 'to', 'or', 'only', 's']);
  const toks = (t) => new Set(String(t).toLowerCase().replace(/[®™]/g, '').replace(/\(\d\)/g, ' ').replace(/[”“"]/g, ' in ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !STOP.has(w)).map(w => w.replace(/(es|s)$/, '')));
  const same = (a, b) => { const A = toks(a), B = toks(b); if (!A.size || !B.size) return false; const nums = (X) => [...X].filter(w => /\d/.test(w)).sort().join(',');
    if (nums(A) !== nums(B)) return false; let inter = 0; for (const w of A) if (B.has(w)) inter++;
    const small = Math.min(A.size, B.size), union = A.size + B.size - inter; return inter / union >= 0.6 || (small >= 2 && inter / small >= 0.85); };
  const addLines = (sections, lines) => { if (!lines.length) return; const have = sections.flatMap(s => s.items); let tgt = sections.find(s => !s.title) || sections[0];
    for (const l of lines) { const line = cap(clean(l)); if (!line || have.some(h => same(h, line))) continue; if (!tgt) { tgt = { title: '', items: [] }; sections.unshift(tgt); } tgt.items.push(line); have.push(line); } };

  /* ---------- matching the three sources ---------- */
  const norm = (t) => String(t || '').toLowerCase().replace(/[®™]/g, '').replace(/\([^)]*\)/g, ' ').replace(/\bford\b|\bpkg\b|\bpackage\b|\bthe\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const codesIn = (t) => (String(t).match(/\b\d{3}[A-Z]\b|\b[0-9]{2}[A-Z]\b|\b[0-9]{3}\b/g) || []);
  const yoursFor = (r, isGroup) => DATA.lists.filter(x => x.Src === 'Yours' && x.Model === r.Model && x.Year === r.Year && (isGroup ? x.Kind === 'Trim' && r.Code && codesIn(x.Item).includes(r.Code) : x.Kind === 'Package' && ((r.Code && codesIn(x.Item).includes(r.Code)) || norm(x.Item) === norm(r.Item))));
  const guidePkg = (r) => DATA.lists.filter(x => x.Src === 'Guide' && x.Model === r.Model && x.Year === r.Year && x.Kind === 'Package' && r.Code && x.Code === r.Code);
  const seriesOf = (m, trim) => { const all = [...new Set(DATA.lists.filter(x => x.Src === 'Guide' && x.Model === m && x.Series).map(x => x.Series))]; const t = trim.replace(/^F-\d50 /, '').toLowerCase();
    return all.filter(s => { const k = s.replace(/\s*\(.*\)$/, '').toLowerCase(); return t === s.toLowerCase() || t === k || t.startsWith(k + ' '); }).sort((a, b) => b.length - a.length)[0] || (all.includes('All trims') ? 'All trims' : ''); };
  /* Everything known about one group or package on one trim, merged. */
  const build = (r, isGroup) => { const p = parse(DATA.desc.get(r.D), r.Item), notes = [];
    for (const y of yoursFor(r, isGroup)) { const lead = clean(y.Lead);
      if (lead && /plus:?$|^included:?$|^standard:?$|^key features:?$|^adds:?$/i.test(lead)) { if (!p.lead && /plus:?$/i.test(lead)) p.lead = cap(lead.replace(/:?$/, ':')); }
      else if (lead && !/^same (contents )?as the/i.test(lead)) notes.push(cap(lead.replace(/:$/, '')));
      else if (lead) { const rest = lead.replace(/^same (contents )?as the \d{4} list;?\s*/i, '').replace(/:$/, ''); if (rest) notes.push(cap(rest)); }
      addLines(p.sections, String(y.Detail || '').split(' | ')); }
    if (!p.sections.length) for (const g of guidePkg(r)) { const gp = parse(g.Detail, ''); for (const s of gp.sections) addLines(p.sections, s.items); if (!p.info.length) p.info = gp.info; }
    if (!p.sections.length && isGroup && r.Code) addLines(p.sections, DATA.lists.filter(x => x.Src === 'Guide' && x.Model === r.Model && x.Year === r.Year && x.Kind === 'Group' && new RegExp('(^|;)' + r.Code + ':I').test(x.Marks)).map(x => x.Item));
    return { ...p, notes }; };

  const price = (r) => r.Status === 'Standard' ? ['Standard', 'std'] : +r.Price ? ['+' + money(r.Price), 'add'] : r.Status === 'Available' ? ['Available', 'add'] : r.Status === 'Needs other equipment' ? ['Needs other equipment', 'add'] : [r.Status, 'some'];
  const isPlan = (r) => /1-year|one-time|\bplan\b|siriusxm|bluecruise|connectivity package|security package|subscription|\btrial\b/i.test(r.Item);
  const hit = (txt) => !S.q || txt.toLowerCase().includes(S.q.toLowerCase());
  const textOf = (b, r) => [r.Item, r.Code, b.lead, ...b.notes, ...b.sections.flatMap(s => [s.title, ...s.items]), ...b.info.flatMap(s => [s.title, ...s.items])].join(' ');

  /* ---------- drawing ---------- */
  const listBody = (b) => { const box = el('div', 'pl-body'); if (b.lead) box.append(el('div', 'pl-lead', b.lead));
    for (const n of b.notes) box.append(el('div', 'pl-note', n));
    for (const s of b.sections) { if (s.title) box.append(el('div', 'pl-sub', s.title)); const ul = el('ul', 'pl-list'); for (const i of s.items) ul.append(el('li', '', i)); box.append(ul); }
    if (!b.sections.length && !b.lead) box.append(el('div', 'pl-note', 'Ford does not list the contents for this one.'));
    if (b.info.length) { const d = el('details', 'pl-info'); d.append(el('summary', '', 'Ordering notes')); for (const s of b.info) { if (s.title) d.append(el('div', 'pl-sub', s.title)); const ul = el('ul', 'pl-list'); for (const i of s.items) ul.append(el('li', '', i)); d.append(ul); } if (S.q) d.open = true; box.append(d); }
    return box; };
  const SC = () => window.salesScreens || null;
  const head = (name, code, r) => { const h = el('div', 'pl-head'); h.append(el('span', 'pl-name', name)); if (code && !name.includes(code)) h.append(el('span', 'pl-code', code));
    if (SC()) for (const c of SC().changes(SC().trim(r.Model, r.Year, r.Trim), code, name)) h.append(el('span', 'pl-scr', c)); const [t, c] = price(r); h.append(el('span', 'pl-price ' + c, t)); return h; };

  function trimCard(trim, n, total, rows) {
    const groups = rows.filter(r => r.Group === 'Equipment groups').sort((a, b) => (a.Status === 'Standard' ? 0 : 1) - (b.Status === 'Standard' ? 0 : 1) || (+a.Price || 0) - (+b.Price || 0) || a.Code.localeCompare(b.Code));
    const seen = new Set(), pk = rows.filter(r => (r.Group === 'Packages' || r.Group === 'Discount packages') && !seen.has(r.Item) && seen.add(r.Item));
    const packs = pk.filter(r => r.Group === 'Packages' && !isPlan(r)), plans = pk.filter(r => r.Group !== 'Packages' || isPlan(r));
    const gB = groups.map(r => [r, build(r, true)]).filter(([r, b]) => hit(textOf(b, r))), pB = packs.map(r => [r, build(r, false)]).filter(([r, b]) => hit(textOf(b, r)));
    const opts = rows.filter(r => /options$/.test(r.Group) && r.Status !== 'Standard' && hit(r.Item + ' ' + r.Sub));
    if (S.q && !gB.length && !pB.length && !opts.length) return null;
    const card = el('section', 'card pl-trim'); card.id = 'pl-' + n;
    const top = el('div', 'pl-top'); top.append(el('span', 'pl-step', 'Step ' + (n + 1) + ' of ' + total), el('h2', '', trim)); card.append(top);
    const eng = [], es = new Set(); for (const r of rows.filter(r => r.Group === 'Powertrain' && r.Sub === 'Engine')) if (!es.has(r.Item)) { es.add(r.Item); eng.push(r.Item.replace(/ with Auto Start-Stop Technology/i, '') + ' (' + price(r)[0].replace(/^\+/, '+').toLowerCase() + ')'); }
    if (eng.length && !S.q) card.append(el('p', 'hint', 'Engines: ' + eng.join(' · ')));
    if (SC() && !S.q) { const rec = SC().trim(S.m, S.y, trim), bits = ['center', 'cluster'].map(k => { const t = SC().line(rec, k); return t ? [SC().names[k], t] : null; }).filter(Boolean);
      if (bits.length) { const p = el('p', 'pl-screens'); p.append(el('b', '', 'Screens')); for (const [n, t] of bits) { const s = el('span', '', n + ': '); s.append(el('strong', '', t)); p.append(s); } card.append(p); } }
    if (gB.length) { card.append(el('h3', 'pl-h', groups.length > 1 ? 'Equipment groups, from the standard one up' : 'Equipment group'));
      const rail = el('div', 'pl-rail'); for (const [r, b] of gB) { const box = el('div', 'pl-step-box' + (r.Status === 'Standard' ? ' is-std' : '')); box.append(head(r.Item, r.Code, r), listBody(b)); rail.append(box); } card.append(rail); }
    if (pB.length) { card.append(el('h3', 'pl-h', 'Packages you can add to the ' + trim));
      const order = ['Styling and Appearance', 'Comfort and Convenience', 'Technology', 'Driving Experience', 'Off-Roading', 'Utility'];
      for (const [r, b] of pB.sort((a, c) => (order.indexOf(a[0].Sub) + 99) % 99 - (order.indexOf(c[0].Sub) + 99) % 99 || a[0].Item.localeCompare(c[0].Item))) { const d = el('details', 'pl-pkg'), s = el('summary'); s.append(head(r.Item, r.Code, r)); d.append(s, listBody(b)); if (S.q) d.open = true; card.append(d); } }
    if (plans.length && !S.q) { const d = el('details', 'pl-more'); d.append(el('summary', '', 'Connected services, plans and discounts (' + plans.length + ')')); const ul = el('ul', 'pl-list'); for (const r of plans) ul.append(el('li', '', r.Item + ' — ' + price(r)[0])); d.append(ul); card.append(d); }
    if (opts.length) { const d = el('details', 'pl-more'); d.append(el('summary', '', 'Single options and prices (' + new Set(opts.map(r => r.Item)).size + ')')); const by = new Map(); for (const r of opts) { if (!by.has(r.Sub)) by.set(r.Sub, new Map()); by.get(r.Sub).set(r.Item, r); }
      for (const [sub, m] of by) { d.append(el('div', 'pl-sub', sub)); const ul = el('ul', 'pl-list'); for (const r of m.values()) ul.append(el('li', '', r.Item + ' — ' + price(r)[0])); d.append(ul); } if (S.q) d.open = true; card.append(d); }
    const series = seriesOf(S.m, trim), std = DATA.lists.filter(x => x.Src === 'Guide' && x.Model === S.m && x.Year === S.y && x.Kind === 'Standard' && x.Series === series);
    if (std.length && !S.q) { const d = el('details', 'pl-more'); d.append(el('summary', '', 'Standard equipment Ford lists for ' + series + ' (' + std.length + ')')); const by = new Map(); for (const x of std) { if (!by.has(x.Section)) by.set(x.Section, []); by.get(x.Section).push(x); }
      for (const [sec, L] of by) { d.append(el('div', 'pl-sub', sec)); const ul = el('ul', 'pl-list'); for (const x of L) ul.append(el('li', '', x.Item + (x.Detail ? ': ' + x.Detail.split(' | ').join('; ') : ''))); d.append(ul); } card.append(d); }
    return card; }

  function draw() {
    const pg = document.getElementById('pkgs'), keep = document.activeElement && document.activeElement.id === 'plQ'; pg.replaceChildren();
    const years = [...new Set(DATA.build.filter(r => r.Model === S.m).map(r => r.Year))].sort().reverse(); if (!years.includes(S.y)) S.y = years[0] || '';
    const rowsAll = DATA.build.filter(r => r.Model === S.m && r.Year === S.y), trims = [...new Set(rowsAll.map(r => r.Trim))];
    const top = el('div', 'card'); top.append(el('h2', '', 'Packages, built up trim by trim'), el('p', 'hint', 'Pick a model and year. Trims run from the lowest to the highest. Inside each trim, the equipment groups stack from the standard one up, then come the packages that trim can add. Prices are Ford’s list prices for that trim.'));
    const bar = el('div', 'ls-bar'), mk = (label, opts, val, on) => { const l = el('label', 'cm-lab', label + ' '), sel = el('select', 'cm-sel'); for (const o of opts) { const op = el('option', '', o); op.value = o; sel.append(op); } sel.value = val; sel.addEventListener('change', () => { on(sel.value); draw(); }); l.append(sel); return l; };
    bar.append(mk('Model', MODELS, S.m, v => { S.m = v; S.y = ''; }), mk('Year', years, S.y, v => { S.y = v; }));
    const ql = el('label', 'cm-lab', 'Find '), q = el('input', 'cm-sel'); q.id = 'plQ'; q.type = 'search'; q.placeholder = 'leather, moonroof, 302A…'; q.value = S.q; q.autocomplete = 'off'; let tm = 0; q.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { S.q = q.value.trim(); draw(); }, 250); }); ql.append(q); bar.append(ql); top.append(bar);
    const cards = trims.map((t, i) => trimCard(t, i, trims.length, rowsAll.filter(r => r.Trim === t))), shown = cards.filter(Boolean);
    if (!S.q && trims.length > 1) { const jump = el('div', 'pl-jump'); jump.append(el('span', 'cm-lab', 'Jump to ')); trims.forEach((t, i) => { const b = el('button', 'pl-chip', t); b.type = 'button'; b.addEventListener('click', () => { const c = document.getElementById('pl-' + i); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); jump.append(b); }); top.append(jump); }
    pg.append(top);
    const ch = DATA.changes.filter(c => c.Model === S.m);
    if (ch.length && !S.q) { const c = el('div', 'card'), d = el('details', 'pl-more'); d.append(el('summary', '', 'What changed on the ' + S.m + ' from 2026 to 2027 (' + ch.length + ')')); const ul = el('ul', 'pl-list'); for (const x of ch) ul.append(el('li', '', x.Area + ' · ' + x.Kind + ': ' + x.Point)); d.append(ul); c.append(d); pg.append(c); }
    if (!trims.length) { const c = el('div', 'card'); c.append(el('p', 'hint', 'Ford’s build site has nothing loaded for the ' + S.y + ' ' + S.m + ' yet.')); pg.append(c); }
    else if (!shown.length) { const c = el('div', 'card'); c.append(el('p', 'hint', 'Nothing on the ' + S.y + ' ' + S.m + ' mentions “' + S.q + '”. Try a shorter word, or another model.')); pg.append(c); }
    for (const c of shown) pg.append(c);
    if (keep) { const n = document.getElementById('plQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  }

  let state = '';
  window.salesPackages = () => { const pg = document.getElementById('pkgs'); if (!pg || state) return; state = 'loading';
    const note = el('div', 'card'); note.append(el('p', 'hint', 'Loading Ford’s package lists…')); pg.replaceChildren(note);
    const text = (f) => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.text(); });
    Promise.all([text('pkg_build.csv'), text('pkg_build_desc.csv'), text('pkg_lists.csv'), text('pkg_changes.csv').catch(() => ''), SC() ? SC().ready : null])
      .then(([b, d, l, c]) => { DATA.build = csv(b); DATA.desc = new Map(csv(d).map(r => [r.D, r.Text])); DATA.lists = csv(l); DATA.changes = c ? csv(c) : []; state = 'ready'; draw(); })
      .catch(() => { state = ''; note.replaceChildren(el('p', 'hint', 'The package lists could not be loaded. Switch tabs and come back to try again.')); });
  };
})();

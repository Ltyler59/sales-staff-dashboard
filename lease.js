/* Lease one pager tab of the Sales staff dashboard: the store's lease specials sheets as a table staff can filter, search and compare.
   Data is lease.csv, read straight from the printed sheets (Miles, Model, Stock, Yr, Age, Trim, Ext, Int, Lender, Online, Due, Pmt, Mo, Ends):
   one row per stock number per mileage sheet. SHEETS holds each sheet's own header and fine print: update it together with lease.csv
   when new sheets come in (tools/lease3.py builds the csv). Nothing is recalculated here except the plain difference between two
   figures in the side-by-side. Stop-sale units (notes.csv) carry the same red tag as on Find a vehicle. */
(() => {
  'use strict';
  const SHEETS = {
    '7500': { label: '7,500 miles/year', printed: '12/31/2026', ends: 'Ally and Ford Credit 1/4/2027 · U.S. Bank 12/31/2026', price: '12/31', pdf: 'lease-7500.pdf' },
    '10000': { label: '10,000 miles/year', printed: '12/31/2026', ends: 'Ally 1/4/2027 · U.S. Bank 12/31/2026', price: '12/30', pdf: 'lease-10000.pdf' },
    '12000': { label: '12,000 miles/year', printed: '12/31/2026', ends: 'Ford Credit 1/4/2027', price: '12/30', pdf: 'lease-12000.pdf' },
  };
  const NOTES = [
    'F&F = First & Fees, $0 cap reduction. F&F Due = first payment + doc fee + acquisition fee + registration + taxes.',
    'Age and colors are from the 11/30/2026 audit, with 31 days added to the age; a blank age or color means the unit arrived after 11/30.',
    'Payments exclude tax · $0 security deposit · $350 doc fee · acquisition fee on F&F: $695 · subject to credit approval.',
  ];
  const OLD = 100, CMP_MAX = 6;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  const money = (n) => '$' + Math.round(+n).toLocaleString('en-US');
  const miles = (m) => (+m).toLocaleString('en-US') + ' mi/yr';
  const S = { miles: new Set(['7500']), model: 'All models', q: '', sort: 'sheet', rows: [], pdfs: new Set(), stop: new Set(), cmp: [], cq: '', cmsg: '' };
  const keyOf = (r) => r.Stock + '|' + r.Miles, find = (k) => S.rows.find(r => keyOf(r) === k);
  const MILES = () => Object.keys(SHEETS).filter(m => S.rows.some(r => r.Miles === m));
  const COLS = [['Stock #', 'Stock'], ['Yr', 'Yr'], ['Age (days)', 'Age'], ['Trim', 'Trim'], ['Ext. color', 'Ext'], ['Int. color', 'Int'], ['Lender', 'Lender'], ['Online price', 'Online'], ['F&F due', 'Due'], ['F&F payment', 'Pmt'], ['Months', 'Mo'], ['Ends', 'Ends']];
  const addCmp = (k) => { if (S.cmp.includes(k)) return true; if (S.cmp.length >= CMP_MAX) return false; S.cmp.push(k); return true; };
  /* Every mileage a stock number is on, added to the side-by-side. */
  const addAll = (stock) => { const L = S.rows.filter(r => r.Stock === stock).sort((a, b) => +a.Miles - +b.Miles); let full = false; for (const r of L) if (!addCmp(keyOf(r))) full = true; return { n: L.length, full, missing: MILES().filter(m => !L.some(r => r.Miles === m)) }; };

  function drawCompare(pg) {
    const card = el('div', 'card ls-cmp'); card.id = 'leaseCmp'; card.append(el('h2', '', 'Side by side'));
    card.append(el('p', 'hint', 'Type stock numbers to line them up at every mileage they have a special for, or tick “Compare” on any row below. One stock number alone shows that unit against itself by mileage. Up to ' + CMP_MAX + ' columns.'));
    const f = el('form', 'ask'), q = el('input'), go = el('button', 'btn', 'Compare'); q.type = 'search'; q.id = 'leaseCq'; q.placeholder = 'For example 263442 33F0214N'; q.setAttribute('aria-label', 'Stock numbers to compare'); q.value = S.cq; q.autocomplete = 'off'; go.type = 'submit';
    f.addEventListener('submit', (e) => { e.preventDefault(); S.cq = q.value; const want = [...new Set(S.cq.toUpperCase().split(/[^0-9A-Z]+/).filter(Boolean))], msgs = []; let full = false;
      if (want.length) S.cmp = [];
      for (const s of want) { const r = addAll(s); if (!r.n) msgs.push(s + ' is not on any lease sheet'); else { if (r.missing.length) msgs.push(s + ' has no ' + r.missing.map(m => (+m).toLocaleString('en-US')).join(' or ') + '-mile special'); if (r.full) full = true; } }
      if (full) msgs.push('only the first ' + CMP_MAX + ' columns fit');
      S.cmsg = msgs.join(' · '); S.cq = ''; draw(); });
    f.append(q, go); card.append(f);
    if (S.cmsg) card.append(el('p', 'hint', S.cmsg + '.'));
    const cols = S.cmp.map(find).filter(Boolean);
    if (cols.length) {
      const clear = el('button', 'link', 'Clear the side by side'); clear.type = 'button'; clear.addEventListener('click', () => { S.cmp = []; S.cmsg = ''; draw(); }); card.append(clear);
      const stopped = [...new Set(cols.filter(r => S.stop.has(r.Stock)).map(r => r.Stock))]; if (stopped.length) card.append(el('p', 'banner bad', 'Stop sale: ' + stopped.join(', ') + '. Do not sell or deliver until the stop sale is lifted. See the Inventory notes tab.'));
      const first = cols[0], diffTxt = (r, k) => { if (r === first) return '—'; const d = +r[k] - +first[k]; return d === 0 ? 'Same' : (d > 0 ? '+' : '−') + money(Math.abs(d)); };
      const rows = [['Mileage', r => SHEETS[r.Miles] ? SHEETS[r.Miles].label : miles(r.Miles)], ['Vehicle', r => '20' + r.Yr + ' ' + r.Model + ' ' + r.Trim], ['Color', r => [r.Ext, r.Int].filter(Boolean).join(' / ') || '—'], ['Lender', r => r.Lender], ['Months', r => r.Mo], ['F&F payment', r => money(r.Pmt)], ['Payment vs ' + first.Stock + ' at ' + (+first.Miles).toLocaleString('en-US'), r => diffTxt(r, 'Pmt')], ['F&F due at signing', r => money(r.Due)], ['Due vs ' + first.Stock + ' at ' + (+first.Miles).toLocaleString('en-US'), r => diffTxt(r, 'Due')], ['Online price', r => money(r.Online)], ['Offer ends', r => r.Ends], ['Age (days)', r => r.Age || '—']];
      const wrap = el('div', 'tablebox'), t = el('table', 'cmp ls-ct'), th = el('thead'), tr = el('tr'), tb = el('tbody'); tr.append(el('th', '', ''));
      for (const r of cols) { const h = el('th'); h.append(el('span', 'stk', r.Stock)); if (S.stop.has(r.Stock)) h.append(el('span', 'pill stop', 'Stop sale')); h.append(el('div', 'ls-mi', miles(r.Miles)));
        const x = el('button', 'link', 'Remove'); x.type = 'button'; x.addEventListener('click', () => { S.cmp = S.cmp.filter(k => k !== keyOf(r)); draw(); }); h.append(x);
        const others = S.rows.filter(o => o.Stock === r.Stock && !S.cmp.includes(keyOf(o))); if (others.length && S.cmp.length < CMP_MAX) { const a = el('button', 'link', 'Add its ' + others.map(o => (+o.Miles).toLocaleString('en-US')).join(' and ') + '-mile special'); a.type = 'button'; a.addEventListener('click', () => { addAll(r.Stock); draw(); }); h.append(document.createElement('br'), a); }
        tr.append(h); }
      th.append(tr);
      for (const [name, fn] of rows) { if (cols.length < 2 && / vs /.test(name)) continue; const vals = cols.map(fn), x = el('tr', !/ vs /.test(name) && new Set(vals).size > 1 ? 'diff' : ''); x.append(el('th', '', name)); vals.forEach((v) => x.append(el('td', name === 'F&F payment' ? 'ls-pmt' : '', v))); tb.append(x); }
      t.append(th, tb); wrap.append(t); card.append(wrap);
      if (cols.length > 1) card.append(el('p', 'hint', 'Highlighted rows differ. The “vs” rows are each column minus the first column. A different lender or term can move the payment as much as the mileage does, so read those rows together.'));
    }
    pg.append(card);
  }

  function draw() {
    const pg = document.getElementById('lease'), act = document.activeElement && document.activeElement.id, y = window.scrollY; pg.replaceChildren();
    const on = MILES().filter(m => S.miles.has(m)), many = on.length > 1;
    const top = el('div', 'card'); top.append(el('h2', '', 'Lease specials'));
    const pick = el('div', 'ls-miles'); pick.append(el('span', 'cm-lab', 'Mileage'));
    for (const m of MILES()) { const l = el('label', 'ls-mile' + (S.miles.has(m) ? ' on' : '')), cb = el('input'); cb.type = 'checkbox'; cb.id = 'lsMi' + m; cb.checked = S.miles.has(m);
      cb.addEventListener('change', () => { if (cb.checked) S.miles.add(m); else if (S.miles.size > 1) S.miles.delete(m); draw(); });
      l.append(cb, document.createTextNode(' ' + SHEETS[m].label + ' '), el('span', 'ls-n', S.rows.filter(r => r.Miles === m).length + ' units')); pick.append(l); }
    top.append(pick);
    top.append(el('p', 'hint', 'Tick one mileage to see that sheet, or more than one to see them together. Every unit has a 7,500-mile special; Ford Credit units also have a 12,000-mile one, and U.S. Bank and Ally units a 10,000-mile one.'));
    const ul = el('ul', 'ls-notes');
    for (const m of on) { const s = SHEETS[m], li = el('li', '', s.label + ': printed ' + s.printed + ' · offers end ' + s.ends + ' · Online Price from the ' + s.price + ' offers. '); if (S.pdfs.has(m)) { const a = el('a', 'link', 'Printable PDF'); a.href = s.pdf; a.target = '_blank'; a.rel = 'noopener'; li.append(a); } ul.append(li); }
    for (const n of NOTES) ul.append(el('li', '', n)); top.append(ul);
    const bar = el('div', 'ls-bar'), models = ['All models', ...new Set(S.rows.map(r => r.Model))];
    const mk = (label, opts, val, fn) => { const l = el('label', 'cm-lab', label + ' '), sel = el('select', 'cm-sel'); for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; sel.append(o); } sel.value = val; sel.addEventListener('change', () => { fn(sel.value); draw(); }); l.append(sel); return l; };
    bar.append(mk('Model', models.map(m => [m, m]), S.model, v => { S.model = v; }));
    bar.append(mk('Order', [['sheet', 'As printed (by model, lowest payment first)'], ['pmt', 'Lowest payment first'], ['due', 'Lowest due at signing first'], ['price', 'Lowest online price first']], S.sort, v => { S.sort = v; }));
    const ql = el('label', 'cm-lab', 'Find '), q = el('input', 'cm-sel'); q.id = 'leaseQ'; q.type = 'search'; q.placeholder = 'Stock #, trim or color'; q.value = S.q; q.autocomplete = 'off'; q.addEventListener('input', () => { S.q = q.value; draw(); }); ql.append(q); bar.append(ql);
    top.append(bar); pg.append(top);
    drawCompare(pg);
    const needle = S.q.trim().toLowerCase();
    let rows = S.rows.filter(r => S.miles.has(r.Miles) && (S.model === 'All models' || r.Model === S.model) && (!needle || [r.Stock, r.Trim, r.Ext, r.Int, r.Lender, r.Model].join(' ').toLowerCase().includes(needle)));
    const key = { pmt: 'Pmt', due: 'Due', price: 'Online' }[S.sort];
    if (key) rows = [...rows].sort((a, b) => +a[key] - +b[key] || +a.Miles - +b.Miles);
    else if (many) { const mo = [...new Set(S.rows.map(r => r.Model))], pos = new Map(); S.rows.filter(r => r.Miles === '7500').forEach((r, i) => pos.set(r.Stock, i)); rows = [...rows].sort((a, b) => mo.indexOf(a.Model) - mo.indexOf(b.Model) || (pos.get(a.Stock) ?? 1e9) - (pos.get(b.Stock) ?? 1e9) || +a.Miles - +b.Miles); }
    const cols = [['Compare', '_c'], ...(many ? [['Mileage', 'Miles']] : []), ...COLS];
    const card = el('div', 'card'); card.append(el('h2', '', rows.length + (rows.length === 1 ? ' lease special' : ' lease specials') + ' · ' + on.map(m => (+m).toLocaleString('en-US')).join(' + ') + ' miles/year'));
    const lg = el('p', 'hint'); lg.append(el('span', 'ls-old', 'Red'), document.createTextNode(' = over ' + OLD + ' days old (11/30 audit age + 31 days).')); card.append(lg);
    if (!rows.length) card.append(el('p', 'hint', 'Nothing on ' + (many ? 'these sheets' : 'this sheet') + ' matches. A unit that is not listed has no lease special at ' + (many ? 'these mileages' : 'this mileage') + '.'));
    else { const wrap = el('div', 'tablebox'), t = el('table', 'cmp ls-t'), th = el('thead'), tr = el('tr'), tb = el('tbody'); for (const [h] of cols) tr.append(el('th', '', h)); th.append(tr); t.append(th, tb); let last = '';
      for (const r of rows) { if (!key && r.Model !== last) { last = r.Model; const g = el('tr', 'sect'), c = el('th', '', r.Model); c.colSpan = cols.length; g.append(c); tb.append(g); }
        const row = el('tr', +r.Age > OLD ? 'ls-oldrow' : '');
        for (const [, k] of cols) {
          if (k === '_c') { const c = el('td'), cb = el('input'), kk = keyOf(r); cb.type = 'checkbox'; cb.checked = S.cmp.includes(kk); cb.disabled = !cb.checked && S.cmp.length >= CMP_MAX; cb.setAttribute('aria-label', 'Compare ' + r.Stock + ' at ' + miles(r.Miles));
            cb.addEventListener('change', () => { if (cb.checked) addCmp(kk); else S.cmp = S.cmp.filter(x => x !== kk); S.cmsg = ''; draw(); }); c.append(cb); row.append(c); continue; }
          const v = r[k], c = el(k === 'Stock' ? 'th' : 'td', k === 'Pmt' ? 'ls-pmt' : '', k === 'Online' || k === 'Due' || k === 'Pmt' ? money(v) : k === 'Miles' ? (+v).toLocaleString('en-US') : k === 'Yr' ? '20' + v : k === 'Age' ? (v || '—') : k === 'Trim' && key ? r.Model + ' ' + v : v);
          if (k === 'Stock' && S.stop.has(r.Stock)) c.append(el('span', 'pill stop', 'Stop sale')); row.append(c); }
        tb.append(row); }
      wrap.append(t); card.append(wrap); }
    pg.append(card);
    if (act === 'leaseQ' || act === 'leaseCq') { const n = document.getElementById(act); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch { } } }
    window.scrollTo(0, y);
  }

  let state = '';
  window.salesLease = () => { const pg = document.getElementById('lease'); if (!pg || state) return; state = 'loading';
    Promise.all([fetch('lease.csv').then(r => { if (!r.ok) throw new Error('lease'); return r.text(); }), fetch('notes.csv').then(r => r.ok ? r.text() : '').catch(() => '')]).then(([t, n]) => { S.rows = csv(t).map(r => ({ Miles: '7500', ...r }));
        try { S.stop = new Set((n ? csv(n) : []).filter(r => r.Type === 'Stop' && r.Stock).map(r => r.Stock)); } catch { }
        if (![...S.miles].some(m => S.rows.some(r => r.Miles === m))) S.miles = new Set([MILES()[0]]);
        state = 'ready'; draw();
        for (const m of MILES()) fetch(SHEETS[m].pdf, { method: 'HEAD' }).then(r => { if (r.ok) { S.pdfs.add(m); draw(); } }).catch(() => {}); })
      .catch(() => { state = ''; const c = el('div', 'card'); c.append(el('p', 'hint', 'The lease sheets could not be loaded. Switch tabs and come back to try again.')); pg.replaceChildren(c); }); };
})();

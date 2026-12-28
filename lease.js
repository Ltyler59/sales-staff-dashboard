/* Lease one pager tab of the Sales staff dashboard: the store's lease specials sheet as a table staff can filter and search.
   Data is lease.csv, read straight from the printed one-pager (Model, Stock, Yr, Age, Trim, Ext, Int, Lender, Online, Due, Pmt, Mo, Ends).
   LEASE_INFO holds the sheet's own header, legend and fine print: update it together with lease.csv when a new sheet comes in.
   Nothing is recalculated here: every figure is the sheet's. */
(() => {
  'use strict';
  const LEASE_INFO = {
    printed: '12/28/2026',
    headline: 'All leases: 7,500 miles/year',
    notes: [
      'F&F = First & Fees, $0 cap reduction. F&F Due = first payment + doc fee + acquisition fee + registration + taxes.',
      'Offers end: Ford Credit 1/4/2027 · U.S. Bank and Ally 12/31/2026.',
      'Online Price is from the 12/28 offers. Age and colors are from the 11/30/2026 audit, with 28 days added to the age; a blank age or color means the unit arrived after 11/30.',
      'Payments exclude tax · $0 security deposit · $350 doc fee · acquisition fee on F&F: $695 · subject to credit approval.',
    ],
    oldDays: 100,
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  const money = (n) => '$' + Math.round(+n).toLocaleString('en-US');
  const S = { model: 'All models', q: '', sort: 'sheet', rows: [], pdf: false };
  const COLS = [['Stock #', 'Stock'], ['Yr', 'Yr'], ['Age (days)', 'Age'], ['Trim', 'Trim'], ['Ext. color', 'Ext'], ['Int. color', 'Int'], ['Lender', 'Lender'], ['Online price', 'Online'], ['F&F due', 'Due'], ['F&F payment', 'Pmt'], ['Months', 'Mo'], ['Ends', 'Ends']];

  function draw() {
    const pg = document.getElementById('lease'), keep = document.activeElement && document.activeElement.id === 'leaseQ'; pg.replaceChildren();
    const top = el('div', 'card'); top.append(el('h2', '', 'Lease specials: ' + LEASE_INFO.headline));
    const sub = el('p', 'hint', 'Walser Metropolitan Ford lease one-pager, printed ' + LEASE_INFO.printed + '. '); if (S.pdf) { const a = el('a', 'link', 'Open the printable PDF'); a.href = 'lease-one-pager.pdf'; a.target = '_blank'; a.rel = 'noopener'; sub.append(a, document.createTextNode('.')); } top.append(sub);
    const ul = el('ul', 'ls-notes'); for (const n of LEASE_INFO.notes) ul.append(el('li', '', n)); top.append(ul);
    const bar = el('div', 'ls-bar'), models = ['All models', ...new Set(S.rows.map(r => r.Model))];
    const mk = (label, opts, val, on) => { const l = el('label', 'cm-lab', label + ' '), sel = el('select', 'cm-sel'); for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; sel.append(o); } sel.value = val; sel.addEventListener('change', () => { on(sel.value); draw(); }); l.append(sel); return l; };
    bar.append(mk('Model', models.map(m => [m, m]), S.model, v => { S.model = v; }));
    bar.append(mk('Order', [['sheet', 'As printed (by model, lowest payment first)'], ['pmt', 'Lowest payment first'], ['due', 'Lowest due at signing first'], ['price', 'Lowest online price first']], S.sort, v => { S.sort = v; }));
    const ql = el('label', 'cm-lab', 'Find '), q = el('input', 'cm-sel'); q.id = 'leaseQ'; q.type = 'search'; q.placeholder = 'Stock #, trim or color'; q.value = S.q; q.autocomplete = 'off'; q.addEventListener('input', () => { S.q = q.value; draw(); }); ql.append(q); bar.append(ql);
    top.append(bar); pg.append(top);
    const needle = S.q.trim().toLowerCase();
    let rows = S.rows.filter(r => (S.model === 'All models' || r.Model === S.model) && (!needle || [r.Stock, r.Trim, r.Ext, r.Int, r.Lender, r.Model].join(' ').toLowerCase().includes(needle)));
    const key = { pmt: 'Pmt', due: 'Due', price: 'Online' }[S.sort]; if (key) rows = [...rows].sort((a, b) => +a[key] - +b[key]);
    const card = el('div', 'card'); card.append(el('h2', '', rows.length + (rows.length === 1 ? ' lease special' : ' lease specials')));
    const lg = el('p', 'hint'); lg.append(el('span', 'ls-old', 'Red'), document.createTextNode(' = over ' + LEASE_INFO.oldDays + ' days old (11/30 audit age + 28 days).')); card.append(lg);
    if (!rows.length) card.append(el('p', 'hint', 'Nothing on the sheet matches. A unit that is not listed has no lease special on this sheet.'));
    else { const wrap = el('div', 'tablebox'), t = el('table', 'cmp ls-t'), th = el('thead'), tr = el('tr'), tb = el('tbody'); for (const [h] of COLS) tr.append(el('th', '', h)); th.append(tr); t.append(th, tb); let last = '';
      for (const r of rows) { if (!key && r.Model !== last) { last = r.Model; const g = el('tr', 'sect'), c = el('th', '', r.Model); c.colSpan = COLS.length; g.append(c); tb.append(g); }
        const row = el('tr', +r.Age > LEASE_INFO.oldDays ? 'ls-oldrow' : '');
        for (const [, k] of COLS) { const v = r[k], c = el(k === 'Stock' ? 'th' : 'td', k === 'Pmt' ? 'ls-pmt' : '', k === 'Online' || k === 'Due' || k === 'Pmt' ? money(v) : k === 'Yr' ? '20' + v : k === 'Age' ? (v || '—') : k === 'Trim' && key ? r.Model + ' ' + v : v); row.append(c); }
        tb.append(row); }
      wrap.append(t); card.append(wrap); }
    pg.append(card);
    if (keep) { const n = document.getElementById('leaseQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  }

  let state = '';
  window.salesLease = () => { const pg = document.getElementById('lease'); if (!pg || state) return; state = 'loading';
    fetch('lease.csv').then(r => { if (!r.ok) throw new Error('lease'); return r.text(); }).then(t => { S.rows = csv(t); state = 'ready'; draw();
        fetch('lease-one-pager.pdf', { method: 'HEAD' }).then(r => { if (r.ok) { S.pdf = true; draw(); } }).catch(() => {}); })
      .catch(() => { state = ''; const c = el('div', 'card'); c.append(el('p', 'hint', 'The lease sheet could not be loaded. Switch tabs and come back to try again.')); pg.replaceChildren(c); }); };
})();

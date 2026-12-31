/* Inventory notes tab of the Sales staff dashboard: units staff need to know about before they sell one.
   notes.csv columns: Type (Stop = stop sale, Presold = sold or retail order on the way), Stock, VIN, Order, Vehicle, Color, Status, Note, Added.
   Stop-sale units also get a red tag on the Find a vehicle tab (app.js reads the same file). No prices here. */
(() => {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  const day = (iso) => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
  const table = (heads, rows) => { const wrap = el('div', 'tablebox'), t = el('table', 'cmp nt-t'), th = el('thead'), tr = el('tr'), tb = el('tbody'); for (const h of heads) tr.append(el('th', '', h)); th.append(tr);
    for (const r of rows) { const x = el('tr'); r.forEach((v, i) => { const c = el(i ? 'td' : 'th'); if (v instanceof Node) c.append(v); else c.textContent = v || '—'; x.append(c); }); tb.append(x); } t.append(th, tb); wrap.append(t); return wrap; };
  let state = '';
  window.salesNotes = () => { const pg = document.getElementById('notes'); if (!pg || state) return; state = 'loading';
    const note = el('div', 'card'); note.append(el('p', 'hint', 'Loading the inventory notes…')); pg.replaceChildren(note);
    Promise.all([fetch('notes.csv').then(r => { if (!r.ok) throw new Error('notes'); return r.text(); }), fetch('units.csv').then(r => r.ok ? r.text() : '').catch(() => '')]).then(([n, u]) => {
      const N = csv(n), U = new Map((u ? csv(u) : []).map(x => [x.stock, x])); state = 'ready'; pg.replaceChildren();
      const where = (x) => !x ? 'Not in the current inventory list' : x.st !== 'On lot' ? (x.stage === 'plant' ? 'Still being built' : 'On the way') : x.lot === 'Main lot' ? 'Main lot' : x.lot === 'Overflow lot' ? 'Overflow lot' : x.lot === 'Off the lots' ? 'Showroom' : 'On lot';
      const stop = N.filter(r => r.Type === 'Stop'), pre = N.filter(r => r.Type === 'Presold');
      { const c = el('div', 'card nt-stop'), h = el('h2', '', 'Stop sale '); h.append(el('span', 'pill stop', stop.length + (stop.length === 1 ? ' unit' : ' units'))); c.append(h, el('p', 'hint', 'Do not sell or deliver these until the stop sale is lifted. They carry a red Stop sale tag wherever they appear on the Find a vehicle tab. Questions go to Logan.'));
        if (stop.length) c.append(table(['Stock', 'Vehicle', 'Color', 'Where it is', 'Listed', 'Note'], stop.map(r => { const s = el('span', 'stk', r.Stock); return [s, r.Vehicle, r.Color, where(U.get(r.Stock)), r.Added ? day(r.Added) : '', r.Note]; })));
        else c.append(el('p', 'hint', 'No units are on stop sale right now.')); pg.append(c); }
      { const c = el('div', 'card'), h = el('h2', '', 'Pre-sold and retail units coming '); h.append(el('span', 'pill way', pre.length + (pre.length === 1 ? ' unit' : ' units'))); c.append(h, el('p', 'hint', 'Already spoken for: a sold order or a customer’s retail order that is on its way. Do not offer these to another customer.'));
        if (pre.length) c.append(table(['Order', 'VIN', 'Vehicle', 'Status', 'Listed', 'Note'], pre.map(r => [r.Order || r.Stock, r.VIN, r.Vehicle, r.Status, r.Added ? day(r.Added) : '', r.Note])));
        else c.append(el('p', 'hint', 'No pre-sold units are listed right now.')); pg.append(c); }
    }).catch(() => { state = ''; note.replaceChildren(el('p', 'hint', 'The inventory notes could not be loaded. Switch tabs and come back to try again.')); });
  };
})();

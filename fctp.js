/* FCTP tab of the Sales staff dashboard: which stock numbers are in Ford's rental program (FCTP), when each went in,
   when it is expected out, and which have come out and can be sold. No money on this page, by design.
   Data is fctp.csv: Stock, Unit, Status (In or Out), In (date put in), Term (30, 60 or 90 days), Out (date it came out).
   Expected out = In + Term days. Term is 30 unless Logan says a unit is on 60 or 90. */
(() => {
  'use strict';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const L = t.trim().split(/\r?\n/).map(l => l.split(',')), h = L.shift(); return L.map(r => Object.fromEntries(h.map((k, i) => [k, r[i] || '']))); };
  const at = (d) => new Date(d + 'T12:00:00'), DAY = 86400000;
  const day = (d) => d ? at(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not given';
  const plus = (d, n) => { const x = at(d); x.setDate(x.getDate() + n); return x; };
  const table = (heads) => { const wrap = el('div', 'tablebox'), t = el('table', 'cmp fc-t'), th = el('thead'), tr = el('tr'), tb = el('tbody'); for (const h of heads) tr.append(el('th', '', h)); th.append(tr); t.append(th, tb); wrap.append(t); return { wrap, tb }; };

  function draw(rows) {
    const pg = document.getElementById('fctp'); pg.replaceChildren();
    const today = new Date(), ins = rows.filter(r => r.Status === 'In').sort((a, b) => plus(a.In, +a.Term || 30) - plus(b.In, +b.Term || 30)), outs = rows.filter(r => r.Status === 'Out');
    { const c = el('div', 'card'); c.append(el('h2', '', 'In the program now (' + ins.length + ')'), el('p', 'hint', 'These units are in Ford’s rental program (FCTP), so they are not for sale until they come out. Expected out is 30 days after the unit went in, unless Logan has set it to 60 or 90. “Put in” is the day Logan reported it, which can be a little after the actual start.'));
      const { wrap, tb } = table(['Stock', 'Vehicle', 'Put in', 'Expected days in FCTP', 'Expected out', '']);
      for (const r of ins) { const term = +r.Term || 30, exp = plus(r.In, term), left = Math.round((exp - today) / DAY), tr = el('tr');
        tr.append(el('th', '', r.Stock), el('td', '', r.Unit), el('td', '', day(r.In)), el('td', '', String(term)), el('td', '', exp.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })));
        const td = el('td'); td.append(el('span', 'pill ' + (left < 0 ? 'ovf' : 'way'), left < 0 ? 'Past ' + term + ' days: check with Logan' : left === 0 ? 'Due out today' : left + ' days to go')); tr.append(td); tb.append(tr); }
      c.append(wrap); pg.append(c); }
    { const c = el('div', 'card'); c.append(el('h2', '', 'FCTP - Out: back and for sale (' + outs.length + ')'), el('p', 'hint', 'These came out of the program and can be sold. They stay FCTP units, so they have some miles on them. “Came out” is the day Logan reported it out.'));
      const { wrap, tb } = table(['Stock', 'Vehicle', 'Put in', 'Came out']);
      for (const r of outs) { const tr = el('tr'); tr.append(el('th', '', r.Stock), el('td', '', r.Unit), el('td', '', day(r.In)), el('td', '', r.Out ? 'By ' + day(r.Out) : 'Not given')); tb.append(tr); }
      c.append(wrap); pg.append(c); }
  }

  let state = '';
  window.salesFctp = () => { const pg = document.getElementById('fctp'); if (!pg || state) return; state = 'loading';
    fetch('fctp.csv').then(r => { if (!r.ok) throw new Error('fctp'); return r.text(); }).then(t => { state = 'ready'; draw(csv(t)); })
      .catch(() => { state = ''; const c = el('div', 'card'); c.append(el('p', 'hint', 'The FCTP list could not be loaded. Switch tabs and come back to try again.')); pg.replaceChildren(c); }); };
})();

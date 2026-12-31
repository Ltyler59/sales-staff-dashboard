/* Screen sizes for the Sales staff dashboard: the standard centre display and gauge cluster on each trim, and the equipment group,
   package or option that changes it. Data is screens.json, built by tools/screens.py from Ford's Build & Price rows, Logan's lists and
   the 2027 order guide. Only sizes Ford states are shown; where Ford gives a trim no size, the page says so. */
(() => {
  'use strict';
  let DATA = null;
  const inch = (s) => s + '”', NAMES = { center: 'Center display', cluster: 'Gauge cluster' };
  const by = (u) => u.by ? u.by.replace(/[®™]/g, '') : '';
  const api = {
    names: NAMES, inch,
    ready: fetch('screens.json').then(r => r.ok ? r.json() : null).then(d => { DATA = d; return d; }).catch(() => null),
    trim: (m, y, t) => (DATA && DATA.trims[[m, y, t].join('|')]) || null,
    /* Which trim a unit is, from its equipment group code; the body name is the fallback. */
    trimOf: (m, y, g, bodyName) => { if (!DATA) return ''; const t = DATA.groups[[m, y, g].join('|')]; if (t) return t;
      const b = String(bodyName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' '), all = Object.keys(DATA.trims).filter(k => k.startsWith(m + '|' + y + '|')).map(k => k.split('|')[2]);
      return all.filter(x => (' ' + b + ' ').includes(' ' + x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ')).sort((a, c) => c.length - a.length)[0] || ''; },
    /* One line for a trim: "10” standard · 12” with XLT High (301A)". */
    line: (rec, k) => { const r = rec && rec[k]; if (!r) return '';
      if (!r.base && !r.ups.length) return r.below ? 'Ford lists no size for this trim (' + r.below[1] + ' has ' + inch(r.below[0]) + ')' : '';
      const parts = []; if (r.base) parts.push(inch(r.base) + ' standard');
      for (const u of r.ups) parts.push(inch(u.size) + (u.kind === 'some' || !u.by ? ' on some builds' : ' with ' + by(u)));
      return parts.join(' · '); },
    /* What a group or package (by code) does to the screens on a trim: ["Center display becomes 12”"]. */
    changes: (rec, code, name) => { const out = []; if (!rec) return out; for (const k of ['center', 'cluster']) for (const u of rec[k].ups) if (u.kind !== 'some' && ((code && u.code === code) || (!u.code && name && u.by === name))) out.push(NAMES[k] + (rec[k].base ? ' goes from ' + inch(rec[k].base) + ' to ' : ' becomes ') + inch(u.size)); return out; },
    /* The screens on one of our units: its trim's standard size, changed by its equipment group or an option code it carries. */
    unit: (u, bodyName) => { const t = api.trimOf(u.m, u.y, u.g, bodyName), rec = api.trim(u.m, u.y, t), out = {}; if (!rec) return null;
      const ord = (DATA.order && DATA.order[[u.m, u.y, t].join('|')]) || [];
      for (const k of ['center', 'cluster']) { const r = rec[k]; let size = r.base, why = '', maybe = [];
        for (const up of r.ups) {
          if (up.kind === 'group') { const have = ord.indexOf(u.g), need = ord.indexOf(up.code); if (have >= 0 && need >= 0 && have >= need) { size = up.size; why = by(up); } }
          else if (up.code && u.O && u.O.has(up.code)) { size = up.size; why = by(up); }
          else if (up.kind === 'some' || !up.code) maybe.push(inch(up.size) + (up.by ? ' with ' + by(up) : ' on some builds')); }
        if (why) maybe = [];
        out[k] = { size, base: r.base, why, maybe, noOptions: !u.k && r.ups.some(x => x.kind !== 'group'),
          text: !size ? (maybe.length ? 'Not standard-listed; Ford lists ' + maybe.join(', ') : 'Ford lists no size for this trim') : inch(size) + (why ? ' (from ' + why + (r.base && r.base !== size ? '; standard is ' + inch(r.base) : '') + ')' : maybe.length ? ' standard (Ford also lists ' + maybe.join(', ') + ': check the vehicle)' : ' standard') }; }
      return out; }
  };
  window.salesScreens = api;
})();

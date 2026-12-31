/* Sales staff dashboard: vehicle finder.
   units.csv   = our units (vAuto says they are here or on the way). k=1 has option codes from the vehicle locator pull;
                 k=0 arrived after the pull, so only its trim is known.
   pool.csv    = other dealers' units within 100 miles (no dealer names), used for the list of choices and the dealer-trade count.
   catalog.json = names for body codes, engines and option codes.
   Nothing here can be edited by a viewer: the page only reads these files. */
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const csv = (t) => { const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
  /* where a unit is: main lot or overflow lot comes from the vehicle locator's lot map; a unit with no signal just says on the lot */
  const where = (u) => u.st !== 'On lot' ? (u.stage === 'plant' ? 'Still being built' : 'On the way') : u.lot === 'Main lot' ? 'Main lot' : u.lot === 'Overflow lot' ? 'Overflow lot' : u.lot === 'Off the lots' ? 'Showroom' : 'On lot';
  const money = (n) => n ? '$' + Number(n).toLocaleString('en-US') : '';
  const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const plural = (n, one, many) => n === 1 ? one : many;

  let U = [], P = [], C = { body: {}, eng: {}, opt: {} }, D = { items: {}, texts: [] };
  const blank = () => ({ m: '', y: '', b: '', g: '', e: '', p: '', o: [] });
  let S = blank(), optQuery = '', showAll = false;
  const CMP = new Set(), CMP_MAX = 4;   /* stock numbers ticked for the side-by-side comparison */
  let STOP = new Set();   /* stock numbers on stop sale, from notes.csv */
  const SC = () => window.salesScreens || null;
  let DB = null, ME = null, sent = '', sending = false;   /* the build last sent to the manager, so the button can say so */

  const bodyName = (m, b) => C.body[m + '|' + b] || b;
  const engName = (m, e) => C.eng[m + '|' + e] || e;
  const optName = (m, c) => C.opt[m + '|' + c] || ('Option ' + c);

  /* Does a unit match the build? "x" overrides parts of the build to test one more choice.
     Returns 1 = yes, 0 = no, -1 = can't tell (a new arrival with no option data, once the build goes past trim). */
  function test(u, x) {
    const s = x ? { ...S, ...x } : S;
    if (s.m && u.m !== s.m) return 0; if (s.y && u.y !== s.y) return 0; if (s.b && u.b !== s.b) return 0;
    if (!u.k) return (s.g || s.e || s.p || s.o.length) ? -1 : 1;
    if (s.g && u.g !== s.g) return 0; if (s.e && u.e !== s.e) return 0; if (s.p && u.p !== s.p) return 0;
    for (const c of s.o) if (!u.O.has(c)) return 0;
    return 1;
  }
  const count = (x) => { let n = 0; for (const u of U) if (test(u, x) === 1) n++; return n; };
  /* Everything that exists within 100 miles for the build so far (ours and other dealers): this is what the choice lists are drawn from. */
  const universe = (x) => { const s = { ...S, ...x }; return [...U.filter(u => u.k), ...P].filter(u => (!s.m || u.m === s.m) && (!s.y || u.y === s.y) && (!s.b || u.b === s.b) && (!s.g || u.g === s.g)); };

  function set(patch) {
    const before = S; S = { ...S, ...patch }; showAll = false;
    if ('m' in patch && patch.m !== before.m) { S = { ...blank(), m: patch.m }; optQuery = ''; }
    else if ('b' in patch && patch.b !== before.b) { S.g = ''; S.e = ''; S.o = []; optQuery = ''; if (S.p && !universe().some(u => u.p === S.p)) S.p = ''; }
    else if (('y' in patch || 'g' in patch) && S.b) { const un = universe(); if (S.b && !un.length) { S.b = ''; S.g = ''; S.e = ''; S.p = ''; S.o = []; } else { if (S.e && !un.some(u => u.e === S.e)) S.e = ''; if (S.p && !un.some(u => u.p === S.p)) S.p = ''; S.o = S.o.filter(c => un.some(u => u.O.has(c))); } }
    draw();
  }

  function choice(name, sub, n, pressed, onClick, multi) {
    const b = el('button', 'opt' + (n ? '' : ' none') + (multi ? ' multi' : '')); b.type = 'button'; b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    const nm = el('span', 'nm', name); if (sub) nm.append(el('span', 'code', sub));
    b.append(nm, el('span', 'cnt' + (n ? '' : ' zero'), n ? n + (n === 1 ? ' match' : ' matches') : 'no match')); b.addEventListener('click', onClick); return b;
  }
  function step(num, title, picked, hint) {
    const c = el('div', 'card'), h = el('h2', '', num + '. ' + title); if (picked) h.append(el('span', 'picked', picked)); c.append(h); if (hint) c.append(el('p', 'hint', hint)); return c;
  }
  const byCount = (a, b) => (b.n - a.n) || (b.w - a.w) || String(a.name).localeCompare(String(b.name));

  function drawSteps() {
    const box = $('steps'); const keep = document.activeElement && document.activeElement.id === 'optSearch'; box.replaceChildren();
    /* 1. model and year */
    const c1 = step(1, 'Model', S.m ? S.m + (S.y ? ' ' + S.y : '') : ''), g1 = el('div', 'grid');
    const models = [...new Set([...U, ...P].map(u => u.m))].map(m => ({ name: m, n: count({ ...blank(), m }), w: 0 })).sort(byCount);
    for (const m of models) g1.append(choice(m.name, '', m.n, S.m === m.name, () => set({ m: S.m === m.name ? '' : m.name })));
    c1.append(g1);
    if (S.m) { const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Model year');
      for (const [v, t] of [['', 'Either year'], ['2026', '2026'], ['2027', '2027']]) { const b = el('button', '', t + ' · ' + count({ y: v, b: '', g: '', e: '', p: '', o: [] })); b.type = 'button'; b.setAttribute('aria-pressed', S.y === v ? 'true' : 'false'); b.addEventListener('click', () => set({ y: v })); seg.append(b); }
      c1.append(seg); }
    box.append(c1);
    if (!S.m) return;
    /* 2. body and trim */
    const c2 = step(2, 'Body and trim', S.b ? bodyName(S.m, S.b) : ''), g2 = el('div', 'grid wide');
    const un0 = universe({ b: '', g: '' }), bw = new Map(); for (const u of un0) bw.set(u.b, (bw.get(u.b) || 0) + 1);
    const bodies = [...bw].map(([b, w]) => ({ b, name: bodyName(S.m, b), w, n: count({ b, g: '', e: '', p: '', o: [] }) })).sort(byCount);
    for (const x of bodies) g2.append(choice(x.name, '', x.n, S.b === x.b, () => set({ b: S.b === x.b ? '' : x.b })));
    c2.append(g2); box.append(c2);
    if (!S.b) return;
    /* 3. equipment group */
    const unB = universe({ g: '' }), tally = (list, key) => { const m = new Map(); for (const u of list) if (u[key]) m.set(u[key], (m.get(u[key]) || 0) + 1); return m; };
    const c3 = step(3, 'Equipment group', S.g), g3 = el('div', 'grid');
    for (const x of [...tally(unB, 'g')].map(([g, w]) => ({ g, name: g, w, n: count({ g }) })).sort(byCount)) g3.append(choice(x.name, '', x.n, S.g === x.g, () => set({ g: S.g === x.g ? '' : x.g })));
    c3.append(g3); box.append(c3);
    /* 4. engine */
    const un = universe();
    const c4 = step(4, 'Engine', S.e ? engName(S.m, S.e) : ''), g4 = el('div', 'grid wide');
    for (const x of [...tally(un, 'e')].map(([e, w]) => ({ e, name: engName(S.m, e), w, n: count({ e }) })).sort(byCount)) g4.append(choice(x.name, '', x.n, S.e === x.e, () => set({ e: S.e === x.e ? '' : x.e })));
    c4.append(g4); box.append(c4);
    /* 5. paint */
    const c5 = step(5, 'Paint', S.p), g5 = el('div', 'grid');
    for (const x of [...tally(un, 'p')].map(([p, w]) => ({ p, name: p, w, n: count({ p }) })).sort(byCount)) g5.append(choice(x.name, '', x.n, S.p === x.p, () => set({ p: S.p === x.p ? '' : x.p })));
    c5.append(g5); box.append(c5);
    /* 6. packages and options */
    const ow = new Map(); for (const u of un) for (const c of u.O) ow.set(c, (ow.get(c) || 0) + 1);
    const c6 = step(6, 'Packages and options', S.o.length ? S.o.length + ' picked' : '', 'Pick as many as the customer wants. Each one narrows the list.');
    const q = el('input'); q.type = 'search'; q.id = 'optSearch'; q.placeholder = 'Search options, for example moonroof or tow'; q.setAttribute('aria-label', 'Search options'); q.value = optQuery; c6.append(q);
    const g6 = el('div', 'grid wide'); c6.append(g6);
    const opts = [...ow].map(([c, w]) => ({ c, name: optName(S.m, c), w, n: S.o.includes(c) ? count() : count({ o: [...S.o, c] }) })).sort((a, b) => (S.o.includes(b.c) - S.o.includes(a.c)) || byCount(a, b));
    const fill = () => { g6.replaceChildren(); const t = optQuery.trim().toLowerCase(); const list = opts.filter(x => !t || x.name.toLowerCase().includes(t) || x.c.toLowerCase().includes(t));
      for (const x of list) g6.append(choice(x.name, 'Code ' + x.c, x.n, S.o.includes(x.c), () => set({ o: S.o.includes(x.c) ? S.o.filter(c => c !== x.c) : [...S.o, x.c] }), true));
      if (!list.length) g6.append(el('p', 'hint', opts.length ? 'No option matches that search.' : 'No options recorded for this build.')); };
    q.addEventListener('input', () => { optQuery = q.value; fill(); }); fill(); box.append(c6);
    if (keep) { const n = $('optSearch'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  }

  const describe = (u) => [u.y, u.g, u.e ? engName(u.m, u.e) : '', u.p].filter(Boolean).join(' · ');
  function unitRow(u, extra, full) {
    const li = el('li', 'unit'), s = el('span', 'stk', u.stock); s.append(el('span', 'pill ' + (u.st !== 'On lot' ? 'way' : u.lot === 'Overflow lot' ? 'ovf' : 'lot'), where(u))); if (STOP.has(u.stock)) s.append(el('span', 'pill stop', 'Stop sale'));
    li.append(s, el('span', 'msrp', u.msrp ? money(u.msrp) + ' MSRP' : ''), el('span', 'what', (S.b && !full ? '' : u.m + ' ' + bodyName(u.m, u.b) + ' · ') + describe(u)));
    if (extra) li.append(extra);
    if (u.k) { const lab = el('label', 'what'), cb = el('input'); cb.type = 'checkbox'; cb.id = (full ? 'lk-' : 'cmp-') + u.stock; cb.checked = CMP.has(u.stock); cb.disabled = !cb.checked && CMP.size >= CMP_MAX;
      cb.addEventListener('change', () => { if (cb.checked) CMP.add(u.stock); else CMP.delete(u.stock); drawLookup(); drawBuild(); drawCompare(); });
      lab.append(cb, document.createTextNode(' Compare side by side')); lab.style.cursor = 'pointer'; li.append(lab); }
    return li;
  }
  function list(parent, units, extraFn) {
    const ul = el('ul', 'units'), cap = 12, shown = showAll ? units : units.slice(0, cap);
    for (const u of shown) ul.append(unitRow(u, extraFn && extraFn(u))); parent.append(ul);
    if (units.length > cap && !showAll) { const b = el('button', 'link', 'Show all ' + units.length); b.type = 'button'; b.style.marginTop = '8px'; b.addEventListener('click', () => { showAll = true; drawBuild(); }); parent.append(b); }
  }
  const order = (a, b) => (a.st === 'On lot' ? 0 : 1) - (b.st === 'On lot' ? 0 : 1) || String(a.stock).localeCompare(String(b.stock));

  function drawBuild() {
    const box = $('build'); box.replaceChildren();
    const head = el('div', 'build-head'), h = el('h2', '', 'Your build'); head.append(h);
    if (S.m) { const r = el('button', 'link', 'Start over'); r.type = 'button'; r.addEventListener('click', () => { S = blank(); optQuery = ''; draw(); }); head.append(r); }
    box.append(head);
    if (!S.m) { box.append(el('p', 'build-title', 'Pick a model to start.')); const big = el('div', 'big'); big.append(el('span', 'num', String(U.length)), el('span', 'lab', 'new units on the lot or on the way')); box.append(big); return; }
    box.append(el('p', 'build-title', [S.y, S.m, S.b ? bodyName(S.m, S.b) : ''].filter(Boolean).join(' ')));
    const chips = el('div', 'chips'), chip = (label, value, off) => { const c = el('button', 'chip'); c.type = 'button'; c.title = 'Remove'; c.setAttribute('aria-label', 'Remove ' + label + ' ' + value); c.append(el('b', '', label), document.createTextNode(value + ' ×')); c.addEventListener('click', off); chips.append(c); };
    if (S.g) chip('Group', S.g, () => set({ g: '' })); if (S.e) chip('Engine', engName(S.m, S.e), () => set({ e: '' })); if (S.p) chip('Paint', S.p, () => set({ p: '' }));
    for (const c of S.o) chip('Option', optName(S.m, c), () => set({ o: S.o.filter(x => x !== c) }));
    if (chips.children.length) box.append(chips);

    const yes = [], maybe = []; for (const u of U) { const t = test(u); if (t === 1) yes.push(u); else if (t === -1) maybe.push(u); }
    yes.sort(order); maybe.sort(order);
    const onLot = yes.filter(u => u.st === 'On lot').length, big = el('div', 'big' + (yes.length ? '' : ' zero'));
    big.append(el('span', 'num', String(yes.length)), el('span', 'lab', plural(yes.length, 'match', 'matches'))); box.append(big);
    if (yes.length) box.append(el('p', 'sub', onLot + ' on the lot' + (yes.length - onLot ? ', ' + (yes.length - onLot) + ' on the way' : '')));

    const there = P.filter(u => test({ ...u, k: 1 }) === 1).length;
    const tradeLine = there ? there + ' like it at other dealers within 100 miles.' : 'None like it at other dealers within 100 miles either.';
    if (yes.length) { box.append(el('h3', '', yes.length === 1 ? 'The one that matches' : 'Stock numbers')); list(box, yes); }
    else {
      /* nothing matches exactly: closest units of the same trim (and group, if one is picked) */
      const crit = [['Trim', () => true, bodyName(S.m, S.b || '')]];
      if (S.e) crit.push(['Engine', u => u.e === S.e, engName(S.m, S.e)]); if (S.p) crit.push(['Paint', u => u.p === S.p, S.p + ' paint']); for (const c of S.o) crit.push(['Option', u => u.O.has(c), optName(S.m, c)]);
      if (S.g) crit.splice(1, 0, ['Group', () => true, S.g]);
      const near = U.filter(u => u.k && u.m === S.m && (!S.y || u.y === S.y) && (!S.b || u.b === S.b) && (!S.g || u.g === S.g)).map(u => { const miss = crit.filter(x => !x[1](u)).map(x => x[2]); return { u, miss, hit: crit.length - miss.length }; }).sort((a, b) => (b.hit - a.hit) || order(a.u, b.u));
      if (!near.length) { const b = el('div', 'banner bad', 'Nothing on the lot! Dealer trade?'); b.append(el('small', '', tradeLine)); askRow(b, there); box.append(b); }
      else { const b = el('div', 'banner warn', 'No exact match on the lot.'); b.append(el('small', '', there ? 'The closest units are below. Dealer trade for the exact build? ' + tradeLine : 'The closest units are below. ' + tradeLine)); askRow(b, there); box.append(b);
        box.append(el('h3', '', 'Closest on the lot')); const by = new Map(near.map(x => [x.u, x]));
        list(box, near.map(x => x.u), (u) => { const x = by.get(u), d = el('span', 'miss'); d.append(el('b', '', x.hit + ' of ' + crit.length + ' match'), document.createTextNode(' · missing ' + x.miss.join(', '))); return d; }); }
    }
    if (maybe.length) { box.append(el('h3', '', maybe.length + ' new ' + plural(maybe.length, 'arrival', 'arrivals') + ' to check'));
      box.append(el('p', 'sub', 'Same trim, but these came in after the last options pull, so their options are not confirmed. Check the window sticker.')); list(box, maybe); }
  }

  /* What the build is called, in words, and a stable key for counting repeat asks. */
  const buildLabel = () => [S.y || 'Any year', S.m, S.b ? bodyName(S.m, S.b) : '', S.g, S.e ? engName(S.m, S.e) : '', S.p, ...S.o.map(c => optName(S.m, c))].filter(Boolean).join(' · ');
  const buildKey = () => [S.y, S.m, S.b, S.g, S.e, S.p, [...S.o].sort().join('+')].join('|');
  function askRow(parent, there) {
    if (!S.b) return;
    /* Website version: no sign-in here, so the build goes to Logan as an email the salesperson sends from their own mail. */
    const row = el('div', 'ask'), btn = el('a', 'btn', 'Email this build to Logan'), label = buildLabel();
    const body = ['A customer is asking for this build:', '', label, '', 'On our lot or on the way: none that match exactly', 'At other Ford dealers within 100 miles: ' + (there == null ? 'not counted' : there), '', 'Salesperson: ', 'Customer / notes: '].join('\r\n');
    btn.href = 'mailto:ltyler@walser.com?subject=' + encodeURIComponent('Build request: ' + label) + '&body=' + encodeURIComponent(body);
    btn.style.textDecoration = 'none'; btn.style.display = 'inline-block';
    row.append(btn, el('span', 'note', 'Opens an email to Logan with this build filled in, so he can watch for it or trade for it. Add your name and hit send.')); parent.append(row);
  }

  /* Ford's own wording for a group, engine, package or option on this unit's model, year and trim (from Ford's Build & Price site). */
  const info = (u, code) => (D.items && D.items[[u.m, u.y, u.b, code].join('|')]) || null;
  const niceName = (u, code, fallback) => { const i = info(u, code); return i && i.n ? i.n : fallback; };
  /* Horsepower and torque as Ford states them in its engine description. */
  const engFact = (u, re) => { const i = info(u, u.e), t = i && i.d != null ? String(D.texts[i.d] || '') : '', m = t.match(re); return m ? m[1] : ''; };
  const scarText = (u) => u.sc ? u.sc + ' of 7 · ' + (u.cnt <= 1 ? 'the only one built this way' : u.cnt + ' built this way') + ' within 100 miles' : 'Not scored';

  /* Side-by-side comparison of the ticked units: the basics, how rare each build is, then every package and option any of them has, in Ford's words. */
  function drawCompare() {
    const box = $('compare'), units = U.filter(u => CMP.has(u.stock)); box.hidden = units.length < 2; box.replaceChildren(); if (units.length < 2) return;
    const head = el('div', 'build-head'); head.append(el('h2', '', 'Side by side'));
    const clear = el('button', 'link', 'Clear comparison'); clear.type = 'button'; clear.addEventListener('click', () => { CMP.clear(); drawLookup(); drawBuild(); drawCompare(); }); head.append(clear); box.append(head);
    box.append(el('p', 'hint', 'Rows that differ are highlighted. Standard means Ford lists the package as standard on that trim; Added means it was ordered on top. A standard package is left off when a package ordered on top replaces it. Scarcity counts vehicles built exactly the same way at Ford dealers within 100 miles: 7 is the only one, 1 is very common.'));
    const stopped = units.filter(u => STOP.has(u.stock)); if (stopped.length) box.append(el('p', 'banner bad', 'Stop sale: ' + stopped.map(u => u.stock).join(', ') + '. Do not sell or deliver ' + plural(stopped.length, 'this unit', 'these units') + ' until the stop sale is lifted. See the Inventory notes tab.'));
    /* screens: each unit's centre display and gauge cluster, with a side note when a group or package makes them differ */
    const scr = units.map(u => SC() ? SC().unit(u, bodyName(u.m, u.b)) : null), scrRows = [];
    if (SC()) for (const k of ['center', 'cluster']) { if (!scr.some(x => x && (x[k].size || x[k].maybe.length))) continue; scrRows.push({ name: SC().names[k], vals: scr.map(x => x ? x[k].text : 'Not matched to a trim'), sec: 'Screens' });
      const sizes = new Set(scr.filter(x => x && x[k].size).map(x => x[k].size)); if (sizes.size > 1) box.append(el('p', 'banner warn', SC().names[k] + ' is different: ' + units.map((u, i) => scr[i] && scr[i][k].size ? u.stock + ' has ' + SC().inch(scr[i][k].size) + (scr[i][k].why ? ' because of ' + scr[i][k].why : ' (standard on its trim)') : '').filter(Boolean).join('; ') + '.')); }
    const isAxle = (u, c) => { const i = info(u, c); return !!i && /axle/i.test(i.s || ''); }, isPkg = (i) => !!i && /package/i.test(i.gp || ''), isMech = (i) => !!i && /powertrain/i.test(i.gp || '');
    const drive = (u) => (bodyName(u.m, u.b).match(/\b(4x4|4x2|AWD|4WD|RWD|FWD)\b/i) || [''])[0].toUpperCase().replace('X', 'x');
    const basics = [['Status', u => u.st === 'On lot' ? 'On the lot' : u.stage === 'plant' ? 'Still being built' : 'On the way'], ['Where it is parked', u => u.st !== 'On lot' ? (u.stage === 'plant' ? 'Not here yet: still at the plant' : 'Not here yet: in transit') : u.lot === 'Main lot' ? 'Main lot' : u.lot === 'Overflow lot' ? 'Overflow lot' : u.lot === 'Off the lots' ? 'Showroom' : 'On lot'], ['MSRP', u => money(u.msrp)], ['How rare this build is', scarText], ['Year', u => u.y], ['Model', u => u.m], ['Body and trim', u => bodyName(u.m, u.b)], ['Equipment group', u => niceName(u, u.g, u.g)], ['Paint', u => u.p]];
    const mech = [['Engine', u => niceName(u, u.e, engName(u.m, u.e))], ['Horsepower', u => { const v = engFact(u, /(\d{3})\s*(?:hp|horsepower)\b/i); return v ? v + ' hp' : ''; }], ['Torque', u => { const v = engFact(u, /(\d{3,4})\s*lb\.?-ft/i); return v ? v + ' lb.-ft.' : ''; }], ['Drive', drive], ['Wheelbase', u => u.wb ? u.wb + ' in.' : ''],
      ['Axle', u => [...u.O].filter(c => isAxle(u, c)).map(c => niceName(u, c, optName(u.m, c))).join(', ')]];
    const codes = new Map(); for (const u of units) for (const c of u.O) { if (isAxle(u, c)) continue; const k = u.m + '|' + c; if (!codes.has(k)) codes.set(k, { m: u.m, c, u }); }
    const opts = [...codes.values()].map(o => { const i = info(o.u, o.c); return { name: niceName(o.u, o.c, optName(o.m, o.c)), vals: units.map(u => u.m === o.m && u.O.has(o.c) ? 'Added' : '—'), sec: isPkg(i) ? 'Packages' : isMech(i) ? 'Mechanical' : 'Options' }; }).sort((a, b) => a.name.localeCompare(b.name));
    /* packages Ford lists as standard on each unit's trim: they are on the vehicle but are not separate codes in the locator */
    const stdOf = (u) => (D.std && D.std[[u.m, u.y, u.b].join('|')]) || [];
    /* A standard package goes away on a unit when a package ordered on top replaces it: Ford lists the two as "Not available with" each other,
       an added appearance package takes the place of the trim's standard appearance package (Lariat Black Appearance over Chrome Appearance),
       or the added package is the full version of a standard "Less ..." package. */
    const plain = (t) => String(t || '').toLowerCase().replace(/[®™]/g, '').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
    const notWith = (i) => { const t = i && i.d != null ? String(D.texts[i.d] || '') : '', k = t.search(/not available with/i); if (k < 0) return ''; const rest = t.slice(k), e = rest.search(/\|\s+\|/); return plain(e < 0 ? rest : rest.slice(0, e)); };
    const replacedBy = (u, stdName) => { const s = plain(stdName); for (const c of u.O) { const i = info(u, c); if (!isPkg(i)) continue; const a = plain(i.n); if (!a || a === s) continue;
        if (notWith(i).includes(s)) return i.n;
        if (/appearance package/.test(s) && /appearance package/.test(a)) return i.n;
        if (/^less /.test(s) && a.endsWith(s.slice(5))) return i.n; } return ''; };
    const liveStd = (u) => stdOf(u).filter(n => !replacedBy(u, n));
    const stdNames = [...new Set(units.flatMap(liveStd))].filter(n => !opts.some(o => o.name === n)).sort();
    for (const n of stdNames) opts.push({ name: n, vals: units.map(u => liveStd(u).includes(n) ? 'Standard' : '—'), sec: 'Packages' });
    for (const o of opts) if (o.sec === 'Packages') o.vals = o.vals.map((v, k) => v === '—' && liveStd(units[k]).includes(o.name) ? 'Standard' : v);
    const all = [...basics.map(r => ({ name: r[0], vals: units.map(r[1]), sec: 'The basics' })), ...mech.map(r => ({ name: r[0], vals: units.map(r[1]), sec: 'Mechanical' })).filter(r => r.vals.some(Boolean)), ...opts.filter(r => r.sec === 'Mechanical'), ...scrRows, ...opts.filter(r => r.sec === 'Packages'), ...opts.filter(r => r.sec === 'Options')]; for (const r of all) r.diff = new Set(r.vals).size > 1;
    const nd = all.filter(r => r.diff).length, lab = el('label', 'hint'), cb = el('input'); cb.type = 'checkbox'; cb.id = 'cmpDiff'; cb.checked = onlyDiff;
    cb.addEventListener('change', () => { onlyDiff = cb.checked; drawCompare(); }); lab.append(cb, document.createTextNode(' Show only what is different (' + nd + ' ' + plural(nd, 'thing', 'things') + ')')); box.append(lab);
    const wrap = el('div', 'tablebox'), t = el('table', 'cmp'), th = el('tr'); th.append(el('th', '', ''));
    for (const u of units) { const h = el('th', '', u.stock); if (STOP.has(u.stock)) h.append(el('span', 'pill stop', 'Stop sale')); const x = el('button', 'link', 'Remove'); x.type = 'button'; x.addEventListener('click', () => { CMP.delete(u.stock); drawLookup(); drawBuild(); drawCompare(); }); h.append(document.createElement('br'), x); th.append(h); }
    const thead = el('thead'); thead.append(th); const tb = el('tbody'); let sec = '';
    for (const r of all) { if (onlyDiff && !r.diff) continue;
      if (r.sec !== sec) { sec = r.sec; const g = el('tr', 'grp'), c = el('td', '', sec); c.colSpan = units.length + 1; g.append(c); tb.append(g); }
      const tr = el('tr', r.diff ? 'diff' : ''); tr.append(el('th', '', r.name)); for (const v of r.vals) tr.append(el('td', v === 'Added' || v === 'Standard' ? 'yes' : v === '—' ? 'no' : '', v || '—')); tb.append(tr); }
    if (!tb.children.length) { const tr = el('tr'), c = el('td', '', 'These units are the same in everything recorded here.'); c.colSpan = units.length + 1; tr.append(c); tb.append(tr); }
    t.append(thead, tb); wrap.append(t); box.append(wrap);
  }
  let onlyDiff = false;   /* show everything by default, with the differences highlighted */

  /* Look up stock numbers: where each one is, and tick them straight into the comparison. */
  let lookQ = '';
  function drawLookup() {
    const box = $('lookup'); if (!box) return; let res = $('lookRes'); 
    if (!res) { box.append(el('h2', '', 'Look up stock numbers'), el('p', 'hint', 'Type one or more stock numbers, separated by spaces. Two or more go straight into the side-by-side comparison below.'));
      const f = el('form', 'ask'), q = el('input'), go = el('button', 'btn', 'Look up'); q.type = 'search'; q.id = 'lookQ'; q.placeholder = 'For example 33F0257N 260170'; q.setAttribute('aria-label', 'Stock numbers'); q.autocapitalize = 'characters'; go.type = 'submit';
      f.addEventListener('submit', (e) => { e.preventDefault(); lookQ = q.value; const hit = find(lookQ).filter(x => x.u && x.u.k).map(x => x.u); if (hit.length >= 2) { CMP.clear(); for (const u of hit.slice(0, CMP_MAX)) CMP.add(u.stock); } drawLookup(); drawBuild(); drawCompare(); if (hit.length >= 2) $('compare').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      f.append(q, go); res = el('div'); res.id = 'lookRes'; box.append(f, res); }
    res.replaceChildren(); const found = find(lookQ); if (!found.length) return;
    const ul = el('ul', 'units');
    for (const x of found) { if (x.u) { const li = unitRow(x.u, null, true); if (x.u.sc) li.querySelector('.what').append(document.createTextNode(' · scarcity ' + x.u.sc + ' of 7')); if (!x.u.k) li.append(el('span', 'miss', 'Arrived after the last options pull, so it cannot be compared yet. Check the window sticker.')); ul.append(li); }
      else { const li = el('li', 'unit'); li.append(el('span', 'stk', x.q), el('span', 'msrp', ''), el('span', 'miss', 'Not in our new inventory as of the last update. It may be sold, used, or typed differently.')); ul.append(li); } }
    res.append(ul);
  }
  const find = (text) => { const seen = new Set(), out = []; for (const raw of String(text || '').toUpperCase().split(/[\s,;]+/)) { const q = raw.replace(/[^A-Z0-9]/g, ''); if (q.length < 3 || seen.has(q)) continue; seen.add(q);
      const exact = U.find(u => u.stock.toUpperCase() === q), part = exact ? [exact] : U.filter(u => u.stock.toUpperCase().includes(q) || u.vin8.toUpperCase() === q).slice(0, 4); if (part.length) for (const u of part) out.push({ q, u }); else out.push({ q, u: null }); } return out.slice(0, 8); };

  /* Logan's list: every build the sales floor sent, grouped, newest first. Only people who can edit this page can read it. */
  async function watchRequests() {
    if (!DB || !ME) return; const box = $('requests');
    try { if (!(await ME.canEdit())) return; } catch { return; }
    let docsNow = [];
    const paint = async () => {
      const by = new Map(), ids = docsNow.map(d => d.id); let names = {}; try { names = await ME.profiles(ids) || {}; } catch { }
      for (const d of docsNow) for (const a of d.asks) { const g = by.get(a.key) || { key: a.key, label: a.label, n: 0, last: '', who: new Set(), nearby: a.nearby }; g.n++; if (String(a.at) > g.last) { g.last = String(a.at); g.nearby = a.nearby; } g.who.add((names[d.id] && names[d.id].name) || 'Someone'); by.set(a.key, g); }
      const list = [...by.values()].sort((a, b) => b.last.localeCompare(a.last)); box.hidden = false; box.replaceChildren();
      box.append(el('h2', '', 'Builds the sales floor asked for'), el('p', 'hint', list.length ? 'Only you and other editors of this page see this list. Clear a build once you have handled it.' : 'Nothing has been sent yet. Only you and other editors of this page see this list.'));
      for (const g of list) { const r = el('div', 'req'), a = el('span', '', String(g.label || '')), n = el('span', 'n', g.n + '×'), c = el('button', 'link', 'Clear'); c.type = 'button';
        const when = g.last ? new Date(g.last).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
        c.addEventListener('click', async () => { c.disabled = true; for (const d of docsNow) if (d.asks.some(x => x.key === g.key)) { try { await DB.doc('requests/' + d.id).set({ asks: d.asks.filter(x => x.key !== g.key) }); } catch { } } });
        const right = el('span'); right.style.cssText = 'display:flex;gap:10px;align-items:center'; right.append(n, c);
        r.append(a, right, el('small', '', 'Last asked ' + when + ' by ' + [...g.who].join(', ') + (g.nearby != null ? ' · ' + g.nearby + ' at other dealers when asked' : ''))); box.append(r); }
    };
    try { DB.collection('requests').onSnapshot((snap) => { docsNow = snap.docs.map(d => { const v = d.data() || {}; return { id: d.id, asks: Array.isArray(v.asks) ? v.asks.filter(x => x && x.key) : [] }; }); paint(); }, () => { box.hidden = true; }); } catch { }
  }

  function draw() { drawSteps(); drawLookup(); drawBuild(); drawCompare(); try { window.claude?.hot?.snapshot(() => ({ S, optQuery })); } catch { } }

  function start(saved) {
    Promise.all([fetch('units.csv').then(r => r.text()), fetch('pool.csv').then(r => r.text()), fetch('catalog.json').then(r => r.json()), fetch('details.json').then(r => r.json()).catch(() => ({ items: {}, texts: [] })), fetch('notes.csv').then(r => r.ok ? r.text() : '').catch(() => ''), SC() ? SC().ready : null]).then(([u, p, c, dt, nt]) => { D = dt && dt.items ? dt : D;
      try { STOP = new Set((nt ? csv(nt) : []).filter(r => r.Type === 'Stop' && r.Stock).map(r => r.Stock)); } catch { STOP = new Set(); }
      const prep = (r) => ({ ...r, k: r.k === undefined ? 1 : +r.k, cnt: +r.cnt || 0, sc: +r.sc || 0, O: new Set(r.o ? r.o.split('|') : []) });
      U = csv(u).map(prep); P = csv(p).map(prep); C = c;
      if (saved && saved.S && saved.S.m && U.concat(P).some(x => x.m === saved.S.m)) { S = { ...blank(), ...saved.S, o: [...(saved.S.o || [])] }; optQuery = saved.optQuery || ''; }
      $('foot').textContent = 'Our units are from the ' + day(C.lot) + ' inventory snapshot. Options come from the vehicle locator pull of ' + day(C.pulled) + ', which also covers ' + C.dealers + ' other Ford dealers within 100 miles. Main lot or overflow lot is where the vehicle locator last placed each unit (' + (C.lotmap ? day(C.lotmap) : 'latest read') + '); a unit the locator places outside both lots shows as Showroom until Logan verifies it, and a unit that says only “On lot” is here but has no lot placed yet. Nothing on this page can be changed; the only thing it sends is a build for Logan to watch for.';
      draw();
      Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]).then(([db, user]) => { DB = db || null; ME = user || null; watchRequests(); }).catch(() => { });
    }).catch(() => { $('steps').replaceChildren(el('div', 'card', 'The inventory files did not load. Reload the page; if it keeps happening, ask for a fresh link.')); });
  }
  addEventListener('claude:export', (e) => { try { e.detail.setRows('#build .units', U.filter(u => test(u) === 1).map(u => ({ Stock: u.stock, Status: u.st, Vehicle: u.y + ' ' + u.m + ' ' + bodyName(u.m, u.b), Group: u.g, Engine: engName(u.m, u.e), Paint: u.p, MSRP: money(u.msrp) }))); } catch { } });
  if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
})();

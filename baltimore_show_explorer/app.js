// Data files, one record per line:
// shows  [date, "HH:MM", time as printed, venue, place, bill, [[name, start, end]...], cost, status, post, label as printed, note]
// names  [name, slug, 1 = recurring event, [similar names]]   venues [name, slug]   places [venue, address, lat, lon]
{
const $ = id => document.getElementById(id), panel = $('panel');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const plain = s => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/&/g, 'and');
const tight = s => plain(s).replace(/[^\p{L}\p{N}]/gu, '');
const nf = n => n.toLocaleString('en-US'), many = (n, w, p = w + 's') => `${nf(n)} ${n === 1 ? w : p}`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const day = s => new Date(s + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10), add = (s, n) => { const d = day(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const say = (s, o) => day(s).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const long = s => say(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), mid = s => say(s, { month: 'short', day: 'numeric', year: 'numeric' }), month = s => say(s + '-01', { month: 'long', year: 'numeric' });
const lastDay = m => { const [y, k] = m.split('-').map(Number); return `${m}-${new Date(Date.UTC(y, k, 0)).getUTCDate()}`; };
const STATUS = ['', 'Canceled', 'Postponed', 'Moved'];
let S, N, V, P, U, months, ofName, ofVenue, map, stop = () => {}, page = {};
let bandsOnly = false; try { bandsOnly = localStorage.bandsOnly === '1'; } catch {}

const live = i => !S[i][8], hasBand = i => S[i][6].some(c => !N[c[0]][2]);
const wanted = list => bandsOnly ? list.filter(hasBand) : list;
const tally = (list, f) => { const m = new Map(); for (const x of list) for (const k of f(x)) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const lower = d => { let a = 0, b = S.length; while (a < b) { const m = a + b >> 1; S[m][0] < d ? a = m + 1 : b = m; } return a; };
const between = (a, b) => { const o = []; for (let i = lower(a), e = lower(add(b, 1)); i < e; i++) o.push(i); return o; };
const nameLink = (n, extra = '') => `<a href="#band-${N[n][1]}">${esc(N[n][0])}${extra}</a>`;
const chips = (rows, f) => `<ul class="chips">${rows.map(([k, c]) => `<li>${f(k, `<small>${nf(c)}</small>`)}</li>`).join('')}</ul>`;
const spotKey = p => P[p][2].toFixed(4) + ',' + P[p][3].toFixed(4);

function bill(i, me) {
  const s = S[i], t = s[5]; let o = '', at = 0;
  const spans = s[6].filter(c => N[c[0]]); const mine = spans.find(c => c[0] === me);
  const use = mine ? spans.filter(c => c === mine || c[2] <= mine[1] || c[1] >= mine[2]) : spans;
  for (const [n, a, b] of use) { if (a < at) continue; o += esc(t.slice(at, a)) + (n === me ? `<mark>${esc(t.slice(a, b))}</mark>` : `<a href="#band-${N[n][1]}">${esc(t.slice(a, b))}</a>`); at = b; }
  return (o + esc(t.slice(at))) || 'Untitled listing';
}
function where(i, link = true) {
  const s = S[i]; if (s[3] < 0) return 'Unknown location';
  const v = V[s[3]], n = link ? `<a href="#venue-${v[1]}">${esc(v[0])}</a>` : esc(v[0]);
  return n + (s[4] >= 0 && P[s[4]][1] !== v[0] ? ', ' + esc(P[s[4]][1]) : s[4] < 0 ? ', address not listed' : '');
}
const show = (i, me, venue) => { const s = S[i], cost = s[7].replace(/^\$(?=[$A-Za-z])/, '');
  return `<article class="show${s[8] ? ' off' : ''}" data-i="${i}"><span class="t">${esc(s[2] || 'No time')}</span><div><p class="bill">${s[8] ? `<span class="tag">${STATUS[s[8]]}</span>` : ''}${s[11] ? `<span class="tag">${esc(s[11])}</span>` : ''}${bill(i, me)}</p><p class="at">${venue ? esc(s[10] || '') : where(i)}${cost ? `${venue && !s[10] ? '' : ' · '}${esc(/^free$/i.test(cost) ? 'Free' : cost)}` : ''}${s[9] >= 0 ? ` · <a href="${esc(U[s[9]])}" target="_blank" rel="noopener">listing</a>` : ''}</p></div></article>`; };

// A long list is drawn a slice at a time.
function listing(el, list, o = {}) {
  let n = 0, last = ''; const more = document.createElement('button'); more.className = 'btn'; more.style.marginTop = '14px';
  const box = document.createElement('div'); el.replaceChildren(box, more);
  const step = (upto) => { let h = '';
    for (; n < list.length && n < upto; n++) { const s = S[list[n]]; if (s[0] !== last) { last = s[0]; h += `<h3 class="day" id="d-${last}"><a href="#dates-${last}">${s[0] === today ? 'Today, ' : ''}${long(last)}</a></h3>`; } h += show(list[n], o.me, o.venue); }
    box.insertAdjacentHTML('beforeend', h); more.hidden = n >= list.length; more.textContent = `Show more (${nf(list.length - n)} left)`; };
  more.onclick = () => step(n + 200); step(200);
  page.reach = i => { const at = list.indexOf(i); if (at >= n) step(at + 20); return box.querySelector(`[data-i="${i}"]`); };
  page.list = list;
}

function onMap(list, o = {}) {
  const m = new Map(); let lost = 0;
  for (const i of list) { if (!live(i)) continue; const p = S[i][4]; if (p < 0) { lost++; continue; } const k = spotKey(p); (m.get(k) || m.set(k, { p, l: [] }).get(k)).l.push(i); }
  const spots = [...m].map(([key, { p, l }]) => { const vs = tally(l, i => [S[i][3]]);
    return { key, lat: P[p][2], lon: P[p][3], n: l.length, title: `${vs.map(v => V[v[0]][0]).join(', ')}: ${many(l.length, 'show')}`,
      html: vs.slice(0, 5).map(([v, c]) => { const mine = l.filter(i => S[i][3] === v); return `<h4><a href="#venue-${V[v][1]}">${esc(V[v][0])}</a></h4><p>${esc(P[S[mine[0]][4]][1])}<br>${many(c, 'show')} in this view</p>${mine.slice(0, 5).map(i => `<p><strong>${mid(S[i][0])}</strong> ${esc(S[i][5])}</p>`).join('')}${mine.length > 5 ? `<p>and ${nf(mine.length - 5)} more</p>` : ''}`; }).join('') }; });
  const path = o.path ? list.filter(i => live(i) && S[i][4] >= 0).map(i => [P[S[i][4]][2], P[S[i][4]][3]]) : [];
  map.draw(spots, { path, fit: o.fit !== false });
  $('mapnote').textContent = o.note ?? (lost ? `${many(lost, 'show')} not on the map: no address` : '');
}

function bars(list, sel, act) {
  const c = new Map(); for (const i of list) if (live(i)) { const m = S[i][0].slice(0, 7); c.set(m, (c.get(m) || 0) + 1); }
  const top = Math.max(1, ...c.values());
  $('bars').innerHTML = months.map(m => { const n = c.get(m) || 0; return `<i class="${sel && m >= sel[0] && m <= sel[1] ? 'sel' : sel ? '' : 'on'}" style="height:${n ? Math.max(4, n / top * 100) : 0}%"></i>`; }).join('');
  page.count = m => c.get(m) || 0; page.act = act; page.month = sel ? months.indexOf(sel[0]) : months.length - 1;
  $('bars').setAttribute('aria-valuemax', months.length - 1); aria();
}
const aria = () => { const b = $('bars'); b.setAttribute('aria-valuenow', Math.max(0, page.month)); const m = months[Math.max(0, page.month)]; b.setAttribute('aria-valuetext', `${month(m)}, ${many(page.count(m), 'show')}`); };

const toggle = () => `<label class="check"><input type="checkbox" id="only"${bandsOnly ? ' checked' : ''}> Hide trivia, karaoke and other nights without a band</label>`;
const wire = redo => { const c = $('only'); if (c) c.onchange = () => { bandsOnly = c.checked; try { localStorage.bandsOnly = bandsOnly ? '1' : '0'; } catch {} redo(); $('only')?.focus(); }; };
const foot = `<footer class="note">Listings come from <a href="https://baltshowplace.tumblr.com" target="_blank" rel="noopener">Baltimore Showplace</a> monthly posts. They show what was announced, not proof that a show happened, and Showplace did not list everything. There are no listings from April 2020 to May 2021.</footer>`;
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const span = (a, b) => `dates-${a}${b !== a ? '-to-' + b : ''}`;

function dates(a, b, keep) {
  const all = between(a, b), list = wanted(all), on = list.filter(live), whole = a.slice(8) === '01' && b === lastDay(a.slice(0, 7));
  const title = a === b ? long(a) : whole ? month(a.slice(0, 7)) : `${mid(a)} to ${mid(b)}`;
  const vs = new Set(on.filter(i => S[i][3] >= 0).map(i => S[i][3])).size, week = add(today, 6);
  panel.innerHTML = `<h2>${title}</h2><p class="lead">${on.length ? `${many(on.length, 'show')} at ${many(vs, 'venue')}` : 'No shows listed'}${list.length - on.length ? `, plus ${list.length - on.length} called off or moved` : ''}</p>
  <div class="row"><button class="btn" id="prev" aria-label="Earlier">‹</button><input type="date" id="from" aria-label="From" value="${a}"><span>to</span><input type="date" id="to" aria-label="To" value="${b}"><button class="btn" id="next" aria-label="Later">›</button></div>
  <div class="row"><a class="btn" href="#${span(today, today)}">Today</a><a class="btn" href="#${span(today, week)}">Next 7 days</a><a class="btn" href="#${span(a.slice(0, 7) + '-01', lastDay(a.slice(0, 7)))}">Whole month</a><button class="btn" id="luck">Random night</button><button class="btn" id="play">Play the months</button></div>${toggle()}<div id="list"></div>${foot}`;
  listing($('list'), list); $('list').classList.toggle('one', a === b); onMap(list, { fit: !keep }); bars(wanted(S.keys().toArray?.() ?? [...S.keys()]), [a.slice(0, 7), b.slice(0, 7)], (m, n) => go(span(m + '-01', lastDay(n))));
  const pick = () => { const x = $('from').value, y = $('to').value; if (x && y && /^20/.test(x) && /^20/.test(y)) go(x <= y ? span(x, y) : span(y, x)); };
  $('from').onchange = () => { if ($('to').value < $('from').value || a === b) $('to').value = $('from').value; pick(); }; $('to').onchange = pick;
  const move = k => { if (whole) { const [y, m] = a.split('-').map(Number), d = iso(new Date(Date.UTC(y, m - 1 + k, 1, 12))).slice(0, 7); return go(span(d + '-01', lastDay(d))); } const n = Math.round((day(b) - day(a)) / 864e5) + 1; go(span(add(a, n * k), add(b, n * k))); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
  $('luck').onclick = () => { const past = lower(today), d = S[Math.floor(Math.random() * past)][0]; go(span(d, d)); };
  $('play').onclick = () => { let k = months.indexOf(a.slice(0, 7)); if (k < 0 || k >= months.length - 1) k = 0; map.map.setView([39.312, -76.617], 12.5, { animate: false });
    const btn = $('play'), h = panel.querySelector('h2'), lead = panel.querySelector('.lead'); $('list').replaceChildren(); let t;
    const tick = () => { const m = months[k], l = wanted(between(m + '-01', lastDay(m))), o = l.filter(live); if (o.length) { h.textContent = month(m); lead.textContent = many(o.length, 'show'); onMap(l, { fit: false, note: month(m) }); [...$('bars').children].forEach((e, j) => e.className = j === k ? 'sel' : ''); }
      if (k === months.length - 1) return end(); k++; t = setTimeout(tick, o.length ? 650 : 60); };
    const end = () => { stop(); const m = months[k]; go(span(m + '-01', lastDay(m))); };
    stop = () => { clearTimeout(t); stop = () => {}; }; btn.textContent = 'Stop here'; btn.onclick = end; tick(); };
  wire(() => dates(a, b, true));
}

function years(list) { const l = list.filter(live); if (!l.length) return ''; const a = S[l[0]][0], b = S[l.at(-1)][0], f = d => say(d, { month: 'long', year: 'numeric' }); return f(a) === f(b) ? f(a) : `${f(a)} to ${f(b)}`; }

function band(n) {
  const list = ofName[n], on = list.filter(live), past = on.filter(i => S[i][0] < today), next = list.filter(i => S[i][0] >= today), vs = tally(on.filter(i => S[i][3] >= 0), i => [S[i][3]]);
  const mates = tally(on, i => S[i][6].filter(c => c[0] !== n && !N[c[0]][2] && !overlaps(i, n, c)).map(c => c[0])).slice(0, 8), alike = N[n][3].filter(k => ofName[k].length), ev = N[n][2];
  panel.innerHTML = `<h2>${esc(N[n][0])}</h2><p class="lead">${ev ? 'Recurring event. ' : ''}${many(past.length, 'past show')}${on.length - past.length ? ` and ${on.length - past.length} coming up` : ''} at ${many(vs.length, 'venue')}, ${years(list)}</p>
  <div class="row">${on.filter(i => S[i][4] >= 0).length > 1 ? `<button class="btn" id="play">${ev ? 'Play the dates' : 'Play the tour history'}</button>` : ''}<button class="btn" id="flip">Show oldest first</button></div>
  ${alike.length ? `<h3>Is this the same act?</h3>${chips(alike.map(k => [k, ofName[k].length]), (k, c) => nameLink(k, c))}` : ''}
  ${vs.length ? `<h3>Where</h3>${chips(vs.slice(0, 8), (v, c) => `<a href="#venue-${V[v][1]}">${esc(V[v][0])}${c}</a>`)}${vs.length > 8 ? `<p class="note">and ${many(vs.length - 8, 'more venue', 'more venues')}</p>` : ''}` : ''}
  ${mates.length ? `<h3>Most often on the bill with</h3>${chips(mates, (k, c) => nameLink(k, c))}` : ''}
  <h3>${ev ? 'Every date listed' : 'Every show listed'}</h3><div id="list"></div><p class="note">Names are read from the listing text. Two acts with the same name end up on one page, and a name spelled another way can be on its own page.</p>${foot}`;
  let flip = true; const draw = () => { listing($('list'), flip ? [...list].reverse() : list, { me: n }); $('flip').textContent = flip ? 'Show oldest first' : 'Show newest first'; };
  draw(); $('flip').onclick = () => { flip = !flip; draw(); };
  onMap(list, { path: on.length <= 80 && !ev }); bars(list, null, jump);
  if ($('play')) $('play').onclick = () => { const run = on.filter(i => S[i][4] >= 0); let k = 0, t; flip = false; draw(); const btn = $('play');
    const end = () => { stop(); btn.textContent = ev ? 'Play the dates' : 'Play the tour history'; btn.onclick = again; $('mapnote').textContent = ''; map.glow(null); }, again = btn.onclick;
    const tick = () => { const i = run[k]; map.glow(spotKey(S[i][4]), true); $('mapnote').textContent = `${k + 1} of ${run.length}: ${mid(S[i][0])}, ${V[S[i][3]][0]}`; mark(page.reach(i)); if (++k >= run.length) return t = setTimeout(end, 2500); t = setTimeout(tick, run.length > 60 ? 500 : 1100); };
    stop = () => { clearTimeout(t); stop = () => {}; }; btn.textContent = 'Stop'; btn.onclick = end; tick(); };
}
const overlaps = (i, n, c) => { const m = S[i][6].find(x => x[0] === n); return m && c[1] < m[2] && c[2] > m[1]; };
const small = matchMedia('(max-width:679px)');
function mark(el) { panel.querySelectorAll('.show.now').forEach(e => e.classList.remove('now')); if (!el) return; el.classList.add('now'); if (!small.matches) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientHeight / 2; }
const jump = m => { const i = page.list.find(i => S[i][0].slice(0, 7) === m); if (i !== undefined) { const e = page.reach(i); e.scrollIntoView({ block: 'center' }); mark(e); } };

function venue(v, y, when, keep) {
  const all = ofVenue[v], list = wanted(all), on = list.filter(live), past = on.filter(i => S[i][0] < today).length, ys = [...new Set(all.map(i => S[i][0].slice(0, 4)))];
  y ??= ys.at(-1); const eras = [];
  for (const i of all) { const p = S[i][4], e = eras.at(-1); if (p < 0) continue; if (e && P[e.p][1] === P[p][1]) e.b = S[i][0]; else eras.push({ p, a: S[i][0], b: S[i][0] }); }
  const acts = tally(on, i => S[i][6].filter(c => !N[c[0]][2]).map(c => c[0])).filter(x => x[1] > 1).slice(0, 14), events = tally(on, i => S[i][6].filter(c => N[c[0]][2]).map(c => c[0])).filter(x => x[1] > 2).slice(0, 10);
  const per = new Map(); for (const i of on) if (S[i][0].startsWith(y)) per.set(S[i][0], (per.get(S[i][0]) || 0) + 1);
  const my = s => say(s, { month: 'short', year: 'numeric' });
  const cal = Array.from({ length: 12 }, (_, k) => { const m = `${y}-${String(k + 1).padStart(2, '0')}`, n = +lastDay(m).slice(8), first = day(m + '-01').getUTCDay(); let c = 0, h = '';
    for (let d = 1; d <= n; d++) { const id = `${m}-${String(d).padStart(2, '0')}`, q = per.get(id) || 0; c += q; h += q ? `<button data-w="${id}" class="${q > 2 ? 'c' : q > 1 ? 'b' : 'a'}" aria-pressed="${when === id}" aria-label="${mid(id)}, ${many(q, 'show')}"${d === 1 ? ` style="grid-column:${first + 1}"` : ''}>${d}</button>` : `<span${d === 1 ? ` style="grid-column:${first + 1}"` : ''}>${d}</span>`; }
    return `<div><button class="m" data-w="${m}" aria-pressed="${when === m}"${c ? '' : ' disabled'}>${say(m + '-01', { month: 'long' })}${c ? ` (${c})` : ''}</button><div class="grid">${h}</div></div>`; }).join('');
  const pickd = list.filter(i => S[i][0].startsWith(when || y));
  panel.innerHTML = `<h2>${esc(V[v][0])}</h2><p class="lead">${many(past, 'past show')}${on.length - past ? ` and ${on.length - past} coming up` : ''}, ${years(on) || 'none in this view'}</p>
  ${eras.length ? `<ul class="eras">${eras.map(e => `<li>${esc(P[e.p][1])}${eras.length > 1 ? ` <span>listed ${my(e.a) === my(e.b) ? my(e.a) : my(e.a) + ' to ' + my(e.b)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="note">Address not listed.</p>'}${toggle()}
  ${acts.length ? `<h3>Here most often</h3>${chips(acts, (k, c) => nameLink(k, c))}` : ''}${events.length && !bandsOnly ? `<h3>Regular nights</h3>${chips(events, (k, c) => nameLink(k, c))}` : ''}
  <h3 id="calhead">Past calendar</h3><div class="row">${ys.map(k => `<button class="btn" data-y="${k}" aria-pressed="${k === y}">${k}</button>`).join('')}</div><div class="cal">${cal}</div>
  <h3 id="picked">${when ? (when.length > 7 ? long(when) : month(when)) : y}: ${many(pickd.filter(live).length, 'show')}</h3>${when ? `<div class="row"><button class="btn" id="year">Show all of ${y}</button></div>` : ''}<div id="list"></div>${foot}`;
  listing($('list'), pickd, { venue: 1 }); if (!keep) onMap(list); bars(list, null, m => { if (page.count(m)) venue(v, m.slice(0, 4), m, 1); });
  const hold = f => { const at = panel.scrollTop, w = scrollY; f(); panel.scrollTop = at; if (small.matches) scrollTo(0, w); };
  panel.querySelectorAll('[data-y]').forEach(b => b.onclick = () => hold(() => { venue(v, b.dataset.y, null, 1); panel.querySelector(`[data-y="${b.dataset.y}"]`).focus({ preventScroll: true }); }));
  panel.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { venue(v, y, when === b.dataset.w ? null : b.dataset.w, 1); $('picked').scrollIntoView({ block: 'start' }); });
  if ($('year')) $('year').onclick = () => hold(() => venue(v, y, null, 1)); wire(() => hold(() => venue(v, y, when)));
}

const pref = { bands: 'n', venues: 'n', kind: 0 };
function index(kind) {
  const B = kind === 'bands', own = B ? ofName : ofVenue, ids = [...own.keys()].filter(k => own[k].length && (!B || N[k][2] === pref.kind)), nm = k => (B ? N : V)[k][0];
  const cnt = new Map(ids.map(k => [k, own[k].filter(live).length])), end = k => S[own[k].at(-1)][0];
  const sorts = { n: (a, b) => cnt.get(b) - cnt.get(a) || (plain(nm(a)) < plain(nm(b)) ? -1 : 1), r: (a, b) => end(b) < end(a) ? -1 : end(b) > end(a) ? 1 : cnt.get(b) - cnt.get(a), a: (a, b) => a - b };
  panel.innerHTML = `<h2>${B ? 'Bands' : 'Venues'}</h2><p class="lead">${B ? `${many(ids.length, pref.kind ? 'recurring event' : 'band or performer', pref.kind ? 'recurring events' : 'bands and performers')}, read from the listing text` : `${many(ids.length, 'venue')}. Pick one for its past calendar`}</p>
  <div class="row"><input type="text" id="narrow" placeholder="Narrow the list" aria-label="Narrow the list"><select id="sort" aria-label="Order"><option value="n">Most shows</option><option value="r">Most recent</option><option value="a">A to Z</option></select></div>
  ${B ? `<div class="row"><button class="btn" data-k="0" aria-pressed="${!pref.kind}">Bands and performers</button><button class="btn" data-k="1" aria-pressed="${!!pref.kind}">Recurring events</button></div>` : ''}
  <table class="list"><thead><tr><th>Name</th><th>Listed</th><th class="n">Shows</th></tr></thead><tbody id="rows"></tbody></table><button class="btn" id="more" style="margin-top:14px">Show more</button>${foot}`;
  $('sort').value = pref[kind]; let cap = 100;
  const draw = () => { const q = tight($('narrow').value), l = ids.filter(k => !q || tight(nm(k)).includes(q)).sort(sorts[pref[kind]]);
    $('rows').innerHTML = l.slice(0, cap).map(k => { const a = S[own[k][0]][0].slice(0, 4), b = end(k).slice(0, 4); return `<tr><td><a href="#${B ? 'band' : 'venue'}-${(B ? N : V)[k][1]}">${esc(nm(k))}</a></td><td>${a === b ? a : a + ' to ' + b}</td><td class="n">${nf(cnt.get(k))}</td></tr>`; }).join('') || '<tr><td colspan="3">Nothing matches.</td></tr>'; $('more').hidden = l.length <= cap; };
  draw(); $('narrow').oninput = () => { cap = 100; draw(); }; $('sort').onchange = e => { pref[kind] = e.target.value; cap = 100; draw(); }; $('more').onclick = () => { cap += 300; draw(); };
  panel.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { pref.kind = +b.dataset.k; index(kind); });
  const all = [...S.keys()]; onMap(all, { note: 'Every venue with a listed address, 2019 on' }); bars(all, null, m => go(span(m + '-01', lastDay(m)))); page.list = [];
}

function find(q) {
  const w = plain(q).split(/\s+/).filter(Boolean), list = [...S.keys()].filter(i => { const t = plain(S[i][5] + ' ' + (S[i][3] >= 0 ? V[S[i][3]][0] + ' ' + S[i][10] : '')); return w.every(x => t.includes(x)); }).reverse();
  panel.innerHTML = `<h2>“${esc(q)}”</h2><p class="lead">${many(list.filter(live).length, 'listing')} with ${w.length > 1 ? 'these words' : 'this word'}</p><div id="list"></div>${foot}`; listing($('list'), list); onMap(list); bars(list, null, jump);
}

function route() {
  stop(); $('q').value = ''; let h = location.hash.slice(1); page = { list: [] }; let tab = 'dates', m;
  if (h.startsWith('band-') && (m = N.findIndex(n => n[1] === h.slice(5))) >= 0) { tab = 'bands'; band(m); document.title = N[m][0] + ' in Baltimore'; }
  else if (h.startsWith('venue-') && (m = V.findIndex(n => n[1] === h.slice(6))) >= 0) { tab = 'venues'; venue(m); document.title = V[m][0] + ' past calendar'; }
  else if (h === 'bands' || h === 'venues') { tab = h; index(h); document.title = 'Baltimore show explorer'; }
  else { m = h.match(/^dates-(\d{4}-\d\d-\d\d)(?:-to-(\d{4}-\d\d-\d\d))?$/); if (m && [m[1], m[2] || m[1]].some(d => isNaN(day(d)) || iso(day(d)) !== d)) m = null;
    let a = m ? m[1] : today, b = m ? m[2] || a : add(today, 6); if (!m && !between(a, b).length) { b = lastDay(S.at(-1)[0].slice(0, 7)); a = b.slice(0, 7) + '-01'; } dates(a, b); document.title = 'Baltimore show explorer'; }
  for (const t of ['dates', 'bands', 'venues']) { const e = $('tab-' + t); t === tab ? e.setAttribute('aria-current', 'page') : e.removeAttribute('aria-current'); }
  panel.scrollTop = 0; if (small.matches) scrollTo(0, 0);
}

function near(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; }
function finder() {
  const q = $('q'), box = $('hits'), tn = N.map(n => tight(n[0])), tv = V.map(v => tight(v[0])); let at = -1;
  const shut = () => { box.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); at = -1; };
  const draw = () => { const t = tight(q.value); if (!t) return shut();
    const rank = (names, own) => { const o = []; names.forEach((n, k) => { if (!own[k].length) return; const j = n.indexOf(t); if (j >= 0) o.push([k, (n === t ? 1e6 : j === 0 ? 1e4 : 0) + own[k].length]); }); return o.sort((a, b) => b[1] - a[1]); };
    let bs = rank(tn, ofName), vs = rank(tv, ofVenue).slice(0, 5);
    if (bs.length < 3 && !vs.length && t.length > 4) tn.forEach((n, k) => { if (ofName[k].length && !bs.some(b => b[0] === k) && near(n, t) <= 2) bs.push([k, 0]); });
    const rows = [...vs.map(([k, r]) => [`#venue-${V[k][1]}`, V[k][0], `venue, ${nf(ofVenue[k].length)}`, r]), ...bs.slice(0, 9).map(([k, r]) => [`#band-${N[k][1]}`, N[k][0], `${N[k][2] ? 'event, ' : ''}${nf(ofName[k].length)}`, r])].sort((a, b) => b[3] - a[3]);
    box.innerHTML = rows.map((r, i) => `<a role="option" id="hit${i}" href="${r[0]}">${esc(r[1])}<small>${r[2]}</small></a>`).join('') + `<a role="option" id="hit${rows.length}" href="#" data-find>All listings with “${esc(q.value.trim())}”</a>`;
    box.hidden = false; at = -1; q.setAttribute('aria-expanded', 'true'); };
  q.oninput = q.onfocus = draw;
  const pick = a => { const text = q.value.trim(); shut(); q.blur(); if ('find' in a.dataset) { stop(); page = { list: [] }; find(text); panel.scrollTop = 0; } else { q.value = ''; go(a.getAttribute('href').slice(1)); } };
  box.onclick = e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); pick(a); } };
  q.onkeydown = e => { const l = [...box.querySelectorAll('a')]; if (e.key === 'Escape') return shut(); if (!l.length || box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l.forEach((a, i) => a.setAttribute('aria-selected', i === at)); l[at].scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', l[at].id); }
    if (e.key === 'Enter') { e.preventDefault(); pick(l[Math.max(0, at)]); } };
  document.addEventListener('pointerdown', e => { if (!$('finder').contains(e.target)) shut(); });
}

function timeline() {
  const el = $('bars'), tip = $('tip'); let from = null;
  const hit = e => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(months.length - 1, Math.floor((e.clientX - r.left) / r.width * months.length))); };
  const over = (k, j = k) => { const [a, b] = [Math.min(k, j), Math.max(k, j)]; let n = 0; for (let i = a; i <= b; i++) n += page.count(months[i]); tip.textContent = `${month(months[a])}${a < b ? ' to ' + month(months[b]) : ''}: ${many(n, 'show')}`; tip.hidden = false; const w = $('time').clientWidth, x = el.offsetLeft + (k + .5) / months.length * el.clientWidth; tip.style.left = Math.max(4, Math.min(w - tip.offsetWidth - 4, x - tip.offsetWidth / 2)) + 'px'; };
  el.onpointerdown = e => { from = hit(e); try { el.setPointerCapture(e.pointerId); } catch {} over(from); };
  el.onpointermove = e => { const k = hit(e); over(k, from ?? k); if (from !== null && page.act.length > 1) [...el.children].forEach((b, i) => b.classList.toggle('sel', i >= Math.min(k, from) && i <= Math.max(k, from))); };
  el.onpointerup = e => { if (from === null) return; const k = hit(e), a = Math.min(k, from), b = Math.max(k, from); from = null; stop(); page.act(months[page.act.length > 1 ? a : k], months[b]); };
  el.onpointercancel = () => { from = null; tip.hidden = true; }; el.onpointerleave = () => { if (from === null) tip.hidden = true; }; el.onblur = () => tip.hidden = true;
  el.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12 }[e.key]; if (d) { e.preventDefault(); page.month = Math.max(0, Math.min(months.length - 1, page.month + d)); aria(); over(page.month); } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const m = months[page.month]; page.act(m, m); } };
  const y = tally(months, m => [m.slice(0, 4)]).sort((a, b) => a[0] - b[0]); $('years').innerHTML = y.map(([k, n]) => `<span style="flex:${n}">${k}</span>`).join('');
}

async function get(name, tick) { const r = await fetch(name); if (!r.ok) throw Error(name); if (!r.body) return r.json(); const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); tick(value.length); } return JSON.parse(await new Blob(parts).text()); }
(async () => {
  let got = 0; const tick = n => { got += n; const l = $('load'); if (l) l.textContent = `Loading the listings: ${(got / 1e6).toFixed(1)} MB read`; };
  try {
    map = new ShowMap($('map'));
    const streets = get('basemap.json', () => {});
    streets.catch(() => {});
    [S, N, V, P, U] = await Promise.all(['shows', 'names', 'venues', 'places', 'posts'].map(n => get(n + '.json', tick)));
    ofName = N.map(() => []); ofVenue = V.map(() => []); S.forEach((s, i) => { for (const c of s[6]) ofName[c[0]].push(i); if (s[3] >= 0) ofVenue[s[3]].push(i); });
    months = []; for (let m = S[0][0].slice(0, 7), e = S.at(-1)[0].slice(0, 7); m <= e; m = add(lastDay(m), 1).slice(0, 7)) months.push(m);
    timeline(); finder(); addEventListener('hashchange', route); route();
    panel.addEventListener('pointerover', e => { const a = e.target.closest?.('.show'); const p = a ? S[a.dataset.i][4] : -1; if (e.pointerType === 'mouse' && !$('play')?.textContent.startsWith('Stop')) map.glow(p >= 0 ? spotKey(p) : null); });
    const spots = P.map((p, k) => [p[2], p[3], 0]); for (const s of S) if (s[4] >= 0) spots[s[4]][2]++;
    streets.then(rows => map.streets(rows, (la, lo) => { let w = 0; for (const s of spots) { const d = Math.hypot(la - s[0], (lo - s[1]) * .77); if (d < .008) w += Math.log2(2 + s[2]) * (1 - d / .008); } return w; }), () => { $('mapnote').textContent = 'The street map did not load. Reload to try again.'; });
  } catch (e) { console.error(e); panel.innerHTML = '<h2>The listings did not load</h2><p>Reload the page to try again.</p>'; }
})();
}

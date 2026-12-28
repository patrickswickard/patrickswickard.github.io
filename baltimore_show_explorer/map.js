// The street map: real streets drawn from basemap.json, so the page needs no outside map service.
{
const TAU = Math.PI * 2, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const world = (lat, lon) => { const s = Math.sin(lat * Math.PI / 180); return [(lon / 360 + .5) * 256, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256]; };
const css = n => { const e = document.createElement('i'); e.style.color = `var(${n})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const open = r => { let x = 0, y = 0; const o = new Float64Array(r.length); for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; const p = world(y / 1e5, x / 1e5); o[i] = p[0]; o[i + 1] = p[1]; } return o; };
const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };

window.ShowMap = class {
  constructor(el) {
    this.map = L.map(el, { minZoom: 10, maxZoom: 18, zoomSnap: .5, maxBounds: [[39.0, -77.0], [39.65, -76.2]], zoomAnimation: !still, fadeAnimation: false }).setView([39.312, -76.617], 13);
    this.map.attributionControl.setPrefix('').addAttribution('Listings: <a href="https://baltshowplace.tumblr.com">Baltimore Showplace</a>').addAttribution('Map: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>, <a href="https://overturemaps.org">Overture</a>');
    this.map.zoomControl.setPosition('topright');
    this.route = L.layerGroup().addTo(this.map); this.pins = L.layerGroup().addTo(this.map); this.at = new Map();
    new ResizeObserver(() => this.map.invalidateSize({ animate: false })).observe(el);
  }
  streets(rows, busy) {
    const shapes = [], names = [];
    for (const [k, n, ...rings] of rows) {
      if (k === 'name' || k === 'town') { const [x, y] = world(rings[0][1] / 1e5, rings[0][0] / 1e5); names.push({ n, x, y, w: busy(rings[0][1] / 1e5, rings[0][0] / 1e5) }); continue; }
      const ps = rings.map(open); shapes.push({ k, n, ps, b: box(ps[0]) });
    }
    names.sort((a, b) => b.w - a.w);
    const order = ['park', 'water', 5, 4, 3, 2, 1], by = order.map(k => shapes.filter(s => s.k === k)), roads = shapes.filter(s => s.k > 1 && s.n && s.k < 6).sort((a, b) => a.k - b.k);
    let ink, cache = {};
    const colours = () => { ink = Object.fromEntries(['land', 'water', 'park', 'road', 'road2', 'maptext'].map(n => [n, css('--' + n)])); };
    colours();
    const pen = document.createElement('canvas').getContext('2d');
    const labels = z => {                                            // worked out once per zoom for the whole map, so tiles agree at their edges
      if (cache[z]) return cache[z];
      const s = 2 ** z, out = [], cells = new Map();
      const put = (x, y, w, h) => { const c = 64, ks = [];
        for (let i = Math.floor((x - w) / c); i <= (x + w) / c; i++) for (let j = Math.floor((y - h) / c); j <= (y + h) / c; j++) ks.push(i + ',' + j);
        for (const k of ks) for (const o of cells.get(k) || []) if (Math.abs(o.x - x) < o.w + w && Math.abs(o.y - y) < o.h + h) return false;
        const me = { x, y, w, h }; for (const k of ks) (cells.get(k) || cells.set(k, []).get(k)).push(me); return true; };
      if (z >= 12) { pen.font = '700 14px "Familjen Grotesk",sans-serif';
        for (const n of names) { if (!n.w && z < 15) continue; const w = pen.measureText(n.n).width / 2; if (put(n.x * s, n.y * s, w + 14, 16)) out.push({ t: n.n, x: n.x * s, y: n.y * s, w, a: 0, big: 1 }); } }
      if (z >= 15) { pen.font = '13px "Familjen Grotesk",sans-serif';
        for (const r of roads) { if (r.k === 5 && z < 16) continue; const p = r.ps[0], w = pen.measureText(r.n).width / 2; let len = 0; const seg = [];
          for (let i = 2; i < p.length; i += 2) { const d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) * s; seg.push(d); len += d; }
          for (let at = Math.min(len / 2, 240); at < len; at += 700) { let i = 0, d = at; while (i < seg.length && d > seg[i]) d -= seg[i++]; if (i >= seg.length || seg[i] < w * 1.4) continue;
            const f = d / seg[i], x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * i + 2], y1 = p[2 * i + 3], x = (x0 + (x1 - x0) * f) * s, y = (y0 + (y1 - y0) * f) * s;
            let a = Math.atan2(y1 - y0, x1 - x0); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
            if (put(x, y, Math.abs(Math.cos(a)) * w + 9, Math.abs(Math.sin(a)) * w + 9)) out.push({ t: r.n, x, y, w, a }); } } }
      return cache[z] = out;
    };
    const Tiles = L.GridLayer.extend({ createTile(c) {
      const t = document.createElement('canvas'), q = Math.min(devicePixelRatio || 1, 2), g = t.getContext('2d'), s = 2 ** c.z, X = c.x * 256, Y = c.y * 256;
      t.width = t.height = 256 * q; g.scale(q, q); g.fillStyle = ink.land; g.fillRect(0, 0, 256, 256); g.lineCap = g.lineJoin = 'round';
      const m = 8 / s, a = X / s - m, b = Y / s - m, d = (X + 256) / s + m, e = (Y + 256) / s + m;
      const wide = { 5: c.z < 13 ? 0 : [.8, 1.8, 3.5, 7, 11, 16][c.z - 13], 4: c.z < 12 ? 0 : [1, 1.6, 3, 5, 9, 13, 18][c.z - 12], 3: 1.1 + Math.max(0, c.z - 11) * 1.6, 2: 1.6 + Math.max(0, c.z - 11) * 1.9, 1: 2.4 + Math.max(0, c.z - 11) * 1.9 };
      const path = o => { for (const p of o.ps) { g.moveTo(p[0] * s - X, p[1] * s - Y); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * s - X, p[i + 1] * s - Y); } };
      const seen = by.map(l => l.filter(o => o.b[0] < d && o.b[2] > a && o.b[1] < e && o.b[3] > b));
      seen.slice(0, 2).forEach((l, i) => { g.fillStyle = ink[order[i]]; for (const o of l) { g.beginPath(); path(o); g.fill('evenodd'); } });
      for (const edge of [1, 0]) seen.forEach((l, i) => { if (i < 2) return; const w = wide[order[i]]; if (!w || edge && w < 3) return;
        g.strokeStyle = edge || w < 3 && order[i] < 4 ? ink.road2 : w < 3 ? (c.z < 14 ? ink.road : ink.road2) : ink.road; g.lineWidth = w + (edge ? 1.6 : 0); g.beginPath(); l.forEach(path); g.stroke(); });
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = ink.land; g.fillStyle = ink.maptext; g.lineWidth = 4;
      for (const l of labels(c.z)) { const x = l.x - X, y = l.y - Y; if (x < -l.w - 9 || y < -l.w - 9 || x > 265 + l.w || y > 265 + l.w) continue;
        g.save(); g.translate(x, y); g.rotate(l.a); g.font = l.big ? '700 14px "Familjen Grotesk",sans-serif' : '13px "Familjen Grotesk",sans-serif'; g.strokeText(l.t, 0, 0); g.fillText(l.t, 0, 0); g.restore(); }
      return t; } });
    const layer = new Tiles({ keepBuffer: 3, minZoom: 10, maxZoom: 18 }).addTo(this.map);
    const again = () => { colours(); cache = {}; layer.redraw(); };
    new MutationObserver(again).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme:dark)').addEventListener('change', again);
    document.fonts?.load('700 14px "Familjen Grotesk"').then(again, () => {});
  }
  // spots: [{lat, lon, n, title, html}] keyed by position. path: positions in the order played.
  draw(spots, { path = [], fit = true, numbers = true } = {}) {
    this.map.closePopup(); this.pins.clearLayers(); this.route.clearLayers(); this.at.clear();
    const top = Math.max(1, ...spots.map(s => s.n));
    for (const s of spots) {
      const r = Math.round(Math.min(58, 18 + 40 * Math.sqrt(s.n / Math.max(top, 12)))), hit = Math.max(r, 30);
      const m = L.marker([s.lat, s.lon], { title: s.title, alt: s.title, zIndexOffset: -Math.min(s.n, 4000), icon: L.divIcon({ className: 'pin', iconSize: [hit, hit], html: `<b style="width:${r}px;height:${r}px">${numbers && r > 20 && s.n > 1 ? s.n : ''}</b>` }) });
      m.bindPopup(s.html, { maxWidth: 280, autoPanPadding: [20, 20] }).addTo(this.pins); this.at.set(s.key, m);
    }
    if (path.length > 1) L.polyline(path, { color: css('--dot'), weight: 2, opacity: .45, interactive: false }).addTo(this.route);
    if (fit && spots.length) this.map.fitBounds(L.latLngBounds(spots.filter(s => s.lat > 39.2 && s.lat < 39.42).concat(spots.length < 3 ? spots : []).map(s => [s.lat, s.lon]).concat(spots.length && !spots.some(s => s.lat > 39.2 && s.lat < 39.42) ? spots.map(s => [s.lat, s.lon]) : [])), { paddingTopLeft: [40, 40], paddingBottomRight: [70, 60], maxZoom: 15, animate: false });
  }
  glow(key, pan) { for (const [k, m] of this.at) m._icon?.classList.toggle('now', k === key); const m = this.at.get(key); if (m && pan && !this.map.getBounds().pad(-.1).contains(m.getLatLng())) this.map.panTo(m.getLatLng(), { animate: !still }); }
};
}

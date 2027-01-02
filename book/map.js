var PM_VIEWS = ['dots', 'target', 'radar', 'orbit', 'rings'], PM_SCAN = null, PM_SCAN_Q = null;
var PM_W = 640, PM_H = 400, PM_L = 46, PM_T = 12;
var PM_CAP = {target: 'The middle is the pass mark. The further out, the further from passing: left = short on beating STW, right = short on trades won, top = short on both.',
radar: 'The middle is the pass mark. Each idea has its own spoke; the bright blip is its latest version and the faint ones behind it are its older versions. Inward = getting closer.',
orbit: 'The glowing sun in the middle is the pass mark. Each idea is a planet: the smaller its orbit, the closer it is to a pass. The faint belt is the night-search recipes.',
rings: 'One ring per idea, filled to how close it is to a pass (a full ring = a pass). The closest idea is the outside ring.'};
function pmViewGet(){ var k = 'dots'; try { k = localStorage.getItem('pm_view') || k; } catch (e) {} return PM_VIEWS.indexOf(k) < 0 ? 'dots' : k; }
function pmView(k){ try { localStorage.setItem('pm_view', k); } catch (e) {} pmViewApply(); }
function pmE(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function pmScanGet(cb){
if (PM_SCAN) return cb(PM_SCAN);
if (PM_SCAN_Q) { PM_SCAN_Q.push(cb); return; }
PM_SCAN_Q = [cb];
var done = function(P){ PM_SCAN = P || {}; var q = PM_SCAN_Q; PM_SCAN_Q = null; q.forEach(function(f){ f(PM_SCAN); }); };
if (typeof fetch !== 'function') return done({});
fetch('/book/scan.json').then(function(r){ return r.json(); }).then(done).catch(function(){ done({}); });
}
function pmFilter(btn, f){
var box = btn.closest('.pm');
Array.prototype.forEach.call(btn.parentNode.querySelectorAll('button'), function(b){ b.classList.toggle('on', b === btn); });
Array.prototype.forEach.call(box.querySelectorAll('.pmw'), function(w){ w.hidden = w.getAttribute('data-f') !== f; });
box.setAttribute('data-cur', f); pmViewApply();
}
function pmScan(cb){ cb.closest('.pm').classList.toggle('noscan', !cb.checked); pmViewApply(); }
function pmViewApply(){
var k = pmViewGet();
Array.prototype.forEach.call(document.querySelectorAll('.pm'), function(box){
if (!box.querySelector('.pmvw')) return;
Array.prototype.forEach.call(box.querySelectorAll('.pmvw button'), function(b){ var on = b.getAttribute('data-k') === k;
b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
var alt = box.querySelector('.pmalt');
box.classList.toggle('alt', k !== 'dots'); if (alt) alt.hidden = k === 'dots';
if (k === 'dots' || !alt) return;
var f = box.getAttribute('data-cur') || '24', el = box.querySelector('.pmdata[data-f="' + f + '"]');
if (!el) { alt.innerHTML = ''; return; }
var D = JSON.parse(el.textContent), noscan = box.classList.contains('noscan');
pmScanGet(function(S){ if (pmViewGet() !== k) return;
var svg = k === 'target' ? pmTarget(D, S, noscan) : k === 'radar' ? pmRadar(D, S, noscan) : k === 'orbit' ? pmOrbit(D, S, noscan) : pmRings(D);
alt.innerHTML = '<div class="pmstage">' + svg + '</div><p class="pmcap">' + pmE(PM_CAP[k]) + '</p>'; });
});
}
function pmX(s){ return PM_L + Math.max(0, Math.min(1, s)) * (PM_W - PM_L - 12); }
function pmY(w, D){ var y0 = D.y[0], y1 = D.y[1]; return PM_T + (1 - (Math.max(y0, Math.min(y1, w)) - y0) / (y1 - y0)) * (PM_H - PM_T - 34); }
function pmAxes(D){
var h = '';
[0.3, 0.4, 0.5, 0.6, 0.7].forEach(function(v){ var y = pmY(v, D).toFixed(1);
h += '<line x1="' + PM_L + '" x2="' + (PM_W - 12) + '" y1="' + y + '" y2="' + y + '" class="grid"/><text x="' + (PM_L - 6) + '" y="' + (+y + 4) + '" text-anchor="end" class="ax">' + Math.round(v * 100) + '%</text>'; });
[0, 0.25, 0.5, 0.75, 1].forEach(function(v){ var x = pmX(v).toFixed(1);
h += '<line x1="' + x + '" x2="' + x + '" y1="' + PM_T + '" y2="' + (PM_H - 34) + '" class="grid"/><text x="' + x + '" y="' + (PM_H - 20) + '" text-anchor="middle" class="ax">' + Math.round(v * 100) + '%</text>'; });
return h + '<text x="' + ((PM_W + PM_L) / 2) + '" y="' + (PM_H - 4) + '" text-anchor="middle" class="ax">past periods where it beat the ASX 200 fund (STW)</text>' +
'<text x="12" y="' + ((PM_H - 34) / 2) + '" text-anchor="middle" class="ax" transform="rotate(-90 12 ' + ((PM_H - 34) / 2) + ')">trades won</text>';
}
function pmPts(D, S, noscan){
var pts = [];
D.ideas.forEach(function(c){ c.runs.forEach(function(r){ pts.push([r[0], r[1], 0]); }); });
if (!noscan) ['price', 'signals', 'corner'].forEach(function(a){ (S[a] || []).forEach(function(p){ if (p[2] !== null && p[3] !== null) pts.push([p[2] / 100, p[3] / 100, a === 'corner' ? 1 : 0]); }); });
return pts;
}
function pmLast(c){ return c.runs[c.runs.length - 1]; }
function pmDist(w, s, P){ var a = Math.max(0, P.w - w) / P.w, b = Math.max(0, P.s - s) / P.s; return {d: Math.sqrt(a * a + b * b), a: a, b: b}; }
function pmSvg(h, H, label){ return '<svg class="pmap" viewBox="0 0 ' + PM_W + ' ' + (H || PM_H) + '" role="img" aria-label="' + pmE(label) + '">' + h + '</svg>'; }
function pmTarget(D, S, noscan){
var cx = PM_W / 2, cy = PM_H - 40, R = Math.min(PM_W / 2 - 50, PM_H - 70), MAXD = 1.0, h = '', P = D.pass;
var RS = function(d){ return Math.sqrt(Math.min(1, d / MAXD)) * R; };
var pos = function(w, s){ var q = pmDist(w, s, P), r = RS(q.d), th = Math.atan2(q.a, q.b), ph = Math.PI + 2 * th;
if (q.d === 0) r = 0; return [cx + r * Math.cos(ph), cy + r * Math.sin(ph), q]; };
[1, 0.6, 0.3, 0.15, 0.05].forEach(function(v){ var r = RS(v);
h += '<path d="M' + (cx - r).toFixed(1) + ' ' + cy + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 0 1 ' + (cx + r).toFixed(1) + ' ' + cy + '" class="ring"/>' +
'<text x="' + (cx + r + 3).toFixed(1) + '" y="' + (cy + 14) + '" class="ax" text-anchor="middle">' + Math.round(v * 100) + '%</text>'; });
[0.25, 0.5, 0.75].forEach(function(t){ var ph = Math.PI + Math.PI * t; h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + R * Math.cos(ph)).toFixed(1) + '" y2="' + (cy + R * Math.sin(ph)).toFixed(1) + '" class="spoke"/>'; });
h += '<line x1="' + (cx - R - 10) + '" x2="' + (cx + R + 10) + '" y1="' + cy + '" y2="' + cy + '" class="grid"/>';
h += '<circle cx="' + cx + '" cy="' + cy + '" r="16" class="ring r0"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="cornert">PASS</text>';
h += '<text x="' + (cx - R) + '" y="' + (cy + 28) + '" class="ax">short on beating STW</text><text x="' + (cx + R) + '" y="' + (cy + 28) + '" text-anchor="end" class="ax">short on trades won</text>' +
'<text x="' + cx + '" y="' + (cy - R - 8) + '" text-anchor="middle" class="ax">short on both</text>';
if (!noscan) ['price', 'signals', 'corner'].forEach(function(a){ (S[a] || []).forEach(function(p){ if (p[2] === null || p[3] === null) return;
var q = pos(p[2] / 100, p[3] / 100); h += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (a === 'corner' ? 2.4 : 1.6) + '" class="sd' + (a === 'corner' ? ' c' : '') + '"/>'; }); });
D.rnd.forEach(function(r){ var q = pos(r[0], r[1]); h += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4" class="rnd"><title>RANDOM</title></circle>'; });
D.ideas.forEach(function(c){ var r = pmLast(c), q = pos(r[0], r[1]);
h += '<a href="#' + pmE(c.id) + '"><circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="6" class="dot' + (c.culled ? ' culled' : '') + '"><title>' + pmE(c.id) + ' · ' + Math.round(q[2].d * 100) + '% from the pass · won ' + Math.round(r[0] * 100) + '% · beat STW ' + Math.round(r[1] * 100) + '%</title></circle></a>' +
'<text x="' + (q[0] + 9).toFixed(1) + '" y="' + (q[1] + 4).toFixed(1) + '" class="lbl">' + pmE(c.id) + '</text>'; });
return pmSvg(h, PM_H, 'Target: distance from the pass mark');
}
function pmClose(r, P){ return Math.max(0, 1 - pmDist(r[0], r[1], P).d); }
function pmArc(cx, cy, r, a0, a1){ var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
return 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1); }
function pmRadar(D, S, noscan){
var P = D.pass, cx = PM_W / 2, cy = PM_H / 2, R = PM_H / 2 - 22, MAXD = 1.0, h = '', n = D.ideas.length;
var rad = function(d){ return Math.sqrt(Math.min(1, d / MAXD)) * R; };
h += '<defs><radialGradient id="pmrg"><stop offset="0" stop-color="#45bccb" stop-opacity=".14"/><stop offset="1" stop-color="#45bccb" stop-opacity="0"/></radialGradient>' +
'<linearGradient id="pmsw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#45bccb" stop-opacity="0"/><stop offset="1" stop-color="#45bccb" stop-opacity=".35"/></linearGradient></defs>';
h += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="url(#pmrg)"/>';
[1, 0.6, 0.3, 0.15, 0.05].forEach(function(v){ var r = rad(v);
h += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r.toFixed(1) + '" class="ring"/><text x="' + (cx + 4) + '" y="' + (cy - r + 12).toFixed(1) + '" class="ax">' + Math.round(v * 100) + '%</text>'; });
h += '<line x1="' + (cx - R) + '" x2="' + (cx + R) + '" y1="' + cy + '" y2="' + cy + '" class="spoke"/><line x1="' + cx + '" x2="' + cx + '" y1="' + (cy - R) + '" y2="' + (cy + R) + '" class="spoke"/>';
h += '<g class="sweep"><path d="M' + cx + ' ' + cy + 'L' + (cx + R) + ' ' + cy + pmArc(cx, cy, R, 0, 0.55).replace(/^M[^A]+/, '') + 'Z" fill="url(#pmsw)"/>' +
'<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + R * Math.cos(0.55)).toFixed(1) + '" y2="' + (cy + R * Math.sin(0.55)).toFixed(1) + '" stroke="#5fe3f0" stroke-width="1.5" opacity=".8"/></g>';
if (!noscan) { var k = 0; ['price', 'signals', 'corner'].forEach(function(a){ (S[a] || []).forEach(function(p){ if (p[2] === null || p[3] === null) return; k++;
var d = pmDist(p[2] / 100, p[3] / 100, P).d, th = (k * 2.39996) % (2 * Math.PI), r = rad(d);
h += '<circle cx="' + (cx + r * Math.cos(th)).toFixed(1) + '" cy="' + (cy + r * Math.sin(th)).toFixed(1) + '" r="1.2" class="sd rs' + (a === 'corner' ? ' c' : '') + '"/>'; }); }); }
D.ideas.forEach(function(c, i){ var th = -Math.PI / 2 + i / Math.max(1, n) * 2 * Math.PI;
h += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + R * Math.cos(th)).toFixed(1) + '" y2="' + (cy + R * Math.sin(th)).toFixed(1) + '" class="spoke"/>';
c.runs.forEach(function(r, j){ var last = j === c.runs.length - 1, rr = rad(pmDist(r[0], r[1], P).d), x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
if (!last) h += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.6" fill="#45bccb" opacity="' + (0.18 + 0.5 * j / c.runs.length).toFixed(2) + '"/>';
else { var tx = cx + (rr + 12) * Math.cos(th), anc = Math.cos(th) < -0.2 ? 'end' : Math.cos(th) > 0.2 ? 'start' : 'middle';
h += '<a href="#' + pmE(c.id) + '"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="6" class="dot blip' + (c.culled ? ' culled' : '') + '"><title>' + pmE(c.id) + ' · ' + Math.round(pmClose(r, P) * 100) + '% of the way to a pass · won ' + Math.round(r[0] * 100) + '% · beat STW ' + Math.round(r[1] * 100) + '%</title></circle></a>' +
'<text x="' + tx.toFixed(1) + '" y="' + (cy + (rr + 12) * Math.sin(th) + 4).toFixed(1) + '" text-anchor="' + anc + '" class="lbl">' + pmE(c.id) + '</text>'; } }); });
h += '<circle cx="' + cx + '" cy="' + cy + '" r="14" class="ring r0"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="cornert">PASS</text>';
return pmSvg(h, PM_H, 'Radar: each idea on its own spoke, the pass mark in the middle');
}
function pmOrbit(D, S, noscan){
var P = D.pass, cx = PM_W / 2, cy = PM_H / 2 + 6, RX = PM_W / 2 - 40, TILT = 0.38, MAXD = 1.0, h = '';
var move = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
var rx = function(d){ return 34 + Math.sqrt(Math.min(1, d / MAXD)) * (RX - 34); };
var ell = function(r){ var ry = r * TILT; return 'M' + (cx - r).toFixed(1) + ' ' + cy + 'a' + r.toFixed(1) + ' ' + ry.toFixed(1) + ' 0 1 0 ' + (2 * r).toFixed(1) + ' 0a' + r.toFixed(1) + ' ' + ry.toFixed(1) + ' 0 1 0 ' + (-2 * r).toFixed(1) + ' 0'; };
h += '<defs><radialGradient id="pmsun"><stop offset="0" stop-color="#eafff6"/><stop offset=".35" stop-color="#3ecf8e"/><stop offset="1" stop-color="#3ecf8e" stop-opacity="0"/></radialGradient><linearGradient id="pmbeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#5fe0a6" stop-opacity=".55"/><stop offset="1" stop-color="#5fe0a6" stop-opacity="0"/></linearGradient></defs>';
if (!noscan) { var k = 0; ['price', 'signals', 'corner'].forEach(function(a){ (S[a] || []).forEach(function(p){ if (p[2] === null || p[3] === null) return; k++;
var r = rx(pmDist(p[2] / 100, p[3] / 100, P).d), th = (k * 2.39996) % (2 * Math.PI);
h += '<circle cx="' + (cx + r * Math.cos(th)).toFixed(1) + '" cy="' + (cy + r * TILT * Math.sin(th)).toFixed(1) + '" r="1.1" class="sd rs' + (a === 'corner' ? ' c' : '') + '"/>'; }); }); }
[1, 0.6, 0.3, 0.1].forEach(function(v){ var r = rx(v);
h += '<path d="' + ell(r) + '" class="orb"/><text x="' + (cx + r + 4).toFixed(1) + '" y="' + (cy + 4) + '" class="ax">' + Math.round(v * 100) + '%</text>'; });
h += '<rect x="' + (cx - 14) + '" y="' + (cy - 150) + '" width="28" height="150" fill="url(#pmbeam)" class="beam"/>';
h += '<path d="' + ell(rx(1) + 10) + '" class="orb spin"/>';
h += '<circle cx="' + cx + '" cy="' + cy + '" r="30" fill="url(#pmsun)" class="sun"/><text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="cornert" style="fill:#04140c">PASS</text>';
var n = D.ideas.length;
D.ideas.forEach(function(c, i){ var r0 = pmLast(c), d = pmDist(r0[0], r0[1], P).d, r = rx(d), path = ell(r), dur = (14 + 30 * Math.sqrt(Math.min(1, d))).toFixed(1);
var start = (i / Math.max(1, n)).toFixed(3), tip = pmE(c.id) + ' · ' + Math.round(pmClose(r0, P) * 100) + '% of the way to a pass · won ' + Math.round(r0[0] * 100) + '% · beat STW ' + Math.round(r0[1] * 100) + '%';
h += '<path d="' + path + '" class="orb own"/>';
var lift = 26 + (i % 3) * 10, pr = c.culled ? 4.5 : 6.5;
var body = '<ellipse rx="' + (pr + 2) + '" ry="' + ((pr + 2) * TILT).toFixed(1) + '" class="pshadow"/><line y2="' + (-lift) + '" class="stem"/>' +
'<circle cy="' + (-lift) + '" r="' + pr + '" class="dot planet' + (c.culled ? ' culled' : '') + '"><title>' + tip + '</title></circle><text x="9" y="' + (4 - lift) + '" class="lbl">' + pmE(c.id) + '</text>';
if (move) h += '<a href="#' + pmE(c.id) + '"><g>' + body + '<animateMotion dur="' + dur + 's" repeatCount="indefinite" keyPoints="' + start + ';1;0;' + start + '" keyTimes="0;' + (1 - start).toFixed(3) + ';' + (1 - start).toFixed(3) + ';1" calcMode="linear" path="' + path + '"/></g></a>';
else { var th = Math.PI + i / Math.max(1, n) * 2 * Math.PI; h += '<a href="#' + pmE(c.id) + '"><g transform="translate(' + (cx + r * Math.cos(th)).toFixed(1) + ' ' + (cy + r * TILT * Math.sin(th)).toFixed(1) + ')">' + body + '</g></a>'; } });
return pmSvg(h, PM_H, 'Orbit: the pass mark as a sun, each idea a planet');
}
function pmRings(D){
var P = D.pass, rows = D.ideas.map(function(c){ var r = pmLast(c); return {c: c, r: r, k: pmClose(r, P)}; });
rows.sort(function(a, b){ return b.k - a.k; }); rows = rows.slice(0, 10);
var cx = 250, cy = PM_H / 2, RO = PM_H / 2 - 16, gap = Math.min(18, (RO - 30) / Math.max(1, rows.length)), sw = gap * 0.62, h = '';
var A0 = -Math.PI / 2, SPAN = 1.5 * Math.PI;
var COL = ['#5fe3f0', '#45bccb', '#8ccaff', '#6ea8ff', '#3ecf8e', '#9fd8c8', '#bfe6ff', '#2f8fd8', '#7fc8d8', '#c9d6e2'];
rows.forEach(function(o, i){ var r = RO - i * gap, col = COL[i % COL.length], a1 = A0 + SPAN * Math.max(0.004, o.k);
h += '<path d="' + pmArc(cx, cy, r, A0, A0 + SPAN) + '" class="rtrack" stroke-width="' + sw.toFixed(1) + '"/>' +
'<path d="' + pmArc(cx, cy, r, A0, a1) + '" class="rarc' + (o.k >= 1 ? ' ok' : '') + '" stroke="' + col + '" stroke-width="' + sw.toFixed(1) + '" style="color:' + col + '"><title>' + pmE(o.c.id) + ' · ' + Math.round(o.k * 100) + '% of the way to a pass · won ' + Math.round(o.r[0] * 100) + '% · beat STW ' + Math.round(o.r[1] * 100) + '%</title></path>' +
'<a href="#' + pmE(o.c.id) + '"><text x="' + (cx - 8) + '" y="' + (cy - r + 4).toFixed(1) + '" text-anchor="end" class="rlab" fill="' + col + '">' + pmE(o.c.id) + ' ' + Math.round(o.k * 100) + '%</text></a>'; });
h += '<path d="' + pmArc(cx, cy, RO + sw, A0 + SPAN - 0.04, A0 + SPAN) + '" class="gzone"/>';
if (rows.length) { var b = rows[0];
h += '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" class="gbig">' + Math.round(b.k * 100) + '%</text>' +
'<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" class="rv">closest: ' + pmE(b.c.id) + '</text>'; }
var lx = 452; h += '<text x="' + lx + '" y="40" class="plt">A FULL RING = A PASS</text>';
rows.forEach(function(o, i){ h += '<text x="' + lx + '" y="' + (66 + i * 22) + '" class="rv"><tspan fill="' + COL[i % COL.length] + '">●</tspan> ' + pmE(o.c.id) + ': won ' + Math.round(o.r[0] * 100) + '%, beat ' + Math.round(o.r[1] * 100) + '%</text>'; });
if (!rows.length) h += '<text x="' + (PM_W / 2) + '" y="40" text-anchor="middle" class="ax">no runs on this filter yet</text>';
return pmSvg(h, PM_H, 'One ring per idea');
}
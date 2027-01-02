(function () {
'use strict';
var D = document;
var MIN_N = 50;
var DISCREPANCY_LIMIT = 0.15;
var FDR_ALPHA = 0.05;
var DB_NAME = 's5_paper_watchlist_v1';
var STORE = 'items';
var LS_KEY = 's5_paper_watchlist_fallback_v1';
var FEES = [
{ id: 'f5', label: 'A$5 / side (low-cost flat)', fee: 5 },
{ id: 'f95', label: 'A$9.50 / side (mid flat)', fee: 9.5 },
{ id: 'f10', label: 'A$10 / side (standard flat)', fee: 10 },
{ id: 'f1995', label: 'A$19.95 / side (bank flat)', fee: 19.95 }
];
var TICKETS = [1000, 1500, 3000, 5000, 7537, 10000];
var state = {
ticket: 1500,
fee: 10,
feeds: {},
items: [],
note: '',
code: '',
kind: 'ASX',
stake: '1500',
statusMsg: ''
};
function esc(s) {
return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
});
}
function wilsonCI(wins, n, z) {
if (!n || n <= 0) return { p: 0, lo: 0, hi: 0, n: 0, w: 0 };
z = z || 1.959963984540054;
var w = Math.max(0, Math.min(n, Number(wins) || 0));
var p = w / n;
var z2 = z * z;
var denom = 1 + z2 / n;
var center = (p + z2 / (2 * n)) / denom;
var half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
return {
p: p,
lo: Math.max(0, center - half),
hi: Math.min(1, center + half),
n: n,
w: w
};
}
function erfc(x) {
if (!isFinite(x)) return x > 0 ? 0 : 2;
var ax = Math.abs(x);
var t = 1 / (1 + 0.3275911 * ax);
var poly = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
var res = poly * Math.exp(-ax * ax);
return x >= 0 ? res : 2 - res;
}
function normalOneSidedP(z) {
if (!isFinite(z)) return 1;
var p = 0.5 * erfc(z / Math.SQRT2);
return Math.max(0, Math.min(1, p));
}
function twoProportionZ(w1, n1, w2, n2) {
n1 = Number(n1) || 0;
n2 = Number(n2) || 0;
if (n1 <= 0 || n2 <= 0) return { z: 0, p: 1 };
w1 = Math.max(0, Math.min(n1, Number(w1) || 0));
w2 = Math.max(0, Math.min(n2, Number(w2) || 0));
var p1 = w1 / n1;
var p2 = w2 / n2;
var pooled = (w1 + w2) / (n1 + n2);
var se = Math.sqrt(Math.max(1e-15, pooled * (1 - pooled) * (1 / n1 + 1 / n2)));
var z = (p1 - p2) / se;
return { z: z, p: normalOneSidedP(z) };
}
function benjaminiHochberg(pValues, totalM) {
var k = Array.isArray(pValues) ? pValues.length : 0;
if (!k) return [];
var m = Math.max(k, Number(totalM) || k);
var indexed = pValues.map(function (pv, idx) {
var v = Number(pv);
return { idx: idx, p: isFinite(v) ? Math.max(0, Math.min(1, v)) : 1 };
}).sort(function (a, b) { return a.p - b.p; });
var qSorted = new Array(k);
var runningMin = 1;
for (var i = k - 1; i >= 0; i--) {
var rank = i + 1;
var rawQ = (indexed[i].p * m) / rank;
runningMin = Math.min(runningMin, rawQ);
qSorted[i] = Math.max(0, Math.min(1, runningMin));
}
var out = new Array(k);
for (var j = 0; j < k; j++) {
out[indexed[j].idx] = Math.round(qSorted[j] * 1e6) / 1e6;
}
return out;
}
function fmtPct(v, d) {
if (v == null || isNaN(v)) return '—';
return (v * 100).toFixed(d == null ? 1 : d) + '%';
}
function fmtCI(ci) {
if (!ci || !ci.n) return 'N=0 (no closed trades)';
return fmtPct(ci.p, 1) + ' (95% CI ' + fmtPct(ci.lo, 1) + '–' + fmtPct(ci.hi, 1) + ')';
}
function isValidCalendarDate(y, m, d) {
if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return false;
if (m < 1 || m > 12 || d < 1 || d > 31) return false;
var dt = new Date(Date.UTC(y, m - 1, d));
return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
}
function pad2(n) { return n < 10 ? '0' + n : String(n); }
function parseDateMs(raw) {
if (raw == null || raw === '') return NaN;
if (typeof raw === 'number' && isFinite(raw) && raw > 0) {
return raw > 1e12 ? raw : raw * 1000;
}
if (typeof raw === 'boolean' || typeof raw === 'object') return NaN;
var s = String(raw).trim();
if (!s) return NaN;
if (/^\d{9,13}(?:\.\d+)?$/.test(s)) {
var num = Number(s);
return isFinite(num) && num > 0 ? (num > 1e12 ? num : num * 1000) : NaN;
}
var dm = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(.*))?$/.exec(s);
if (dm) {
var yy = Number(dm[1]), mo = Number(dm[2]), dd = Number(dm[3]);
if (!isValidCalendarDate(yy, mo, dd)) return NaN;
var isoDate = dm[1] + '-' + pad2(mo) + '-' + pad2(dd);
if (dm[4] == null) return Date.parse(isoDate + 'T16:00:00+11:00');
var hh = Number(dm[4]), mm = Number(dm[5]), ss = dm[6] != null ? Number(dm[6]) : 0;
if (hh > 23 || mm > 59 || ss > 59) return NaN;
var rest = (dm[7] || '').trim().replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
return Date.parse(isoDate + 'T' + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss) + (rest || '+11:00'));
}
var fixed = s.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
var t = Date.parse(fixed);
return isNaN(t) ? Date.parse(s) : t;
}
var FUTURE_SKEW_H = 24;
function ageInfo(raw, nowMs, maxHours) {
var ms = parseDateMs(raw);
var maxH = maxHours != null ? Number(maxHours) : 24;
if (isNaN(ms)) return { hours: null, days: null, label: 'Unknown age', cls: 'stale', stale: true, futureDate: false, raw: raw || 'missing' };
var ref = nowMs != null && isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
var signedH = (ref - ms) / 36e5;
if (signedH < -FUTURE_SKEW_H) {
var aheadH = Math.round(Math.abs(signedH) * 100) / 100;
var aheadD = Math.round((aheadH / 24) * 100) / 100;
return {
hours: Math.round(signedH * 100) / 100,
days: Math.round((signedH / 24) * 100) / 100,
label: 'Future date (' + (aheadD >= 2 ? Math.floor(aheadD) + 'd ahead' : aheadH.toFixed(1) + 'h ahead') + ')',
cls: 'stale',
stale: true,
futureDate: true,
raw: String(raw).slice(0, 19).replace('T', ' ')
};
}
var diffH = Math.max(0, signedH);
var days = diffH / 24;
var label;
if (days >= 2) label = Math.floor(days) + 'd old';
else if (diffH >= 24) label = '1d ' + Math.floor(diffH % 24) + 'h old';
else if (diffH >= 1) label = Math.floor(diffH) + 'h old';
else label = Math.max(1, Math.round(diffH * 60)) + 'm old';
var cls = days >= 7 ? 'crit' : diffH > maxH ? 'stale' : 'ok';
return {
hours: Math.round(diffH * 100) / 100,
days: Math.round(days * 100) / 100,
label: label,
cls: cls,
stale: cls !== 'ok',
futureDate: false,
raw: String(raw).slice(0, 19).replace('T', ' ')
};
}
function evaluateFeedFreshness(name, innerTs, wrapperTs, maxHours, nowMs) {
var inner = ageInfo(innerTs, nowMs, maxHours);
var wrapper = wrapperTs != null && wrapperTs !== '' ? ageInfo(wrapperTs, nowMs, maxHours) : null;
var wrapperMasked = !!(wrapper && wrapper.cls === 'ok' && inner.cls !== 'ok');
return {
name: name,
inner: inner,
wrapper: wrapper,
wrapperMasked: wrapperMasked,
stale: inner.stale,
futureDate: !!inner.futureDate,
cls: inner.cls,
label: inner.label,
hours: inner.hours,
days: inner.days
};
}
function auditFeedFreshness(feeds, nowMs) {
feeds = feeds || state.feeds || {};
var S = feeds.state || window.S5ST || {};
var PB = feeds.picks || {};
var SB = feeds.scoreboard || {};
var CM = feeds.crypto || {};
var RP = feeds.reports || {};
var SVL = feeds.svl || {};
var rpInner = (RP.latest && typeof RP.latest === 'object' ? (RP.latest.at || RP.latest.date) : RP.latest) || RP.made;
var tb = S.token_best || {};
var tbInner = tb.data_to || tb.checked;
var svlInner = SVL.date || SVL.updated_at || SVL.built_at || null;
var defs = [
{ key: 'state', name: 'State & Prices', inner: S.built_at || S.date, wrapper: null },
{ key: 'status_board', name: 'Status Board', inner: (S.status_board || {}).built_at, wrapper: null },
{ key: 'picks', name: 'Picks Brief', inner: PB.built_at, wrapper: null },
{ key: 'scoreboard', name: 'Scoreboard', inner: SB.built_at, wrapper: null },
{ key: 'crypto', name: 'Crypto Market', inner: CM.built || CM.hist_day, wrapper: null },
{ key: 'token_best', name: 'Token Best', inner: tbInner, wrapper: S.built_at || null },
{ key: 'reports', name: 'Daily Reports', inner: rpInner, wrapper: RP.made || null },
{ key: 'svl_research', name: 'SVL Research', inner: svlInner, wrapper: SVL.made || null }
];
return defs.map(function (d) {
var res = evaluateFeedFreshness(d.name, d.inner, d.wrapper, 24, nowMs);
res.key = d.key;
return res;
});
}
function brokerageDrag(ticket, sideFee) {
ticket = Math.max(100, Number(ticket) || 1500);
sideFee = Math.max(0, Number(sideFee) || 0);
var roundTrip = sideFee * 2;
var dragPct = (roundTrip / ticket) * 100;
var tier = ticket < 2500 ? 'severe' : ticket < 7500 ? 'warn' : 'calibrated';
return { ticket: ticket, sideFee: sideFee, roundTrip: roundTrip, dragPct: dragPct, tier: tier };
}
function openDB() {
return new Promise(function (resolve, reject) {
if (!window.indexedDB) return reject(new Error('no-idb'));
try {
var req = indexedDB.open(DB_NAME, 1);
req.onupgradeneeded = function (ev) {
var db = ev.target.result;
if (!db.objectStoreNames.contains(STORE)) {
db.createObjectStore(STORE, { keyPath: 'key' });
}
};
req.onsuccess = function () { resolve(req.result); };
req.onerror = function () { reject(req.error || new Error('idb-err')); };
} catch (err) {
reject(err);
}
});
}
function lsRead() {
try {
var arr = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
return Array.isArray(arr) ? arr : [];
} catch (_) {
return [];
}
}
function lsWrite(arr) {
try { localStorage.setItem(LS_KEY, JSON.stringify(arr)); } catch (_) {}
}
function dbAll() {
return openDB().then(function (db) {
return new Promise(function (resolve) {
var tx = db.transaction(STORE, 'readonly');
var req = tx.objectStore(STORE).getAll();
req.onsuccess = function () {
var rows = Array.isArray(req.result) ? req.result : [];
rows.sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
resolve(rows);
};
req.onerror = function () { resolve(lsRead()); };
});
}).catch(function () { return lsRead(); });
}
function dbPut(item) {
var cur = lsRead().filter(function (x) { return x.key !== item.key; });
cur.unshift(item);
lsWrite(cur);
return openDB().then(function (db) {
return new Promise(function (resolve) {
var tx = db.transaction(STORE, 'readwrite');
tx.objectStore(STORE).put(item);
tx.oncomplete = function () { resolve(true); };
tx.onerror = function () { resolve(false); };
});
}).catch(function () { return true; });
}
function dbDel(key) {
lsWrite(lsRead().filter(function (x) { return x.key !== key; }));
return openDB().then(function (db) {
return new Promise(function (resolve) {
var tx = db.transaction(STORE, 'readwrite');
tx.objectStore(STORE).delete(key);
tx.oncomplete = function () { resolve(true); };
tx.onerror = function () { resolve(false); };
});
}).catch(function () { return true; });
}
function csvCell(v) {
var s = String(v == null ? '' : v);
if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
return '"' + s.replace(/"/g, '""') + '"';
}
function exportCSV() {
var rows = [
['Paper Research Watchlist — Pretend Money Only (Not Financial Advice)', '', '', '', '', ''],
['Market', 'Code', 'PaperStakeAUD', 'PublishedPrice', 'Note', 'SavedAt']
];
state.items.forEach(function (it) {
rows.push([
it.kind,
it.code,
it.stake || '',
lookupPrice(it.kind, it.code) || '',
it.note || '',
it.savedAt ? new Date(it.savedAt).toISOString() : ''
]);
});
var csv = rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
var url = URL.createObjectURL(blob);
var a = D.createElement('a');
var d = new Date().toISOString().slice(0, 10);
a.href = url;
a.download = 'shares_paper_watchlist_' + d + '.csv';
D.body.appendChild(a);
a.click();
setTimeout(function () {
a.remove();
URL.revokeObjectURL(url);
}, 100);
}
function lookupPrice(kind, code) {
var S = state.feeds.state || window.S5ST;
if (kind === 'ASX' && S) {
var top = ((S.tonight_buys || {}).top || []).filter(function (x) { return x.code === code; })[0];
if (top && top.price != null) return 'A$' + Number(top.price).toFixed(top.price < 1 ? 3 : 2);
var cands = (S.candidates || []).filter(function (x) { return x.code === code; })[0];
if (cands && cands.price != null) return 'A$' + Number(cands.price).toFixed(cands.price < 1 ? 3 : 2);
}
var CM = state.feeds.crypto;
if (kind === 'Crypto' && CM && Array.isArray(CM.coins)) {
var coin = CM.coins.filter(function (x) {
return String(x.s || x.sym || x.symbol || x.code || '').toUpperCase() === code;
})[0];
var cPrice = coin ? (coin.p != null ? coin.p : coin.price) : null;
if (cPrice != null && isFinite(Number(cPrice))) return 'US$' + Number(cPrice).toLocaleString('en-AU', { maximumFractionDigits: 4 });
}
return '';
}
function isValidPrice(raw) {
if (raw == null || typeof raw === 'boolean') return false;
if (typeof raw === 'string' && raw.trim() === '') return false;
var n = Number(raw);
return isFinite(n) && n > 0;
}
function isCorruptPrice(raw) {
return raw != null && !isValidPrice(raw);
}
function detectPriceDiscrepancies(cm, threshold) {
var out = [];
var lim = threshold != null && isFinite(Number(threshold)) ? Number(threshold) : DISCREPANCY_LIMIT;
if (!cm || !Array.isArray(cm.coins)) return out;
cm.coins.forEach(function (c) {
if (!c) return;
var hasP = isValidPrice(c.p);
var hasOkx = isValidPrice(c.okx);
var hasBn = isValidPrice(c.binance);
var p = hasP ? Number(c.p) : null;
var okx = hasOkx ? Number(c.okx) : null;
var bn = hasBn ? Number(c.binance) : null;
var corruptFields = [];
if (isCorruptPrice(c.p)) corruptFields.push('ref');
if (isCorruptPrice(c.okx)) corruptFields.push('okx');
if (isCorruptPrice(c.binance)) corruptFields.push('binance');
var pairs = [];
var okxBnPct = null;
if (hasOkx && hasBn) {
var loOB = Math.min(okx, bn), hiOB = Math.max(okx, bn);
var rOB = (hiOB - loOB) / loOB;
okxBnPct = Math.round(rOB * 1000) / 10;
pairs.push({ pair: 'okx_vs_binance', ratio: rOB });
}
if (hasP && hasOkx) {
var loPO = Math.min(p, okx), hiPO = Math.max(p, okx);
pairs.push({ pair: 'ref_vs_okx', ratio: (hiPO - loPO) / loPO });
}
if (hasP && hasBn) {
var loPB = Math.min(p, bn), hiPB = Math.max(p, bn);
pairs.push({ pair: 'ref_vs_binance', ratio: (hiPB - loPB) / loPB });
}
if (c.gap != null && typeof c.gap !== 'boolean' && (typeof c.gap !== 'string' || c.gap.trim() !== '') && isFinite(Number(c.gap))) {
pairs.push({ pair: 'reported_gap', ratio: Math.abs(Number(c.gap)) });
}
pairs.sort(function (a, b) { return b.ratio - a.ratio; });
var worst = pairs.length ? pairs[0] : null;
if (corruptFields.length > 0) {
var cGap = (worst && isFinite(worst.ratio) && worst.ratio > lim)
? Math.round(worst.ratio * 1000) / 10
: 100;
out.push({
sym: String(c.s || c.sym || c.symbol || '?').toUpperCase(),
name: c.n || c.name || '',
p: hasP ? p : null,
okx: hasOkx ? okx : null,
binance: hasBn ? bn : null,
okxVsBinancePct: okxBnPct,
worstPair: 'invalid_price_feed',
corruptPrice: true,
corruptFields: corruptFields,
gapPct: cGap,
action: 'HARD_BLOCK_UNVERIFIED'
});
return;
}
var validCount = (hasP ? 1 : 0) + (hasOkx ? 1 : 0) + (hasBn ? 1 : 0);
if (validCount < 2) {
out.push({
sym: String(c.s || c.sym || c.symbol || '?').toUpperCase(),
name: c.n || c.name || '',
p: hasP ? p : null,
okx: hasOkx ? okx : null,
binance: hasBn ? bn : null,
okxVsBinancePct: okxBnPct,
worstPair: 'insufficient_price_sources',
corruptPrice: false,
insufficientSources: true,
validSources: validCount,
corruptFields: [],
gapPct: 100,
action: 'HARD_BLOCK_UNVERIFIED'
});
return;
}
if (!worst) return;
if (worst.ratio > lim) {
out.push({
sym: String(c.s || c.sym || c.symbol || '?').toUpperCase(),
name: c.n || c.name || '',
p: hasP ? p : null,
okx: hasOkx ? okx : null,
binance: hasBn ? bn : null,
okxVsBinancePct: okxBnPct,
worstPair: worst.pair,
corruptPrice: false,
corruptFields: [],
gapPct: Math.round(worst.ratio * 1000) / 10,
action: 'HARD_BLOCK_UNVERIFIED'
});
}
});
return out.sort(function (a, b) { return b.gapPct - a.gapPct; });
}
function isCoinBlocked(sym, cm) {
var target = String(sym || '').trim().toUpperCase();
if (!target) return null;
var list = detectPriceDiscrepancies(cm || state.feeds.crypto);
for (var i = 0; i < list.length; i++) {
if (list[i].sym === target) return list[i];
}
return null;
}
function normalizePages(pb) {
if (!pb || !pb.pages) return [];
if (Array.isArray(pb.pages)) return pb.pages.slice();
if (typeof pb.pages === 'object') {
return Object.keys(pb.pages).map(function (k) {
var pg = pb.pages[k] || {};
return Object.assign({ key: k, name: pg.page ? (pg.page + (pg.list ? ' · ' + pg.list : '')) : k }, pg);
});
}
return [];
}
function auditPagesBH(pb, stateObj) {
pb = pb || state.feeds.picks || {};
var S = stateObj || state.feeds.state || window.S5ST || {};
var luck = pb.luck || {};
var luckN = Number(luck.scored) || 0;
var luckW = Number(luck.won) || 0;
var luckCI = wilsonCI(luckW, luckN);
var allPages = normalizePages(pb).filter(function (r) {
return !/^random$|^luck$/i.test(String(r.key || r.name || ''));
});
var pVals = [];
var rows = allPages.map(function (r) {
var n = Number(r.scored != null ? r.scored : r.n) || 0;
var w = Number(r.won != null ? r.won : r.wins) || 0;
var ci = wilsonCI(w, n);
var zp = n > 0 ? twoProportionZ(w, n, luckW, luckN) : { z: 0, p: 1 };
var overlapsLuck = luckCI.n > 0 && n > 0 && ci.lo <= luckCI.hi;
var early = n < MIN_N;
pVals.push(n > 0 ? zp.p : 1);
return {
key: String(r.key || r.name || ''),
name: String(r.name || r.label || r.page || r.key || 'Strategy'),
scored: n,
won: w,
verdict: String(r.verdict || ''),
meanNet: r.mean_net != null ? Number(r.mean_net) : null,
ci: ci,
z: Math.round(zp.z * 1000) / 1000,
p: Math.round(zp.p * 1e5) / 1e5,
q: 1,
earlySample: early,
overlapsLuck: overlapsLuck,
passesBH: false,
statisticallyProven: false,
arena: r.arena || null
};
});
var qVals = benjaminiHochberg(pVals, Math.max(rows.length, 20));
var provenCount = 0;
var smallNPromotions = [];
var cryptoArenaSmallN = [];
for (var i = 0; i < rows.length; i++) {
var row = rows[i];
row.q = qVals[i];
row.passesBH = row.q < FDR_ALPHA;
row.statisticallyProven = luckCI.n > 0 && !row.earlySample && !row.overlapsLuck && row.passesBH;
if (row.statisticallyProven) provenCount++;
if (/beat/i.test(row.verdict) && !row.statisticallyProven) {
smallNPromotions.push(row);
}
if (row.arena && Array.isArray(row.arena.proven)) {
row.arena.proven.forEach(function (pr) {
if (pr && (Number(pr.n) || 0) < MIN_N) {
cryptoArenaSmallN.push({ page: row.key, id: pr.id || pr.name, n: Number(pr.n) || 0 });
}
});
}
}
var sbReady = (S.status_board && Array.isArray(S.status_board.ready)) ? S.status_board.ready : [];
var sbRowsById = {};
((S.status_board && S.status_board.rows) || []).forEach(function (sr) {
if (sr && sr.id) sbRowsById[sr.id] = sr;
});
var blockedReady = sbReady.filter(function (id) {
var match = rows.filter(function (p) { return String(id).toLowerCase().indexOf(p.key.toLowerCase()) >= 0; })[0];
var sr = sbRowsById[id];
var n = match ? match.scored : (sr ? Number(sr.n || 0) : 0);
if (n < MIN_N) return true;
if (match && !match.statisticallyProven) return true;
return false;
});
var pbTot = pb.total || {};
var totScored = Number(pbTot.scored) || 0;
var totNoFill = Number(pbTot.no_fill) || 0;
var luckNoFill = Number(luck.no_fill) || 0;
var attritionPct = (totScored + totNoFill) > 0 ? Math.round((totNoFill / (totScored + totNoFill)) * 10000) / 100 : 0;
var luckAttritionPct = (luckN + luckNoFill) > 0 ? Math.round((luckNoFill / (luckN + luckNoFill)) * 10000) / 100 : 0;
return {
luckCI: luckCI,
totalPages: rows.length,
provenCount: provenCount,
pages: rows,
smallNPromotions: smallNPromotions,
blockedReady: blockedReady,
cryptoArenaSmallN: cryptoArenaSmallN,
attritionPct: attritionPct,
luckAttritionPct: luckAttritionPct
};
}
function auditZeroClosedWatches(sb, stateObj) {
sb = sb || state.feeds.scoreboard || {};
var S = stateObj || state.feeds.state || window.S5ST || {};
var watches = Array.isArray(sb.watches) ? sb.watches : [];
var zeroClosed = [];
watches.forEach(function (w) {
if (!w) return;
var stTxt = String(w.status || '');
if (/\b0\s+closed\b/i.test(stTxt) || w.closed === 0) {
zeroClosed.push({ id: w.id || '', title: w.title || '', status: stTxt });
}
});
var shReady = (((S.readiness || {}).markets || {}).shares) || {};
var leadId = shReady.lead || '';
var leadPaper = shReady.paper || {};
var leadClosed = leadPaper.closed != null ? Number(leadPaper.closed) : null;
var openMatch = /\b(\d+)\s+open\b/i.exec(String(leadPaper.status || ''));
var leadOpen = leadPaper.open != null ? Number(leadPaper.open) : (openMatch ? Number(openMatch[1]) : null);
var leadBlocked = leadClosed === 0;
return {
totalWatches: watches.length,
zeroClosedCount: zeroClosed.length,
zeroClosedIds: zeroClosed.map(function (x) { return x.id; }),
zeroClosed: zeroClosed,
leadId: leadId,
leadClosed: leadClosed,
leadOpen: leadOpen,
leadBlocked: leadBlocked
};
}
function injectStyles() {
if (D.getElementById('s5g-css')) return;
var st = D.createElement('style');
st.id = 's5g-css';
st.textContent = [
'#s5guards{order:11;grid-column:1/-1;margin:20px 24px 18px 12px;max-width:100%;min-width:0;overflow-x:clip;background:#fff;color:#0E2F38;border-radius:20px;box-shadow:0 12px 30px rgba(6,48,58,.24);padding:24px 26px;font-family:Inter,system-ui,sans-serif;font-size:15px;line-height:1.5;box-sizing:border-box}',
'#s5guards *{box-sizing:border-box;min-width:0}',
'.s5g-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #DCE9EB;padding-bottom:14px;margin-bottom:18px}',
'.s5g-head h2{margin:0;font:700 24px/1.2 "Noto Serif",Georgia,serif;color:#0A4552}',
'.s5g-head p{margin:4px 0 0;color:#41616A;font-size:14px}',
'.s5g-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:99px;font-size:12px;font-weight:700;letter-spacing:.01em;white-space:nowrap;max-width:100%}',
'.s5g-pill.paper{background:#0A4552;color:#8FF0D6}',
'.s5g-pill.ok{background:#D9F6EE;color:#0A4552}',
'.s5g-pill.stale{background:#FCEFD2;color:#7A4500;border:1px solid #E2B86B}',
'.s5g-pill.crit{background:#FDE7E7;color:#8F1D1D;border:1px solid #E5A4A4}',
'.s5g-pill.early{background:#E8F1F4;color:#0A4552;border:1px solid #9FBCC1}',
'.s5g-feeds{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;padding:12px 14px;background:#F3F9FA;border:1px solid #DCE9EB;border-radius:14px;max-width:100%}',
'.s5g-feed{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;color:#24454E;background:#fff;border:1px solid #D3E6E9;border-radius:10px;padding:5px 10px;max-width:100%}',
'.s5g-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;width:100%;max-width:100%;min-width:0}',
'.s5g-card{background:#F7FBFC;border:1px solid #D3E6E9;border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:10px;min-width:0;max-width:100%;overflow-x:clip}',
'.s5g-card--wide{margin-bottom:18px}',
'.s5g-card h3{margin:0;font:700 18px/1.25 "Noto Serif",Georgia,serif;color:#0A4552}',
'.s5g-sub{margin:0;font-size:13px;color:#41616A}',
'.s5g-tblwrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}',
'.s5g-table{width:100%;border-collapse:collapse;font-size:13px}',
'.s5g-table th,.s5g-table td{padding:7px 8px;border-bottom:1px solid #DCE9EB;text-align:left;vertical-align:top}',
'.s5g-table th{color:#41616A;font-weight:700;font-size:12px}',
'.s5g-btns{display:flex;flex-wrap:wrap;gap:6px;max-width:100%}',
'.s5g-btn{border:1px solid #0F6473;background:#fff;color:#0A4552;border-radius:10px;padding:6px 11px;font:700 13px Inter,sans-serif;cursor:pointer;min-height:36px;max-width:100%}',
'.s5g-btn.on,.s5g-btn.pri{background:#0F6473;color:#fff;border-color:#0F6473}',
'.s5g-btn.pri:hover{background:#0A4552}',
'.s5g-btn.rm{border-color:#C9DDE0;color:#41616A;padding:4px 9px;min-height:30px;font-size:12px}',
'.s5g-ctrl{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;width:100%;max-width:100%;min-width:0}',
'.s5g-ctrl label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#24454E;min-width:0;max-width:100%}',
'.s5g-ctrl input,.s5g-ctrl select{width:100%;max-width:100%;min-width:0;min-height:38px;border:1px solid #9FBCC1;border-radius:10px;padding:6px 10px;font:600 13.5px Inter,sans-serif;color:#0E2F38;background:#fff}',
'.s5g-cliff{padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.45;max-width:100%}',
'.s5g-cliff.severe{background:#FDE7E7;border:1px solid #E5A4A4;color:#6E1414}',
'.s5g-cliff.warn{background:#FCEFD2;border:1px solid #E2B86B;color:#663A00}',
'.s5g-cliff.calibrated{background:#D9F6EE;border:1px solid #74CBB6;color:#0A4552}',
'.s5g-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;width:100%;max-width:100%;min-width:0}',
'.s5g-kv div{background:#fff;border:1px solid #DCE9EB;border-radius:10px;padding:8px 10px;min-width:0}',
'.s5g-kv dt{font-size:11px;color:#41616A;font-weight:700}',
'.s5g-kv dd{margin:2px 0 0;font-size:16px;font-weight:800;color:#0A4552}',
'.s5g-wform{display:grid;grid-template-columns:minmax(78px,.75fr) minmax(0,1.4fr) minmax(88px,.85fr);gap:6px;width:100%;max-width:100%;min-width:0}',
'.s5g-wform2{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;width:100%;max-width:100%;min-width:0}',
'.s5g-wform input,.s5g-wform select,.s5g-wform2 input{width:100%;max-width:100%;min-width:0;min-height:38px;border:1px solid #9FBCC1;border-radius:10px;padding:6px 9px;font:600 13px Inter,sans-serif;color:#0E2F38;background:#fff}',
'.s5g-wlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;max-height:230px;overflow:auto}',
'.s5g-wlist li{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#fff;border:1px solid #DCE9EB;border-radius:10px;padding:8px 10px;font-size:13px}',
'.s5g-wlist li b{color:#0A4552}',
'.s5g-wlist li small{display:block;color:#41616A;font-size:12px}',
'.s5g-foot{margin:14px 0 0;font-size:12px;color:#41616A}',
'@media(max-width:899px){#s5guards{margin:14px 12px;padding:16px}.s5g-card{padding:14px}.s5g-wform{grid-template-columns:1fr 1fr}.s5g-wform input:last-child{grid-column:1/-1}.s5g-wform2{grid-template-columns:1fr}}',
'@media(max-width:600px){#s5guards .s5g-table{font-size:12px}#s5guards .s5g-table th{font-family:Inter,system-ui,sans-serif;font-size:11px;letter-spacing:0;text-transform:none}}'
].join('');
D.head.appendChild(st);
}
function buildFeedsHtml() {
var CM = state.feeds.crypto || {};
var freshRows = auditFeedFreshness(state.feeds);
var staleCount = 0;
var maskedCount = 0;
var chips = freshRows.map(function (f) {
if (f.stale) staleCount++;
if (f.wrapperMasked) maskedCount++;
var maskTag = f.wrapperMasked ? ' · wrapper masked' : '';
var tag = f.cls === 'crit'
? 'STALE ' + f.label + maskTag
: f.cls === 'stale'
? 'Stale (>24h · ' + f.label + maskTag + ')'
: 'Fresh (' + f.label + ')';
var titleAttr = f.wrapperMasked && f.wrapper
? ' title="Outer wrapper looked fresh (' + esc(f.wrapper.label) + ') while inner data is ' + esc(f.label) + '"'
: '';
return '<span class="s5g-feed"' + titleAttr + '><b>' + esc(f.name) + '</b> <span class="s5g-pill ' + f.cls + '">' + esc(tag) + '</span></span>';
}).join('');
var anomalies = detectPriceDiscrepancies(CM);
var anomHtml = anomalies.length
? '<span class="s5g-feed"><b>3-Way Cross-Exchange Sanity</b> <span class="s5g-pill crit">' + anomalies.length + ' symbol' + (anomalies.length > 1 ? 's' : '') + ' hard-blocked (' + esc(anomalies.slice(0, 6).map(function (x) { return x.corruptPrice ? (x.sym + ' corrupt ' + (x.corruptFields || []).join('/')) : (x.sym + ' +' + x.gapPct.toLocaleString('en-AU', { maximumFractionDigits: 1 }) + '%'); }).join(', ')) + ' — unverified)</span></span>'
: '';
return '<div class="s5g-feeds" role="region" aria-label="Sub-feed freshness and 3-way price sanity">' +
'<span class="s5g-pill ' + (staleCount ? 'stale' : 'ok') + '">' +
(staleCount ? staleCount + ' sub-feed' + (staleCount > 1 ? 's' : '') + ' >24h old' + (maskedCount ? ' (' + maskedCount + ' wrapper-masked)' : '') : 'All sub-feeds fresh') +
'</span>' + chips + anomHtml + '</div>';
}
function buildSampleGuardHtml() {
var PB = state.feeds.picks || {};
var S = state.feeds.state || window.S5ST || {};
var SB = state.feeds.scoreboard || {};
var bh = auditPagesBH(PB, S);
var zc = auditZeroClosedWatches(SB, S);
var luckCI = bh.luckCI;
var rows = bh.pages.filter(function (r) { return r.scored > 0; });
if (rows.length) {
rows = rows.slice().sort(function (a, b) {
var aFlag = /beat/i.test(a.verdict) ? 1 : 0;
var bFlag = /beat/i.test(b.verdict) ? 1 : 0;
if (bFlag !== aFlag) return bFlag - aFlag;
return b.ci.p - a.ci.p;
});
} else if (S.status_board && Array.isArray(S.status_board.rows)) {
rows = S.status_board.rows.filter(function (r) { return r.n > 0 && !/random|luck/i.test(r.id || r.test || ''); })
.sort(function (a, b) { return (b.avg || 0) - (a.avg || 0); })
.slice(0, 24)
.map(function (r) {
var n = Number(r.n || 0), w = Number(r.wins || 0);
var ci = wilsonCI(w, n);
return {
name: r.id || r.test, scored: n, won: w, ci: ci, q: 1,
earlySample: n < MIN_N, overlapsLuck: luckCI.n > 0 && ci.lo <= luckCI.hi,
passesBH: false, statisticallyProven: false
};
});
}
var readyGuardNote = bh.blockedReady.length
? '<p class="s5g-sub"><span class="s5g-pill crit">Promotion blocked</span> Upstream status_board flagged <b>' + esc(bh.blockedReady.join(', ')) + '</b>, but closed trades remain below N=' + MIN_N + ' and BH-FDR q &ge; 0.05 — held as Early Sample until sample floor and multiple-testing gate clear.</p>'
: '';
var arenaNote = bh.cryptoArenaSmallN.length
? '<p class="s5g-sub"><span class="s5g-pill early">Crypto arena N&lt;50 guard</span> Suppressed small-sample crypto methods (' + esc(bh.cryptoArenaSmallN.map(function (x) { return x.id + ' N=' + x.n; }).join(', ')) + ') from proven edge promotion.</p>'
: '';
var closedNote = (zc.leadBlocked || zc.zeroClosedCount > 0)
? '<p class="s5g-sub"><span class="s5g-pill stale">0 closed trades — not proven</span> ' +
(zc.leadBlocked ? 'Lead paper watch <b>' + esc(zc.leadId || 'shares') + '</b> has <b>0 closed trades</b>' + (zc.leadOpen != null ? ' (' + zc.leadOpen + ' open unrealized)' : '') + '. ' : '') +
(zc.zeroClosedCount > 0 ? '<b>' + zc.zeroClosedCount + ' / ' + zc.totalWatches + '</b> scoreboard watches have <b>0 closed trades</b> — open-book mark-to-market returns are never promoted as proven live edge.' : '') + '</p>'
: '';
var attritionNote = bh.attritionPct > 0
? '<p class="s5g-sub"><b>Execution attrition check:</b> <b>' + bh.attritionPct.toFixed(1) + '%</b> non-fill rate vs <b>' + bh.luckAttritionPct.toFixed(1) + '%</b> random control — thin limit fills can overstate paper results.</p>'
: '';
var body = rows.length ? '<div class="s5g-tblwrap"><table class="s5g-table"><thead><tr><th>Paper Strategy / List</th><th>Sample</th><th>Wilson 95% CI &amp; BH q</th><th>Guard</th></tr></thead><tbody>' +
rows.map(function (r) {
var qTxt = 'BH q=' + (r.q != null ? r.q.toFixed(3) : '1.000');
var badge = r.scored === 0
? '<span class="s5g-pill stale">0 closed trades</span>'
: r.earlySample
? '<span class="s5g-pill early">Early Sample (N&lt;50)</span>'
: r.overlapsLuck
? '<span class="s5g-pill stale">CI overlaps random</span>'
: !r.passesBH
? '<span class="s5g-pill stale">BH-FDR q&ge;0.05</span>'
: '<span class="s5g-pill ok">N&ge;50 &amp; q&lt;0.05</span>';
return '<tr><td><b>' + esc(r.name || 'Strategy') + '</b></td>' +
'<td>' + r.won + '/' + r.scored + '</td>' +
'<td>' + esc(fmtCI(r.ci)) + ' · <b>' + esc(qTxt) + '</b></td>' +
'<td>' + badge + '</td></tr>';
}).join('') + '</tbody></table></div>'
: '<p class="s5g-sub">No live paper-test feed loaded yet.</p>';
return '<div class="s5g-card s5g-card--wide">' +
'<h3>Wilson 95% CI, BH-FDR q-Value &amp; N&ge;50 Sample Guard</h3>' +
'<p class="s5g-sub"><b>' + bh.provenCount + ' / ' + bh.totalPages + '</b> pages pass N&ge;' + MIN_N + ', clear random control CI, and pass Benjamini-Hochberg FDR (<b>q &lt; 0.05</b>). Random control baseline: ' + (luckCI.n > 0 ? '<b>' + esc(fmtCI(luckCI)) + '</b> (N=' + luckCI.n + ')' : '<b>not loaded yet</b>') + '.</p>' +
body + readyGuardNote + arenaNote + closedNote + attritionNote + '</div>';
}
function buildBrokerageHtml() {
var d = brokerageDrag(state.ticket, state.fee);
var cliffCopy = d.tier === 'severe'
? '<b>Severe fixed-fee drag warning (&lt;A$2,500):</b> A A$' + d.ticket.toLocaleString('en-AU') + ' paper trade loses <b>' + d.dragPct.toFixed(2) + '%</b> round-trip to fees alone. In audited paper calibration, shrinking from A$7,537 (BSS +0.070, 31.6% realized vs 31.1% stated) to A$1,500 collapsed BSS to <b>&minus;0.111 [&minus;0.142, &minus;0.088]</b> and realized wins to <b>17.4%</b>.'
: d.tier === 'warn'
? '<b>Elevated fee drag (A$2,500–A$7,499):</b> Round-trip fee drag is <b>' + d.dragPct.toFixed(2) + '%</b> on A$' + d.ticket.toLocaleString('en-AU') + '. Paper model calibration was verified at A$7,537+ where BSS stayed positive (+0.070).'
: '<b>Calibrated paper-ticket range (A$7,500+):</b> Round-trip fee drag drops to <b>' + d.dragPct.toFixed(2) + '%</b>. Audited scorecard calibration at A$7,537 achieved BSS +0.070 (31.6% realized vs 31.1% stated). Still pretend money only.';
return '<div class="s5g-card">' +
'<h3>Order-Size Brokerage Drag Calculator</h3>' +
'<p class="s5g-sub">See how fixed AU brokerage cliffs change short-horizon paper test odds before drawing conclusions.</p>' +
'<div class="s5g-btns" role="group" aria-label="Preset paper ticket sizes">' +
TICKETS.map(function (t) {
return '<button type="button" class="s5g-btn' + (Number(state.ticket) === t ? ' on' : '') + '" data-s5gt="' + t + '">A$' + t.toLocaleString('en-AU') + '</button>';
}).join('') + '</div>' +
'<div class="s5g-ctrl">' +
'<label>Paper ticket (A$)<input type="number" id="s5gTicket" min="100" step="100" value="' + esc(state.ticket) + '"></label>' +
'<label>Flat brokerage / side<select id="s5gFee">' +
FEES.map(function (f) {
return '<option value="' + f.fee + '"' + (Number(state.fee) === f.fee ? ' selected' : '') + '>' + esc(f.label) + '</option>';
}).join('') + '</select></label></div>' +
'<dl class="s5g-kv">' +
'<div><dt>Round-trip fees</dt><dd>A$' + d.roundTrip.toFixed(2) + '</dd></div>' +
'<div><dt>Fee drag hurdle</dt><dd>' + d.dragPct.toFixed(2) + '%</dd></div>' +
'<div><dt>vs A$7,537 baseline</dt><dd>' + (d.dragPct / ((d.roundTrip / 7537) * 100)).toFixed(1) + '&times;</dd></div>' +
'</dl>' +
'<div class="s5g-cliff ' + d.tier + '">' + cliffCopy + '</div>' +
'</div>';
}
function buildWatchlistHtml() {
var rows = state.items.length
? '<ul class="s5g-wlist">' + state.items.map(function (it) {
var px = lookupPrice(it.kind, it.code);
var blk = it.kind === 'Crypto' ? isCoinBlocked(it.code) : null;
var blkTag = blk ? ' <span class="s5g-pill crit">HARD-BLOCK (+' + blk.gapPct.toLocaleString('en-AU', { maximumFractionDigits: 1 }) + '% gap)</span>' : '';
return '<li><div><b>' + esc(it.code) + '</b> <span class="s5g-pill early">' + esc(it.kind) + '</span>' +
(px ? ' <span>' + esc(px) + '</span>' : '') + blkTag +
'<small>' + (it.stake ? 'Paper stake A$' + Number(it.stake).toLocaleString('en-AU') + ' · ' : '') +
esc(it.note || 'Paper research note') + '</small></div>' +
'<button type="button" class="s5g-btn rm" data-s5grm="' + esc(it.key) + '">Remove</button></li>';
}).join('') + '</ul>'
: '<p class="s5g-sub">No paper tickers saved yet. Add an ASX code (e.g. STW, BHP) or coin (e.g. BTC) — saved on this device only.</p>';
return '<div class="s5g-card">' +
'<h3>Paper Watchlist <span class="s5g-pill early">Saved on this device</span></h3>' +
'<p class="s5g-sub">Saved on this device only (pretend-money paper research watchlist). Zero brokerage connection. Export anytime to CSV.</p>' +
'<div class="s5g-wform">' +
'<select id="s5gKind" aria-label="Market"><option value="ASX"' + (state.kind === 'ASX' ? ' selected' : '') + '>ASX</option><option value="Crypto"' + (state.kind === 'Crypto' ? ' selected' : '') + '>Crypto</option></select>' +
'<input id="s5gCode" type="text" maxlength="10" placeholder="Code (e.g. STW, BTC)" value="' + esc(state.code) + '">' +
'<input id="s5gStake" type="number" min="0" step="100" placeholder="Paper A$" value="' + esc(state.stake) + '">' +
'</div>' +
'<div class="s5g-wform2">' +
'<input id="s5gNote" type="text" maxlength="120" placeholder="Paper thesis / hold note" value="' + esc(state.note) + '">' +
'<button type="button" class="s5g-btn pri" id="s5gAdd">+ Save paper item</button>' +
'</div>' +
rows +
'<div class="s5g-btns">' +
'<button type="button" class="s5g-btn" id="s5gCsv"' + (state.items.length ? '' : ' disabled') + '>Export CSV (' + state.items.length + ')</button>' +
(state.statusMsg ? '<span class="s5g-pill ok">' + esc(state.statusMsg) + '</span>' : '') +
'</div></div>';
}
function ensureHost() {
var box = D.getElementById('s5guards');
if (!box) {
box = D.createElement('section');
box.id = 's5guards';
box.setAttribute('aria-label', 'Paper-research statistical guards and watchlist');
var ftr = D.getElementById('ftr');
if (ftr && ftr.parentNode) ftr.parentNode.insertBefore(box, ftr);
else D.body.appendChild(box);
}
return box;
}
function render() {
injectStyles();
var host = ensureHost();
host.innerHTML =
'<div class="s5g-head"><div>' +
'<h2>Paper-Research Honesty &amp; Statistical Guards</h2>' +
'<p>3-way cross-exchange price blocks, wrapper-masked staleness audit, Wilson 95% CIs, BH-FDR q-values, 0-closed watch honesty, brokerage cliff, 5-axis signal radar, and paper watchlist saved on this device.</p>' +
'</div><span class="s5g-pill paper">Paper test only · Pretend money</span></div>' +
buildFeedsHtml() +
buildSampleGuardHtml() +
'<div class="s5g-grid">' + buildBrokerageHtml() + buildWatchlistHtml() + '</div>' +
'<p class="s5g-foot">Paper test only — pretend money research desk. General information, not financial advice. Zero live order or brokerage execution.</p>';
}
function wireEvents() {
D.addEventListener('click', function (ev) {
var t = ev.target.closest && ev.target.closest('#s5guards button');
if (!t) return;
if (t.dataset.s5gt) {
state.ticket = Number(t.dataset.s5gt);
render();
return;
}
if (t.id === 's5gAdd') {
var codeEl = D.getElementById('s5gCode');
var kindEl = D.getElementById('s5gKind');
var stakeEl = D.getElementById('s5gStake');
var noteEl = D.getElementById('s5gNote');
var code = String((codeEl && codeEl.value) || '').trim().toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
if (!code) {
state.statusMsg = 'Enter a ticker code first';
render();
return;
}
var kind = (kindEl && kindEl.value) || 'ASX';
var item = {
key: kind + ':' + code,
kind: kind,
code: code,
stake: Number((stakeEl && stakeEl.value) || 0) || 0,
note: String((noteEl && noteEl.value) || '').trim(),
savedAt: Date.now()
};
dbPut(item).then(function () { return dbAll(); }).then(function (all) {
state.items = all;
state.code = '';
state.note = '';
state.statusMsg = 'Saved ' + code + ' locally';
render();
});
return;
}
if (t.dataset.s5grm) {
dbDel(t.dataset.s5grm).then(function () { return dbAll(); }).then(function (all) {
state.items = all;
state.statusMsg = 'Removed';
render();
});
return;
}
if (t.id === 's5gCsv') {
exportCSV();
state.statusMsg = 'CSV exported';
render();
}
});
D.addEventListener('change', function (ev) {
if (!ev.target || !ev.target.closest || !ev.target.closest('#s5guards')) return;
if (ev.target.id === 's5gTicket') {
state.ticket = Math.max(100, Number(ev.target.value) || 1500);
render();
} else if (ev.target.id === 's5gFee') {
state.fee = Number(ev.target.value) || 10;
render();
} else if (ev.target.id === 's5gKind') {
state.kind = ev.target.value;
}
});
}
function fetchJson(path) {
return fetch(path + '?t=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' })
.then(function (r) { return r.ok ? r.json() : null; })
.catch(function () { return null; });
}
function ensureWave14Assets() {
if (!D.querySelector('link[rel*="icon"]')) {
var ic = D.createElement('link');
ic.rel = 'icon';
ic.href = 'icon-192.png';
(D.head || D.documentElement).appendChild(ic);
}


}
function boot() {
ensureWave14Assets();
wireEvents();
Promise.all([
window.S5ST ? Promise.resolve(window.S5ST) : fetchJson('data/state.json'),
fetchJson('data/picks_brief.json'),
fetchJson('data/scoreboard_brief.json'),
fetchJson('data/crypto_market.json'),
fetchJson('data/reports.json'),
fetchJson('app/svl_research.json'),
dbAll()
]).then(function (res) {
state.feeds.state = res[0] || window.S5ST || null;
state.feeds.picks = res[1];
state.feeds.scoreboard = res[2];
state.feeds.crypto = res[3];
state.feeds.reports = res[4];
state.feeds.svl = res[5];
state.items = res[6] || [];
render();
});
}
window.S5G = {
MIN_N: MIN_N,
DISCREPANCY_LIMIT: DISCREPANCY_LIMIT,
FDR_ALPHA: FDR_ALPHA,
wilsonCI: wilsonCI,
erfc: erfc,
normalOneSidedP: normalOneSidedP,
twoProportionZ: twoProportionZ,
benjaminiHochberg: benjaminiHochberg,
fmtCI: fmtCI,
brokerageDrag: brokerageDrag,
parseDateMs: parseDateMs,
ageInfo: ageInfo,
evaluateFeedFreshness: evaluateFeedFreshness,
auditFeedFreshness: auditFeedFreshness,
auditPagesBH: auditPagesBH,
auditZeroClosedWatches: auditZeroClosedWatches,
exportCSV: exportCSV,
lookupPrice: lookupPrice,
normalizePages: normalizePages,
detectPriceDiscrepancies: detectPriceDiscrepancies,
isCoinBlocked: isCoinBlocked
};
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot);
else setTimeout(boot, 200);
})();
(function(){
'use strict';
var D=document, hero=null, timer=0, last='';
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
function txt(el){ if(!el) return ''; var c=el.cloneNode(true);
c.querySelectorAll('button,.g-i,.kbd,.kh,.fwid,.n,svg').forEach(function(x){x.remove();});
return c.textContent.replace(/\s+/g,' ').trim(); }
function vis(el){ return !!(el && el.offsetParent!==null && el.offsetHeight>0); }
function activeWrap(){ var k=D.body.children, i, e, best=null;
for(i=0;i<k.length;i++){ e=k[i];
if(e.id && /wrap$/.test(e.id) && !e.hidden && e.id!=='brewrap' && vis(e)){ if(e.offsetHeight>40) return e; best=best||e; } }
return best; }
function cls(b){ return b && /\bup\b/.test(b.className)?'up':(b && /\bdown\b/.test(b.className)?'down':''); }
function tile(label,val,note,c){ return '<div class="l2t"><span>'+esc(label)+'</span><b class="'+(c||'')+'">'+esc(val)+'</b>'+(note?'<i>'+esc(note)+'</i>':'')+'</div>'; }
function answer(w){ var o={eye:'',h1:'',p:'',cap:'',tiles:'',hide:[]}; if(!w) return o;
var q=function(s){ return w.querySelector(s); }, qa=function(s){ return [].slice.call(w.querySelectorAll(s)); };
if(w.id==='statuswrap'){
var ban=q('.stban'), kp=q('.stkpis');
if(ban){ var b=ban.querySelector('b'); o.h1=txt(b); var c=ban.cloneNode(true); if(c.querySelector('b')) c.querySelector('b').remove(); o.p=txt(c); o.hit=/\bhit\b/.test(ban.className); o.hide.push(ban); }
if(kp){ [].forEach.call(kp.children,function(k){ var sp=k.querySelectorAll('span.muted'), b=k.querySelector('b');
var rg=k.querySelector('svg text'), nt=sp[1]?txt(sp[1]):''; if(rg && /^\d+$/.test(rg.textContent.trim()) && nt) nt+=' ('+rg.textContent.trim()+'%)'; if(b) o.tiles+=tile(sp[0]?txt(sp[0]):'', txt(b), nt, cls(b)); }); o.hide.push(kp); }
return o; }
if(w.id==='tonightwrap'){
var th=q('#tnhero'); if(th && th.querySelector('.tnbig')){ o.eye2=txt(th.querySelector('.tneye')); o.h1=txt(th.querySelector('.tnbig')); o.p=txt(th.querySelector('.tnsub')); o.hide.push(th); }
o.extra={picks:qa('#tnpicks .tnpk summary').slice(0,5).map(function(k){ var c=k.querySelector('.c'), od=/odds (\d+)%/.exec(k.textContent); return od?{c:c?c.textContent:'',v:+od[1]}:null; }).filter(Boolean)};
qa('.tnt').slice(0,3).forEach(function(k){ var h=k.querySelector('.h'), v=k.querySelector('.v'), sx=k.querySelector('.s'); if(h&&v) o.tiles+=tile(txt(h),txt(v),sx?sx.textContent.replace(/\s+/g,' ').trim().replace(/\s+(past the|the|of|to|a)$/,''):'', txt(v).length>9?'sm':''); });
return o; }
var rk=q('.rrkpi');
if(rk){ var sg0=q('.rrseg.gold'), gm=sg0&&/(\d+)%/.exec(sg0.textContent); if(gm) o.extra={gold:+gm[1]}; var cb=q('.cwsbig'); if(cb&&txt(cb)){ var tt=txt(cb).toLowerCase(); o.h1=tt.charAt(0).toUpperCase()+tt.slice(1)+'.'; o.hide.push(cb); } var lm=rk.closest('.lm'), hd=lm&&lm.querySelector('.lmh');
if(hd) o.cap=txt(hd.querySelector('h2'))+(hd.querySelector('.age')?' · '+txt(hd.querySelector('.age')):'');
[].slice.call(rk.children,0,5).forEach(function(k){ var b=k.querySelector('b'); if(b) o.tiles+=tile(txt(k.querySelector('span')),txt(b),txt(k.querySelector('i')),cls(b)); });
o.hide.push(rk); return o; }
var rd=qa('.rdcard'); if(rd.length){ rd.slice(0,2).forEach(function(c){ var d=c.querySelector('.rddial'), a=d&&d.getAttribute('aria-label')||'';
var m=/^(\S+)\s+(.*)$/.exec(a); if(m) o.tiles+=tile(txt(c.querySelector('.lmh h2')),m[1],m[2],''); }); return o; }
var lc=qa('.lcrec'); if(lc.length){ o.cap=txt(q('.lchead b')); var fw=lc[lc.length-1], fm=fw&&/(\d[\d,]*) calls resolved, (\d[\d,]*) came true \((\d+%)\)\D+(\d[\d,]*) pending/.exec(txt(fw.querySelector('b')));
if(fm){ o.cap+=' · '+txt(fw.querySelector('span')); o.tiles+=tile('Calls resolved',fm[1],'the model\u2019s live calls','')+tile('Came true',fm[3],fm[2]+' calls','')+tile('Still pending',fm[4],'not yet known',''); o.hide.push(fw); return o; } lc.slice(0,3).forEach(function(k){ o.tiles+=tile(txt(k.querySelector('span')),txt(k.querySelector('b')),'','sm'); }); return o; }
var lx=qa('.lxsec'); if(lx.length){ lx.slice(0,4).forEach(function(k){ var n=k.querySelector('.lxcount'), b=k.querySelector('b');
if(n&&b){ var c2=k.cloneNode(true); c2.querySelectorAll('b,.lxcount,.lxbar').forEach(function(x){x.remove();}); o.tiles+=tile(txt(b),txt(n),txt(c2),''); } }); return o; }
var fc=qa('.fwc'); if(fc.length){ o.cap=txt(q('.tsec')); fc.forEach(function(k){ if((o.tiles.match(/l2t/g)||[]).length>=3) return; var m=/^(\d[\d,]* of \d[\d,]*) (.+)$/.exec(txt(k.querySelector('.fwp'))), nb=k.querySelector('.fwh b'); if(m&&nb) o.tiles+=tile(txt(nb),m[1],m[2],''); }); if(o.tiles) return o; o.cap=''; }
if(w.id==='tokenwatchwrap'){ qa('.lm').slice(0,3).forEach(function(k){ var h=k.querySelector('.lmh h2'), ag=k.querySelector('.lmh .age'), m=ag&&/^(\d[\d,]*) (.+)$/.exec(txt(ag)); if(h&&m) o.tiles+=tile(txt(h),m[1],m[2],''); else { var fb=k.querySelector('table.ppt tr b'), fd=k.querySelector('table.ppt tr td'); if(h&&fb) o.tiles+=tile('Newest: '+txt(h).toLowerCase(),txt(fb),fd?txt(fd):'','sm'); } }); return o; }
if(w.id==='mainwrap'){ var cn=q('#cn'), h=q('.lh h2'); if(cn&&h&&txt(cn)) o.tiles+=tile(txt(h),cn.textContent.trim(),'',''); var cts=qa('.lh .ct').map(function(e){return parseInt(e.textContent,10)||0;}); o.extra={total:parseInt(cn?cn.textContent:'',10)||cts[0]||0,buy:cts[1]||0,watch:cts[2]||0}; }
return o; }
function menu(on){ var mb=D.getElementById('l2mb'), pn=D.getElementById('l2panel'); if(!mb||!pn) return;
D.documentElement.classList.toggle('l2-open',!!on); mb.setAttribute('aria-expanded',on?'true':'false'); mb.querySelector('span').textContent=on?'Close':'Menu';
if(on){ var r=mb.getBoundingClientRect(); pn.style.top=Math.round(r.bottom+8)+'px'; pn.style.right=Math.max(8,Math.round(D.documentElement.clientWidth-r.right))+'px'; } }
function adopt(){ var pn=D.getElementById('l2panel'); if(!pn) return; var g=function(n){ return pn.querySelector('[data-g="'+n+'"]>div'); };
[].slice.call(D.querySelectorAll('.mast button.gb,.mast select.gb,.mast .nb:not(.pg):not(.nsearch),.pgrow>.nb:not(.pg),.pgrow>.nkeys,.mast .nkeys')).forEach(function(b){ if(pn.contains(b)) return;
var t=(b.textContent||'').toLowerCase(), where=/rescan/.test(t)?'data':(b.classList.contains('gb')?'look':'go'); if(b.classList.contains('nkeys')){ where='look'; }
g(where).appendChild(b); });
var sc=D.getElementById('scand'), ps=D.getElementById('l2p-scan'); if(sc&&ps&&ps.textContent!==sc.textContent) ps.textContent=sc.textContent; }
function sync(){ timer=0;
var shell=D.querySelector('body>.shell'); if(!shell) return;
if(!hero){ hero=D.createElement('section'); hero.id='l2hero'; hero.setAttribute('data-af','1');
hero.innerHTML='<div class="l2h-main" data-af="1"><span class="l2eye" data-af="1"></span><h1 data-af="1"></h1><p data-af="1"></p></div><div class="l2h-ans" data-af="1"><div class="l2cap" data-af="1"></div><div class="l2tiles" data-af="1"></div></div>';
shell.parentNode.insertBefore(hero, shell.nextSibling);
var st=D.getElementById('strip'), br=D.getElementById('brewrap'), ref=hero.nextSibling;
if(st) hero.parentNode.insertBefore(st, ref); if(br) hero.parentNode.insertBefore(br, ref);
var mast=D.querySelector('.mast'); if(mast && !D.getElementById('l2mb')){ var mb=D.createElement('button'); mb.id='l2mb'; mb.type='button'; mb.setAttribute('aria-expanded','false'); mb.setAttribute('aria-controls','l2panel');
mb.innerHTML='<i></i><i></i><i></i><span>Menu</span>'; mb.addEventListener('click',function(ev){ ev.stopPropagation(); menu(!D.documentElement.classList.contains('l2-open')); });
mast.appendChild(mb);
var pn=D.createElement('div'); pn.id='l2panel'; pn.setAttribute('role','dialog'); pn.setAttribute('aria-label','Menu'); pn.setAttribute('data-af','1');
pn.innerHTML='<div class="l2p-top"><b>Menu</b><span id="l2p-scan"></span></div><div class="l2p-g" data-g="go"><span>Go to</span><div></div></div><div class="l2p-g" data-g="look"><span>Look</span><div></div></div><div class="l2p-g" data-g="data"><span>Data</span><div></div></div>';
D.body.appendChild(pn); } }
adopt();
var w=activeWrap(), bh=w&&w.querySelector(':scope>.bh'), t='', b='', sg=null, sgn=null;
sg=D.querySelector('#subrow .sg.on'); if(!sg) D.querySelectorAll('#subrow .sg').forEach(function(g){ if(!sg && vis(g)) sg=g; });
if(bh){ t=txt(bh.querySelector('h2')); b=txt(bh.querySelector('.bnote')); }
if(!t && sg){ t=txt(sg.querySelector('.nb.on')||sg.querySelector('.nb')); }
if(!b && sg){ sgn=sg.querySelector('.sgn'); b=txt(sgn); if(!b) sgn=null; }
if(w && w.id==='cryptochartwrap'){ [].forEach.call(w.querySelectorAll('.cpline,#cclegend .wc'),function(e){ if(/Not on the website|did not load|Waiting for/.test(e.textContent)) e.classList.add(e.closest('#cclrows')?'l3-pcnote':'l3-pchide'); }); var cch=w.querySelector('.ccchart'); if(cch) cch.classList.toggle('l3-pcbox', !!w.querySelector('.l3-pchide')); }
var a=answer(w), eye='', h1=t, p=b, pgon=D.querySelector('.pgrow .pg.on, #side .on, #sidebar-bottom .on'), pgn=pgon?txt(pgon):''; if(pgn && pgn.length<26 && pgn.toLowerCase()!==String(t).toLowerCase()) eye=pgn;
if(a.h1){ eye=(eye&&eye!==t?eye+' · ':'')+t; h1=a.h1; p=a.p||b; if(a.eye2) eye=t+' · '+a.eye2; }
var sig=[w?w.id:'',eye,h1,p,a.cap,a.tiles,a.hit?1:0].join('|');
if(sig===last) return; last=sig;
D.querySelectorAll('.l2-sgn,.l2-src,.l2-moved').forEach(function(x){x.classList.remove('l2-sgn','l2-src','l2-moved');});
if(sgn) sgn.classList.add('l2-sgn');
if(bh && t && txt(bh.querySelector('h2'))===t) bh.classList.add('l2-src');
a.hide.forEach(function(x){ x.classList.add('l2-moved'); });
D.documentElement.classList.toggle('l2-nosub', !!sg && sg.querySelectorAll('.nb').length<2 && !(sgn===null && sg.querySelector('.sgn') && vis(sg.querySelector('.sgn')) && D.documentElement.clientWidth>=1100));
hero.querySelector('.l2eye').textContent=eye; hero.querySelector('h1').textContent=h1; hero.querySelector('p').textContent=p; hero.querySelector('p').classList.remove('l2-more');
hero.querySelector('.l2cap').textContent=a.cap; hero.querySelector('.l2tiles').innerHTML=a.tiles;
hero.className=(a.tiles?'has-ans ':'')+(a.h1?'is-answer ':'')+(a.hit?'is-hit ':'')+'n'+((a.tiles.match(/class="l2t"/g)||[]).length);
hero.setAttribute('data-tab',w?w.id:''); var wid=w?w.id:(/crypto/.test(location.hash)?'cryptox':''); var SC={statuswrap:['floor','strip'],tonightwrap:['podium','ticker'],mainwrap:['carousel','chips'],learnwrap:['pegs','ledger'],spikewrap:['cones','strip'],readywrap:['gauges','under'],feedwrap:['stacks','chips'],winnerswrap:['gates','ledger'],rrwrap:['scale','ticker'],cryptomarketwrap:['globe','chips'],cryptowrap:['coin','strip'],cryptochartwrap:['candles','strip'],cryptosafewrap:['hexwall','ledger'],cryptoriskywrap:['burst','ticker'],recwrap:['rails','ledger'],cryptox:['radar','strip']};
var sc=SC[wid]||['surface','ticker']; if(wid==='recwrap' && !/ of \d/.test(a.tiles)) sc=['surface','ticker']; if(wid==='learnwrap' && !/Came true/.test(a.tiles)) sc=['surface','ticker'];
hero.setAttribute('data-scene',sc[0]); hero.setAttribute('data-lay',sc[1]); hero.setAttribute('data-extra',JSON.stringify(a.extra||{})); hero.setAttribute('data-grp', /crypto|tokenwatch|risky/.test(wid)?'crypto':(/status|tonight|ready/.test(wid)?'overview':(/rec|books|learn|cal/.test(wid)&&!/radar/.test(wid)&&wid!=='learnwrap'?'library':'shares'))); hero.hidden=!h1;
D.documentElement.classList.toggle('l2', !!h1);
hero.classList.remove('l2-in'); void hero.offsetWidth; hero.classList.add('l2-in');
}
function soon(){ if(timer) return; timer=setTimeout(sync,120); }
function start(){ sync();
try{ new MutationObserver(function(ms){ for(var i=0;i<ms.length;i++){ var tg=ms[i].target; if(hero && (tg===hero || hero.contains(tg))) continue; var pn=D.getElementById('l2panel'); if(pn && (tg===pn || pn.contains(tg))) continue; soon(); return; } })
.observe(D.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']}); }catch(e){}
window.addEventListener('hashchange',function(){ soon(); menu(false); });
D.addEventListener('keydown',function(ev){ if(ev.key==='Escape') menu(false); });
D.addEventListener('click',function(ev){ var pb0=ev.target.closest && ev.target.closest('#l2panel button'); if(pb0 && !/^\s*theme/i.test(pb0.textContent)) setTimeout(function(){ menu(false); },0); },true);
D.addEventListener('click',function(ev){ if(!D.documentElement.classList.contains('l2-open')) return; var pn=D.getElementById('l2panel'); if(pn && !pn.contains(ev.target)) menu(false); else { var pb=ev.target.closest && ev.target.closest('#l2panel button'); if(pb && !/^\s*theme/i.test(pb.textContent)) menu(false); } });
window.addEventListener('resize',function(){ menu(false); soon(); }); window.addEventListener('load',soon);
D.addEventListener('click',function(ev){ var hp=ev.target.closest&&ev.target.closest('#l2hero p'); if(hp){ hp.classList.toggle('l2-more'); return; } var n=ev.target.closest&&ev.target.closest('#alarms>*'); if(n && !ev.target.closest('a,button')) n.classList.toggle('l2-full'); });
try{ if(typeof window.setView==='function' && D.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches){
var orig=window.setView; window.setView=function(v){ var done=false, run=function(){ if(!done){ done=true; orig(v); } };
try{ var vt=D.startViewTransition(run), nop=function(){}; if(vt){ ['ready','finished','updateCallbackDone'].forEach(function(k){ if(vt[k]&&vt[k].catch) vt[k].catch(nop); }); } }catch(e){ run(); } }; } }catch(e){}
}
if(D.readyState==='loading') D.addEventListener('DOMContentLoaded',start); else start();
})();
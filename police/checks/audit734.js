// v7.3.4 자체 검수: 피클 검수 항목을 앱 전체에 그대로 재현 (되짚기 · 1줄 OX 선지 해설 · 카드 · 글자 대비)
// node audit734.js <앱 폴더> [out.json]
const {chromium,devices}=require('playwright');const fs=require('fs'),path=require('path');
const ROOT=process.argv[2], OUT=process.argv[3];
const MT={'.html':'text/html','.js':'application/javascript','.css':'text/css'};
const HOOK="\nwindow.__A={D:D,recallRow:recallRow,recallHtml:recallHtml,oxLineFor:oxLineFor,policeCards:policeCards,isNegQ:isNegQ,negStmt:negStmt,stemItems:stemItems,stemTopic:stemTopic,cardSplitOk:(typeof cardSplitOk==='function'?cardSplitOk:null),fixHead:(typeof fixHead==='function'?fixHead:function(x){return x;}),STMT_END:STMT_END};\n})();";
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});
await ctx.route('http://app.test/**',r=>{const u=new URL(r.request().url());const f=path.join(ROOT,decodeURIComponent(u.pathname));
 if(fs.existsSync(f)&&fs.statSync(f).isFile()){let body=fs.readFileSync(f);if(path.basename(f)==='app.js'){let s=body.toString();const k=s.lastIndexOf('\n})();');s=s.slice(0,k)+HOOK+s.slice(k+6);body=s;}
 r.fulfill({status:200,body,contentType:MT[path.extname(f)]||'application/octet-stream'});}else r.fulfill({status:404,body:''});});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://app.test/index.html');await p.waitForTimeout(1200);
const out=await p.evaluate(()=>{const A=window.__A;const Qs=A.D.questions.filter(q=>q.s!=='gtelp');
 const N=x=>String(x||'').replace(/\[\[|\]\]/g,'').replace(/[\s.,·ㆍ‧'"“”‘’「」｢｣()（）]/g,'');
 const PRT=/^(?:은|는|을|를|에는|에서는|에서|에게|에|과|와|의|도|으로|로|이|가)\s/;
 const o={recall:{rows:0,none:0,prt:[],same:[],sameN:0,negStmtWrong:0,negNoFix:0,negKeyIsAns:0,tokRows:0,tokItemsHidden:[]},ox:{lines:0,prt:[]},cards:{n:0,vOnly:[],prt:[],junk:[],splitNonTruth:[]},contrast:{}};
 Qs.forEach(q=>{
  // ── 되짚기
  let r=null;try{r=A.recallRow(q);}catch(e){o.err=(o.err||0)+1;}
  if(!r){o.recall.none++;}else{o.recall.rows++;
   if(PRT.test(r.key)&&!/^(이|가)\s/.test(r.key))o.recall.prt.push(q.i+' | '+r.key.slice(0,50));
   if(/^(이|가)\s/.test(r.key)&&!/^이 (보기|법|조|항|경우|문제|이론|원리|의무|사건|판례|규정|사례|학자|제도|처분|죄|범죄|모델|원칙|단계|유형|개념|견해|기간|때|점|주장|설명|내용|명령|행위|조치|요건)/.test(r.key))o.recall.prt.push('?? '+q.i+' | '+r.key.slice(0,50));
   if(N(r.key)===N(r.clue)){o.recall.sameN++;if(o.recall.same.length<30)o.recall.same.push(q.i);}
   if(r.neg){const ans=String(q.o[q.a]);if(r.neg===1&&!A.negStmt(q))o.recall.negStmtWrong++;if(!r.key)o.recall.negNoFix++;if(N(r.key)===N(ans))o.recall.negKeyIsAns++;}
   const hasItems=/[㉠-㉩]/.test(q.q)&&A.stemItems(q.q).length>=2;
   if(r.items&&r.items.some(t=>/^(?:은|는|이|가|을|를|과|와|의|에|로|으로|에서|[)）>〉])(?:\s|$)|^[)）>〉]/.test(t)))(o.recall.itemJunk=o.recall.itemJunk||[]).push(q.i);
   if(/[(（<〈＜]\s*$/.test(r.clue||''))(o.recall.clueJunk=o.recall.clueJunk||[]).push(q.i);
   if(r.items&&r.items.length){const am=String(q.o[q.a]||'').match(/[㉠-㉩]/g)||[];const it=r.items.join(' ');if(am.some(m=>it.indexOf(m)<0))(o.recall.ansMkHidden=o.recall.ansMkHidden||[]).push(q.i);}
   if(hasItems&&!A.STMT_END.test(String(q.o&&q.o[q.a]||'').trim())){o.recall.tokRows++;const shown=(r.clue||'')+' '+(r.sub||'')+' '+(r.items||[]).join(' ');const it=A.stemItems(q.q)[0];
    if(it&&shown.indexOf(it.t.slice(0,8))<0)o.recall.tokItemsHidden.push(q.i);}
  }
  // ── 선지 해설 줄 (1줄 OX·카드가 같이 씀)
  if((q.o||[]).length>=4)for(let k=0;k<4;k++){const l=A.fixHead(String(A.oxLineFor(q,k)||'').replace(/\[\[|\]\]/g,'').trim(),'이 문장');if(!l)continue;o.ox.lines++;
   if(/^[①-⑳]?(?:은|는|을|를|에는|에서는|에서|에게|에|과|와|의|으로|로)(\s|[,.]|$)/.test(l))o.ox.prt.push(q.i+'#'+(k+1)+' | '+l.slice(0,45));}
  // ── 카드
  let cs=[];try{cs=A.policeCards(q)||[];}catch(e){}
  cs.forEach(c=>{o.cards.n++;const bk=String(c.back||'');
   if(/^\s*(⭕ O|❌ X)( \((옳다|옳지 않다)\))?\s*$/.test(bk))o.cards.vOnly.push(c.id);
   const body=bk.split(' · ').slice(1).join(' · ');
   if(body&&/^[①-⑳]?\s?(?:은|는|을|를|에는|에서는|에서|에게|에|과|와|의|으로|로)\s/.test(body))o.cards.prt.push(c.id+' | '+body.slice(0,40));
   if(/(?:\(\s*[가-하]\s*\)|[<〈]\s*보\s*기\s*\d?\s*[>〉])\s*$/.test(String(c.front||'')))o.cards.junk.push(c.id+' | '+String(c.front).slice(-40));
   if(/[㉠-㉩]$/.test(c.id)){const head=q.q.split(/[㉠-㉩]/)[0];
    if(!/(옳|틀|적절|잘못|바르|맞는|타당|올바)/.test(head)||/(같은|동일한)\s*학파|<\s*보\s*기\s*2\s*>/.test(q.q)||(/학파/.test(head)&&!A.stemTopic(q.q)))
     o.cards.splitNonTruth.push(c.id);}
  });
 });
 o.recall.prtN=o.recall.prt.length;o.ox.prtN=o.ox.prt.length;o.cards.vOnlyN=o.cards.vOnly.length;o.cards.prtN=o.cards.prt.length;o.cards.junkN=o.cards.junk.length;
 o.cards.splitNonTruthQ=[...new Set(o.cards.splitNonTruth.map(x=>x.replace(/[㉠-㉩]$/,'').replace(/^q-/,'')))];
 o.recall.tokItemsHiddenN=o.recall.tokItemsHidden.length;o.recall.tokItemsHidden=o.recall.tokItemsHidden.slice(0,10);o.recall.same=o.recall.same.slice(0,12);
 // ── 글자 대비 (되짚기 상자를 실제로 그려서 잰다)
 const negQ=Qs.find(q=>{const r=A.recallRow(q);return r&&r.neg===1;}), tokQ=Qs.find(q=>/[㉠-㉩]/.test(q.q)&&A.recallRow(q));
 const box=document.createElement('div');box.innerHTML=A.recallHtml([negQ,tokQ]);document.body.appendChild(box);
 box.querySelectorAll('details').forEach(d=>d.open=true);
 const lum=c=>{const m=c.match(/[\d.]+/g).map(Number);const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return [0.2126*f(m[0])+0.7152*f(m[1])+0.0722*f(m[2]),m[3]==null?1:m[3],m];};
 const bgOf=el=>{let layers=[];for(let e=el;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;const m=c.match(/[\d.]+/g);if(!m)continue;const a=m[3]==null?1:Number(m[3]);if(a>0)layers.push([Number(m[0]),Number(m[1]),Number(m[2]),a]);if(a>=1)break;}
  let col=[17,22,34];for(let i=layers.length-1;i>=0;i--){const L=layers[i];col=col.map((v,j)=>L[j]*L[3]+v*(1-L[3]));}return 'rgb('+col.map(Math.round).join(',')+')';};
 const ratio=(fg,bg)=>{const a=lum(fg),bb=lum(bg);let fgc=a[2];if(a[1]<1){const bc=bb[2];fgc=fgc.slice(0,3).map((v,j)=>v*a[1]+bc[j]*(1-a[1]));return ratio('rgb('+fgc.join(',')+')',bg);}const L1=Math.max(a[0],bb[0]),L2=Math.min(a[0],bb[0]);return Math.round((L1+0.05)/(L2+0.05)*100)/100;};
 ['.rc-neg','.rc-q','.rc-sub','.rc-fixk','.rc-a','.rc-h i'].forEach(sel=>{const el=box.querySelector(sel);if(!el)return;o.contrast[sel]={fg:getComputedStyle(el).color,bg:bgOf(el),ratio:ratio(getComputedStyle(el).color,bgOf(el))};});
 box.remove();
 return o;});
out.errs=errs;
const s=JSON.stringify(out,null,1);if(OUT)fs.writeFileSync(OUT,s);
console.log(JSON.stringify({recall:{rows:out.recall.rows,none:out.recall.none,prtN:out.recall.prtN,sameN:out.recall.sameN,negStmtWrong:out.recall.negStmtWrong,negNoFix:out.recall.negNoFix,negKeyIsAns:out.recall.negKeyIsAns,tokRows:out.recall.tokRows,tokItemsHiddenN:out.recall.tokItemsHiddenN,ansMkHidden:(out.recall.ansMkHidden||[]).length,itemJunk:(out.recall.itemJunk||[]).length,clueJunk:(out.recall.clueJunk||[]).length},ox:{lines:out.ox.lines,prtN:out.ox.prtN},cards:{n:out.cards.n,vOnlyN:out.cards.vOnlyN,prtN:out.cards.prtN,junkN:out.cards.junkN,splitNonTruthQ:out.cards.splitNonTruthQ.length},contrast:Object.fromEntries(Object.entries(out.contrast).map(([k,v])=>[k,v.ratio])),errs:errs},null,1));
await b.close();})();

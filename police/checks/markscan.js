// 동그라미(hl-o)·세모(hl-t)·밑줄(hl-u) 전수 스캔 — 문제은행 해설(expHtml) + 자료실 OX 해설(lrExpHtml)
// node markscan.js <앱 폴더> <out.json>
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const ROOT=process.argv[2], OUT=process.argv[3];
const MT={'.html':'text/html','.js':'application/javascript','.css':'text/css'};
const HOOK="\nwindow.__M={D:D,expHtml:expHtml,lrExpHtml:(typeof lrExpHtml==='function'?lrExpHtml:null)};\n";
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});
await ctx.route('http://app.test/**',r=>{const u=new URL(r.request().url());const f=path.join(ROOT,decodeURIComponent(u.pathname));
 if(fs.existsSync(f)&&fs.statSync(f).isFile()){let body=fs.readFileSync(f);if(path.basename(f)==='app.js'){let s=body.toString();const k=s.lastIndexOf('\n})();');s=s.slice(0,k)+HOOK+s.slice(k);body=Buffer.from(s);}
 r.fulfill({status:200,body,contentType:MT[path.extname(f)]||'application/octet-stream'});}else r.fulfill({status:404,body:''});});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://app.test/index.html');await p.waitForTimeout(1200);
if(errs.length)console.log('PAGEERR',errs.slice(0,3));
const out=await p.evaluate(()=>{const M=window.__M;if(!M)return {rows:[],err:-1};const rows=[];let err=0;
 function grab(id,html){const d=document.createElement('div');d.innerHTML=html;
  d.querySelectorAll('mark').forEach(m=>{const c=m.className;const sh=/\bhl-o\b/.test(c)?'o':/\bhl-t\b/.test(c)?'t':/\bhl-u\b/.test(c)?'u':'';if(!sh)return;
   let nx='';let n=m.nextSibling;while(n&&nx.length<12){nx+=n.textContent||'';n=n.nextSibling;}
   let pv='';n=m.previousSibling;while(n&&pv.length<12){pv=(n.textContent||'')+pv;n=n.previousSibling;}
   rows.push({id,sh,col:/hl-pos/.test(c)?'p':/hl-neg/.test(c)?'n':'?',kw:/\bkw\b/.test(c)?1:0,w:m.textContent,nx:nx.slice(0,12),pv:pv.slice(-12)});});}
 M.D.questions.forEach(q=>{if(q.s==='gtelp')return;let h='';try{h=M.expHtml(q,null,false);}catch(e){try{h=M.expHtml(q,{},false);}catch(e2){err++;}}grab(q.i,h||'');});
 [].concat(window.LIBCRIM||[],window.LIBPARK||[]).forEach(bk=>{(bk.x||[]).forEach(it=>{if(it.k!=='s'||!it.e)return;let h='';if(!M.lrExpHtml){err++;return;}try{h=M.lrExpHtml(it,bk.i);}catch(e){err++;}grab(bk.i+'#'+it.n,h||'');});});
 return {rows,err};});
out.errs=errs;fs.writeFileSync(OUT,JSON.stringify(out));
const R=out.rows;const c={o:0,t:0,u:0};R.forEach(r=>c[r.sh]++);
const FOLL=/^\s?(?:[이가은는도]\s?)?(?:없|아니|않|못)/;
const shapeFoll=R.filter(r=>r.sh!=='u'&&FOLL.test(r.nx));
console.log(JSON.stringify({o:c.o,t:c.t,u:c.u,err:out.err,pageErrs:errs.length,shapeThenNeg:shapeFoll.length}));
shapeFoll.slice(0,40).forEach(r=>console.log('  ',r.id,r.sh,r.col,r.kw?'kw':'','['+r.w+']',r.nx));
await b.close();})();

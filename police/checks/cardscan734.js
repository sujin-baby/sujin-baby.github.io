const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const ROOT=process.argv[2];
const MT={'.html':'text/html','.js':'application/javascript','.css':'text/css'};
const HOOK="\nwindow.__A={D:D,policeCards:policeCards,isNegQ:isNegQ};\n})();";
(async()=>{const b=await chromium.launch();const ctx=await b.newContext();
await ctx.route('http://app.test/**',r=>{const u=new URL(r.request().url());const f=path.join(ROOT,decodeURIComponent(u.pathname));
 if(fs.existsSync(f)&&fs.statSync(f).isFile()){let body=fs.readFileSync(f);if(path.basename(f)==='app.js'){let s=body.toString();const k=s.lastIndexOf('\n})();');s=s.slice(0,k)+HOOK+s.slice(k+6);body=s;}
 r.fulfill({status:200,body,contentType:MT[path.extname(f)]||'application/octet-stream'});}else r.fulfill({status:404,body:''});});
const p=await ctx.newPage();await p.goto('http://app.test/index.html');await p.waitForTimeout(1000);
const o=await p.evaluate(()=>{const A=window.__A;const N=x=>String(x||'').replace(/\[\[|\]\]/g,'').replace(/[\s.,·ㆍ‧'"“”‘’「」｢｣()（）]/g,'');
 const res={ansOnly:[],ansOnlyNeg:0,cutFront:[],noWhy:[],samples:[]};
 A.D.questions.filter(q=>q.s!=='gtelp').forEach(q=>{A.policeCards(q).forEach(c=>{const ans=String(q.o[q.a]||'');
  if(N(c.back)===N(ans)||N(c.back)===N('정답'+ans)){res.ansOnly.push(q.i);if(A.isNegQ(q))res.ansOnlyNeg++;}
  if(c.back.indexOf('정답 '+'①②③④⑤⑥⑦⑧⑨⑩'.charAt(q.a)+' '+String(ans).replace(/\s+/g,' ').trim().slice(0,10))===0){if(c.back.indexOf(' · ')<0)res.noWhy.push(q.i);else if(res.samples.length<14&&(res.samples.length%2===0?A.isNegQ(q):true))res.samples.push((A.isNegQ(q)?'NEG ':'POS ')+q.i+' | '+c.back.slice(0,170));}
  if(/(과|와|및|의|에 대한 내용과)$/.test(c.front.trim()))res.cutFront.push(c.id+' | '+c.front.slice(-40));});});
 res.ansOnlyN=res.ansOnly.length;res.ansOnly=res.ansOnly.slice(0,25);return res;});
console.log(JSON.stringify(o,null,1));await b.close();})();

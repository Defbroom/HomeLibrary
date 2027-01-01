const fs=require("fs"),vm=require("vm"),assert=require("assert");
const path=require("path"),root=path.resolve(__dirname,"..");
class E{
 constructor(t="div"){this.tagName=t;this.childNodes=[];this.events={};this.textContent="";this.className="";this.value="";this.open=false;this.classList={add:(s)=>this.className+=" "+s};}
 append(...n){this.childNodes.push(...n);}
 replaceChildren(...n){this.childNodes=n;}
 hasChildNodes(){return this.childNodes.length>0;}
 addEventListener(t,f){this.events[t]=f;}
 setAttribute(k,v){this[k]=v;}
 setCustomValidity(v){this.validity=v;}
 reportValidity(){}
}
const els=new Map(["query","filters","results","count","tag-query","tag-options","active-tag","literature-type","annotation-status","annotation-count","tag-form"].map(s=>[s,new E()]));
let ctx={console,URL,URLSearchParams,document:{getElementById:id=>els.get(id),createElement:t=>new E(t),createTextNode:t=>new E("text"),createDocumentFragment:()=>new E("fragment")},history:{replaceState(a,b,url){ctx.location.href=url;ctx.location.hash=new URL(url).hash}},location:{href:"file:///C:/Codex%20projects/Home%20Library/index.html",hash:""},addEventListener(t,f){this.events[t]=f},events:{}};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const sources=[...html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"/g)].map(x=>x[1]);
for(const src of sources)vm.runInContext(fs.readFileSync(path.join(root,src),"utf8"),ctx,{filename:src});
function val(t){return vm.runInContext(t,ctx)}
assert.equal(val("books.length"),2439);assert.equal(val("books.filter(b=>b.annotation).length"),2021);assert.equal(val("books.filter(b=>b.review).length"),418);
const cards=()=>{function walk(x){return (x.className==="card"?[x]:[]).concat(x.childNodes.flatMap(walk));}return walk(els.get("results"))};
assert.equal(cards().length,2439);
const groupNames=()=>els.get("results").childNodes[0].childNodes.map(g=>g.childNodes[0].textContent);
const names=val("window.LIBRARY.cabinets.map(c=>c.name)");
const prior=names.slice().sort((a,b)=>a.localeCompare(b,"ru",{numeric:true}));
const expected=[names[4],...prior.filter(n=>n!==names[4]&&n!==names[2]),names[2]];
assert.deepEqual(groupNames(),expected);
const cabinetSelect=els.get("filters").childNodes.find(f=>f.childNodes[1]?.id==="filter-cabinetId").childNodes[1];
assert.deepEqual(cabinetSelect.childNodes.slice(1).map(o=>o.textContent),expected);
console.log("Cabinet order:",groupNames().join(" | "));

assert.equal(cards()[0].childNodes.find(x=>x.tagName==="details").open,false);
ctx.location.hash="#tag="+encodeURIComponent("история языка");ctx.events.hashchange();assert.equal(cards().length,98);
for(const id of ["book-2224","book-2230","book-2285","book-2421","book-2422","book-2440"])assert(cards().some(c=>c.id===id),id);
for(const id of ["book-2283","book-2162","book-2297","book-2441"])assert(!cards().some(c=>c.id===id),id);
ctx.location.hash="#tag="+encodeURIComponent("история языка")+"&status=review";ctx.events.hashchange();assert.equal(cards().length,2);
ctx.location.hash="#book=book-2421";ctx.events.hashchange();let histDetails=cards()[0].childNodes.find(x=>x.tagName==="details");assert(histDetails.className.includes("annotation-pending"));assert(histDetails.childNodes[1].childNodes.some(x=>x.className==="annotation-tags"));
ctx.location.hash="";ctx.events.hashchange();assert.equal(cards().length,2439);
console.log("History tag: 98 (96 annotated, 2 unresolved), exclusions verified");

ctx.location.hash="#book=book-2442";ctx.events.hashchange();assert.equal(cards().length,1);assert.equal(cards()[0].id,"book-2442");let details=cards()[0].childNodes.find(x=>x.tagName==="details");assert(details.open);assert(details.childNodes[1].childNodes.some(x=>x.className==="annotation-text"));
ctx.location.hash="#tag="+encodeURIComponent("морфология");ctx.events.hashchange();assert(cards().length>0);assert.equal(cards().length,val("books.filter(matches).length"));assert(val("books.filter(matches).every(b=>b.tagKeys.includes('морфология'))"));
const tagCount=cards().length;
function idsByTag(t){ctx.location.hash="#tag="+encodeURIComponent(t);ctx.events.hashchange();return cards().map(c=>c.id).sort();}
const rki=idsByTag("РКИ");assert(rki.length>0);assert.deepEqual(rki,idsByTag("русский как иностранный"));
const detective=idsByTag("детектив");assert(detective.length>65);assert.deepEqual(detective,idsByTag("детективы"));
const family=idsByTag("семья");assert(family.length>=37);
assert.equal(idsByTag("история языка").length,98);
assert(!idsByTag("история языка").includes("book-2283"));
assert(val("books.every(b=>b.tagKeys.every(t=>t===tagKey(t)))"));
assert.equal(val("annotations.tagAliases.length"),36);
console.log("Audit:",JSON.stringify({morphology:tagCount,detective:detective.length,rki:rki.length,family:family.length}));ctx.location.hash="#status=review";ctx.events.hashchange();assert.equal(cards().length,418);
ctx.location.hash="#query="+encodeURIComponent("Билли Миллиган");ctx.events.hashchange();assert(cards().length>=1);
ctx.location.hash="#book=book-0008";ctx.events.hashchange();assert.equal(cards().length,1);assert(cards()[0].childNodes.find(x=>x.tagName==="details").className.includes("annotation-pending"));
ctx.location.hash="";ctx.events.hashchange();assert.equal(cards().length,2439);
const first=cards().find(c=>c.id==="book-2442");let d=first.childNodes.find(x=>x.tagName==="details");d.open=true;d.events.toggle();let tags=d.childNodes[1].childNodes.find(x=>x.className==="annotation-tags");assert(tags);tags.childNodes[0].events.click();assert(cards().length>0);assert(cards().some(c=>c.id==="book-2442"));
console.log(JSON.stringify({sources,all:2439,annotated:2021,unresolved:418,morphologyTag:tagCount,clickedTag:val("state.tag"),clickedCount:cards().length,deepLink:ctx.location.hash},null,2));
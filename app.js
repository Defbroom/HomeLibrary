const annotations = window.LIBRARY.annotations || {entries:[],unresolved:[]};
const rowLabels = Object.fromEntries(window.LIBRARY.rows.map(row => [row.id, row.name]));
// Пользовательский порядок шкафов: особые места по ID, остальные по прежней сортировке.
const cabinetRanks = new Map(window.LIBRARY.cabinets.map(c => [c.name, c.id === "cabinet-0005" ? -1 : c.id === "cabinet-0003" ? 1 : 0]));
function compareCabinets(a,b){return (cabinetRanks.get(a) || 0)-(cabinetRanks.get(b) || 0)||a.localeCompare(b,"ru",{numeric:true});}

const positionLabels = Object.fromEntries(window.LIBRARY.positions.map(p => [p.id, p.name]));
const typeLabels = {fiction:"Художественная литература",journalism:"Публицистика",science:"Научная и учебная литература",other:"Другие"};
const normalize = v => String(v ?? "").normalize("NFC").toLocaleLowerCase("ru").replace(/ё/g,"е").replace(/\s+/g," ").trim();
// Exact whole-tag aliases only; original displayed tags are not rewritten.
const aliasCanonical = new Map(), aliasLabels = new Map();
for(const group of annotations.tagAliases || []){
  const labels=[group.canonical,...group.variants], key=normalize(group.canonical);
  aliasLabels.set(key,labels);
  for(const label of labels) aliasCanonical.set(normalize(label),key);
}
const tagKey = v => aliasCanonical.get(normalize(v)) || normalize(v);
const byId = new Map(annotations.entries.map(a => [a.bookId,a]));
const pending = new Map(annotations.unresolved.map(a => [a.bookId,a]));
const tagsFor = a => [...new Map([...(a?.keywords || []),...(a?.genres || []),...(a?.themes || []),...(a?.additionalTags || []),a?.literaryMovement].filter(Boolean).map(tag=>[normalize(tag),tag])).values()];
const rawById = new Map(window.LIBRARY.books.map(b=>[b.id,b]));
const books = window.LIBRARY.catalog.map(book => {
  const valid = a => a && a.title === (rawById.get(book.id)?.title ?? null) && (a.author ?? "") === book.author;
  const entry = byId.get(book.id);
  const review = pending.get(book.id);
  const a = valid(entry) ? entry : null;
  const unresolved = valid(review) ? review : null;
  const tags = tagsFor(a || unresolved);
  return {...book, annotation:a, review:unresolved, tags,
    tagKeys:[...new Set(tags.map(tagKey))], search:normalize([book.title,book.author,book.cabinet,book.shelf,book.notes,book.series,a?.summary,...tags,...tags.flatMap(t=>aliasLabels.get(tagKey(t))||[]),...(a?.contents || [])].join(" "))};
});
const fieldKeys=["authorId","cabinetId","shelfId","rowId","positionId","seriesId"];
const state={query:"",tag:"",type:"",status:"",book:"",authorId:"",cabinetId:"",shelfId:"",rowId:"",positionId:"",seriesId:""};
const tagNames=new Map();
for(const b of books) for(const t of b.tags) if(!tagNames.has(normalize(t))) tagNames.set(normalize(t),t);
for(const [key,labels] of aliasLabels) if(books.some(b=>b.tagKeys.includes(key))) for(const label of labels) if(!tagNames.has(normalize(label))) tagNames.set(normalize(label),label);
const sortedTags=[...tagNames.entries()].sort((a,b)=>a[1].localeCompare(b[1],"ru"));
const queryInput=document.getElementById("query"), filtersEl=document.getElementById("filters"), resultsEl=document.getElementById("results"), countEl=document.getElementById("count");
const tagInput=document.getElementById("tag-query"), tagList=document.getElementById("tag-options"), activeTag=document.getElementById("active-tag"), typeInput=document.getElementById("literature-type"), statusInput=document.getElementById("annotation-status");
const openIds=new Set();
function node(tag,text,className) { const el=document.createElement(tag); if(text!==undefined) el.textContent=text; if(className) el.className=className; return el; }
function readHash(){
  const p=new URLSearchParams(location.hash.slice(1));
  Object.keys(state).forEach(k=>{state[k]=p.get(k) || "";});
  state.tag=tagKey(state.tag);
}
function writeHash(){
  const p=new URLSearchParams();
  Object.keys(state).forEach(k=>{if(state[k])p.set(k,state[k]);});
  history.replaceState(null,"",location.href.split("#")[0]+(p.size ? "#"+p.toString() : ""));
}
function matches(book){
  if(state.book && book.id!==state.book) return false;
  if(state.tag && !book.tagKeys.includes(state.tag)) return false;
  if(state.type && book.annotation?.literatureType!==state.type) return false;
  if(state.status==="annotated" && !book.annotation) return false;
  if(state.status==="review" && !book.review) return false;
  if(state.status==="missing" && (book.annotation || book.review)) return false;
  const q=normalize(state.query);
  if(q && !book.search.includes(q)) return false;
  return fieldKeys.every(k=>!state[k] || book[k]===state[k]);
}
function bookCount(n){
  const mod10=n%10,mod100=n%100;
  return n+" "+(mod10===1 && mod100!==11?"книга":mod10>=2&&mod10<=4&&(mod100<12||mod100>14)?"книги":"книг");
}
function syncInputs(){
  queryInput.value=state.query; typeInput.value=state.type; statusInput.value=state.status;
  activeTag.replaceChildren();
  if(state.tag){
    activeTag.append(node("span","Тег: "+(tagNames.get(state.tag)||state.tag)));
    const clear=node("button","×","tag-clear");clear.type="button";clear.setAttribute("aria-label","Снять фильтр по тегу");clear.addEventListener("click",()=>chooseTag(""));activeTag.append(clear);
  }
  if(state.book){
    const clear=node("button","Показать весь каталог","tag-clear");clear.type="button";clear.addEventListener("click",()=>{state.book="";update();});activeTag.append(clear);
  }
}
function suggestTags(){
  const q=normalize(tagInput.value);
  const list=sortedTags.filter(([key])=>!q || key.includes(q)).slice(0,40);
  tagList.replaceChildren(...list.map(([key,label])=>{const el=node("option");el.value=label;return el;}));
}
function chooseTag(value){
  state.tag=tagKey(value);state.book="";tagInput.value="";suggestTags();update();
}
function update(){syncInputs();writeHash();render();}
function renderFilters(){
  const fields=[
    ["authorId","authors","Автор","Все авторы"],
    ["cabinetId","cabinets","Шкаф","Все места хранения"],
    ["shelfId","shelves","Полка","Все полки"],
    ["rowId","rows","Ряд","Все ряды"],
    ["positionId","positions","Положение","Все положения"],
    ["seriesId","series","Серия","Все серии"]
  ];
  filtersEl.replaceChildren();
  fields.forEach(([key,kind,caption,all])=>{
    const label=node("label",undefined,"filter-field"), select=node("select");select.id="filter-"+key;
    const def=node("option",all);def.value="";select.append(def);
    [...window.LIBRARY[kind]].sort((a,b)=>kind==="cabinets"?compareCabinets(a.name,b.name):a.name.localeCompare(b.name,"ru",{numeric:true})).forEach(entity=>{const opt=node("option",entity.name);opt.value=entity.id;select.append(opt);});
    select.value=state[key];select.addEventListener("change",()=>{state[key]=select.value;state.book="";update();});
    label.append(node("span",caption),select);filtersEl.append(label);
  });
  const reset=node("button","Сбросить все фильтры","reset-filters");reset.type="button";reset.addEventListener("click",()=>{Object.keys(state).forEach(k=>state[k]="");tagInput.value="";suggestTags();renderFilters();update();});filtersEl.append(reset);
}
function linkSafe(url){try{const u=new URL(url);return u.protocol==="https:"?u.href:null;}catch{return null;}}
function appendTags(body,book){
  if(book.tags.length){
    const wrap=node("div",undefined,"annotation-tags");wrap.setAttribute("aria-label","Теги книги");
    book.tags.forEach(t=>{const b=node("button",t,"annotation-tag");b.type="button";b.title="Найти книги с этим тегом";b.addEventListener("click",()=>chooseTag(t));wrap.append(b);});
    body.append(wrap);
  }
}
function fillAnnotation(body,book){
  const a=book.annotation;
  if(!a){body.append(node("p",book.review?.reason || "Для этой карточки пока нет проверенной аннотации. Все данные о книге и её расположении сохранены.","annotation-note"));appendTags(body,book);return;}
  if(a.literatureType) body.append(node("p",typeLabels[a.literatureType]||a.literatureType,"annotation-kicker"));
  if(a.summary) body.append(node("p",a.summary,"annotation-text"));
  appendTags(body,book);
  if(a.contents?.length){const list=node("ul",undefined,"annotation-contents");a.contents.forEach(t=>list.append(node("li",t)));body.append(node("h5","Содержание"),list);}
  for(const [label,value] of [["Примечание к изданию",a.contentsNote],["Уточнение",a.ownerVerificationNote]]) if(value) body.append(node("p",label+": "+value,"annotation-note"));
  if(a.sourceUrls?.length){
    const refs=node("details",undefined,"annotation-sources");refs.append(node("summary","Источники"));
    const list=node("ul");
    a.sourceUrls.forEach(u=>{const href=linkSafe(u);if(!href)return;const li=node("li"),link=node("a",new URL(href).hostname);link.href=href;link.target="_blank";link.rel="noopener noreferrer";link.title=href;li.append(link);list.append(li);});
    refs.append(list);body.append(refs);
  }
}
function card(book){
  const article=node("article",undefined,"card");article.id=book.id;
  article.append(node("h4",book.title),node("p",book.author||"Автор не указан","author"));
  const places=node("div",undefined,"place");
  [book.cabinet,book.shelf||"Полка не указана",book.row?(rowLabels[book.row]||book.row):"Ряд не указан",book.position?(positionLabels[book.position]||book.position):"Положение не указано"].forEach(t=>places.append(node("span",t)));article.append(places);
  [book.series&&"Серия: "+book.series,book.notes&&"Примечание: "+book.notes,book.rare&&"Раритет"].filter(Boolean).forEach(t=>article.append(node("p",t,"detail")));
  const panel=node("details",undefined,"annotation"),summary=node("summary",book.annotation?"Аннотация и теги":book.review?"Требуется уточнение":"Аннотация ещё не проверена");panel.append(summary);
  if(!book.annotation)panel.classList.add("annotation-pending");
  const body=node("div",undefined,"annotation-body");panel.append(body);
  const load=()=>{if(!body.hasChildNodes())fillAnnotation(body,book);};
  panel.open=openIds.has(book.id)||state.book===book.id;if(panel.open)load();
  panel.addEventListener("toggle",()=>{if(panel.open){openIds.add(book.id);load();}else openIds.delete(book.id);});article.append(panel);
  const share=node("a","Ссылка на книгу","book-link");share.href="#book="+encodeURIComponent(book.id);share.addEventListener("click",event=>{event.preventDefault();Object.keys(state).forEach(k=>state[k]="");state.book=book.id;renderFilters();update();});article.append(share);
  return article;
}
function unique(values){return [...new Set(values.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),"ru",{numeric:true}));}
function render(){
  const found=books.filter(matches);countEl.replaceChildren(node("strong",String(found.length)),document.createTextNode(bookCount(found.length).slice(String(found.length).length)));
  document.getElementById("annotation-count").textContent="С аннотациями: "+found.filter(b=>b.annotation).length+" из "+found.length;
  resultsEl.replaceChildren();
  if(!found.length){resultsEl.append(node("p","Ничего не нашлось. Попробуйте другое слово или снимите фильтры.","empty"));return;}
  const frag=document.createDocumentFragment();
  for(const cabinet of unique(found.map(b=>b.cabinet)).sort(compareCabinets)){
    const group=node("section",undefined,"group");group.append(node("h2",cabinet));
    const set=found.filter(b=>b.cabinet===cabinet);
    for(const shelf of unique(set.map(b=>b.shelf||"Полка не указана"))){
      const block=node("div",undefined,"shelf"),list=node("div",undefined,"cards");block.append(node("h3",shelf));set.filter(b=>(b.shelf||"Полка не указана")===shelf).forEach(b=>list.append(card(b)));block.append(list);group.append(block);
    }
    frag.append(group);
  }
  resultsEl.append(frag);
}
readHash();renderFilters();syncInputs();suggestTags();render();
queryInput.addEventListener("input",()=>{state.query=queryInput.value;state.book="";update();});
tagInput.addEventListener("input",suggestTags);
tagInput.addEventListener("change",()=>{if(tagNames.has(normalize(tagInput.value)))chooseTag(tagInput.value);});
document.getElementById("tag-form").addEventListener("submit",e=>{e.preventDefault();const q=normalize(tagInput.value);if(!q){chooseTag("");return;}if(tagNames.has(q)){chooseTag(q);return;}const matches=sortedTags.filter(([k])=>k.includes(q));if(matches.length===1){chooseTag(matches[0][0]);return;}tagInput.setCustomValidity("Выберите точный тег из подсказок.");tagInput.reportValidity();tagInput.setCustomValidity("");});
typeInput.addEventListener("change",()=>{state.type=typeInput.value;state.book="";update();});
statusInput.addEventListener("change",()=>{state.status=statusInput.value;state.book="";update();});
window.addEventListener("hashchange",()=>{readHash();renderFilters();syncInputs();render();});
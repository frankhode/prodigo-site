import {displayLabel} from './catalog-collections.js';
const countText=n=>n===1?'1 pieza':`${n} piezas`;
function make(doc,tag,className,text) {
 const el=doc.createElement(tag);
 if(className)el.className=className;
 if(text!==undefined)el.textContent=text;
 return el;
}
function link(doc,className,href,text) {
 const a=make(doc,'a',className,text);
 a.setAttribute('href',href);
 return a;
}
function landingCard(doc,collection,counts,photoUrl,hasPiece) {
 const card=link(doc,'collection-card','#colecciones?coleccion='+collection.id);
 if(collection.cover&&(!hasPiece||hasPiece(collection.cover))) {
  const frame=make(doc,'span','collection-card-image');
  const img=doc.createElement('img');
  img.setAttribute('src',photoUrl(collection.cover));
  img.setAttribute('alt','');
  img.setAttribute('loading','lazy');
  img.addEventListener('error',()=>frame.remove());
  frame.append(img);
  card.append(frame);
 }
 card.append(make(doc,'h2','',collection.name));
 if(counts)card.append(make(doc,'p','collection-count',countText(counts.get(collection.id)??0)));
 card.append(make(doc,'p','',collection.summary),make(doc,'span','arrow','Explorar ↗'));
 return card;
}
export function renderLanding(host,{intro,collections,counts,total,photoUrl,hasPiece}) {
 const doc=host.ownerDocument;
 const head=make(doc,'div','collections-intro');
 head.append(make(doc,'span','eyebrow',intro.eyebrow),make(doc,'h1','',intro.title),make(doc,'p','',intro.text));
 const grid=make(doc,'div','collections-grid');
 grid.append(...collections.map(c=>landingCard(doc,c,counts,photoUrl,hasPiece)));
 const all=link(doc,'collection-all','#colecciones?ver=todo',total==null?'Ver todo el acervo ↗':`Ver todo el acervo (${countText(total)}) ↗`);
 host.replaceChildren(head,grid,all);
}
export function renderCollectionHeader(host,{collection,count,quick,quickHref,featured,card}) {
 const doc=host.ownerDocument;
 const parts=[link(doc,'collection-back','#colecciones','← Colecciones')];
 if(count!=null)parts.push(make(doc,'span','eyebrow',countText(count)));
 parts.push(make(doc,'h1','',collection.name));
 const text=make(doc,'div','collection-text');
 text.append(...collection.text.map(p=>make(doc,'p','',p)));
 parts.push(text);
 if(quick.length) {
  const nav=make(doc,'nav','collection-quick');
  nav.setAttribute('aria-label',collection.quickLabel);
  nav.append(make(doc,'span','',collection.quickLabel));
  for(const {value,count:n} of quick) {
   const a=link(doc,'',quickHref(value),displayLabel(value)+' ');
   a.append(make(doc,'span','',String(n)));
   nav.append(a);
  }
  parts.push(nav);
 }
 const cards=featured.map(card).filter(Boolean);
 if(cards.length) {
  const section=make(doc,'section','collection-featured');
  section.setAttribute('aria-label','Piezas destacadas');
  const row=make(doc,'div','collection-featured-row');
  row.append(...cards);
  section.append(make(doc,'h2','','Destacadas'),row);
  parts.push(section);
 }
 host.replaceChildren(...parts);
}

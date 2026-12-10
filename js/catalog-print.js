import {itemTitle} from './catalog-data.js?v=2';

const collator = new Intl.Collator('es', {numeric:true, sensitivity:'base'});
export const piecesPerPage = 4;
const indexRows = 12;
export function buildBook(items) {
  const groups = new Map();
  for (const item of items) {
    const name = String(item.category || 'Otros objetos').trim() || 'Otros objetos';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  const chapters = [...groups].sort(([a],[b]) => collator.compare(a,b)).map(([title,rows]) => ({title,rows}));
  const indexPages = Math.max(1, Math.ceil(chapters.length / indexRows));
  const pages = [{kind:'cover'}, ...Array.from({length:indexPages},()=>({kind:'index',entries:[]}))];
  for (const chapter of chapters) {
    chapter.page = pages.length;
    for (let offset=0; offset<chapter.rows.length; offset+=piecesPerPage) {
      pages.push({kind:'pieces', title:chapter.title, continued:offset>0, items:chapter.rows.slice(offset,offset+piecesPerPage)});
    }
  }
  for (let i=0; i<indexPages; i++) pages[i+1].entries = chapters.slice(i*indexRows,(i+1)*indexRows);
  return {pages,chapters,total:items.length};
}
export function spreadFor(page, total, single) {
  const safe = Math.max(0, Math.min(total-1, Math.trunc(Number(page)) || 0));
  const first = single || safe===0 ? safe : safe%2===0 ? safe-1 : safe;
  return first===0 || single || first+1>=total ? [first] : [first,first+1];
}
export function createPrintedCatalog({host, showPhoto, navigate, returnHash=()=>host.ownerDocument.defaultView.location.hash, pageHref}) {
  const document=host.ownerDocument;
  const element = (tag, className, text) => {
    const node=document.createElement(tag); if(className) node.className=className;
    if(text!==undefined) node.textContent=text; return node;
  };
  let book=buildBook([]), page=0, ink='trama', stamp='', active=false;
  const media = document.defaultView.matchMedia?.('(max-width: 760px)');
  const controls = element('div','print-controls'); controls.setAttribute('aria-label','Controles del catálogo impreso');
  const button = (text, action) => { const b=element('button','',text); b.type='button'; b.onclick=action; return b; };
  const cover=button('Tapa',()=>go(0)); const index=button('Índice',()=>go(1));
  const inkLabel=element('label','print-ink','Fotografías'); const inkSelect=element('select');
  for (const [value,label] of [['trama','Trama de imprenta'],['gris','Blanco y negro']]) { const option=element('option','',label); option.value=value; inkSelect.append(option); }
  inkLabel.append(inkSelect); inkSelect.onchange=()=>navigate(page,inkSelect.value);
  controls.append(cover,index,inkLabel);
  const stage=element('div','print-stage'); stage.tabIndex=0; stage.setAttribute('aria-label','Catálogo. Usá las flechas izquierda y derecha para pasar de página.'); const spread=element('div','print-spread'); stage.append(spread);
  const pager=element('nav','print-pager'); pager.setAttribute('aria-label','Páginas del catálogo');
  const previous=button('Anterior',()=>{ const shown=spreadFor(page,book.pages.length,media?.matches??true); go(shown[0]-1); });
  const pageLabel=element('label','print-page-input','Página'); const input=element('input'); input.type='number'; input.min='0'; input.step='1'; input.setAttribute('aria-label','Ir a la página (0: tapa)'); pageLabel.append(input);
  const status=element('span','print-page-count'); status.setAttribute('role','status');
  const next=button('Siguiente',()=>{const shown=spreadFor(page,book.pages.length,media?.matches??true);go(shown.at(-1)+1);});
  input.onchange=()=>{const value=Number(input.value);if(input.value!==''&&Number.isSafeInteger(value)&&value>=0&&value<book.pages.length)go(value);else input.value=String(page);};
  stage.addEventListener('keydown',event=>{if(event.target!==stage)return;if(event.key==='ArrowRight'&&!next.disabled){event.preventDefault();next.click();}if(event.key==='ArrowLeft'&&!previous.disabled){event.preventDefault();previous.click();}});
  pager.append(previous,pageLabel,status,next); host.replaceChildren(controls,stage,pager);
  function go(number) { navigate(Math.max(0,Math.min(book.pages.length-1,number)),ink); }
  function leaf(number) {
    const model=book.pages[number]; const article=element('section','print-leaf'+(model.kind==='cover'?' print-cover':''));
    article.setAttribute('aria-label',number===0?'Tapa del catálogo':`Página ${number}: ${model.title||'Índice general'}`);
    if(number===0) {
      const border=element('div','print-cover-border');
      border.append(element('p','print-kicker','Museo & colección'),element('p','print-brand','pródigo'),element('h2','print-cover-title','Catálogo general'));
      const machines=book.chapters.find(c=>/máquina/i.test(c.title))?.rows || [];
      const hero=machines.find(i=>/underwood/i.test(i.brand||'') && /^(5|model 5|nº 5)$/i.test(i.model||'') && i.photo_count!==0) || machines.find(i=>i.photo_count!==0) || book.chapters.flatMap(c=>c.rows).find(i=>i.photo_count!==0);
      if(hero) {const image=element('div','print-photo print-cover-photo');showPhoto(image,hero);border.append(image);}
      border.append(element('p','print-cover-topics',book.chapters.map(c=>c.title).slice(0,5).join(' · ')),element('p','print-edition',`${book.total} ${book.total===1?'pieza':'piezas'} · ${book.chapters.length} ${book.chapters.length===1?'sección':'secciones'}`),button('Abrir catálogo',()=>go(1)));
      article.append(border);return article;
    }
    const header=element('header','print-running-head');header.append(element('span','','Pródigo'),element('span','','Catálogo general'));article.append(header);
    if(model.kind==='index') {
      article.append(element('h2','print-section-title','Índice general'));
      const list=element('ol','print-index');
      for(const entry of model.entries) {
        const row=element('li');const link=element('a','print-index-link');link.href=pageHref ? pageHref(entry.page,ink) : returnHash();link.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();go(entry.page);};
        const title=element('span','print-index-title',entry.title);title.append(element('small','',`${entry.rows.length} ${entry.rows.length===1?'pieza':'piezas'}`));
        const leader=element('span','print-index-leader');leader.setAttribute('aria-hidden','true');link.append(title,leader,element('span','print-index-number',String(entry.page)));row.append(link);list.append(row);
      }
      if(!model.entries.length) article.append(element('p','print-empty','No hay piezas para esta selección.'));
      article.append(list);
    } else {
      const heading=element('h2','print-section-title',model.title);if(model.continued) heading.append(element('small','','Continuación'));article.append(heading);
      const grid=element('div','print-pieces');
      for(const item of model.items) {
        const card=element('article','print-piece');const link=element('a','print-piece-link');
        link.href='colecciones/objeto.html?codigo='+encodeURIComponent(item.code)+'&volver='+encodeURIComponent(returnHash());link.target='_blank';link.rel='noopener';
        link.setAttribute('aria-label',`${itemTitle(item)} · ${item.code}. Abrir ficha en otra pestaña`);
        const photo=element('div','print-photo');showPhoto(photo,item,true);
        const copy=element('div','print-piece-copy');copy.append(element('p','print-piece-code',item.code),element('h3','',itemTitle(item)));
        const detail=[item.manufacture_date,item.type].filter(Boolean).join(' · ');if(detail)copy.append(element('p','print-piece-detail',detail));link.append(photo,copy);card.append(link);grid.append(card);
      }
      article.append(grid);
    }
    const foot=element('footer','print-folio');foot.append(element('span','','Museo & colección'),element('span','',String(number)));article.append(foot);return article;
  }
  function draw() {
    const shown=spreadFor(page,book.pages.length,media?.matches??true);
    host.dataset.ink=ink;spread.classList.toggle('is-cover',shown[0]===0);spread.classList.toggle('is-single',shown.length===1);
    spread.replaceChildren(...shown.map(leaf));input.value=String(page);input.max=String(book.pages.length-1);
    status.textContent=shown[0]===0?`Tapa · ${book.pages.length-1} páginas`:`${shown.join('–')} / ${book.pages.length-1}`;
    previous.disabled=shown[0]===0;next.disabled=shown.at(-1)===book.pages.length-1;cover.disabled=shown[0]===0;index.disabled=shown.includes(1);inkSelect.value=ink;
  }
  media?.addEventListener('change',()=>{if(active)draw();});
  return {
    update(items,options) {active=true;const nextStamp=JSON.stringify(items);page=options.page;ink=options.ink==='gris'?'gris':'trama';
      if(stamp!==nextStamp){stamp=nextStamp;book=buildBook(items);}page=Math.max(0,Math.min(book.pages.length-1,Math.trunc(Number(page))||0));draw();},
    clear(){active=false;stamp='';book=buildBook([]);spread.replaceChildren();},
  };
}

import {itemTitle} from './catalog-data.js?v=2';

const collator = new Intl.Collator('es', {numeric:true, sensitivity:'base'});
export const piecesPerPage = 4;
const indexRows = 10;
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
  const entriesPerPage=Math.ceil(chapters.length/indexPages);
  for (let i=0; i<indexPages; i++) pages[i+1].entries = chapters.slice(i*entriesPerPage,(i+1)*entriesPerPage);
  return {pages,chapters,total:items.length};
}
export function spreadFor(page, total, single) {
  const safe = Math.max(0, Math.min(total-1, Math.trunc(Number(page)) || 0));
  const first = single || safe===0 ? safe : safe%2===0 ? safe-1 : safe;
  return first===0 || single || first+1>=total ? [first] : [first,first+1];
}
export function swipeIntent(dx, dy, width, milliseconds) {
  const distance = Math.abs(dx);
  if (distance < 32 || distance < Math.abs(dy) * 1.3) return 0;
  const threshold = Math.max(42, Math.min(width * .18, 120));
  return distance >= threshold || distance / Math.max(milliseconds, 1) > .45 ? (dx < 0 ? 1 : -1) : 0;
}
export function printCaption(item) {
  const title = itemTitle(item);
  const heading = title === item.category && item.type ? item.type : title;
  const details = [item.manufacture_date, item.type, item.brand, item.model]
    .filter(value => typeof value === 'string' && value.trim() && !heading.toLocaleLowerCase('es').includes(value.toLocaleLowerCase('es')));
  return {heading, details:[...new Set(details)]};
}
export function createPrintedCatalog({host, showPhoto, navigate, returnHash=()=>host.ownerDocument.defaultView.location.hash, pageHref}) {
  const document=host.ownerDocument;
  const element = (tag, className, text) => {
    const node=document.createElement(tag); if(className) node.className=className;
    if(text!==undefined) node.textContent=text; return node;
  };
  let book=buildBook([]), page=0, ink='trama', stamp='', active=false;
  const view = document.defaultView;
  const media = view.matchMedia?.('(max-width: 760px)');
  const reducedMotion = view.matchMedia?.('(prefers-reduced-motion: reduce)');
  let gesture = null, turn = null, turnTimer = null, suppressClickUntil = 0;
  const single = () => media?.matches ?? true;
  const shownPages = () => spreadFor(page,book.pages.length,single());
  const destination = direction => {
    const shown = shownPages();
    const number = direction > 0 ? shown.at(-1)+1 : shown[0]-1;
    return number >= 0 && number < book.pages.length ? number : null;
  };
  const controls = element('div','print-controls'); controls.setAttribute('aria-label','Controles del catálogo impreso');
  const button = (text, action) => { const b=element('button','',text); b.type='button'; b.onclick=action; return b; };
  const cover=button('Tapa',()=>go(0)); const index=button('Índice',()=>go(1));
  const inkLabel=element('label','print-ink','Fotografías'); const inkSelect=element('select');
  for (const [value,label] of [['trama','Trama de imprenta'],['gris','Blanco y negro']]) { const option=element('option','',label); option.value=value; inkSelect.append(option); }
  inkLabel.append(inkSelect); inkSelect.onchange=()=>navigate(page,inkSelect.value);
  controls.append(cover,index,inkLabel);
  const stage=element('div','print-stage'); stage.tabIndex=0; stage.setAttribute('aria-label','Catálogo. Deslizá el dedo o usá las flechas para pasar de página.'); const spread=element('div','print-spread'); stage.append(spread);
  const pager=element('nav','print-pager'); pager.setAttribute('aria-label','Páginas del catálogo');
  const previous=button('Anterior',()=>step(-1));
  const pageLabel=element('label','print-page-input','Página'); const input=element('input'); input.type='number'; input.min='0'; input.step='1'; input.setAttribute('aria-label','Ir a la página (0: tapa)'); pageLabel.append(input);
  const status=element('span','print-page-count'); status.setAttribute('role','status');
  const next=button('Siguiente',()=>step(1));
  for(const [control,symbol,label] of [[previous,'‹','Anterior'],[next,'›','Siguiente']]){
    control.setAttribute('aria-label','Página '+(label==='Anterior'?'anterior':'siguiente'));
    const sign=element('span','print-nav-symbol',symbol);sign.setAttribute('aria-hidden','true');
    control.replaceChildren(sign,element('span','print-nav-label',label));
  }
  input.onchange=()=>{const value=Number(input.value);if(input.value!==''&&Number.isSafeInteger(value)&&value>=0&&value<book.pages.length)go(value);else input.value=String(page);};
  stage.addEventListener('keydown',event=>{if(event.target!==stage)return;if(event.key==='ArrowRight'&&!next.disabled){event.preventDefault();next.click();}if(event.key==='ArrowLeft'&&!previous.disabled){event.preventDefault();previous.click();}});
  const alwaysIndex=button('Índice general',()=>go(1)); alwaysIndex.className='print-index-home';
  pager.append(previous,alwaysIndex,pageLabel,status,next); host.replaceChildren(controls,stage,pager);
  function go(number) {
    cancelTurn();
    navigate(Math.max(0,Math.min(book.pages.length-1,number)),ink);
  }
  function step(direction) {
    const target=destination(direction);
    if (target===null || turnTimer!==null) return;
    if (reducedMotion?.matches) { go(target); return; }
    beginTurn(direction,target);
    settleTurn(true);
  }
  function cancelTurn() {
    if (turnTimer!==null) view.clearTimeout(turnTimer);
    turnTimer=null;
    const current=gesture;gesture=null;
    if (current?.captured && stage.hasPointerCapture?.(current.id)) stage.releasePointerCapture(current.id);
    turn?.sheet.remove(); turn?.under.remove(); turn=null;
    stage.classList.remove('is-turning');
  }
  function beginTurn(direction,target) {
    if (turn || reducedMotion?.matches) return;
    const current=shownPages();
    const rect=spread.getBoundingClientRect();
    const under=element('div','print-spread print-turn-underlay');
    const nextPages=spreadFor(target,book.pages.length,single());
    under.classList.toggle('is-single',nextPages.length===1);
    under.append(...nextPages.map(leaf));
    under.setAttribute('aria-hidden','true'); under.inert=true;
    const sheet=element('div','print-turn-sheet');
    sheet.setAttribute('aria-hidden','true'); sheet.inert=true;
    sheet.dataset.direction=String(direction);
    const full=current.length===1;
    const width=full ? rect.width : rect.width/2;
    Object.assign(under.style,{left:spread.offsetLeft+'px',top:spread.offsetTop+'px',width:rect.width+'px',height:rect.height+'px'});
    Object.assign(sheet.style,{left:(spread.offsetLeft+(direction>0&&!full?width:0))+'px',top:spread.offsetTop+'px',width:width+'px',height:rect.height+'px',transformOrigin:direction>0?'left center':'right center'});
    const front=element('div','print-turn-face print-turn-front');
    front.append(spread.children[direction>0?current.length-1:0].cloneNode(true));
    const back=element('div','print-turn-face print-turn-back');
    back.append(under.children[direction>0?0:nextPages.length-1].cloneNode(true));
    if(current.length===2 && nextPages.length===2){
      const fixed=direction>0?0:1;
      under.replaceChild(spread.children[fixed].cloneNode(true),under.children[fixed]);
    }
    sheet.append(front,back);stage.append(under,sheet);
    stage.classList.add('is-turning');
    turn={sheet,under,direction,target,width};
  }
  function progressTurn(distance) {
    if(!turn)return;
    const progress=Math.min(.94,Math.max(0,distance/turn.width));
    turn.sheet.style.transform=`rotateY(${-turn.direction*progress*180}deg)`;
    turn.sheet.style.setProperty('--turn-shade',String(Math.sin(progress*Math.PI)*.25));
  }
  function settleTurn(commit) {
    if (!turn) return;
    const target=turn.target;
    const duration=reducedMotion?.matches?0:260;
    turn.sheet.style.transition=`transform ${duration}ms cubic-bezier(.2,.65,.25,1)`;
    // Force the initial drag position to be painted before settling the sheet.
    void turn.sheet.offsetWidth;
    turn.sheet.style.transform=`rotateY(${commit?-turn.direction*180:0}deg)`;
    turnTimer=view.setTimeout(()=>{cancelTurn();if(commit)navigate(target,ink);},duration);
  }
  stage.addEventListener('dragstart',event=>event.preventDefault());
  stage.addEventListener('pointerdown',event=>{
    if(gesture && event.pointerId!==gesture.id){cancelTurn();return;}
    if(turnTimer!==null || event.isPrimary===false || event.pointerType==='mouse'&&event.button!==0 || event.target.closest('button,input,select'))return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,started:Date.now(),locked:false,captured:false};
  });
  stage.addEventListener('pointermove',event=>{
    if(!gesture || gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(!gesture.locked){
      if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
      if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.3)return;
      gesture.locked=true;
      stage.setPointerCapture?.(event.pointerId);gesture.captured=true;
    }
    event.preventDefault();
    const direction=dx<0?1:-1;
    const target=destination(direction);
    if(turn && turn.direction!==direction){turn.sheet.remove();turn.under.remove();turn=null;stage.classList.remove('is-turning');}
    if(target!==null){beginTurn(direction,target);progressTurn(Math.abs(dx));}
  });
  function finishGesture(event,cancelled=false){
    if(!gesture||event.pointerId!==gesture.id)return;
    const current=gesture;gesture=null;
    if(current.captured&&stage.hasPointerCapture?.(event.pointerId))stage.releasePointerCapture(event.pointerId);
    if(!current.locked)return;
    suppressClickUntil=Date.now()+500;
    const intent=cancelled?0:swipeIntent(event.clientX-current.x,event.clientY-current.y,spread.getBoundingClientRect().width,Date.now()-current.started);
    if(turn)settleTurn(intent===turn.direction);
    else if(intent&&!cancelled&&destination(intent)!==null)go(destination(intent));
    else cancelTurn();
  }
  stage.addEventListener('pointerup',event=>finishGesture(event));
  stage.addEventListener('pointercancel',event=>finishGesture(event,true));
  stage.addEventListener('lostpointercapture',event=>{if(gesture?.id===event.pointerId)finishGesture(event,true);});
  stage.addEventListener('click',event=>{if(Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}},true);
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
      const grid=element('div','print-pieces'); grid.dataset.count=String(model.items.length);
      for(const item of model.items) {
        const card=element('article','print-piece');const link=element('a','print-piece-link');
        link.href='colecciones/objeto.html?codigo='+encodeURIComponent(item.code)+'&volver='+encodeURIComponent(returnHash());link.target='_blank';link.rel='noopener';
        link.setAttribute('aria-label',`${itemTitle(item)} · ${item.code}. Abrir ficha en otra pestaña`);
        const caption=printCaption(item);
        const photo=element('div','print-photo');showPhoto(photo,item,true);
        const copy=element('div','print-piece-copy');
        copy.append(element('h3','print-piece-title',caption.heading));
        if(caption.details.length) copy.append(element('p','print-piece-detail',caption.details.join(' · ')));
        const code=element('span','print-piece-code',item.code);
        const open=element('span','print-piece-open','Ver ficha');
        const foot=element('div','print-piece-foot');foot.append(code,open);
        link.append(photo,copy,foot);card.append(link);grid.append(card);
      }
      article.append(grid);
    }
    const foot=element('footer','print-folio');const contents=element('a','','Índice general');contents.href=pageHref?pageHref(1,ink):returnHash();contents.onclick=event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();go(1);};foot.append(contents,element('span','',String(number)));article.append(foot);return article;
  }
  function draw() {
    cancelTurn();
    const shown=shownPages();
    host.dataset.ink=ink;spread.classList.toggle('is-cover',shown[0]===0);spread.classList.toggle('is-single',shown.length===1);
    spread.replaceChildren(...shown.map(leaf));input.value=String(page);input.max=String(book.pages.length-1);
    status.textContent=shown[0]===0?`Tapa · ${book.pages.length-1} páginas`:`${shown.join('–')} / ${book.pages.length-1}`;
    previous.disabled=shown[0]===0;next.disabled=shown.at(-1)===book.pages.length-1;cover.disabled=shown[0]===0;index.disabled=shown.includes(1);inkSelect.value=ink;
  }
  media?.addEventListener('change',()=>{if(active)draw();});
  return {
    update(items,options) {active=true;const nextStamp=JSON.stringify(items);page=options.page;ink=options.ink==='gris'?'gris':'trama';
      if(stamp!==nextStamp){stamp=nextStamp;book=buildBook(items);}page=Math.max(0,Math.min(book.pages.length-1,Math.trunc(Number(page))||0));draw();},
    clear(){cancelTurn();active=false;stamp='';book=buildBook([]);spread.replaceChildren();},
  };
}

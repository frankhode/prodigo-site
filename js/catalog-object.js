import {publicItem, memberClient, itemTitle, itemHref, photoURL, photoCount, isCode, relationEntries, fieldGroups} from './catalog-data.js?v=2';
import {searchHref, searchable, textHref} from './catalog-search.js';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const code = params.get('codigo');
const returnRoute = params.get('volver');
if (returnRoute && /^#colecciones(?:\?.*)?$/.test(returnRoute)) $('back').href = '../' + returnRoute;
const session = globalThis.ProdigoSession;
const api = memberClient(session);
const state = {item:null, public:null, member:null, photos:[], photo:0, zoom:1, generation:0, urls:new Set(), dossier:null, observers:new Set()};
function el(tag, className, text) { const n = document.createElement(tag); if (className) n.className = className; if (text !== undefined) n.textContent = text; return n; }
function button(text, action, className) { const b = el('button', className, text); b.type = 'button'; b.addEventListener('click', action); return b; }
function addFields(host, entries) {
  host.replaceChildren();
  for (const [label, value, field] of entries) if (value != null && String(value).trim()) { const row = el('div'); const dd = el('dd'); const href = field && searchHref(field,String(value));
    if (href) { const link = el('a','facet-link',String(value)); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.title = 'Buscar por ' + label.toLocaleLowerCase('es') + ' (abre una pestaña nueva)'; dd.append(link); } else dd.textContent = String(value);
    row.append(el('dt','',label),dd); host.append(row); }
}
function objectURL(blob, bucket = state.urls) { const url = URL.createObjectURL(blob); bucket.add(url); return url; }
function revoke(bucket) { for (const url of bucket) URL.revokeObjectURL(url); bucket.clear(); }
function image(host, source, alt, lazy = false) {
  const img = el('img'); img.alt = alt; if (lazy) img.loading = 'lazy'; img.decoding = 'async';
  img.addEventListener('error', () => img.replaceWith(el('span','photo-missing','Imagen no disponible')));
  host.replaceChildren(img);
  if (typeof source === 'string') img.src = source;
  else {
    const generation = state.generation;
    const load = () => source().then(url => { if (generation === state.generation && img.isConnected) img.src = url; }).catch(() => { if (img.isConnected) img.replaceWith(el('span','photo-missing','Imagen no disponible')); });
    if (lazy && typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { observer.disconnect(); state.observers.delete(observer); load(); } },{rootMargin:'150px'});
      observer.observe(host); state.observers.add(observer);
    } else load();
  }
}
function privatePhoto(path) {
  let pending; const generation = state.generation;
  return () => pending ||= api.inventoryPhoto(path).then(blob => { if (generation !== state.generation) throw Error('La sesión cambió.'); return objectURL(blob); }).catch(error => { pending = null; throw error; });
}
function setPhotos(item, record = {}) {
  const previous = state.photo;
  const privateOnly = !state.public;
  state.photos = privateOnly ? [item.photo_path,...(item.extra_photos || [])].filter(Boolean).map(privatePhoto) : Array.from({length:photoCount(item)}, (_,i) => photoURL(item.code,i+1));
  state.photo = Math.min(previous, Math.max(0,state.photos.length-1));
  const host = $('thumbnails'); host.replaceChildren();
  state.photos.forEach((source, i) => {
    const metadata = record.images?.find(im => im.id === `inventory-${item.code}-${i+1}`);
    const b = button('', () => selectPhoto(i)); b.setAttribute('aria-label', `Ver foto ${i+1}${metadata?.view ? ' · ' + metadata.view : ''}`);
    image(b,source,`Foto ${i+1}`,true); b.append(el('span','',i+1)); host.append(b);
  });
  $('gallery-toggle').hidden = state.photos.length < 2; host.hidden = state.photos.length < 2;
  renderPhoto();
}
function renderPhoto() {
  const total = state.photos.length;
  const label = total ? `Foto ${state.photo+1} de ${total}` : 'Sin fotografías';
  $('photo-position').textContent = $('lightbox-position').textContent = label;
  for (const id of ['photo-prev','lightbox-prev']) $(id).disabled = state.photo <= 0;
  for (const id of ['photo-next','lightbox-next']) $(id).disabled = state.photo >= total-1;
  $('main-photo').disabled = !total;
  if (total) image($('main-photo'),state.photos[state.photo],`${itemTitle(state.item)} · ${label}`);
  else $('main-photo').replaceChildren(el('span','photo-missing','Sin fotografías'));
  [...$('thumbnails').children].forEach((b,i) => b.setAttribute('aria-current',String(i===state.photo)));
  if ($('lightbox').open) renderZoom();
}
function selectPhoto(index) {
  if (index < 0 || index >= state.photos.length) return;
  state.photo = index; state.zoom = 1; renderPhoto();
  if (!$('thumbnails').classList.contains('expanded')) $('thumbnails').children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function renderZoom() {
  image($('zoom-image'),state.photos[state.photo],`${itemTitle(state.item)} · Foto ${state.photo+1}`);
  applyZoom(); $('zoom-pane').scrollTo(0,0);
}
function applyZoom() {
  $('zoom-image').style.width = `${state.zoom*100}%`; $('zoom-image').style.height = `${state.zoom*100}%`;
  $('zoom-reset').textContent = `${Math.round(state.zoom*100)}%`;
  $('zoom-out').disabled = state.zoom <= 1; $('zoom-in').disabled = state.zoom >= 4;
}
function renderObject(item, record = {}) {
  state.item = item; $('object').hidden = false; $('page-status').textContent = '';
  const title = record.recordKind === 'document' && record.documentTitle ? record.documentTitle : itemTitle(item);
  $('object-title').textContent = title; $('object-category').textContent = item.category || 'Colección';
  $('object-date').textContent = item.manufacture_date || ''; $('object-code').textContent = item.code;
  document.title = `${title} · ${item.code} · Pródigo`;
  const machine = /máquina.*escribir/i.test(item.category || '');
  const f = state.member ? item.guided_details?.fields || {} : {};
  addFields($('summary-fields'), [
    ['Clase de objeto',item.category,'category'],['Marca',item.brand,'brand'],['Modelo',item.model,'model'],['Fecha',item.manufacture_date,'manufacture_date'],
    [Object.hasOwn(f,'Tipo') ? 'Versión' : 'Tipo',item.type,'type'],['Tipo',f.Tipo,'machine_type'],
    [machine ? 'N.º de serie' : 'Numeración original',item.original_number,machine ? '' : 'original_number'],['Código de inventario',item.code],
    ['Color',f.Color,'color'],['País',f['País'] || f['País de fabricación'],'country'],['Sistema de funcionamiento',f['Sistema de funcionamiento'],'mechanism'],
    ['Idioma del teclado',f['Idioma del teclado'],'keyboard_language'],['Teclado',f['Distribución del teclado'] || f.Teclado,'keyboard_layout']
  ]);
  setPhotos(item,record);
}
function section(id,title,count) {
  const s = el('section','dossier-section'); s.id = id;
  const heading = el('div','section-heading'); heading.append(el('h2','',title)); if (count !== undefined) heading.append(el('span','',count)); s.append(heading);
  const link = el('a','',title); link.href = '#' + id; link.append(el('span','',count === undefined ? '↓' : count)); $('section-nav').append(link);
  $('member-content').append(s); return s;
}
function renderCatalog(data) {
  const groups = [];
  const identification = [['documentType','Tipo documental'],['documentTitle','Título'],['documentAuthor','Autor / entidad'],['documentDate','Fecha documental'],['documentLanguage','Idioma'],['documentExtent','Extensión'],['documentNotes','Notas documentales'],['observations1','Observaciones']];
  if (state.item.notes) identification.push(['inventoryNotes','Notas de inventario']);
  const record = {...data.record,inventoryNotes:state.item.notes};
  const guided = Object.entries(state.item.guided_details?.fields || {}).filter(([k,v]) => !['Tipo','Color','País','País de fabricación','Sistema de funcionamiento','Idioma del teclado','Distribución del teclado','Teclado'].includes(k) && v != null && String(v).trim());
  const defined = [['Identificación y notas',identification],...fieldGroups];
  for (const [title, fields] of defined) {
    const entries = fields.filter(([k]) => record[k] != null && String(record[k]).trim()).map(([k,label]) => [label,record[k],searchable('catalog.'+k,record[k]) ? 'catalog.'+k : '']);
    if (entries.length) groups.push([title,entries]);
  }
  if (guided.length) groups.unshift(['Descripción de inventario',guided.map(([k,value]) => [k,value,'guided.'+k])]);
  if (!groups.length) return;
  const s = section('catalogacion','Catalogación');
  for (const [title, entries] of groups) { const group = el('div','catalog-group'); const dl = el('dl'); addFields(dl,entries); group.append(el('h3','',title),dl); s.append(group); }
}
function renderRelations(data) {
  const entries = relationEntries(code,data.record,data.incoming,data.contextLinks,data.texts);
  if (!entries.length && !data.record.observations5) return;
  const s = section('relaciones','Objetos y documentos relacionados',entries.length);
  const grouped = new Map();
  for (const entry of entries) { const label = entry.relation || 'Documentación asociada'; if (!grouped.has(label)) grouped.set(label,[]); grouped.get(label).push(entry); }
  for (const [label, rows] of grouped) {
    s.append(el('h3','relation-group-title',label)); const grid = el('div','related-grid');
    for (const entry of rows) {
      const item = data.related.find(r => r.code === entry.code);
      const card = el('article','related-card');
      const photo = el(entry.code ? 'a' : 'div','related-photo'); photo.textContent = 'Sin imagen';
      if (entry.code) { photo.href = itemHref(entry.code); photo.setAttribute('aria-label','Abrir ficha de ' + (item ? itemTitle(item) : entry.code)); }
      if (item?.photo_path) image(photo,privatePhoto(item.photo_path),itemTitle(item),true);
      const body = el('div','card-body'); body.append(el('small','',[entry.code,entry.type || item?.category].filter(Boolean).join(' · ')),el('h3',''));
      const title = item ? itemTitle(item) : entry.title || entry.reference || entry.code || 'Documento asociado';
      const heading = body.querySelector('h3');
      if (entry.code) { const a = el('a','',title); a.href = itemHref(entry.code); heading.append(a); } else heading.textContent = title;
      if (entry.via?.length) { const via = el('p','relation-via','A través de: '); for (const [i,text] of entry.via.entries()) { if (i) via.append(document.createTextNode(' · ')); const a = el('a','facet-link',text.title); a.href = textHref(text,code); via.append(a); } body.append(via); }
      for (const text of [item?.manufacture_date || entry.date,entry.notes,entry.incoming ? 'Vínculo desde este objeto hacia el ejemplar.' : '']) if (text) body.append(el('p','',text));
      if (entry.code) { const a = el('a','card-action','Abrir ficha ↗'); a.href = itemHref(entry.code); body.append(a); }
      else if (/^https?:\/\//i.test(entry.reference || '')) { const a = el('a','card-action','Consultar referencia ↗'); a.href = entry.reference; a.rel = 'noopener noreferrer'; body.append(a); }
      card.append(photo,body); grid.append(card);
    }
    s.append(grid);
  }
  if (data.record.observations5) s.append(el('p','reader-sources',data.record.observations5));
}
function renderTexts(data) {
  if (!data.texts.length) return;
  const s = section('investigaciones','Textos e investigaciones',data.texts.length); const list = el('ul','research-titles');
  for (const text of data.texts) {
    const li = el('li'); const link = el('a','research-link'); link.href = textHref(text,code);
    link.append(el('span','',text.title),el('span','research-arrow','↗')); li.append(link); list.append(li);
  }
  s.append(list);
}
function clearMember() {
  for (const observer of state.observers) observer.disconnect(); state.observers.clear();
  state.generation++; state.dossier = null; state.member = null;
  if ($('lightbox').open) $('lightbox').close();
  $('member-content').replaceChildren(); $('section-nav').replaceChildren();
  $('member-area').hidden = $('section-nav').hidden = true; $('account').textContent = 'Acceso del equipo'; revoke(state.urls);
  if (state.public) renderObject(state.public); else {
    state.item = null; state.photos = []; $('object').hidden = true; document.title = 'Catálogo · Pródigo';
    for (const id of ['object-title','object-category','object-date','object-code','main-photo','thumbnails','summary-fields']) $(id).replaceChildren();
    $('page-status').textContent = 'Esta pieza no está disponible en el catálogo público.';
  }
}
async function loadMember() {
  if (!state.member) return;
  const generation = ++state.generation;
  $('member-area').hidden = false; $('member-status').textContent = 'Cargando documentación…'; $('member-retry').hidden = true;
  $('member-content').replaceChildren(); $('section-nav').replaceChildren(); $('section-nav').hidden = true;
  try {
    const data = await api.dossier(code); if (generation !== state.generation) return;
    state.dossier = data;
    if (data.item) renderObject(data.item,data.record);
    renderCatalog(data); renderTexts(data); renderRelations(data);
    $('section-nav').hidden = !$('section-nav').children.length;
    $('member-status').textContent = $('member-content').children.length ? '' : 'Todavía no hay documentación adicional vinculada a este ejemplar.';
    if (!data.item && !state.public) $('page-status').textContent = 'No se encontró una pieza con este código.';
  } catch (e) { if (generation === state.generation) { $('member-status').textContent = e.message; $('member-retry').hidden = false; } }
}
async function resumeMember() {
  const member = await api.authorize(); state.member = member;
  $('account').textContent = member ? `${member.display_name || 'Equipo'} · Salir` : 'Acceso del equipo';
  if (member) await loadMember();
}
async function load() {
  if (!isCode(code)) { $('page-status').textContent = 'Indicá un código de inventario válido.'; return; }
  $('retry').hidden = true; $('page-status').textContent = 'Cargando ficha…';
  try {
    state.public = await publicItem(code);
    if (state.public) renderObject(state.public);
    else $('page-status').textContent = 'Esta pieza no está disponible en el catálogo público.';
  } catch (e) { $('page-status').textContent = e.message; $('retry').hidden = false; }
  try { await resumeMember(); } catch { $('account').textContent = 'Acceso del equipo'; }
}
for (const id of ['photo-prev','lightbox-prev']) $(id).onclick = () => selectPhoto(state.photo-1);
for (const id of ['photo-next','lightbox-next']) $(id).onclick = () => selectPhoto(state.photo+1);
$('main-photo').onclick = () => { if (!state.photos.length) return; state.zoom = 1; $('lightbox').showModal(); renderZoom(); };
$('lightbox-close').onclick = () => $('lightbox').close();
$('lightbox').addEventListener('close',() => $('zoom-image').replaceChildren());
$('zoom-in').onclick = () => { state.zoom = Math.min(4,state.zoom+.5); applyZoom(); };
$('zoom-out').onclick = () => { state.zoom = Math.max(1,state.zoom-.5); applyZoom(); };
$('zoom-reset').onclick = () => { state.zoom = 1; applyZoom(); $('zoom-pane').scrollTo(0,0); };
$('gallery-toggle').onclick = () => { const expanded = $('thumbnails').classList.toggle('expanded'); $('gallery-toggle').setAttribute('aria-expanded',String(expanded)); $('gallery-toggle').textContent = expanded ? 'Ver tira' : 'Ver todas'; };
document.addEventListener('keydown',event => {
  if (!state.item || $('login').open || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.altKey || event.ctrlKey || event.metaKey) return;
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.target.closest('#member-content,#account')) return;
  event.preventDefault(); selectPhoto(event.key === 'Home' ? 0 : event.key === 'End' ? state.photos.length-1 : state.photo + (event.key === 'ArrowRight' ? 1 : -1));
});
for (const id of ['login']) $(id).addEventListener('click',event => { if (event.target === $(id)) $(id).close(); });
$('account').onclick = async () => {
  if (state.member) { $('account').disabled = true; clearMember(); try { await session.logout(); } catch { $('page-status').textContent = 'Se cerró el acceso en este navegador. No se pudo confirmar el cierre en el servidor.'; } finally { $('account').disabled = false; } return; }
  $('login-status').textContent = ''; $('login').showModal();
};
$('login-close').onclick = () => $('login').close();
$('login').addEventListener('close',() => { $('password').value = ''; });
$('login-form').onsubmit = async event => {
  event.preventDefault(); $('login-submit').disabled = true; $('login-status').textContent = 'Ingresando…';
  try { await session.login($('identity').value,$('password').value); $('password').value = ''; await resumeMember(); $('login').close(); }
  catch (e) { $('login-status').textContent = e.message; } finally { $('login-submit').disabled = false; }
};
$('share').onclick = async () => { try { await navigator.clipboard.writeText(location.origin+location.pathname+'?codigo='+encodeURIComponent(code)); $('share-status').textContent = 'Enlace copiado'; } catch { $('share-status').textContent = 'Copiá la dirección desde el navegador.'; } };
$('retry').onclick = load; $('member-retry').onclick = async () => { try { await resumeMember(); } catch (e) { clearMember(); $('page-status').textContent = e.message; } };
window.addEventListener('storage',event => { if (event.key === session.storageKey || event.key === null) clearMember(); });
document.addEventListener('visibilitychange',() => { if (document.visibilityState === 'visible' && state.member && session.get()?.user?.id !== state.member.user_id) clearMember(); });
load();

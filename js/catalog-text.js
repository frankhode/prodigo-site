import {memberClient, isCode, isUUID, itemTitle, itemHref} from './catalog-data.js?v=2';
import {searchHref} from './catalog-search.js';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const identifier = params.get('texto');
const object = params.get('objeto');
const session = globalThis.ProdigoSession;
const api = memberClient(session);
let member = null, generation = 0;
const urls = new Set();
if (isCode(object)) { $('back').href = itemHref(object); $('back').textContent = '← Volver a ' + object; }
function el(tag,cls,text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
function clear() {
  generation++; member = null;
  $('text-content').replaceChildren(); $('text-objects').replaceChildren();
  $('text-content').hidden = $('related-section').hidden = true;
  $('account').textContent = 'Acceso del equipo'; document.title = 'Investigaciones · Pródigo';
  for (const url of urls) URL.revokeObjectURL(url); urls.clear();
  $('page-status').textContent = 'Ingresá a Pródigo para leer esta investigación.';
}
function linkedText(host,text) {
  const pattern = /https?:\/\/[^\s<>"']+/g; let offset = 0;
  for (const match of text.matchAll(pattern)) { host.append(document.createTextNode(text.slice(offset,match.index))); const a = el('a','facet-link',match[0]); a.href = match[0]; a.rel = 'noopener noreferrer'; host.append(a); offset = match.index + match[0].length; }
  host.append(document.createTextNode(text.slice(offset)));
}
async function photo(img,path,research,g) {
  try { const blob = await (research ? api.researchPhoto(path) : api.inventoryPhoto(path)); if (g !== generation || !img.isConnected) return; const url = URL.createObjectURL(blob); urls.add(url); img.src = url; }
  catch { if (g === generation && img.isConnected) img.replaceWith(el('span','photo-missing','Imagen no disponible')); }
}
function render(data,g) {
  const {text,links,related} = data; const host = $('text-content'); host.replaceChildren();
  const header = el('header','text-heading'); header.append(el('span','eyebrow',[text.code,text.kind,'Consulta interna'].filter(Boolean).join(' · ')),el('h1','',text.title),el('p','text-meta',[text.author,text.historical_date].filter(Boolean).join(' · ')));
  const body = el('div','reader-body',text.body || 'Este texto todavía no tiene contenido.'); host.append(header,body);
  if (text.sources) { const sources = el('section','reader-sources'); sources.append(el('h2','','Fuentes y referencias')); linkedText(sources,text.sources); host.append(sources); }
  const images = el('div','reader-images');
  for (const source of text.images || []) { const figure = el('figure'); const img = el('img'); img.alt = source.caption || text.title; img.loading = 'lazy'; figure.append(img); if (source.caption) figure.append(el('figcaption','',source.caption)); images.append(figure); }
  host.append(images); $('text-content').hidden = false;
  [...images.querySelectorAll('img')].forEach((img,i) => photo(img,text.images[i].path,true,g));
  $('text-objects').replaceChildren();
  for (const item of related) {
    const card = el('article','related-card'); const cover = el('a','related-photo'); cover.href = itemHref(item.code); cover.setAttribute('aria-label','Abrir ficha de '+itemTitle(item));
    if (item.photo_path) { const img = el('img'); img.alt = itemTitle(item); img.loading = 'lazy'; cover.append(img); } else cover.textContent = 'Sin imagen';
    const info = el('div','card-body'); const label = el('small'); const category = el(item.category ? 'a' : 'span','facet-link',item.category || 'Objeto'); if (item.category) { category.href = searchHref('category',item.category); category.target = '_blank'; category.rel = 'noopener noreferrer'; } label.append(document.createTextNode(item.code+' · '),category);
    const title = el('h3'); const a = el('a','',itemTitle(item)); a.href = itemHref(item.code); title.append(a); info.append(label,title);
    const link = links.find(l => l.object_code === item.code); if (link?.relation) info.append(el('p','',link.relation)); if (link?.note) info.append(el('p','',link.note));
    card.append(cover,info); $('text-objects').append(card); if (item.photo_path) photo(cover.querySelector('img'),item.photo_path,false,g);
  }
  $('related-section').hidden = !related.length;
  document.title = text.title + ' · Investigaciones · Pródigo'; $('page-status').textContent = '';
}
async function load() {
  if (!/^TX\d{6}$/.test(identifier || '') && !isUUID(identifier)) { $('page-status').textContent = 'Indicá un texto de investigación válido.'; return; }
  const g = ++generation; $('retry').hidden = true; $('page-status').textContent = 'Cargando investigación…';
  try {
    member = await api.authorize(); if (g !== generation) return;
    if (!member) { clear(); return; }
    $('account').textContent = (member.display_name || 'Equipo')+' · Salir';
    const data = await api.text(identifier); if (g !== generation) return;
    if (!data) { $('page-status').textContent = 'Este texto no está disponible.'; return; }
    render(data,g);
  } catch (e) { if (g === generation) { $('page-status').textContent = e.message; $('retry').hidden = false; } }
}
$('account').onclick = async () => {
  if (member) { $('account').disabled = true; clear(); try { await session.logout(); } catch {} finally { $('account').disabled = false; } return; }
  $('login-status').textContent = ''; $('login').showModal();
};
$('login-close').onclick = () => $('login').close();
$('login').addEventListener('close',() => { $('password').value = ''; });
$('login').addEventListener('click',e => { if (e.target === $('login')) $('login').close(); });
$('login-form').onsubmit = async e => {
  e.preventDefault(); $('login-submit').disabled = true; $('login-status').textContent = 'Ingresando…';
  try { await session.login($('identity').value,$('password').value); $('password').value = ''; $('login').close(); await load(); }
  catch (error) { $('login-status').textContent = error.message; } finally { $('login-submit').disabled = false; }
};
$('retry').onclick = load;
window.addEventListener('storage',e => { if (e.key === session.storageKey || e.key === null) clear(); });
document.addEventListener('visibilitychange',() => { if (document.visibilityState === 'visible' && member && session.get()?.user?.id !== member.user_id) clear(); });
load();

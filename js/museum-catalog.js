import {canPreviewCatalog,loadPrintedCatalog} from './catalog-preview.js';
import {memberClient} from './catalog-data.js?v=2';
import {fieldValue,fieldLabel,isPrivateField,matchesSelection,parseSelection,selectionHash} from './catalog-search.js';
const endpoint = 'https://wgtircsltokentekqgdq.supabase.co/functions/v1/museum-catalog';
const filterFields = [
  ['category', 'Clase de objeto'],
  ['brand', 'Marca'],
  ['model', 'Modelo'],
  ['manufacture_date', 'Fecha'],
  ['type', 'Tipo / versión'],
  ['color', 'Color'],
  ['country', 'País'],
];
const byId = id => document.getElementById(id);
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const filters = new Map();
let items;
let selection = {};
let publicItems;
let internal = false;
let internalState = 'guest';
let memberLoading = false;
let generation = 0;
const photoCache = new Map();
const photoURLs = new Set();
const session = globalThis.ProdigoSession;
const api = memberClient(session);
let visible = 24;
let loading = false;
let printView = false;
let printPage = 0;
let printInk = 'color';
let printPath = {};
let printRequested = false;
let previewAllowed = false;
let verifiedMemberId = null;
let printed = null;
let printModuleLoading = false;
function routeHash(nextSelection=selection, page=0, view=printView, ink=printInk, path=printPath) {
  const hash = selectionHash(nextSelection);
  if (!view) return hash;
  return hash + (hash.includes('?') ? '&' : '?') + new URLSearchParams({vista:'impreso',pagina:String(page),tinta:ink,
    ...(path.material?{material:path.material}:{}),...(path.brand?{marca:path.brand}:{}),...(path.model?{modelo:path.model}:{}),...(path.year?{anio:path.year}:{})});
}
async function ensurePrinted() {
  if (printed || printModuleLoading || !previewAllowed) return;
  printModuleLoading=true; const g=generation;
  try {
    const {createPrintedCatalog}=await loadPrintedCatalog();
    if(g!==generation || !previewAllowed)return;
    printed=createPrintedCatalog({host:byId('catalog-print'),showPhoto,
      pageHref:(page,ink,path)=>routeHash(selection,page,true,ink,path),
      navigate:(page,ink,path)=>{location.hash=routeHash(selection,page,true,ink,path);}});
    render();
  } catch { if(g===generation){previewAllowed=false;render();} }
  finally {if(g===generation)printModuleLoading=false;}
}
byId('catalog-grid-view').addEventListener('click',()=>{location.hash=routeHash(selection,0,false);});
byId('catalog-print-view').addEventListener('click',()=>{if(previewAllowed)location.hash=routeHash(selection,0,true,'color',{});});

function matches(item, except) { return matchesSelection(item,selection,except); }

const listing = byId('listing');
const filterToggle = byId('catalog-filter-toggle');
filterToggle.addEventListener('click', () => {
  const expanded = filterToggle.getAttribute('aria-expanded') === 'true';
  filterToggle.setAttribute('aria-expanded', String(!expanded));
});
const order = byId('catalog-order');
const thumbnailSize = byId('catalog-size');
const sizes = ['small', 'medium', 'large'];
const sizeLabels = ['chicas', 'medianas', 'grandes'];
let sizeIndex = 1;
let newestFirst = true;
function labelControl(button, label) {
  button.setAttribute('aria-label', label);
  button.title = label;
}

function titleOf(item) {
  return item.catalog?.documentTitle || [item.brand, item.model].filter(Boolean).join(' ') || item.category;
}

function showPhoto(container, item, lazy = false, image = 1) {
  if (item.internal && !item.photo_path) { container.replaceChildren(Object.assign(document.createElement('span'),{className:'catalog-photo-missing',textContent:'Sin foto'})); return; }
  const photo = document.createElement('img');
  photo.alt = lazy ? '' : titleOf(item);
  if (lazy) photo.loading = 'lazy';
  photo.addEventListener('error', () => {
    const missing = document.createElement('span');
    missing.className = 'catalog-photo-missing';
    missing.textContent = 'Foto no disponible';
    photo.replaceWith(missing);
  });
  const url = new URL(endpoint);
  url.searchParams.set('foto',item.code);
  if (image > 1) url.searchParams.set('imagen',image);
  if (item.internal && item.photo_path) {
    const g = generation; const path = item.photo_path;
    let pending = photoCache.get(path);
    if (!pending) { pending = api.inventoryPhoto(path).then(blob => { if (g !== generation) throw Error('La sesión cambió.'); const src = URL.createObjectURL(blob); photoURLs.add(src); return src; }); photoCache.set(path,pending); }
    pending.then(src => { if (g === generation && photo.isConnected) photo.src = src; }).catch(() => { photoCache.delete(path); if (photo.isConnected) photo.replaceWith(Object.assign(document.createElement('span'),{className:'catalog-photo-missing',textContent:'Foto no disponible'})); });
  } else if (!item.internal) photo.src = url;
  else photo.replaceWith(Object.assign(document.createElement('span'),{className:'catalog-photo-missing',textContent:'Sin foto'}));
  const crop = item.photo_crop;
  if (lazy && Array.isArray(crop) && crop.length === 4 && crop.every(Number.isFinite)) {
    const [x,y,width,height] = crop;
    if (x >= 0 && y >= 0 && width > 0 && height > 0
      && width <= 1 && height <= 1 && x + width <= 1.000001 && y + height <= 1.000001) {
      const frame = document.createElement('span');
      frame.className = 'catalog-crop';
      Object.assign(photo.style,{
        left: `${-100*x/width}%`, top: `${-100*y/height}%`,
        width: `${100/width}%`, height: `${100/height}%`,
      });
      frame.append(photo);
      container.replaceChildren(frame);
      return;
    }
  }
  container.replaceChildren(photo);
}

function photoCard(item) {
  const button = document.createElement('a');
  button.href = 'colecciones/objeto.html?codigo=' + encodeURIComponent(item.code) + '&volver=' + encodeURIComponent(location.hash);
  button.className = 'catalog-thumbnail';
  button.setAttribute('aria-label', titleOf(item) + ' · ' + item.code);
  showPhoto(button, item, true);
  const title = document.createElement('span');
  title.className = 'catalog-thumbnail-title';
  title.textContent = titleOf(item);
  button.append(title);
  return button;
}

function dateKey(value) {
  const text = value || '';
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return Number(iso[1] + iso[2] + iso[3]);
  const full = text.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);
  if (full) return Number(full[3]) * 10000 + Number(full[2]) * 100 + Number(full[1]);
  const year = text.match(/\b\d{4}\b/);
  return year ? Number(year[0]) * 10000 : null;
}

function sortByDate(left, right) {
  const a = dateKey(left.manufacture_date);
  const b = dateKey(right.manufacture_date);
  const byCode = () => collator.compare(left.code, right.code);
  if (a === null) return b === null ? byCode() : 1;
  if (b === null) return -1;
  return (newestFirst ? b - a : a - b) || byCode();
}

thumbnailSize.addEventListener('click', () => {
  sizeIndex = (sizeIndex + 1) % sizes.length;
  listing.dataset.size = thumbnailSize.dataset.size = sizes[sizeIndex];
  labelControl(thumbnailSize, `Miniaturas ${sizeLabels[sizeIndex]}. Cambiar tamaño`);
});
order.addEventListener('click', () => {
  newestFirst = !newestFirst;
  order.querySelector('span').textContent = newestFirst ? '+' : '−';
  labelControl(order, `Fecha: más ${newestFirst ? 'recientes' : 'antiguas'} primero. Invertir orden`);
  if (!items) return;
  visible = 24;
  render();
});
function render() {
  printView=printRequested && previewAllowed && !!printed;
  byId('catalog-view-toggle').hidden=!previewAllowed;
  byId('collectionArea').classList.toggle('catalog-reading',printView);
  const needsMember = Object.keys(selection).some(isPrivateField);
  const results = needsMember && !internal ? [] : items.filter(item => matches(item)).sort(sortByDate);
  for (const [key, { label, input }] of filters) {
    const counts = new Map();
    for (const item of items) {
      const value = fieldValue(item,key);
      if (value && matches(item, key)) counts.set(value, (counts.get(value) || 0) + 1);
    }
    input.replaceChildren(new Option('Cualquiera', ''));
    for (const value of [...counts.keys()].sort(collator.compare)) {
      input.add(new Option(value + ' (' + counts.get(value) + ')', value));
    }
    if (selection[key] && !counts.has(selection[key])) {
      input.add(new Option(selection[key] + ' (0)', selection[key]));
    }
    input.value = selection[key] || '';
    label.hidden = (counts.size === 0 && !selection[key]) || isPrivateField(key) && !internal && !selection[key];
  }
  byId('catalog-status').textContent = results.length
    ? results.length + (results.length === 1 ? ' pieza' : ' piezas')
    : Object.keys(selection).length ? 'No hay piezas con estos filtros.' : 'Todavía no hay piezas en el catálogo.';
  if (needsMember && !internal) byId('catalog-status').textContent = internalState === 'loading' ? 'Buscando en la documentación interna…' : internalState === 'error' ? 'No se pudo completar la búsqueda interna. Volvé a intentar.' : 'Ingresá a Pródigo para buscar por este dato interno.';
  byId('catalog-access').hidden = !needsMember || internal || internalState !== 'guest';
  byId('catalog-scope').textContent = internal ? 'Consulta interna' : '';
  const chips = byId('catalog-active-filters'); chips.replaceChildren();
  for (const [key,value] of Object.entries(selection)) { const chip = document.createElement('button'); chip.type = 'button'; chip.textContent = fieldLabel(key)+': '+value+' ×'; chip.setAttribute('aria-label','Quitar filtro '+fieldLabel(key)); chip.onclick = () => { const next = {...selection}; delete next[key]; location.hash = routeHash(next); }; chips.append(chip); }
  const activeFilters = Object.keys(selection).length;
  filterToggle.firstChild.textContent = activeFilters ? `Filtros (${activeFilters}) ` : 'Filtros ';
  byId('catalog-clear').hidden = !activeFilters;
  byId('catalog-more').hidden = printView || visible >= results.length;
  byId('catalog-grid-view').setAttribute('aria-pressed',String(!printView));
  byId('catalog-print-view').setAttribute('aria-pressed',String(printView));
  byId('catalog-grid-controls').classList.toggle('hidden',printView);
  listing.classList.toggle('hidden',printView);
  byId('catalog-print').hidden = !printView;
  if (printView) printed.update(items,{page:printPage,ink:printInk,path:printPath}); else printed?.clear();
  byId('catalog-retry').hidden = internalState !== 'error' || !needsMember;
  byId('listing').replaceChildren(...(printView ? [] : results.slice(0, visible).map(photoCard)));
}

function applyRoute() {
  selection = parseSelection(location.hash);
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  printRequested = params.get('vista') === 'impreso';
  printPage = Number(params.get('pagina')) || 0;
  printInk = params.get('tinta') === 'gris' ? 'gris' : 'color';
  printPath = {material:params.get('material')||'',brand:params.get('marca')||'',model:params.get('modelo')||'',year:params.get('anio')||''};
  visible = 24; render();
}
function clearInternal() {
  printed?.clear();
  previewAllowed=false;verifiedMemberId=null;printModuleLoading=false;
  generation++; internal = false; internalState = 'guest'; memberLoading = false;
  for (const url of photoURLs) URL.revokeObjectURL(url); photoURLs.clear(); photoCache.clear();
  if (publicItems) { items = publicItems; render(); }
}
async function loadInternal() {
  if (memberLoading || internal || !session || !items) return;
  memberLoading = true; const g = generation;
  try {
    const member = await api.authorize(); if (g !== generation) return;
    if (!member) { internalState = 'guest';previewAllowed=false;verifiedMemberId=null; return; }
    verifiedMemberId=member.user_id;previewAllowed=canPreviewCatalog(member);
    if(previewAllowed)ensurePrinted();
    internalState = 'loading'; render();
    const rows = await api.searchIndex(); if (g !== generation) return;
    items = rows; internal = true; internalState = 'ready'; render();
  } catch { if (g === generation) { internalState = 'error'; render(); } }
  finally { if (g === generation) { memberLoading = false; render(); } }
}

async function load() {
  if (loading) return;
  loading = true;
  byId('catalog-retry').hidden = true;
  byId('catalog-status').textContent = 'Cargando catálogo…';
  try {
    const rows = [];
    let cursor = null;
    do {
      const url = new URL(endpoint);
      if (cursor) url.searchParams.set('desde', cursor);
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Error('Catálogo no disponible');
      const page = await response.json();
      rows.push(...page.items);
      if (page.next && cursor && page.next <= cursor) throw Error('Paginación inválida');
      cursor = page.next;
    } while (cursor);
    publicItems = rows; items = internal ? items : rows;
    applyRoute();
    await loadInternal();
  } catch {
    byId('catalog-status').textContent = 'El catálogo no está disponible en este momento.';
    byId('catalog-retry').hidden = false;
  } finally {
    loading = false;
  }
}

for (const [key, name] of filterFields) {
  const label = document.createElement('label');
  label.hidden = true;
  const input = document.createElement('select');
  label.append(name, input);
  input.addEventListener('change', () => {
    if (input.value) selection[key] = input.value;
    else delete selection[key];
    location.hash = routeHash(selection);
  });
  filters.set(key, { label, input });
  byId('catalog-filters').append(label);
}

byId('catalog-clear').addEventListener('click', () => { location.hash = routeHash({}); });
byId('catalog-more').addEventListener('click', () => {
  const previous = visible;
  visible += 24;
  render();
  listing.children[previous]?.focus();
});
byId('catalog-retry').addEventListener('click', () => publicItems ? loadInternal() : load());

function onRoute() {
  const [route, query] = location.hash.slice(1).split('?');
  if (route !== 'colecciones') return;
  if (items) { const reading = printView; applyRoute(); if (reading && printView) byId('catalog-print').scrollIntoView({block:'start',behavior:'instant'}); loadInternal(); }
  else load();
}
window.addEventListener('hashchange', onRoute);
window.addEventListener('storage',event => { if (session && (event.key === session.storageKey || event.key === null)) { clearInternal(); if (event.newValue) loadInternal(); } });
document.addEventListener('visibilitychange',() => { if (document.visibilityState !== 'visible' || !session) return; const current=session.get();if(!current)clearInternal();else if(verifiedMemberId&&current.user?.id!==verifiedMemberId){clearInternal();loadInternal();}else if(!internal)loadInternal(); });
onRoute();

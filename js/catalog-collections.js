import {normal,parseSelection,selectionHash,validField} from './catalog-search.js';

const text = value => typeof value === 'string' ? value : '';
const strings = value => Array.isArray(value) ? value.filter(v => typeof v === 'string') : [];
const collator = new Intl.Collator('es',{numeric:true,sensitivity:'base'});

function parseCollection(raw) {
  if (!raw || typeof raw !== 'object' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw.id) || typeof raw.name !== 'string' || !raw.name.trim()) return null;
  if (!Array.isArray(raw.categories) || !raw.categories.length || !raw.categories.every(c => typeof c === 'string')) return null;
  const labels = raw.labels && typeof raw.labels === 'object' && !Array.isArray(raw.labels) ? Object.fromEntries(Object.entries(raw.labels).filter(([,v]) => typeof v === 'string')) : {};
  return {id:raw.id,name:raw.name,categories:raw.categories,summary:text(raw.summary),text:strings(raw.text),cover:text(raw.cover),featured:strings(raw.featured),quickField:raw.quickField === 'brand' ? 'brand' : 'category',quickLabel:text(raw.quickLabel),labels};
}
export function parseCollections(json) {
  const intro = json?.intro ?? {};
  const collections = []; const seen = new Set();
  for (const raw of Array.isArray(json?.collections) ? json.collections : []) { const c = parseCollection(raw); if (c && !seen.has(c.id)) { seen.add(c.id); collections.push(c); } }
  return {intro:{eyebrow:text(intro.eyebrow),title:text(intro.title),text:text(intro.text)},collections};
}
export function inCollection(item,collection) { return !collection || collection.categories.some(c => normal(c) === normal(item?.category)); }
export function countByCollection(items,collections) { return new Map(collections.map(c => [c.id,items.filter(item => inCollection(item,c)).length])); }
export function quickLinks(items,collection,limit=8) {
  const counts = new Map();
  for (const item of items) { if (!inCollection(item,collection)) continue; const value = String(item[collection.quickField] ?? '').trim(); if (value) counts.set(value,(counts.get(value) ?? 0) + 1); }
  return [...counts].map(([value,count]) => ({value,count})).sort((a,b) => b.count - a.count || collator.compare(a.value,b.value)).slice(0,limit);
}
const particles = new Set(['y','e','de','del','la','las','los','el']);
export function displayLabel(value) { return String(value).replace(/\S+/g, word => /^\p{Ll}/u.test(word) && !particles.has(word) ? word[0].toUpperCase() + word.slice(1) : word); }
export function featuredItems(items,codes) { const byCode = new Map(items.map(item => [item.code,item])); return codes.map(code => byCode.get(code)).filter(Boolean); }
export function parseBrowseRoute(hash,collections) {
  const params = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?')+1) : ''); const selection = parseSelection(hash);
  const grid = (collection,sel=selection) => ({view:'grid',collection,selection:sel});
  const withoutTipo = () => { const {category,...rest} = selection; return params.has('category') ? selection : rest; };
  if (!collections.length || params.has('vista')) return grid(null);
  if (params.has('coleccion')) { const c = collections.find(x => x.id === params.get('coleccion')); return c ? grid(c,withoutTipo()) : {view:'landing',collection:null,selection:{}}; }
  const machines = collections.find(x => x.id === 'maquinas');
  if (params.get('tipo') === 'Máquinas de escribir' && machines) return grid(machines,withoutTipo());
  if (params.get('ver') === 'todo' || Object.keys(selection).length) return grid(null);
  return {view:'landing',collection:null,selection:{}};
}
export function browseHash(selection,collectionId) {
  if (collectionId) return '#colecciones?' + new URLSearchParams({coleccion:collectionId,...Object.fromEntries(Object.entries(selection).filter(([f,v]) => validField(f) && v))});
  return Object.keys(selection).length ? selectionHash(selection) : '#colecciones?ver=todo';
}

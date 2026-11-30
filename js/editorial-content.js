// Shared by the editor, the reader and both publication listings.
export const layouts = ['right','left','small','centered','full','columns','mosaic','text'];
export function safeURL(value) {
  try { const url = new URL(String(value || '').trim()); return ['https:','http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export function cleanText(html) {
  const template = document.createElement('template');
  template.innerHTML = String(html || '');
  const allowed = new Set(['P','BR','H2','H3','BLOCKQUOTE','STRONG','B','EM','I','U','S','UL','OL','LI','A','DIV','SPAN','SUB','SUP']);
  for (const node of [...template.content.querySelectorAll('*')]) {
    if (['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','FORM','INPUT','BUTTON','TEXTAREA','TEMPLATE','LINK','META'].includes(node.tagName)) { node.remove(); continue; }
    if (!allowed.has(node.tagName)) { node.replaceWith(...node.childNodes); continue; }
    const href = node.tagName === 'A' ? node.getAttribute('href') : '';
    for (const attribute of [...node.attributes]) node.removeAttribute(attribute.name);
    if (href && (safeURL(href) || /^#[\w-]+$/.test(href))) { node.setAttribute('href',href); node.setAttribute('rel','noopener noreferrer'); }
  }
  const walker = document.createTreeWalker(template.content,128); const comments=[];
  while(walker.nextNode())comments.push(walker.currentNode);
  comments.forEach(node=>node.remove());
  return template.innerHTML;
}
export function slugify(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,120).replace(/-+$/,'');
}
export function normalizeDocument(data) {
  if (!data || !Array.isArray(data.blocks) || data.blocks.length > 200) throw Error('El documento debe tener hasta 200 contenedores.');
  const string = (key,max) => String(data[key] || '').trim().slice(0,max);
  return {version:2,title:string('title',300),deck:string('deck',4000),author:string('author',200),section:string('section',120)||'Historias',slug:slugify(data.slug),cover:safeURL(data.cover),coverAlt:string('coverAlt',500),blocks:data.blocks.map(b=>({layout:layouts.includes(b.layout)?b.layout:'right',text:cleanText(b.text),img:safeURL(b.img),alt:String(b.alt||'').slice(0,500),caption:String(b.caption||'').slice(0,2000),width:Math.max(15,Math.min(100,Number(b.width)||({small:23,left:38,centered:57,full:100}[b.layout]||36)))}))};
}
export function validatePublication(document) {
  if (!document.title.trim() || document.title === 'Sin título') throw Error('Escribí el título antes de publicar.');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(document.slug)) throw Error('Completá el nombre del enlace.');
  const text = document.blocks.map(block=>block.text.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim()).join('');
  if (!text && !document.blocks.some(block=>block.img)) throw Error('Agregá contenido antes de publicar.');
}
export function renderBlocks(blocks) {
  return normalizeDocument({blocks}).blocks.map(block=>`<section class="block layout-${block.layout}" style="--image-width:${block.width}%"><div class="block-body">${block.img?`<figure class="picture"><img src="${escapeHTML(block.img)}" alt="${escapeHTML(block.alt)}" loading="lazy">${block.caption?`<figcaption class="caption">${escapeHTML(block.caption)}</figcaption>`:''}</figure>`:''}<div class="text">${block.text}</div></div></section>`).join('');
}
export function publicationHref(slug,base='../') { return `${base}historias/publicacion.html?slug=${encodeURIComponent(slug)}`; }
export function cardData(row,base='../') {
  const doc = row.document;
  return {title:doc.title,text:doc.deck,eyebrow:[doc.section,doc.author].filter(Boolean).join(' · '),image:safeURL(doc.cover)||safeURL(doc.blocks?.find(b=>b.img)?.img),alt:doc.coverAlt||doc.title,href:publicationHref(row.slug,base)};
}

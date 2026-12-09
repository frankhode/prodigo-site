import {catalogFacetKeys} from './catalog-search.js';
export const endpoint = 'https://wgtircsltokentekqgdq.supabase.co/functions/v1/museum-catalog';
const base = 'https://wgtircsltokentekqgdq.supabase.co';
const key = 'sb_publishable_IiOilYnrWkqTHhvZSLeU_w_F2WS54gi';
export const isCode = value => /^P\d{6}$/.test(value || '');
export const isUUID = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');
export function photoURL(code, index = 1) {
  if (!isCode(code) || !Number.isSafeInteger(index) || index < 1) throw Error('Foto inválida.');
  const url = new URL(endpoint); url.searchParams.set('foto', code);
  if (index > 1) url.searchParams.set('imagen', index);
  return url.href;
}
export function itemTitle(item) {
  const f = item.guided_details?.fields || {};
  return item.catalog?.documentTitle || [item.brand, item.model].filter(Boolean).join(' ') || ['Título','Título o descripción','Nombre del objeto','Tema o retratado','Lugar o tema','Título o tema','Producto o servicio','Tema'].map(k => f[k]).find(v => typeof v === 'string' && v.trim()) || item.category || item.code;
}
export function itemHref(code) { return 'objeto.html?codigo=' + encodeURIComponent(code); }
export function photoCount(item) { return Number.isSafeInteger(item.photo_count) && item.photo_count >= 0 ? item.photo_count : 1; }
export async function publicItem(code, fetcher = fetch) {
  if (!isCode(code)) throw Error('Indicá un código de inventario válido.');
  let cursor = '';
  for (let page = 0; page < 1000; page++) {
    const url = new URL(endpoint); if (cursor) url.searchParams.set('desde', cursor);
    const r = await fetcher(url, {method:'GET', cache:'no-store', signal:AbortSignal.timeout(15000)});
    if (!r.ok) throw Error('No se pudo cargar el catálogo.');
    const data = await r.json();
    if (!Array.isArray(data.items)) throw Error('Respuesta de catálogo inválida.');
    const item = data.items.find(i => i.code === code); if (item) return item;
    if (!data.next) return null;
    if (!isCode(data.next) || data.next <= cursor) throw Error('Paginación inválida.');
    if (data.next > code) return null;
    cursor = data.next;
  }
  throw Error('No se pudo completar la consulta.');
}
// All collection requests below require an existing, validated member session.
// No inventory, cataloguing or research mutation is exposed by this client.
export function memberClient(session, fetcher = fetch) {
  let account = null;
  async function authorize() { const member = await session.resume(); account = member?.user_id || null; return member; }
  async function read(path, blob = false) {
    if (!account) throw Error('Ingresá a Pródigo para consultar la documentación.');
    let token = await session.session();
    const validate = s => { if (!s?.access_token || s.user?.id !== account) throw Error('La sesión cambió. Volvé a ingresar.'); };
    const send = s => fetcher(base + path, {method:'GET', cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(25000), headers:{apikey:key, Authorization:'Bearer ' + s.access_token}});
    validate(token); let r = await send(token);
    if (r.status === 401) { token = await session.session(token.access_token); validate(token); r = await send(token); }
    if (!r.ok) throw Error(r.status === 403 || r.status === 401 ? 'No tenés acceso a esta documentación.' : 'No se pudo consultar la documentación.');
    validate(await session.session());
    return blob ? r.blob() : r.json();
  }
  async function rows(table, params) {
    const all = [];
    for (let offset = 0; offset < 25000; offset += 200) {
      const p = new URLSearchParams({...params, limit:'200', offset:String(offset)});
      const page = await read('/rest/v1/' + table + '?' + p);
      if (!Array.isArray(page)) throw Error('Respuesta inválida.');
      all.push(...page); if (page.length < 200) return all;
    }
    throw Error('La consulta excede el límite de resultados.');
  }
  const inventoryFields = 'code,category,brand,model,manufacture_date,type,original_number,notes,guided_details,photo_path,extra_photos,destination';
  function inventory(codes) {
    const valid = [...new Set(codes.filter(isCode))]; if (!valid.length) return Promise.resolve([]);
    return rows('inventory_items', {select:inventoryFields, code:'in.(' + valid.join(',') + ')', order:'code.asc'}).then(items => items.map(item => ({...item, photo_count:item.photo_path ? 1 + (item.extra_photos?.length || 0) : 0})));
  }
  return {
    authorize,
    async dossier(code) {
      if (!isCode(code)) throw Error('Código inválido.');
      const [items, catalog, incoming, links] = await Promise.all([
        inventory([code]),
        rows('machine_catalog_records', {select:'inventory_code,payload', inventory_code:'eq.' + code, order:'inventory_code.asc'}),
        rows('machine_catalog_records', {select:'inventory_code,payload', 'payload->documents':'cs.' + JSON.stringify([{targetId:code}]), order:'inventory_code.asc'}),
        rows('research_links', {select:'id,text_id,object_code,relation,note', object_code:'eq.' + code, order:'id.asc'})
      ]);
      const record = catalog[0]?.payload || {};
      const textIds = [...new Set(links.map(l => l.text_id).filter(isUUID))];
      // A shared research text is a contextual connection, not a direct object relationship.
      const [contextLinks, texts] = textIds.length ? await Promise.all([
        rows('research_links', {select:'id,text_id,object_code,relation,note', text_id:'in.(' + textIds.join(',') + ')', object_code:'not.is.null', order:'id.asc'}),
        rows('research_texts', {select:'id,code,title', id:'in.(' + textIds.join(',') + ')', order:'code.asc'})
      ]) : [[],[]];
      const relatedCodes = [...(record.documents || []).map(d => d.targetId), ...incoming.map(r => r.inventory_code), ...contextLinks.map(l => l.object_code)].filter(c => isCode(c) && c !== code);
      const related = await inventory(relatedCodes);
      return {item:items[0] || null, record, incoming, links, related, texts, contextLinks};
    },
    async searchIndex() {
      const [items, catalog] = await Promise.all([
        rows('inventory_items', {select:inventoryFields + ',photo_crop',order:'code.asc'}),
        rows('machine_catalog_records', {select:'inventory_code,documentTitle:payload->>documentTitle,' + catalogFacetKeys.map(k => k + ':payload->>' + k).join(','),order:'inventory_code.asc'})
      ]);
      const byCode = new Map(catalog.map(r => [r.inventory_code,r]));
      return items.map(item => ({...item,catalog:byCode.get(item.code) || {},internal:true,photo_count:item.photo_path ? 1+(item.extra_photos?.length || 0) : 0}));
    },
    async text(identifier) {
      const filter = /^TX\d{6}$/.test(identifier || '') ? {code:'eq.' + identifier} : isUUID(identifier) ? {id:'eq.' + identifier} : null;
      if (!filter) throw Error('Identificador de texto inválido.');
      const [text] = await rows('research_texts', {select:'id,code,title,kind,author,body,sources,historical_date,images',...filter,order:'code.asc'});
      if (!text) return null;
      const links = await rows('research_links', {select:'id,text_id,object_code,related_text_id,relation,note',text_id:'eq.'+text.id,order:'id.asc'});
      const related = await inventory(links.map(l => l.object_code).filter(isCode));
      return {text,links,related};
    },
    async inventoryPhoto(path) {
      if (typeof path !== 'string' || !path || path.split('/').some(p => !p || p === '.' || p === '..')) throw Error('Ruta de foto inválida.');
      return read('/storage/v1/object/authenticated/inventory-photos/' + path.split('/').map(encodeURIComponent).join('/'), true);
    },
    async researchPhoto(path) {
      if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|png)$/.test(path || '')) throw Error('Foto inválida.');
      return read('/storage/v1/object/authenticated/research-media/' + path, true);
    }
  };
}
export function relationEntries(code, record, incoming = [], contextLinks = [], texts = []) {
  const entries = (record.documents || []).map(d => ({...d, code:isCode(d.targetId) ? d.targetId : '', incoming:false}));
  for (const row of incoming) {
    if (row.inventory_code === code) continue;
    for (const d of row.payload?.documents || []) if (d.targetId === code && !entries.some(e => e.code === row.inventory_code && e.relation === d.relation)) entries.push({...d, code:row.inventory_code, incoming:true});
  }
  const contextual = new Map();
  for (const link of contextLinks) {
    if (!isCode(link.object_code) || link.object_code === code || entries.some(e => e.code === link.object_code)) continue;
    const text = texts.find(t => t.id === link.text_id); if (!text) continue;
    if (!contextual.has(link.object_code)) contextual.set(link.object_code,{code:link.object_code,relation:'Vinculados a los mismos textos',contextual:true,via:[]});
    const entry = contextual.get(link.object_code); if (!entry.via.some(t => t.id === text.id)) entry.via.push(text);
  }
  return [...entries,...contextual.values()];
}
export const fieldGroups = [
  ['Fabricación y características', [['manufacturer','Fabricante'],['designer','Diseñador'],['modelFrom','Inicio de fabricación del modelo'],['modelTo','Fin de fabricación del modelo'],['productionQuantity','Cantidad producida'],['patents','Patentes'],['dimensions','Dimensiones (cm)'],['weight','Peso (kg)'],['materials','Materiales'],['body','Cuerpo'],['base','Base'],['keys','Teclas'],['lid','Tapa'],['case','Funda / estuche'],['paint','Acabado'],['ribbon','Carrete y cinta'],['components','Componentes'],['accessories','Accesorios'],['parts','Partes'],['typeface','Tipografía'],['typeCard','Muestra de caracteres'],['datingSource','Criterio de datación'],['modelNotes','Notas del modelo'],['collection','Colección'],['observations2','Observaciones']]],
  ['Circulación comercial', [['importer','Importador'],['representative','Representante'],['distributor','Distribuidor'],['dealer','Concesionario'],['retailer','Establecimiento comercial'],['historicalPrice','Precio histórico'],['priceCurrency','Moneda'],['priceDate','Fecha del precio'],['financing','Financiación'],['warranty','Garantía'],['technicalService','Servicio técnico'],['relatedAdvertising','Publicidad relacionada'],['observations3','Observaciones']]],
  ['Historia y procedencia', [['provenance','Procedencia'],['previousOwner','Propietarios anteriores'],['users','Usuarios'],['usePlaces','Lugares de utilización'],['useFunction','Actividad o función'],['events','Acontecimientos'],['moves','Traslados'],['graphics','Inscripciones y sellos'],['testimonials','Testimonios'],['acquisitionDate','Fecha de adquisición'],['acquisition','Modalidad de adquisición'],['acquisitionPrice','Precio de adquisición'],['history','Historia de la pieza'],['observations4','Observaciones']]],
  ['Conservación', [['condition','Estado general'],['componentCondition','Estado por componente'],['originality','Originalidad'],['completeness','Integridad'],['working','Funcionamiento'],['missingParts','Faltantes'],['deterioration','Deterioros'],['alterations','Alteraciones'],['conditionNotes','Limpieza, daños e intervenciones'],['repairs','Reparaciones'],['restorations','Restauraciones'],['conservation','Intervenciones futuras'],['technicalPhotos','Registro técnico'],['location','Ubicación física'],['observations6','Observaciones']]],
  ['Contexto y museografía', [['historicalContext','Contexto histórico'],['socialContext','Contexto social'],['relatedPeople','Personajes relacionados'],['associatedObjects','Objetos asociados'],['periodObjects','Mobiliario de época'],['periodMoney','Monedas y billetes'],['museography','Guion museográfico'],['trajectory','Exposiciones'],['heritageValue','Valoración patrimonial'],['educationalMaterial','Material educativo'],['art','Intervenciones artísticas'],['artPhoto','Fotografía artística'],['photoAuthor','Autor de la fotografía'],['observations7','Observaciones']]],
  ['Registro y fuentes', [['ownership','Titularidad'],['valuation','Tasación'],['catalogingDate','Fecha de catalogación'],['cataloger','Responsable'],['sources','Fuentes'],['certainty','Grado de certeza'],['reviewer','Revisor'],['validationUpdateDate','Actualización'],['publicationStatus','Estado de publicación'],['reproductionRights','Derechos de reproducción'],['status','Estado de catalogación'],['notes','Notas generales'],['observations8','Observaciones']]],
];

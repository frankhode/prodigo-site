const publicFields = {category:'Clase de objeto',brand:'Marca',model:'Modelo',manufacture_date:'Fecha',type:'Tipo / versión',original_number:'Numeración / serie',code:'Inventario'};
const privateFields = {color:'Color',country:'País',machine_type:'Tipo de máquina',mechanism:'Sistema de funcionamiento',keyboard_language:'Idioma del teclado',keyboard_layout:'Teclado'};
export const catalogLabels = {manufacturer:'Fabricante',designer:'Diseñador',modelFrom:'Inicio de fabricación',modelTo:'Fin de fabricación',dimensions:'Dimensiones',weight:'Peso',materials:'Materiales',body:'Cuerpo',base:'Base',keys:'Teclas',lid:'Tapa',case:'Estuche',paint:'Acabado',collection:'Colección',importer:'Importador',representative:'Representante',distributor:'Distribuidor',dealer:'Concesionario',retailer:'Establecimiento comercial',priceCurrency:'Moneda',priceDate:'Fecha del precio',acquisition:'Modalidad de adquisición',acquisitionDate:'Fecha de adquisición',condition:'Conservación',working:'Funcionamiento',originality:'Originalidad',location:'Ubicación',cataloger:'Catalogador',certainty:'Grado de certeza',reviewer:'Revisor',publicationStatus:'Estado de publicación',status:'Estado de catalogación',documentType:'Tipo documental',documentAuthor:'Autor / entidad',documentDate:'Fecha documental',documentLanguage:'Idioma',documentExtent:'Extensión'};
export const catalogFacetKeys = Object.keys(catalogLabels);
export const normal = value => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ');
export function validField(field) { return Object.hasOwn(publicFields,field) || Object.hasOwn(privateFields,field) || field.startsWith('catalog.') && Object.hasOwn(catalogLabels,field.slice(8)) || /^guided\.[^\x00-\x1f]{1,120}$/.test(field); }
export function fieldLabel(field) { return publicFields[field] || privateFields[field] || (field.startsWith('catalog.') ? catalogLabels[field.slice(8)] : field.startsWith('guided.') ? field.slice(7) : field); }
export function isPrivateField(field) { return !Object.hasOwn(publicFields,field); }
export function searchable(field,value) { return validField(field) && typeof value === 'string' && value.trim().length > 0 && value.length <= 160 && !/[\r\n]/.test(value); }
export function fieldValue(item,field) {
  const f = item.guided_details?.fields || {};
  const values = {color:f.Color,country:f['País'] ?? f['País de fabricación'],machine_type:f.Tipo,mechanism:f['Sistema de funcionamiento'],keyboard_language:f['Idioma del teclado'],keyboard_layout:f['Distribución del teclado'] ?? f.Teclado};
  if (Object.hasOwn(publicFields,field)) return item[field] ?? '';
  if (Object.hasOwn(privateFields,field)) return values[field] ?? '';
  if (field.startsWith('guided.')) return f[field.slice(7)] ?? '';
  if (field.startsWith('catalog.')) return item.catalog?.[field.slice(8)] ?? '';
  return '';
}
export function matchesSelection(item,selection,except) { return Object.entries(selection).every(([field,value]) => field === except || normal(fieldValue(item,field)) === normal(value)); }
export function parseSelection(hash) {
  const query = hash.slice(hash.indexOf('?')+1); const params = new URLSearchParams(hash.includes('?') ? query : ''); const selection = {};
  const legacy = params.get('tipo'); if (legacy) selection.category = legacy === 'Máquinas de escribir' ? 'Máquina de escribir' : legacy;
  for (const [field,value] of params) if (validField(field) && value && value.length <= 500) selection[field] = value;
  return selection;
}
export function selectionHash(selection) { const params = new URLSearchParams(Object.entries(selection).filter(([field,value]) => validField(field) && value)); return '#colecciones' + (params.size ? '?' + params : ''); }
export function searchHref(field,value,base='../') { return searchable(field,value) ? base + selectionHash({[field]:value}) : ''; }
export function textHref(text,objectCode='') { const id = text.code || text.id; return 'texto.html?texto=' + encodeURIComponent(id) + (/^P\d{6}$/.test(objectCode) ? '&objeto=' + objectCode : ''); }

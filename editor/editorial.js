import {editor} from './composer.js';
import {api} from '../js/editorial-api.js';
import {normalizeDocument,validatePublication,slugify,safeURL,escapeHTML,publicationHref} from '../js/editorial-content.js';
const $=id=>document.getElementById(id);
const labels={draft:'Borrador',published:'Publicada',archived:'Archivada'};
let member=null,rows=[],current=null,working=false,uploadTarget='block',checkpointTimer;
const checkpointKey=()=>`prodigo-editorial-recovery-${member?.user_id}`;
function notify(message){$('message').textContent=message;$('message').hidden=!message;}
function confirmAction(title,text,label='Confirmar'){
  return new Promise(resolve=>{const dialog=$('confirmDialog');$('confirmTitle').textContent=title;$('confirmText').textContent=text;$('confirmAction').textContent=label;dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});dialog.showModal();});
}
async function run(task){
  if(working)return;working=true;document.body.classList.add('busy');$('writingView').inert=true;$('writingControls').inert=true;
  try{await task();}catch(error){notify(error.message);}finally{working=false;document.body.classList.remove('busy');$('writingView').inert=false;$('writingControls').inert=false;}
}
function localCopies(){
  const saved=JSON.parse(localStorage.getItem(checkpointKey())||'{}');
  return saved.row?{[saved.row.id]:saved}:saved;
}
function renderCopies(){
  const host=$('recoveryList');host.replaceChildren();
  const copies=Object.values(localCopies()).sort((a,b)=>b.at-a.at);
  $('recoverLocal').hidden=!copies.length;
  for(const copy of copies){const button=document.createElement('button');button.textContent='Recuperar: '+(copy.document.title||'Sin título');button.onclick=()=>run(async()=>{
    if(!await mayLeave())return;
    if(copy.row.revision){const latest=await api.get(copy.row.id);if(latest.revision!==copy.row.revision)notify('La versión de Pródigo cambió. La copia se abre sin sobrescribirla: exportá el JSON antes de volver a abrir la versión actual.');}
    showDocument(copy.row,copy.document);editor.mark();
  });host.append(button);}
}
function checkpoint(){
  if(!member||!current||!editor.dirty)return;
  try{const copies=localCopies();copies[current.id]={row:current,document:editor.snapshot(),at:Date.now()};localStorage.setItem(checkpointKey(),JSON.stringify(copies));$('recoverLocal').hidden=false;}
  catch{$('status').textContent='Cambios sin guardar · no se pudo crear la copia local';}
}
function clearCheckpoint(){clearTimeout(checkpointTimer);try{const copies=localCopies();if(current)delete copies[current.id];if(Object.keys(copies).length)localStorage.setItem(checkpointKey(),JSON.stringify(copies));else localStorage.removeItem(checkpointKey());renderCopies();}catch{}}
document.addEventListener('editorial-change',()=>{clearTimeout(checkpointTimer);checkpointTimer=setTimeout(checkpoint,800);});
window.addEventListener('pagehide',checkpoint);
document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
async function mayLeave(){if(!current||!editor.dirty)return true;checkpoint();return confirmAction('Cambios sin guardar','¿Salir de esta publicación? Quedará una copia local para recuperar desde Publicaciones.','Salir sin guardar');}
function showLibrary(){
  editor.readOff();current=null;editor.saved();$('libraryView').hidden=false;$('writingView').hidden=true;$('writingControls').hidden=true;$('libraryButton').hidden=true;document.title='Estudio editorial · Pródigo';renderList();
}
function showDocument(row,document=row.document){
  current=row;delete $('slug').dataset.manual;editor.readOff();editor.load(normalizeDocument(document));
  $('title').dataset.placeholder='Título';$('deck').dataset.placeholder='Bajada';$('author').dataset.placeholder='Autor';
  $('libraryView').hidden=true;$('writingView').hidden=false;$('writingControls').hidden=false;$('libraryButton').hidden=false;
  $('postState').textContent=labels[row.status];$('postState').className='badge '+row.status;
  $('publish').textContent=row.status==='published'?'Actualizar publicación':'Publicar';$('publish').hidden=row.status==='archived';
  $('save').hidden=row.status==='archived';$('archive').hidden=row.status==='archived';$('restore').hidden=row.status!=='archived';$('unpublish').hidden=row.status!=='published';
  $('slug').disabled=!!row.published_at;$('slug').title=row.published_at?'El enlace se conserva después de la primera publicación.':'';
  $('publicLink').hidden=row.status!=='published';$('publicLink').href=publicationHref(row.slug);
  $('status').textContent=row.status==='archived'?'Restaurá el borrador para volver a publicar.':'Guardado en Pródigo';
  window.document.title=(document.title||'Sin título')+' · Estudio editorial';window.scrollTo(0,0);
  if(row.status==='published'&&row.revision!==row.published_revision)$('status').textContent='Borrador guardado · cambios pendientes de publicar';
  $('writingView').querySelectorAll('[contenteditable]').forEach(el=>el.setAttribute('contenteditable',row.status==='archived'?'false':'true'));
  if(row.status==='archived')$('status').textContent='Archivada · restaurá antes de editar';
}
function newDocument(document={title:'Sin título',deck:'',author:'',section:'Historias',slug:'',cover:'',coverAlt:'',blocks:[{layout:'text',text:'<p></p>',img:'',alt:'',caption:'',width:36}]}){
  const row={id:crypto.randomUUID(),revision:0,status:'draft',published_at:null,slug:document.slug||'',document};
  showDocument(row);editor.mark();$('status').textContent='Nueva publicación · sin guardar';$('title').focus();
}
function renderList(){
  const query=$('search').value.trim().toLocaleLowerCase('es'),state=$('stateFilter').value;
  const visible=rows.filter(row=>(state==='all'||row.status===state)&&[row.document.title,row.document.author,row.document.section].join(' ').toLocaleLowerCase('es').includes(query));
  $('listStatus').textContent=`${visible.length} ${visible.length===1?'publicación':'publicaciones'}`;
  $('postList').replaceChildren();
  if(!visible.length){const empty=document.createElement('p');empty.className='empty-list';empty.textContent=rows.length?'No hay publicaciones con estos filtros.':'Todavía no hay publicaciones. Creá la primera.';$('postList').append(empty);return;}
  for(const row of visible){
    const card=document.createElement('article');card.className='post-card';const doc=row.document;const cover=safeURL(doc.cover)||safeURL(doc.blocks.find(block=>block.img)?.img);
    card.innerHTML=`${cover?`<img src="${escapeHTML(cover)}" alt="" loading="lazy">`:'<div class="no-cover" aria-hidden="true"></div>'}<div><span class="badge ${row.status}">${labels[row.status]}</span><h2>${escapeHTML(doc.title||'Sin título')}</h2><p>${escapeHTML([doc.section,doc.author].filter(Boolean).join(' · '))}<br>Modificada ${new Date(row.updated_at).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'})}</p></div>`;
    const actions=document.createElement('div');actions.className='card-actions';const edit=document.createElement('button');edit.textContent=row.status==='archived'?'Abrir archivada':'Editar';edit.onclick=()=>run(async()=>{notify('');showDocument(await api.get(row.id));});actions.append(edit);
    if(row.status==='published'){const link=document.createElement('a');link.textContent='Ver publicación';link.href=publicationHref(row.slug);link.target='_blank';link.rel='noopener';actions.append(link);}
    card.append(actions);$('postList').append(card);
  }
}
async function refreshList(){rows=await api.list();renderList();}
async function signedIn(){
  member=await api.member();$('loginForm').hidden=true;$('publicationLibrary').hidden=false;$('logout').hidden=false;$('account').textContent=member.display_name;notify('');
  try{await refreshList();$('newPost').disabled=false;}catch(error){$('newPost').disabled=true;throw error;}
  try{$('recoverLocal').hidden=!localStorage.getItem(checkpointKey());}catch{}
}
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{notify('');await api.login($('username').value,$('password').value);$('password').value='';await signedIn();});};
$('logout').onclick=()=>run(async()=>{if(!await mayLeave())return;checkpoint();try{await api.logout();}finally{member=null;rows=[];showLibrary();$('loginForm').hidden=false;$('publicationLibrary').hidden=true;$('logout').hidden=true;$('newPost').disabled=true;$('account').textContent='';notify('');}});
$('newPost').onclick=()=>run(async()=>{notify('');if(await mayLeave())newDocument();});
$('libraryButton').onclick=()=>run(async()=>{if(!await mayLeave())return;showLibrary();notify('');await refreshList();});
$('refreshLibrary').onclick=()=>run(async()=>{notify('');await refreshList();$('newPost').disabled=false;});
$('search').oninput=renderList;$('stateFilter').onchange=renderList;
$('title').addEventListener('input',()=>{if(!current?.published_at&&!$('slug').dataset.manual)$('slug').value=slugify($('title').textContent);});
$('slug').addEventListener('input',()=>{$('slug').dataset.manual='true';});
async function persist(action){
  if(!current)return;
  let document=normalizeDocument(editor.snapshot());
  if(!document.slug)document.slug=slugify(document.title)||`publicacion-${current.id.slice(0,8)}`;
  if(action==='publish'){
    validatePublication(document);
    if(!await confirmAction(current.status==='published'?'Actualizar publicación':'Publicar historia',current.status==='published'?'Los cambios reemplazarán la versión visible en el sitio.':'La publicación quedará visible en Historias y en la portada.',current.status==='published'?'Actualizar':'Publicar'))return;
  }
  if(action==='archive'&&!await confirmAction('Archivar publicación','Se retirará del sitio público. Podrás restaurarla como borrador.','Archivar'))return;
  if(action==='unpublish'&&!await confirmAction('Retirar a borrador','La publicación dejará de estar visible en el sitio. Se conservará su contenido en el estudio.','Retirar'))return;
  if(action==='delete'&&!await confirmAction('Borrar publicación','Se borrarán el borrador y la versión pública. Esta acción no se puede deshacer. Podés exportar el JSON antes de continuar.','Borrar definitivamente'))return;
  if(current.revision===0&&action==='delete'){clearCheckpoint();showLibrary();notify('Publicación descartada.');return;}
  if(current.revision===0&&action==='archive')throw Error('Guardá el borrador antes de archivarlo.');
  const row=await api.save(current,document,action);
  clearCheckpoint();editor.saved();
  if(action==='delete'){showLibrary();notify('Publicación borrada.');await refreshList();return;}
  showDocument(row);
  if(action==='save')$('status').textContent=row.status==='published'?'Borrador guardado · cambios pendientes de publicar':'Borrador guardado en Pródigo';
  else notify({publish:'Publicación actualizada en el sitio.',archive:'Publicación archivada.',restore:'Restaurada como borrador.',unpublish:'Publicación retirada a borrador.'}[action]);
}
for(const [id,action] of [['save','save'],['publish','publish'],['archive','archive'],['restore','restore'],['unpublish','unpublish'],['deletePost','delete']])$(id).onclick=()=>run(async()=>{notify('');checkpoint();await persist(action);});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(current&&!working&&current.status!=='archived')$('save').click();}});
$('recoverLocal').onclick=()=>{try{renderCopies();$('recoveryList').hidden=!$('recoveryList').hidden;}catch(error){notify(error.message);}};
$('recoverLegacy').onclick=()=>run(async()=>{if(!await mayLeave())return;const saved=localStorage.getItem('prodigo-editor-gulliver-v1');if(!saved)throw Error('No hay un borrador del editor anterior en este navegador. Podés importar un JSON.');newDocument(JSON.parse(saved));});
$('demoPost').onclick=()=>run(async()=>{if(await mayLeave())newDocument(editor.demo());});
for(const [id,target]of [['uploadImage','block'],['uploadCover','cover']])$(id).onclick=()=>{uploadTarget=target;$('imageFile').click();};
$('imageFile').onchange=()=>{const file=$('imageFile').files[0];$('imageFile').value='';if(!file)return;run(async()=>{
  if(current?.status==='archived')throw Error('Restaurá la publicación antes de editarla.');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024)throw Error('Elegí una imagen JPG, PNG o WEBP de hasta 25 MB.');
  const bitmap=await createImageBitmap(file);const ratio=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.88));if(!blob||blob.type!=='image/webp')throw Error('Este navegador no pudo convertir la imagen a WEBP.');
  const url=await api.upload(blob);
  if(uploadTarget==='cover'){$('cover').value=url;editor.mark();}else editor.image(url,file.name.replace(/\.[^.]+$/,''));
  checkpoint();notify('Imagen cargada. Guardá el borrador para conservar el vínculo.');
});};
// The import is a content replacement, never a change of database identity or revision.
const importOriginal=$('importFile').onchange;
$('importFile').onchange=async e=>{if(current?.status==='archived'){notify('Restaurá la publicación antes de importar contenido.');e.target.value='';return;}const stableSlug=current?.published_at?current.slug:null;await importOriginal(e);if(stableSlug)$('slug').value=stableSlug;};
// Block editing controls for archived records while keeping exports available.
$('writingView').addEventListener('click',e=>{if(current?.status==='archived'&&e.target.closest('button,input,select,summary')){e.preventDefault();e.stopImmediatePropagation();notify('Restaurá el borrador para editarlo.');}},true);
if(api.signedIn)run(signedIn);

$('preview').addEventListener('click',()=>{if(current?.status==='archived')$('writingView').querySelectorAll('[contenteditable]').forEach(el=>el.setAttribute('contenteditable','false'));});

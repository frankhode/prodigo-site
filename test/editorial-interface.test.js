import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const userId='11111111-1111-4111-8111-111111111111';
test('publication interface creates, saves, publishes, archives, restores, deletes and retains conflicts',async()=>{
 const html=await readFile(new URL('../editor/index.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://frankhode.github.io/prodigo-site/editor/'});
 const {window}=dom;
 Object.assign(globalThis,{Event:window.Event,window,document:window.document,localStorage:window.localStorage,sessionStorage:window.sessionStorage});
 window.scrollTo=()=>{};
 const dialog=window.document.getElementById('confirmDialog');
 dialog.showModal=()=>{dialog.open=true};dialog.close=value=>{dialog.returnValue=value;dialog.open=false;dialog.dispatchEvent(new window.Event('close'));};
 sessionStorage.setItem('prodigo-editorial-session-v1',JSON.stringify({access_token:'test-access',refresh_token:'test-refresh',expires_at:Date.now()/1000+3600,user:{id:userId}}));
 const records=new Map();const calls=[];let forceConflict=false;
 globalThis.fetch=async(url,options={})=>{
  const path=new URL(url).pathname;calls.push(path);
  let payload=[];
  if(path.endsWith('inventory_members'))payload=[{user_id:userId,display_name:'Fran'}];
  else if(path.endsWith('editorial_posts')){payload=[...records.values()];const id=new URL(url).searchParams.get('id');if(id)payload=payload.filter(row=>row.id===id.slice(3));}
  else if(path.endsWith('save_editorial_post')){
   if(forceConflict)return Response.json({code:'40001',message:'La publicación cambió. Exportá tus cambios.'},{status:400});
   const input=JSON.parse(options.body);const previous=records.get(input.p_id);
   if(input.p_action==='delete'){records.delete(input.p_id);payload={deleted:true};}
   else{const status={publish:'published',archive:'archived',restore:'draft',unpublish:'draft'}[input.p_action]||previous?.status||'draft';payload={...previous,id:input.p_id,revision:(previous?.revision||0)+1,slug:input.p_document.slug,status,document:input.p_document,updated_at:new Date().toISOString(),published_at:previous?.published_at||(input.p_action==='publish'?new Date().toISOString():null)};if(input.p_action==='publish')payload.published_revision=payload.revision;records.set(payload.id,structuredClone(payload));}
  }
  return Response.json(payload);
 };
 const $=id=>document.getElementById(id);
 const tick=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setImmediate(resolve));}throw Error('Interface did not settle');};
 const idle=()=>tick(()=>!document.body.classList.contains('busy'));
 const click=async id=>{$(id).click();await idle();};
 const confirm=async id=>{$(id).click();await tick(()=>dialog.open);dialog.close('confirm');await idle();};
 await import('../editor/editorial.js');await idle();
 assert.equal($('loginForm').hidden,true);assert.equal($('newPost').disabled,false);
 await click('newPost');assert.equal($('writingView').hidden,false);assert.equal($('composer').children.length,1);
 $('title').textContent='Una historia real';$('title').dispatchEvent(new window.Event('input'));
 const text=$('composer').querySelector('.text');text.innerHTML='<p>Contenido para publicar.</p>';text.dispatchEvent(new window.Event('input'));
 assert.equal($('slug').value,'una-historia-real');
 await click('save');assert.equal(records.size,1);assert.equal($('status').textContent,'Borrador guardado en Pródigo');
 assert.equal([...records.values()][0].document.blocks[0].text,'<p>Contenido para publicar.</p>');
 await confirm('publish');assert.equal($('postState').textContent,'Publicada');assert.equal($('publicLink').hidden,false);assert.equal($('slug').disabled,true);
 await click('libraryButton');assert.equal($('postList').querySelectorAll('article').length,1);
 $('postList').querySelector('button').click();await idle();assert.equal($('title').textContent,'Una historia real');
 $('deck').textContent='Edición pendiente';$('deck').dispatchEvent(new window.Event('input'));
 await click('save');assert.match($('status').textContent,/pendientes de publicar/);
 forceConflict=true;$('deck').textContent='No perder estos cambios';$('deck').dispatchEvent(new window.Event('input'));await click('save');
 assert.equal($('deck').textContent,'No perder estos cambios');assert.match($('message').textContent,/cambió/);assert.ok(localStorage.getItem('prodigo-editorial-recovery-'+userId));forceConflict=false;
 await click('save');await confirm('archive');assert.equal($('postState').textContent,'Archivada');assert.equal($('publicLink').hidden,true);assert.equal($('save').hidden,true);
 await click('restore');assert.equal($('postState').textContent,'Borrador');assert.equal($('title').getAttribute('contenteditable'),'true');
 await confirm('deletePost');assert.equal(records.size,0);assert.equal($('writingView').hidden,true);
 assert.ok(calls.some(path=>path.endsWith('save_editorial_post')));
 dom.window.close();
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const root=new URL('../',import.meta.url);
test('old administrative addresses redirect to the dashboard without an editing interface',async()=>{
 for(const [folder,title] of [['editor','Estudio editorial'],['admin','Edición de portada']]){
  const dom=new JSDOM(await readFile(new URL(folder+'/index.html',root),'utf8'));
  const doc=dom.window.document;const target='https://frankhode.github.io/prodigo-dashboard/'+folder+'/';
  assert.equal(doc.querySelector('meta[http-equiv=refresh]').content,'0;url='+target);
  assert.equal(doc.querySelector('link[rel=canonical]').href,target);
  assert.equal(doc.querySelector('a').href,target);assert.equal(doc.querySelector('form'),null);
  let destination;const location={search:'?vista=1',hash:'#publicaciones',replace:url=>destination=url};
  new Function('location',doc.querySelector('script').textContent)(location);
  assert.equal(destination,target+location.search+location.hash);assert.match(doc.title,new RegExp(title));
  dom.window.close();
 }
 for(const path of ['editor/composer.js','editor/editorial.js','editor/editorial.css','supabase/migrations/202611300001_editorial.sql'])await assert.rejects(()=>access(new URL(path,root)));
});
test('public client requests only published records, without authentication or write methods',async()=>{
 const calls=[];globalThis.fetch=async(url,options)=>{calls.push({url,options});return Response.json([{id:'public-story',slug:'historia',document:{title:'Historia'}}]);};
 const client=await import('../js/editorial-api.js');
 assert.deepEqual(Object.keys(client).sort(),['getPublication','listPublications']);
 assert.equal((await client.listPublications({limit:6}))[0].id,'public-story');
 assert.equal((await client.getPublication('historia')).slug,'historia');
 for(const {url,options}of calls){assert.equal(new URL(url).pathname,'/rest/v1/editorial_publications');assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,undefined);assert.equal(options.body,undefined);}
});
test('portada preview is opt-in, restricted to its parent, and survives async public loading',async()=>{
 const source=(await readFile(new URL('js/home-content.js',root),'utf8')).replace(/^import .*;\n/gm,'');
 async function scenario({preview=true,embedded=true,origin='https://frankhode.github.io',fromParent=true}={}){
  const dom=new JSDOM('<div id="home"><div class="intro"><span class="eyebrow"></span><p></p></div><section class="hero"><img><span class="eyebrow"></span><h1>Inicial</h1><p></p><a class="cta"><span></span></a></section></div>');
  const listeners={};const parent={};const window={parent:embedded?parent:null,addEventListener:(type,handler)=>listeners[type]=handler};if(!embedded)window.parent=window;
  const location=new URL('https://frankhode.github.io/prodigo-site/'+(preview?'?preview=portada':''));
  const data=title=>({intro:{},hero:{title},sections:[]});let finishData,finishPublications;
  const response=new Promise(resolve=>finishData=resolve);const publications=new Promise(resolve=>finishPublications=resolve);
  new Function('document','window','location','fetch','listPublications','cardData',source)(dom.window.document,window,location,()=>response,()=>publications,()=>({}));
  listeners.message({origin,source:fromParent?parent:{},data:{type:'PRODIGO_PREVIEW',payload:data('Borrador')}});
  const accepted=preview&&embedded&&origin==='https://frankhode.github.io'&&fromParent;
  assert.equal(dom.window.document.querySelector('h1').textContent,accepted?'Borrador':'Inicial');
  finishData({ok:true,json:async()=>data('Publicada')});finishPublications([]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(dom.window.document.querySelector('h1').textContent,accepted?'Borrador':'Publicada');
  dom.window.close();
 }
 await scenario();await scenario({preview:false});await scenario({embedded:false});await scenario({origin:'https://example.com'});await scenario({fromParent:false});
});

test('Gulliver remains a public reading page without its old editing tools',async()=>{
 const html=await readFile(new URL('historias/gulliver.html',root),'utf8');
 assert.doesNotMatch(html,/localStorage|saveCollage|resetCollage|contentEditable|editor-toggle|\.editing/);
 const dom=new JSDOM(html);
 assert.match(dom.window.document.querySelector('h1').textContent,/Gulliver/);
 assert.equal(dom.window.document.querySelectorAll('.reading > section').length,5);
 assert.equal(dom.window.document.querySelector('a[href="../editor/"]'),null);
 dom.window.close();
});

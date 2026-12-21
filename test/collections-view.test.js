import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {parseCollections} from '../js/catalog-collections.js';
import {renderLanding,renderCollectionHeader} from '../js/collections-view.js';

const parsed=parseCollections(JSON.parse(await readFile(new URL('../data/colecciones.json',import.meta.url),'utf8')));
const intro=parsed.intro;
const collections=parsed.collections.slice(0,2);
const maquinas=parsed.collections.find(c=>c.id==='maquinas');
function setup() {
 const {document}=new JSDOM('<!doctype html><body></body>').window;
 return {document,host:document.createElement('div')};
}

test('landing shows one card per collection with counts and an all-pieces link',()=>{
 const {host}=setup();
 renderLanding(host,{intro:{eyebrow:'El patrimonio',title:'Colecciones',text:'Texto'},collections,counts:new Map([['maquinas',542],['fotografia',254]]),total:881,photoUrl:c=>'foto?'+c});
 assert.equal(host.querySelector('h1').textContent,'Colecciones');
 const cards=[...host.querySelectorAll('a.collection-card')];
 assert.deepEqual(cards.map(a=>a.getAttribute('href')),['#colecciones?coleccion=maquinas','#colecciones?coleccion=fotografia']);
 assert.match(cards[0].textContent,/542 piezas/);
 assert.equal(cards[0].querySelector('img').getAttribute('src'),'foto?P000014');
 assert.equal(cards[0].querySelector('img').getAttribute('alt'),'');
 const all=host.querySelector('a.collection-all');
 assert.equal(all.getAttribute('href'),'#colecciones?ver=todo');
 assert.match(all.textContent,/881 piezas/);
});
test('landing without data still shows the cards, without counts',()=>{
 const {host}=setup();
 renderLanding(host,{intro,collections,counts:null,total:null,photoUrl:c=>c});
 assert.equal(host.querySelectorAll('a.collection-card').length,2);
 assert.doesNotMatch(host.textContent,/piezas/);
});
test('a card whose cover image fails loses the whole frame and keeps its text',()=>{
 const {document,host}=setup();
 document.body.append(host);
 renderLanding(host,{intro,collections,counts:null,total:null,photoUrl:c=>c});
 const card=host.querySelector('a.collection-card');
 const img=card.querySelector('img');
 img.dispatchEvent(new document.defaultView.Event('error'));
 assert.equal(img.isConnected,false);
 assert.equal(card.querySelector('.collection-card-image'),null);
 assert.equal(card.querySelector('h2').textContent,'Máquinas de escribir');
});
test('a card whose cover is not a loaded piece renders without a frame',()=>{
 const {host}=setup();
 renderLanding(host,{intro,collections,counts:null,total:null,photoUrl:c=>c,hasPiece:c=>c!=='P000014'});
 const [maq,foto]=host.querySelectorAll('a.collection-card');
 assert.equal(maq.querySelector('.collection-card-image'),null);
 assert.equal(maq.querySelector('h2').textContent,'Máquinas de escribir');
 assert.ok(foto.querySelector('.collection-card-image img'));
});
test('collection header has back link, title, count, paragraphs, quick links and featured cards',()=>{
 const {document,host}=setup();
 renderCollectionHeader(host,{collection:maquinas,count:542,quick:[{value:'Olivetti',count:139}],quickHref:v=>'#q='+v,featured:[{code:'P1'}],card:i=>Object.assign(document.createElement('a'),{className:'catalog-thumbnail',textContent:i.code})});
 assert.equal(host.querySelector('a.collection-back').getAttribute('href'),'#colecciones');
 assert.equal(host.querySelector('h1').textContent,'Máquinas de escribir');
 assert.match(host.textContent,/542 piezas/);
 assert.equal(host.querySelectorAll('.collection-text p').length,2);
 const q=host.querySelector('.collection-quick a');
 assert.equal(q.getAttribute('href'),'#q=Olivetti');
 assert.match(q.textContent,/Olivetti.*139/);
 assert.equal(host.querySelector('.collection-quick').getAttribute('aria-label'),'Por marca');
 assert.equal(host.querySelectorAll('.collection-featured .catalog-thumbnail').length,1);
});
test('empty quick links and featured lists render nothing',()=>{
 const {host}=setup();
 renderCollectionHeader(host,{collection:maquinas,count:0,quick:[],quickHref:String,featured:[],card:()=>null});
 assert.equal(host.querySelector('.collection-quick'),null);
 assert.equal(host.querySelector('.collection-featured'),null);
 assert.match(host.textContent,/0 piezas/);
});
test('a single piece is singular',()=>{
 const {host}=setup();
 renderCollectionHeader(host,{collection:maquinas,count:1,quick:[],quickHref:String,featured:[],card:()=>null});
 assert.match(host.textContent,/1 pieza(?!s)/);
});
test('quick links show a capitalized label and keep the raw value in the link',()=>{
 const {host}=setup();const calls=[];
 renderCollectionHeader(host,{collection:maquinas,count:29,quick:[{value:'seidel & naumann',count:29}],quickHref:v=>{calls.push(v);return '#q='+encodeURIComponent(v);},featured:[],card:()=>null});
 const a=host.querySelector('.collection-quick a');
 assert.match(a.textContent,/^Seidel & Naumann/);
 assert.deepEqual(calls,['seidel & naumann']);
 assert.equal(a.getAttribute('href'),'#q='+encodeURIComponent('seidel & naumann'));
});

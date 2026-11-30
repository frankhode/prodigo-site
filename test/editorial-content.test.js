import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {cleanText,normalizeDocument,renderBlocks,slugify,validatePublication,cardData} from '../js/editorial-content.js';
globalThis.document=new JSDOM('').window.document;
test('rich text removes executable markup and arbitrary attributes',()=>{
 const clean=cleanText(`<p id="title" onclick="alert(1)">Hola <strong>Pródigo</strong></p><script>alert(1)</script><svg onload="alert(1)"></svg><a href="javascript:alert(1)">Peligro</a><a href="https://example.com/" target="_blank">Enlace</a><img src=x onerror="alert(1)"><iframe srcdoc="evil"></iframe><span style="position:fixed">Texto</span>`);
 assert.equal(clean,'<p>Hola <strong>Pródigo</strong></p><a>Peligro</a><a href="https://example.com/" rel="noopener noreferrer">Enlace</a><span>Texto</span>');
});
test('document normalization and public rendering constrain layouts, URLs and CSS values',()=>{
 const doc=normalizeDocument({title:'Título',slug:'Árbol y máquina',cover:'javascript:bad',blocks:[{layout:'bad',width:'100%;color:red',img:'data:image/svg+xml,evil',text:'<p onmouseover="bad()">Texto</p>'}]});
 assert.equal(doc.slug,'arbol-y-maquina');assert.equal(doc.cover,'');assert.equal(doc.blocks[0].layout,'right');assert.equal(doc.blocks[0].width,36);assert.equal(doc.blocks[0].img,'');
 assert.doesNotMatch(renderBlocks(doc.blocks),/onmouseover|color:red|javascript|data:image/);
 assert.throws(()=>normalizeDocument({blocks:Array(201).fill({})}));
 assert.throws(()=>validatePublication({...doc,title:''}));assert.throws(()=>validatePublication({...doc,blocks:[]}));validatePublication(doc);
 const card=cardData({slug:doc.slug,document:{...doc,cover:'https://example.com/cover.webp'}},'');assert.equal(card.href,'historias/publicacion.html?slug=arbol-y-maquina');
 assert.equal(slugify(' F. Bixio y Cía. '),'f-bixio-y-cia');
});

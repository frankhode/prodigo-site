import {listPublications,getPublication} from './editorial-api.js';
import {cardData,normalizeDocument,renderBlocks} from './editorial-content.js';
const status=document.getElementById('publicationStatus');
const retry=document.getElementById('publicationRetry');
const article=document.getElementById('publicArticle');
const listing=document.getElementById('publicStories');
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;}
async function load(){
  status.textContent='Cargando…';retry.hidden=true;if(article)article.hidden=true;
  try{
    if(listing){
      const rows=await listPublications();listing.replaceChildren();
      for(const row of rows){const data=cardData(row);const card=el('article');const link=el('a','story');link.href=data.href;
        if(data.image){const img=el('img');img.src=data.image;img.alt=data.alt;img.loading='lazy';link.append(img);}
        const body=el('div','story-body');body.append(el('span','',data.eyebrow),el('h2','',data.title),el('p','',data.text),el('span','','Leer historia'));link.append(body);card.append(link);listing.append(card);
      }
      status.textContent=rows.length?'':'Todavía no hay publicaciones.';
    }else{
      const slug=new URLSearchParams(location.search).get('slug');
      if(!slug){status.textContent='No se indicó una publicación.';return;}
      const row=await getPublication(slug);
      if(!row){status.textContent='Esta publicación no está disponible.';document.title='Publicación no disponible · Pródigo';return;}
      const doc=normalizeDocument(row.document);document.title=doc.title+' · Pródigo';
      document.querySelector('meta[name="description"]').content=doc.deck;
      document.getElementById('publicSection').textContent=doc.section;
      document.getElementById('publicTitle').textContent=doc.title;
      document.getElementById('publicDeck').textContent=doc.deck;
      document.getElementById('publicAuthor').textContent=[doc.author,new Date(row.published_at).toLocaleDateString('es-AR',{year:'numeric',month:'long',day:'numeric'})].filter(Boolean).join(' · ');
      document.getElementById('publicBlocks').innerHTML=renderBlocks(doc.blocks);article.hidden=false;status.textContent='';
    }
  }catch{status.textContent='No se pudieron cargar las publicaciones. Volvé a intentar en unos instantes.';retry.hidden=false;}
}
retry.onclick=load;load();

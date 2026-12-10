# Pródigo — sitio público del museo

El sitio público es estático y se publica en https://frankhode.github.io/prodigo-site/. Incluye el museo, las colecciones y las historias publicadas.

## Administración

Las herramientas se alojan en el dashboard:

- Panel: https://frankhode.github.io/prodigo-dashboard/
- Estudio editorial: https://frankhode.github.io/prodigo-dashboard/editor/
- Portada del museo: https://frankhode.github.io/prodigo-dashboard/admin/

Los antiguos accesos `/editor/` y `/admin/` solo redirigen a esas direcciones. El código de edición, autenticación y escritura, las pruebas del ciclo editorial y la migración SQL de instalación están ahora en [prodigo-dashboard](https://github.com/frankhode/prodigo-dashboard). Se mantienen los mismos usuarios, registros e imágenes de Supabase.

## Contenido público

- `data/home.json`: presentación, imágenes y secciones de portada.
- `js/home-content.js`: renderizador de portada y últimas seis publicaciones.
- `js/editorial-api.js`: cliente de solo lectura de editorial_publications. No guarda sesiones ni expone operaciones de edición.
- `js/editorial-content.js`: saneamiento y composición del documento público.
- `js/editorial-public.js`: listado y lectura de historias.
- `historias/publicacion.html?slug=...`: direcciones públicas estables de las historias.

Los visitantes consultan únicamente las versiones publicadas. Los borradores, revisiones y operaciones administrativas se gestionan desde el dashboard con los permisos de Supabase. El traslado no cambia las direcciones públicas de las historias.

## Portada y vista previa

El editor del dashboard conserva la edición local, carga de imágenes e importación/exportación JSON. Para publicar su archivo exportado, reemplazar `data/home.json` de este repositorio y confirmar los cambios. Las tarjetas de la sección principal stories se obtienen de las publicaciones oficiales de Supabase.

La vista previa incrustada utiliza `?preview=portada`: únicamente acepta mensajes PRODIGO_PREVIEW de su ventana contenedora y del origen autorizado https://frankhode.github.io. Una visita normal no acepta mensajes de edición. La carga asíncrona de publicaciones no reemplaza un borrador que ya está en vista previa.

## Comprobaciones

`npm ci && npm test`. Se verifican el saneamiento HTML, el cliente de lectura, las redirecciones y el comportamiento de la vista previa. Las pruebas de escritura y permisos del servicio editorial están en el dashboard.

## Alojamiento

Puede servirse en GitHub Pages o en cualquier hosting estático. La separación de aplicaciones prepara un futuro subdominio administrativo; mientras ambas usen frankhode.github.io comparten el mismo origen del navegador.

El antiguo editor de composición incrustado en `historias/gulliver.html` se conserva en [Composición Gulliver del dashboard](https://frankhode.github.io/prodigo-dashboard/editor/gulliver.html), bajo «Otras versiones». El artículo del sitio queda solo para lectura; la copia administrativa conserva su borrador local `prodigo-gulliver-collage-v1`.

## Fichas de catálogo

`colecciones/objeto.html?codigo=P000014` abre una ficha con dirección propia. La grilla de Colecciones enlaza a estas fichas. La galería tiene tira de miniaturas, vista de todas las fotos, navegación por teclado y ampliación hasta 400 %.

Los visitantes siguen consultando únicamente los campos y fotografías ya disponibles a través de `museum-catalog`. «Acceso del equipo» utiliza la sesión compartida de Pródigo; un miembro autorizado ve además los datos actuales del inventario, la catalogación de `machine_catalog_records`, sus relaciones salientes y entrantes y los textos enlazados mediante `research_links`. Las investigaciones se abren desde sus títulos en una página de lectura, con fuentes e imágenes privadas. Se conservan los tipos de relación registrados.

`js/catalog-data.js` solo expone consultas GET a esos datos y al almacenamiento autenticado. Los permisos de Supabase permanecen vigentes; esta implementación no necesita migraciones ni modifica inventario, catálogo o investigaciones. `js/catalog-session.js` mantiene el mismo contrato y clave de almacenamiento de `ProdigoSession` del dashboard; sus únicas operaciones de escritura corresponden al inicio, renovación y cierre de sesión. Al salir o cambiar de cuenta se retiran los contenidos internos y se liberan las imágenes temporales.

Las pruebas de la ficha cubren navegación de 38 fotografías, zoom, anonimato, lectura interna, representación segura de textos, relaciones bidireccionales y limpieza al cerrar sesión.

Los valores descriptivos de la ficha son enlaces de búsqueda cuando el campo se puede comparar: marca, modelo, color, país, fabricante y otras características. Los filtros se codifican en `#colecciones?...`, se combinan y pueden quitarse individualmente. Los antiguos enlaces `?tipo=...` siguen siendo compatibles. Las búsquedas públicas usan los mismos datos públicos; los filtros internos usan un índice consultado con la sesión de miembro, cuyos datos y fotos se retiran al cerrar sesión.

Los textos aparecen únicamente como títulos en la ficha. `colecciones/texto.html?texto=TX000014` es su dirección estable de lectura, protegida por la sesión de Pródigo. El cuerpo y las imágenes solo se cargan al abrir el texto. La ficha distingue las relaciones directas del catalogador de los objetos que comparten un texto de investigación, presentados bajo «Vinculados a los mismos textos» con un enlace al texto. Las imágenes y los títulos de los objetos relacionados abren sus fichas.

## Catálogo impreso

En Colecciones, «Catálogo impreso» abre una presentación alternativa con tapa, índice por clase de objeto, páginas numeradas y hasta cuatro piezas por página, diagramadas en recuadros editoriales. En escritorio se muestran pliegos de dos páginas; hasta 760 px, una página. El índice y la numeración se calculan sobre todos los resultados filtrados, sin limitarse a las primeras miniaturas de la grilla. La selección de filtros y el orden por fecha se conservan.

La dirección `#colecciones?vista=impreso&pagina=0&tinta=trama` permite entrar directamente. `tinta=gris` selecciona blanco y negro. Ambos efectos se aplican en el navegador; las imágenes originales se conservan. Los enlaces de piezas abren las fichas en otra pestaña y guardan la página de regreso. Se puede navegar por índice, botones, número de página y flechas del teclado cuando el catálogo tiene el foco. El arrastre horizontal con el dedo o el mouse acompaña el giro de la hoja; un gesto vertical conserva el desplazamiento de lectura. La barra inferior permanece visible con acceso al índice general, también enlazado desde cada folio. La trama de 1,15 px conserva el detalle fotográfico y respeta la preferencia de movimiento reducido.

`js/catalog-print.js` compone el libro desde los mismos resultados que la grilla. No realiza consultas ni escrituras adicionales y retira el libro interno al cerrar sesión. Las pruebas verifican paginación completa, folios del índice, navegación y cierre de sesión.

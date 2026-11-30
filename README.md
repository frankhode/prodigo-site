# Pródigo — sitio del museo

El sitio público es estático y puede ejecutarse en GitHub Pages o migrar a cualquier hosting que sirva archivos HTML, CSS, JavaScript y JSON.

## Portada administrable

- Sitio público: `index.html`
- Contenidos de portada: `data/home.json`
- Renderizador: `js/home-content.js`
- Administrador experimental: `admin/index.html`

Abrir `/admin/`, editar campos, imágenes, tarjetas y orden de secciones; observar la vista previa. **Guardar borrador** utiliza el almacenamiento local de ese navegador: no cambia la web pública.

**Exportar JSON** genera `home.json`; para publicar en la fase GitHub Pages, sustituir el archivo `data/home.json` del repositorio por el exportado y confirmar el commit. El sitio se actualizará cuando termine el despliegue de Pages. Importar JSON permite retomar contenidos desde un archivo.

La función **Subir imagen** comprime la imagen en el navegador y la guarda codificada dentro del JSON. Es útil como prototipo o para pocas fotografías, pero no es la solución definitiva para un gran archivo: en el hosting futuro se sustituirá por una biblioteca de archivos independientes con sus rutas en el JSON o base de datos. Evitar incluir material sensible.

## Migración

La estructura separa presentación de contenido. Un futuro backend en PHP/MySQL puede ofrecer el mismo documento JSON a la interfaz y guardar los recursos en un directorio de medios. No se requiere adoptar GitHub como almacenamiento definitivo.

## Seguridad

`admin/` es una interfaz **sin autenticación**, que solo edita borradores locales y exporta archivos. **No tiene acceso de escritura a GitHub ni a un servidor**. Antes de permitir publicación directa se necesitará autenticación, permisos, validaciones y un backend seguro. No incrustar tokens de acceso a GitHub en JavaScript público.

## Estudio editorial oficial

Acceso: [`/editor/`](https://frankhode.github.io/prodigo-site/editor/). Conserva el editor por contenedores, plantillas, tamaño de imágenes, lectura, importación y exportación JSON/HTML.

### Activación en Supabase (una vez)

1. Abrir el **SQL Editor** del proyecto del inventario `wgtircsltokentekqgdq`.
2. Ejecutar completo [`supabase/migrations/202611300001_editorial.sql`](supabase/migrations/202611300001_editorial.sql). Se puede repetir: no modifica registros ni tablas del inventario.
3. Ingresar al editor con el usuario o correo y la contraseña de Pródigo. Los miembros existentes de `inventory_members` tienen acceso editorial. No se crean cuentas nuevas desde el editor.

El código público contiene únicamente la clave publicable existente. La autorización se aplica en PostgreSQL: los visitantes solo leen `editorial_publications`; los miembros consultan los borradores; las escrituras pasan por una función que exige pertenencia y revisión vigente. Sin la migración, la interfaz informa que falta activar las tablas y no permite crear publicaciones.

### Uso

- **Nueva publicación:** documento vacío con título, bajada, autor, sección, enlace estable, portada y contenedores.
- **Guardar borrador:** guarda en Supabase. Si la historia está publicada, mantiene intacta la versión pública. El aviso «cambios pendientes de publicar» identifica esa situación.
- **Publicar / Actualizar publicación:** valida título, enlace y contenido y copia el documento a la versión pública. Aparece automáticamente en Historias y entre las últimas seis publicaciones de la portada.
- **Retirar a borrador:** elimina la versión pública, conserva el documento privado y su enlace.
- **Archivar:** retira la historia del sitio y conserva el documento. **Restaurar borrador** permite editar y volver a publicar manualmente.
- **Borrar publicación:** pide confirmación y elimina el borrador y la versión pública. Exportar JSON antes de borrar si se necesita conservar una copia.
- El nombre del enlace puede editarse antes de la primera publicación. Luego queda fijo para conservar los enlaces compartidos.
- La carga de imágenes admite JPG, PNG y WEBP de hasta 25 MB; genera WEBP con lado mayor de hasta 2200 px y los sube a `editorial-media` (máximo 8 MB por recurso). La portada es independiente de las imágenes del texto. También se admiten URLs externas.
- Las imágenes editoriales son recursos públicos por URL, incluso si su texto aún es borrador. Archivar o borrar una historia no elimina sus archivos, para conservar recursos reutilizados por otras notas.
- Las revisiones evitan sobrescribir cambios de otra sesión. Ante un conflicto, el texto permanece en pantalla: exportar JSON, abrir la versión actual y reconciliar el contenido.
- Hay recuperación local de cambios sin guardar. No reemplaza el botón Guardar borrador. La sesión de acceso se conserva únicamente durante la pestaña; las contraseñas nunca se guardan.
- En **Recuperar** se puede abrir el borrador del editor anterior o una copia del ejemplo de Gulliver. Ningún ejemplo se publica automáticamente. `historias/gulliver.html` conserva la demostración anterior, sin figurar en los listados oficiales.

El administrador de portada `/admin/` mantiene su funcionamiento previo. Las tarjetas de la sección principal `stories` provienen ahora de las publicaciones oficiales; las demás secciones se siguen configurando en `data/home.json`.

### Verificación

`npm ci && npm test`. Las pruebas ejecutan la migración en PostgreSQL embebido (PGlite), comprueban permisos de visitantes y miembros, revisiones, separación de borrador y publicación, archivo, restauración y borrado. También cubren saneamiento del contenido y el flujo de la interfaz con respuestas de servicio simuladas. La comprobación de producción requiere activar la migración e ingresar con una cuenta real.

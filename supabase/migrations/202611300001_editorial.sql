-- Pródigo · Estudio editorial oficial
-- Ejecutar completo una vez en el SQL Editor del MISMO proyecto del inventario.
-- No modifica tablas, funciones, registros ni fotos del inventario.
begin;

create table if not exists public.editorial_posts (
  id uuid primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  revision integer not null default 1 check (revision > 0),
  published_revision integer,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null
);
create index if not exists editorial_posts_updated on public.editorial_posts(updated_at desc,id);
alter table public.editorial_posts enable row level security;
drop policy if exists editorial_members_read on public.editorial_posts;
create policy editorial_members_read on public.editorial_posts for select to authenticated
  using ((select public.inventory_is_member()));
revoke all on public.editorial_posts from public, anon, authenticated;
grant select on public.editorial_posts to authenticated;

-- Solo contiene la última versión que se decidió publicar. Nunca el borrador.
create table if not exists public.editorial_publications (
  id uuid primary key references public.editorial_posts(id) on delete cascade,
  slug text not null unique,
  document jsonb not null,
  published_at timestamptz not null,
  updated_at timestamptz not null
);
create index if not exists editorial_publications_date on public.editorial_publications(published_at desc,id);
alter table public.editorial_publications enable row level security;
drop policy if exists editorial_public_read on public.editorial_publications;
create policy editorial_public_read on public.editorial_publications for select to anon, authenticated using (true);
revoke all on public.editorial_publications from public, anon, authenticated;
grant select on public.editorial_publications to anon, authenticated;

create or replace function public.save_editorial_post(
  p_id uuid, p_revision integer, p_document jsonb, p_action text default 'save'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.editorial_posts;
  saved public.editorial_posts;
  doc jsonb;
  v_slug text;
  v_status text;
  v_blocks jsonb;
  entry jsonb;
  width_value numeric;
begin
  if actor is null or not public.inventory_is_member() then
    raise exception 'No tenés acceso al estudio editorial.' using errcode = '42501';
  end if;
  if p_id is null or p_revision is null or p_revision < 0 or p_action is null
    or p_action not in ('save','publish','archive','restore','unpublish','delete') then
    raise exception 'Operación editorial inválida.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  select * into previous from public.editorial_posts where id = p_id for update;
  if (previous.id is null and p_revision <> 0) or
     (previous.id is not null and previous.revision <> p_revision) then
    raise exception 'La publicación cambió o fue borrada. Exportá tus cambios y volvé a abrir la versión actual antes de guardar.' using errcode = '40001';
  end if;
  if p_action = 'delete' then
    if previous.id is null then raise exception 'La publicación ya no existe.' using errcode = '40001'; end if;
    delete from public.editorial_posts where id = p_id;
    return jsonb_build_object('id',p_id,'deleted',true);
  end if;
  if previous.id is null and p_action not in ('save','publish') then
    raise exception 'Guardá primero el borrador.' using errcode = '22023';
  end if;
  if previous.status = 'archived' and p_action not in ('restore','delete') then
    raise exception 'Restaurá el borrador antes de editar o publicar.' using errcode = '22023';
  end if;
  if p_action = 'restore' and previous.status is distinct from 'archived' then
    raise exception 'La publicación no está archivada.' using errcode = '22023';
  end if;
  if p_action = 'unpublish' and previous.status is distinct from 'published' then
    raise exception 'La publicación no está publicada.' using errcode = '22023';
  end if;
  if p_action = 'restore' then
    doc := previous.document;
    v_slug := previous.slug;
  else
    if p_document is null or jsonb_typeof(p_document) is distinct from 'object'
      or octet_length(p_document::text) > 2097152
      or jsonb_typeof(p_document->'blocks') is distinct from 'array' then
      raise exception 'Documento inválido o demasiado grande (máximo 2 MB).' using errcode = '22023';
    end if;
    if jsonb_array_length(p_document->'blocks') > 200 then
      raise exception 'El documento admite hasta 200 contenedores.' using errcode = '22023';
    end if;
    v_slug := btrim(coalesce(p_document->>'slug',''));
    if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v_slug) > 120 then
      raise exception 'Nombre del enlace inválido.' using errcode = '22023';
    end if;
    if previous.published_at is not null and v_slug <> previous.slug then
      raise exception 'El enlace se conserva después de la primera publicación.' using errcode = '22023';
    end if;
    if length(coalesce(p_document->>'title','')) > 300 or length(coalesce(p_document->>'deck','')) > 4000
      or length(coalesce(p_document->>'author','')) > 200 or length(coalesce(p_document->>'section','')) > 120
      or length(coalesce(p_document->>'coverAlt','')) > 500 then
      raise exception 'Los datos de publicación superan el tamaño permitido.' using errcode = '22023';
    end if;
    -- Whitelist metadata and block fields; never copy client identity or revision.
    v_blocks := '[]'::jsonb;
    for entry in select value from jsonb_array_elements(p_document->'blocks') loop
      if jsonb_typeof(entry) is distinct from 'object' then raise exception 'Contenedor inválido.' using errcode='22023'; end if;
      width_value := 36;
      if jsonb_typeof(entry->'width') = 'number' then width_value := greatest(15,least(100,(entry->>'width')::numeric)); end if;
      v_blocks := v_blocks || jsonb_build_array(jsonb_build_object(
        'layout',case when entry->>'layout' in ('right','left','small','centered','full','columns','mosaic','text') then entry->>'layout' else 'right' end,
        'text',coalesce(entry->>'text',''),
        'img',case when entry->>'img' ~* '^https?://' then entry->>'img' else '' end,
        'alt',left(coalesce(entry->>'alt',''),500),'caption',left(coalesce(entry->>'caption',''),2000),'width',width_value));
    end loop;
    doc := jsonb_build_object('version',2,'slug',v_slug,'title',btrim(coalesce(p_document->>'title','')),
      'deck',coalesce(p_document->>'deck',''),'author',coalesce(p_document->>'author',''),
      'section',coalesce(nullif(btrim(p_document->>'section'),''),'Historias'),
      'cover',case when p_document->>'cover' ~* '^https?://' then p_document->>'cover' else '' end,
      'coverAlt',coalesce(p_document->>'coverAlt',''),'blocks',v_blocks);
  end if;
  if p_action = 'publish' and (coalesce(doc->>'title','') in ('','Sin título') or not exists(
    select 1 from jsonb_array_elements(doc->'blocks') b
    where btrim(regexp_replace(replace(coalesce(b->>'text',''),'&nbsp;',' '),'<[^>]*>','','g')) <> '' or coalesce(b->>'img','') <> ''
  )) then raise exception 'Agregá un título y contenido antes de publicar.' using errcode = '22023'; end if;
  v_status := case p_action when 'publish' then 'published' when 'archive' then 'archived'
    when 'restore' then 'draft' when 'unpublish' then 'draft' else coalesce(previous.status,'draft') end;
  if previous.id is null then
    insert into public.editorial_posts(id,slug,status,document,created_by,updated_by)
      values(p_id,v_slug,v_status,doc,actor,actor) returning * into saved;
  else
    update public.editorial_posts set slug=v_slug,status=v_status,document=doc,
      revision=revision+1,updated_at=clock_timestamp(),updated_by=actor
      where id=p_id returning * into saved;
  end if;
  if p_action = 'publish' then
    update public.editorial_posts set published_at=coalesce(published_at,clock_timestamp()),published_revision=revision
      where id=p_id returning * into saved;
    insert into public.editorial_publications(id,slug,document,published_at,updated_at)
      values(saved.id,saved.slug,saved.document,saved.published_at,saved.updated_at)
      on conflict(id) do update set slug=excluded.slug,document=excluded.document,updated_at=excluded.updated_at;
  elsif p_action in ('archive','unpublish','restore') then
    delete from public.editorial_publications where id=p_id;
  end if;
  return to_jsonb(saved);
end;
$$;
revoke all on function public.save_editorial_post(uuid,integer,jsonb,text) from public, anon, authenticated;
grant execute on function public.save_editorial_post(uuid,integer,jsonb,text) to authenticated;

-- Recursos editoriales públicos por URL. El texto de los borradores es privado.
-- Las imágenes se crean con nombres aleatorios y nunca se pisan ni se borran
-- al retirar una publicación: un recurso podría estar usado por otra historia.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('editorial-media','editorial-media',true,8388608,array['image/webp']) on conflict(id) do nothing;
drop policy if exists editorial_upload_media on storage.objects;
create policy editorial_upload_media on storage.objects for insert to authenticated with check (
  bucket_id='editorial-media' and (select public.inventory_is_member())
  and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.webp$'
);
notify pgrst, 'reload schema';
commit;

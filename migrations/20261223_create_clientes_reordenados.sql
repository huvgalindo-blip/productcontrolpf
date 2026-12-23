-- Migracion de clientes reordenados
-- Ejecutar una sola vez como administrador de Supabase.

create table if not exists public.clientes_reordenados (
    codigo_listado text primary key,
    descripcion_listado text,
    id_cliente_ps integer,
    nombre_ps text,
    email_ps text,
    localidad_ps text,
    pais text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index if not exists clientes_reordenados_codigo_listado_key
    on public.clientes_reordenados (codigo_listado);

create index if not exists clientes_reordenados_id_cliente_ps_idx
    on public.clientes_reordenados (id_cliente_ps);

create or replace function public.actualizar_updated_at_clientes_reordenados()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists actualizar_updated_at_clientes_reordenados
    on public.clientes_reordenados;

create trigger actualizar_updated_at_clientes_reordenados
before update on public.clientes_reordenados
for each row execute function public.actualizar_updated_at_clientes_reordenados();

-- Importa datos.clientes desde app_data (fila id = 1).
-- Los registros presentes en app_data que no tengan mapeo reordenado
-- se conservan con los campos PS a NULL.
insert into public.clientes_reordenados (
    codigo_listado,
    descripcion_listado,
    id_cliente_ps,
    nombre_ps,
    email_ps,
    localidad_ps,
    pais
)
select
    trim(cliente->>'codigo') as codigo_listado,
    nullif(trim(coalesce(cliente->>'nombre', cliente->>'descripcion', '')), '') as descripcion_listado,
    null::integer as id_cliente_ps,
    null::text as nombre_ps,
    null::text as email_ps,
    null::text as localidad_ps,
    coalesce(nullif(trim(cliente->>'pais'), ''), 'España') as pais
from public.app_data,
lateral jsonb_array_elements(
    case
        when jsonb_typeof(app_data.data->'clientes') = 'array'
        then app_data.data->'clientes'
        else '[]'::jsonb
    end
) as cliente
where app_data.id = 1
  and nullif(trim(cliente->>'codigo'), '') is not null
on conflict (codigo_listado) do update set
    descripcion_listado = excluded.descripcion_listado,
    pais = excluded.pais,
    updated_at = now();

-- Tabla temporal para el archivo reordenado. El script JS puede cargarla
-- mediante upsert, o este archivo puede completarse con INSERTs en esta tabla.
create temporary table if not exists clientes_reordenados_staging (
    codigo_listado text primary key,
    descripcion_listado text,
    id_cliente_ps integer,
    nombre_ps text,
    email_ps text,
    localidad_ps text,
    pais text
);

-- Fusionar el archivo reordenado por codigo_listado.
insert into public.clientes_reordenados (
    codigo_listado,
    descripcion_listado,
    id_cliente_ps,
    nombre_ps,
    email_ps,
    localidad_ps,
    pais
)
select
    staging.codigo_listado,
    staging.descripcion_listado,
    staging.id_cliente_ps,
    staging.nombre_ps,
    staging.email_ps,
    staging.localidad_ps,
    staging.pais
from clientes_reordenados_staging staging
on conflict (codigo_listado) do update set
    descripcion_listado = excluded.descripcion_listado,
    id_cliente_ps = excluded.id_cliente_ps,
    nombre_ps = excluded.nombre_ps,
    email_ps = excluded.email_ps,
    localidad_ps = excluded.localidad_ps,
    pais = excluded.pais,
    updated_at = now();

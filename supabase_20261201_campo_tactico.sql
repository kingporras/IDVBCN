-- =============================================================================
-- Paso 4 · Fase 2 · Campo táctico
-- Fecha: 2026-12-01 · Proyecto Supabase "idv"
--
-- Qué hace (solo añade):
--   1. Columna matches.lineup_formation (D7): la formación de la alineación,
--      una de las 6 de la app. Así la app deja de adivinarla.
--   2. Rellena esa columna en las alineaciones ya guardadas que están
--      completas (7 jugadores) y encajan con una de las 6 formaciones.
--   3. Función public.save_lineup(partido, formación, alineación): guarda la
--      alineación y su formación en UNA sola transacción. Si algo falla, la
--      alineación anterior queda intacta. Solo el admin (is_admin()).
--      Comprueba la formación, que cada puesto exista en ella y que no se
--      repita ningún jugador.
--   4. Comprobaciones: si algo no cuadra, se aborta y no se aplica nada.
--
-- Qué NO hace:
--   - No toca ninguna política ni la tabla lineups: los móviles con la
--     versión anterior siguen guardando como hasta ahora (borrar + insertar).
--   - No añade quién publicó la alineación ni cuándo (I2): llega en el paso 5.
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- Vuelta atrás: supabase_20261201_campo_tactico_rollback.sql
-- =============================================================================

begin;

-- 1. Columna de formación ------------------------------------------------------

alter table public.matches
  add column if not exists lineup_formation text;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'matches_lineup_formation_check'
      and conrelid = 'public.matches'::regclass
  ) then
    alter table public.matches
      add constraint matches_lineup_formation_check
      check (lineup_formation is null
             or lineup_formation in ('1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-1-3-2', '1-2-1-3'));
  end if;
end
$constraint$;

comment on column public.matches.lineup_formation is
  'Formación de la alineación publicada (1-2-3-1, 1-3-2-1, 1-2-2-2, 1-3-1-2, 1-1-3-2 o 1-2-1-3)';

-- 2. Formación de las alineaciones ya guardadas --------------------------------

with counts as (
  select
    match_id,
    count(*) as total,
    count(*) filter (where position_slot = 'GK') as gk,
    count(*) filter (where position_slot like 'D_') as d,
    count(*) filter (where position_slot like 'M_') as m,
    count(*) filter (where position_slot like 'F_') as f
  from public.lineups
  group by match_id
)
update public.matches mt
set lineup_formation = '1-' || c.d || '-' || c.m || '-' || c.f
from counts c
where mt.id = c.match_id
  and mt.lineup_formation is null
  and c.total = 7
  and c.gk = 1
  and ('1-' || c.d || '-' || c.m || '-' || c.f) in ('1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-1-3-2', '1-2-1-3');

-- 3. Guardado atómico ----------------------------------------------------------

create or replace function public.save_lineup(
  p_match_id uuid,
  p_formation text,
  p_assignments jsonb default '{}'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $function$
declare
  v_parts integer[];
  v_slots text[];
begin
  if not public.is_admin() then
    raise exception 'Solo el admin puede guardar alineaciones' using errcode = '42501';
  end if;

  if p_formation is null
     or p_formation not in ('1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-1-3-2', '1-2-1-3') then
    raise exception 'Formación no válida: %', coalesce(p_formation, '(vacía)') using errcode = '22023';
  end if;

  if p_assignments is null or jsonb_typeof(p_assignments) <> 'object' then
    raise exception 'La alineación debe ser un objeto {puesto: jugador}' using errcode = '22023';
  end if;

  if not exists (select 1 from public.matches where id = p_match_id) then
    raise exception 'Partido no encontrado' using errcode = 'P0002';
  end if;

  v_parts := string_to_array(p_formation, '-')::integer[];
  v_slots := array['GK']
    || array(select 'D' || g from generate_series(1, v_parts[2]) as g)
    || array(select 'M' || g from generate_series(1, v_parts[3]) as g)
    || array(select 'F' || g from generate_series(1, v_parts[4]) as g);

  if exists (select 1 from jsonb_each_text(p_assignments) e where not (e.key = any (v_slots))) then
    raise exception 'Hay puestos que no existen en la formación %', p_formation using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_each_text(p_assignments) e
    where e.value is null
       or e.value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Hay un jugador no válido en la alineación' using errcode = '22023';
  end if;

  if (select count(*) from jsonb_each_text(p_assignments))
     <> (select count(distinct e.value) from jsonb_each_text(p_assignments) e) then
    raise exception 'Un jugador aparece en dos puestos' using errcode = '23505';
  end if;

  -- Todo lo que sigue va en la misma transacción: o se guarda todo o nada.
  delete from public.lineups where match_id = p_match_id;

  insert into public.lineups (match_id, player_id, position_slot)
  select p_match_id, e.value::uuid, e.key
  from jsonb_each_text(p_assignments) e;

  update public.matches
  set lineup_formation = p_formation
  where id = p_match_id;
end;
$function$;

comment on function public.save_lineup(uuid, text, jsonb) is
  'Guarda la alineación y su formación en una sola transacción. Solo admin.';

revoke execute on function public.save_lineup(uuid, text, jsonb) from public, anon;
grant execute on function public.save_lineup(uuid, text, jsonb) to authenticated, service_role;

-- 4. Comprobaciones: cualquier fallo aborta la transacción entera ------------

do $verify$
declare
  ok_count integer;
begin
  select count(*) into ok_count
  from pg_constraint
  where conname = 'matches_lineup_formation_check' and conrelid = 'public.matches'::regclass;
  if ok_count <> 1 then
    raise exception 'Falta la restricción de lineup_formation';
  end if;

  select count(*) into ok_count
  from pg_proc
  where pronamespace = 'public'::regnamespace and proname = 'save_lineup';
  if ok_count <> 1 then
    raise exception 'Falta la función save_lineup';
  end if;

  -- Las 5 alineaciones guardadas antes del 01/12 con su formación
  select count(*) into ok_count
  from public.matches m
  join (values
    ('8d58ca07-9de3-43d6-8955-646f73c9f99a'::uuid, '1-2-2-2'), -- 18/09 Élite FC
    ('245b9902-c5d2-491b-83ba-35cfcb0c152f'::uuid, '1-2-3-1'), -- 25/09 CACO BLANCO
    ('3c017362-e2b1-40be-9d50-d277288f5a36'::uuid, '1-3-2-1'), -- 02/10 CD Txonda Pumas
    ('c9cadf8c-862d-4226-a3ca-54c8dd3f88c8'::uuid, '1-3-2-1'), -- 23/10 VALLE BRONX
    ('1ef14a23-d5e5-4a3e-a468-3f6629c06f40'::uuid, '1-3-2-1')  -- 13/11 LEGANTE FC
  ) as v(id, formation)
    on v.id = m.id and v.formation = m.lineup_formation;
  if ok_count <> 5 then
    raise exception 'Se esperaban 5 alineaciones con su formación, hay %', ok_count;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select date_time, opponent, lineup_formation from public.matches where lineup_formation is not null order by date_time;

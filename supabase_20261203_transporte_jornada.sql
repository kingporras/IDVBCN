-- =============================================================================
-- Pasos 7 y 8 · Fase 6 (transporte) y Fase 7 (jornada automática)
-- Fecha: 2026-12-03 · Proyecto Supabase "idv"
--
-- Qué hace (solo añade o amplía, no borra nada):
--   1. Columna attendance.comes_by_car (D7): respuesta a «¿Vienes en coche?».
--      Vacía (null) = aún sin responder.
--   2. Trigger trg_attendance_clear_car: si el estado de una fila no es «Voy»
--      ('yes'), la respuesta del coche se borra. Así también se borra cuando
--      el cambio llega desde la versión anterior de la app o lo hace el staff.
--   3. Ventana automática del MVP (D5 + I5): public.mvp_voting_deadline() da el
--      cierre de la votación de un partido (el fijado por el staff o, si no hay,
--      el domingo siguiente al partido a las 23:59:59 en hora de Madrid) y
--      public.mvp_voting_open() pasa a exigir que el partido haya empezado y
--      que no haya pasado ese cierre. Las políticas restrictivas del paso 5b
--      (mvp_votes_window_insert/update) ya usan mvp_voting_open(), así que no
--      se tocan.
--   4. Comprobaciones: si algo no cuadra, se aborta y no se aplica nada.
--
-- Qué NO hace:
--   - No cambia ni borra filas de attendance, matches ni mvp_votes.
--   - No toca políticas de perfiles, registro ni autenticación.
--   - No crea columnas fuera de las de D7.
--
-- Compatibilidad: la versión publicada sigue funcionando (no lee ni escribe
-- comes_by_car). Lo único que cambia para todos es que Supabase rechaza votos
-- MVP antes de la hora del partido y después del domingo a las 23:59; la app
-- nueva lo muestra como «Votación cerrada» o «La votación se abre…».
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- Vuelta atrás: supabase_20261203_transporte_jornada_rollback.sql
-- =============================================================================

begin;

-- 1. Columna del coche ------------------------------------------------------------

alter table public.attendance add column if not exists comes_by_car boolean;

comment on column public.attendance.comes_by_car is
  '¿Viene en coche? Solo con status = yes; null = sin responder (se borra al dejar de ser «Voy»)';

-- 2. Borrar la respuesta del coche si el estado deja de ser «Voy» -----------------

create or replace function public.attendance_clear_car()
returns trigger
language plpgsql
security invoker
set search_path = public
as $function$
begin
  if new.status is distinct from 'yes' then
    new.comes_by_car := null;
  end if;
  return new;
end;
$function$;

revoke execute on function public.attendance_clear_car() from public, anon;

drop trigger if exists trg_attendance_clear_car on public.attendance;
create trigger trg_attendance_clear_car
  before insert or update on public.attendance
  for each row execute function public.attendance_clear_car();

-- 3. Ventana automática del MVP (D5) ----------------------------------------------

-- Cierre de la votación: el fijado por el staff o, si no hay, el domingo
-- siguiente al partido a las 23:59:59 en hora de Madrid.
create or replace function public.mvp_voting_deadline(p_match_id uuid)
returns timestamptz
language plpgsql
stable
security invoker
set search_path = public
as $function$
declare
  v_closes_at timestamptz;
  v_match_at timestamptz;
  v_local_date date;
begin
  select m.mvp_closes_at, m.date_time
    into v_closes_at, v_match_at
  from public.matches m
  where m.id = p_match_id;

  if v_closes_at is not null then
    return v_closes_at;
  end if;
  if v_match_at is null then
    return null;
  end if;

  v_local_date := (v_match_at at time zone 'Europe/Madrid')::date;
  -- días hasta el domingo (0 si el partido ya es en domingo)
  return ((v_local_date + (7 - extract(isodow from v_local_date)::integer) % 7) + time '23:59:59')
    at time zone 'Europe/Madrid';
end;
$function$;

-- Abierta desde la hora del partido hasta su cierre. Sin fecha: abierta.
create or replace function public.mvp_voting_open(p_match_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select coalesce((
    select (m.date_time is null or now() >= m.date_time)
       and now() < coalesce(public.mvp_voting_deadline(m.id), 'infinity'::timestamptz)
    from public.matches m
    where m.id = p_match_id
  ), true);
$function$;

revoke execute on function public.mvp_voting_deadline(uuid) from public, anon;
revoke execute on function public.mvp_voting_open(uuid) from public, anon;
grant execute on function public.mvp_voting_deadline(uuid) to authenticated, service_role;
grant execute on function public.mvp_voting_open(uuid) to authenticated, service_role;

comment on column public.matches.mvp_closes_at is
  'Cierre de la votación MVP fijado por el staff. Vacío = cierre automático (domingo 23:59 Madrid, D5)';

-- 4. Comprobaciones -----------------------------------------------------------------

do $verify$
declare
  v_deadline timestamptz;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'attendance' and column_name = 'comes_by_car'
  ) then
    raise exception 'Falta la columna attendance.comes_by_car';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.attendance'::regclass and tgname = 'trg_attendance_clear_car' and not tgisinternal
  ) then
    raise exception 'Falta el trigger trg_attendance_clear_car';
  end if;

  if (select count(*) from pg_policies
      where schemaname = 'public' and tablename = 'mvp_votes'
        and policyname in ('mvp_votes_window_insert', 'mvp_votes_window_update')) <> 2 then
    raise exception 'Faltan las políticas de ventana del MVP del paso 5b';
  end if;

  -- J12 (viernes 04/12/2026): la votación cierra el domingo 06/12 a las 23:59:59 en Madrid
  v_deadline := public.mvp_voting_deadline('b1a13c56-2c54-4e94-a3d5-958715558da3');
  if exists (select 1 from public.matches where id = 'b1a13c56-2c54-4e94-a3d5-958715558da3' and mvp_closes_at is null)
     and v_deadline is distinct from ('2026-12-06 23:59:59'::timestamp at time zone 'Europe/Madrid') then
    raise exception 'Cierre MVP de J12 inesperado: %', v_deadline;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select to_char(date_time at time zone 'Europe/Madrid', 'Dy DD/MM HH24:MI') as partido, opponent,
--        to_char(public.mvp_voting_deadline(id) at time zone 'Europe/Madrid', 'Dy DD/MM HH24:MI') as cierre_mvp,
--        public.mvp_voting_open(id) as mvp_abierto
-- from public.matches order by date_time;

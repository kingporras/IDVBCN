-- =============================================================================
-- Vuelta atrás de supabase_20261202_staff_permisos.sql
--
-- ORDEN: primero se revierte el código (pull request revertido + versión de
-- caché subida) y DESPUÉS se ejecuta esto.
--
-- Deja save_match_acta() y save_lineup() como estaban (solo admin), quita las
-- políticas y funciones nuevas y, por último, las columnas nuevas de matches.
-- No toca convocatorias, votos, alineaciones ni actas guardadas.
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

-- save_match_acta(): vuelve a exigir is_admin_user()
do $acta$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.save_match_acta(uuid,integer,integer,jsonb,text)'::regprocedure);
  if position('not public.is_staff()' in v_def) > 0 then
    execute replace(v_def, 'not public.is_staff()', 'not public.is_admin_user()');
  end if;
end
$acta$;

-- save_lineup(): versión del paso 4 (solo admin, sin autoría)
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
  if exists (select 1 from jsonb_each_text(p_assignments) e where e.value is null or e.value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Hay un jugador no válido en la alineación' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_each_text(p_assignments)) <> (select count(distinct e.value) from jsonb_each_text(p_assignments) e) then
    raise exception 'Un jugador aparece en dos puestos' using errcode = '23505';
  end if;
  delete from public.lineups where match_id = p_match_id;
  insert into public.lineups (match_id, player_id, position_slot)
  select p_match_id, e.value::uuid, e.key from jsonb_each_text(p_assignments) e;
  update public.matches set lineup_formation = p_formation where id = p_match_id;
end;
$function$;
revoke execute on function public.save_lineup(uuid, text, jsonb) from public, anon;
grant execute on function public.save_lineup(uuid, text, jsonb) to authenticated, service_role;

-- Políticas nuevas
drop policy if exists attendance_staff_insert on public.attendance;
drop policy if exists attendance_staff_update on public.attendance;
drop policy if exists attendance_window_insert on public.attendance;
drop policy if exists attendance_window_update on public.attendance;
drop policy if exists mvp_votes_window_insert on public.mvp_votes;
drop policy if exists mvp_votes_window_update on public.mvp_votes;
drop policy if exists players_admin_insert on public.players;

-- Funciones nuevas
drop function if exists public.set_attendance_closes_at(uuid, timestamptz);
drop function if exists public.set_mvp_closes_at(uuid, timestamptz);
drop function if exists public.attendance_open(uuid);
drop function if exists public.attendance_deadline(uuid);
drop function if exists public.mvp_voting_open(uuid);
drop function if exists public.is_staff();

-- Columnas nuevas
alter table public.matches drop constraint if exists matches_lineup_published_by_fkey;
alter table public.matches drop column if exists attendance_closes_at;
alter table public.matches drop column if exists lineup_published_at;
alter table public.matches drop column if exists lineup_published_by;
alter table public.matches drop column if exists mvp_closes_at;

commit;

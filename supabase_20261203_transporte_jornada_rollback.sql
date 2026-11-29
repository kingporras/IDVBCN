-- =============================================================================
-- Vuelta atrás de supabase_20261203_transporte_jornada.sql
--
-- ORDEN: primero se revierte el código (pull request revertido + versión de
-- caché subida) y DESPUÉS se ejecuta esto. La app nueva tolera que falte la
-- columna del coche, pero la vieja no la necesita.
--
-- Deja mvp_voting_open() como en el paso 5b (abierta mientras el staff no la
-- cierre), quita mvp_voting_deadline(), el trigger del coche y, por último, la
-- columna attendance.comes_by_car. OJO: las respuestas «¿Vienes en coche?» se
-- pierden (hay copia en el CSV de antes si hiciera falta). No toca estados de
-- convocatoria, votos, alineaciones ni actas.
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

-- mvp_voting_open(): versión del paso 5b
create or replace function public.mvp_voting_open(p_match_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select coalesce((
    select m.mvp_closes_at is null or now() < m.mvp_closes_at
    from public.matches m
    where m.id = p_match_id
  ), true);
$function$;
revoke execute on function public.mvp_voting_open(uuid) from public, anon;
grant execute on function public.mvp_voting_open(uuid) to authenticated, service_role;

comment on column public.matches.mvp_closes_at is
  'Cierre de la votación MVP. Vacío = abierta (la ventana automática llega en el paso 8)';

drop function if exists public.mvp_voting_deadline(uuid);

-- Coche
drop trigger if exists trg_attendance_clear_car on public.attendance;
drop function if exists public.attendance_clear_car();
alter table public.attendance drop column if exists comes_by_car;

commit;

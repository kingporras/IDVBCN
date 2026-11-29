-- =============================================================================
-- Paso 3 · Fase 3 · MVP sin autovoto
-- Fecha: 2026-11-30 · Proyecto Supabase "idv"
--
-- Qué hace:
--   1. Función public.mvp_vote_target_allowed(votante, jugador): true solo si
--      el jugador votado está activo, no es entrenador y no es el propio
--      votante (según profiles.player_id del votante, nunca por nombre).
--   2. Dos políticas RESTRICTIVAS nuevas en public.mvp_votes (insertar y
--      modificar) que exigen esa función. Se suman a las políticas actuales
--      (que siguen exigiendo votar con la propia cuenta); no se toca ninguna
--      política existente. Los entrenadores pueden seguir votando.
--   3. D3: borra los 5 autovotos que había el 29/11 (copia CSV previa de
--      public.mvp_votes guardada fuera del repositorio).
--   4. Comprobaciones: si algo no cuadra, se aborta y no se aplica nada.
--
-- Qué NO hace:
--   - No toca el voto a Plans del 09/10 (no es autovoto; queda en el histórico).
--   - No cierra la votación por fechas (paso 8) ni toca permisos de perfiles.
--
-- Compatibilidad: la versión publicada (v17) sigue funcionando. Si alguien con
-- esa versión intenta votarse a sí mismo, Supabase lo rechaza y la app muestra
-- su aviso de error de siempre.
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- Vuelta atrás: supabase_20261130_mvp_sin_autovoto_rollback.sql
-- =============================================================================

begin;

-- 1. Función de validación del jugador votado --------------------------------

create or replace function public.mvp_vote_target_allowed(p_voter uuid, p_player uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select exists (
           select 1
           from public.players p
           where p.id = p_player
             and p.active
             and p.role <> 'coach'
         )
     and not exists (
           select 1
           from public.profiles pr
           where pr.id = p_voter
             and pr.player_id = p_player
         );
$function$;

comment on function public.mvp_vote_target_allowed(uuid, uuid) is
  'MVP: el jugador votado debe estar activo, no ser entrenador y no ser el propio votante';

revoke execute on function public.mvp_vote_target_allowed(uuid, uuid) from public, anon;
grant execute on function public.mvp_vote_target_allowed(uuid, uuid) to authenticated, service_role;

-- 2. Políticas restrictivas nuevas (las actuales no se tocan) -----------------

do $policies$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mvp_votes'
      and policyname = 'mvp_votes_target_allowed_insert'
  ) then
    create policy mvp_votes_target_allowed_insert
      on public.mvp_votes
      as restrictive
      for insert
      to authenticated
      with check (public.mvp_vote_target_allowed(voter_user_id, voted_player_id));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mvp_votes'
      and policyname = 'mvp_votes_target_allowed_update'
  ) then
    create policy mvp_votes_target_allowed_update
      on public.mvp_votes
      as restrictive
      for update
      to authenticated
      using (true)
      with check (public.mvp_vote_target_allowed(voter_user_id, voted_player_id));
  end if;
end
$policies$;

-- 3. D3: borrar los 5 autovotos del 29/11 -------------------------------------
-- Doble condición: tiene que ser uno de estos 5 votos Y seguir siendo un
-- autovoto. En una segunda ejecución no borra nada.

delete from public.mvp_votes v
using public.profiles pr
where pr.id = v.voter_user_id
  and pr.player_id = v.voted_player_id
  and (v.match_id, v.voter_user_id) in (
    ('8d58ca07-9de3-43d6-8955-646f73c9f99a'::uuid, 'bd1f2a59-2af3-4c54-8498-2b1dfe3fee91'::uuid), -- porras · 18/09 Élite FC
    ('8d58ca07-9de3-43d6-8955-646f73c9f99a'::uuid, 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02'::uuid), -- dani   · 18/09 Élite FC
    ('3c017362-e2b1-40be-9d50-d277288f5a36'::uuid, 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02'::uuid), -- dani   · 02/10 CD Txonda Pumas
    ('c9cadf8c-862d-4226-a3ca-54c8dd3f88c8'::uuid, '864f8ce4-6f68-49b9-ac60-58458ae068cd'::uuid), -- delrio · 23/10 VALLE BRONX
    ('1ef14a23-d5e5-4a3e-a468-3f6629c06f40'::uuid, 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02'::uuid)  -- dani   · 13/11 LEGANTE FC
  );

-- 4. Comprobaciones: cualquier fallo aborta la transacción entera ------------

do $verify$
declare
  bad_count integer;
begin
  select count(*) into bad_count
  from public.mvp_votes v
  join public.profiles pr on pr.id = v.voter_user_id
  where pr.player_id = v.voted_player_id;
  if bad_count <> 0 then
    raise exception 'Quedan % autovotos en mvp_votes', bad_count;
  end if;

  select count(*) into bad_count
  from pg_policies
  where schemaname = 'public' and tablename = 'mvp_votes'
    and policyname in ('mvp_votes_target_allowed_insert', 'mvp_votes_target_allowed_update')
    and permissive = 'RESTRICTIVE';
  if bad_count <> 2 then
    raise exception 'Se esperaban 2 políticas restrictivas nuevas, hay %', bad_count;
  end if;

  select count(*) into bad_count
  from pg_policies
  where schemaname = 'public' and tablename = 'mvp_votes'
    and policyname in ('mvp_votes_insert_own', 'mvp_votes_update_own', 'mvp_votes_read');
  if bad_count <> 3 then
    raise exception 'Faltan políticas originales de mvp_votes (hay % de 3)', bad_count;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select p.name, count(*) from public.mvp_votes v join public.players p on p.id = v.voted_player_id group by 1 order by 2 desc;

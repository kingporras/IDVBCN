-- =============================================================================
-- Vuelta atrás de supabase_20261130_plantilla_roles.sql
--
-- ORDEN: primero se revierte el código (pull request revertido + versión de
-- caché subida) y DESPUÉS se ejecuta esto. La versión anterior (v15) no usa
-- players.active ni players.role, así que funciona con o sin ellas.
--
-- Parte 1 (normal): quita las columnas y la restricción que añadió el script.
--   Con eso los tres de baja vuelven a verse como activos en la app antigua y
--   desaparecen los roles de plantilla. No borra ninguna fila.
--
-- Parte 2 (opcional, comentada): quita también las 5 altas y sus perfiles.
--   Normalmente NO hace falta: las altas son jugadores reales y la app
--   antigua los muestra sin problema. Solo borra fichas que no tengan ningún
--   dato asociado (alineaciones, votos, pagos ni eventos de acta), para no
--   perder histórico por el borrado en cascada.
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

-- Parte 1 ---------------------------------------------------------------------

alter table public.players drop constraint if exists players_role_check;
alter table public.players drop column if exists role;
alter table public.players drop column if exists active;

commit;

-- Parte 2 (opcional) ----------------------------------------------------------
-- Quitar el comentario solo si se quiere deshacer también las altas.
--
-- begin;
--
-- create temporary table tmp_removable_players on commit drop as
-- select np.id
-- from (values
--   ('70dbe511-612d-4514-b194-f061699a4331'::uuid), -- Juanito
--   ('9777c820-ad7e-45be-a2dd-069dfa587be7'::uuid), -- Perales
--   ('e9912968-3ef9-4351-901f-bab6a83b2fd4'::uuid), -- Didac
--   ('3ea55315-70d7-4ed2-95b2-4e79fe006da9'::uuid), -- Gery
--   ('ed7de84d-0916-4d85-8f47-3d316b7a542a'::uuid)  -- Karlos
-- ) as np(id)
-- where not exists (select 1 from public.lineups l where l.player_id = np.id)
--   and not exists (select 1 from public.mvp_votes v where v.voted_player_id = np.id)
--   and not exists (select 1 from public.player_payments pp where pp.player_id = np.id)
--   and not exists (select 1 from public.match_events e where e.player_id = np.id or e.assist_player_id = np.id);
--
-- delete from public.profiles
-- where player_id in (select id from tmp_removable_players)
--   and id in (
--     '5d9dc49b-f0d2-4053-9a37-587ccfa21175', -- juanito@
--     '6d548bf9-281c-44a2-a58f-40f38996c8b1', -- perales@
--     '92712cd5-dc2f-4314-8505-57f371d27904', -- didac@
--     'c65896e9-fac2-45fc-9ea4-907accff5d6c', -- gery@
--     '3cff0112-762f-4c25-bb2f-cade528d327b'  -- karlos@
--   );
--
-- -- Si alguna ficha sigue referenciada por otro perfil, este delete falla y
-- -- la transacción entera se deshace: no se pierde nada.
-- delete from public.players
-- where id in (select id from tmp_removable_players);
--
-- commit;

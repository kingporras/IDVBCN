-- =============================================================================
-- Vuelta atrás de supabase_20261130_mvp_sin_autovoto.sql
--
-- ORDEN: primero se revierte el código (pull request revertido + versión de
-- caché subida) y DESPUÉS se ejecuta esto.
--
-- Quita las 2 políticas restrictivas y la función, y vuelve a insertar los
-- 5 autovotos borrados por D3 con sus datos originales (copia del 29/11).
-- Si alguno de esos votantes ya ha votado de nuevo en ese partido, se
-- conserva su voto nuevo y no se reinserta el antiguo.
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

drop policy if exists mvp_votes_target_allowed_insert on public.mvp_votes;
drop policy if exists mvp_votes_target_allowed_update on public.mvp_votes;
drop function if exists public.mvp_vote_target_allowed(uuid, uuid);

insert into public.mvp_votes (match_id, voter_user_id, voted_player_id, created_at) values
  ('8d58ca07-9de3-43d6-8955-646f73c9f99a', 'bd1f2a59-2af3-4c54-8498-2b1dfe3fee91', '27a620f0-c73f-4809-85bb-ee05e51791b4', '2026-09-16 18:40:57.623092+00'), -- porras · 18/09
  ('8d58ca07-9de3-43d6-8955-646f73c9f99a', 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02', '6cd5ce9f-0ddc-4f29-8d04-01976085dc56', '2026-09-20 12:51:00.631991+00'), -- dani · 18/09
  ('3c017362-e2b1-40be-9d50-d277288f5a36', 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02', '6cd5ce9f-0ddc-4f29-8d04-01976085dc56', '2026-11-17 08:43:49.651713+00'), -- dani · 02/10
  ('c9cadf8c-862d-4226-a3ca-54c8dd3f88c8', '864f8ce4-6f68-49b9-ac60-58458ae068cd', 'd8b25918-d23b-417f-8562-38d67c3cfc0c', '2026-10-09 21:10:23.842669+00'), -- delrio · 23/10
  ('1ef14a23-d5e5-4a3e-a468-3f6629c06f40', 'e33fdbcf-1149-432d-8cf7-59cbcc4bce02', '6cd5ce9f-0ddc-4f29-8d04-01976085dc56', '2026-11-17 08:43:15.944924+00')  -- dani · 13/11
on conflict (match_id, voter_user_id) do nothing;

commit;

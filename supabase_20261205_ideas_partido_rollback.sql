-- =====================================================================
-- Vuelta atrás de supabase_20261205_ideas_partido.sql
--
-- OJO: borra la tabla match_ideas y con ella todas las ideas escritas.
-- Antes hay que revertir el código de la app (la versión sin ideas no la usa;
-- la versión con ideas tolera que no exista y vuelve a los consejos automáticos).
-- Solo quita lo que añadió la migración. Reejecutable.
-- =====================================================================

begin;

-- Al borrar la tabla se van también su trigger y sus políticas.
drop table if exists public.match_ideas;

drop function if exists public.match_ideas_touch();
drop function if exists public.set_match_idea_hidden(uuid, boolean);
drop function if exists public.match_ideas_open(uuid);
drop function if exists public.match_ideas_opens_at(uuid);

commit;

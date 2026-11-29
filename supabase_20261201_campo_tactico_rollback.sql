-- =============================================================================
-- Vuelta atrás de supabase_20261201_campo_tactico.sql
--
-- ORDEN: primero se revierte el código (pull request revertido + versión de
-- caché subida) y DESPUÉS se ejecuta esto. La versión anterior (v18) no usa
-- lineup_formation ni save_lineup(), así que funciona con o sin ellas.
--
-- Quita la función y la columna. Las alineaciones (tabla lineups) no se
-- tocan: la app anterior vuelve a deducir la formación por los puestos.
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

drop function if exists public.save_lineup(uuid, text, jsonb);
alter table public.matches drop constraint if exists matches_lineup_formation_check;
alter table public.matches drop column if exists lineup_formation;

commit;

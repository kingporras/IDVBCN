-- =============================================================================
-- Vuelta atrás de supabase_20261130_actas_calendario.sql
--
-- Devuelve J13 al campo Tarr F7 P1 y vacía apuntamelo_match_id de J8 a J11.
-- No toca las actas publicadas el 29/11: para corregir un acta se vuelve a
-- publicar desde Admin → Acta del partido.
-- Reejecutable: se puede ejecutar dos veces seguidas sin errores.
-- =============================================================================

begin;

update public.matches
set venue = 'Tarr F7 P1'
where id = '3b246dec-35a5-490f-8c2c-2677d479e2d2'; -- J13 · 11/12 · Inter – Canarinha

update public.matches
set apuntamelo_match_id = null
where id in (
  'baa43e91-d599-48d5-a6ee-9ce4ade2f7e9', -- J8
  '1ef14a23-d5e5-4a3e-a468-3f6629c06f40', -- J9
  '711143e0-48e1-4ef7-aee2-f35207e04148', -- J10
  '0d0184e9-4e68-44c6-8214-c573ef8d5cbf'  -- J11
);

commit;

-- =============================================================================
-- Paso 2 · Fase 0 · Datos del calendario con la liga
-- Fecha: 2026-11-30 · Proyecto Supabase "idv"
--
-- Qué hace (solo datos, sin columnas nuevas):
--   1. J13 (11/12, Canarinha) pasa al campo Tarr F7 P2, como en la liga.
--   2. Rellena matches.apuntamelo_match_id de J8 a J11 con el id del
--      partido en Apúntamelo (grupo 4413).
--
-- Qué NO hace:
--   - No toca resultados ni actas: J8–J11 se publicaron desde la app
--     (Admin → Acta del partido) el 29/11, para que save_match_acta()
--     actualizara las estadísticas.
--   - No cambia J3 (CD Txonda Pumas): la liga muestra otra fecha, pero
--     parece un error de la organización.
--
-- Compatibilidad: la versión publicada no usa apuntamelo_match_id y solo
-- muestra el campo, así que se puede aplicar antes que el código.
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- Vuelta atrás: supabase_20261130_actas_calendario_rollback.sql
-- Antes de ejecutarlo: copia CSV de public.matches.
-- =============================================================================

begin;

-- 1. J13 al campo P2 ----------------------------------------------------------

update public.matches
set venue = 'Tarr F7 P2'
where id = '3b246dec-35a5-490f-8c2c-2677d479e2d2'; -- J13 · 11/12 · Inter – Canarinha

-- 2. Id del partido en Apúntamelo ---------------------------------------------

update public.matches m
set apuntamelo_match_id = v.apuntamelo_match_id
from (values
  ('baa43e91-d599-48d5-a6ee-9ce4ade2f7e9'::uuid, 384783), -- J8  · 06/11 · Falsetes – Inter
  ('1ef14a23-d5e5-4a3e-a468-3f6629c06f40'::uuid, 386153), -- J9  · 13/11 · Inter – LEGANTE FC
  ('711143e0-48e1-4ef7-aee2-f35207e04148'::uuid, 387635), -- J10 · 20/11 · Élite FC – Inter
  ('0d0184e9-4e68-44c6-8214-c573ef8d5cbf'::uuid, 389200)  -- J11 · 27/11 · Inter – CACO BLANCO
) as v(id, apuntamelo_match_id)
where m.id = v.id;

-- 3. Comprobaciones: cualquier fallo aborta la transacción entera ------------

do $verify$
declare
  ok_count integer;
begin
  select count(*) into ok_count
  from public.matches
  where id = '3b246dec-35a5-490f-8c2c-2677d479e2d2' and venue = 'Tarr F7 P2';
  if ok_count <> 1 then
    raise exception 'J13 no ha quedado en Tarr F7 P2';
  end if;

  select count(*) into ok_count
  from public.matches m
  join (values
    ('baa43e91-d599-48d5-a6ee-9ce4ade2f7e9'::uuid, 384783),
    ('1ef14a23-d5e5-4a3e-a468-3f6629c06f40'::uuid, 386153),
    ('711143e0-48e1-4ef7-aee2-f35207e04148'::uuid, 387635),
    ('0d0184e9-4e68-44c6-8214-c573ef8d5cbf'::uuid, 389200)
  ) as v(id, apuntamelo_match_id)
    on v.id = m.id and v.apuntamelo_match_id = m.apuntamelo_match_id;
  if ok_count <> 4 then
    raise exception 'Se esperaban 4 partidos con apuntamelo_match_id, hay %', ok_count;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select date_time, opponent, venue, apuntamelo_match_id from public.matches order by date_time;

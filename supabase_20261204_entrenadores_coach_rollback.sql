-- =====================================================================
-- Vuelta atrás de supabase_20261204_entrenadores_coach.sql
-- Devuelve a Karlos y Supi a profiles.role = 'admin' (como antes de la puesta
-- en marcha). Solo toca esas dos filas y solo si están en 'coach'.
-- Reejecutable. No toca políticas ni funciones.
-- =====================================================================

begin;

update public.profiles
set role = 'admin'
where id in (
    '3cff0112-762f-4c25-bb2f-cade528d327b',  -- Karlos
    '32058870-8ccb-4231-ac2e-94959e47ec2e'   -- Supi
  )
  and lower(trim(coalesce(role, ''))) = 'coach';

commit;

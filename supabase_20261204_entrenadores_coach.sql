-- =====================================================================
-- Puesta en marcha de Staff · Karlos y Supi pasan a entrenador (coach)
-- Prompt maestro: paso 1 («Karlos y Supi tienen rol coach», aplazado hasta
-- que Staff estuviera para todos) y tabla de permisos de la fase 4b.
--
-- Qué hace
--   profiles.role de 'admin' a 'coach' SOLO en los perfiles de Karlos y Supi
--   (por id). Con 'coach':
--     · is_staff() sigue siendo true: Staff · Jornada y Partido, convocatoria
--       de otros, publicar alineación, acta, cierres de convocatoria y MVP.
--     · is_admin() pasa a false: Plantilla solo lectura y sin Cuotas.
--   porras sigue siendo 'admin' (acceso a todo) y no se toca.
--
-- Qué NO hace
--   No cambia políticas, permisos de perfiles, registro ni autenticación.
--   No toca players.role (Karlos y Supi ya son 'coach' ahí desde el paso 1).
--
-- Orden de despliegue
--   Aplicar DESPUÉS de publicar la versión v24 (Staff para todos) y de que
--   Karlos y Supi hayan pulsado «Actualizar app». Con la v23 sin beta, un
--   'coach' no ve ni Admin ni Staff.
--
-- Reejecutable: solo cambia las filas que sigan en 'admin'.
-- Vuelta atrás: supabase_20261204_entrenadores_coach_rollback.sql
-- Copia previa: IDVBCN-backups/<fecha>_antes_entrenadores_coach/profiles.csv
-- =====================================================================

begin;

update public.profiles
set role = 'coach'
where id in (
    '3cff0112-762f-4c25-bb2f-cade528d327b',  -- Karlos
    '32058870-8ccb-4231-ac2e-94959e47ec2e'   -- Supi
  )
  and lower(trim(coalesce(role, ''))) = 'admin';

-- Comprobaciones: si algo no cuadra, no se guarda nada.
do $$
declare
  v_coaches integer;
begin
  select count(*) into v_coaches
  from public.profiles
  where id in ('3cff0112-762f-4c25-bb2f-cade528d327b', '32058870-8ccb-4231-ac2e-94959e47ec2e')
    and role = 'coach';
  if v_coaches <> 2 then
    raise exception 'Esperaba a Karlos y Supi como coach y hay %', v_coaches;
  end if;

  if not exists (
    select 1 from public.profiles
    where id = 'bd1f2a59-2af3-4c54-8498-2b1dfe3fee91'  -- porras
      and lower(trim(coalesce(role, ''))) = 'admin'
  ) then
    raise exception 'porras tiene que seguir siendo admin';
  end if;
end $$;

commit;

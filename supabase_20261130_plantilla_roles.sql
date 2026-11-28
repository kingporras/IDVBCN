-- =============================================================================
-- Paso 1 · Fase 1 · Plantilla y roles
-- Fecha: 2026-11-30 · Proyecto Supabase "idv"
--
-- Qué hace (solo añade, no borra nada):
--   1. Columnas nuevas players.active (true por defecto) y players.role
--      ('coach' | 'goalkeeper' | 'player', 'player' por defecto). D7 + I1.
--   2. Bajas (D1): Plans #1, Albert #3 y Rony #23 pasan a inactivos.
--      Se conserva todo su historial (actas, votos, alineaciones, pagos).
--   3. Roles de plantilla: porteros Joeliko, Castro y Mordillo; entrenador Supi.
--   4. Altas (D12, D13, D14): Juanito #3, Perales #14, Didac #23, Gery #6 y
--      Karlos #25 (entrenador), con su perfil vinculado a la cuenta de
--      Supabase Auth que Porras creó el 28/11.
--      Karlos entra con profiles.role = 'admin', igual que Supi, para poder
--      publicar actas y alineaciones ya (decisión de Porras, 29/11). Los dos
--      pasan a 'coach' en el paso 5, cuando exista is_staff().
--   5. Comprobaciones: si algo no cuadra, se aborta y no se aplica nada.
--
-- Qué NO hace:
--   - No borra jugadores, votos, actas ni histórico.
--   - No cambia profiles.role de nadie que ya exista (Supi sigue 'admin').
--   - No toca políticas RLS, permisos, registro ni autenticación.
--
-- Dorsales: players.number no tiene restricción única (comprobado el 29/11),
-- así que Juanito #3 y Didac #23 conviven con Albert #3 y Rony #23 de baja.
-- La comprobación del final exige que no se repita ningún dorsal entre activos.
--
-- Compatibilidad: la versión publicada (v15) hace select('*') y simplemente
-- ignora las columnas nuevas, así que este SQL se aplica ANTES que el código.
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- (Ojo: vuelve a marcar como baja a Plans, Albert y Rony y a fijar los roles
-- de este script; si más adelante se reactiva a alguno desde la app, no
-- volver a ejecutarlo.)
--
-- Vuelta atrás: supabase_20261130_plantilla_roles_rollback.sql
-- Antes de ejecutarlo: copia CSV de public.players y public.profiles.
-- =============================================================================

begin;

-- 1. Columnas nuevas ----------------------------------------------------------

alter table public.players
  add column if not exists active boolean not null default true;

alter table public.players
  add column if not exists role text not null default 'player';

do $constraint$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'players_role_check'
      and conrelid = 'public.players'::regclass
  ) then
    alter table public.players
      add constraint players_role_check
      check (role in ('coach', 'goalkeeper', 'player'));
  end if;
end
$constraint$;

comment on column public.players.active is
  'false = jugador de baja: no sale en pantallas activas, conserva su historial';
comment on column public.players.role is
  'Rol en la plantilla: coach (entrenador), goalkeeper (portero) o player';

-- 2. Bajas (D1) ---------------------------------------------------------------

update public.players
set active = false
where id in (
  'fba0aee7-2c69-498e-af65-d4f90ec57ac5', -- Plans #1
  '0686d37c-caff-41a7-9ae1-931db009a0e3', -- Albert #3
  'aa1cffa4-d34f-4955-8f57-ef5aee686e15'  -- Rony #23
);

-- 3. Roles de los jugadores que ya existen -----------------------------------

update public.players
set role = 'goalkeeper'
where id in (
  'b12bfa76-55bb-45e3-93ae-8aee42bac936', -- Joeliko #69
  '0e3d41a3-19de-4bdb-a9ed-f6e2238d9a33', -- Castro #92
  '6ce7fcac-9a36-4611-a899-d6b731f9f382'  -- Mordillo #99
);

update public.players
set role = 'coach'
where id = '31be556b-eb08-4eda-b589-752b21ee3f5c'; -- Supi #26

-- 4. Altas: fichas nuevas (UUID fijos para que sea reejecutable) -------------

insert into public.players (id, name, number, role, active) values
  ('70dbe511-612d-4514-b194-f061699a4331', 'Juanito', 3,  'player', true),
  ('9777c820-ad7e-45be-a2dd-069dfa587be7', 'Perales', 14, 'player', true),
  ('e9912968-3ef9-4351-901f-bab6a83b2fd4', 'Didac',   23, 'player', true),
  ('3ea55315-70d7-4ed2-95b2-4e79fe006da9', 'Gery',    6,  'player', true),
  ('ed7de84d-0916-4d85-8f47-3d316b7a542a', 'Karlos',  25, 'coach',  true)
on conflict (id) do nothing;

-- 4b. Perfiles vinculados a las cuentas creadas en Supabase Auth (D14).
-- Si ya existiera un perfil para alguna de estas cuentas no se modifica:
-- las comprobaciones del final abortarían si no queda bien vinculado.

insert into public.profiles (id, role, display_name, player_id) values
  ('5d9dc49b-f0d2-4053-9a37-587ccfa21175', 'player', 'Juanito', '70dbe511-612d-4514-b194-f061699a4331'), -- juanito@
  ('6d548bf9-281c-44a2-a58f-40f38996c8b1', 'player', 'Perales', '9777c820-ad7e-45be-a2dd-069dfa587be7'), -- perales@
  ('92712cd5-dc2f-4314-8505-57f371d27904', 'player', 'Didac',   'e9912968-3ef9-4351-901f-bab6a83b2fd4'), -- didac@
  ('c65896e9-fac2-45fc-9ea4-907accff5d6c', 'player', 'Gery',    '3ea55315-70d7-4ed2-95b2-4e79fe006da9'), -- gery@
  ('3cff0112-762f-4c25-bb2f-cade528d327b', 'admin',  'Karlos',  'ed7de84d-0916-4d85-8f47-3d316b7a542a')  -- karlos@ (admin hasta el paso 5)
on conflict (id) do nothing;

-- 5. Comprobaciones: cualquier fallo aborta la transacción entera ------------

do $verify$
declare
  bad_count integer;
begin
  -- Las tres bajas están inactivas y siguen existiendo
  select count(*) into bad_count
  from public.players
  where id in (
    'fba0aee7-2c69-498e-af65-d4f90ec57ac5',
    '0686d37c-caff-41a7-9ae1-931db009a0e3',
    'aa1cffa4-d34f-4955-8f57-ef5aee686e15'
  ) and active = false;
  if bad_count <> 3 then
    raise exception 'Bajas: se esperaban 3 jugadores inactivos, hay %', bad_count;
  end if;

  -- Las cinco altas existen, activas, con su dorsal y su rol
  select count(*) into bad_count
  from public.players p
  join (values
    ('70dbe511-612d-4514-b194-f061699a4331'::uuid, 3,  'player'),
    ('9777c820-ad7e-45be-a2dd-069dfa587be7'::uuid, 14, 'player'),
    ('e9912968-3ef9-4351-901f-bab6a83b2fd4'::uuid, 23, 'player'),
    ('3ea55315-70d7-4ed2-95b2-4e79fe006da9'::uuid, 6,  'player'),
    ('ed7de84d-0916-4d85-8f47-3d316b7a542a'::uuid, 25, 'coach')
  ) as expected(id, number, role)
    on expected.id = p.id
   and expected.number = p.number
   and expected.role = p.role
  where p.active;
  if bad_count <> 5 then
    raise exception 'Altas: se esperaban 5 fichas nuevas correctas, hay %', bad_count;
  end if;

  -- Cada cuenta nueva tiene perfil vinculado a su ficha (Karlos como admin hasta el paso 5)
  select count(*) into bad_count
  from public.profiles pr
  join (values
    ('5d9dc49b-f0d2-4053-9a37-587ccfa21175'::uuid, '70dbe511-612d-4514-b194-f061699a4331'::uuid, 'player'),
    ('6d548bf9-281c-44a2-a58f-40f38996c8b1'::uuid, '9777c820-ad7e-45be-a2dd-069dfa587be7'::uuid, 'player'),
    ('92712cd5-dc2f-4314-8505-57f371d27904'::uuid, 'e9912968-3ef9-4351-901f-bab6a83b2fd4'::uuid, 'player'),
    ('c65896e9-fac2-45fc-9ea4-907accff5d6c'::uuid, '3ea55315-70d7-4ed2-95b2-4e79fe006da9'::uuid, 'player'),
    ('3cff0112-762f-4c25-bb2f-cade528d327b'::uuid, 'ed7de84d-0916-4d85-8f47-3d316b7a542a'::uuid, 'admin')
  ) as expected(id, player_id, role)
    on expected.id = pr.id
   and expected.player_id = pr.player_id
   and expected.role = lower(trim(pr.role));
  if bad_count <> 5 then
    raise exception 'Perfiles: se esperaban 5 perfiles nuevos bien vinculados, hay %', bad_count;
  end if;

  -- Roles de plantilla aplicados
  select count(*) into bad_count
  from public.players
  where (role = 'goalkeeper' and id in (
          'b12bfa76-55bb-45e3-93ae-8aee42bac936',
          '0e3d41a3-19de-4bdb-a9ed-f6e2238d9a33',
          '6ce7fcac-9a36-4611-a899-d6b731f9f382'))
     or (role = 'coach' and id = '31be556b-eb08-4eda-b589-752b21ee3f5c');
  if bad_count <> 4 then
    raise exception 'Roles: se esperaban 3 porteros y Supi como entrenador, hay %', bad_count;
  end if;

  -- Ningún jugador activo sin cuenta (requisito "nada de sin cuenta")
  select count(*) into bad_count
  from public.players p
  where p.active
    and not exists (select 1 from public.profiles pr where pr.player_id = p.id);
  if bad_count <> 0 then
    raise exception 'Hay % jugadores activos sin cuenta vinculada', bad_count;
  end if;

  -- Ningún dorsal repetido entre los activos
  select count(*) into bad_count
  from (
    select number
    from public.players
    where active and number is not null
    group by number
    having count(*) > 1
  ) as dup;
  if bad_count <> 0 then
    raise exception 'Hay % dorsales repetidos entre jugadores activos', bad_count;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select number, name, role, active from public.players order by active desc, number;

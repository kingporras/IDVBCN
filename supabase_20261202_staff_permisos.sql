-- =============================================================================
-- Paso 5b · Fase 4b · Permisos de staff y cierre de convocatoria
-- Fecha: 2026-12-02 · Proyecto Supabase "idv"
--
-- Qué hace (solo añade o amplía, no borra nada):
--   1. public.is_staff(): true si el usuario conectado es admin o entrenador
--      (profiles.role 'admin' o 'coach'). is_admin() e is_admin_user() no se
--      tocan: plantilla y cuotas siguen siendo solo del admin.
--   2. Columnas nuevas en matches (D7 + I2): attendance_closes_at,
--      lineup_published_at, lineup_published_by y mvp_closes_at.
--   3. Cierre de convocatoria (D17 + I3 + I5): por defecto el jueves a las
--      23:59 (hora de Madrid) antes del partido, comprobado con la hora del
--      servidor. Después, un jugador ya no puede cambiar su respuesta; el
--      staff sí, y también la de cualquier jugador.
--   4. MVP: si el staff cierra la votación (mvp_closes_at), Supabase rechaza
--      votos nuevos y cambios. La ventana automática (D5) llega en el paso 8.
--   5. Funciones de staff: set_attendance_closes_at() (cerrar/reabrir la
--      convocatoria de un partido) y set_mvp_closes_at() (cerrar/reabrir el MVP).
--   6. save_lineup(): la puede usar el staff y guarda quién publicó y cuándo.
--      Pasa a SECURITY DEFINER para no dar a los entrenadores permiso sobre
--      el resto de columnas de matches.
--   7. save_match_acta(): la puede usar el staff (solo cambia la comprobación
--      is_admin_user() por is_staff(); el resto de la función no se toca).
--   8. players: permiso de alta solo para el admin (sección Plantilla).
--   9. Comprobaciones: si algo no cuadra, se aborta y no se aplica nada.
--
-- Qué NO hace:
--   - No cambia profiles.role de nadie: Supi y Karlos siguen 'admin' hasta
--     que la pantalla Staff se active para todos (paso 5c).
--   - No toca políticas de perfiles, registro ni autenticación.
--   - No borra ni renombra ninguna política existente.
--
-- Compatibilidad: la versión publicada sigue funcionando. Lo único que cambia
-- para todos es que, tras el cierre del jueves, un jugador que intente cambiar
-- su respuesta recibe un error (la app nueva muestra «Convocatoria cerrada»).
--
-- Reejecutable: se puede ejecutar dos veces seguidas sin efectos extra.
-- Vuelta atrás: supabase_20261202_staff_permisos_rollback.sql
-- =============================================================================

begin;

-- 1. is_staff() -----------------------------------------------------------------

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(trim(coalesce(p.role, ''))) in ('admin', 'coach')
  );
$function$;

comment on function public.is_staff() is 'Staff = admin o entrenador (profiles.role admin/coach)';
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;

-- 2. Columnas nuevas en matches --------------------------------------------------

alter table public.matches add column if not exists attendance_closes_at timestamptz;
alter table public.matches add column if not exists lineup_published_at timestamptz;
alter table public.matches add column if not exists lineup_published_by uuid;
alter table public.matches add column if not exists mvp_closes_at timestamptz;

do $fk$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'matches_lineup_published_by_fkey'
      and conrelid = 'public.matches'::regclass
  ) then
    alter table public.matches
      add constraint matches_lineup_published_by_fkey
      foreign key (lineup_published_by) references auth.users(id) on delete set null;
  end if;
end
$fk$;

comment on column public.matches.attendance_closes_at is
  'Cierre de la convocatoria. Vacío = el jueves 23:59 (Madrid) antes del partido';
comment on column public.matches.lineup_published_at is 'Cuándo se publicó la alineación';
comment on column public.matches.lineup_published_by is 'Quién publicó la alineación (auth.users.id)';
comment on column public.matches.mvp_closes_at is
  'Cierre de la votación MVP. Vacío = abierta (la ventana automática llega en el paso 8)';

-- 3. Cierre de convocatoria ---------------------------------------------------------

-- Hora de cierre de un partido: la fijada por el staff o, si no hay, el jueves
-- anterior al partido a las 23:59:59 en hora de Madrid.
create or replace function public.attendance_deadline(p_match_id uuid)
returns timestamptz
language plpgsql
stable
security invoker
set search_path = public
as $function$
declare
  v_closes_at timestamptz;
  v_match_at timestamptz;
  v_local_date date;
  v_offset integer;
begin
  select m.attendance_closes_at, m.date_time
    into v_closes_at, v_match_at
  from public.matches m
  where m.id = p_match_id;

  if v_closes_at is not null then
    return v_closes_at;
  end if;
  if v_match_at is null then
    return null;
  end if;

  v_local_date := (v_match_at at time zone 'Europe/Madrid')::date;
  v_offset := (extract(isodow from v_local_date)::integer - 4 + 7) % 7;  -- días hasta el jueves anterior
  if v_offset = 0 then
    v_offset := 7;
  end if;
  return ((v_local_date - v_offset) + time '23:59:59') at time zone 'Europe/Madrid';
end;
$function$;

create or replace function public.attendance_open(p_match_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select coalesce(now() < public.attendance_deadline(p_match_id), true);
$function$;

revoke execute on function public.attendance_deadline(uuid) from public, anon;
revoke execute on function public.attendance_open(uuid) from public, anon;
grant execute on function public.attendance_deadline(uuid) to authenticated, service_role;
grant execute on function public.attendance_open(uuid) to authenticated, service_role;

-- 4. Votación MVP abierta o cerrada ------------------------------------------------

create or replace function public.mvp_voting_open(p_match_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $function$
  select coalesce((
    select m.mvp_closes_at is null or now() < m.mvp_closes_at
    from public.matches m
    where m.id = p_match_id
  ), true);
$function$;

revoke execute on function public.mvp_voting_open(uuid) from public, anon;
grant execute on function public.mvp_voting_open(uuid) to authenticated, service_role;

-- 5. Políticas nuevas (las actuales no se tocan) ----------------------------------

do $policies$
begin
  -- Convocatoria: el staff puede escribir la fila de cualquier jugador (I3)
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'attendance' and policyname = 'attendance_staff_insert') then
    create policy attendance_staff_insert on public.attendance
      for insert to authenticated
      with check (public.is_staff());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'attendance' and policyname = 'attendance_staff_update') then
    create policy attendance_staff_update on public.attendance
      for update to authenticated
      using (public.is_staff())
      with check (public.is_staff());
  end if;

  -- Convocatoria: fuera de plazo solo escribe el staff (restrictivas)
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'attendance' and policyname = 'attendance_window_insert') then
    create policy attendance_window_insert on public.attendance
      as restrictive for insert to authenticated
      with check (public.is_staff() or public.attendance_open(match_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'attendance' and policyname = 'attendance_window_update') then
    create policy attendance_window_update on public.attendance
      as restrictive for update to authenticated
      using (true)
      with check (public.is_staff() or public.attendance_open(match_id));
  end if;

  -- MVP: con la votación cerrada no se vota ni se cambia el voto (restrictivas)
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mvp_votes' and policyname = 'mvp_votes_window_insert') then
    create policy mvp_votes_window_insert on public.mvp_votes
      as restrictive for insert to authenticated
      with check (public.mvp_voting_open(match_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mvp_votes' and policyname = 'mvp_votes_window_update') then
    create policy mvp_votes_window_update on public.mvp_votes
      as restrictive for update to authenticated
      using (true)
      with check (public.mvp_voting_open(match_id));
  end if;

  -- Plantilla: alta de jugadores solo para el admin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'players' and policyname = 'players_admin_insert') then
    create policy players_admin_insert on public.players
      for insert to authenticated
      with check (public.is_admin());
  end if;
end
$policies$;

-- 6. Funciones de staff para cerrar y reabrir ----------------------------------------

-- Cierre de convocatoria de un partido. p_closes_at vacío = volver al jueves 23:59.
create or replace function public.set_attendance_closes_at(p_match_id uuid, p_closes_at timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.is_staff() then
    raise exception 'Solo el staff puede cerrar o reabrir la convocatoria' using errcode = '42501';
  end if;
  update public.matches set attendance_closes_at = p_closes_at where id = p_match_id;
  if not found then
    raise exception 'Partido no encontrado' using errcode = 'P0002';
  end if;
  return public.attendance_deadline(p_match_id);
end;
$function$;

-- Cierre de la votación MVP de un partido. p_closes_at vacío = reabrir.
create or replace function public.set_mvp_closes_at(p_match_id uuid, p_closes_at timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.is_staff() then
    raise exception 'Solo el staff puede cerrar o reabrir la votación MVP' using errcode = '42501';
  end if;
  update public.matches set mvp_closes_at = p_closes_at where id = p_match_id;
  if not found then
    raise exception 'Partido no encontrado' using errcode = 'P0002';
  end if;
  return p_closes_at;
end;
$function$;

revoke execute on function public.set_attendance_closes_at(uuid, timestamptz) from public, anon;
revoke execute on function public.set_mvp_closes_at(uuid, timestamptz) from public, anon;
grant execute on function public.set_attendance_closes_at(uuid, timestamptz) to authenticated, service_role;
grant execute on function public.set_mvp_closes_at(uuid, timestamptz) to authenticated, service_role;

-- 7. save_lineup(): staff + autoría ----------------------------------------------------

create or replace function public.save_lineup(
  p_match_id uuid,
  p_formation text,
  p_assignments jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_parts integer[];
  v_slots text[];
begin
  if not public.is_staff() then
    raise exception 'Solo el staff puede guardar alineaciones' using errcode = '42501';
  end if;

  if p_formation is null
     or p_formation not in ('1-2-3-1', '1-3-2-1', '1-2-2-2', '1-3-1-2', '1-1-3-2', '1-2-1-3') then
    raise exception 'Formación no válida: %', coalesce(p_formation, '(vacía)') using errcode = '22023';
  end if;

  if p_assignments is null or jsonb_typeof(p_assignments) <> 'object' then
    raise exception 'La alineación debe ser un objeto {puesto: jugador}' using errcode = '22023';
  end if;

  if not exists (select 1 from public.matches where id = p_match_id) then
    raise exception 'Partido no encontrado' using errcode = 'P0002';
  end if;

  v_parts := string_to_array(p_formation, '-')::integer[];
  v_slots := array['GK']
    || array(select 'D' || g from generate_series(1, v_parts[2]) as g)
    || array(select 'M' || g from generate_series(1, v_parts[3]) as g)
    || array(select 'F' || g from generate_series(1, v_parts[4]) as g);

  if exists (select 1 from jsonb_each_text(p_assignments) e where not (e.key = any (v_slots))) then
    raise exception 'Hay puestos que no existen en la formación %', p_formation using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_each_text(p_assignments) e
    where e.value is null
       or e.value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Hay un jugador no válido en la alineación' using errcode = '22023';
  end if;

  if (select count(*) from jsonb_each_text(p_assignments))
     <> (select count(distinct e.value) from jsonb_each_text(p_assignments) e) then
    raise exception 'Un jugador aparece en dos puestos' using errcode = '23505';
  end if;

  -- Todo lo que sigue va en la misma transacción: o se guarda todo o nada.
  delete from public.lineups where match_id = p_match_id;

  insert into public.lineups (match_id, player_id, position_slot)
  select p_match_id, e.value::uuid, e.key
  from jsonb_each_text(p_assignments) e;

  -- Publicar = guardar: queda registrado quién y cuándo (vaciar la quita).
  update public.matches
  set lineup_formation = p_formation,
      lineup_published_at = case when p_assignments = '{}'::jsonb then null else now() end,
      lineup_published_by = case when p_assignments = '{}'::jsonb then null else auth.uid() end
  where id = p_match_id;
end;
$function$;

comment on function public.save_lineup(uuid, text, jsonb) is
  'Guarda y publica la alineación y su formación en una sola transacción. Solo staff.';
revoke execute on function public.save_lineup(uuid, text, jsonb) from public, anon;
grant execute on function public.save_lineup(uuid, text, jsonb) to authenticated, service_role;

-- 8. save_match_acta(): staff en lugar de solo admin --------------------------------
-- Se cambia únicamente la comprobación de permisos, leyendo la definición actual
-- para no reescribir el resto de la función. En una segunda ejecución no hace nada.

do $acta$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.save_match_acta(uuid,integer,integer,jsonb,text)'::regprocedure);
  if position('not public.is_admin_user()' in v_def) > 0 then
    execute replace(v_def, 'not public.is_admin_user()', 'not public.is_staff()');
  end if;
end
$acta$;

-- 9. Comprobaciones: cualquier fallo aborta la transacción entera ------------------

do $verify$
declare
  ok_count integer;
  v_deadline timestamptz;
begin
  select count(*) into ok_count
  from information_schema.columns
  where table_schema = 'public' and table_name = 'matches'
    and column_name in ('attendance_closes_at', 'lineup_published_at', 'lineup_published_by', 'mvp_closes_at');
  if ok_count <> 4 then
    raise exception 'Faltan columnas nuevas en matches (hay % de 4)', ok_count;
  end if;

  select count(*) into ok_count
  from pg_policies
  where schemaname = 'public'
    and policyname in ('attendance_staff_insert', 'attendance_staff_update', 'attendance_window_insert',
                       'attendance_window_update', 'mvp_votes_window_insert', 'mvp_votes_window_update',
                       'players_admin_insert');
  if ok_count <> 7 then
    raise exception 'Se esperaban 7 políticas nuevas, hay %', ok_count;
  end if;

  if position('public.is_staff()' in pg_get_functiondef('public.save_match_acta(uuid,integer,integer,jsonb,text)'::regprocedure)) = 0 then
    raise exception 'save_match_acta no acepta todavía al staff';
  end if;

  -- J12 (viernes 04/12/2026): cierre el jueves 03/12 a las 23:59:59 en Madrid
  v_deadline := public.attendance_deadline('b1a13c56-2c54-4e94-a3d5-958715558da3');
  if v_deadline is distinct from ('2026-12-03 23:59:59'::timestamp at time zone 'Europe/Madrid') then
    raise exception 'Cierre de J12 inesperado: %', v_deadline;
  end if;
end
$verify$;

commit;

-- Resumen para revisar después de ejecutar (solo lectura):
-- select date_time, opponent, public.attendance_deadline(id) as cierre_convocatoria from public.matches order by date_time;

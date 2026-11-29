-- =====================================================================
-- Ideas para el partido (mejoras 2026-27)
-- Diseño: docs/superpowers/specs/2026-11-29-ideas-partido-design.md
--
-- Qué hace (solo añade cosas; no toca ninguna tabla existente)
--   · Tabla public.match_ideas: una idea por cuenta y partido (1–300 caracteres).
--   · match_ideas_opens_at(partido): se abre el día siguiente al partido anterior
--     a las 09:00 (hora de Madrid), la misma regla que el cambio de jornada del
--     paso 8. Sin partido anterior: null (abierto desde siempre).
--   · match_ideas_open(partido): abierto desde esa hora hasta la hora del partido.
--   · Permisos: todos leen las ideas no quitadas; el autor y el staff ven también
--     las quitadas; cada cuenta solo crea, cambia (el texto) y borra la suya, y
--     solo dentro de plazo. El staff quita o vuelve a mostrar con
--     set_match_idea_hidden(); nadie puede editar la idea de otro.
--
-- Reejecutable. Vuelta atrás: supabase_20261205_ideas_partido_rollback.sql
-- No hace falta copia CSV previa: no cambia ninguna tabla existente.
-- =====================================================================

begin;

create table if not exists public.match_ideas (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references public.profiles(id),
  constraint match_ideas_one_per_user unique (match_id, user_id)
);

comment on table public.match_ideas is
  'Ideas de los jugadores para el siguiente partido. Una por cuenta y partido; el staff puede quitarlas (hidden_at) pero no editarlas.';

-- Hora de apertura: día siguiente al partido anterior a las 09:00 (Madrid).
create or replace function public.match_ideas_opens_at(p_match_id uuid)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select ((((prev.date_time at time zone 'Europe/Madrid')::date) + 1) + time '09:00') at time zone 'Europe/Madrid'
  from public.matches m
  join lateral (
    select p.date_time
    from public.matches p
    where p.date_time < m.date_time
    order by p.date_time desc
    limit 1
  ) prev on true
  where m.id = p_match_id;
$$;

-- Abierto desde la apertura hasta la hora del partido.
create or replace function public.match_ideas_open(p_match_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce((
    select m.date_time is not null
       and now() >= coalesce(public.match_ideas_opens_at(m.id), '-infinity'::timestamptz)
       and now() < m.date_time
    from public.matches m
    where m.id = p_match_id
  ), false);
$$;

-- Hora del último cambio del texto (no cambia al quitar o mostrar).
create or replace function public.match_ideas_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.body is distinct from old.body then
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_match_ideas_touch on public.match_ideas;
create trigger trg_match_ideas_touch
  before update on public.match_ideas
  for each row execute function public.match_ideas_touch();

-- Quitar / volver a mostrar: solo el staff, y sin tocar el texto.
create or replace function public.set_match_idea_hidden(p_idea_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Solo el staff puede quitar ideas' using errcode = '42501';
  end if;
  update public.match_ideas
     set hidden_at = case when p_hidden then now() else null end,
         hidden_by = case when p_hidden then auth.uid() else null end
   where id = p_idea_id;
  if not found then
    raise exception 'Idea no encontrada' using errcode = 'P0002';
  end if;
end;
$$;

-- Permisos de tabla: solo lo necesario (el texto es lo único que se puede cambiar).
revoke all on public.match_ideas from anon, authenticated;
grant select, delete on public.match_ideas to authenticated;
grant insert (match_id, user_id, body) on public.match_ideas to authenticated;
grant update (body) on public.match_ideas to authenticated;
grant all on public.match_ideas to service_role;

revoke execute on function public.match_ideas_opens_at(uuid) from public, anon;
revoke execute on function public.match_ideas_open(uuid) from public, anon;
revoke execute on function public.set_match_idea_hidden(uuid, boolean) from public, anon;
revoke execute on function public.match_ideas_touch() from public, anon, authenticated;
grant execute on function public.match_ideas_opens_at(uuid) to authenticated, service_role;
grant execute on function public.match_ideas_open(uuid) to authenticated, service_role;
grant execute on function public.set_match_idea_hidden(uuid, boolean) to authenticated, service_role;

alter table public.match_ideas enable row level security;

drop policy if exists match_ideas_select on public.match_ideas;
create policy match_ideas_select on public.match_ideas
  for select to authenticated
  using (hidden_at is null or user_id = auth.uid() or public.is_staff());

drop policy if exists match_ideas_insert_own on public.match_ideas;
create policy match_ideas_insert_own on public.match_ideas
  for insert to authenticated
  with check (user_id = auth.uid() and public.match_ideas_open(match_id));

drop policy if exists match_ideas_update_own on public.match_ideas;
create policy match_ideas_update_own on public.match_ideas
  for update to authenticated
  using (user_id = auth.uid() and public.match_ideas_open(match_id))
  with check (user_id = auth.uid() and public.match_ideas_open(match_id));

drop policy if exists match_ideas_delete_own on public.match_ideas;
create policy match_ideas_delete_own on public.match_ideas
  for delete to authenticated
  using (user_id = auth.uid() and public.match_ideas_open(match_id));

-- Comprobaciones: si algo no cuadra, no se guarda nada.
do $$
declare
  v_open timestamptz;
begin
  if to_regclass('public.match_ideas') is null then
    raise exception 'Falta la tabla match_ideas';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'match_ideas') <> 4 then
    raise exception 'match_ideas debería tener 4 políticas';
  end if;
  if to_regprocedure('public.match_ideas_opens_at(uuid)') is null
     or to_regprocedure('public.match_ideas_open(uuid)') is null
     or to_regprocedure('public.set_match_idea_hidden(uuid,boolean)') is null then
    raise exception 'Faltan funciones de match_ideas';
  end if;
  -- Parón de Navidad: el partido del 08/01/2027 se abre el sábado 12/12/2026 a las 09:00.
  select public.match_ideas_opens_at(m.id) into v_open
  from public.matches m
  where (m.date_time at time zone 'Europe/Madrid')::date = date '2027-01-08';
  if v_open is distinct from (timestamp '2026-12-12 09:00' at time zone 'Europe/Madrid') then
    raise exception 'Apertura del 08/01 incorrecta: %', v_open;
  end if;
end $$;

commit;

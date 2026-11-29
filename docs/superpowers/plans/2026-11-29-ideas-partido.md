# Ideas para el partido · plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada jugador escribe durante la semana una idea para el siguiente partido; todo el equipo las lee con el nombre del autor; el tablero se renueva el sábado a las 09:00.

**Architecture:** Tabla nueva `match_ideas` en Supabase con RLS y una función de plazo que replica la regla de jornada del paso 8. En `script.js`, una capa de datos (cargar, guardar, quitar) y un tablero que sustituye a los consejos automáticos en la tarjeta «Plan de partido» de Home y se añade, solo lectura, a la pestaña «Plan táctico» de la ficha del partido.

**Tech Stack:** HTML/CSS/JS sin frameworks (GitHub Pages), Supabase (Postgres + RLS, proyecto `idv`, ref `ogwhtfrmsyneojqtiemp`), pruebas Node con `vm` y `FakeDate` en el scratchpad.

**Spec:** `docs/superpowers/specs/2026-11-29-ideas-partido-design.md`

## Global Constraints

- Texto de 1 a 300 caracteres, contados como en Postgres (`char_length`): en JS, `[...texto.trim()].length`.
- Una idea por cuenta y partido; solo el autor la crea, cambia o borra, y solo dentro de plazo.
- Plazo (hora de Madrid): abre `getMatchSwitchTime(partidoAnterior)` (día siguiente al partido anterior, 09:00); cierra a la hora del partido; sin partido anterior, abierto hasta la hora del partido.
- El staff (`is_staff()`) quita o vuelve a mostrar, nunca edita. Quitar = `hidden_at`/`hidden_by`, sin borrar.
- Migración solo aditiva, reejecutable, con rollback que quita solo lo añadido. Nunca se aplica en producción sin el OK de Porras.
- Si la tabla no existe, la app no falla: la tarjeta vuelve a `renderTacticalInsight(...)`.
- Todo texto de usuario pasa por `escapeHtml`; los saltos de línea se respetan (`white-space: pre-line`).
- Caché del service worker v26 (`service-worker.js` y `?v=26` en `index.html`). Probar a 360 y 414 px. Publicar de lunes a miércoles.

## Review Focus

1. **Borrador perdido al repintar:** Home se repinta sola (vuelta a primer plano, recarga de datos). Lo que el jugador está escribiendo debe seguir en el cuadro. Lo cubre la prueba `borrador sobrevive a un repintado` (tarea 4).
2. **Guardar justo al empezar el partido:** Supabase rechaza el guardado. La app avisa «El partido ya ha empezado: las ideas están cerradas» y no borra el texto del cuadro. Lo cubre la prueba `rechazo por plazo conserva el texto` (tarea 3).
3. **Texto con `<`, emojis o saltos de línea:** se muestra tal cual, sin interpretar HTML. Un emoji cuenta 1. Lo cubre la prueba `escapa HTML y cuenta emojis como Postgres` (tarea 4).
4. **Solo espacios:** cuenta como vacío y borra la idea; no se guarda una idea en blanco. Lo cubre la prueba `solo espacios borra` (tarea 3).
5. **Idea quitada y luego editada por su autor:** sigue quitada. El autor ve «Quitada por el staff» y el resto del equipo no la ve. Lo cubre el caso `U4` del simulacro SQL (tarea 1).

---

### Task 1: Migración SQL, rollback y simulacro

**Files:**
- Create: `supabase_20261205_ideas_partido.sql`
- Create: `supabase_20261205_ideas_partido_rollback.sql`

**Interfaces:**
- Produces:
  - Tabla `public.match_ideas`:
    - `id uuid pk default gen_random_uuid()`;
    - `match_id uuid not null → matches(id) on delete cascade`;
    - `user_id uuid not null → profiles(id) on delete cascade`;
    - `body text not null check (char_length(btrim(body)) between 1 and 300)`;
    - `created_at` y `updated_at timestamptz not null default now()`;
    - `hidden_at timestamptz`, `hidden_by uuid → profiles(id)`;
    - `unique (match_id, user_id)`.
  - `public.match_ideas_opens_at(p_match_id uuid) returns timestamptz`, stable, invoker. Devuelve la fecha local de Madrid del partido anterior + 1 día a las 09:00, en `Europe/Madrid`. Si no hay partido anterior, `null`.
  - `public.match_ideas_open(p_match_id uuid) returns boolean`, stable, invoker:
    `now() >= coalesce(opens_at, '-infinity') and now() < date_time`. Si `date_time` es null, `false`.
  - `public.set_match_idea_hidden(p_idea_id uuid, p_hidden boolean) returns void`, security definer, `set search_path = public`. Si no es `is_staff()`, lanza `42501`. Pone o quita `hidden_at = now()` y `hidden_by = auth.uid()`.
  - Trigger `before update`: `updated_at = now()` cuando cambia `body`.
  - Grants a `authenticated`: `select`, `insert (match_id, user_id, body)`, `update (body)`, `delete`. Nada a `anon`. `execute` de las tres funciones a `authenticated`.
  - Políticas RLS:
    - **select:** `hidden_at is null or user_id = auth.uid() or is_staff()`;
    - **insert** (with check): `user_id = auth.uid() and match_ideas_open(match_id)`;
    - **update** (using y with check): lo mismo;
    - **delete** (using): lo mismo.
  - Bloque de verificación al final: la tabla, las 4 políticas y las 3 funciones existen, y `match_ideas_opens_at` del partido del 08/01/2027 (`77d1d614…`) es el 12/12/2026 09:00 Madrid.

- [ ] **Step 1: Escribir los dos archivos SQL.** La migración va en `begin; … commit;` con `create … if not exists`, `create or replace` y `drop policy if exists` antes de cada `create policy`. El rollback quita, en este orden: el trigger y su función, `set_match_idea_hidden`, `match_ideas_open`, `match_ideas_opens_at` y la tabla. Anota que el rollback borra las ideas escritas y que antes hay que revertir el código.
- [ ] **Step 2: Simulacro en producción con todo deshecho al acabar.** Ejecutar `begin;` + la migración + un bloque `DO` que se hace pasar por usuarios con `set_config('request.jwt.claims', …)` y `set_config('role','authenticated',true)`, y termina con `raise exception` y el registro de casos. Esperado (fecha real de hoy: el partido abierto es el del 04/12, `b1a13c56…`):
  - `U1` porras inserta su idea en el 04/12 → OK.
  - `U2` porras la cambia → OK y `updated_at` sube.
  - `U3` christian (`141221a4…`) cambia la de porras → 0 filas.
  - `U4` Supi (staff) la quita con `set_match_idea_hidden(id,true)` → OK. Después porras la edita → sigue con `hidden_at` puesto. christian hace `select` → 0 filas. porras hace `select` → 1 fila.
  - `U5` christian llama a `set_match_idea_hidden` → `42501`.
  - `U6` porras inserta en el 11/12 (aún no abierto) → rechazado.
  - `U7` porras inserta en el 27/11 (ya jugado) → rechazado.
  - `U8` texto de 301 caracteres → `23514`.
  - `U9` texto solo con espacios → `23514`.
  - `U10` christian borra la suya → OK.
- [ ] **Step 3: Comprobar que no queda nada:** `select to_regclass('public.match_ideas')` → `null`.
- [ ] **Step 4: Commit**

```bash
git add supabase_20261205_ideas_partido.sql supabase_20261205_ideas_partido_rollback.sql
git commit -m "Ideas para el partido: SQL (tabla, plazo, permisos) y rollback"
```

### Task 2: Aplicar el SQL en producción (requiere el OK de Porras)

**Interfaces:**
- Consumes: los archivos de la tarea 1.

- [ ] **Step 1: Pedir el OK a Porras** y esperar un sí explícito. Sin OK, no se continúa.
- [ ] **Step 2: Ejecutar `supabase_20261205_ideas_partido.sql` en el proyecto `ogwhtfrmsyneojqtiemp`.** Esperado: sin error y el bloque de verificación pasa.
- [ ] **Step 3: Comprobar** `select count(*) from match_ideas` → 0, y `select id, match_ideas_opens_at(id) from matches order by date_time`. Guardar la lista para la prueba de la tarea 3.

### Task 3: Plazo y capa de datos en `script.js`

**Files:**
- Modify: `script.js`: estado junto a `staff:` (línea ~23) y las funciones nuevas después de `getActiveMatch` (línea ~2384).
- Test: `<scratchpad>/test-ideas.js` (mismo arnés que `test-car-fallback.js`: `vm`, `FakeDate` y Supabase simulado).

**Interfaces:**
- Consumes: `getMatchSwitchTime(match)`, `getMatches()`, `isUuid`, `isRlsPermissionError(error)`, `escapeHtml`, `ensureStaffProfiles()`.
- Produces:
  - `state.ideas = { matchId: null, rows: null, status: 'idle', drafts: {} }`, con `status` ∈ `'idle'|'loading'|'ready'|'missing'|'error'`.
  - `getIdeasWindow(match) → { opensAt: Date|null, closesAt: Date|null }`
  - `isIdeasOpen(match, now = Date.now()) → boolean`
  - `ideaLength(text) → number` (`[...String(text).trim()].length`)
  - `loadMatchIdeas(matchId) → Promise<void>`: selecciona `id,match_id,user_id,body,created_at,updated_at,hidden_at`, ordenadas por `updated_at` desc. Si la tabla no existe (`42P01` o `PGRST205`), pone `status = 'missing'`.
  - `saveMyIdea(matchId, text) → Promise<boolean>`:
    - vacío o solo espacios → borra la propia;
    - si existe → `update({ body })` por `id`;
    - si no → `insert({ match_id, user_id, body })`;
    - al acabar, recarga.
  - `setIdeaHidden(ideaId, hidden) → Promise<boolean>`: llama a la RPC `set_match_idea_hidden`.
  - `getIdeaAuthor(userId) → { label: string, isCoach: boolean }`: `#dorsal nombre` del jugador vinculado; si no hay, `display_name`; si no, `Jugador`.
  - `getIdeaExamples(matchId) → string[3]`: tres de `IDEA_EXAMPLES` (10 frases), elegidas con `hashString(matchId)`; siempre las mismas para el mismo partido.

- [ ] **Step 1: Escribir las pruebas.**
  - `plazo coincide con Supabase`: los 16 partidos; `getIdeasWindow(m).opensAt` igual a la lista de la tarea 2 (formato Madrid `Sáb dd/mm 09:00:00`). El primero, `null`.
  - `abierto/cerrado`, sobre el partido del 04/12:
    - Sáb 28/11 08:59 → false;
    - Sáb 28/11 09:00 → true;
    - Vie 04/12 22:19:59 → true;
    - Vie 04/12 22:20 → false.
  - `parón de Navidad`: el partido del 08/01 abre el Sáb 12/12 a las 09:00.
  - `tabla ausente`: el simulado devuelve `{ code: 'PGRST205' }` → `state.ideas.status === 'missing'`, sin aviso de error.
  - `insert y update`: la primera vez manda `insert` con `user_id` de la sesión; la segunda, `update` con solo `body`.
  - `solo espacios borra`: `saveMyIdea(id, '   ')` manda `delete` y no `insert`.
  - `rechazo por plazo conserva el texto`: el simulado responde `{ code: '42501' }` → devuelve false; el aviso contiene «El partido ya ha empezado»; `state.ideas.drafts[matchId]` conserva el texto.
  - `ejemplos estables`: `getIdeaExamples(id)` devuelve 3 frases distintas y la misma lista en dos llamadas.
- [ ] **Step 2: Ejecutar** `node test-ideas.js <ruta>/script.js` → FALLO (funciones no definidas).
- [ ] **Step 3: Implementar el estado y las funciones de «Produces».** Avisos:
  - `'Idea guardada'`;
  - `'Idea borrada'`;
  - `'El partido ya ha empezado: las ideas están cerradas'` cuando el error es de RLS;
  - `'No se pudo guardar la idea'` en cualquier otro caso.
- [ ] **Step 4: Ejecutar** las pruebas → `Todo correcto`. Volver a pasar `test-jornada.js`, `test-car-fallback.js`, `test-deadline.js` y `test-staff-roles.js` → todo correcto.
- [ ] **Step 5: Commit** `script.js` con el mensaje «Ideas para el partido: plazo y datos».

### Task 4: Tablero en Home y en la ficha del partido

**Files:**
- Modify: `script.js`:
  - `renderHome()` (líneas ~2576 y ~2634): `#homeTacticalPlan`;
  - `renderMatchModalContent` (rama `tab === 'plan'`, línea ~4940);
  - el gestor de clics delegado.
- Modify: `style.css` (bloque nuevo al final).
- Test: `<scratchpad>/test-ideas.js` (las mismas pruebas, ampliadas).

**Interfaces:**
- Consumes: todo lo de «Produces» de la tarea 3.
- Produces:
  - `renderIdeasBoard(match, { readOnly = false } = {}) → string` (HTML). Si `state.ideas.status === 'missing'`, devuelve `renderTacticalInsight(getFormationForMatch(match.id), { compact: true, title: 'Plan de partido' })`.
  - IDs y acciones: textarea `#ideaInput` (`maxlength` no; el contador `#ideaCount` muestra `N/300`); botón `data-action="idea-save"`; en cada idea, para el staff, `data-action="idea-hide"` / `"idea-show"` con `data-idea-id`.

- [ ] **Step 1: Ampliar las pruebas.**
  - `escapa HTML y cuenta emojis como Postgres`: una idea `<b>hola</b>\n😀` sale como `&lt;b&gt;` con el salto conservado, e `ideaLength('😀')` es 1.
  - `borrador sobrevive a un repintado`: con `state.ideas.drafts[id] = 'texto'`, `renderIdeasBoard(match)` contiene `texto` dentro del textarea.
  - `solo lectura`: con `readOnly: true` no hay textarea ni botón.
  - `cerrado`: después de la hora del partido no hay textarea y sale «Cerrado».
  - `staff ve quitar`: con rol `coach`, cada idea lleva `idea-hide`; con rol `player`, no.
  - `quitada para el autor`: el autor ve su idea con «Quitada por el staff».
- [ ] **Step 2: Ejecutar** → FALLO.
- [ ] **Step 3: Implementar `renderIdeasBoard` y los enganches.**
  - **Cabecera:** «Plan de partido · J{n} vs {rival}».
  - **«Tu idea»:** textarea con `placeholder` = «Ej.: » + el primer ejemplo, y debajo «Ejemplos: «…» · «…»» con los otros dos, solo si el cuadro está vacío. Contador y botón Guardar.
  - **Lista de ideas:** `idea-item` con `#10 dani`, más «· Entrenador» si es coach, y la hora (`formatMadridShort`), con «· editada» si `updated_at > created_at + 1 s`.
  - **Pie:** «N ideas · se puede escribir hasta el {jueves|viernes} a las HH:MM», o «Cerrado: empezó el partido».
  - **Lista vacía:** «Todavía no hay ideas. ¡Sé el primero!».
  - **Borrador:** cada `input` del textarea guarda en `state.ideas.drafts[match.id]` y actualiza el contador. Al guardar con éxito, se borra el borrador.
  - **Home:** al pintar, si `state.ideas.matchId !== match.id`, llamar a `loadMatchIdeas(match.id)` y a `ensureStaffProfiles()`, y repintar la tarjeta al terminar.
  - **Ficha del partido:** en la pestaña «Plan táctico», `renderTacticalInsight(...)` + `renderIdeasBoard(match, { readOnly: true })`, cargando las ideas de ese partido.
- [ ] **Step 4: CSS** (estilo C, dentro de la tarjeta translúcida):
  - `.ideas-board`, `.idea-form`, `#ideaInput` (mínimo 3 líneas, borde dorado 0.45, fondo `rgba(8,8,8,.86)`);
  - `.idea-examples` (12 px, color `--c-text-2`);
  - `.idea-item` (separador `--c-line`, texto con `white-space: pre-line` y `overflow-wrap: anywhere`);
  - `.idea-item.is-hidden` (opacidad .5, etiqueta «Quitada»);
  - botones de 44 px como mínimo.
- [ ] **Step 5: Ejecutar** todas las pruebas de Node → `Todo correcto`.
- [ ] **Step 6: Prueba en el navegador** (local contra producción, cuenta de porras, 360 y 414 px):
  - escribir una idea, guardar, editar y ver «editada»;
  - recargar y seguir viéndola;
  - quitarla y volver a mostrarla como staff;
  - ficha del 04/12, pestaña «Plan táctico»: se ve solo para leer;
  - sin desbordes y sin errores;
  - al acabar, borrar la idea de prueba y comprobar `count(*) = 0`.
- [ ] **Step 7: Commit** `script.js` y `style.css` con el mensaje «Ideas para el partido: tablero en Home y ficha del partido».

### Task 5: Caché v26, documentación y PR

**Files:**
- Modify: `service-worker.js` (`inter-app-cache-v26`, `style.css?v=26`, `script.js?v=26`), `index.html` (`?v=26` en los dos enlaces), `DOSSIER.md` y `README.md`.

- [ ] **Step 1: Subir la caché a v26.**
- [ ] **Step 2: `DOSSIER.md`:**
  - en Pantallas → Home, el tablero «Plan de partido»;
  - en Reglas de la jornada, el plazo de las ideas;
  - en Base de datos, la tabla `match_ideas` y las tres funciones;
  - en Registro de cambios, la fila de este PR.
  - En `README.md`, el archivo SQL en la lista.
- [ ] **Step 3: Comprobar** que los archivos de la caché responden 200 en local y que no hay errores en la consola.
- [ ] **Step 4: Commit, push de `fase-10-ideas-partido` y PR** con el resumen, el simulacro y las pruebas. Recordar que se publica de lunes a miércoles y que el SQL ya estará aplicado (tarea 2) antes de mergear.

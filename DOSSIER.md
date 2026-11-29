# Dossier — App de El Inter de Verdún

Descripción funcional de la app tras el plan por fases del «Prompt maestro» (pasos 1 a 9).
Actualizado el 29/11/2026. **La fuente de verdad es Supabase** (proyecto `idv`); si este
documento y la base de datos no coinciden, manda la base de datos.

## Qué es

- App web móvil (PWA) en HTML, CSS y JavaScript sin frameworks, publicada con GitHub Pages
  desde la rama `main` del repositorio `kingporras/IDVBCN`.
- Supabase guarda cuentas, plantilla, partidos, convocatoria, alineaciones, actas, MVP y cuotas,
  con RLS en todas las tablas.
- Acceso privado: no hay registro público. Cada persona entra con su nombre o email y su contraseña.

## Plantilla 2026-27 (Supabase, 29/11/2026)

| Grupo | Dorsal y nombre |
| --- | --- |
| Entrenadores (2) | #25 Karlos · #26 Supi |
| Porteros (3) | #69 joeliko · #92 Castro · #99 mordillo |
| Jugadores (16) | #2 pomares · #3 Juanito · #4 porras · #5 cuco · #6 Gery · #7 altimira · #10 dani · #11 delrio · #14 Perales · #17 peke · #19 christian · #20 Hink · #23 Didac · #30 malle · #44 edgar · #77 pitbull |
| Bajas (3) | #1 plans · #3 Albert · #23 rony |

- **21 activos, todos con cuenta** (22 cuentas: pitbull tiene una segunda, «Pabs», que se deja así).
- **Bajas:** no salen en Convocatoria, MVP, Alineación, Cuotas ni el cartel, pero su historial
  (goles, asistencias, MVP) se conserva y sigue sumando. Se pueden reactivar.
- El rol de la plantilla va en `players.role` (`coach`, `goalkeeper`, `player`); `players.position`
  es solo la demarcación que se ve en Convocatoria y Club.

## Roles y permisos

El rol de la cuenta va en `profiles.role`.

|  | Admin (porras) | Entrenador (Karlos, Supi) | Jugador |
| --- | --- | --- | --- |
| Su convocatoria, votar MVP, ver todo lo del equipo | Sí | Sí | Sí |
| Staff · Jornada (convocatoria de todos, alineación, cartel) | Sí | Sí | No |
| Staff · Partido (acta y MVP, también publicar) | Sí | Sí | No |
| Staff · Plantilla | Editar | Solo ver | No |
| Staff · Cuotas | Sí | No | No |

- **porras es el admin de la app** y tiene acceso a todo.
- Karlos y Supi son `coach` desde el 29/11 (`supabase_20261204_entrenadores_coach.sql`, aplicado
  después de publicar la v24).
- En Supabase: `is_staff()` (admin o entrenador) protege alineaciones, convocatoria ajena, actas
  y cierres; `is_admin()` / `is_admin_user()` protegen plantilla y cuotas.
- MVP: nadie se vota a sí mismo; los entrenadores votan, pero no se les puede votar; las bajas
  no son votables. Si hay empate, el MVP es compartido.

## Pantallas

- **Home:** «Próximo partido» (o «Partido de la jornada» si ya ha empezado), confirmar asistencia,
  «Actualizar app», resumen de la convocatoria (voy, dudas, no voy, pendientes y en coche),
  jugador destacado, alineación publicada, «Plan de partido» (tablero de ideas), último partido,
  estadísticas y top MVP.
- **Plan de partido (ideas del equipo):** cada cuenta escribe una idea para el partido activo
  (hasta 300 caracteres) y todos leen las de todos, con dorsal, nombre y «Entrenador» si lo es.
  Se puede cambiar o borrar (dejando el cuadro vacío) hasta la hora del partido; si se cambia,
  sale «editada». Con el cuadro vacío salen ejemplos de guía. El staff puede quitar una idea
  fuera de tono (no editarla) y volver a mostrarla; el autor ve que se la han quitado. Las ideas
  de cada partido quedan en su ficha del calendario (pestaña «Plan táctico»), solo para leer.
- **Convocatoria:** Voy / Duda / No voy por partido, agrupado en entrenadores, porteros y
  jugadores; pregunta «¿Vienes en coche?»; hora de cierre visible.
- **Calendario:** partidos y jornadas sin partido, con filtros y ficha de cada partido. La J5
  es descanso del Inter y la J14 sale como «J14 · Suspendida» (la liga no la va a jugar).
- **Club:** estadísticas globales, palmarés, ranking, plantilla, rivales y enlaces a la liga oficial.
- **MVP:** votación del partido (abre por defecto el último jugado) y ranking total.
- **Staff** (solo admin y entrenadores), con su propia ruta por pestaña:
  - Arriba, la lista de tareas de la jornada: Convocatoria cerrada · Alineación publicada ·
    Acta publicada · MVP cerrado. Cada una se marca sola y lleva a su sección.
  - **Jornada** (`#staff/jornada`): partido activo con cuenta atrás, convocatoria por bloques
    (quién falta, quién viene en coche, cambiar la respuesta de un jugador, cerrar o reabrir),
    editor de alineación con **Publicar alineación** y cartel para Instagram.
  - **Partido** (`#staff/partido`): acta (resultado, goles con asistencia, tarjetas; no deja
    publicar si los goles no cuadran), quién la publicó y cuándo, y el MVP (quién ha votado,
    ganador, cerrar ya, reabrir 24 h, volver al cierre automático).
  - **Plantilla** (`#staff/plantilla`): alta, baja, reactivar, nombre, dorsal, rol y cuenta vinculada.
  - **Cuotas** (`#staff/cuotas`): solo admin.
  - Abre en Jornada de lunes a viernes y en Partido el fin de semana. El antiguo `#admin` lleva aquí.

## Reglas de la jornada (siempre en hora de Madrid)

- **Cierre de convocatoria:** el jueves a las 23:59 antes del partido. Después, el jugador ve
  «Convocatoria cerrada» y no puede cambiar su respuesta; el staff sí, y puede cerrarla antes o
  reabrirla. Se comprueba también en Supabase (`attendance_open()`).
- **Coche:** la pregunta solo sale con «Voy»; si alguien pasa a Duda o No voy, la respuesta se
  borra sola (trigger en Supabase). El resumen cuenta cuántos vienen en coche.
- **Partido activo:** el último jugado hasta las 09:00 del día siguiente (el sábado, para los
  partidos de viernes); después, el siguiente. Home, Convocatoria, el editor de alineación y
  Staff · Jornada lo siguen solos mientras nadie elija otro partido a mano. No se borra nada.
- **Alineación:** el staff la publica desde Staff · Jornada en cualquier momento, también el
  mismo viernes antes del partido. Publicar es guardar (queda quién y cuándo). Formaciones:
  1-2-3-1, 1-3-2-1, 1-2-2-2, 1-3-1-2, 1-1-3-2 y 1-2-1-3. Se puede alinear a cualquier activo,
  con aviso si no ha dicho «Voy».
- **MVP:** se vota desde la hora del partido hasta el domingo siguiente a las 23:59. El staff
  puede cerrarla antes, reabrirla 24 h o volver al cierre automático (`mvp_voting_open()`).
- **Lista de tareas de Staff:** sigue al partido jugado hasta su domingo a las 23:59 (por el acta
  y el MVP) y después pasa al siguiente.
- **Ideas para el partido:** el tablero de cada partido se abre el día siguiente al partido
  anterior a las 09:00 (el sábado) y se cierra a la hora del partido. Se comprueba también en
  Supabase (`match_ideas_open()`). No se borra nada: las ideas anteriores se guardan.

## Estilo (C · Vitrina dorada)

Dorado como color principal y rojo solo para el botón principal y los avisos. Bebas Neue para
títulos y números, Manrope para el texto. Botones táctiles de 44 px como mínimo y zonas seguras
del iPhone.

- **Fondo 2026** (`fondo-2026.jpg`): fondo de toda la app sobre `#0C0A0D`, arriba, centrado y al
  ancho de la columna de la app; se desplaza con la página. Lleva el escudo dentro, así que en
  Home y en el inicio de sesión la parte de arriba queda libre para verlo.
- **Escudo 2026** (`escudo-2026.png`, transparente, con dos estrellas): en el inicio de sesión,
  la cabecera, Home, los partidos, Club, el palmarés y el cartel de Instagram. Siempre entero
  (`object-fit: contain`) y sin círculo detrás. Iconos de la app: `icon-192.png` e `icon-512.png`.

## Base de datos (resumen)

- **Tablas:** `players`, `profiles`, `matches`, `attendance`, `lineups`, `match_events`,
  `match_reports`, `mvp_votes`, `match_ideas`, `payment_settings`, `player_payments`, `club_honours`.
  Se conservan sin uso `inter_tv_assets`, `player_media` y `ai_generated_content`
  (Inter TV e Inter AI se retiraron de la app).
- **Columnas añadidas en el plan:** `players.role`; `matches.attendance_closes_at`,
  `lineup_formation`, `lineup_published_at`, `lineup_published_by`, `mvp_closes_at`;
  `attendance.comes_by_car`.
- **Funciones:** `is_staff`, `is_admin`, `is_admin_user`, `attendance_deadline`,
  `attendance_open`, `set_attendance_closes_at`, `save_lineup`, `save_match_acta`,
  `mvp_vote_target_allowed`, `mvp_voting_deadline`, `mvp_voting_open`, `set_mvp_closes_at`,
  `match_ideas_opens_at`, `match_ideas_open`, `set_match_idea_hidden`.

## Cómo se publica

1. Rama nueva desde `main` y pull request; nunca push directo a `main`.
2. Cada cambio de HTML, CSS o JS sube la versión de caché (`service-worker.js` y los `?v=` de
   `index.html`; ahora **v26**). Los móviles se actualizan con «Actualizar app».
3. Cada cambio en Supabase va en `supabase_AAAAMMDD_tema.sql` (reejecutable), con su
   `_rollback.sql` y copia CSV previa de las tablas afectadas en `IDVBCN-backups/`. Primero el
   SQL (solo añade cosas) y después el código.
4. Ventana de publicación: de lunes a miércoles (nunca jueves, viernes ni fin de semana).
5. Prueba rápida tras publicar (5 minutos, en un móvil): entrar como jugador → confirmar
   asistencia → ver la alineación → votar el MVP → entrar como staff → abrir el acta y la
   alineación → pulsar «Actualizar app». Si algo falla, se revierte antes de investigar.
6. Vuelta atrás: revertir el pull request y subir la versión de caché; para el SQL, su rollback.
7. Las pruebas en local escriben en la base de datos real: se hacen con un partido futuro y se
   deja todo como estaba.

## Registro de cambios (prompt maestro)

| Paso | Pull request | Qué cambió |
| --- | --- | --- |
| 1 · Plantilla y roles | kingporras/IDVBCN#43 | `players.role`, altas y bajas sin perder historial |
| 2 · Actas y calendario | kingporras/IDVBCN#44 | Actas J8–J11 publicadas, jornadas y descansos, enlaces a la liga |
| 3 · MVP sin autovoto | kingporras/IDVBCN#45 | Autovoto bloqueado en la app y en Supabase; entrenadores no votables; recuento único |
| 4 · Campo táctico | kingporras/IDVBCN#46 | 6 formaciones bien alineadas, guardado atómico (`save_lineup`) y formación guardada |
| 5a · Quitar Inter TV/AI | kingporras/IDVBCN#47 | Fuera de la app; sus tablas se conservan |
| 5b · Permisos de staff | kingporras/IDVBCN#48 | `is_staff()`, cierre de convocatoria, autoría de alineación, cierre del MVP |
| 5c + 6 · Staff y estilo C | kingporras/IDVBCN#49 | Pantalla Staff de 4 pestañas y estilo C, primero solo con `?beta=1` |
| 7 + 8 · Coche y jornada | kingporras/IDVBCN#50 | «¿Vienes en coche?», partido activo automático y ventana del MVP |
| Puesta en marcha + 9 · Limpieza | kingporras/IDVBCN#51 | Staff y estilo C para todos, Admin antiguo retirado, Karlos y Supi a `coach`, `data.json` fuera de la caché, este dossier |
| Diseño 2026 + decisiones del club | kingporras/IDVBCN#52 | Fondo y escudo 2026, Home y barra como la referencia, iconos de la app, J14 suspendida |
| Ideas para el partido | rama `fase-10-ideas-partido` | Tablero semanal de ideas del equipo en «Plan de partido» (tabla `match_ideas`) |

## Notas

- `data.json` sigue en el repositorio con datos antiguos, pero la app no lo usa ni lo guarda en caché.

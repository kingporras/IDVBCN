# EL INTER DE VERDUN - App móvil web

SPA en **HTML + CSS + JavaScript**, sin React, sin Vite y sin framework. Está preparada para GitHub Pages y usa Supabase para autenticación, jugadores, partidos, convocatoria, MVP, alineaciones, actas y estadísticas.

## Ejecutar en local

```bash
python -m http.server 4173
```

(o cualquier servidor estático, por ejemplo `npx http-server -p 4173`). Abrir: `http://localhost:4173`

Ojo: en local la app usa la base de datos real. Las pruebas de escritura se hacen con un partido
futuro y se deja todo como estaba.

La descripción funcional de la app (plantilla, roles, pantallas y reglas de la jornada) está en
[`DOSSIER.md`](DOSSIER.md).

## Publicar en GitHub Pages

1. Subir cambios a la rama principal del repositorio.
2. En GitHub: **Settings -> Pages**.
3. Seleccionar **Deploy from a branch**.
4. Elegir rama `main` y carpeta `/ (root)`.
5. Guardar y esperar el despliegue.

## Supabase

La app usa la clave pública del frontend y nunca debe incluir `service_role` ni secretos en `script.js`.

El acceso es privado: los usuarios se gestionan desde Supabase Auth/perfiles y la app no muestra registro público ni botón de crear cuenta.

SQL existente:
- `supabase_acta_admin_schema.sql`: acta/resultados y RPC admin.
- `supabase_backfill_match_results_2026.sql`: resultados históricos.
- `supabase_platform_modules_schema.sql`: pagos/cuotas, Inter TV persistente, medios de jugador, contenido IA y palmarés.

Para activar los módulos nuevos de plataforma, pega **todo** `supabase_platform_modules_schema.sql` en el SQL Editor de Supabase y ejecútalo una sola vez. Es idempotente y usa RLS:
- Pagos: solo admin puede leer/escribir.
- Palmarés: jugadores autenticados pueden leer; solo admin escribe.

Inter TV e Inter AI se retiraron de la app (paso 5 del prompt maestro, D6). Sus tablas (`inter_tv_assets`, `player_media` y la de contenido IA) se conservan en Supabase, pero la app ya no las lee ni las escribe.

Cambios del prompt maestro (cada uno con su `_rollback.sql`, que solo quita lo que añadió):
- `supabase_20261130_plantilla_roles.sql`: `players.role` y bajas sin perder historial.
- `supabase_20261130_actas_calendario.sql`: datos de actas y calendario.
- `supabase_20261130_mvp_sin_autovoto.sql`: sin autovoto y entrenadores no votables.
- `supabase_20261201_campo_tactico.sql`: `matches.lineup_formation` y `save_lineup()`.
- `supabase_20261202_staff_permisos.sql`: `is_staff()`, cierre de convocatoria, autoría de alineación y cierre del MVP.
- `supabase_20261203_transporte_jornada.sql`: `attendance.comes_by_car` y ventana del MVP hasta el domingo 23:59.
- `supabase_20261204_entrenadores_coach.sql`: Karlos y Supi pasan a `coach` (después de publicar la v24).
- `supabase_20261205_ideas_partido.sql`: tabla `match_ideas` (ideas del equipo para cada partido), plazo y permisos.

## Publicar un cambio

Rama nueva y pull request (nunca push directo a `main`), subir la versión de caché en
`service-worker.js` y en los `?v=` de `index.html`, y publicar de lunes a miércoles. Primero el
SQL (solo añade cosas) y después el código. Vuelta atrás: revertir el pull request y subir la caché.

## Smoke test recomendado (5 minutos, en un móvil real)

- Login jugador → Convocatoria: Voy (y «¿Vienes en coche?»), Duda y No voy.
- Home: partido, «Actualizar app», resumen de la convocatoria, alineación publicada, último partido.
- Calendario: filtros y ficha de partido.
- Club: estadísticas, palmarés, ranking, plantilla, rivales y enlaces oficiales.
- MVP: votar y ver el ranking.
- Login staff → Staff: Jornada (convocatoria, publicar alineación, cartel PNG), Partido (acta y MVP), Plantilla y, como admin, Cuotas.
- Recargar la app con el service worker activo.

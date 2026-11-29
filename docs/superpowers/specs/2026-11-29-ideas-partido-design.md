# Ideas para el partido · diseño corto

Estado: pendiente de aprobación de Porras · 29/11/2026

## Para qué

Durante la semana, cada jugador escribe cómo plantearía el siguiente partido. Todo el equipo lee
las ideas de todos, cada una con el nombre de quien la ha escrito y tal cual la ha puesto. El sábado
por la mañana empieza un tablero nuevo para el siguiente partido.

- **Objetivo:** que el equipo comparta ideas de juego antes de cada partido, de forma sencilla.
- **No es:** un chat, un foro con respuestas ni una votación. Tampoco sustituye a la alineación ni
  al plan que decida el staff.
- **Fracaso aunque funcione:** que alguien pueda escribir o cambiar la idea de otro, que el tablero
  se llene de mensajes, o que la app deje de funcionar si se deshace el cambio.

## Decidido por Porras

- **Quién lee:** todo el equipo ve todas las ideas.
- **Quién escribe:** cada uno solo la suya. Se ve su nombre y el texto exactamente como lo puso;
  nadie más puede editarlo.
- **Hasta cuándo:** se puede escribir hasta la hora del partido.
- **Cuándo se renueva:** el sábado por la mañana empieza el tablero del siguiente partido. Las
  ideas de los partidos anteriores no se borran.
- **Ejemplos de guía:** mientras el cuadro de un jugador está vacío, salen ejemplos de ideas.

## Enfoques considerados

1. **Tabla nueva solo para las ideas (elegido).** Una fila por jugador y partido, con permisos
   propios. Supabase comprueba quién escribe y en qué plazo.
2. **Guardarla junto a la respuesta de la convocatoria.** Descartado: esa respuesta se bloquea el
   jueves a las 23:59, y las ideas se pueden cambiar hasta el partido.
3. **Guardar todas las ideas juntas en el partido.** Descartado: Supabase no podría impedir que
   alguien tocara la idea de otro.

## Cómo funciona (propuestas de Claude, aceptadas salvo que Porras diga otra cosa)

- **Una idea por jugador y partido**, de 1 a 300 caracteres. Se puede cambiar o borrar mientras esté
  abierto; si se cambia, se ve la hora del último cambio («editada»). Dejar el cuadro vacío y
  guardar la borra.
- **Escriben** todos los que tienen cuenta, entrenadores incluidos (con la etiqueta «Entrenador»).
  Da igual que hayan dicho Voy, Duda o No voy.
- **Plazo**, siempre en hora de Madrid, con la misma regla que el cambio de jornada del paso 8:
  - se abre el día siguiente al partido anterior a las 09:00 (el sábado, si se jugó el viernes);
  - se cierra a la hora del partido;
  - si no hay partido anterior, está abierto hasta la hora del partido.
  Supabase lo comprueba también, así que nadie puede escribir fuera de plazo aunque tenga la app
  sin actualizar.
- **El staff puede quitar una idea fuera de tono, pero no editarla.** Quitar la oculta para el
  equipo sin borrarla: el staff la ve marcada como «Quitada» y puede volver a mostrarla. El autor
  ve que se la han quitado.
- **Dónde se ve:**
  - **Home**, en la tarjeta «Plan de partido» del partido activo: arriba «Tu idea» (cuadro, contador
    0/300 y botón Guardar), debajo las ideas de todos, de la más reciente a la más antigua, y al
    final «N ideas · se puede escribir hasta el viernes a las 22:20» (o «Cerrado» tras el pitido).
    Los consejos automáticos de la formación salen de Home; siguen en el editor de alineación y en
    la ficha del partido.
  - **Calendario**, en la ficha de cada partido, pestaña «Plan táctico»: las ideas de ese partido,
    solo para leer.
- **Nombre que sale:** dorsal y nombre del jugador vinculado a la cuenta («#10 dani»). Si una cuenta
  no tiene jugador, el nombre de la cuenta. Las dos cuentas de pitbull (la de Pabs incluida) cuentan
  como cuentas distintas.
- **Ejemplos de guía:** una lista fija de unos diez ejemplos. En cada partido se eligen tres, siempre
  los mismos para ese partido, y uno va dentro del cuadro vacío.
- **Si se deshace el SQL**, la app no falla: la tarjeta vuelve a mostrar los consejos automáticos.

## Supabase (solo añade cosas)

- **Tabla `match_ideas`:** id, partido, cuenta del autor, texto (1–300), creada, editada,
  quitada (fecha y quién la quitó). Una sola fila por cuenta y partido.
- **Función de plazo `match_ideas_open(partido)`,** con la misma regla que la app.
- **Permisos:**
  - leer: cualquier cuenta las no quitadas; el autor y el staff, también las quitadas;
  - crear, cambiar y borrar: solo la propia y dentro de plazo (el texto y nada más);
  - quitar y volver a mostrar: solo el staff, mediante una función.
- **Archivos:** `supabase_AAAAMMDD_ideas_partido.sql`, reejecutable, con su vuelta atrás que borra
  solo la tabla nueva y su función. No cambia ninguna tabla existente, así que no hace falta copia
  CSV previa.

## Lo que queda para el plan

- Nombres finales de las funciones, los textos exactos y el estilo dentro del diseño 2026.
- Pruebas:
  - **Node:** el plazo de la app comparado con el de Supabase en los partidos reales (incluido el
    parón de Navidad: el tablero del 08/01 se abre el 12/12 a las 09:00 y se cierra el 08/01).
  - **Simulacro SQL deshecho al acabar:**
    - escribir la propia dentro de plazo: sí;
    - tocar la de otro, escribir fuera de plazo o quitar una siendo jugador: no;
    - quitar y volver a mostrar siendo staff: sí.
  - **Móvil:** a 360 y 414 px, con la idea de prueba borrada al acabar.
- Publicación: rama, PR, caché v26, de lunes a miércoles, y primero el SQL y después el código.

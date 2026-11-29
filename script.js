const SUPABASE_URL = 'https://ogwhtfrmsyneojqtiemp.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Bbt2M-26ya-1CE4DqZDgFg_wf7Gc6gq';
const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const AUTH_EMAIL_DOMAIN = '@gmail.com';

// ===== Estilo C (D16 · Vitrina dorada) y pantalla Staff: para todos desde la puesta en marcha =====
// La clase theme-c, el color de la barra y las zonas seguras (M1) van en index.html.
// Aquí solo se cargan las fuentes sin bloquear la carga y se borra la marca de la beta.
function loadBrandFonts() {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Manrope:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(fonts);
  document.documentElement.classList.add('theme-c');
  try { localStorage.removeItem('IDV_BETA'); } catch { /* sin almacenamiento: nada que limpiar */ }
}
loadBrandFonts();

const state = {
  data: null,
  session: null,
  // Ideas para el partido: las del partido cargado y lo que cada uno lleva escrito sin guardar.
  ideas: { matchId: null, rows: null, status: 'idle', drafts: {} },
  // Pantalla Staff
  staff: {
    jornadaMatchId: null,
    mvpMatchId: null,
    expandedPlayerId: null,
    editingPlayerId: null,
    profiles: null,
    profilesLoading: false,
    reports: {},
    mvpVoters: {}
  },
  profile: null,
  profileStatus: 'loading',
  profileFetchErrorMessage: '',
  pendingMatches: [],
  actaEditor: {
    selectedMatchId: null,
    resultHome: '',
    resultAway: '',
    goalRows: [],
    cardRows: [],
    schemaStatus: 'unknown',
    loadedMatchId: null
  },
  selectedMatchId: null,
  // Paso 8: mientras sea true, Convocatoria sigue sola al partido activo (D5).
  // Pasa a false cuando alguien elige otro partido a mano.
  selectedMatchAuto: true,
  convocatoria: {
    matchId: null,
    attendanceByUserId: {},
    carByUserId: {},
    // false si Supabase aún no tiene attendance.comes_by_car (la app sigue sin la pregunta).
    carColumn: true,
    profileIdByPlayerId: {},
    lastSaveResult: '-'
  },
  mvp: {
    selectedMatchId: null,
    selectedMatchAuto: true,
    votesByPlayerForSelected: {},
    votesByMatch: {},
    globalTotals: {},
    userVotesByMatch: {},
    lastVotePayload: '-'
  },
  teamStats: {
    tab: 'goals',
    attendanceStatus: 'idle',
    attendanceByPlayerId: null
  },
  homeAttendanceSummary: {
    matchId: null,
    status: 'idle',
    counts: null
  },
  calendarFilter: 'all',
  clubMessageSeed: Date.now(),
  matchEventsByMatch: {},
  officialLeagueTab: 'standings',
  matchModal: {
    matchId: null,
    tab: 'resumen'
  },
  payments: {
    status: 'idle',
    settings: null,
    rows: [],
    error: ''
  },
  lineupsByMatch: {},
  lineupEditor: {
    selectedMatchId: null,
    selectedMatchAuto: true,
    formation: '1-2-3-1',
    selectedSlot: 'GK',
    assignments: {},
    originalAssignments: {},
    isDirty: false
  }
};

const MATCH_RESULT_COLS = { home: 'result_home', away: 'result_away' };
const AUTO_REFRESH_COOLDOWN_MS = 45 * 1000;
// Liga oficial 2026-27: Apúntamelo, grupo 4413 (Divendres 1a Lliga) y equipo 31619.
const OFFICIAL_LINKS = {
  instagram: 'https://instagram.com/interdeverdunbcn',
  standings: 'https://apuntamelo.com/clasificacion-grupo/4413',
  calendar: 'https://apuntamelo.com/partidos-grupo/4413',
  team: 'https://apuntamelo.com/equipo/31619',
  club: 'https://apuntamelo.com/equipo/31619'
};

// Jornadas de la liga 2026-27 (18 jornadas, 9 equipos). El Inter descansa en J5 y J14.
// Cada partido toma su jornada por fecha (±3 días); no se guarda en Supabase.
// J14 está suspendida (la liga no la va a jugar): se muestra como «J14 · Suspendida».
// Su fecha solo sirve para ordenarla entre J13 (11/12) y J15 (08/01).
const LEAGUE_ROUNDS = [
  { round: 1, date: '2026-09-18' },
  { round: 2, date: '2026-09-25' },
  { round: 3, date: '2026-10-02' },
  { round: 4, date: '2026-10-09' },
  { round: 5, date: '2026-10-16', rest: true },
  { round: 6, date: '2026-10-23' },
  { round: 7, date: '2026-10-30' },
  { round: 8, date: '2026-11-06' },
  { round: 9, date: '2026-11-13' },
  { round: 10, date: '2026-11-20' },
  { round: 11, date: '2026-11-27' },
  { round: 12, date: '2026-12-04' },
  { round: 13, date: '2026-12-11' },
  { round: 14, date: '2026-12-18', rest: true, suspended: true },
  { round: 15, date: '2027-01-08' },
  { round: 16, date: '2027-01-15' },
  { round: 17, date: '2027-01-22' },
  { round: 18, date: '2027-01-29' }
];
const ROUND_MATCH_WINDOW_MS = 3.5 * 24 * 60 * 60 * 1000;

function roundDateMs(entry) {
  return new Date(`${entry.date}T12:00:00Z`).getTime();
}

function getMatchRound(match) {
  const time = new Date(match?.date || '').getTime();
  if (!Number.isFinite(time)) return null;
  const entry = LEAGUE_ROUNDS.find((item) => !item.rest && Math.abs(roundDateMs(item) - time) <= ROUND_MATCH_WINDOW_MS);
  return entry ? entry.round : null;
}

function getRestRounds() {
  return LEAGUE_ROUNDS.filter((item) => item.rest);
}
const CLUB_MESSAGES = [
  'Juntos somos más fuertes.',
  'Presión, intensidad y cabeza.',
  'Defender juntos, atacar con calma.',
  'Cada balón dividido es nuestro.',
  'Hoy toca correr por el de al lado.',
  'Equipo corto, líneas juntas y confianza.',
  'Primero competir, luego jugar.',
  'El escudo se defiende desde el primer minuto.'
];

const CLUB_HONOURS = [
  {
    title: 'Subcampeón',
    competition: 'Liga de Fútbol 7 Canyelles',
    season: '2023-2024',
    type: 'runner_up',
    description: 'La temporada donde el Inter empezó a mirar de frente a la liga.'
  },
  {
    title: 'Campeón de Invierno',
    competition: 'Liga de Fútbol 7 Canyelles',
    season: '2024-2025',
    type: 'champion_winter',
    description: 'Primer golpe serio sobre la mesa: regularidad, bloque y resultados.'
  },
  {
    title: 'Campeón de Verano',
    competition: 'Liga de Fútbol 7 Canyelles',
    season: '2024-2025',
    type: 'champion_summer',
    description: 'Segundo título del curso para cerrar una temporada histórica.'
  },
  {
    title: 'Bicampeón Canyelles',
    competition: 'Insignia del club',
    season: '2024-2025',
    type: 'bicampeon',
    description: 'Invierno y verano en la misma temporada. De competir a dominar Canyelles.'
  }
];

const PAYMENT_SEASON = '2025-2026';
const DEFAULT_PAYMENT_SETTINGS = {
  season: PAYMENT_SEASON,
  total_amount: 25,
  payment_mode: 'single',
  first_payment_amount: 25,
  second_payment_amount: 0,
  first_due_date: '',
  second_due_date: ''
};
let lastAutoRefreshAt = 0;
let refreshInFlight = false;

function getMatchResultTuple(match) {
  if (!match) return [null, null];
  const home = match[MATCH_RESULT_COLS.home];
  const away = match[MATCH_RESULT_COLS.away];
  if (home == null || away == null) return [null, null];
  return [Number(home), Number(away)];
}

function formatMatchResult(match) {
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  if (homeGoals == null || awayGoals == null) return '-';
  return `${homeGoals}-${awayGoals}`;
}

// Formaciones F7. Las posiciones NO se escriben a mano: se calculan con
// getFormationLayout() para que cada línea quede recta y sin solapes.
const FORMATIONS = {
  '1-2-3-1': {
    slots: ['GK', 'D1', 'D2', 'M1', 'M2', 'M3', 'F1'],
    label: '1-2-3-1',
    summary: 'Sistema equilibrado con tres medios para abrir campo y un punta de referencia.'
  },
  '1-3-2-1': {
    slots: ['GK', 'D1', 'D2', 'D3', 'M1', 'M2', 'F1'],
    label: '1-3-2-1',
    summary: 'Estructura sólida para salir con calma desde atrás y proteger el centro.'
  },
  '1-2-2-2': {
    slots: ['GK', 'D1', 'D2', 'M1', 'M2', 'F1', 'F2'],
    label: '1-2-2-2',
    summary: 'Doble punta para presionar arriba y atacar con apoyos cercanos.'
  },
  '1-3-1-2': {
    slots: ['GK', 'D1', 'D2', 'D3', 'M1', 'F1', 'F2'],
    label: '1-3-1-2',
    summary: 'Tres atrás, un medio responsable y dos puntas para alternar apoyo y ruptura.'
  },
  '1-1-3-2': {
    slots: ['GK', 'D1', 'M1', 'M2', 'M3', 'F1', 'F2'],
    label: '1-1-3-2',
    summary: 'Muy ofensiva: un cierre, tres medios y dos puntas para dominar campo rival.'
  },
  '1-2-1-3': {
    slots: ['GK', 'D1', 'D2', 'M1', 'F1', 'F2', 'F3'],
    label: '1-2-1-3',
    summary: 'Plan agresivo con tres arriba para remontar, apretar o castigar defensas lentas.'
  }
};

// Altura de cada línea (% desde arriba) y reparto horizontal según cuántos jugadores hay.
const FORMATION_LINE_Y = { GK: 90, D: 70, M: 47, F: 22 };
const FORMATION_LINE_X = { 1: [50], 2: [30, 70], 3: [20, 50, 80] };

function getFormationLayout(formation) {
  const config = FORMATIONS[formation] || FORMATIONS['1-2-3-1'];
  const byLine = {};
  config.slots.forEach((slot) => {
    const line = getSlotRole(slot);
    if (!byLine[line]) byLine[line] = [];
    byLine[line].push(slot);
  });
  const layout = {};
  Object.entries(byLine).forEach(([line, slots]) => {
    const xs = FORMATION_LINE_X[slots.length] || slots.map((_, i) => ((i + 1) * 100) / (slots.length + 1));
    slots.forEach((slot, i) => { layout[slot] = { x: xs[i], y: FORMATION_LINE_Y[line] ?? 50 }; });
  });
  return layout;
}

const FORMATION_TACTICS = {
  default: {
    label: 'Plan general',
    summary: 'Sin alineación publicada todavía. Mantener el equipo junto y decidir rápido con balón.',
    tips: [
      'Cerrar por dentro primero y obligar al rival a jugar por fuera.',
      'Primer pase seguro tras robo: si no hay ventaja, reiniciar.',
      'Hablar mucho en cambios de marca y coberturas.'
    ],
    strengths: ['Orden', 'Comunicación', 'Transiciones simples'],
    risks: ['Partirse en dos', 'Perder marcas en segunda jugada']
  },
  '1-2-3-1': {
    label: 'Equilibrio y amplitud',
    summary: 'Tres medios para ocupar todo el ancho y un punta fijando centrales.',
    tips: [
      'Abrir campo con los medios exteriores y buscar al punta rápido.',
      'Los dos defensas deben escalonarse para evitar contras.',
      'El medio centro debe dar siempre una línea de pase.'
    ],
    strengths: ['Amplitud', 'Pase interior', 'Llegada desde segunda línea'],
    risks: ['Espalda de los medios', 'Defensas expuestos si se pierde por dentro']
  },
  '1-3-2-1': {
    label: 'Salida limpia',
    summary: 'Tres atrás para proteger mejor y progresar con paciencia.',
    tips: [
      'Salir con calma desde tres atrás y no partir el equipo.',
      'Los dos medios deben ofrecerse entre líneas.',
      'Cuando perdamos balón, cerrar por dentro primero.'
    ],
    strengths: ['Seguridad atrás', 'Coberturas', 'Control de ritmo'],
    risks: ['Punta aislado', 'Poca amplitud si los defensas no suben']
  },
  '1-2-2-2': {
    label: 'Presión con doble punta',
    summary: 'Dos puntas para incomodar salida rival y atacar con más presencia en área.',
    tips: [
      'Dos puntas arriba para presionar salida rival.',
      'Los dos medios deben guardar equilibrio y no irse los dos a la vez.',
      'Buscar paredes rápidas por dentro.'
    ],
    strengths: ['Presión alta', 'Remate', 'Apoyos cercanos'],
    risks: ['Bandas libres', 'Medios superados si saltan a la vez']
  },
  '1-3-1-2': {
    label: 'Bloque y dos referencias',
    summary: 'Tres defensas, un medio clave y dos puntas alternando apoyo y ruptura.',
    tips: [
      'Bloque sólido atrás, un medio con mucha responsabilidad.',
      'Los puntas deben alternar apoyo y ruptura.',
      'No perder el centro: el medio debe estar siempre bien perfilado.'
    ],
    strengths: ['Centro protegido', 'Dos amenazas arriba', 'Coberturas'],
    risks: ['Medio solo', 'Ataques previsibles si no se abren apoyos']
  },
  '1-1-3-2': {
    label: 'Dominio ofensivo',
    summary: 'Mucho peso en campo rival, ideal para presionar y atacar tras robo.',
    tips: [
      'El cierre no debe dividirse: manda y temporiza.',
      'Los tres medios tienen que alternar amplitud y apoyo interior.',
      'Tras pérdida, falta táctica o repliegue inmediato.'
    ],
    strengths: ['Superioridad arriba', 'Segundas jugadas', 'Presión'],
    risks: ['Espalda del cierre', 'Contras si los medios no vuelven']
  },
  '1-2-1-3': {
    label: 'Ataque total',
    summary: 'Tres atacantes para estirar al rival; útil si toca remontar o apretar.',
    tips: [
      'El medio debe girar rápido el juego y no conducir de más.',
      'Los tres puntas deben ocupar carriles distintos.',
      'Si perdemos balón, el punta central tapa pase interior.'
    ],
    strengths: ['Amenaza constante', 'Amplitud alta', 'Mucho remate'],
    risks: ['Equipo largo', 'Defensas en igualdad si no hay presión']
  }
};

const $ = (id) => document.getElementById(id);

// Rol en la plantilla (players.role). Si falta o no es válido, se trata como jugador.
const SQUAD_ROLES = ['coach', 'goalkeeper', 'player'];
const SQUAD_ROLE_LABELS = { coach: 'Entrenador', goalkeeper: 'Portero', player: 'Jugador' };

function normalizeSquadRole(value) {
  const role = String(value || '').trim().toLowerCase();
  return SQUAD_ROLES.includes(role) ? role : 'player';
}

function mapPlayerRow(row) {
  const stats = row.stats || {};
  return {
    id: String(row.id),
    name: row.name || row.display_name || 'Jugador',
    position: row.position || 'N/D',
    dorsal: Number(row.number ?? row.dorsal ?? 0),
    // players.active (false = de baja). Sin columna todavía: todos activos.
    active: row.active !== false,
    role: normalizeSquadRole(row.role),
    stats: {
      goles: Number(row.goles ?? row.goals ?? stats.goles ?? stats.goals ?? 0),
      asistencias: Number(row.asistencias ?? row.assists ?? stats.asistencias ?? stats.assists ?? 0),
      amarillas: Number(row.amarillas ?? row.yellow_cards ?? row.yc ?? stats.amarillas ?? stats.yellow_cards ?? stats.yc ?? 0),
      rojas: Number(row.rojas ?? row.red_cards ?? row.rc ?? stats.rojas ?? stats.red_cards ?? stats.rc ?? 0),
      mvps: Number(row.mvps ?? stats.mvps ?? 0)
    }
  };
}

function mapMatchRow(row) {
  const result = row[MATCH_RESULT_COLS.home] == null || row[MATCH_RESULT_COLS.away] == null
    ? '-'
    : `${row[MATCH_RESULT_COLS.home]}-${row[MATCH_RESULT_COLS.away]}`;
  return {
    id: String(row.id),
    date: row.date_time || row.date,
    rival: row.rival || row.opponent || 'Rival',
    home: row.home ?? row.is_home ?? true,
    venue: row.venue || 'Velòdrom F7',
    // matches.lineup_formation (paso 4). Sin columna o sin valor: null.
    lineupFormation: row.lineup_formation || null,
    // Paso 5b: cierres y autoría (columnas nuevas; sin ellas, null).
    attendanceClosesAt: row.attendance_closes_at || null,
    lineupPublishedAt: row.lineup_published_at || null,
    lineupPublishedBy: row.lineup_published_by || null,
    mvpClosesAt: row.mvp_closes_at || null,
    result,
    [MATCH_RESULT_COLS.home]: row[MATCH_RESULT_COLS.home],
    [MATCH_RESULT_COLS.away]: row[MATCH_RESULT_COLS.away]
  };
}

function normalizeAttendanceStatus(status) {
  const value = String(status || '').toLowerCase();
  if (value === 'yes') return 'yes';
  if (value === 'maybe') return 'maybe';
  if (value === 'no') return 'no';
  if (value === 'pending') return 'pending';
  return 'pending';
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function getConvocatoriaStatusForPlayer(playerId) {
  const userId = state.convocatoria.profileIdByPlayerId[playerId];
  if (!userId) return 'pending';
  return normalizeAttendanceStatus(state.convocatoria.attendanceByUserId[userId]);
}

// «¿Vienes en coche?» (paso 7): true / false, o null si no ha respondido o no va.
function getConvocatoriaCarForPlayer(playerId) {
  if (getConvocatoriaStatusForPlayer(playerId) !== 'yes') return null;
  const userId = state.convocatoria.profileIdByPlayerId[playerId];
  const value = state.convocatoria.carByUserId[userId];
  return typeof value === 'boolean' ? value : null;
}

// Cuántos van en coche: todos los que dicen «Voy», entrenadores incluidos.
function countConvocatoriaCars(players) {
  return players.filter((p) => getConvocatoriaCarForPlayer(p.id) === true).length;
}

// Error de Supabase por columna que no existe (p. ej. si se deshace el SQL del paso 7).
function isMissingColumnError(error) {
  const text = `${error?.code || ''} ${error?.message || ''}`;
  return error?.code === '42703' || error?.code === 'PGRST204' || /comes_by_car/.test(text);
}

// Lee la convocatoria de un partido con la columna del coche y, si no existe, sin ella.
async function fetchAttendanceRows(matchId) {
  if (state.convocatoria.carColumn) {
    const res = await supabaseClient.from('attendance').select('user_id,status,comes_by_car').eq('match_id', matchId);
    if (!res.error || !isMissingColumnError(res.error)) return res;
    console.warn('[attendance] sin columna comes_by_car: la pregunta del coche no se muestra', res.error);
    state.convocatoria.carColumn = false;
  }
  return supabaseClient.from('attendance').select('user_id,status').eq('match_id', matchId);
}

// Miembros de la convocatoria cargada: activos y con cuenta vinculada.
function getConvocatoriaMembers(players = getActivePlayers()) {
  return players.filter((p) => isPlayerActive(p) && Boolean(state.convocatoria.profileIdByPlayerId[p.id]));
}

function countConvocatoriaStatuses(players) {
  const counts = { yes: 0, maybe: 0, no: 0, pending: 0 };
  players.forEach((player) => {
    const status = getConvocatoriaStatusForPlayer(player.id);
    counts[status] = (counts[status] || 0) + 1;
  });
  return counts;
}

async function loadConvocatoriaData(matchId) {
  state.convocatoria.matchId = matchId;
  state.convocatoria.attendanceByUserId = {};
  state.convocatoria.carByUserId = {};
  state.convocatoria.profileIdByPlayerId = {};

  if (!supabaseClient || !matchId) return;

  if (!isUuid(matchId)) {
    const error = { message: 'matchId no es UUID de Supabase', code: 'BAD_MATCH_ID', matchId };
    console.error('[attendance] load error', error);
    state.convocatoria.lastSaveResult = JSON.stringify({ ok: false, ...error });
    return;
  }

  const { data: profiles, error: profilesError } = await supabaseClient
    .from('profiles')
    .select('id, display_name, role, player_id');

  // Un jugador puede tener más de una cuenta vinculada: se guardan todas.
  const profileIdsByPlayerId = {};
  if (profilesError) {
    console.error('[attendance] profiles load error', profilesError);
    showToast('Error cargando perfiles: ' + (profilesError.message || profilesError.code), 'error');
  } else if (Array.isArray(profiles)) {
    profiles.forEach((profile) => {
      if (profile.player_id) {
        const playerId = String(profile.player_id);
        if (!profileIdsByPlayerId[playerId]) profileIdsByPlayerId[playerId] = [];
        profileIdsByPlayerId[playerId].push(profile.id);
      }
    });
  }

  const { data: attendanceRows, error: attendanceError } = await fetchAttendanceRows(matchId);

  if (attendanceError) {
    console.error('[attendance] load error', attendanceError);
    showToast('Error cargando asistencia: ' + (attendanceError.message || attendanceError.code), 'error');
  } else {
    (attendanceRows || []).forEach((row) => {
      if (row.user_id) {
        state.convocatoria.attendanceByUserId[row.user_id] = row.status;
        if (typeof row.comes_by_car === 'boolean') state.convocatoria.carByUserId[row.user_id] = row.comes_by_car;
      }
    });
  }

  // Cuenta que representa a cada jugador: la del usuario conectado si es suya;
  // si no, la que ya ha respondido a esta convocatoria; si no, la primera.
  const sessionUserId = getSessionUser()?.id;
  Object.entries(profileIdsByPlayerId).forEach(([playerId, ids]) => {
    state.convocatoria.profileIdByPlayerId[playerId] = ids.find((id) => id === sessionUserId)
      || ids.find((id) => state.convocatoria.attendanceByUserId[id])
      || ids[0];
  });
}

async function saveAttendance(matchId, userId, status) {
  console.log('[attendance] saving', { matchId, userId, status, type: typeof matchId });

  if (!supabaseClient) {
    const error = { message: 'Supabase no disponible', code: 'NO_CLIENT' };
    console.error('[attendance] error', error);
    state.convocatoria.lastSaveResult = JSON.stringify({ ok: false, ...error });
    showToast('Error guardando asistencia: ' + (error.message || error.code), 'error');
    return false;
  }

  if (!isUuid(matchId)) {
    const error = { message: 'matchId no es UUID de Supabase', code: 'BAD_MATCH_ID', matchId };
    console.error('[attendance] error', error);
    state.convocatoria.lastSaveResult = JSON.stringify({ ok: false, ...error });
    showToast('Error guardando asistencia: ' + error.message, 'error');
    return false;
  }

  const match = getMatches().find((m) => m.id === matchId);
  if (!isAttendanceOpen(match) && !isStaff()) {
    showToast('La convocatoria está cerrada: ya no se puede cambiar la respuesta.', 'error');
    return false;
  }

  const normalizedStatus = normalizeAttendanceStatus(status);
  const payload = { match_id: matchId, user_id: userId, status: normalizedStatus };
  // Si deja de ser «Voy», la respuesta del coche se borra (Supabase también lo hace).
  // Con «Voy» no se envía: así repetir «Voy» no borra lo que ya respondió.
  if (normalizedStatus !== 'yes' && state.convocatoria.carColumn) payload.comes_by_car = null;
  const upsertAttendance = (body) => supabaseClient
    .from('attendance')
    .upsert(body, { onConflict: 'match_id,user_id' })
    .select();
  let { data, error } = await upsertAttendance(payload);
  if (error && 'comes_by_car' in payload && isMissingColumnError(error)) {
    state.convocatoria.carColumn = false;
    delete payload.comes_by_car;
    ({ data, error } = await upsertAttendance(payload));
  }

  if (error) {
    console.error('[attendance] error', error);
    state.convocatoria.lastSaveResult = JSON.stringify({ ok: false, message: error.message, code: error.code });
    showToast(isRlsPermissionError(error)
      ? 'La convocatoria está cerrada: ya no se puede cambiar la respuesta.'
      : 'Error guardando asistencia: ' + (error.message || error.code), 'error');
    return false;
  }

  console.log('[attendance] ok', data);
  state.convocatoria.lastSaveResult = JSON.stringify({ ok: true, rows: Array.isArray(data) ? data.length : 0 });
  showToast('Asistencia guardada', 'success');
  return true;
}

// Respuesta a «¿Vienes en coche?» de una fila que ya está en «Voy» (paso 7).
async function saveAttendanceCar(matchId, userId, comesByCar) {
  if (!supabaseClient || !isUuid(matchId) || !isUuid(userId)) {
    showToast('No se pudo guardar la respuesta del coche', 'error');
    return false;
  }
  if (!state.convocatoria.carColumn) {
    showToast('La pregunta del coche aún no está disponible', 'error');
    return false;
  }
  const match = getMatches().find((m) => m.id === matchId);
  if (!isAttendanceOpen(match) && !isStaff()) {
    showToast('La convocatoria está cerrada: ya no se puede cambiar la respuesta.', 'error');
    return false;
  }
  const { data, error } = await supabaseClient
    .from('attendance')
    .update({ comes_by_car: Boolean(comesByCar) })
    .eq('match_id', matchId)
    .eq('user_id', userId)
    .eq('status', 'yes')
    .select('user_id,comes_by_car');
  if (error || !data?.length) {
    console.error('[attendance] coche', error || 'sin filas');
    if (error && isMissingColumnError(error)) state.convocatoria.carColumn = false;
    showToast(error && isRlsPermissionError(error)
      ? 'La convocatoria está cerrada: ya no se puede cambiar la respuesta.'
      : 'No se pudo guardar la respuesta del coche', 'error');
    return false;
  }
  state.convocatoria.carByUserId[userId] = Boolean(comesByCar);
  const isOwn = userId === state.session?.user?.id;
  showToast(comesByCar
    ? (isOwn ? 'Vienes en coche' : 'Anotado: viene en coche')
    : 'Anotado: sin coche', 'success');
  return true;
}

async function loadData() {
  const emptyData = { players: [], matches: [], lineup: [] };

  if (!supabaseClient) {
    state.data = emptyData;
    state.lineupsByMatch = {};
    return;
  }

  try {
    const [playersRes, matchesRes, lineupsRes, eventsRes] = await Promise.all([
      supabaseClient.from('players').select('*').order('number', { ascending: true, nullsFirst: false }),
      supabaseClient.from('matches').select('*').order('date_time', { ascending: true }),
      supabaseClient.from('lineups').select('match_id, player_id, position_slot'),
      supabaseClient.from('match_events').select('match_id,event_type,team,player_id,assist_player_id,own_goal,sequence')
    ]);

    if (playersRes.error) throw playersRes.error;
    if (matchesRes.error) throw matchesRes.error;
    if (lineupsRes.error) throw lineupsRes.error;

    const playerRows = playersRes.data || [];
    state.data = {
      players: playerRows.map(mapPlayerRow),
      matches: (matchesRes.data || []).map(mapMatchRow),
      lineup: [],
      squadSchemaReady: playerRows.some((row) => Object.prototype.hasOwnProperty.call(row, 'active'))
    };

    state.lineupsByMatch = {};
    (lineupsRes.data || []).forEach((row) => {
      if (!row?.match_id || !row?.player_id || !row?.position_slot) return;
      const matchId = String(row.match_id);
      if (!state.lineupsByMatch[matchId]) state.lineupsByMatch[matchId] = {};
      state.lineupsByMatch[matchId][String(row.position_slot)] = String(row.player_id);
    });

    state.matchEventsByMatch = {};
    if (eventsRes?.error) {
      console.warn('[match-events] unavailable', eventsRes.error);
    } else {
      (eventsRes?.data || []).forEach((row) => {
        if (!row?.match_id) return;
        const matchId = String(row.match_id);
        if (!state.matchEventsByMatch[matchId]) state.matchEventsByMatch[matchId] = [];
        state.matchEventsByMatch[matchId].push(row);
      });
      Object.values(state.matchEventsByMatch).forEach((rows) => rows.sort((a, b) => Number(a.sequence || 0) - Number(b.sequence || 0)));
    }
  } catch (error) {
    console.error(error);
    state.data = emptyData;
    state.lineupsByMatch = {};
    state.matchEventsByMatch = {};
    showToast(error.message || 'Error cargando datos desde Supabase', 'error');
  }
}

function readJSON(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function clearMatchResultOverride(matchId) {
  const o = readJSON('matchResultsOverride', {});
  if (o && Object.prototype.hasOwnProperty.call(o, matchId)) {
    delete o[matchId];
    writeJSON('matchResultsOverride', o);
  }
}

function clearPlayerStatsOverride(playerId) {
  const o = readJSON('playerStatsOverride', {});
  if (o && Object.prototype.hasOwnProperty.call(o, playerId)) {
    delete o[playerId];
    writeJSON('playerStatsOverride', o);
  }
}

// Todos los jugadores, también los de baja: para actas, estadísticas e histórico.
function getPlayers() {
  const override = readJSON('playerStatsOverride', {});
  return state.data.players.map((p) => ({ ...p, stats: { ...p.stats, ...(!isUuid(p.id) ? (override[p.id] || {}) : {}) } }));
}

function isPlayerActive(player) {
  return player?.active !== false;
}

function isCoach(player) {
  return player?.role === 'coach';
}

function isGoalkeeper(player) {
  return player?.role === 'goalkeeper';
}

// Solo los activos: para pantallas de la jornada (convocatoria, MVP, alineación, cuotas, cartel).
function getActivePlayers() {
  return getPlayers().filter(isPlayerActive);
}

// Activos que juegan (porteros y jugadores): candidatos a MVP y alineación.
function getActiveFieldPlayers() {
  return getActivePlayers().filter((p) => !isCoach(p));
}

function getSquadRoleLabel(player) {
  if (isCoach(player) || isGoalkeeper(player)) return SQUAD_ROLE_LABELS[player.role];
  return player?.position || 'N/D';
}

function groupPlayersBySquadRole(players) {
  return [
    { role: 'coach', title: 'Entrenadores', players: players.filter(isCoach) },
    { role: 'goalkeeper', title: 'Porteros', players: players.filter(isGoalkeeper) },
    { role: 'player', title: 'Jugadores', players: players.filter((p) => !isCoach(p) && !isGoalkeeper(p)) }
  ];
}

// True cuando Supabase ya tiene players.active (migración supabase_20261130_plantilla_roles.sql).
function isSquadSchemaReady() {
  return Boolean(state.data?.squadSchemaReady);
}

function getMatches() {
  const resultOverride = readJSON('matchResultsOverride', {});
  return [...state.data.matches]
    .map((m) => {
      if (isUuid(m.id)) return m;
      const rawOverride = resultOverride[m.id];
      const parsedOverride = parseResult(rawOverride);
      if (!parsedOverride) return m;
      const [homeGoals, awayGoals] = parsedOverride;
      return { ...m, [MATCH_RESULT_COLS.home]: homeGoals, [MATCH_RESULT_COLS.away]: awayGoals, result: `${homeGoals}-${awayGoals}` };
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

function getUpcomingMatch() {
  const now = new Date();
  return getMatches().find((m) => new Date(m.date) >= now) || null;
}

function isPendingMatch(match) {
  if (!match) return false;
  const now = new Date();
  const past = new Date(match.date) < now;
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  const missingResult = homeGoals == null || awayGoals == null;
  return past && missingResult;
}

function getActaMatchOptions() {
  return getMatches()
    .filter((m) => isUuid(m.id))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function getDefaultActaMatch() {
  const options = getActaMatchOptions();
  if (!options.length) return null;
  const pending = options.find((m) => isPendingMatch(m));
  if (pending) return pending;
  const latestPast = options.find((m) => new Date(m.date) < new Date());
  return latestPast || getUpcomingMatch() || options[0];
}

function getActaInterGoals(match, homeGoals, awayGoals) {
  const home = Number(homeGoals);
  const away = Number(awayGoals);
  if (!match || !Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0) return 0;
  return match.home ? home : away;
}

function getActaSelectedMatch() {
  const selectedId = state.actaEditor?.selectedMatchId;
  return getMatches().find((m) => m.id === selectedId) || getDefaultActaMatch();
}

function isMissingActaSchemaError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return ['42P01', '42703', '42883', 'PGRST202', 'PGRST205'].includes(code)
    || message.includes('could not find the function')
    || message.includes('could not find the table')
    || (message.includes('schema cache') && (
      message.includes('match_events')
      || message.includes('match_reports')
      || message.includes('save_match_acta')
    ))
    || (message.includes('relation') && message.includes('does not exist'));
}

function isMissingOptionalSchemaError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return ['42P01', '42703', '42883', 'PGRST202', 'PGRST205'].includes(code)
    || message.includes('could not find the table')
    || message.includes('schema cache')
    || (message.includes('relation') && message.includes('does not exist'));
}

function resetActaEditorForMatch(match) {
  if (!match) return;
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  state.actaEditor.selectedMatchId = match.id;
  state.actaEditor.resultHome = homeGoals == null ? '' : String(homeGoals);
  state.actaEditor.resultAway = awayGoals == null ? '' : String(awayGoals);
  state.actaEditor.goalRows = [];
  state.actaEditor.cardRows = [];
  reconcileActaGoalRows();
}

function reconcileActaGoalRows() {
  const match = getActaSelectedMatch();
  const desired = getActaInterGoals(match, state.actaEditor.resultHome, state.actaEditor.resultAway);
  const current = Array.isArray(state.actaEditor.goalRows) ? state.actaEditor.goalRows : [];
  const next = current.slice(0, desired);
  while (next.length < desired) {
    next.push({ scorerType: 'player', scorerId: '', assistId: '' });
  }
  state.actaEditor.goalRows = next;
}

async function loadActaEventsForMatch(matchId) {
  if (!supabaseClient || !isUuid(matchId)) return [];
  const { data, error } = await supabaseClient
    .from('match_events')
    .select('id,event_type,team,player_id,assist_player_id,minute,sequence,own_goal')
    .eq('match_id', matchId)
    .order('sequence', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingActaSchemaError(error)) {
      state.actaEditor.schemaStatus = 'missing';
      return [];
    }
    console.warn('[acta] events load error', error);
    state.actaEditor.schemaStatus = 'error';
    return [];
  }

  state.actaEditor.schemaStatus = 'ready';
  return data || [];
}

async function hydrateActaEditorFromDb(matchId, options = {}) {
  const match = getMatches().find((m) => m.id === matchId) || getDefaultActaMatch();
  if (!match) return;
  const force = Boolean(options.force);
  if (!force && state.actaEditor.loadedMatchId === match.id) return;

  resetActaEditorForMatch(match);
  const events = await loadActaEventsForMatch(match.id);
  const goalRows = [];
  const cardRows = [];

  events.forEach((event) => {
    if (String(event.team || '').toLowerCase() !== 'inter') return;
    if (event.event_type === 'goal') {
      goalRows.push({
        scorerType: event.own_goal ? 'own_goal' : (event.player_id ? 'player' : 'team'),
        scorerId: event.player_id ? String(event.player_id) : '',
        assistId: event.assist_player_id ? String(event.assist_player_id) : ''
      });
    }
    if (event.event_type === 'yellow_card' || event.event_type === 'red_card') {
      cardRows.push({
        playerId: event.player_id ? String(event.player_id) : '',
        cardType: event.event_type === 'red_card' ? 'rc' : 'yc'
      });
    }
  });

  if (goalRows.length) state.actaEditor.goalRows = goalRows;
  if (cardRows.length) state.actaEditor.cardRows = cardRows;
  reconcileActaGoalRows();
  state.actaEditor.loadedMatchId = match.id;
  renderActaDynamicLists();
}

function playerSelectOptions(selectedId, placeholder = 'Selecciona jugador') {
  // Actas: todos los jugadores, para poder revisar partidos antiguos; los de baja al final.
  const players = getPlayers().filter((p) => isUuid(p.id));
  const ordered = [...players.filter(isPlayerActive), ...players.filter((p) => !isPlayerActive(p))];
  return [`<option value="">${placeholder}</option>`].concat(
    ordered.map((p) => `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>#${p.dorsal || '-'} ${escapeHtml(p.name)}${isPlayerActive(p) ? '' : ' (baja)'}</option>`)
  ).join('');
}

function renderActaDynamicLists() {
  const match = getActaSelectedMatch();
  if (!match) return;
  reconcileActaGoalRows();

  const goalsList = $('actaGoalsList');
  const cardsList = $('actaCardsList');
  const goalsCount = $('actaGoalsCount');
  const schemaHint = $('actaSchemaHint');
  const interGoals = getActaInterGoals(match, state.actaEditor.resultHome, state.actaEditor.resultAway);

  if (goalsCount) goalsCount.textContent = `${state.actaEditor.goalRows.length}/${interGoals}`;
  if (schemaHint) {
    schemaHint.textContent = state.actaEditor.schemaStatus === 'missing'
      ? 'Falta ejecutar el SQL de Acta en Supabase antes de guardar.'
      : 'El Acta actualiza calendario, club y stats. El MVP sigue separado.';
  }

  if (goalsList) {
    goalsList.innerHTML = state.actaEditor.goalRows.length
      ? state.actaEditor.goalRows.map((row, index) => {
        const scorerType = row.scorerType || 'player';
        const disabled = scorerType === 'player' ? '' : 'disabled';
        return `<article class="acta-row" data-goal-index="${index}">
          <strong>Gol ${index + 1}</strong>
          <label>Tipo</label>
          <select class="input" data-acta-field="scorerType">
            <option value="player" ${scorerType === 'player' ? 'selected' : ''}>Jugador</option>
            <option value="team" ${scorerType === 'team' ? 'selected' : ''}>Gol de equipo</option>
            <option value="own_goal" ${scorerType === 'own_goal' ? 'selected' : ''}>Propia puerta</option>
          </select>
          <label>Goleador</label>
          <select class="input" data-acta-field="scorerId" ${disabled}>${playerSelectOptions(row.scorerId)}</select>
          <label>Asistencia</label>
          <select class="input" data-acta-field="assistId">${playerSelectOptions(row.assistId, 'Sin asistencia')}</select>
        </article>`;
      }).join('')
      : '<p class="acta-empty">Pon el resultado para abrir los goles del Inter.</p>';
  }

  if (cardsList) {
    const rows = Array.isArray(state.actaEditor.cardRows) ? state.actaEditor.cardRows : [];
    cardsList.innerHTML = rows.length
      ? rows.map((row, index) => `<article class="acta-row acta-row--card" data-card-index="${index}">
          <strong>Tarjeta ${index + 1}</strong>
          <label>Jugador</label>
          <select class="input" data-acta-field="cardPlayerId">${playerSelectOptions(row.playerId)}</select>
          <label>Tipo</label>
          <select class="input" data-acta-field="cardType">
            <option value="yc" ${row.cardType !== 'rc' ? 'selected' : ''}>Amarilla</option>
            <option value="rc" ${row.cardType === 'rc' ? 'selected' : ''}>Roja</option>
          </select>
          <button type="button" class="btn btn-secondary" data-action="acta-remove-card" data-index="${index}">Quitar</button>
        </article>`).join('')
      : '<p class="acta-empty">Sin tarjetas registradas.</p>';
  }
}

function readActaResultFromInputs() {
  state.actaEditor.resultHome = $('actaResultHome')?.value ?? state.actaEditor.resultHome;
  state.actaEditor.resultAway = $('actaResultAway')?.value ?? state.actaEditor.resultAway;
  reconcileActaGoalRows();
}

function buildActaEventsPayload() {
  const match = getActaSelectedMatch();
  if (String(state.actaEditor.resultHome ?? '').trim() === '' || String(state.actaEditor.resultAway ?? '').trim() === '') {
    throw new Error('Falta el resultado del partido');
  }
  const homeGoals = Number(state.actaEditor.resultHome);
  const awayGoals = Number(state.actaEditor.resultAway);
  if (!match || !Number.isInteger(homeGoals) || !Number.isInteger(awayGoals) || homeGoals < 0 || awayGoals < 0) {
    throw new Error('Resultado invalido');
  }

  const expectedGoals = getActaInterGoals(match, homeGoals, awayGoals);
  if (state.actaEditor.goalRows.length !== expectedGoals) {
    throw new Error('Los goles del Acta no cuadran con el resultado del Inter');
  }

  const events = [];
  state.actaEditor.goalRows.forEach((row, index) => {
    const scorerType = row.scorerType || 'player';
    const playerId = scorerType === 'player' ? row.scorerId : null;
    if (scorerType === 'player' && !isUuid(playerId)) {
      throw new Error(`Falta goleador en el Gol ${index + 1}`);
    }
    if (isUuid(playerId) && isUuid(row.assistId) && playerId === row.assistId) {
      throw new Error(`El Gol ${index + 1} no puede tener el mismo jugador como goleador y asistente`);
    }
    events.push({
      event_type: 'goal',
      team: 'inter',
      player_id: playerId || null,
      assist_player_id: isUuid(row.assistId) ? row.assistId : null,
      minute: null,
      sequence: index + 1,
      own_goal: scorerType === 'own_goal'
    });
  });

  (state.actaEditor.cardRows || []).forEach((row, index) => {
    if (!isUuid(row.playerId)) throw new Error(`Falta jugador en la Tarjeta ${index + 1}`);
    events.push({
      event_type: row.cardType === 'rc' ? 'red_card' : 'yellow_card',
      team: 'inter',
      player_id: row.playerId,
      assist_player_id: null,
      minute: null,
      sequence: 100 + index,
      own_goal: false
    });
  });

  return { match, homeGoals, awayGoals, events };
}

async function saveActa() {
  // Desde el paso 5b, save_match_acta() en Supabase acepta al staff (admin o entrenador).
  if (!isStaff()) return showToast('Solo staff', 'error');
  if (!supabaseClient) return showToast('Supabase no disponible', 'error');
  readActaResultFromInputs();

  let payload;
  try {
    payload = buildActaEventsPayload();
  } catch (error) {
    showToast(error.message || 'Acta invalida', 'error');
    return;
  }

  const { match, homeGoals, awayGoals, events } = payload;
  const confirmMessage = [
    `Publicar acta de ${formatMatchShort(match)} con resultado ${homeGoals}-${awayGoals}?`,
    'Esto actualizará calendario, club y estadísticas de jugadores.'
  ].join('\n');
  if (!window.confirm(confirmMessage)) return;

  const button = $('saveActaBtn');
  const previousLabel = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = 'Guardando...';
  }

  const { error } = await supabaseClient.rpc('save_match_acta', {
    p_match_id: match.id,
    p_result_home: homeGoals,
    p_result_away: awayGoals,
    p_events: events,
    p_notes: null
  });

  if (button) {
    button.disabled = false;
    button.textContent = previousLabel || 'Publicar acta';
  }

  if (error) {
    console.error('[acta] save error', error);
    if (isMissingActaSchemaError(error)) {
      state.actaEditor.schemaStatus = 'missing';
      renderActaDynamicLists();
      showToast('Falta ejecutar el SQL de Acta en Supabase', 'error');
      return;
    }
    showToast(error.message || 'Error guardando Acta', 'error');
    return;
  }

  clearMatchResultOverride(match.id);
  state.actaEditor.schemaStatus = 'ready';
  state.actaEditor.loadedMatchId = null;
  delete state.staff.reports[match.id]; // se vuelve a leer quién la publicó
  await hydrateSessionData();
  renderAll();
  showToast('Acta publicada', 'success');
}

async function openAdminActaForMatch(matchId) {
  if (!isStaff()) return showToast('Solo staff', 'error');
  if (!isUuid(matchId)) return showToast('Este partido no es UUID', 'error');
  state.actaEditor.selectedMatchId = matchId;
  await hydrateActaEditorFromDb(matchId, { force: true });
  window.location.hash = staffHash('partido');
  renderAdmin();
  route();
  requestAnimationFrame(() => document.getElementById('adminActaBlock')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
}

async function refreshPostMatchState() {
  if (!supabaseClient) {
    state.pendingMatches = [];
    return;
  }
  const nowIso = new Date().toISOString();
  const [{ data: nextRows, error: nextErr }, { data: pendingRows, error: pendingErr }] = await Promise.all([
    supabaseClient.from('matches').select('*').gte('date_time', nowIso).order('date_time', { ascending: true }).limit(1),
    supabaseClient.from('matches').select('*').lt('date_time', nowIso).or('result_home.is.null,result_away.is.null').order('date_time', { ascending: false })
  ]);

  if (!nextErr && Array.isArray(nextRows) && nextRows[0]) {
    const nextMapped = mapMatchRow(nextRows[0]);
    const idx = state.data.matches.findIndex((m) => m.id === nextMapped.id);
    if (idx >= 0) state.data.matches[idx] = nextMapped;
    else state.data.matches.push(nextMapped);
  }

  if (pendingErr) {
    console.error('[post-match] pending query error', pendingErr);
    state.pendingMatches = [];
    return;
  }

  state.pendingMatches = (pendingRows || []).map(mapMatchRow);
}

function getSlotRole(slot) {
  const value = String(slot || '').charAt(0).toUpperCase();
  if (value === 'G') return 'GK';
  if (value === 'D') return 'D';
  if (value === 'M') return 'M';
  if (value === 'F') return 'F';
  return 'M';
}

function detectFormation(assignments = {}) {
  const assignedSlots = Object.keys(assignments || {}).filter((slot) => assignments[slot]);
  if (!assignedSlots.length) return '1-2-3-1';

  const assignedSet = new Set(assignedSlots);
  const candidates = Object.entries(FORMATIONS)
    .map(([formation, config]) => {
      const formationSet = new Set(config.slots);
      const included = assignedSlots.filter((slot) => formationSet.has(slot)).length;
      const extras = assignedSlots.filter((slot) => !formationSet.has(slot)).length;
      const missing = config.slots.filter((slot) => !assignedSet.has(slot)).length;
      const roleFit = assignedSlots.filter((slot) => {
        const role = getSlotRole(slot);
        return config.slots.some((candidate) => getSlotRole(candidate) === role);
      }).length;
      return { formation, score: included * 6 + roleFit * 2 - extras * 8 - missing };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0]?.formation || '1-2-3-1';
}

function getLineupAssignments(matchId) {
  return state.lineupsByMatch[matchId] || {};
}

function playerNameById(playerId) {
  return getPlayers().find((p) => p.id === playerId)?.name || 'Jugador';
}

function getFormationTactic(formation) {
  return FORMATION_TACTICS[formation] || FORMATION_TACTICS.default;
}

// Formación de un partido: la guardada en matches.lineup_formation si cuadra con
// los puestos de la alineación; si falta o no cuadra (p. ej. guardada desde una
// versión antigua de la app), se deduce por los puestos como antes.
function getFormationForMatch(matchId) {
  const assignments = getLineupAssignments(matchId);
  const assignedSlots = Object.keys(assignments || {}).filter((slot) => assignments[slot]);
  if (!assignedSlots.length) return null;
  const stored = getMatches().find((m) => m.id === matchId)?.lineupFormation;
  if (stored && FORMATIONS[stored] && assignedSlots.every((slot) => FORMATIONS[stored].slots.includes(slot))) {
    return stored;
  }
  return detectFormation(assignments);
}

function renderTacticalInsight(formation, options = {}) {
  const config = formation ? FORMATIONS[formation] : null;
  const tactic = getFormationTactic(formation);
  const compact = Boolean(options.compact);
  const title = options.title || 'Consejo táctico';
  const formationLabel = config?.label || 'Sin formación';
  const tips = tactic.tips.slice(0, compact ? 1 : 3);
  return `
    <div class="tactical-card ${compact ? 'tactical-card--compact' : ''}">
      <div class="tactical-card__head">
        <span class="tactical-card__eyebrow">${escapeHtml(title)}</span>
        <strong>${escapeHtml(formationLabel)}</strong>
      </div>
      <p>${escapeHtml(tactic.summary)}</p>
      <ul>
        ${tips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
      </ul>
      ${compact ? '' : `
        <div class="tactical-card__grid">
          <section>
            <span>Fortalezas</span>
            <p>${tactic.strengths.map(escapeHtml).join(' · ')}</p>
          </section>
          <section>
            <span>Riesgos</span>
            <p>${tactic.risks.map(escapeHtml).join(' · ')}</p>
          </section>
        </div>
      `}
    </div>
  `;
}

function renderLineupField(container, assignments, formation, options = {}) {
  if (!container) return;
  const config = FORMATIONS[formation] || FORMATIONS['1-2-3-1'];
  const layout = getFormationLayout(formation);
  const clickable = Boolean(options.clickable);
  const selectedSlot = options.selectedSlot || '';
  const playersById = Object.fromEntries(getPlayers().map((p) => [p.id, p]));

  container.classList.add('lineup-field');
  container.innerHTML = config.slots.map((slot) => {
    const pos = layout[slot] || { x: 50, y: 50 };
    const playerId = assignments[slot] || '';
    const player = playersById[playerId];
    const dorsal = Number(player?.dorsal);
    const badge = player ? (Number.isFinite(dorsal) && dorsal > 0 ? dorsal : '–') : slot;
    const playerName = player?.name || 'Vacío';
    const classes = [
      'lineup-player',
      player ? 'has-player' : 'empty',
      selectedSlot === slot ? 'selected' : '',
      clickable ? 'clickable' : ''
    ].filter(Boolean).join(' ');

    return `
      <button type="button" class="${classes}" style="left:${pos.x}%;top:${pos.y}%" ${clickable ? `data-action="lineup-slot" data-slot="${slot}"` : 'disabled'} aria-label="${escapeHtml(`${slot}: ${playerName}`)}">
        <span class="lineup-player__dot">${escapeHtml(String(badge))}</span>
        <span class="lineup-player__name">${escapeHtml(playerName)}</span>
      </button>
    `;
  }).join('');
}

function renderLineupForMatch(containerId, messageId, matchId, options = {}) {
  const container = $(containerId);
  const message = $(messageId);
  if (!container || !message) return;

  const assignments = getLineupAssignments(matchId);
  const hasLineup = Object.keys(assignments).length > 0;

  if (!hasLineup) {
    container.className = 'lineup-field hidden';
    container.innerHTML = '';
    message.textContent = options.emptyMessage || 'Sin alineación definida';
    return;
  }

  const formation = getFormationForMatch(matchId) || detectFormation(assignments);
  message.textContent = `Formación ${FORMATIONS[formation]?.label || formation}`;
  container.classList.remove('hidden');
  renderLineupField(container, assignments, formation);
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function extractInterScorers(match) {
  const candidates = [
    match?.inter_scorers,
    match?.interScorers,
    match?.scorers,
    match?.goals,
    match?.goleadores
  ];
  const source = candidates.find((item) => item != null && item !== '');
  if (!source) return [];
  if (Array.isArray(source)) return source.map((item) => String(item).trim()).filter(Boolean);
  return String(source)
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getClubMessage(seed = Date.now()) {
  const index = Math.abs(hashString(String(seed))) % CLUB_MESSAGES.length;
  return CLUB_MESSAGES[index] || CLUB_MESSAGES[0];
}

function getLastFinishedMatch() {
  return getMatches()
    .filter((match) => {
      const [homeGoals, awayGoals] = getMatchResultTuple(match);
      return homeGoals != null && awayGoals != null;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0] || null;
}

function getMatchEvents(matchId) {
  return state.matchEventsByMatch?.[String(matchId || '')] || [];
}

function getMatchEventSummary(match) {
  const events = getMatchEvents(match?.id);
  const goals = [];
  const assists = [];
  const cards = [];

  events.forEach((event) => {
    const type = String(event.event_type || '').toLowerCase();
    if (type === 'goal' && String(event.team || '').toLowerCase() === 'inter') {
      const scorer = event.own_goal
        ? 'Propia puerta'
        : (event.player_id ? playerNameById(event.player_id) : 'Gol de equipo');
      const assist = event.assist_player_id ? playerNameById(event.assist_player_id) : '';
      goals.push(assist ? `${scorer} · asist. ${assist}` : scorer);
      if (assist) assists.push(assist);
    }
    if ((type === 'yellow_card' || type === 'red_card') && String(event.team || '').toLowerCase() === 'inter') {
      const cardPlayer = event.player_id ? playerNameById(event.player_id) : 'Inter';
      cards.push(`${type === 'red_card' ? 'Roja' : 'Amarilla'} · ${cardPlayer}`);
    }
  });

  const fallbackGoals = !goals.length ? extractInterScorers(match) : goals;
  return {
    goals: fallbackGoals,
    assists: [...new Set(assists)],
    cards,
    hasEvents: events.length > 0
  };
}

function getMatchMvpLeaders(matchId) {
  const votesByPlayer = state.mvp.votesByMatch?.[String(matchId || '')] || {};
  const entries = Object.entries(votesByPlayer)
    .map(([playerId, total]) => ({ playerId, total: Number(total || 0), name: playerNameById(playerId) }))
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  if (!entries.length) return [];
  const top = entries[0].total;
  return entries.filter((entry) => entry.total === top);
}

function getRecentInterForm(limit = 5) {
  return getMatches()
    .filter((match) => {
      const [homeGoals, awayGoals] = getMatchResultTuple(match);
      return homeGoals != null && awayGoals != null;
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, limit)
    .map((match) => {
      const [homeGoals, awayGoals] = getMatchResultTuple(match);
      const interGoals = match.home ? homeGoals : awayGoals;
      const rivalGoals = match.home ? awayGoals : homeGoals;
      return interGoals > rivalGoals ? 'G' : (interGoals === rivalGoals ? 'E' : 'P');
    });
}

function getAttendanceCountsForNextMatch() {
  const counts = state.homeAttendanceSummary?.counts;
  if (!counts) return null;
  return counts;
}

function renderHomeClubPulse(nextMatch) {
  const container = $('homeClubPulse');
  if (!container) return;
  const seed = `${state.clubMessageSeed}:${nextMatch?.id || 'general'}`;
  // Diseño 2026: sin escudo en esta tarjeta (ya está en el fondo y en la barra).
  container.innerHTML = `
    <div class="club-pulse">
      <div>
        <span>Mensaje del club</span>
        <strong>${escapeHtml(getClubMessage(seed))}</strong>
      </div>
    </div>
  `;
}

function renderHomeAttendanceSummary(nextMatch) {
  const container = $('homeAttendanceSummary');
  if (!container) return;
  if (!nextMatch || !isUuid(nextMatch.id)) {
    container.innerHTML = '<span class="muted">Convocatoria pendiente de partido oficial.</span>';
    return;
  }
  const counts = getAttendanceCountsForNextMatch();
  if (state.homeAttendanceSummary.status === 'error') {
    container.innerHTML = '<span class="muted">Resumen de convocatoria no disponible.</span>';
    return;
  }
  if (!counts || state.homeAttendanceSummary.matchId !== nextMatch.id) {
    container.innerHTML = '<span class="muted">Convocatoria cargando...</span>';
    return;
  }
  // Diseño 2026: cuatro cuadros de color (cifra y texto) y debajo coche y cierre.
  const tile = (value, label, kind) => `<span class="home-att-tile is-${kind}"><strong>${value}</strong>${label}</span>`;
  const notes = [];
  if (counts.cars != null) notes.push(`${counts.cars} en coche`);
  const closeText = getHomeAttendanceCloseText(nextMatch);
  if (closeText) notes.push(closeText);
  container.innerHTML = `
    <div class="home-att-tiles">
      ${tile(counts.yes, 'Voy', 'yes')}
      ${tile(counts.maybe, 'Dudas', 'maybe')}
      ${tile(counts.no, 'No voy', 'no')}
      ${tile(counts.pending, 'Pendientes', 'pending')}
    </div>
    ${notes.length ? `<p class="home-att-note">${escapeHtml(notes.join(' · '))}</p>` : ''}
  `;
}

// «Cierra el jueves a las 23:59» (hora de Madrid) o «Convocatoria cerrada».
function getHomeAttendanceCloseText(match) {
  if (!match) return '';
  if (!isAttendanceOpen(match)) return 'Convocatoria cerrada';
  const deadline = getAttendanceDeadline(match);
  if (!deadline || Number.isNaN(deadline.getTime())) return '';
  const weekday = deadline.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long' });
  const time = deadline.toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  return `Cierra el ${weekday} a las ${time}`;
}

async function maybeLoadHomeAttendanceSummary(matchId) {
  if (!supabaseClient || !isUuid(matchId)) return;
  if (state.homeAttendanceSummary.matchId === matchId && state.homeAttendanceSummary.status !== 'idle') return;

  state.homeAttendanceSummary = { matchId, status: 'loading', counts: null };
  try {
    const [attendanceRes, profilesRes] = await Promise.all([
      fetchAttendanceRows(matchId),
      supabaseClient.from('profiles').select('id,player_id')
    ]);
    if (attendanceRes.error) throw attendanceRes.error;
    if (profilesRes.error) throw profilesRes.error;

    // Solo cuentan porteros y jugadores activos con cuenta (los entrenadores van aparte).
    const countedPlayerIds = new Set(getActiveFieldPlayers().map((p) => p.id));
    const playerIdByUserId = {};
    (profilesRes.data || []).forEach((profile) => {
      if (profile?.id && profile?.player_id && countedPlayerIds.has(String(profile.player_id))) {
        playerIdByUserId[String(profile.id)] = String(profile.player_id);
      }
    });

    const statusByPlayerId = {};
    (attendanceRes.data || []).forEach((row) => {
      const playerId = playerIdByUserId[String(row?.user_id || '')];
      if (!playerId) return;
      const status = normalizeAttendanceStatus(row?.status);
      if (status !== 'pending') statusByPlayerId[playerId] = status;
    });

    const playersWithAccount = new Set(Object.values(playerIdByUserId));
    const counts = { yes: 0, maybe: 0, no: 0, pending: 0, cars: null };
    playersWithAccount.forEach((playerId) => {
      const status = statusByPlayerId[playerId] || 'pending';
      counts[status] += 1;
    });

    // En coche (paso 7): cualquier activo que va y viene en coche, entrenadores incluidos.
    if (state.convocatoria.carColumn) {
      const activeIds = new Set(getActivePlayers().map((p) => p.id));
      const activePlayerByUserId = {};
      (profilesRes.data || []).forEach((profile) => {
        if (profile?.id && activeIds.has(String(profile.player_id || ''))) activePlayerByUserId[String(profile.id)] = String(profile.player_id);
      });
      const carPlayers = new Set();
      (attendanceRes.data || []).forEach((row) => {
        const playerId = activePlayerByUserId[String(row?.user_id || '')];
        if (playerId && normalizeAttendanceStatus(row?.status) === 'yes' && row?.comes_by_car === true) carPlayers.add(playerId);
      });
      counts.cars = carPlayers.size;
    }
    state.homeAttendanceSummary = { matchId, status: 'ready', counts };
  } catch (error) {
    console.warn('[home-attendance] unavailable', error);
    state.homeAttendanceSummary = { matchId, status: 'error', counts: null };
  }
  renderHomeAttendanceSummary(getMatches().find((match) => match.id === matchId));
}

function renderHomeLastMatch() {
  const container = $('homeLastMatch');
  if (!container) return;
  const match = getLastFinishedMatch();
  if (!match) {
    container.innerHTML = '<p class="empty-state">Aún no hay último partido con resultado.</p>';
    return;
  }
  const display = getMatchDisplay(match);
  const summary = getMatchEventSummary(match);
  const mvp = getMatchMvpLeaders(match.id);
  container.innerHTML = `
    <article class="last-match-card">
      ${renderMatchdayCard(match, { compact: false })}
      <div class="last-match-card__details">
        <span>${escapeHtml(formatDate(match.date))}</span>
        <span>${escapeHtml(match.venue || 'Velòdrom F7')}</span>
      </div>
      <div class="last-match-card__chips">
        <span>Resultado ${escapeHtml(display.score)}</span>
        ${summary.goals.length ? `<span>${summary.goals.length} goles Inter</span>` : ''}
        ${mvp.length ? `<span>MVP ${escapeHtml(mvp.map((item) => item.name).join(', '))}</span>` : ''}
      </div>
      ${summary.goals.length ? `<ul class="last-match-card__events">${summary.goals.slice(0, 4).map((goal) => `<li>${escapeHtml(goal)}</li>`).join('')}</ul>` : ''}
      <button type="button" class="btn btn-secondary" data-action="open-match" data-id="${match.id}">Abrir detalle</button>
    </article>
  `;
}

function getTeamInitials(teamName) {
  const normalized = String(teamName || 'Rival').trim();
  const words = normalized
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'RV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

function hashString(value) {
  return String(value || '').split('').reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0);
}

function getTeamLogo(teamName) {
  const normalized = String(teamName || 'Rival').trim();
  const lower = normalized.toLowerCase();
  const isInter = lower.includes('inter') || lower === 'inter de verdun';
  if (isInter) return 'escudo-2026.png';
  const initials = getTeamInitials(normalized);
  // Diseño 2026: rivales en círculo oscuro con borde y siglas doradas (como la referencia).
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <circle cx="80" cy="80" r="75" fill="#1E1E1E" stroke="#D9B44A" stroke-width="6"/>
      <text x="80" y="96" text-anchor="middle" font-family="Arial, sans-serif" font-size="52" font-weight="800" fill="#F0CF6B">${initials}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function formatMatchLabel(match) {
  if (!match) return '-';
  const date = new Date(match.date || Date.now()).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${date} · ${match.rival}${typeof match.home === 'boolean' ? ` · ${match.home ? 'Casa' : 'Fuera'}` : ''}`;
}

function formatMatchShort(match) {
  if (!match) return '-';
  const date = new Date(match.date || Date.now()).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  return `${date} · ${match.rival}`;
}

function getMatchDisplay(match) {
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  const hasResult = homeGoals != null && awayGoals != null;
  const isFuture = match ? new Date(match.date) >= new Date() : false;
  const localTeam = match?.home ? 'Inter' : (match?.rival || 'Rival');
  const awayTeam = match?.home ? (match?.rival || 'Rival') : 'Inter';
  return {
    localTeam,
    awayTeam,
    homeGoals,
    awayGoals,
    hasResult,
    status: hasResult ? 'Finalizado' : (isFuture ? 'Próximo' : 'Sin acta'),
    score: hasResult ? `${homeGoals}-${awayGoals}` : 'vs'
  };
}

function renderTeamIdentity(teamName, extraClass = '') {
  return `
    <div class="team-identity ${extraClass}">
      <img src="${getTeamLogo(teamName)}" alt="Escudo ${escapeHtml(teamName)}" />
      <strong>${escapeHtml(teamName)}</strong>
    </div>
  `;
}

function renderMatchdayCard(match, options = {}) {
  if (!match) {
    return `
      <div class="matchday-card matchday-card--empty">
        <p class="muted">Cuando haya fecha confirmada la verás aquí.</p>
      </div>
    `;
  }
  const display = getMatchDisplay(match);
  const compact = Boolean(options.compact);
  const round = getMatchRound(match);
  const side = match.home ? 'Casa' : 'Fuera';
  // Home (diseño 2026): una sola etiqueta «J12 · Fuera»; el título de la tarjeta ya dice
  // si es el próximo partido o el de la jornada.
  const top = options.hero
    ? `<span>${round ? `J${round} · ` : ''}${escapeHtml(side)}</span>`
    : `<span>${round ? `J${round} · ` : ''}${escapeHtml(display.status)}</span>
        <small>${escapeHtml(side)}</small>`;
  return `
    <div class="matchday-card ${compact ? 'matchday-card--compact' : ''} ${options.hero ? 'matchday-card--hero' : ''}">
      <div class="matchday-card__top">
        ${top}
      </div>
      <div class="matchday-card__teams">
        ${renderTeamIdentity(display.localTeam, 'is-local')}
        <strong class="matchday-card__score">${escapeHtml(display.score)}</strong>
        ${renderTeamIdentity(display.awayTeam, 'is-away')}
      </div>
      <div class="matchday-card__meta">
        <span>${escapeHtml(formatDate(match.date))}</span>
        <span>${escapeHtml(match.venue || 'Velòdrom F7')}</span>
      </div>
    </div>
  `;
}

function statusLabel(status) {
  if (status === 'yes') return 'Voy';
  if (status === 'no') return 'No voy';
  if (status === 'maybe') return 'Duda';
  return 'Pendiente';
}

function statusClass(status) {
  if (status === 'yes') return 'is-confirmed';
  if (status === 'no') return 'is-out';
  if (status === 'maybe') return 'is-maybe';
  return 'is-pending';
}

// Pregunta «¿Vienes en coche?» con Sí / No (paso 7). value: true, false o null (sin responder).
function renderCarQuestion({ action, matchId, userId, value }) {
  const option = (label, optionValue) => {
    const selected = value === optionValue;
    return `<button type="button" class="${selected ? 'is-selected' : ''}" data-action="${action}" data-match-id="${matchId}" data-user-id="${userId}" data-value="${optionValue ? 'yes' : 'no'}" aria-pressed="${selected}">${label}</button>`;
  };
  return `
    <div class="car-question ${value === null ? 'is-unanswered' : ''}" role="group" aria-label="¿Vienes en coche?">
      <span class="car-question__label">¿Vienes en coche?</span>
      <div class="car-question__options">${option('Sí', true)}${option('No', false)}</div>
    </div>`;
}

function normalizeName(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildAuthCredentials() {
  const nameOrEmail = $('email')?.value?.trim() || '';
  const password = $('password')?.value?.trim() || '';
  if (!nameOrEmail || !password) return { email: '', password: '' };
  const email = nameOrEmail.includes('@')
    ? nameOrEmail
    : `${normalizeName(nameOrEmail).replace(/\s/g, '')}${AUTH_EMAIL_DOMAIN}`;
  return { email, password };
}

function parseResult(result) {
  if (!result || result === '-' || !result.includes('-')) return null;
  const [a, b] = result.split('-').map((n) => Number(n.trim()));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return [a, b];
}

function getVotesTotals() {
  return state.mvp.globalTotals || {};
}

// Contador MVP único para todas las pantallas: votos reales recibidos en mvp_votes.
// (La columna players.mvps no se usa: está a 0 y no se actualiza.)
function getPlayerMvpCount(playerId) {
  return Number(getVotesTotals()[String(playerId || '')] || 0);
}

// Motivo por el que no se puede votar a un jugador, o null si se puede.
// Se compara con profiles.player_id del usuario conectado, nunca por nombre.
function getMvpVoteBlockReason(playerId) {
  const player = getPlayers().find((p) => p.id === String(playerId || ''));
  if (!player) return 'Jugador no encontrado.';
  const ownPlayerId = getSessionUser()?.playerId;
  if (ownPlayerId && player.id === ownPlayerId) return 'No puedes votarte a ti mismo.';
  if (isCoach(player)) return 'Los entrenadores no pueden recibir votos MVP.';
  if (!isPlayerActive(player)) return `${player.name} está de baja y no se le puede votar.`;
  return null;
}

function formatTeamStatValue(value, type) {
  if (type === 'attendance') return `${Number(value || 0)} asist.`;
  return Number(value || 0);
}

function computeTeamStatsModel(players, votesTotals, attendanceByPlayerId) {
  const safePlayers = Array.isArray(players) ? players : [];
  const safeVotes = votesTotals || {};
  const safeAttendance = attendanceByPlayerId || {};

  const goals = safePlayers
    .map((player) => ({ id: player.id, name: player.name || 'Jugador', value: Number(player?.stats?.goles || 0) }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const assists = safePlayers
    .map((player) => ({ id: player.id, name: player.name || 'Jugador', value: Number(player?.stats?.asistencias || 0) }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const mvp = safePlayers
    .map((player) => ({ id: player.id, name: player.name || 'Jugador', value: Number(safeVotes[player.id] || 0) }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const attendance = safePlayers
    .map((player) => ({ id: player.id, name: player.name || 'Jugador', value: Number(safeAttendance[player.id] || 0) }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const withData = (entry, type = 'default') => {
    if (!entry || Number(entry.value || 0) <= 0) return { name: 'Sin datos', value: '-' };
    return { name: entry.name, value: formatTeamStatValue(entry.value, type) };
  };

  return {
    kpis: {
      topScorer: withData(goals[0]),
      topAssistant: withData(assists[0]),
      topAttendance: withData(attendance[0], 'attendance')
    },
    rankings: {
      goals: goals.slice(0, 5),
      assists: assists.slice(0, 5),
      attendance: attendance.slice(0, 5),
      mvp: mvp.slice(0, 5)
    }
  };
}

function renderTeamStatsBlock() {
  const container = $('myStats');
  if (!container) return;

  state.teamStats = state.teamStats || { tab: 'goals', attendanceStatus: 'idle', attendanceByPlayerId: null };
  const activeTab = state.teamStats.tab || 'goals';
  const players = getPlayers();

  if (!players.length) {
    container.innerHTML = '<section class="team-stats"><p class="team-stats__empty">Aún no hay estadísticas globales disponibles.</p></section>';
    return;
  }

  const votes = getVotesTotals();
  const model = computeTeamStatsModel(players, votes, state.teamStats.attendanceByPlayerId);
  const tabs = [
    { id: 'goals', label: '⚽ Goles' },
    { id: 'assists', label: '🎯 Asist' },
    { id: 'attendance', label: '👥 Convocatorias' },
    { id: 'mvp', label: '⭐ MVP' }
  ];
  const ranking = model.rankings[activeTab] || [];
  const maxValue = Math.max(1, ...ranking.map((item) => Number(item.value) || 0));
  const allMatches = getMatches();
  const finishedMatches = allMatches.filter((match) => {
    const [homeGoals, awayGoals] = getMatchResultTuple(match);
    return homeGoals != null && awayGoals != null;
  });
  const teamSummary = finishedMatches.reduce((acc, match) => {
    const [homeGoals, awayGoals] = getMatchResultTuple(match);
    const interGoals = match.home ? homeGoals : awayGoals;
    const rivalGoals = match.home ? awayGoals : homeGoals;
    return {
      played: acc.played + 1,
      won: acc.won + (interGoals > rivalGoals ? 1 : 0),
      lost: acc.lost + (interGoals < rivalGoals ? 1 : 0),
      gf: acc.gf + Number(interGoals || 0),
      gc: acc.gc + Number(rivalGoals || 0)
    };
  }, { played: 0, won: 0, lost: 0, gf: 0, gc: 0 });

  const rankItems = ranking.length
    ? ranking.map((item, index) => `
      <li class="team-stats__rank-row">
        <span class="team-stats__rank-pos">${index + 1}</span>
        <span class="team-stats__rank-avatar">${escapeHtml(String(item.name || 'J').trim().charAt(0).toUpperCase() || 'J')}</span>
        <div class="team-stats__rank-main">
          <span class="team-stats__rank-name">${escapeHtml(item.name)}</span>
          <span class="team-stats__rank-bar"><span style="width:${Math.max(8, Math.round(((Number(item.value) || 0) / maxValue) * 100))}%"></span></span>
        </div>
        <strong class="team-stats__rank-value">${formatTeamStatValue(item.value, activeTab)}</strong>
      </li>
    `).join('')
    : '<li class="team-stats__empty">Aún no hay estadísticas globales disponibles.</li>';

  container.innerHTML = `
    <section class="team-stats" aria-label="Estadísticas del equipo">
      <header class="team-stats__header">
        <h3 class="team-stats__title">Estadísticas del equipo</h3>
      </header>
      <div class="team-stats__kpis">
        <article class="team-stats__kpi"><small>⚽ Máximo goleador</small><strong>${model.kpis.topScorer.value}</strong><span>${model.kpis.topScorer.name}</span></article>
        <article class="team-stats__kpi"><small>👥 Más convocado</small><strong>${model.kpis.topAttendance.value}</strong><span>${model.kpis.topAttendance.name}</span></article>
        <article class="team-stats__kpi"><small>📅 Partidos jugados</small><strong>${teamSummary.played}</strong><span>Inter de Verdun</span></article>
      </div>
      <div class="team-stats__tabs" role="tablist" aria-label="Ranking por categoría">
        ${tabs.map((tab) => `<button type="button" class="team-stats__tab ${activeTab === tab.id ? 'is-active' : ''}" role="tab" aria-selected="${String(activeTab === tab.id)}" data-action="team-stats-tab" data-tab="${tab.id}">${tab.label}</button>`).join('')}
      </div>
      <ol class="team-stats__rank">${rankItems}</ol>
      <section class="team-stats__summary" aria-label="Resumen del equipo">
        <h4 class="team-stats__summary-title">Resumen del equipo</h4>
        <div class="team-stats__summary-grid">
          <article><small>PJ</small><strong>${teamSummary.played}</strong></article>
          <article><small>G</small><strong>${teamSummary.won}</strong></article>
          <article><small>P</small><strong>${teamSummary.lost}</strong></article>
          <article><small>GF</small><strong>${teamSummary.gf}</strong></article>
          <article><small>GC</small><strong>${teamSummary.gc}</strong></article>
        </div>
      </section>
    </section>
  `;
}

async function maybeLoadTeamAttendanceTotals() {
  state.teamStats = state.teamStats || { tab: 'goals', attendanceStatus: 'idle', attendanceByPlayerId: null };
  if (!supabaseClient || state.teamStats.attendanceStatus !== 'idle') return;

  state.teamStats.attendanceStatus = 'loading';

  try {
    const { data: profiles, error: profilesError } = await supabaseClient
      .from('profiles')
      .select('id,player_id');

    if (profilesError) throw profilesError;

    const profileToPlayer = {};
    (profiles || []).forEach((profile) => {
      if (profile?.id && profile?.player_id) {
        profileToPlayer[String(profile.id)] = String(profile.player_id);
      }
    });

    const { data: attendanceRows, error: attendanceError } = await supabaseClient
      .from('attendance')
      .select('user_id,status');

    if (attendanceError) throw attendanceError;

    const attendanceByPlayerId = {};
    (attendanceRows || []).forEach((row) => {
      if (String(row?.status || '').toLowerCase() !== 'yes') return;
      const playerId = profileToPlayer[String(row?.user_id || '')];
      if (!playerId) return;
      attendanceByPlayerId[playerId] = (attendanceByPlayerId[playerId] || 0) + 1;
    });

    state.teamStats.attendanceByPlayerId = attendanceByPlayerId;
    state.teamStats.attendanceStatus = 'ready';
  } catch (error) {
    console.warn('[team-stats] attendance unavailable', error);
    state.teamStats.attendanceByPlayerId = null;
    state.teamStats.attendanceStatus = 'error';
  }

  renderTeamStatsBlock();
  renderClub();
}

function getPlayerScoreRows(players = getPlayers()) {
  const attendance = state.teamStats?.attendanceByPlayerId || {};
  const votes = getVotesTotals();
  return players.map((player) => {
    const goals = Number(player?.stats?.goles || 0);
    const assists = Number(player?.stats?.asistencias || 0);
    const mvp = Number(votes[player.id] || 0);
    const confirmed = Number(attendance[player.id] || 0);
    const points = goals * 3 + assists * 2 + mvp * 5 + confirmed;
    return { ...player, goals, assists, mvp, confirmed, points };
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

function getPlayerAchievements(player, rows = getPlayerScoreRows()) {
  if (!player) return [];
  const row = rows.find((item) => item.id === player.id) || { ...player, goals: 0, assists: 0, mvp: 0, confirmed: 0, points: 0 };
  const maxGoals = Math.max(0, ...rows.map((item) => item.goals));
  const maxAssists = Math.max(0, ...rows.map((item) => item.assists));
  const maxMvp = Math.max(0, ...rows.map((item) => item.mvp));
  const maxConfirmed = Math.max(0, ...rows.map((item) => item.confirmed));
  const maxPoints = Math.max(0, ...rows.map((item) => item.points));
  const achievements = [];

  if (row.goals > 0 && row.goals === maxGoals) achievements.push('Máximo goleador');
  if (row.assists > 0 && row.assists === maxAssists) achievements.push('Mejor asistente');
  if (row.mvp > 0 && row.mvp === maxMvp) achievements.push('Rey MVP');
  if (row.confirmed > 0 && row.confirmed === maxConfirmed) achievements.push('Siempre disponible');
  if (row.points > 0 && row.points === maxPoints) achievements.push('Pulmón del equipo');
  if (row.goals >= 5) achievements.push('Killer');
  if (/def|cierre|d\b/i.test(String(player.position || '')) && row.confirmed > 0) achievements.push('Muro defensivo');

  return [...new Set(achievements)].slice(0, 4);
}

function renderClubPointsRanking(rows = getPlayerScoreRows()) {
  const container = $('clubPointsRanking');
  if (!container) return;
  const withPoints = rows.filter((row) => row.points > 0);
  if (!withPoints.length) {
    container.innerHTML = '<p class="empty-state">Aún no hay datos suficientes para el ranking global.</p>';
    return;
  }
  const leader = Math.max(1, withPoints[0].points);
  container.innerHTML = `
    <div class="points-ranking">
      ${withPoints.slice(0, 8).map((row, index) => `
        <article class="points-row">
          <span class="points-row__pos">${index + 1}</span>
          <div>
            <strong>${escapeHtml(row.name)}</strong>
            <small>${row.goals}G · ${row.assists}A · ${row.mvp}MVP · ${row.confirmed}Conv</small>
            <span class="points-row__bar"><span style="width:${Math.max(8, Math.round((row.points / leader) * 100))}%"></span></span>
          </div>
          <em>${row.points}</em>
        </article>
      `).join('')}
    </div>
  `;
}

function computeRivalSummaries() {
  const map = new Map();
  getMatches().forEach((match) => {
    const rival = match.rival || 'Rival';
    if (!map.has(rival)) {
      map.set(rival, { name: rival, played: 0, upcoming: 0, won: 0, drawn: 0, lost: 0, gf: 0, gc: 0 });
    }
    const item = map.get(rival);
    const [homeGoals, awayGoals] = getMatchResultTuple(match);
    if (homeGoals == null || awayGoals == null) {
      if (new Date(match.date) >= new Date()) item.upcoming += 1;
      return;
    }
    const interGoals = match.home ? homeGoals : awayGoals;
    const rivalGoals = match.home ? awayGoals : homeGoals;
    item.played += 1;
    item.gf += interGoals;
    item.gc += rivalGoals;
    if (interGoals > rivalGoals) item.won += 1;
    else if (interGoals === rivalGoals) item.drawn += 1;
    else item.lost += 1;
  });
  return [...map.values()].sort((a, b) => (b.played + b.upcoming) - (a.played + a.upcoming) || a.name.localeCompare(b.name));
}

function renderRivalsBlock() {
  const container = $('clubRivals');
  if (!container) return;
  const rivals = computeRivalSummaries();
  if (!rivals.length) {
    container.innerHTML = '<p class="empty-state">Aún no hay rivales en el calendario.</p>';
    return;
  }
  container.innerHTML = `
    <div class="rival-grid">
      ${rivals.map((rival) => `
        <article class="rival-card">
          <img src="${getTeamLogo(rival.name)}" alt="Avatar ${escapeHtml(rival.name)}" />
          <div>
            <strong>${escapeHtml(rival.name)}</strong>
            <small>${rival.played} jugados · ${rival.upcoming} próximos</small>
            <span>${rival.won}-${rival.drawn}-${rival.lost} · GF ${rival.gf} / GC ${rival.gc}</span>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function renderOfficialLeaguePanel() {
  const container = $('officialLeaguePanel');
  if (!container) return;
  const tabs = [
    { id: 'standings', label: 'Clasificación', url: OFFICIAL_LINKS.standings },
    { id: 'calendar', label: 'Calendario', url: OFFICIAL_LINKS.calendar },
    { id: 'club', label: 'Club', url: OFFICIAL_LINKS.club }
  ];
  const active = tabs.find((tab) => tab.id === state.officialLeagueTab) || tabs[0];
  container.innerHTML = `
    <div class="official-access-grid">
      <button type="button" class="official-access-card is-gold" data-action="open-official" data-url="${escapeHtml(OFFICIAL_LINKS.standings)}">
        <span>Clasificación</span>
        <strong>Ver liga oficial</strong>
      </button>
      <button type="button" class="official-access-card" data-action="open-official" data-url="${escapeHtml(OFFICIAL_LINKS.calendar)}">
        <span>Calendario</span>
        <strong>Resultados y jornadas</strong>
      </button>
      <button type="button" class="official-access-card is-club" data-action="open-official" data-url="${escapeHtml(OFFICIAL_LINKS.club)}">
        <span>Club</span>
        <strong>Inter en Apúntamelo</strong>
      </button>
      <button type="button" class="official-access-card is-instagram" data-action="open-official" data-url="${escapeHtml(OFFICIAL_LINKS.instagram)}">
        <span>Instagram</span>
        <strong>@interdeverdunbcn</strong>
      </button>
    </div>
    <p class="official-note">Los enlaces oficiales se abren fuera de la app para verse bien en móvil.</p>
    <div class="official-tabs">
      ${tabs.map((tab) => `<button type="button" class="${tab.id === active.id ? 'is-active' : ''}" data-action="official-tab" data-tab="${tab.id}">${tab.label}</button>`).join('')}
    </div>
    <div class="official-frame-wrap">
      <iframe title="${escapeHtml(active.label)} oficial Apúntamelo" src="${escapeHtml(active.url)}" loading="lazy"></iframe>
    </div>
    <div class="official-fallback">
      <p>Vista previa para escritorio. En móvil usa los botones superiores.</p>
      <button type="button" class="btn btn-gold" data-action="open-official" data-url="${escapeHtml(active.url)}">Abrir ${escapeHtml(active.label.toLowerCase())} oficial</button>
    </div>
  `;
}

function getFeaturedPlayer() {
  // Los puntos se calculan con todos, pero el destacado es siempre un jugador activo.
  const rows = getPlayerScoreRows().filter((row) => isPlayerActive(row) && !isCoach(row));
  return rows.find((row) => row.points > 0) || rows[0] || getActiveFieldPlayers()[0] || null;
}

function getPaymentSettings() {
  return { ...DEFAULT_PAYMENT_SETTINGS, ...(state.payments?.settings || {}) };
}

function formatMoney(value) {
  const number = Number(value || 0);
  return `${number.toLocaleString('es-ES', { maximumFractionDigits: 2 })} €`;
}

function getPaymentRowForPlayer(playerId) {
  return (state.payments.rows || []).find((row) => String(row.player_id) === String(playerId)) || null;
}

function isPaymentExempt(row) {
  return String(row?.notes || '').toLowerCase().includes('[exento]');
}

function getPaymentStatus(row, settings = getPaymentSettings()) {
  if (!row) return { key: 'pending', label: 'Pendiente' };
  if (isPaymentExempt(row)) return { key: 'exempt', label: 'Exento' };
  if (settings.payment_mode === 'split_2') {
    if (row.first_paid && row.second_paid) return { key: 'paid', label: 'Pagado' };
    if (row.first_paid || row.second_paid) return { key: 'partial', label: 'Parcial' };
    return { key: 'pending', label: 'Pendiente' };
  }
  return row.paid_full || row.first_paid ? { key: 'paid', label: 'Pagado' } : { key: 'pending', label: 'Pendiente' };
}

function hasAnyPayment(row) {
  return Boolean(row?.paid_full || row?.first_paid || row?.second_paid);
}

// Jugadores que cuentan en el resumen de cuotas: los activos y, de los de baja,
// solo los que ya pagaron algo (ese dinero sí se cobró).
function getPaymentSummaryPlayers() {
  return getPlayers().filter((player) => isPlayerActive(player) || hasAnyPayment(getPaymentRowForPlayer(player.id)));
}

function computePaymentsSummary() {
  const settings = getPaymentSettings();
  const players = getPaymentSummaryPlayers();
  let expected = 0;
  let collected = 0;
  let paid = 0;
  let pending = 0;

  players.forEach((player) => {
    const row = getPaymentRowForPlayer(player.id);
    const status = getPaymentStatus(row, settings);
    if (status.key === 'exempt') return;
    expected += Number(settings.total_amount || 0);
    if (settings.payment_mode === 'split_2') {
      if (row?.first_paid) collected += Number(settings.first_payment_amount || 0);
      if (row?.second_paid) collected += Number(settings.second_payment_amount || 0);
    } else if (row?.paid_full || row?.first_paid) {
      collected += Number(settings.total_amount || 0);
    }
    if (status.key === 'paid') paid += 1;
    else pending += 1;
  });

  return { expected, collected, pendingAmount: Math.max(0, expected - collected), paid, pending };
}

async function loadPaymentsData(force = false) {
  if (!supabaseClient || !isAdmin()) return;
  if (!force && ['loading', 'ready', 'missing'].includes(state.payments.status)) return;
  state.payments.status = 'loading';

  try {
    const { data: settingsRows, error: settingsError } = await supabaseClient
      .from('payment_settings')
      .select('*')
      .eq('season', PAYMENT_SEASON)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (settingsError) throw settingsError;

    const settings = settingsRows?.[0] || null;
    const { data: paymentRows, error: rowsError } = await supabaseClient
      .from('player_payments')
      .select('*')
      .eq('season', PAYMENT_SEASON);
    if (rowsError) throw rowsError;

    state.payments = {
      status: 'ready',
      settings,
      rows: paymentRows || [],
      error: ''
    };
  } catch (error) {
    console.warn('[payments] unavailable', error);
    state.payments = {
      status: isMissingOptionalSchemaError(error) ? 'missing' : 'error',
      settings: null,
      rows: [],
      error: error?.message || 'Pagos no disponible'
    };
  }

  // Al llegar las cuotas, repinta Staff (antes solo miraba #admin y #staff/cuotas no se refrescaba).
  if (isAdminViewHash()) renderAdmin();
}

function readPaymentSettingsInputs() {
  const mode = $('paymentMode')?.value === 'split_2' ? 'split_2' : 'single';
  const total = Number($('paymentTotalAmount')?.value || DEFAULT_PAYMENT_SETTINGS.total_amount);
  const firstAmount = mode === 'split_2'
    ? Number($('paymentFirstAmount')?.value || 0)
    : total;
  const secondAmount = mode === 'split_2'
    ? Number($('paymentSecondAmount')?.value || 0)
    : 0;
  return {
    season: PAYMENT_SEASON,
    total_amount: total,
    payment_mode: mode,
    first_payment_amount: firstAmount,
    second_payment_amount: secondAmount,
    first_due_date: $('paymentFirstDueDate')?.value || null,
    second_due_date: $('paymentSecondDueDate')?.value || null
  };
}

async function savePaymentSettings() {
  if (!isAdmin()) return showToast('Solo admin', 'error');
  if (!supabaseClient) return showToast('Supabase no disponible', 'error');
  const nextSettings = readPaymentSettingsInputs();

  try {
    const existingId = state.payments.settings?.id;
    const query = existingId
      ? supabaseClient.from('payment_settings').update(nextSettings).eq('id', existingId).select().single()
      : supabaseClient.from('payment_settings').insert(nextSettings).select().single();
    const { data, error } = await query;
    if (error) throw error;
    state.payments.settings = data;
    await loadPaymentsData(true);
    showToast('Cuota guardada', 'success');
  } catch (error) {
    console.error('[payments] save settings error', error);
    showToast(isMissingOptionalSchemaError(error) ? 'Ejecuta el SQL de módulos primero' : (error.message || 'No se pudo guardar pagos'), 'error');
  }
}

async function updatePlayerPayment(playerId, action) {
  if (!isAdmin()) return showToast('Solo admin', 'error');
  if (!supabaseClient) return showToast('Supabase no disponible', 'error');
  if (state.payments.status !== 'ready') return showToast('Ejecuta el SQL de módulos primero', 'error');

  let settings = state.payments.settings;
  if (!settings?.id) {
    await savePaymentSettings();
    settings = state.payments.settings;
    if (!settings?.id) return;
  }

  const current = getPaymentRowForPlayer(playerId) || {};
  let firstPaid = Boolean(current.first_paid);
  let secondPaid = Boolean(current.second_paid);
  let notes = String(current.notes || '').replace(/\s*\[exento\]\s*/gi, '').trim();

  if (action === 'paid') {
    firstPaid = true;
    secondPaid = settings.payment_mode === 'split_2' ? true : false;
  } else if (action === 'pending') {
    firstPaid = false;
    secondPaid = false;
  } else if (action === 'first') {
    firstPaid = !firstPaid;
  } else if (action === 'second') {
    secondPaid = !secondPaid;
  } else if (action === 'exempt') {
    firstPaid = false;
    secondPaid = false;
    notes = `${notes ? `${notes} ` : ''}[exento]`;
  }

  const paidFull = settings.payment_mode === 'split_2' ? (firstPaid && secondPaid) : firstPaid;
  const payload = {
    player_id: playerId,
    season: PAYMENT_SEASON,
    payment_settings_id: settings.id,
    first_paid: firstPaid,
    second_paid: secondPaid,
    paid_full: paidFull,
    notes,
    updated_by: getSessionUser()?.id || null
  };

  try {
    const { error } = await supabaseClient
      .from('player_payments')
      .upsert(payload, { onConflict: 'player_id,season' });
    if (error) throw error;
    await loadPaymentsData(true);
    showToast('Pago actualizado', 'success');
  } catch (error) {
    console.error('[payments] row update error', error);
    showToast(error.message || 'No se pudo actualizar el pago', 'error');
  }
}

function renderHomeFeaturedPlayer() {
  const container = $('homeFeaturedPlayer');
  if (!container) return;
  const player = getFeaturedPlayer();
  if (!player) {
    container.innerHTML = '<p class="empty-state">Aún no hay jugador destacado.</p>';
    return;
  }
  const achievements = getPlayerAchievements(player, getPlayerScoreRows());
  container.innerHTML = `
    <button type="button" class="featured-player" data-action="open-player" data-player-id="${player.id}">
      <div class="squad-shirt"><span>${player.dorsal || '-'}</span></div>
      <div>
        <span>Jugador destacado</span>
        <strong>${escapeHtml(player.name)}</strong>
        <small>${player.goals || player.stats?.goles || 0}G · ${player.assists || player.stats?.asistencias || 0}A · ${getPlayerMvpCount(player.id)}MVP</small>
        ${achievements.length ? `<em>${escapeHtml(achievements[0])}</em>` : ''}
      </div>
    </button>
  `;
}

function renderClubHonours() {
  const container = $('clubHonours');
  if (!container) return;
  container.innerHTML = `
    <section class="honours-showcase">
      <div class="honours-showcase__hero">
        <img src="escudo-2026.png" alt="Escudo del Inter de Verdun" />
        <div>
          <span>Palmarés del Club</span>
          <h3>De competir a dominar Canyelles.</h3>
          <p>La vitrina celeste, blanca y dorada del Inter de Verdun.</p>
        </div>
      </div>
      <div class="honours-grid">
        ${CLUB_HONOURS.map((honour) => `
          <article class="honour-card is-${escapeHtml(honour.type)}">
            <span class="honour-card__icon">${honour.type === 'runner_up' ? '🥈' : '🏆'}</span>
            <div>
              <strong>${escapeHtml(honour.title)}</strong>
              <small>${escapeHtml(honour.competition)} · ${escapeHtml(honour.season)}</small>
              <p>${escapeHtml(honour.description)}</p>
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function getSessionUser() {
  const user = state.session?.user;
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    displayName: state.profile?.display_name || (user.email || 'jugador').split('@')[0],
    role: state.profile?.role || null,
    profileId: state.profile?.id || user.id,
    playerId: state.profile?.player_id ? String(state.profile.player_id) : null
  };
}

// Staff = admin o entrenador (profiles.role). Plantilla y cuotas siguen siendo de isAdmin().
function isStaff() {
  const role = String(state.profile?.role || '').trim().toLowerCase();
  return role === 'admin' || role === 'coach';
}

// --- Fechas en hora de Madrid (I5): misma regla que attendance_deadline() en Supabase ---
function getMadridParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  return { y: value.year, m: value.month, d: value.day, h: value.hour, mi: value.minute, s: value.second };
}

function madridLocalToDate(y, m, d, h, mi, s) {
  const guess = Date.UTC(y, m - 1, d, h, mi, s);
  const p = getMadridParts(new Date(guess));
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - guess;
  return new Date(guess - offset);
}

// Cierre de la convocatoria: el fijado por el staff o el jueves anterior a las 23:59:59 (Madrid).
function getAttendanceDeadline(match) {
  if (!match) return null;
  if (match.attendanceClosesAt) return new Date(match.attendanceClosesAt);
  const matchDate = new Date(match.date);
  if (Number.isNaN(matchDate.getTime())) return null;
  const local = getMadridParts(matchDate);
  const weekday = new Date(Date.UTC(local.y, local.m - 1, local.d)).getUTCDay();
  const isoWeekday = weekday === 0 ? 7 : weekday;
  const daysBack = ((isoWeekday - 4 + 7) % 7) || 7;
  const thursday = new Date(Date.UTC(local.y, local.m - 1, local.d - daysBack));
  return madridLocalToDate(thursday.getUTCFullYear(), thursday.getUTCMonth() + 1, thursday.getUTCDate(), 23, 59, 59);
}

function isAttendanceOpen(match) {
  const deadline = getAttendanceDeadline(match);
  return !deadline || Date.now() < deadline.getTime();
}

// ===== Paso 8 · Jornada automática (D5) =====
// Sin tareas programadas: todo se calcula por fecha, en hora de Madrid.

// ¿Ha llegado ya la hora del partido? Sin fecha válida cuenta como empezado (igual que Supabase).
function hasMatchStarted(match, now = Date.now()) {
  const kickoff = new Date(match?.date).getTime();
  return Number.isNaN(kickoff) || now >= kickoff;
}

// Cambio de jornada: a las 09:00 del día siguiente al partido (el sábado para los del viernes).
function getMatchSwitchTime(match) {
  const p = getMadridParts(new Date(match.date));
  const nextDay = new Date(Date.UTC(p.y, p.m - 1, p.d + 1));
  return madridLocalToDate(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), 9, 0, 0);
}

// Partido activo para Inicio, Convocatoria y Alineación: el que ya ha empezado hasta su
// cambio de jornada; después, el siguiente. Sin próximo partido, nada (como antes).
function getActiveMatch(now = Date.now()) {
  const last = getLastPlayedMatch(now);
  if (last && now < getMatchSwitchTime(last).getTime()) return last;
  return getNextMatch(now) || getUpcomingMatch() || null;
}

// ===== Ideas para el partido =====
// Plazo: se abre el día siguiente al partido anterior a las 09:00 (Madrid) y se cierra a la
// hora del partido. Es la misma regla que public.match_ideas_opens_at() en Supabase.
const IDEA_MAX_LENGTH = 300;
const IDEA_CLOSED_MESSAGE = 'El partido ya ha empezado: las ideas están cerradas';
const IDEA_STALE_MESSAGE = 'Tu idea ha cambiado en otro móvil: revísala y vuelve a guardar';
const IDEA_HIDDEN_MESSAGE = 'Esta idea la ha quitado el staff: no se puede borrar';
const IDEA_EXAMPLES = [
  'Presionar arriba los primeros 10 minutos',
  'Salir rápido por la banda izquierda',
  'Ojo con su 9: marcaje al hombre',
  'Más balón al pie, menos pelotazo',
  'Cerrar el centro y dejarles las bandas',
  'Hablar mucho atrás en cada balón parado',
  'Si vamos ganando, juntar líneas y aguantar',
  'Tirar más desde fuera: su portero sale mal',
  'Cambios cada 10 minutos para llegar frescos',
  'Primer pase rápido al pivote para salir'
];

function getIdeasWindow(match) {
  const kickoff = new Date(match?.date).getTime();
  if (!match || Number.isNaN(kickoff)) return { opensAt: null, closesAt: null };
  const previous = getMatches()
    .filter((m) => isUuid(m.id) && new Date(m.date).getTime() < kickoff)
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  return { opensAt: previous ? getMatchSwitchTime(previous) : null, closesAt: new Date(kickoff) };
}

function isIdeasOpen(match, now = Date.now()) {
  const { opensAt, closesAt } = getIdeasWindow(match);
  if (!closesAt) return false;
  return (!opensAt || now >= opensAt.getTime()) && now < closesAt.getTime();
}

// Cuenta caracteres como Postgres (char_length): un emoji es 1.
function ideaLength(text) {
  return [...String(text || '').trim()].length;
}

function isMissingTableError(error) {
  const message = String(error?.message || '').toLowerCase();
  return error?.code === '42P01' || error?.code === 'PGRST205'
    || message.includes('could not find the table') || message.includes('does not exist');
}

// Lee las ideas de un partido sin tocar el estado de Home (la ficha del partido la usa aparte).
async function fetchMatchIdeas(matchId) {
  if (!supabaseClient || !isUuid(matchId)) return { rows: [], status: 'error' };
  const { data, error } = await supabaseClient
    .from('match_ideas')
    .select('id,match_id,user_id,body,created_at,updated_at,hidden_at')
    .eq('match_id', matchId)
    .order('updated_at', { ascending: false });
  if (error) {
    const status = isMissingTableError(error) ? 'missing' : 'error';
    if (status === 'error') console.error('[ideas] carga', error);
    return { rows: [], status };
  }
  return { rows: data || [], status: 'ready' };
}

// Ideas del partido de Home (state.ideas). Solo escribe la carga más reciente.
async function loadMatchIdeas(matchId) {
  if (!supabaseClient || !isUuid(matchId)) return;
  const ideas = state.ideas;
  const token = Symbol('ideas');
  ideas.loadToken = token;
  if (ideas.matchId !== matchId) ideas.rows = null;
  ideas.matchId = matchId;
  ideas.status = 'loading';
  const { rows, status } = await fetchMatchIdeas(matchId);
  if (state.ideas !== ideas || ideas.loadToken !== token) return; // otra carga más reciente o sesión cerrada
  ideas.rows = rows;
  ideas.status = status;
}

// Al cerrar sesión: nada de la cuenta anterior (borradores, ideas quitadas) pasa a la siguiente.
function resetIdeasState() {
  state.ideas = { matchId: null, rows: null, status: 'idle', drafts: {} };
}

// Al refrescar los datos (volver a la app): recargar las ideas sin vaciar la lista mientras tanto.
function markIdeasStale() {
  if (state.ideas.status !== 'missing') state.ideas.status = 'idle';
}

async function saveMyIdea(matchId, text) {
  const userId = getSessionUser()?.id;
  const match = getMatches().find((m) => m.id === matchId);
  if (!supabaseClient || !isUuid(matchId) || !userId || !match) {
    showToast('No se pudo guardar la idea', 'error');
    return false;
  }
  if (!isIdeasOpen(match)) {
    showToast(IDEA_CLOSED_MESSAGE, 'error');
    return false;
  }
  const body = String(text || '').trim();
  if (ideaLength(body) > IDEA_MAX_LENGTH) {
    showToast(`Máximo ${IDEA_MAX_LENGTH} caracteres`, 'error');
    return false;
  }
  if (state.ideas.matchId !== matchId || !Array.isArray(state.ideas.rows)) await loadMatchIdeas(matchId);
  const mine = (state.ideas.rows || []).find((row) => row.user_id === userId);
  if (!body && !mine) {
    delete state.ideas.drafts[matchId];
    return true;
  }
  // Borrar y volver a escribir dejaría visible una idea que el staff ha quitado.
  if (!body && mine?.hidden_at) {
    showToast(IDEA_HIDDEN_MESSAGE, 'error');
    return false;
  }
  const table = supabaseClient.from('match_ideas');
  const request = !body
    ? table.delete().eq('id', mine.id).select('id')
    : mine
      ? table.update({ body }).eq('id', mine.id).select('id')
      : table.insert({ match_id: matchId, user_id: userId, body }).select('id');
  const { data, error } = await request;
  // Con RLS, cambiar o borrar fuera de plazo no da error: no toca ninguna fila. Tampoco la
  // toca si la idea cambió en otro móvil. Se recarga y el mensaje depende del plazo.
  if (error || !data?.length) {
    if (error) console.error('[ideas] guardar', error);
    await loadMatchIdeas(matchId);
    let message = 'No se pudo guardar la idea';
    if (!isIdeasOpen(match) || (error && isRlsPermissionError(error))) message = IDEA_CLOSED_MESSAGE;
    else if (!error || error.code === '23505') message = IDEA_STALE_MESSAGE;
    showToast(message, 'error');
    return false;
  }
  delete state.ideas.drafts[matchId];
  showToast(body ? 'Idea guardada' : 'Idea borrada', 'success');
  await loadMatchIdeas(matchId);
  return true;
}

async function setIdeaHidden(ideaId, hidden) {
  if (!supabaseClient || !ideaId) return false;
  const { error } = await supabaseClient.rpc('set_match_idea_hidden', { p_idea_id: ideaId, p_hidden: Boolean(hidden) });
  if (error) {
    console.error('[ideas] quitar', error);
    showToast(isRlsPermissionError(error) ? 'Solo el staff puede quitar ideas' : 'No se pudo cambiar la idea', 'error');
    return false;
  }
  showToast(hidden ? 'Idea quitada' : 'Idea visible otra vez', 'success');
  if (state.ideas.matchId) await loadMatchIdeas(state.ideas.matchId);
  return true;
}

// «#10 dani» (jugador vinculado a la cuenta); si no hay, el nombre de la cuenta.
function getIdeaAuthor(userId) {
  const profile = (state.staff.profiles || []).find((p) => p.id === userId);
  const player = profile?.player_id ? (state.data?.players || []).find((p) => p.id === profile.player_id) : null;
  if (player) return { label: `${player.dorsal ? `#${player.dorsal} ` : ''}${player.name}`, isCoach: isCoach(player) };
  return { label: profile?.display_name || 'Jugador', isCoach: String(profile?.role || '').toLowerCase() === 'coach' };
}

// Tres ejemplos de guía, siempre los mismos para el mismo partido.
function getIdeaExamples(matchId) {
  const start = Math.abs(hashString(matchId || '')) % IDEA_EXAMPLES.length;
  return [0, 3, 7].map((offset) => IDEA_EXAMPLES[(start + offset) % IDEA_EXAMPLES.length]);
}

// «miércoles, 21:14» en hora de Madrid.
function formatIdeaTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', hour: '2-digit', minute: '2-digit' });
}

// options.rows / options.status: filas propias (la ficha del partido las carga aparte).
function renderIdeasBoard(match, { readOnly = false, rows: ownRows = null, status: ownStatus = null } = {}) {
  const status = ownStatus || state.ideas.status;
  if (!match || status === 'missing') {
    return renderTacticalInsight(getFormationForMatch(match?.id), { compact: true, title: 'Plan de partido' });
  }
  const userId = getSessionUser()?.id;
  const { opensAt, closesAt } = getIdeasWindow(match);
  const now = Date.now();
  const open = isIdeasOpen(match, now);
  const canWrite = !readOnly && open && Boolean(userId);
  const loaded = Array.isArray(ownRows) || (state.ideas.matchId === match.id && Array.isArray(state.ideas.rows));
  const rows = Array.isArray(ownRows) ? ownRows : (loaded ? state.ideas.rows : []);
  const staff = isStaff();
  const mine = rows.find((row) => row.user_id === userId);
  const round = getMatchRound(match);
  const visible = rows.filter((row) => !row.hidden_at);

  let form = '';
  if (canWrite) {
    const draft = state.ideas.drafts[match.id] ?? mine?.body ?? '';
    const examples = getIdeaExamples(match.id);
    form = `
      <div class="idea-form">
        <label for="ideaInput">Tu idea</label>
        <textarea id="ideaInput" rows="3" data-match-id="${match.id}" placeholder="Ej.: ${escapeHtml(examples[0])}">${escapeHtml(draft)}</textarea>
        ${draft.trim() ? '' : `<p class="idea-examples">Ejemplos: «${escapeHtml(examples[1])}» · «${escapeHtml(examples[2])}»</p>`}
        <div class="idea-form__actions">
          <span id="ideaCount" class="idea-count">${ideaLength(draft)}/${IDEA_MAX_LENGTH}</span>
          <button type="button" class="btn btn-primary" data-action="idea-save" data-match-id="${match.id}" ${loaded ? '' : 'disabled'}>Guardar</button>
        </div>
      </div>`;
  } else if (!readOnly) {
    // Cerrado con algo escrito sin guardar: que se pueda leer y copiar.
    const pending = String(state.ideas.drafts[match.id] || '').trim();
    const mineBody = rows.find((row) => row.user_id === userId)?.body || '';
    if (pending && pending !== mineBody.trim()) {
      form = `<div class="idea-pending"><span>Tu texto sin guardar</span><p class="idea-text">${escapeHtml(pending)}</p></div>`;
    }
  }

  let list;
  if (!loaded && status !== 'error') list = '<p class="muted idea-empty">Cargando ideas…</p>';
  else if (status === 'error' && (ownStatus || state.ideas.matchId === match.id)) list = '<p class="muted idea-empty">No se pudieron cargar las ideas.</p>';
  else if (!rows.length) list = `<p class="muted idea-empty">${canWrite ? 'Todavía no hay ideas. ¡Sé el primero!' : 'No hay ideas para este partido.'}</p>`;
  else {
    list = `<ul class="idea-list">${rows.map((row) => {
      const author = getIdeaAuthor(row.user_id);
      const edited = new Date(row.updated_at) - new Date(row.created_at) > 1000;
      const hidden = Boolean(row.hidden_at);
      const action = staff && !readOnly
        ? `<button type="button" class="btn btn-secondary idea-hide-btn" data-action="${hidden ? 'idea-show' : 'idea-hide'}" data-idea-id="${row.id}">${hidden ? 'Volver a mostrar' : 'Quitar'}</button>`
        : '';
      return `
        <li class="idea-item ${hidden ? 'is-hidden' : ''}">
          <div class="idea-meta">
            <strong>${escapeHtml(author.label)}</strong>${author.isCoach ? ' · Entrenador' : ''} · ${escapeHtml(formatIdeaTime(row.updated_at))}${edited ? ' · editada' : ''}${hidden ? ' · <em>Quitada por el staff</em>' : ''}
          </div>
          <p class="idea-text">${escapeHtml(row.body)}</p>
          ${action}
        </li>`;
    }).join('')}</ul>`;
  }

  let footer;
  if (closesAt && now >= closesAt.getTime()) footer = 'Cerrado: empezó el partido';
  else if (opensAt && now < opensAt.getTime()) footer = `Se abre el ${formatMadridDeadline(opensAt)}`;
  else footer = `se puede escribir hasta el ${formatMadridDeadline(closesAt)}`;
  const count = loaded ? `${visible.length} ${visible.length === 1 ? 'idea' : 'ideas'} · ` : '';

  return `
    <section class="ideas-board">
      <div class="ideas-board__head">
        <span class="tactical-card__eyebrow">Plan de partido</span>
        <strong>${round ? `J${round} · ` : ''}vs ${escapeHtml(match.rival || 'rival')}</strong>
      </div>
      ${form}
      ${list}
      <p class="idea-footer">${escapeHtml(count + footer)}</p>
    </section>`;
}

// Home: tablero del partido activo. Si alguien está escribiendo, no se repinta (salvo force).
function renderHomeIdeas(match, { force = false } = {}) {
  const container = $('homeTacticalPlan');
  if (!container) return;
  if (!force && document.activeElement?.id === 'ideaInput' && container.contains(document.activeElement)) {
    // Se repinta al salir del cuadro (por ejemplo, cuando terminan de cargar las ideas).
    state.ideas.pendingRender = match;
    return;
  }
  state.ideas.pendingRender = null;
  if (!match || !isUuid(match.id)) {
    container.innerHTML = renderTacticalInsight(getFormationForMatch(match?.id), { compact: true, title: 'Plan de partido' });
    return;
  }
  container.innerHTML = renderIdeasBoard(match);
  const input = $('ideaInput');
  input?.addEventListener('blur', () => {
    const pending = state.ideas.pendingRender;
    // Si el foco va al botón Guardar, su clic ya repinta; así no se pierde el clic.
    if (pending) setTimeout(() => { if (document.activeElement?.id !== 'ideaInput' && state.ideas.pendingRender) renderHomeIdeas(pending); }, 250);
  });
  input?.addEventListener('input', () => {
    state.ideas.drafts[match.id] = input.value;
    const counter = $('ideaCount');
    if (counter) {
      counter.textContent = `${ideaLength(input.value)}/${IDEA_MAX_LENGTH}`;
      counter.classList.toggle('is-over', ideaLength(input.value) > IDEA_MAX_LENGTH);
    }
  });
  if (supabaseClient && (state.ideas.matchId !== match.id || state.ideas.status === 'idle')) {
    Promise.all([loadMatchIdeas(match.id), ensureStaffProfiles()]).then(() => renderHomeIdeas(match));
  }
}

// Partido por defecto de Convocatoria y del editor de alineación.
function getDefaultConvocatoriaMatch() {
  const active = getActiveMatch();
  if (active && isUuid(active.id)) return active;
  return getLastPlayedMatch() || getMatches().find((m) => isUuid(m.id)) || active || getMatches()[0] || null;
}

// Cierre de la votación MVP: el del staff o el domingo siguiente al partido a las 23:59:59.
// Es el mismo cálculo que public.mvp_voting_deadline() en Supabase.
function getMvpDeadline(match) {
  if (!match) return null;
  if (match.mvpClosesAt) return new Date(match.mvpClosesAt);
  if (Number.isNaN(new Date(match.date).getTime())) return null;
  return getMatchdayEnd(match);
}

// Abierta desde la hora del partido hasta su cierre (mismo criterio que public.mvp_voting_open()).
function isMvpVotingOpen(match) {
  if (!match) return true;
  const deadline = getMvpDeadline(match);
  return hasMatchStarted(match) && (!deadline || Date.now() < deadline.getTime());
}

// MVP por defecto: el último partido que ha empezado (su votación sigue abierta hasta el domingo).
function getMvpDefaultMatch() {
  return getLastPlayedMatch() || getNextMatch() || getMatches().find((m) => isUuid(m.id)) || null;
}

function getMvpStatusText(match) {
  if (!match) return '';
  const deadline = getMvpDeadline(match);
  if (!hasMatchStarted(match)) return `La votación se abre a la hora del partido (${formatMadridDeadline(new Date(match.date))}).`;
  if (isMvpVotingOpen(match)) return deadline ? `Votación abierta hasta el ${formatMadridDeadline(deadline)}.` : 'Votación abierta.';
  return 'La votación de este partido está cerrada.';
}

function formatMadridDeadline(date) {
  return date.toLocaleString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function isAdmin() {
  return String(state.profile?.role || '').trim().toLowerCase() === 'admin';
}

function getCurrentPlayer() {
  const sessionUser = getSessionUser();
  if (!sessionUser) return null;
  const byProfile = getPlayers().find((p) => p.id === sessionUser.playerId);
  if (byProfile) return byProfile;
  const display = (sessionUser.displayName || '').toLowerCase();
  return getPlayers().find((p) => p.name.toLowerCase() === display) || null;
}

function setProfileBanner(message = '') {
  let banner = $('profileErrorBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'profileErrorBanner';
    banner.style.cssText = 'position:fixed;top:8px;left:8px;right:8px;z-index:9999;background:#fff3cd;color:#664d03;border:1px solid #ffecb5;border-radius:8px;padding:6px 10px;font-size:12px;display:none;';
    document.body.prepend(banner);
  }

  if (!message) {
    banner.textContent = '';
    banner.style.display = 'none';
    return;
  }

  banner.textContent = message;
  banner.style.display = 'block';
}

function refreshAdminUI() {
  renderAdmin();
  route();
  renderAuthDebugPanel();
}

function isDebugUIEnabled() {
  const qs = new URLSearchParams(location.search);
  return qs.get('debug') === '1' || localStorage.getItem('IDV_DEBUG') === '1';
}

async function fetchCurrentProfile(userId) {
  state.profileStatus = 'loading';
  state.profile = null;
  state.profileFetchErrorMessage = '';

  if (!supabaseClient || !userId) {
    state.profileStatus = 'error';
    state.profileFetchErrorMessage = 'Sesión inválida o cliente no disponible';
    return null;
  }

  const { data: profile, error } = await supabaseClient
    .from('profiles')
    .select('id, role, display_name, player_id')
    .eq('id', userId)
    .single();

  if (error) {
    state.profileStatus = 'error';
    state.profileFetchErrorMessage = error.message || 'Error desconocido';
    setProfileBanner('No puedo leer tu perfil (RLS?). Contacta con admin.');
    console.error('[profile] fetch error', error);
    return null;
  }

  state.profile = profile;
  state.profileStatus = 'ready';
  state.profileFetchErrorMessage = '';
  setProfileBanner('');
  if (isDebugUIEnabled()) {
    console.log('[auth-debug] session.user.id:', userId, 'profile.role:', profile.role);
  }
  refreshAdminUI();
  return profile;
}

function renderAuthDebugPanel() {
  const app = $('app');
  if (!app) return;

  const debugEnabled = isDebugUIEnabled();
  if (!debugEnabled) {
    $('authDebugPanel')?.remove();
    return;
  }

  let panel = $('authDebugPanel');
  if (!state.session?.user) {
    if (panel) panel.remove();
    return;
  }

  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'authDebugPanel';
    panel.className = 'card';
    panel.style.cssText = 'margin:0 0 .75rem 0;font-size:.82rem;background:#eef7ff;border:1px solid #cfe6ff;';
    app.prepend(panel);
  }

  panel.classList.remove('hidden');
  panel.innerHTML = [
    '<strong>Debug Auth/Profile</strong>',
    `<div>session.user.id: ${state.session?.user?.id || '-'}</div>`,
    `<div>session.user.email: ${state.session?.user?.email || '-'}</div>`,
    `<div>profile fetch ok: ${state.profileStatus}</div>`,
    `<div>profile.role: ${state.profile?.role || '-'}</div>`,
    `<div>computedIsAdmin: ${String(isAdmin())}</div>`,
    `<div>profile fetch error: ${state.profileFetchErrorMessage || '-'}</div>`
  ].join('');
}

function route() {
  const hash = window.location.hash.replace('#', '') || 'home';
  // #staff y #staff/<pestaña> usan la vista Staff; el antiguo #admin también lleva a ella.
  const isAdminHash = isAdminViewHash(hash);
  const adminEnabled = state.profileStatus === 'ready' && isStaff();
  const view = isAdminHash ? (adminEnabled ? 'admin' : 'home') : hash;

  document.querySelectorAll('.view').forEach((el) => el.classList.toggle('active', el.dataset.view === view));
  document.querySelectorAll('.bottom-nav a').forEach((el) => {
    const isActive = el.dataset.tab === view;
    el.classList.toggle('active', isActive);
    if (isActive) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  // En Home la cabecera deja libre la parte de arriba para que se vea el escudo del fondo.
  $('app')?.classList.toggle('is-home', view === 'home');
}

function renderHome() {
  state.teamStats = state.teamStats || { tab: 'goals', attendanceStatus: 'idle', attendanceByPlayerId: null };
  const players = getPlayers();
  if (!players.length) {
    renderTeamStatsBlock();
    $('topMvpList').innerHTML = '<li class="empty-state">Sin datos de MVP todavía.</li>';
    $('lineupHomeMessage').textContent = 'Alineación aún no publicada';
    if ($('lineupHomeSubmessage')) $('lineupHomeSubmessage').textContent = 'Se mostrará aquí cuando el cuerpo técnico la publique.';
    $('lineupFieldHome').classList.add('hidden');
    $('lineupFieldHome').innerHTML = '';
    $('nextMatchText').textContent = 'Sin partido próximo';
    if ($('nextMatchMeta')) $('nextMatchMeta').textContent = 'Cuando haya fecha confirmada la verás aquí.';
    if ($('homeMatchCard')) $('homeMatchCard').innerHTML = renderMatchdayCard(null);
    if ($('homeTacticalPlan')) $('homeTacticalPlan').innerHTML = renderTacticalInsight(null, { compact: true, title: 'Plan de partido' });
    renderHomeClubPulse(null);
    renderHomeAttendanceSummary(null);
    renderHomeLastMatch();
    renderHomeFeaturedPlayer();
    $('goConfirmBtn').textContent = 'Ir a Convocatoria';
    return;
  }

  const me = getCurrentPlayer() || players[0];
  // Paso 8 (D5): el partido del viernes sigue en Inicio hasta el sábado a las 09:00.
  const nextMatch = getActiveMatch();
  if ($('homeMatchTitle')) {
    $('homeMatchTitle').textContent = nextMatch && hasMatchStarted(nextMatch) ? 'Partido de la jornada' : 'Próximo partido';
  }
  const votes = getVotesTotals();
  const ranking = players
    .map((p) => ({ ...p, totalMvp: (votes[p.id] || 0) }))
    .filter((p) => (isPlayerActive(p) && !isCoach(p)) || p.totalMvp > 0)
    .sort((a, b) => b.totalMvp - a.totalMvp);

  renderTeamStatsBlock();
  maybeLoadTeamAttendanceTotals();
  renderHomeClubPulse(nextMatch);
  renderHomeAttendanceSummary(nextMatch);
  if (nextMatch?.id) maybeLoadHomeAttendanceSummary(nextMatch.id);
  renderHomeLastMatch();
  renderHomeFeaturedPlayer();

  if ($('homeMatchCard')) $('homeMatchCard').innerHTML = renderMatchdayCard(nextMatch, { hero: true });
  $('nextMatchText').textContent = nextMatch ? `vs ${nextMatch.rival}` : 'Sin partido próximo';
  if ($('nextMatchMeta')) {
    $('nextMatchMeta').textContent = nextMatch
      ? `${formatDate(nextMatch.date)} · ${nextMatch.home ? 'Casa' : 'Fuera'} · ${nextMatch.venue || 'Velòdrom F7'}`
      : 'Aún no hay rival, fecha y campo cargados.';
  }

  const canConfirmNextMatch = Boolean(nextMatch && isUuid(nextMatch.id));
  const meStatus = canConfirmNextMatch && state.selectedMatchId === nextMatch.id
    ? getConvocatoriaStatusForPlayer(me.id)
    : 'pending';
  const nextMatchClosed = canConfirmNextMatch && !isAttendanceOpen(nextMatch) && !isStaff();
  $('goConfirmBtn').textContent = !canConfirmNextMatch
    ? 'Ir a Convocatoria'
    : (nextMatchClosed
      ? 'Convocatoria cerrada · Ver lista'
      : (meStatus === 'yes' ? 'Asistencia confirmada · Cambiar' : 'Confirmar asistencia'));

  if ($('homePendingHint')) $('homePendingHint').textContent = '';
  $('topMvpList').innerHTML = ranking.slice(0, 5).map((p, index) => `
    <li class="home-mvp-row">
      <span>${index + 1}</span>
      <strong>${escapeHtml(p.name)}</strong>
      <em>${p.totalMvp}</em>
    </li>
  `).join('') || '<li class="empty-state">Sin votos aún.</li>';
  if ($('lineupHomeSubmessage')) $('lineupHomeSubmessage').textContent = nextMatch ? 'Solo lectura · publicación del cuerpo técnico.' : '';
  renderLineupForMatch('lineupFieldHome', 'lineupHomeMessage', nextMatch?.id || null, { emptyMessage: 'Alineación aún no publicada' });
  // Plan de partido: tablero de ideas del partido activo (vuelve a los consejos si no hay tabla).
  renderHomeIdeas(nextMatch);
}

function renderConvocatoria() {
  const matches = getMatches();
  const uuidMatches = matches.filter((m) => isUuid(m.id));
  // Paso 8: sin elección manual, sigue al partido activo (cambia solo el sábado a las 09:00).
  const autoMatch = getDefaultConvocatoriaMatch();
  const autoMatchId = isUuid(autoMatch?.id) ? autoMatch.id : (uuidMatches[0]?.id || null);
  if (!state.selectedMatchId || !isUuid(state.selectedMatchId) || (state.selectedMatchAuto !== false && autoMatchId && state.selectedMatchId !== autoMatchId)) {
    state.selectedMatchId = autoMatchId;
    state.selectedMatchAuto = true;
  }

  if (!uuidMatches.length) {
    $('matchSelector').innerHTML = '';
    $('attendanceList').innerHTML = '<li>No hay partidos con UUID de Supabase para Convocatoria.</li>';
    $('countConfirmados').textContent = 'Voy: 0';
    $('countPendientes').textContent = 'Duda: 0 · Pend: 0';
    $('countBajas').textContent = 'No voy: 0';
    if ($('countCoche')) $('countCoche').textContent = 'En coche: 0';
    return;
  }

  $('matchSelector').innerHTML = uuidMatches.map((m) => `<option value="${m.id}">${formatMatchLabel(m)}</option>`).join('');
  $('matchSelector').value = state.selectedMatchId;

  const players = getActivePlayers().sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999));
  const sessionUser = getSessionUser();
  const authUid = sessionUser?.id;

  console.log('[attendance] selectedMatchId', state.selectedMatchId, typeof state.selectedMatchId);

  if (!isUuid(state.selectedMatchId)) {
    $('attendanceList').innerHTML = '<li>Este partido no tiene UUID de Supabase. Convocatoria solo usa public.attendance.</li>';
    $('countConfirmados').textContent = 'Voy: 0';
    $('countPendientes').textContent = 'Duda: 0 · Pend: 0';
    $('countBajas').textContent = 'No voy: 0';
    if ($('countCoche')) $('countCoche').textContent = 'En coche: 0';

    const debug = $('convocatoriaDebug');
    if (debug && isDebugUIEnabled()) {
      debug.classList.remove('hidden');
      debug.textContent = [
        '[debug/convocatoria]',
        `selectedMatchId: ${state.selectedMatchId || '-'}`,
        `type: ${typeof state.selectedMatchId}`,
        `authUid: ${authUid || '-'}`,
        `playerId: ${sessionUser?.playerId || '-'}`,
        `lastSave: ${state.convocatoria.lastSaveResult || '-'}`
      ].join('\n');
    }
    return;
  }

  if (state.convocatoria.matchId !== state.selectedMatchId) {
    $('attendanceList').innerHTML = '<li>Cargando asistencia...</li>';
    loadConvocatoriaData(state.selectedMatchId).then(() => renderConvocatoria());
    return;
  }

  // Solo jugadores activos con cuenta vinculada: nadie aparece como «sin cuenta».
  const members = getConvocatoriaMembers(players);
  const counts = countConvocatoriaStatuses(members.filter((p) => !isCoach(p)));

  // Cierre de convocatoria (paso 5b): después, el jugador ya no puede cambiar; el staff sí.
  const selectedMatch = getMatches().find((m) => m.id === state.selectedMatchId);
  const deadline = getAttendanceDeadline(selectedMatch);
  const attendanceOpen = isAttendanceOpen(selectedMatch);
  const deadlineEl = $('convocatoriaDeadline');
  if (deadlineEl) {
    deadlineEl.classList.toggle('is-closed', !attendanceOpen);
    deadlineEl.textContent = !deadline
      ? ''
      : (attendanceOpen
        ? `Se cierra el ${formatMadridDeadline(deadline)}.`
        : `Convocatoria cerrada desde el ${formatMadridDeadline(deadline)}.${isStaff() ? ' Como staff puedes seguir cambiándola.' : ''}`);
  }

  const renderRow = (p) => {
    const userId = state.convocatoria.profileIdByPlayerId[p.id];
    const st = getConvocatoriaStatusForPlayer(p.id);
    const isOwnPlayer = p.id === sessionUser?.playerId;
    // Los botones solo salen en la fila propia (el staff cambiará otras desde Staff, paso 5c).
    const isOwnAccount = isOwnPlayer && Boolean(userId) && userId === authUid;
    const showActions = isOwnAccount && (attendanceOpen || isStaff());
    const closedNote = isOwnAccount && !showActions
      ? '<p class="attendance-closed-note">Convocatoria cerrada: ya no puedes cambiar tu respuesta.</p>'
      : '';
    // Paso 7: con «Voy», la fila propia pregunta si viene en coche.
    const car = getConvocatoriaCarForPlayer(p.id);
    const carQuestion = showActions && st === 'yes' && state.convocatoria.carColumn
      ? renderCarQuestion({ action: 'att-car', matchId: state.selectedMatchId, userId, value: car })
      : '';
    const carNote = isOwnAccount && !showActions && car !== null
      ? `<p class="attendance-car-note">${car ? 'Vienes en coche.' : 'Sin coche.'}</p>`
      : '';

    return `<li class="attendance-row ${statusClass(st)} ${isOwnPlayer ? 'is-me' : ''}">
      <div class="attendance-row__main">
        <span class="attendance-row__dorsal">${p.dorsal ? `#${p.dorsal}` : '-'}</span>
        <strong>${escapeHtml(p.name)}${isOwnPlayer ? ' <small>(tú)</small>' : ''}</strong>
        <span class="badge attendance-status ${statusClass(st)}">${statusLabel(st)}</span>
      </div>
      ${closedNote}
      ${carNote}
      ${showActions ? `<div class="att-actions">
        <button type="button" data-action="att" data-player-id="${p.id}" data-user-id="${userId}" data-status="yes">Voy</button>
        <button type="button" data-action="att" data-player-id="${p.id}" data-user-id="${userId}" data-status="maybe">Duda</button>
        <button type="button" data-action="att" data-player-id="${p.id}" data-user-id="${userId}" data-status="no">No voy</button>
      </div>` : ''}
      ${carQuestion}
    </li>`;
  };

  const groupsHtml = groupPlayersBySquadRole(members)
    .filter((group) => group.players.length)
    .map((group) => {
      const groupYes = group.players.filter((p) => getConvocatoriaStatusForPlayer(p.id) === 'yes').length;
      return `<li class="attendance-group">
        <div class="attendance-group__head">
          <h3>${escapeHtml(group.title)}</h3>
          <span class="attendance-group__count">Voy ${groupYes}/${group.players.length}</span>
        </div>
        <ul class="attendance-group__list">${group.players.map(renderRow).join('')}</ul>
      </li>`;
    }).join('');

  $('attendanceList').innerHTML = groupsHtml || '<li class="empty-state">Aún no hay jugadores en la convocatoria.</li>';

  // Los contadores generales cuentan porteros y jugadores; los entrenadores van aparte.
  $('countConfirmados').textContent = `Voy: ${counts.yes}`;
  $('countPendientes').textContent = `Duda: ${counts.maybe} · Pend: ${counts.pending}`;
  $('countBajas').textContent = `No voy: ${counts.no}`;
  // En coche: todos los que van, entrenadores incluidos (para organizar el viaje).
  if ($('countCoche')) {
    $('countCoche').classList.toggle('hidden', !state.convocatoria.carColumn);
    $('countCoche').textContent = `En coche: ${countConvocatoriaCars(members)}`;
  }

  const debug = $('convocatoriaDebug');
  if (debug) {
    if (isDebugUIEnabled()) {
      debug.classList.remove('hidden');
      debug.textContent = [
        '[debug/convocatoria]',
        `selectedMatchId: ${state.selectedMatchId || '-'}`,
        `type: ${typeof state.selectedMatchId}`,
        `authUid: ${authUid || '-'}`,
        `playerId: ${sessionUser?.playerId || '-'}`,
        `lastSave: ${state.convocatoria.lastSaveResult || '-'}`
      ].join('\n');
    } else {
      debug.classList.add('hidden');
      debug.textContent = '';
    }
  }
}

function getCalendarFilters() {
  return [
    { id: 'all', label: 'Todos' },
    { id: 'home', label: 'Casa' },
    { id: 'away', label: 'Fuera' },
    { id: 'upcoming', label: 'Próximos' },
    { id: 'finished', label: 'Finalizados' }
  ];
}

function matchPassesCalendarFilter(match, filter) {
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  const finished = homeGoals != null && awayGoals != null;
  const future = new Date(match.date) >= new Date();
  if (filter === 'home') return Boolean(match.home);
  if (filter === 'away') return !match.home;
  if (filter === 'upcoming') return future && !finished;
  if (filter === 'finished') return finished;
  return true;
}

function renderCalendarFilters() {
  const container = $('calendarFilters');
  if (!container) return;
  const active = state.calendarFilter || 'all';
  container.innerHTML = getCalendarFilters().map((filter) => `
    <button type="button" class="${active === filter.id ? 'is-active' : ''}" data-action="calendar-filter" data-filter="${filter.id}">
      ${escapeHtml(filter.label)}
    </button>
  `).join('');
}

function renderCalendario() {
  const matches = getMatches();
  renderCalendarFilters();
  if (!matches.length) {
    $('calendarList').innerHTML = '<li>No hay partidos cargados todavía.</li>';
    return;
  }

  const filter = state.calendarFilter || 'all';
  const filtered = matches.filter((match) => matchPassesCalendarFilter(match, filter));
  if (!filtered.length) {
    $('calendarList').innerHTML = '<li class="empty-state">No hay partidos para este filtro.</li>';
    return;
  }

  // Jornadas de descanso: en «Todos» siempre y en «Próximos» mientras no hayan pasado.
  const items = filtered.map((match) => ({ time: new Date(match.date).getTime(), match }));
  if (filter === 'all' || filter === 'upcoming') {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    getRestRounds().forEach((rest) => {
      const time = roundDateMs(rest);
      if (filter === 'upcoming' && time < startOfToday.getTime()) return;
      items.push({ time, rest });
    });
  }
  items.sort((a, b) => a.time - b.time);

  $('calendarList').innerHTML = items.map(({ match: m, rest }) => {
    if (rest) {
      // Jornada suspendida por la liga: sin fecha, solo «J14 · Suspendida».
      if (rest.suspended) {
        return `
        <li class="calendar-rest is-suspended">
          <span class="calendar-rest__round">J${rest.round}</span>
          <div>
            <strong>J${rest.round} · Suspendida</strong>
            <small>El Inter no juega esta jornada</small>
          </div>
        </li>
      `;
      }
      const when = new Date(roundDateMs(rest)).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
      return `
        <li class="calendar-rest">
          <span class="calendar-rest__round">J${rest.round}</span>
          <div>
            <strong>Descanso</strong>
            <small>${escapeHtml(when)} · El Inter no juega esta jornada</small>
          </div>
        </li>
      `;
    }
    const display = getMatchDisplay(m);
    return `
      <li class="calendar-match ${display.hasResult ? 'is-final' : 'is-open'}">
        <button type="button" class="calendar-match__button" data-action="open-match" data-id="${m.id}">
          ${renderMatchdayCard(m, { compact: true })}
        </button>
      </li>
    `;
  }).join('');
}

function renderClub() {
  const matches = getMatches();
  let PJ = 0, PG = 0, PE = 0, PP = 0, GF = 0, GC = 0;
  const finishedMatches = [];

  matches.forEach((m) => {
    const [a, b] = getMatchResultTuple(m);
    if (a == null || b == null) return;
    PJ += 1;
    const our = m.home ? a : b;
    const their = m.home ? b : a;
    GF += our;
    GC += their;
    if (our > their) PG += 1;
    else if (our === their) PE += 1;
    else PP += 1;
    finishedMatches.push({ ...m, our, their });
  });

  const diff = GF - GC;
  const recent = finishedMatches
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 5)
    .map((m) => `<span class="form-dot ${m.our > m.their ? 'is-win' : (m.our === m.their ? 'is-draw' : 'is-loss')}">${m.our > m.their ? 'G' : (m.our === m.their ? 'E' : 'P')}</span>`)
    .join('');

  $('clubStats').innerHTML = `
    <section class="club-overview">
      <article class="club-record">
        <small>Balance</small>
        <strong>${PG}-${PE}-${PP}</strong>
        <span>${PJ} partidos jugados</span>
      </article>
      <article class="club-record">
        <small>Goles</small>
        <strong>${GF}:${GC}</strong>
        <span>${diff >= 0 ? '+' : ''}${diff} diferencia</span>
      </article>
      <article class="club-form">
        <small>Racha</small>
        <div>${recent || '<span class="muted">Sin resultados</span>'}</div>
      </article>
      <div class="club-mini-grid">
        ${[
          ['PJ', PJ], ['PG', PG], ['PE', PE], ['PP', PP], ['GF', GF], ['GC', GC]
        ].map(([k, v]) => `<div class="stat-item"><small>${k}</small><strong>${v}</strong></div>`).join('')}
      </div>
    </section>`;
  renderClubHonours();

  // Los rankings usan a todos (también los de baja); la lista de plantilla, solo a los activos.
  const scoreRows = getPlayerScoreRows(getPlayers());
  const players = getActivePlayers().sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999));
  $('squadList').innerHTML = players.length ? players.map((p) => {
    const achievements = getPlayerAchievements(p, scoreRows);
    return `
      <li class="squad-list-item">
        <button type="button" class="squad-card" data-action="open-player" data-player-id="${p.id}">
          <div class="squad-shirt" aria-hidden="true">
            <span>${p.dorsal || '-'}</span>
          </div>
          <div class="squad-card__body">
            <div class="squad-card__top">
              <strong>${escapeHtml(p.name)}</strong>
              <span class="chip">${escapeHtml(getSquadRoleLabel(p))}</span>
            </div>
            <div class="squad-statline">
              <span><strong>${p.stats.goles || 0}</strong> G</span>
              <span><strong>${p.stats.asistencias || 0}</strong> A</span>
              <span><strong>${getPlayerMvpCount(p.id)}</strong> MVP</span>
              <span><strong>${p.stats.amarillas || 0}</strong> TA</span>
              <span><strong>${p.stats.rojas || 0}</strong> TR</span>
            </div>
            ${achievements.length ? `<div class="achievement-strip">${achievements.slice(0, 2).map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>` : ''}
          </div>
        </button>
      </li>`;
  }).join('') : '<li>No hay jugadores cargados todavía.</li>';

  renderClubPointsRanking(scoreRows);
  renderRivalsBlock();
  renderOfficialLeaguePanel();
}

let mvpLoadSeq = 0;

async function loadMvpData(selectedMatchId) {
  state.mvp.selectedMatchId = selectedMatchId || state.mvp.selectedMatchId;
  // Si se lanzan dos cargas a la vez, solo la última escribe el estado.
  // Antes las dos sumaban sobre el mismo objeto y el contador salía doble.
  const loadId = ++mvpLoadSeq;
  const empty = () => ({ votesByPlayerForSelected: {}, votesByMatch: {}, globalTotals: {}, userVotesByMatch: {} });

  if (!supabaseClient) {
    Object.assign(state.mvp, empty());
    return;
  }

  const { data, error } = await supabaseClient
    .from('mvp_votes')
    .select('match_id,voter_user_id,voted_player_id');

  if (loadId !== mvpLoadSeq) return;

  if (error) {
    console.error(error);
    Object.assign(state.mvp, empty());
    showToast(error.message || 'Error cargando votos MVP', 'error');
    return;
  }

  const next = empty();
  const sessionUserId = getSessionUser()?.id;
  (data || []).forEach((row) => {
    const playerId = String(row.voted_player_id || '');
    if (!playerId) return;
    next.globalTotals[playerId] = (next.globalTotals[playerId] || 0) + 1;
    if (row.match_id) {
      const matchId = String(row.match_id);
      if (!next.votesByMatch[matchId]) next.votesByMatch[matchId] = {};
      next.votesByMatch[matchId][playerId] = (next.votesByMatch[matchId][playerId] || 0) + 1;
      if (row.voter_user_id === sessionUserId) {
        next.userVotesByMatch[matchId] = playerId;
      }
    }
    if (state.mvp.selectedMatchId && row.match_id === state.mvp.selectedMatchId) {
      next.votesByPlayerForSelected[playerId] = (next.votesByPlayerForSelected[playerId] || 0) + 1;
    }
  });
  Object.assign(state.mvp, next);
}

async function resolveMvpPayload(matchId, playerId) {
  const { data: match, error: matchError } = await supabaseClient
    .from('matches')
    .select('id')
    .eq('id', matchId)
    .maybeSingle();

  if (matchError) {
    console.error(matchError);
    showToast(matchError.message || 'Error verificando partido MVP', 'error');
    return null;
  }

  if (!match?.id || !isUuid(match.id)) {
    const error = { message: 'Partido MVP inválido (UUID requerido)', code: 'BAD_MATCH_UUID', matchId };
    console.error(error);
    showToast(error.message, 'error');
    return null;
  }

  const { data: player, error: playerError } = await supabaseClient
    .from('players')
    .select('id')
    .eq('id', playerId)
    .maybeSingle();

  if (playerError) {
    console.error(playerError);
    showToast(playerError.message || 'Error verificando jugador MVP', 'error');
    return null;
  }

  if (!player?.id || !isUuid(player.id)) {
    const error = { message: 'Jugador MVP inválido (UUID requerido)', code: 'BAD_PLAYER_UUID', playerId };
    console.error(error);
    showToast(error.message, 'error');
    return null;
  }

  return {
    match_id: match.id,
    voter_user_id: getSessionUser()?.id,
    voted_player_id: player.id
  };
}

async function saveMvpVote(matchId, votedPlayerId) {
  const voteMatch = getMatches().find((m) => m.id === matchId);
  if (!isMvpVotingOpen(voteMatch)) {
    showToast(voteMatch && !hasMatchStarted(voteMatch)
      ? 'La votación MVP se abre a la hora del partido.'
      : 'La votación MVP de este partido está cerrada.', 'error');
    return false;
  }
  // Doble comprobación antes de enviar nada (Supabase lo vuelve a comprobar).
  const blockReason = getMvpVoteBlockReason(votedPlayerId);
  if (blockReason) {
    showToast(blockReason, 'error');
    return false;
  }

  const payload = await resolveMvpPayload(matchId, votedPlayerId);
  if (!payload) return false;

  state.mvp.lastVotePayload = JSON.stringify(payload);
  console.log('MVP vote payload:', payload);

  const { error } = await supabaseClient
    .from('mvp_votes')
    .upsert(payload, { onConflict: 'match_id,voter_user_id' });

  if (error) {
    console.error(error);
    showToast(
      isRlsPermissionError(error)
        ? 'No se puede votar a ese jugador: ni a ti mismo, ni a un entrenador, ni a alguien de baja.'
        : (error.message || 'Error guardando voto MVP'),
      'error'
    );
    return false;
  }

  showToast('Voto registrado', 'success');
  return true;
}

function renderMvp() {
  const matches = getMatches().filter((m) => isUuid(m.id));
  const players = getPlayers().filter((p) => isUuid(p.id));

  if (!matches.length || !players.length) {
    $('mvpMatchSelector').innerHTML = '';
    $('mvpPlayerSelector').innerHTML = '';
    $('mvpRankingList').innerHTML = '<li>Sin datos para MVP todavía.</li>';
    return;
  }

  // Paso 8 (D5): por defecto, el último partido jugado (su votación sigue abierta hasta el
  // domingo a las 23:59); si alguien elige otro a mano, se respeta.
  const autoMvpMatch = getMvpDefaultMatch();
  if (!state.mvp.selectedMatchId || !isUuid(state.mvp.selectedMatchId)
    || (state.mvp.selectedMatchAuto !== false && autoMvpMatch && state.mvp.selectedMatchId !== autoMvpMatch.id)) {
    state.mvp.selectedMatchId = autoMvpMatch?.id || matches[0].id;
    state.mvp.selectedMatchAuto = true;
  }

  if (!matches.length || !players.length) {
    $('mvpMatchSelector').innerHTML = '';
    $('mvpPlayerSelector').innerHTML = '';
    $('mvpRankingList').innerHTML = '<li>Sin datos para MVP todavía.</li>';
    return;
  }

  $('mvpMatchSelector').innerHTML = matches.map((m) => `<option value="${m.id}">${formatMatchLabel(m)}</option>`).join('');
  $('mvpMatchSelector').value = state.mvp.selectedMatchId;
  // Votables: activos, no entrenadores (D15) y nunca uno mismo. Supabase también lo exige.
  const candidates = players.filter((p) => !getMvpVoteBlockReason(p.id));
  $('mvpPlayerSelector').innerHTML = candidates.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');

  // Votos del partido elegido, desde los ya cargados (vale aunque el partido cambie solo).
  const votesForSelected = state.mvp.votesByMatch?.[state.mvp.selectedMatchId] || {};
  // El ranking conserva el histórico: los de baja y entrenadores solo salen si tienen votos.
  const ranking = players
    .map((p) => ({ ...p, total: (state.mvp.globalTotals[p.id] || 0), selectedVotes: votesForSelected[p.id] || 0 }))
    .filter((p) => (isPlayerActive(p) && !isCoach(p)) || p.total > 0)
    .sort((a, b) => b.total - a.total);

  const leaderTotal = Math.max(1, ...ranking.map((p) => Number(p.total || 0)));
  const selectedVotePlayerId = state.mvp.userVotesByMatch?.[state.mvp.selectedMatchId];
  const selectedVotePlayer = players.find((p) => p.id === selectedVotePlayerId);
  const lastMatch = getLastFinishedMatch();
  const lastMvp = getMatchMvpLeaders(lastMatch?.id).slice(0, 3);
  const lastMvpCard = `
    <section class="mvp-last-card">
      <span>MVP último partido</span>
      <strong>${lastMvp.length ? escapeHtml(lastMvp.map((item) => item.name).join(', ')) : 'Aún sin votos'}</strong>
      <small>${lastMatch ? escapeHtml(formatMatchShort(lastMatch)) : 'Cuando haya acta aparecerá aquí.'}</small>
    </section>
  `;
  // Ventana de votación (pasos 5b y 8): desde la hora del partido hasta el domingo a las
  // 23:59 o hasta el cierre del staff. Fuera de ella, botón desactivado y aviso.
  const selectedMvpMatch = matches.find((m) => m.id === state.mvp.selectedMatchId);
  const mvpOpen = isMvpVotingOpen(selectedMvpMatch);
  const mvpStarted = !selectedMvpMatch || hasMatchStarted(selectedMvpMatch);
  if ($('voteBtn')) {
    $('voteBtn').disabled = !mvpOpen;
    $('voteBtn').textContent = mvpOpen ? 'Votar MVP' : (mvpStarted ? 'Votación cerrada' : 'Aún no se vota');
  }
  if ($('voteMessage')) {
    const votedText = selectedVotePlayer ? `Ya has votado a ${selectedVotePlayer.name} en este partido.` : '';
    $('voteMessage').textContent = `${getMvpStatusText(selectedMvpMatch)} ${votedText}`.trim();
  }
  const podium = ranking.slice(0, 3).map((p, index) => `
    <article class="mvp-podium__card is-${index + 1}">
      <span class="mvp-podium__place">${index + 1}</span>
      <strong>${escapeHtml(p.name)}</strong>
      <span>${p.total} MVP</span>
    </article>
  `).join('');

  $('mvpRankingList').innerHTML = `
    ${lastMvpCard}
    <section class="mvp-podium">${podium || '<p class="muted">Sin votos todavía.</p>'}</section>
    <section class="mvp-rank-list">
      ${ranking.map((p, index) => `
        <article class="mvp-rank-row">
          <span class="mvp-rank-row__pos">${index + 1}</span>
          <span class="mvp-rank-row__avatar">${escapeHtml(String(p.name || 'J').charAt(0).toUpperCase() || 'J')}</span>
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <span class="mvp-rank-row__bar"><span style="width:${Math.max(6, Math.round((Number(p.total || 0) / leaderTotal) * 100))}%"></span></span>
          </div>
          <span class="badge">${p.total}</span>
        </article>
      `).join('')}
    </section>
  `;

  const debug = $('mvpDebug');
  if (debug && isDebugUIEnabled()) {
    debug.classList.remove('hidden');
    debug.textContent = [
      '[debug/mvp]',
      `matchId: ${state.mvp.selectedMatchId || '-'}`,
      `authUid: ${getSessionUser()?.id || '-'}`,
      `lastVote: ${state.mvp.lastVotePayload || '-'}`
    ].join('\n');
  } else if (debug) {
    debug.classList.add('hidden');
    debug.textContent = '';
  }
}

function hydrateLineupEditor(matchId, options = {}) {
  const force = Boolean(options.force);
  const sameMatch = state.lineupEditor.selectedMatchId === matchId;
  if (!force && sameMatch && state.lineupEditor.isDirty) return false;

  const assignments = { ...(getLineupAssignments(matchId) || {}) };
  const formation = getFormationForMatch(matchId) || detectFormation(assignments);
  const slots = FORMATIONS[formation].slots;
  const cleaned = {};
  slots.forEach((slot) => {
    if (assignments[slot]) cleaned[slot] = assignments[slot];
  });

  // Al recargar el mismo partido se conserva el puesto elegido (antes volvía a GK).
  const previousSlot = sameMatch ? state.lineupEditor.selectedSlot : null;
  state.lineupEditor.selectedMatchId = matchId;
  state.lineupEditor.formation = formation;
  state.lineupEditor.selectedSlot = slots.includes(previousSlot) ? previousSlot : slots[0];
  state.lineupEditor.assignments = cleaned;
  state.lineupEditor.originalAssignments = { ...cleaned };
  state.lineupEditor.isDirty = false;
  return true;
}

function normalizeAssignmentsForFormation(assignments, formation) {
  const slots = (FORMATIONS[formation] || FORMATIONS['1-2-3-1']).slots;
  const normalized = {};
  const usedPlayers = new Set();
  const sourceEntries = Object.entries(assignments || {}).filter(([, playerId]) => playerId && isUuid(playerId));

  slots.forEach((slot) => {
    const playerId = assignments?.[slot];
    if (playerId && isUuid(playerId) && !usedPlayers.has(playerId)) {
      normalized[slot] = playerId;
      usedPlayers.add(playerId);
    }
  });

  sourceEntries.forEach(([sourceSlot, playerId]) => {
    if (usedPlayers.has(playerId)) return;
    const sourceRole = getSlotRole(sourceSlot);
    const targetSlot = slots.find((slot) => !normalized[slot] && getSlotRole(slot) === sourceRole)
      || slots.find((slot) => !normalized[slot] && slot !== 'GK')
      || slots.find((slot) => !normalized[slot]);
    if (targetSlot) {
      normalized[targetSlot] = playerId;
      usedPlayers.add(playerId);
    }
  });
  return normalized;
}

function assignLineupPlayer(slot, playerIdRaw) {
  const playerId = playerIdRaw || '';
  const assignments = { ...state.lineupEditor.assignments };

  Object.keys(assignments).forEach((key) => {
    if (assignments[key] === playerId) delete assignments[key];
  });

  if (!playerId) {
    delete assignments[slot];
  } else {
    assignments[slot] = playerId;
  }

  state.lineupEditor.assignments = assignments;
  state.lineupEditor.isDirty = true;
}

function isMissingRpcError(error, fnName) {
  const message = String(error?.message || '').toLowerCase();
  return error?.code === 'PGRST202' || (message.includes(fnName) && (message.includes('could not find') || message.includes('does not exist')));
}

// Guarda alineación y formación de una vez con save_lineup() (una sola transacción
// en Supabase). Si la función aún no existe, usa el guardado antiguo en dos pasos.
async function saveLineupForMatch(matchId, nextAssignments, formation) {
  if (!supabaseClient) {
    const error = { message: 'Supabase no disponible', code: 'NO_CLIENT' };
    console.error('[lineups] error', error);
    showToast('Error guardando alineación: ' + error.message, 'error');
    return false;
  }

  if (!isUuid(matchId)) {
    const error = { message: 'match_id inválido para alineación', code: 'BAD_MATCH_ID', matchId };
    console.error('[lineups] error', error);
    showToast('Error guardando alineación: ' + error.message, 'error');
    return false;
  }

  const showLineupSaveError = (error) => {
    console.error('[lineups] save failed', error);
    if (isRlsPermissionError(error)) {
      showToast('Permisos insuficientes (RLS)', 'error');
      return;
    }
    showToast(error?.message ? `No se pudo guardar la alineación: ${error.message}` : 'No se pudo guardar la alineación.', 'error');
  };

  const cleanAssignments = Object.fromEntries(Object.entries(nextAssignments || {})
    .filter(([positionSlot, playerId]) => isUuid(playerId) && String(positionSlot || '').trim()));
  let savedFormation = FORMATIONS[formation] ? formation : null;

  const { error: rpcError } = savedFormation
    ? await supabaseClient.rpc('save_lineup', { p_match_id: matchId, p_formation: savedFormation, p_assignments: cleanAssignments })
    : { error: { code: 'NO_FORMATION' } };

  if (rpcError && !isMissingRpcError(rpcError, 'save_lineup') && rpcError.code !== 'NO_FORMATION') {
    // Fallo real (permisos, puesto no válido...): Supabase no ha cambiado nada.
    showLineupSaveError(rpcError);
    return false;
  }

  if (rpcError) {
    // Supabase sin save_lineup() todavía: guardado antiguo en dos pasos.
    console.warn('[lineups] save_lineup no disponible, guardado en dos pasos', rpcError);
    savedFormation = null;
    const { error: deleteError } = await supabaseClient
      .from('lineups')
      .delete()
      .eq('match_id', matchId);

    if (deleteError) {
      showLineupSaveError(deleteError);
      console.error('[lineups] delete error', deleteError);
      return false;
    }

    const rows = Object.entries(cleanAssignments).map(([positionSlot, playerId]) => ({
      match_id: matchId,
      player_id: playerId,
      position_slot: positionSlot
    }));

    if (rows.length) {
      const { error: insertError } = await supabaseClient
        .from('lineups')
        .insert(rows);

      if (insertError) {
        showLineupSaveError(insertError);
        console.error('[lineups] insert error', insertError);
        return false;
      }
    }
  }

  if (savedFormation) {
    const stored = state.data.matches.find((m) => m.id === matchId);
    if (stored) {
      stored.lineupFormation = savedFormation;
      // Publicar = guardar (paso 5b): Supabase registra autor y fecha; aquí se refleja al momento.
      const published = Object.keys(cleanAssignments).length > 0;
      stored.lineupPublishedAt = published ? new Date().toISOString() : null;
      stored.lineupPublishedBy = published ? (getSessionUser()?.id || null) : null;
    }
  }

  const { data: finalRows, error: finalError } = await supabaseClient
    .from('lineups')
    .select('match_id, player_id, position_slot')
    .eq('match_id', matchId);

  if (finalError) {
    console.error('[lineups] reload error', finalError);
    showToast('Error recargando alineación: ' + (finalError.message || finalError.code), 'error');
    return false;
  }

  state.lineupsByMatch[matchId] = {};
  (finalRows || []).forEach((row) => {
    state.lineupsByMatch[matchId][String(row.position_slot)] = String(row.player_id);
  });

  state.lineupEditor.isDirty = false;
  return true;
}

function renderLineupEditor() {
  const matchSelect = $('lineupMatchSelector');
  const formationToggle = $('lineupFormationToggle');
  const field = $('lineupFieldAdmin');
  const slotSelect = $('lineupSlotSelector');
  const playerSelect = $('lineupPlayerSelectorForSlot');
  if (!matchSelect || !formationToggle || !field || !slotSelect || !playerSelect) return;

  const matches = getMatches().filter((m) => isUuid(m.id));
  if (!matches.length) {
    matchSelect.innerHTML = '';
    field.classList.add('hidden');
    $('lineupAdminMessage').textContent = 'No hay partidos UUID para editar alineación.';
    return;
  }

  if (state.lineupEditor.selectedMatchId && isUuid(state.lineupEditor.selectedMatchId) && matches.some((m) => m.id === state.lineupEditor.selectedMatchId)) {
    hydrateLineupEditor(state.lineupEditor.selectedMatchId);
  } else {
    state.lineupEditor.selectedMatchId = matches[0].id;
    hydrateLineupEditor(state.lineupEditor.selectedMatchId, { force: true });
  }

  matchSelect.innerHTML = matches.map((m) => `<option value="${m.id}">${formatMatchLabel(m)}</option>`).join('');
  matchSelect.value = state.lineupEditor.selectedMatchId;

  const formation = state.lineupEditor.formation;
  const slots = FORMATIONS[formation].slots;
  if (!slots.includes(state.lineupEditor.selectedSlot)) state.lineupEditor.selectedSlot = slots[0];

  formationToggle.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.formation === formation);
  });

  slotSelect.innerHTML = slots.map((slot) => `<option value="${slot}">${slot}</option>`).join('');
  slotSelect.value = state.lineupEditor.selectedSlot;

  const allPlayers = getPlayers().filter((p) => isUuid(p.id));
  const usedPlayers = new Set(Object.values(state.lineupEditor.assignments));
  const currentPlayer = state.lineupEditor.assignments[state.lineupEditor.selectedSlot] || '';
  // Alineables: activos y no entrenadores. Si una alineación antigua tiene a alguien
  // de baja en este puesto, se sigue mostrando para no perderlo al editar.
  // I10: primero los que han dicho «Voy»; el resto se puede elegir igual, con aviso.
  const convocatoriaLoaded = state.convocatoria.matchId === state.lineupEditor.selectedMatchId;
  const saidYes = (p) => !convocatoriaLoaded || getConvocatoriaStatusForPlayer(p.id) === 'yes';
  const available = allPlayers
    .filter((p) => isPlayerActive(p) && !isCoach(p))
    .filter((p) => p.id === currentPlayer || !usedPlayers.has(p.id))
    .sort((a, b) => Number(saidYes(b)) - Number(saidYes(a)));
  const legacyCurrent = currentPlayer && !available.some((p) => p.id === currentPlayer)
    ? allPlayers.find((p) => p.id === currentPlayer)
    : null;
  const optionFor = (p) => `<option value="${p.id}">${escapeHtml(p.name)}${isPlayerActive(p) ? '' : ' (baja)'}${isPlayerActive(p) && !saidYes(p) ? ' · no ha dicho «Voy»' : ''}</option>`;
  const goalkeepers = available.filter(isGoalkeeper);
  const fieldPlayers = available.filter((p) => !isGoalkeeper(p));
  const groupHtml = (label, list) => (list.length ? `<optgroup label="${label}">${list.map(optionFor).join('')}</optgroup>` : '');
  // Portería: primero los porteros; se puede forzar a otro desde el segundo grupo.
  const isGoalSlot = getSlotRole(state.lineupEditor.selectedSlot) === 'GK';
  const groups = isGoalSlot
    ? [groupHtml('Porteros', goalkeepers), groupHtml('Forzar otro', fieldPlayers)]
    : [groupHtml('Jugadores', fieldPlayers), groupHtml('Porteros', goalkeepers)];
  playerSelect.innerHTML = ['<option value="">-- Vaciar slot --</option>', legacyCurrent ? optionFor(legacyCurrent) : '', ...groups].join('');
  playerSelect.value = currentPlayer;

  const editedMatch = matches.find((m) => m.id === state.lineupEditor.selectedMatchId);
  const publishedBy = editedMatch?.lineupPublishedAt
    ? ` · Publicada por ${getProfileName(editedMatch.lineupPublishedBy) || 'staff'} el ${formatMadridShort(editedMatch.lineupPublishedAt)}`
    : '';
  $('lineupAdminMessage').textContent = `Editando ${formatMatchShort(editedMatch)}${publishedBy}`;
  field.classList.remove('hidden');
  renderLineupField(field, state.lineupEditor.assignments, formation, {
    clickable: true,
    selectedSlot: state.lineupEditor.selectedSlot
  });
  const tacticPanel = $('lineupTacticalPanel');
  if (tacticPanel) tacticPanel.innerHTML = renderTacticalInsight(formation, { title: 'Consejos/tácticas' });
}

function renderPaymentsAdminSection() {
  if (state.payments.status === 'idle') loadPaymentsData();
  const settings = getPaymentSettings();
  const summary = computePaymentsSummary();
  const split = settings.payment_mode === 'split_2';
  const players = getActivePlayers();
  const inactivePaidCount = getPaymentSummaryPlayers().filter((player) => !isPlayerActive(player)).length;

  if (state.payments.status === 'missing') {
    return `
      <section class="admin-block card card--accent payments-admin" style="--accent-color:#ffb36b">
        <h3 class="section-title">Pagos / Cuotas</h3>
        <p class="muted">Falta ejecutar la migración <strong>supabase_platform_modules_schema.sql</strong> en Supabase para activar pagos.</p>
      </section>
    `;
  }

  return `
    <section class="admin-block card card--accent payments-admin" style="--accent-color:#ffb36b">
      <div class="admin-section-head">
        <div>
          <h3 class="section-title">Pagos / Cuotas</h3>
          <p class="muted">Solo admin. Los jugadores no pueden marcar pagos.</p>
        </div>
        <span class="acta-pill">${escapeHtml(PAYMENT_SEASON)}</span>
      </div>
      ${state.payments.status === 'loading' ? '<p class="muted">Cargando pagos...</p>' : ''}
      ${state.payments.status === 'error' ? `<p class="error">${escapeHtml(state.payments.error)}</p>` : ''}
      <div class="payment-settings-grid">
        <label><span>Importe total</span><input id="paymentTotalAmount" class="input" type="number" min="0" step="0.01" value="${escapeHtml(settings.total_amount)}" /></label>
        <label><span>Modalidad</span><select id="paymentMode" class="input">
          <option value="single" ${!split ? 'selected' : ''}>Pago único</option>
          <option value="split_2" ${split ? 'selected' : ''}>2 pagos</option>
        </select></label>
        <label><span>Pago 1</span><input id="paymentFirstAmount" class="input" type="number" min="0" step="0.01" value="${escapeHtml(settings.first_payment_amount)}" /></label>
        <label><span>Pago 2</span><input id="paymentSecondAmount" class="input" type="number" min="0" step="0.01" value="${escapeHtml(settings.second_payment_amount)}" /></label>
        <label><span>Fecha límite 1</span><input id="paymentFirstDueDate" class="input" type="date" value="${escapeHtml(settings.first_due_date || '')}" /></label>
        <label><span>Fecha límite 2</span><input id="paymentSecondDueDate" class="input" type="date" value="${escapeHtml(settings.second_due_date || '')}" /></label>
      </div>
      <button type="button" class="btn btn-gold" data-action="payment-save-settings">Guardar configuración</button>
      <div class="payment-summary-grid">
        <article><small>Total esperado</small><strong>${formatMoney(summary.expected)}</strong></article>
        <article><small>Cobrado</small><strong>${formatMoney(summary.collected)}</strong></article>
        <article><small>Pendiente</small><strong>${formatMoney(summary.pendingAmount)}</strong></article>
        <article><small>Pagados</small><strong>${summary.paid}</strong></article>
      </div>
      ${inactivePaidCount ? `<p class="muted">El resumen incluye lo que ya pagaron ${inactivePaidCount} ${inactivePaidCount === 1 ? 'jugador que está' : 'jugadores que están'} de baja.</p>` : ''}
      <div class="payment-player-list">
        ${players.map((player) => {
          const row = getPaymentRowForPlayer(player.id);
          const status = getPaymentStatus(row, settings);
          return `
            <article class="payment-player-row">
              <div>
                <strong>${escapeHtml(player.name)}</strong>
                <small>#${player.dorsal || '-'} · ${escapeHtml(player.position || 'N/D')}</small>
              </div>
              <span class="payment-chip is-${status.key}">${escapeHtml(status.label)}</span>
              <div class="payment-actions">
                ${split
                  ? `<button type="button" data-action="payment-set" data-player-id="${player.id}" data-payment-action="first">${row?.first_paid ? 'Quitar P1' : 'Pago 1'}</button>
                     <button type="button" data-action="payment-set" data-player-id="${player.id}" data-payment-action="second">${row?.second_paid ? 'Quitar P2' : 'Pago 2'}</button>`
                  : `<button type="button" data-action="payment-set" data-player-id="${player.id}" data-payment-action="paid">Pagado</button>`}
                <button type="button" data-action="payment-set" data-player-id="${player.id}" data-payment-action="pending">Pendiente</button>
                <button type="button" data-action="payment-set" data-player-id="${player.id}" data-payment-action="exempt">Exento</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

// options.canEdit: botones de baja/reactivar/editar (solo admin). options.showAccounts: cuenta vinculada (Staff).
function renderAdminSquadSection(options = {}) {
  const canEdit = options.canEdit ?? true;
  const showAccounts = Boolean(options.showAccounts);
  const players = getPlayers()
    .filter((p) => isUuid(p.id))
    .sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999));
  const active = players.filter(isPlayerActive);
  const inactive = players.filter((p) => !isPlayerActive(p));
  const schemaReady = isSquadSchemaReady();
  const disabledAttr = schemaReady ? '' : 'disabled';
  const linkedPlayerIds = new Set((state.staff.profiles || []).map((pr) => String(pr.player_id || '')).filter(Boolean));

  const renderEditRow = (p) => `
    <li class="squad-admin-row is-editing">
      <div class="staff-form-grid">
        <label><span>Nombre</span><input id="staffEditName" class="input" type="text" maxlength="40" value="${escapeHtml(p.name)}" /></label>
        <label><span>Dorsal</span><input id="staffEditNumber" class="input" type="number" min="1" max="99" value="${p.dorsal || ''}" /></label>
        <label><span>Rol</span><select id="staffEditRole" class="input">${SQUAD_ROLES.map((r) => `<option value="${r}" ${r === p.role ? 'selected' : ''}>${SQUAD_ROLE_LABELS[r]}</option>`).join('')}</select></label>
      </div>
      <div class="admin-inline-actions">
        <button type="button" class="btn btn-primary" data-action="staff-player-save" data-player-id="${p.id}">Guardar</button>
        <button type="button" class="btn btn-secondary" data-action="staff-player-cancel">Cancelar</button>
      </div>
    </li>`;

  const renderRow = (p) => {
    if (canEdit && state.staff.editingPlayerId === p.id) return renderEditRow(p);
    const account = showAccounts && state.staff.profiles
      ? `<small class="squad-account ${linkedPlayerIds.has(p.id) ? 'is-linked' : ''}">${linkedPlayerIds.has(p.id) ? 'Con cuenta' : 'Sin cuenta'}</small>`
      : '';
    const actions = !canEdit ? '' : `
      ${showAccounts && isPlayerActive(p) ? `<button type="button" class="btn btn-secondary" data-action="staff-player-edit" data-player-id="${p.id}">Editar</button>` : ''}
      ${isPlayerActive(p)
        ? `<button type="button" class="btn btn-secondary" data-action="squad-set-active" data-player-id="${p.id}" data-active="false" ${disabledAttr}>Dar de baja</button>`
        : `<button type="button" class="btn btn-gold" data-action="squad-set-active" data-player-id="${p.id}" data-active="true" ${disabledAttr}>Reactivar</button>`}`;
    return `
    <li class="squad-admin-row ${isPlayerActive(p) ? '' : 'is-inactive'} ${canEdit ? '' : 'is-readonly'}">
      <span class="squad-admin-row__dorsal">${p.dorsal ? `#${p.dorsal}` : '-'}</span>
      <strong>${escapeHtml(p.name)}${account}</strong>
      ${actions ? `<span class="squad-admin-row__actions">${actions}</span>` : ''}
    </li>`;
  };

  const groups = groupPlayersBySquadRole(active)
    .filter((group) => group.players.length)
    .map((group) => `
      <div class="squad-admin-group">
        <h4>${escapeHtml(group.title)} <span>${group.players.length}</span></h4>
        <ul>${group.players.map(renderRow).join('')}</ul>
      </div>`)
    .join('');

  return `
    <section id="adminSquadBlock" class="admin-block admin-squad card card--accent" style="--accent-color:#4ecf8f">
      <div class="admin-section-head">
        <div>
          <h3 class="section-title">Plantilla</h3>
          <p class="muted">Dar de baja quita al jugador de Convocatoria, MVP, Alineación, Cuotas y cartel. Sus goles, votos y actas se conservan.</p>
        </div>
        <span class="acta-pill">${active.length} activos</span>
      </div>
      ${schemaReady ? '' : '<p class="muted">Falta ejecutar <strong>supabase_20261130_plantilla_roles.sql</strong> en Supabase para poder dar de baja.</p>'}
      ${groups || '<p class="muted">No hay jugadores activos.</p>'}
      ${inactive.length ? `
        <div class="squad-admin-group is-inactive">
          <h4>De baja <span>${inactive.length}</span></h4>
          <ul>${inactive.map(renderRow).join('')}</ul>
        </div>` : ''}
    </section>
  `;
}

async function setPlayerActive(playerId, active) {
  if (!isAdmin()) return showToast('Solo admin', 'error');
  if (!supabaseClient) return showToast('Supabase no disponible', 'error');
  if (!isSquadSchemaReady()) return showToast('Ejecuta el SQL de plantilla primero', 'error');
  const player = getPlayers().find((p) => p.id === playerId);
  if (!player || !isUuid(playerId)) return showToast('Jugador no encontrado', 'error');

  if (!active) {
    const ok = window.confirm(`¿Dar de baja a ${player.name}?\n\nDejará de salir en Convocatoria, MVP, Alineación, Cuotas y cartel. Su historial se conserva y se puede reactivar.`);
    if (!ok) return;
  }

  const { data, error } = await supabaseClient
    .from('players')
    .update({ active })
    .eq('id', playerId)
    .select('id, active');

  if (error || !Array.isArray(data) || !data.length) {
    console.error('[squad] update active failed', error || 'sin filas actualizadas (RLS)');
    showToast(error?.message || 'No se pudo actualizar (permisos)', 'error');
    return;
  }

  const stored = state.data.players.find((p) => p.id === playerId);
  if (stored) stored.active = data[0].active !== false;
  state.homeAttendanceSummary = { matchId: null, status: 'idle', counts: null };
  renderAll();
  showToast(active ? `${player.name} reactivado` : `${player.name} dado de baja`, 'success');
}

// ===== Admin / Staff =====
// Las secciones (acta, alineación, cartel, plantilla, cuotas) se pintan y se enlazan
// con funciones propias que reutiliza la pantalla Staff.

function isAdminViewHash(hash = (window.location.hash.replace('#', '') || 'home')) {
  return hash === 'admin' || hash === 'staff' || hash.startsWith('staff/');
}

function staffHash(tab) {
  return `#staff/${tab}`;
}

function getProfileName(userId) {
  return (state.staff.profiles || []).find((p) => p.id === userId)?.display_name || '';
}

function formatMadridShort(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function renderActaSectionHtml() {
  const matches = getActaMatchOptions();
  const actaMatch = getActaSelectedMatch();
  if (actaMatch && !state.actaEditor.selectedMatchId) resetActaEditorForMatch(actaMatch);
  const pendingPrimary = matches.find((m) => isPendingMatch(m));
  const notice = pendingPrimary
    ? `Acta pendiente: ${formatMatchShort(pendingPrimary)}`
    : 'Sin actas pendientes. Puedes revisar o corregir cualquier partido ya jugado.';
  const homeLabel = actaMatch?.home ? 'Inter' : (actaMatch?.rival || 'Rival');
  const awayLabel = actaMatch?.home ? (actaMatch?.rival || 'Rival') : 'Inter';
  const matchOptions = matches.map((m) => `<option value="${m.id}" ${m.id === state.actaEditor.selectedMatchId ? 'selected' : ''}>${formatMatchLabel(m)}</option>`).join('');

  // Autoría del acta (pantalla Staff): quién la publicó y cuándo.
  let authorLine = '';
  if (actaMatch && isUuid(actaMatch.id)) {
    const report = state.staff.reports[actaMatch.id];
    if (report === undefined) ensureStaffReport(actaMatch.id);
    if (report && report.published_at) {
      const who = getProfileName(report.updated_by) || 'staff';
      authorLine = `<p class="staff-author">Publicada por ${escapeHtml(who)} · ${escapeHtml(formatMadridShort(report.published_at))}</p>`;
    }
  }

  return `
    <section id="adminActaBlock" class="admin-block admin-acta card card--accent" style="--accent-color: var(--dorado)">
      <div class="admin-section-head">
        <div>
          <h2 class="section-title">Acta del partido</h2>
          <p class="muted">${escapeHtml(notice)}</p>
          ${authorLine}
        </div>
        <span class="acta-pill">Staff</span>
      </div>
      ${matches.length ? `
        <label for="actaMatchSelector">Partido</label>
        <select id="actaMatchSelector" class="input">${matchOptions}</select>
        <div class="acta-score-grid">
          <label><span>${escapeHtml(homeLabel)}</span><input id="actaResultHome" class="input" type="number" min="0" value="${escapeHtml(state.actaEditor.resultHome)}" /></label>
          <label><span>${escapeHtml(awayLabel)}</span><input id="actaResultAway" class="input" type="number" min="0" value="${escapeHtml(state.actaEditor.resultAway)}" /></label>
        </div>
        <div class="acta-panel">
          <div class="acta-panel__head">
            <h3>Goles del Inter</h3>
            <span id="actaGoalsCount" class="badge">0/0</span>
          </div>
          <div id="actaGoalsList" class="acta-list"></div>
        </div>
        <div class="acta-panel">
          <div class="acta-panel__head">
            <h3>Tarjetas</h3>
            <button type="button" id="actaAddCardBtn" class="btn btn-secondary">Añadir tarjeta</button>
          </div>
          <div id="actaCardsList" class="acta-list"></div>
        </div>
        <p id="actaSchemaHint" class="muted"></p>
        <button id="saveActaBtn" type="button" class="btn btn-primary">Publicar acta</button>
      ` : '<p class="muted">No hay partidos UUID de Supabase para crear actas.</p>'}
    </section>
  `;
}

function bindActaSection(rerender) {
  const actaMatch = getActaSelectedMatch();
  if (actaMatch && state.actaEditor.loadedMatchId !== actaMatch.id) {
    hydrateActaEditorFromDb(actaMatch.id).then(() => {
      if (isAdminViewHash()) rerender();
    });
  }
  $('actaMatchSelector')?.addEventListener('change', async (e) => {
    await hydrateActaEditorFromDb(e.target.value, { force: true });
    rerender();
  });
  $('actaResultHome')?.addEventListener('input', () => { readActaResultFromInputs(); renderActaDynamicLists(); });
  $('actaResultAway')?.addEventListener('input', () => { readActaResultFromInputs(); renderActaDynamicLists(); });
  $('actaGoalsList')?.addEventListener('change', (e) => {
    const rowEl = e.target.closest('[data-goal-index]');
    if (!rowEl) return;
    const row = state.actaEditor.goalRows[Number(rowEl.dataset.goalIndex)];
    if (!row) return;
    const field = e.target.dataset.actaField;
    if (field === 'scorerType') {
      row.scorerType = e.target.value;
      if (row.scorerType !== 'player') row.scorerId = '';
    }
    if (field === 'scorerId') row.scorerId = e.target.value;
    if (field === 'assistId') row.assistId = e.target.value;
    renderActaDynamicLists();
  });
  $('actaAddCardBtn')?.addEventListener('click', () => {
    state.actaEditor.cardRows.push({ playerId: '', cardType: 'yc' });
    renderActaDynamicLists();
  });
  $('actaCardsList')?.addEventListener('change', (e) => {
    const rowEl = e.target.closest('[data-card-index]');
    if (!rowEl) return;
    const row = state.actaEditor.cardRows[Number(rowEl.dataset.cardIndex)];
    if (!row) return;
    if (e.target.dataset.actaField === 'cardPlayerId') row.playerId = e.target.value;
    if (e.target.dataset.actaField === 'cardType') row.cardType = e.target.value;
  });
  $('actaCardsList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="acta-remove-card"]');
    if (!btn) return;
    state.actaEditor.cardRows.splice(Number(btn.dataset.index), 1);
    renderActaDynamicLists();
  });
  $('saveActaBtn')?.addEventListener('click', saveActa);
  renderActaDynamicLists();
}

function renderLineupSectionHtml(options = {}) {
  const title = options.title || 'Alineación por partido';
  const buttonLabel = options.buttonLabel || 'Guardar alineación';
  return `
    <section id="lineupEditorSection" class="admin-block admin-lineup card card--accent" style="--accent-color: #4ecf8f">
      <h3 class="section-title">${escapeHtml(title)}</h3>
      <div class="${options.hideMatchSelector ? 'hidden' : ''}">
        <label for="lineupMatchSelector">Partido</label>
        <select id="lineupMatchSelector" class="input"></select>
      </div>
      <div id="lineupFormationToggle" class="formation-toggle">
        ${Object.keys(FORMATIONS).map((formation) => `<button type="button" data-action="set-formation" data-formation="${formation}">${formation}</button>`).join('')}
      </div>
      <div id="lineupTacticalPanel"></div>
      <p id="lineupAdminMessage" class="lineup-message"></p>
      <div id="lineupFieldAdmin" class="lineup-field hidden"></div>
      <label for="lineupSlotSelector">Puesto</label>
      <select id="lineupSlotSelector" class="input"></select>
      <label for="lineupPlayerSelectorForSlot">Jugador</label>
      <select id="lineupPlayerSelectorForSlot" class="input"></select>
      <button id="saveLineupBtn" type="button" class="btn btn-primary">${escapeHtml(buttonLabel)}</button>
    </section>
  `;
}

function bindLineupSection() {
  $('lineupMatchSelector')?.addEventListener('change', (e) => {
    state.lineupEditor.selectedMatchAuto = false;
    hydrateLineupEditor(e.target.value, { force: true });
    renderLineupEditor();
  });
  $('lineupSlotSelector')?.addEventListener('change', (e) => { state.lineupEditor.selectedSlot = e.target.value; renderLineupEditor(); });
  $('lineupPlayerSelectorForSlot')?.addEventListener('change', (e) => { assignLineupPlayer(state.lineupEditor.selectedSlot, e.target.value); renderLineupEditor(); });
  $('saveLineupBtn')?.addEventListener('click', async () => {
    const matchId = state.lineupEditor.selectedMatchId;
    const formation = state.lineupEditor.formation;
    const assignments = normalizeAssignmentsForFormation(state.lineupEditor.assignments, formation);
    const ok = await saveLineupForMatch(matchId, assignments, formation);
    if (!ok) return;
    hydrateLineupEditor(matchId, { force: true });
    renderLineupEditor();
    renderHome();
    if (isAdminViewHash()) renderAdmin();
    showToast('Alineación publicada', 'success');
  });
  renderLineupEditor();
}

function renderImageSectionHtml(selectedMatchId) {
  const options = getMatches().filter((m) => isUuid(m.id))
    .map((m) => `<option value="${m.id}" ${m.id === selectedMatchId ? 'selected' : ''}>${formatMatchLabel(m)}</option>`).join('');
  return `
    <section class="admin-block admin-image card card--accent" style="--accent-color: var(--celeste)">
      <h3 class="section-title">Imagen convocatoria</h3>
      <p class="muted">Formato 1080x1350 con escudo del club, rival, fecha, convocados y alineación si está publicada.</p>
      <select id="adminImageMatchSelector" class="input">${options}</select>
      <div class="admin-inline-actions">
        <button id="adminImageBtn" type="button" class="btn btn-gold">Generar imagen convocatoria</button>
        <button id="adminImageCaptionBtn" type="button" class="btn btn-secondary">Copiar texto Instagram</button>
      </div>
    </section>
  `;
}

function bindImageSection() {
  $('adminImageBtn')?.addEventListener('click', () => {
    const id = $('adminImageMatchSelector')?.value || state.selectedMatchId || getUpcomingMatch?.()?.id;
    if (!id) return showToastOrAlert('No hay partido seleccionado ni próximo partido disponible', 'error');
    generateInstagramPoster(id);
  });
  $('adminImageCaptionBtn')?.addEventListener('click', async () => {
    const id = $('adminImageMatchSelector')?.value || state.selectedMatchId || getUpcomingMatch?.()?.id;
    const caption = buildInstagramCaption(id);
    try {
      await navigator.clipboard.writeText(caption);
      showToast('Texto de Instagram copiado', 'success');
    } catch {
      showToast('No se pudo copiar el texto', 'error');
    }
  });
}

function renderAdmin() {
  const adminTab = document.querySelector('.admin-tab');
  const adminView = document.querySelector('[data-view="admin"]');
  // Staff, para el admin y los entrenadores (el Admin antiguo se retiró en la puesta en marcha).
  const allowed = isStaff();
  adminTab?.classList.toggle('hidden', !allowed);
  adminView?.classList.toggle('hidden', !allowed);
  if (!allowed || !adminView) return;
  renderStaff(adminView);
}

// ===== Pantalla Staff (paso 5c) =====

const STAFF_TABS = [
  { id: 'jornada', label: 'Jornada' },
  { id: 'partido', label: 'Partido' },
  { id: 'plantilla', label: 'Plantilla' },
  { id: 'cuotas', label: 'Cuotas', adminOnly: true }
];

function madridIsoWeekday(date) {
  const p = getMadridParts(date);
  const day = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  return day === 0 ? 7 : day;
}

// Pestaña abierta: la de la ruta (#staff/<pestaña>) o, si no hay, Jornada de lunes a
// viernes y Partido el fin de semana (hora de Madrid).
function getStaffTab() {
  const hash = window.location.hash.replace('#', '');
  const requested = hash.startsWith('staff/') ? hash.split('/')[1] : '';
  const allowed = STAFF_TABS.filter((t) => !t.adminOnly || isAdmin()).map((t) => t.id);
  if (allowed.includes(requested)) return requested;
  return madridIsoWeekday(new Date()) >= 6 ? 'partido' : 'jornada';
}

function getLastPlayedMatch(now = Date.now()) {
  return getMatches()
    .filter((m) => isUuid(m.id) && new Date(m.date).getTime() <= now)
    .sort((a, b) => new Date(b.date) - new Date(a.date))[0] || null;
}

function getNextMatch(now = Date.now()) {
  return getMatches()
    .filter((m) => isUuid(m.id) && new Date(m.date).getTime() > now)
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0] || null;
}

// Fin de la jornada de un partido: el domingo siguiente a las 23:59:59 en Madrid (D5).
function getMatchdayEnd(match) {
  const p = getMadridParts(new Date(match.date));
  const weekday = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  const sunday = new Date(Date.UTC(p.y, p.m - 1, p.d + ((7 - weekday) % 7)));
  return madridLocalToDate(sunday.getUTCFullYear(), sunday.getUTCMonth() + 1, sunday.getUTCDate(), 23, 59, 59);
}

// Partido de la jornada (checklist): el último jugado hasta su domingo 23:59; después, el siguiente.
// Reutilizable para el cambio de jornada automático del paso 8.
function getMatchdayMatch(now = Date.now()) {
  const last = getLastPlayedMatch(now);
  if (last && now <= getMatchdayEnd(last).getTime()) return last;
  return getNextMatch(now) || last;
}

function hasMatchResult(match) {
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  return homeGoals != null && awayGoals != null;
}

function formatCountdown(match) {
  const ms = new Date(match.date).getTime() - Date.now();
  if (ms <= 0) return 'Partido jugado o en juego';
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return days > 0 ? `Faltan ${days} d ${hours} h` : `Faltan ${hours} h ${minutes} min`;
}

// Perfiles (nombres de cuentas): Staff y el tablero de ideas. Se puede esperar desde
// varios sitios a la vez: todos esperan a la misma carga.
async function ensureStaffProfiles() {
  if (state.staff.profiles || !supabaseClient) return;
  if (state.staff.profilesPromise) return state.staff.profilesPromise;
  state.staff.profilesLoading = true;
  state.staff.profilesPromise = (async () => {
    const { data, error } = await supabaseClient.from('profiles').select('id, display_name, role, player_id');
    state.staff.profilesLoading = false;
    state.staff.profilesPromise = null;
    if (error) console.warn('[staff] perfiles no disponibles', error);
    state.staff.profiles = error ? [] : (data || []);
    if (isAdminViewHash()) renderAdmin();
  })();
  return state.staff.profilesPromise;
}

async function ensureStaffReport(matchId) {
  if (!supabaseClient || !matchId || matchId in state.staff.reports) return;
  state.staff.reports[matchId] = null;
  const { data, error } = await supabaseClient
    .from('match_reports').select('match_id, updated_by, published_at').eq('match_id', matchId).maybeSingle();
  if (error) console.warn('[staff] acta no disponible', error);
  state.staff.reports[matchId] = data || false;
  if (isAdminViewHash()) renderAdmin();
}

async function ensureStaffMvpVoters(matchId) {
  if (!supabaseClient || !matchId || matchId in state.staff.mvpVoters) return;
  state.staff.mvpVoters[matchId] = null;
  const { data, error } = await supabaseClient
    .from('mvp_votes').select('voter_user_id, voted_player_id').eq('match_id', matchId);
  if (error) console.warn('[staff] votos MVP no disponibles', error);
  state.staff.mvpVoters[matchId] = data || [];
  if (isAdminViewHash()) renderAdmin();
}

function renderStaffChecklist(match) {
  const lineupDone = Boolean(match.lineupPublishedAt) || Object.keys(getLineupAssignments(match.id)).length > 0;
  // Paso 8: se marca solo al pasar el cierre (domingo 23:59) o si el staff la cierra antes.
  const mvpClosed = hasMatchStarted(match) && !isMvpVotingOpen(match);
  const items = [
    { label: 'Convocatoria cerrada', done: !isAttendanceOpen(match), tab: 'jornada' },
    { label: 'Alineación publicada', done: lineupDone, tab: 'jornada' },
    { label: 'Acta publicada', done: hasMatchResult(match), tab: 'partido' },
    { label: 'MVP cerrado', done: mvpClosed, tab: 'partido' }
  ];
  return `
    <ol class="staff-checklist" aria-label="Checklist de la jornada">
      ${items.map((item) => `
        <li>
          <button type="button" class="staff-check ${item.done ? 'is-done' : ''}" data-action="staff-tab" data-tab="${item.tab}">
            <span class="staff-check__mark" aria-hidden="true">${item.done ? '✓' : ''}</span>
            <span>${escapeHtml(item.label)}</span>
            <span class="visually-hidden">${item.done ? 'hecho' : 'pendiente'}</span>
          </button>
        </li>`).join('')}
    </ol>
  `;
}

function renderStaff(container) {
  ensureStaffProfiles();
  const tab = getStaffTab();
  const checklistMatch = getMatchdayMatch();
  const tabs = STAFF_TABS.filter((t) => !t.adminOnly || isAdmin());

  let content = '';
  if (tab === 'jornada') content = renderStaffJornada();
  if (tab === 'partido') content = renderStaffPartido();
  if (tab === 'plantilla') content = renderStaffPlantilla();
  if (tab === 'cuotas') content = isAdmin() ? renderPaymentsAdminSection() : '';

  container.innerHTML = `
    <section class="staff-head card">
      <div class="staff-head__title">
        <span>Staff · jornada</span>
        <strong>${checklistMatch ? escapeHtml(formatMatchShort(checklistMatch)) : 'Sin partido'}</strong>
      </div>
      ${checklistMatch ? renderStaffChecklist(checklistMatch) : ''}
      <nav class="staff-tabs" aria-label="Secciones de Staff">
        ${tabs.map((t) => `<button type="button" class="${t.id === tab ? 'is-active' : ''}" data-action="staff-tab" data-tab="${t.id}" ${t.id === tab ? 'aria-current="page"' : ''}>${escapeHtml(t.label)}</button>`).join('')}
      </nav>
    </section>
    <div class="staff-tab-content">${content}</div>
  `;

  if (tab === 'jornada') {
    $('staffJornadaMatch')?.addEventListener('change', (e) => {
      state.staff.jornadaMatchId = e.target.value;
      state.staff.expandedPlayerId = null;
      state.lineupEditor.selectedMatchAuto = false;
      hydrateLineupEditor(e.target.value, { force: true });
      renderAdmin();
    });
    bindLineupSection();
    bindImageSection();
  }
  if (tab === 'partido') {
    bindActaSection(renderAdmin);
    $('staffMvpMatch')?.addEventListener('change', (e) => {
      state.staff.mvpMatchId = e.target.value;
      renderAdmin();
    });
  }
}

function getStaffJornadaMatch() {
  const chosen = getMatches().find((m) => m.id === state.staff.jornadaMatchId);
  // Paso 8 (D5): por defecto, el partido activo (cambia el sábado a las 09:00).
  return chosen || getDefaultConvocatoriaMatch();
}

function renderStaffJornada() {
  const match = getStaffJornadaMatch();
  if (!match) return '<p class="empty-state">No hay partidos cargados.</p>';

  // Convocatoria y editor de alineación siempre del partido de la jornada. Si el staff
  // elige otro partido, Convocatoria lo sigue (no vuelve sola al activo).
  if (state.convocatoria.matchId !== match.id) {
    state.selectedMatchId = match.id;
    state.selectedMatchAuto = match.id === getDefaultConvocatoriaMatch()?.id;
    loadConvocatoriaData(match.id).then(() => { if (isAdminViewHash()) renderAdmin(); });
  }
  if (state.lineupEditor.selectedMatchId !== match.id && !state.lineupEditor.isDirty) {
    hydrateLineupEditor(match.id, { force: true });
  }

  const options = getMatches().filter((m) => isUuid(m.id))
    .map((m) => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>${formatMatchLabel(m)}</option>`).join('');
  return `
    <section class="card staff-match">
      <label for="staffJornadaMatch">Partido</label>
      <select id="staffJornadaMatch" class="input">${options}</select>
      ${renderMatchdayCard(match)}
      <p class="staff-countdown">${escapeHtml(formatCountdown(match))}</p>
    </section>
    ${renderStaffConvocatoria(match)}
    ${renderLineupSectionHtml({ title: 'Alineación', buttonLabel: 'Publicar alineación', hideMatchSelector: true })}
    ${renderImageSectionHtml(match.id)}
  `;
}

function renderStaffConvocatoria(match) {
  if (state.convocatoria.matchId !== match.id) {
    return '<section class="card"><h3 class="section-title">Convocatoria</h3><p class="muted">Cargando convocatoria…</p></section>';
  }
  const deadline = getAttendanceDeadline(match);
  const open = isAttendanceOpen(match);
  const members = getConvocatoriaMembers(getActivePlayers().sort((a, b) => (a.dorsal || 999) - (b.dorsal || 999)));
  const counts = countConvocatoriaStatuses(members.filter((p) => !isCoach(p)));
  const pending = members.filter((p) => getConvocatoriaStatusForPlayer(p.id) === 'pending');
  const carColumn = state.convocatoria.carColumn;
  const withCar = members.filter((p) => getConvocatoriaCarForPlayer(p.id) === true);

  const row = (p) => {
    const st = getConvocatoriaStatusForPlayer(p.id);
    const userId = state.convocatoria.profileIdByPlayerId[p.id];
    const expanded = state.staff.expandedPlayerId === p.id;
    const car = getConvocatoriaCarForPlayer(p.id);
    return `
      <li class="staff-att-row ${expanded ? 'is-open' : ''}">
        <button type="button" class="staff-att-row__main" data-action="staff-att-row" data-player-id="${p.id}" aria-expanded="${expanded}">
          <span class="attendance-row__dorsal">${p.dorsal ? `#${p.dorsal}` : '-'}</span>
          <strong>${escapeHtml(p.name)}</strong>
          ${car === true ? '<span class="staff-car-tag">En coche</span>' : ''}
          <span class="badge attendance-status ${statusClass(st)}">${statusLabel(st)}</span>
        </button>
        ${expanded ? `
          <div class="att-actions">
            ${['yes', 'maybe', 'no'].map((status) => `<button type="button" data-action="staff-att" data-match-id="${match.id}" data-user-id="${userId}" data-status="${status}">${statusLabel(status)}</button>`).join('')}
          </div>
          ${carColumn && st === 'yes' ? renderCarQuestion({ action: 'staff-att-car', matchId: match.id, userId, value: car }) : ''}` : ''}
      </li>`;
  };

  const groups = groupPlayersBySquadRole(members).filter((g) => g.players.length).map((g) => {
    const yes = g.players.filter((p) => getConvocatoriaStatusForPlayer(p.id) === 'yes').length;
    return `
      <div class="staff-att-group">
        <div class="attendance-group__head"><h3>${escapeHtml(g.title)}</h3><span class="attendance-group__count">Voy ${yes}/${g.players.length}</span></div>
        <ul class="staff-att-list">${g.players.map(row).join('')}</ul>
      </div>`;
  }).join('');

  const closeButtons = open
    ? `<button type="button" class="btn btn-secondary" data-action="staff-close-att" data-match-id="${match.id}">Cerrar convocatoria ya</button>`
    : `<button type="button" class="btn btn-secondary" data-action="staff-reopen-att" data-match-id="${match.id}">Reabrir hasta el partido</button>`;
  const defaultButton = match.attendanceClosesAt
    ? `<button type="button" class="btn btn-secondary" data-action="staff-default-att" data-match-id="${match.id}">Volver al cierre del jueves</button>`
    : '';

  return `
    <section class="card staff-convocatoria">
      <div class="admin-section-head">
        <div>
          <h3 class="section-title">Convocatoria</h3>
          <p class="muted">${open ? 'Abierta · se cierra el' : 'Cerrada desde el'} ${escapeHtml(deadline ? formatMadridDeadline(deadline) : '-')}</p>
        </div>
        <span class="acta-pill">Voy ${counts.yes} · Duda ${counts.maybe} · No ${counts.no}</span>
      </div>
      <p class="staff-missing">${pending.length
        ? `<strong>Faltan por responder (${pending.length}):</strong> ${pending.map((p) => escapeHtml(p.name)).join(', ')}`
        : 'Han respondido todos.'}</p>
      ${carColumn ? `<p class="staff-cars">${withCar.length
        ? `<strong>En coche (${withCar.length}):</strong> ${withCar.map((p) => escapeHtml(p.name)).join(', ')}`
        : 'Nadie ha dicho todavía que viene en coche.'}</p>` : ''}
      <p class="muted">Pulsa un jugador para cambiar su respuesta.</p>
      ${groups}
      <div class="admin-inline-actions">${closeButtons}${defaultButton}</div>
    </section>
  `;
}

function getStaffMvpMatch() {
  const chosen = getMatches().find((m) => m.id === state.staff.mvpMatchId);
  if (chosen) return chosen;
  const matchday = getMatchdayMatch();
  return matchday && new Date(matchday.date).getTime() <= Date.now() ? matchday : getLastPlayedMatch();
}

function renderStaffMvp() {
  const match = getStaffMvpMatch();
  if (!match) return '<section class="card"><h3 class="section-title">MVP</h3><p class="muted">Aún no se ha jugado ningún partido.</p></section>';
  const voters = state.staff.mvpVoters[match.id];
  if (voters === undefined) ensureStaffMvpVoters(match.id);
  const leaders = getMatchMvpLeaders(match.id);
  const open = isMvpVotingOpen(match);
  const started = hasMatchStarted(match);
  const deadline = getMvpDeadline(match);
  const statusText = !started
    ? 'La votación se abre a la hora del partido'
    : (open
      ? `Votación abierta hasta el ${deadline ? escapeHtml(formatMadridShort(deadline)) : '-'}`
      : `Votación cerrada${deadline ? ` · ${escapeHtml(formatMadridShort(deadline))}` : ''}`);
  // Con cierre del staff se puede volver al automático (domingo 23:59 tras el partido).
  const autoButton = match.mvpClosesAt
    ? `<button type="button" class="btn btn-secondary" data-action="staff-mvp-auto" data-match-id="${match.id}">Volver al cierre automático</button>`
    : '';
  const voterNames = (voters || []).map((v) => getProfileName(v.voter_user_id) || 'Jugador').sort((a, b) => a.localeCompare(b, 'es'));
  const played = getMatches().filter((m) => isUuid(m.id) && new Date(m.date).getTime() <= Date.now())
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const options = played.map((m) => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>${formatMatchLabel(m)}</option>`).join('');
  return `
    <section class="card staff-mvp">
      <div class="admin-section-head">
        <div>
          <h3 class="section-title">MVP</h3>
          <p class="muted">${statusText}</p>
        </div>
        <span class="acta-pill">${voters ? `${voters.length} votos` : '…'}</span>
      </div>
      <label for="staffMvpMatch">Partido</label>
      <select id="staffMvpMatch" class="input">${options}</select>
      <p><strong>${leaders.length > 1 ? 'MVP compartido' : 'Ganador'}:</strong> ${leaders.length ? escapeHtml(leaders.map((l) => `${l.name} (${l.total})`).join(', ')) : 'aún sin votos'}</p>
      <p class="muted">${voters ? (voterNames.length ? `Han votado: ${escapeHtml(voterNames.join(', '))}` : 'Nadie ha votado todavía.') : 'Cargando votos…'}</p>
      <div class="admin-inline-actions">
        ${open
          ? `<button type="button" class="btn btn-secondary" data-action="staff-mvp-close" data-match-id="${match.id}">Cerrar votación ya</button>`
          : (started ? `<button type="button" class="btn btn-secondary" data-action="staff-mvp-reopen" data-match-id="${match.id}">Reabrir 24 h</button>` : '')}
        ${autoButton}
      </div>
    </section>
  `;
}

function renderStaffPartido() {
  return `${renderActaSectionHtml()}${renderStaffMvp()}`;
}

function renderStaffPlantilla() {
  const canEdit = isAdmin();
  const addForm = canEdit ? `
    <section class="card staff-add-player">
      <h3 class="section-title">Alta de jugador</h3>
      <p class="muted">La cuenta se crea aparte en Supabase Auth y se vincula después.</p>
      <div class="staff-form-grid">
        <label><span>Nombre</span><input id="staffAddName" class="input" type="text" maxlength="40" /></label>
        <label><span>Dorsal</span><input id="staffAddNumber" class="input" type="number" min="1" max="99" /></label>
        <label><span>Rol</span><select id="staffAddRole" class="input">${SQUAD_ROLES.map((r) => `<option value="${r}" ${r === 'player' ? 'selected' : ''}>${SQUAD_ROLE_LABELS[r]}</option>`).join('')}</select></label>
      </div>
      <button type="button" class="btn btn-primary" data-action="staff-player-add">Dar de alta</button>
    </section>` : '<p class="muted staff-readonly">Solo el admin puede editar la plantilla.</p>';
  return `${addForm}${renderAdminSquadSection({ canEdit, showAccounts: true })}`;
}

async function setMatchClosure(kind, matchId, value) {
  if (!supabaseClient || !isStaff()) return showToast('Solo el staff', 'error');
  const fn = kind === 'mvp' ? 'set_mvp_closes_at' : 'set_attendance_closes_at';
  const { error } = await supabaseClient.rpc(fn, { p_match_id: matchId, p_closes_at: value });
  if (error) {
    console.error('[staff] cierre', error);
    showToast(error.message || 'No se pudo cambiar el cierre', 'error');
    return;
  }
  const stored = state.data.matches.find((m) => m.id === matchId);
  if (stored) stored[kind === 'mvp' ? 'mvpClosesAt' : 'attendanceClosesAt'] = value;
  renderAll();
  const closedNow = Boolean(value) && new Date(value).getTime() <= Date.now();
  showToast(kind === 'mvp'
    ? (closedNow ? 'Votación MVP cerrada' : (value ? 'Votación MVP reabierta 24 h' : 'Vuelve el cierre automático (domingo 23:59)'))
    : (closedNow ? 'Convocatoria cerrada' : 'Convocatoria actualizada'), 'success');
}

async function saveStaffPlayer(playerId) {
  if (!isAdmin()) return showToast('Solo el admin', 'error');
  const name = String($('staffEditName')?.value || '').trim();
  const numberRaw = String($('staffEditNumber')?.value || '').trim();
  const role = normalizeSquadRole($('staffEditRole')?.value);
  const number = numberRaw ? Number(numberRaw) : null;
  if (!name) return showToast('Pon un nombre', 'error');
  if (number != null && (!Number.isInteger(number) || number < 1 || number > 99)) return showToast('Dorsal entre 1 y 99', 'error');
  if (number != null && getActivePlayers().some((p) => p.id !== playerId && p.dorsal === number)) return showToast(`El dorsal ${number} ya lo lleva otro jugador activo`, 'error');
  const { data, error } = await supabaseClient.from('players').update({ name, number, role }).eq('id', playerId).select('*');
  if (error || !data?.length) {
    console.error('[staff] editar jugador', error);
    return showToast(error?.message || 'No se pudo guardar (permisos)', 'error');
  }
  const index = state.data.players.findIndex((p) => p.id === playerId);
  if (index >= 0) state.data.players[index] = mapPlayerRow(data[0]);
  state.staff.editingPlayerId = null;
  renderAll();
  showToast('Jugador actualizado', 'success');
}

async function addStaffPlayer() {
  if (!isAdmin()) return showToast('Solo el admin', 'error');
  const name = String($('staffAddName')?.value || '').trim();
  const numberRaw = String($('staffAddNumber')?.value || '').trim();
  const role = normalizeSquadRole($('staffAddRole')?.value);
  const number = numberRaw ? Number(numberRaw) : null;
  if (!name) return showToast('Pon un nombre', 'error');
  if (number != null && (!Number.isInteger(number) || number < 1 || number > 99)) return showToast('Dorsal entre 1 y 99', 'error');
  if (number != null && getActivePlayers().some((p) => p.dorsal === number)) return showToast(`El dorsal ${number} ya lo lleva otro jugador activo`, 'error');
  if (!window.confirm(`¿Dar de alta a ${name}${number ? ` con el #${number}` : ''}?`)) return;
  const { data, error } = await supabaseClient.from('players').insert({ name, number, role, active: true }).select('*');
  if (error || !data?.length) {
    console.error('[staff] alta jugador', error);
    return showToast(error?.message || 'No se pudo dar de alta (permisos)', 'error');
  }
  state.data.players.push(mapPlayerRow(data[0]));
  renderAll();
  showToast(`${name} dado de alta`, 'success');
}


function renderAll() {
  $('welcomeText').textContent = `Hola, ${getSessionUser()?.displayName || 'jugador'}`;
  renderHome();
  renderConvocatoria();
  renderCalendario();
  renderClub();
  renderMvp();
  renderAdmin();
  route();
}

function isAutoRefreshBlocked() {
  const currentView = window.location.hash.replace('#', '') || 'home';
  if (isAdminViewHash(currentView)) return true;
  if (document.querySelector('dialog[open]')) return true;

  const active = document.activeElement;
  const typingTag = active?.tagName;
  if (active && (typingTag === 'INPUT' || typingTag === 'TEXTAREA' || typingTag === 'SELECT' || active.isContentEditable)) {
    return true;
  }

  return false;
}

async function refreshSessionData(options = {}) {
  const {
    source = 'manual',
    showSuccessToast = true,
    useRefreshButton = false
  } = options;

  if (refreshInFlight) return false;
  if (!state.session?.user) return false;

  const button = useRefreshButton ? $('homeRefreshBtn') : null;
  const previousLabel = button?.textContent;

  refreshInFlight = true;
  if (button) {
    button.disabled = true;
    button.textContent = 'Actualizando...';
  }

  try {
    state.teamStats = state.teamStats || { tab: 'goals', attendanceStatus: 'idle', attendanceByPlayerId: null };
    state.teamStats.attendanceStatus = 'idle';
    state.teamStats.attendanceByPlayerId = null;
    state.homeAttendanceSummary = { matchId: null, status: 'idle', counts: null };
    markIdeasStale();

    await hydrateSessionData();
    renderAll();
    if (showSuccessToast) showToast('Datos actualizados', 'success');
    return true;
  } catch (error) {
    console.error(`[home-refresh:${source}] error`, error);
    showToast(error.message || 'No se pudieron actualizar los datos', 'error');
    return false;
  } finally {
    refreshInFlight = false;
    if (button) {
      button.disabled = false;
      button.textContent = previousLabel || 'Actualizar';
    }
  }
}

function scheduleAutoRefreshOnForeground(source = 'foreground') {
  if (document.hidden) return;
  if (!state.session?.user) return;
  if (isAutoRefreshBlocked()) return;

  const now = Date.now();
  if ((now - lastAutoRefreshAt) < AUTO_REFRESH_COOLDOWN_MS) return;
  lastAutoRefreshAt = now;

  refreshSessionData({ source, showSuccessToast: false, useRefreshButton: false });
}

async function refreshHomeDataManually() {
  const button = $('homeRefreshBtn');
  if (!button || button.disabled) return;
  const previousLabel = button.textContent;
  button.disabled = true;
  button.textContent = 'Actualizando...';

  try {
    await refreshSessionData({ source: 'manual', showSuccessToast: false, useRefreshButton: false });
    await clearAppCacheAndReload();
  } catch (error) {
    console.error('[app-refresh] error', error);
    showToast(error.message || 'No se pudo actualizar la app', 'error');
    button.disabled = false;
    button.textContent = previousLabel || 'Actualizar app';
  }
}

async function clearAppCacheAndReload() {
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('inter-app-cache'))
      .map((key) => caches.delete(key)));
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_APP_CACHE' });
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map(async (registration) => {
      try {
        await registration.update();
        (registration.waiting || registration.installing)?.postMessage({ type: 'SKIP_WAITING' });
      } catch (error) {
        console.warn('[app-refresh] service worker update failed', error);
      }
    }));
  }

  showToast('App actualizada. Recargando...', 'success');
  await new Promise((resolve) => setTimeout(resolve, 450));
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('app_update', Date.now().toString());
  window.location.replace(nextUrl.toString());
}

function showToast(text, type = "info") {
  const t = $('toast');
  t.textContent = text;
  t.dataset.type = type;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1600);
}

function showToastOrAlert(text, type = 'info') {
  if ($('toast')) {
    showToast(text, type);
    return;
  }
  alert(text);
}

function isRlsPermissionError(error) {
  const message = String(error?.message || '').toLowerCase();
  return error?.code === '42501' || message.includes('row-level security') || message.includes('permission denied');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Dibuja la imagen entera dentro de la caja sin deformarla (como object-fit: contain).
// El escudo 2026 lleva las estrellas arriba: si no fuera cuadrado, no se recorta.
function drawImageContain(ctx, img, x, y, width, height) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(width / iw, height / ih);
  const w = iw * scale;
  const h = ih * scale;
  ctx.drawImage(img, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function buildInstagramCaption(matchId) {
  const match = getMatches().find((m) => m.id === matchId) || getUpcomingMatch();
  if (!match) return 'EL INTER DE VERDUN. Próxima convocatoria en camino. #InterDeVerdun';
  const counts = state.homeAttendanceSummary.matchId === match.id ? state.homeAttendanceSummary.counts : null;
  const formation = getFormationForMatch(match.id);
  const lines = [
    'CONVOCATORIA · EL INTER DE VERDUN',
    `Rival: ${match.rival || 'Rival por confirmar'}`,
    `Fecha: ${formatDate(match.date)}`,
    `Campo: ${match.venue || 'Velòdrom F7'} · ${match.home ? 'Casa' : 'Fuera'}`,
    formation ? `Plan: ${formation}` : 'Plan: alineación por confirmar',
    counts ? `Asistencia: ${counts.yes} voy · ${counts.maybe} duda · ${counts.no} no voy · ${counts.pending} pendientes` : '',
    '',
    'Celeste, blanco y dorado.',
    '#InterDeVerdun #Futbol7 #Canyelles'
  ];
  return lines.filter(Boolean).join('\n');
}

async function generateInstagramPoster(matchId) {
  const match = getMatches().find((m) => m.id === matchId);
  if (!match) {
    showToastOrAlert('Selecciona un partido para generar el cartel', 'error');
    return;
  }

  let attendanceRows = [];
  let lineupRows = [];
  let profileRows = [];
  try {
    if (supabaseClient && isUuid(matchId)) {
      const [attendanceRes, lineupsRes] = await Promise.all([
        supabaseClient.from('attendance').select('user_id,status').eq('match_id', matchId),
        supabaseClient.from('lineups').select('player_id,position_slot').eq('match_id', matchId)
      ]);
      attendanceRows = attendanceRes?.data || [];
      lineupRows = lineupsRes?.data || [];
      const userIds = [...new Set((attendanceRows || []).map((row) => row?.user_id).filter(Boolean))];
      if (userIds.length) {
        const profilesRes = await supabaseClient.from('profiles').select('id,player_id').in('id', userIds);
        profileRows = profilesRes?.data || [];
      }
    }
  } catch (error) {
    console.warn('[poster] fallback local data', error);
  }

  if (!lineupRows.length && state.lineupsByMatch?.[matchId]) {
    lineupRows = Object.entries(state.lineupsByMatch[matchId]).map(([position_slot, player_id]) => ({ position_slot, player_id }));
  }

  const playersById = Object.fromEntries(getPlayers().map((p) => [p.id, p]));
  const profileToPlayer = Object.fromEntries((profileRows || []).map((row) => [String(row.id), String(row.player_id)]));
  const confirmedPlayerIds = (attendanceRows || [])
    .filter((row) => normalizeAttendanceStatus(row?.status) === 'yes')
    .map((row) => profileToPlayer[String(row.user_id)])
    .filter(Boolean);

  const lineupPlayerIds = (lineupRows || [])
    .filter((row) => row?.player_id)
    .map((row) => String(row.player_id));

  const shouldFallbackToLineup = confirmedPlayerIds.length === 0 || (attendanceRows || []).length < 5;
  const convocadosIds = [...new Set(shouldFallbackToLineup ? [...confirmedPlayerIds, ...lineupPlayerIds] : confirmedPlayerIds)];

  const sortableText = (value) => String(value || '').toLocaleLowerCase('es');
  const shortPlayerName = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Jugador';
    if (parts.length === 1) return parts[0].slice(0, 16);
    return `${parts[0]} ${parts[parts.length - 1]}`.slice(0, 18);
  };

  const convocados = convocadosIds
    .map((id) => playersById[String(id)])
    .filter((player) => player && isPlayerActive(player) && !isCoach(player))
    .sort((a, b) => {
      const dorsalA = Number(a?.dorsal);
      const dorsalB = Number(b?.dorsal);
      const hasDorsalA = Number.isFinite(dorsalA) && dorsalA > 0;
      const hasDorsalB = Number.isFinite(dorsalB) && dorsalB > 0;
      if (hasDorsalA && hasDorsalB) return dorsalA - dorsalB;
      if (hasDorsalA && !hasDorsalB) return -1;
      if (!hasDorsalA && hasDorsalB) return 1;
      return sortableText(a?.name).localeCompare(sortableText(b?.name), 'es');
    });

  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d');

  const dateObj = match.date ? new Date(match.date) : new Date();
  const formattedDate = dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: '2-digit', month: 'long' });
  const formattedTime = dateObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const opponent = match.rival || 'Rival por confirmar';
  const venue = match.venue || 'Velòdrom F7';

  let bgImg = null;
  let crestImg = null;
  let imageLoadFailed = false;
  try {
    bgImg = await loadImage('fondo.svg');
  } catch (error) {
    imageLoadFailed = true;
    console.warn('[poster] no se pudo cargar fondo.svg', error);
  }
  try {
    crestImg = await loadImage('escudo-2026.png');
  } catch (error) {
    imageLoadFailed = true;
    console.warn('[poster] no se pudo cargar escudo-2026.png', error);
  }

  ctx.fillStyle = '#f6f9fc';
  ctx.fillRect(0, 0, 1080, 1350);
  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.drawImage(bgImg, 0, 0, 1080, 1350);
    ctx.restore();
  }

  if (crestImg) {
    ctx.save();
    ctx.globalAlpha = 0.04;
    drawImageContain(ctx, crestImg, 690, 750, 320, 320);
    ctx.restore();
  }

  drawRoundedRect(ctx, 56, 48, 968, 560, 36);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(13, 33, 56, 0.08)';
  ctx.shadowBlur = 30;
  ctx.strokeStyle = 'rgba(19, 50, 79, 0.08)';
  ctx.stroke();
  ctx.restore();

  if (crestImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(19,50,79,0.15)';
    ctx.shadowBlur = 16;
    drawImageContain(ctx, crestImg, 90, 82, 132, 132);
    ctx.restore();
  }

  ctx.save();
  const rivalGradient = ctx.createLinearGradient(850, 82, 982, 214);
  rivalGradient.addColorStop(0, '#163f65');
  rivalGradient.addColorStop(1, '#4da3ff');
  ctx.fillStyle = rivalGradient;
  ctx.beginPath();
  ctx.arc(914, 148, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,.8)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 42px Arial';
  ctx.fillText(getTeamInitials(opponent), 914, 163);
  ctx.restore();

  ctx.fillStyle = '#10283f';
  ctx.font = '700 66px Arial';
  ctx.fillText('CONVOCATORIA', 250, 145);
  ctx.font = '600 34px Arial';
  ctx.fillStyle = '#1e4e74';
  ctx.fillText('EL INTER DE VERDUN', 250, 188);
  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(250, 214, 700, 3);

  ctx.fillStyle = '#0f2c46';
  ctx.textAlign = 'center';
  ctx.font = '800 82px Arial';
  ctx.fillText(`VS ${String(opponent).toUpperCase()}`, 540, 335);
  ctx.font = '600 38px Arial';
  ctx.fillStyle = '#1a4265';
  ctx.fillText(formattedDate, 540, 395);
  ctx.font = '700 40px Arial';
  ctx.fillStyle = '#113756';
  ctx.fillText(`${formattedTime}h`, 540, 447);

  const chips = [
    { text: match.home ? 'CASA' : 'FUERA', x: 356, w: 170 },
    { text: venue, x: 540, w: 380 }
  ];
  chips.forEach((chip) => {
    drawRoundedRect(ctx, chip.x, 482, chip.w, 56, 24);
    ctx.fillStyle = '#e1f2ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 79, 118, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#15476a';
    ctx.font = chip.w < 220 ? '700 30px Arial' : '600 26px Arial';
    ctx.fillText(chip.text, chip.x + chip.w / 2, 518);
  });

  drawRoundedRect(ctx, 56, 630, 968, 560, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(19, 50, 79, 0.08)';
  ctx.stroke();

  ctx.textAlign = 'start';
  drawRoundedRect(ctx, 86, 666, 298, 478, 24);
  ctx.fillStyle = '#f2f8ff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(19, 50, 79, 0.12)';
  ctx.stroke();

  ctx.fillStyle = '#113756';
  ctx.font = '700 42px Arial';
  ctx.fillText('Convocados', 112, 722);
  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(112, 738, 190, 3);

  const maxConvocados = 15;
  const visibleConvocados = convocados.slice(0, maxConvocados);
  if (!visibleConvocados.length) {
    ctx.fillStyle = '#355b78';
    ctx.font = '500 27px Arial';
    ctx.fillText('Sin confirmaciones aún', 112, 790);
  } else {
    visibleConvocados.forEach((player, index) => {
      const y = 792 + index * 23;
      const dorsal = Number(player?.dorsal);
      const hasDorsal = Number.isFinite(dorsal) && dorsal > 0;
      ctx.fillStyle = '#163f60';
      ctx.font = hasDorsal ? '700 23px Arial' : '500 23px Arial';
      const label = hasDorsal ? `${dorsal}. ${shortPlayerName(player?.name)}` : shortPlayerName(player?.name);
      ctx.fillText(label, 112, y);
    });
    if (convocados.length > maxConvocados) {
      ctx.fillStyle = '#5c7890';
      ctx.font = '500 19px Arial';
      ctx.fillText(`+${convocados.length - maxConvocados} más`, 112, 1140);
    }
  }

  drawRoundedRect(ctx, 408, 666, 592, 478, 24);
  ctx.fillStyle = '#347a51';
  ctx.fill();
  const turfGradient = ctx.createLinearGradient(408, 666, 1000, 1144);
  turfGradient.addColorStop(0, 'rgba(255,255,255,0.11)');
  turfGradient.addColorStop(1, 'rgba(255,255,255,0.02)');
  ctx.fillStyle = turfGradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Campo en vertical, como en la app: portería propia abajo y medio campo horizontal.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(438, 694, 532, 420);
  ctx.beginPath();
  ctx.moveTo(438, 904);
  ctx.lineTo(970, 904);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(704, 904, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(624, 1054, 160, 60);
  ctx.strokeRect(624, 694, 160, 60);

  const drawLineupPlate = (x, y, player, index) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 8;
    drawRoundedRect(ctx, x - 54, y - 26, 108, 52, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    const dorsal = Number(player?.dorsal);
    const hasDorsal = Number.isFinite(dorsal) && dorsal > 0;
    ctx.fillStyle = '#123957';
    ctx.font = '700 20px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(hasDorsal ? `#${dorsal}` : `#${index + 1}`, x, y - 4);
    ctx.font = '500 15px Arial';
    ctx.fillStyle = '#2b5878';
    ctx.fillText(shortPlayerName(player?.name || ''), x, y + 15);
  };

  if (lineupRows?.length) {
    const lineupAssignments = Object.fromEntries((lineupRows || [])
      .filter((row) => row?.position_slot && row?.player_id)
      .map((row) => [String(row.position_slot), String(row.player_id)]));
    const storedFormation = getMatches().find((m) => m.id === matchId)?.lineupFormation;
    const posterFormation = storedFormation && FORMATIONS[storedFormation]
      && Object.keys(lineupAssignments).every((slot) => FORMATIONS[storedFormation].slots.includes(slot))
      ? storedFormation
      : detectFormation(lineupAssignments);
    const posterLayout = getFormationLayout(posterFormation);
    const slotCoords = Object.fromEntries(Object.entries(posterLayout).map(([slot, pos]) => (
      [slot, [408 + (pos.x / 100) * 592, 666 + (pos.y / 100) * 478]]
    )));
    const normalizedRows = lineupRows
      .filter((row) => row?.position_slot && row?.player_id)
      .sort((a, b) => String(a.position_slot).localeCompare(String(b.position_slot)));

    normalizedRows.slice(0, 8).forEach((slot, i) => {
      const p = playersById[String(slot.player_id)];
      const [x, y] = slotCoords[String(slot.position_slot)] || [704, 904];
      drawLineupPlate(x, y, p, i);
    });
    ctx.textAlign = 'start';
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 38px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Alineación por confirmar', 704, 924);
    ctx.textAlign = 'start';
  }

  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(80, 1248, 920, 3);
  ctx.fillStyle = '#13324f';
  ctx.font = '600 28px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('@interdeverdunbcn   #InterDeVerdun', 540, 1298);
  ctx.textAlign = 'start';

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const datePart = new Date(match.date || Date.now()).toISOString().slice(0, 10);
  link.href = url;
  const rivalPart = String(match.rival || 'rival').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').toLowerCase() || 'rival';
  link.download = `convocatoria_${datePart}_${rivalPart}.png`;
  link.click();
  URL.revokeObjectURL(url);

  if (imageLoadFailed) {
    showToastOrAlert('Cartel generado sin algunos recursos visuales (fondo/escudo).', 'error');
  }
}

function openAdminLineupForMatch(matchId) {
  if (!isStaff()) return showToast('Solo staff', 'error');
  if (!isUuid(matchId)) return showToast('Este partido no es UUID', 'error');
  state.lineupEditor.selectedMatchId = matchId;
  state.lineupEditor.selectedMatchAuto = false;
  state.staff.jornadaMatchId = matchId;
  hydrateLineupEditor(matchId);
  window.location.hash = staffHash('jornada');
  renderAdmin();
  route();
  requestAnimationFrame(() => document.getElementById('lineupFieldAdmin')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
}

function openPlayerModal(playerId) {
  const player = getPlayers().find((item) => item.id === playerId);
  if (!player) return;
  const rows = getPlayerScoreRows();
  const row = rows.find((item) => item.id === player.id) || {};
  const achievements = getPlayerAchievements(player, rows);
  const content = $('playerModalContent');
  if (!content) return;

  content.innerHTML = `
    <section class="player-modal-hero">
      <div class="player-modal-shirt">
        <span>${player.dorsal || '-'}</span>
      </div>
      <div>
        <span class="player-modal-eyebrow">Ficha jugador</span>
        <h3>${escapeHtml(player.name)}</h3>
        <p>${escapeHtml(player.position || 'N/D')}</p>
      </div>
    </section>
    <section class="player-modal-stats">
      ${[
        ['Goles', player.stats.goles || 0],
        ['Asist.', player.stats.asistencias || 0],
        ['MVP', getPlayerMvpCount(player.id)],
        ['TA', player.stats.amarillas || 0],
        ['TR', player.stats.rojas || 0],
        ['Conv.', row.confirmed || 0],
        ['Puntos', row.points || 0]
      ].map(([label, value]) => `<article><small>${label}</small><strong>${value}</strong></article>`).join('')}
    </section>
    <section class="player-modal-achievements">
      <h4>Logros</h4>
      ${achievements.length
        ? `<div>${achievements.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div>`
        : '<p class="muted">Aún no hay logros automáticos con los datos actuales.</p>'}
    </section>
  `;

  $('playerModal')?.showModal();
}

function getMatchAttendanceCounts(matchId) {
  if (state.convocatoria.matchId !== matchId) return null;
  // Porteros y jugadores activos con cuenta; los entrenadores no suman.
  return countConvocatoriaStatuses(getConvocatoriaMembers().filter((p) => !isCoach(p)));
}

function getMatchModalTabs() {
  return [
    { id: 'resumen', label: 'Resumen' },
    { id: 'convocatoria', label: 'Convocatoria' },
    { id: 'alineacion', label: 'Alineación' },
    { id: 'plan', label: 'Plan táctico' },
    { id: 'estadisticas', label: 'Stats' },
    { id: 'mvp', label: 'MVP' }
  ];
}

function renderMatchModalTabs(match) {
  const tabs = $('modalTabs');
  if (!tabs) return;
  const active = state.matchModal.tab || 'resumen';
  tabs.innerHTML = getMatchModalTabs().map((tab) => `
    <button type="button" class="${active === tab.id ? 'is-active' : ''}" data-action="match-tab" data-tab="${tab.id}" data-match-id="${match.id}">
      ${escapeHtml(tab.label)}
    </button>
  `).join('');
}

function renderMatchModalContent(match) {
  if (!match) return;
  const [homeGoals, awayGoals] = getMatchResultTuple(match);
  const hasResult = homeGoals != null && awayGoals != null;
  const eventSummary = getMatchEventSummary(match);
  const mvpLeaders = getMatchMvpLeaders(match.id);
  const recentForm = getRecentInterForm(5);
  const textualResult = match.result_text || match.resultText || match.resultado_texto || '';
  const counts = getMatchAttendanceCounts(match.id);
  const formation = getFormationForMatch(match.id);
  const tab = state.matchModal.tab || 'resumen';
  const lineupCard = $('lineupCardModal');

  renderMatchModalTabs(match);
  if (lineupCard) lineupCard.classList.toggle('hidden', tab !== 'alineacion');

  if (tab === 'convocatoria') {
    $('modalSummary').innerHTML = `
      <section class="modal-tab-panel">
        <h4>Convocatoria</h4>
        ${counts
          ? `<div class="modal-kpi-grid">
              <article><small>Voy</small><strong>${counts.yes}</strong></article>
              <article><small>Duda</small><strong>${counts.maybe}</strong></article>
              <article><small>No voy</small><strong>${counts.no}</strong></article>
              <article><small>Pend.</small><strong>${counts.pending}</strong></article>
            </div>`
          : '<p class="muted">Abre la convocatoria para cargar el resumen de este partido.</p>'}
        <button type="button" class="btn btn-secondary" id="modalGoConvBtn">Ir a convocatoria</button>
      </section>
    `;
    $('modalGoConvBtn')?.addEventListener('click', () => {
      state.selectedMatchId = match.id;
      state.selectedMatchAuto = match.id === getDefaultConvocatoriaMatch()?.id;
      $('matchModal')?.close();
      window.location.hash = '#convocatoria';
      renderConvocatoria();
      route();
    });
    return;
  }

  if (tab === 'alineacion') {
    $('modalSummary').innerHTML = `
      <section class="modal-tab-panel">
        <h4>Alineación publicada</h4>
        <p class="muted">Vista táctica del partido. El admin puede editarla desde el botón inferior.</p>
      </section>
    `;
    return;
  }

  if (tab === 'plan') {
    // Consejos de la formación y, debajo, las ideas del equipo para ese partido (solo lectura).
    // Carga sus propias filas: así no se cruza con el tablero de Home.
    const renderPlan = (ideas) => {
      $('modalSummary').innerHTML = renderTacticalInsight(formation, { title: 'Plan táctico del partido' })
        + renderIdeasBoard(match, { readOnly: true, rows: ideas?.rows ?? null, status: ideas?.status ?? 'loading' });
    };
    renderPlan(null);
    if (supabaseClient && isUuid(match.id)) {
      Promise.all([fetchMatchIdeas(match.id), ensureStaffProfiles()]).then(([ideas]) => {
        if ($('matchModal')?.open && state.matchModal.matchId === match.id && state.matchModal.tab === 'plan') renderPlan(ideas);
      });
    }
    return;
  }

  if (tab === 'estadisticas') {
    $('modalSummary').innerHTML = `
      <section class="modal-tab-panel">
        <h4>Estadísticas del acta</h4>
        <div class="modal-kpi-grid">
          <article><small>Goles Inter</small><strong>${eventSummary.goals.length}</strong></article>
          <article><small>Asistencias</small><strong>${eventSummary.assists.length}</strong></article>
          <article><small>Tarjetas</small><strong>${eventSummary.cards.length}</strong></article>
          <article><small>Estado</small><strong>${hasResult ? 'Final' : 'Sin acta'}</strong></article>
        </div>
        ${eventSummary.goals.length ? `<ul class="modal-event-list">${eventSummary.goals.map((goal) => `<li>${escapeHtml(goal)}</li>`).join('')}</ul>` : '<p class="muted">Sin eventos de acta todavía.</p>'}
      </section>
    `;
    return;
  }

  if (tab === 'mvp') {
    $('modalSummary').innerHTML = `
      <section class="modal-tab-panel">
        <h4>MVP del partido</h4>
        ${mvpLeaders.length
          ? `<div class="modal-mvp-list">${mvpLeaders.map((item, index) => `<span>${index + 1}. ${escapeHtml(item.name)} · ${item.total}</span>`).join('')}</div>`
          : '<p class="muted">Aún no hay votos MVP para este partido.</p>'}
      </section>
    `;
    return;
  }

  $('modalSummary').innerHTML = `
    <section class="match-compare">
      <article>
        <small>Inter</small>
        <strong>${hasResult ? (match.home ? homeGoals : awayGoals) : '-'}</strong>
        <span>${recentForm.length ? recentForm.map((item) => `<i class="form-dot mini ${item === 'G' ? 'is-win' : (item === 'E' ? 'is-draw' : 'is-loss')}">${item}</i>`).join('') : 'Sin racha'}</span>
      </article>
      <article>
        <small>${escapeHtml(match.rival || 'Rival')}</small>
        <strong>${hasResult ? (match.home ? awayGoals : homeGoals) : '-'}</strong>
        <span>${escapeHtml(match.home ? 'Inter local' : 'Inter visitante')}</span>
      </article>
    </section>
    <p><strong>Localía:</strong> ${match.home ? 'Casa' : 'Fuera'} · <strong>Campo:</strong> ${escapeHtml(match.venue || 'Velòdrom F7')}</p>
    ${textualResult ? `<p><strong>Resumen:</strong> ${escapeHtml(textualResult)}</p>` : ''}
    ${eventSummary.goals.length ? `<div class="inter-scorers"><h4>Goles del Inter</h4><ul>${eventSummary.goals.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul></div>` : ''}
    ${eventSummary.assists.length ? `<p><strong>Asistencias:</strong> ${escapeHtml(eventSummary.assists.join(', '))}</p>` : ''}
    ${mvpLeaders.length ? `<p><strong>MVP:</strong> ${escapeHtml(mvpLeaders.map((item) => item.name).join(', '))}</p>` : ''}
    ${eventSummary.cards.length ? `<p><strong>Tarjetas:</strong> ${escapeHtml(eventSummary.cards.join(', '))}</p>` : ''}
  `;
}

function openMatchModal(matchId) {
  const m = getMatches().find((x) => x.id === matchId);
  if (!m) return;
  const [homeGoals, awayGoals] = getMatchResultTuple(m);
  const hasResult = homeGoals != null && awayGoals != null;
  const isFuture = new Date(m.date) >= new Date();
  const status = hasResult ? 'FINALIZADO' : (isFuture ? 'PRÓXIMO' : 'SIN ACTA');
  const jornada = m.jornada || m.matchday || m.round || '';
  const localTeam = m.home ? 'Inter F7' : (m.rival || 'Rival');
  const awayTeam = m.home ? (m.rival || 'Rival') : 'Inter F7';
  const resultLabel = hasResult ? `${homeGoals} - ${awayGoals}` : '-';
  const sameModal = state.matchModal.matchId === m.id;
  state.matchModal = { matchId: m.id, tab: sameModal ? (state.matchModal.tab || 'resumen') : 'resumen' };

  $('modalHeader').innerHTML = `
    <p class="match-modal-meta-top">${jornada ? `<span class="badge">${escapeHtml(jornada)}</span>` : ''}<span>${escapeHtml(formatDate(m.date))}</span></p>
    <p class="match-modal-status ${hasResult ? 'is-final' : 'is-pending'}">${status}</p>
  `;

  $('modalHero').innerHTML = `
    <div class="team-side team-side--local">
      <p class="team-name">${escapeHtml(localTeam)}</p>
      <img class="team-shield team-logo" src="${getTeamLogo(localTeam)}" alt="Escudo ${escapeHtml(localTeam)}" />
    </div>
    <p class="match-score" aria-label="Marcador">${resultLabel}</p>
    <div class="team-side team-side--away">
      <img class="team-shield team-logo" src="${getTeamLogo(awayTeam)}" alt="Escudo ${escapeHtml(awayTeam)}" />
      <p class="team-name">${escapeHtml(awayTeam)}</p>
    </div>
  `;

  renderLineupForMatch('lineupFieldModal', 'lineupModalMessage', m.id);
  renderMatchModalContent(m);
  if (isUuid(m.id)) {
    loadConvocatoriaData(m.id).then(() => {
      if (state.matchModal.matchId === m.id && $('matchModal')?.open) renderMatchModalContent(m);
    });
  }

  const adminZone = $('modalAdminEdit');
  const adminMode = isStaff();
  adminZone.classList.toggle('hidden', !adminMode);
  $('openLineupEditorFromModalBtn').classList.toggle('hidden', !adminMode);
  $('openLineupEditorFromModalBtn').textContent = 'Editar alineación';
  $('openPostMatchFromModalBtn').textContent = 'Abrir acta';
  $('openPostMatchFromModalBtn').onclick = () => openAdminActaForMatch(m.id);
  $('openLineupEditorFromModalBtn').onclick = () => openAdminLineupForMatch(m.id);

  $('matchModal').showModal();
}

function applyAuthUI(session) {
  state.session = session;
  const loggedIn = Boolean(session?.user);
  $('loginScreen').classList.toggle('hidden', loggedIn);
  $('app').classList.toggle('hidden', !loggedIn);

  if (!loggedIn) {
    state.profile = null;
    resetIdeasState();
    state.profileStatus = 'loading';
    state.profileFetchErrorMessage = '';
    state.pendingMatches = [];
    setProfileBanner('');
    renderAuthDebugPanel();
    window.location.hash = '#home';
    return;
  }

  if (state.profileStatus !== 'ready') {
    document.querySelector('.admin-tab')?.classList.add('hidden');
    document.querySelector('[data-view="admin"]')?.classList.add('hidden');
  }

  if (!window.location.hash) window.location.hash = '#home';
  if (state.profileStatus === 'ready') renderAll();
}

async function hydrateSessionData() {
  await loadData();
  await refreshPostMatchState();
  // Paso 8 (D5): sin elección manual, cada recarga vuelve al partido activo.
  const defaultMatch = getDefaultConvocatoriaMatch();
  if (!state.selectedMatchId || state.selectedMatchAuto !== false) {
    state.selectedMatchId = defaultMatch?.id || null;
    state.selectedMatchAuto = true;
  }
  await loadConvocatoriaData(state.selectedMatchId);
  if (!state.mvp.selectedMatchId || state.mvp.selectedMatchAuto !== false) {
    state.mvp.selectedMatchId = getMvpDefaultMatch()?.id || null;
    state.mvp.selectedMatchAuto = true;
  }
  await loadMvpData(state.mvp.selectedMatchId);
  // Editor de alineación: el partido activo, salvo que se haya elegido otro.
  // Con cambios sin guardar no se toca.
  const lineupMatchId = state.lineupEditor.selectedMatchAuto === false && isUuid(state.lineupEditor.selectedMatchId)
    ? state.lineupEditor.selectedMatchId
    : (isUuid(defaultMatch?.id) ? defaultMatch.id : null);
  if (lineupMatchId && !state.lineupEditor.isDirty) hydrateLineupEditor(lineupMatchId);
}

async function syncSession() {
  if (!supabaseClient) {
    $('loginError').textContent = 'No se pudo inicializar Supabase.';
    applyAuthUI(null);
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    $('loginError').textContent = 'Error al recuperar sesión.';
    applyAuthUI(null);
    return;
  }

  const user = data.session?.user;
  if (!user) {
    state.profile = null;
    state.profileStatus = 'loading';
    state.profileFetchErrorMessage = '';
    applyAuthUI(null);
    return;
  }

  applyAuthUI(data.session);
  await fetchCurrentProfile(user.id);
  if (state.profileStatus !== 'ready') {
    renderAuthDebugPanel();
    return;
  }
  await hydrateSessionData();
  renderAll();
  renderAuthDebugPanel();
}

function bindEvents() {
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('loginError').textContent = '';

    const creds = buildAuthCredentials();
    if (!creds.email || !creds.password) {
      $('loginError').textContent = 'Indica nombre/email y contraseña.';
      return;
    }

    const submitBtn = $('loginSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Entrando...';
    const { error } = await supabaseClient.auth.signInWithPassword(creds);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Entrar';
    if (error) {
      $('loginError').textContent = error.message || 'Credenciales incorrectas.';
      return;
    }

    await syncSession();
  });

  $('logoutBtn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    applyAuthUI(null);
  });

  $('goConfirmBtn').addEventListener('click', () => {
    const nextMatchId = getActiveMatch()?.id;
    if (isUuid(nextMatchId)) {
      state.selectedMatchId = nextMatchId;
      state.selectedMatchAuto = true;
    }
    window.location.hash = '#convocatoria';
    renderConvocatoria();
    route();
  });

  $('matchSelector').addEventListener('change', async (e) => {
    state.selectedMatchId = e.target.value;
    state.selectedMatchAuto = false;
    console.log('[attendance] match change', state.selectedMatchId, typeof state.selectedMatchId);
    await loadConvocatoriaData(state.selectedMatchId);
    renderConvocatoria();
  });

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.id === 'homeRefreshBtn') {
      console.log('[refresh] botón pulsado');
      await refreshHomeDataManually();
      return;
    }

    if (btn.dataset.action === 'team-stats-tab') {
      state.teamStats = state.teamStats || { tab: 'goals', attendanceStatus: 'idle', attendanceByPlayerId: null };
      state.teamStats.tab = btn.dataset.tab || 'goals';
      renderTeamStatsBlock();
      return;
    }

    if (btn.dataset.action === 'open-player') {
      openPlayerModal(btn.dataset.playerId);
      return;
    }

    if (btn.dataset.action === 'official-tab') {
      state.officialLeagueTab = btn.dataset.tab || 'standings';
      renderOfficialLeaguePanel();
      return;
    }

    if (btn.dataset.action === 'calendar-filter') {
      state.calendarFilter = btn.dataset.filter || 'all';
      renderCalendario();
      return;
    }

    // --- Ideas para el partido ---
    if (btn.dataset.action === 'idea-save') {
      const matchId = btn.dataset.matchId;
      const match = getMatches().find((item) => item.id === matchId);
      btn.disabled = true;
      await saveMyIdea(matchId, $('ideaInput')?.value ?? '');
      btn.disabled = false;
      renderHomeIdeas(match, { force: true });
      return;
    }

    if (btn.dataset.action === 'idea-hide' || btn.dataset.action === 'idea-show') {
      btn.disabled = true;
      await setIdeaHidden(btn.dataset.ideaId, btn.dataset.action === 'idea-hide');
      renderHomeIdeas(getActiveMatch(), { force: true });
      return;
    }

    if (btn.dataset.action === 'match-tab') {
      state.matchModal.matchId = btn.dataset.matchId || state.matchModal.matchId;
      state.matchModal.tab = btn.dataset.tab || 'resumen';
      const match = getMatches().find((item) => item.id === state.matchModal.matchId);
      if (match) renderMatchModalContent(match);
      return;
    }

    if (btn.dataset.action === 'open-official') {
      const url = btn.dataset.url || OFFICIAL_LINKS.standings;
      window.open(url, '_blank', 'noopener');
      return;
    }

    if (btn.dataset.action === 'lineup-slot') {
      state.lineupEditor.selectedSlot = btn.dataset.slot;
      renderLineupEditor();
      return;
    }

    if (btn.dataset.action === 'set-formation') {
      const nextFormation = btn.dataset.formation;
      if (!FORMATIONS[nextFormation]) return;

      state.lineupEditor.formation = nextFormation;
      state.lineupEditor.assignments = normalizeAssignmentsForFormation(state.lineupEditor.assignments, nextFormation);
      state.lineupEditor.isDirty = true;
      if (!FORMATIONS[nextFormation].slots.includes(state.lineupEditor.selectedSlot)) {
        state.lineupEditor.selectedSlot = FORMATIONS[nextFormation].slots[0];
      }
      renderLineupEditor();
      return;
    }

    if (btn.dataset.action === 'payment-save-settings') {
      await savePaymentSettings();
      return;
    }

    if (btn.dataset.action === 'payment-set') {
      await updatePlayerPayment(btn.dataset.playerId, btn.dataset.paymentAction);
      return;
    }

    if (btn.dataset.action === 'squad-set-active') {
      await setPlayerActive(btn.dataset.playerId, btn.dataset.active === 'true');
      return;
    }

    // --- Pantalla Staff ---
    if (btn.dataset.action === 'staff-tab') {
      window.location.hash = `#staff/${btn.dataset.tab || 'jornada'}`;
      return;
    }

    if (btn.dataset.action === 'staff-att-row') {
      state.staff.expandedPlayerId = state.staff.expandedPlayerId === btn.dataset.playerId ? null : btn.dataset.playerId;
      renderAdmin();
      return;
    }

    if (btn.dataset.action === 'staff-att') {
      const { matchId, userId, status } = btn.dataset;
      if (!isStaff() || !isUuid(matchId) || !isUuid(userId)) return showToast('No se puede cambiar esta respuesta', 'error');
      const ok = await saveAttendance(matchId, userId, status);
      if (!ok) return;
      // Con «Voy» la fila sigue abierta para responder lo del coche.
      if (status !== 'yes' || !state.convocatoria.carColumn) state.staff.expandedPlayerId = null;
      await loadConvocatoriaData(matchId);
      state.homeAttendanceSummary = { matchId: null, status: 'idle', counts: null };
      renderAll();
      return;
    }

    if (btn.dataset.action === 'staff-close-att') {
      await setMatchClosure('attendance', btn.dataset.matchId, new Date().toISOString());
      return;
    }

    if (btn.dataset.action === 'staff-reopen-att') {
      const match = getMatches().find((m) => m.id === btn.dataset.matchId);
      if (!match) return;
      await setMatchClosure('attendance', match.id, new Date(match.date).toISOString());
      return;
    }

    if (btn.dataset.action === 'staff-default-att') {
      await setMatchClosure('attendance', btn.dataset.matchId, null);
      return;
    }

    if (btn.dataset.action === 'staff-mvp-close') {
      if (!window.confirm('¿Cerrar la votación MVP de este partido? Nadie más podrá votar ni cambiar su voto.')) return;
      await setMatchClosure('mvp', btn.dataset.matchId, new Date().toISOString());
      return;
    }

    // Paso 8: con la ventana automática, reabrir es fijar un cierre nuevo (24 h desde ahora).
    if (btn.dataset.action === 'staff-mvp-reopen') {
      await setMatchClosure('mvp', btn.dataset.matchId, new Date(Date.now() + 24 * 3600 * 1000).toISOString());
      return;
    }

    if (btn.dataset.action === 'staff-mvp-auto') {
      await setMatchClosure('mvp', btn.dataset.matchId, null);
      return;
    }

    if (btn.dataset.action === 'staff-player-edit') {
      state.staff.editingPlayerId = btn.dataset.playerId;
      renderAdmin();
      return;
    }

    if (btn.dataset.action === 'staff-player-cancel') {
      state.staff.editingPlayerId = null;
      renderAdmin();
      return;
    }

    if (btn.dataset.action === 'staff-player-save') {
      await saveStaffPlayer(btn.dataset.playerId);
      return;
    }

    if (btn.dataset.action === 'staff-player-add') {
      await addStaffPlayer();
      return;
    }

    if (btn.dataset.action === 'att') {
      const status = btn.dataset.status;
      const matchId = $('matchSelector').value;
      const mappedUserId = btn.dataset.userId;
      const adminMode = isAdmin();
      const userId = adminMode ? mappedUserId : getSessionUser()?.id;
      console.log('[attendance] click save context', { selectedMatchId: matchId, type: typeof matchId, isAdmin: adminMode, targetUserId: userId });

      if (!matchId) {
        const error = { message: 'Partido no seleccionado', code: 'NO_MATCH' };
        console.error('[attendance] error', error);
        showToast('Error guardando asistencia: ' + error.message, 'error');
        return;
      }

      if (!isUuid(matchId)) {
        const error = { message: 'El partido seleccionado no es UUID de Supabase', code: 'BAD_MATCH_ID', matchId };
        console.error('[attendance] error', error);
        showToast('Error guardando asistencia: ' + error.message, 'error');
        return;
      }

      if (!supabaseClient) {
        const error = { message: 'Supabase no disponible', code: 'NO_CLIENT' };
        console.error('[attendance] error', error);
        showToast('Error guardando asistencia: ' + error.message, 'error');
        return;
      }

      if (!userId) {
        const error = { message: 'Ese jugador aún no tiene cuenta vinculada', code: 'NO_PROFILE' };
        console.error('[attendance] error', error);
        showToast(error.message, 'error');
        return;
      }

      const canEdit = adminMode || getSessionUser()?.id === userId;
      if (!canEdit) {
        const error = { message: 'Sin permisos para editar esta fila', code: 'FORBIDDEN' };
        console.error('[attendance] error', error);
        showToast('Error guardando asistencia: ' + error.message, 'error');
        return;
      }

      const ok = await saveAttendance(matchId, userId, status);
      if (!ok) return;

      state.selectedMatchId = matchId;
      await loadConvocatoriaData(matchId);
      state.homeAttendanceSummary = { matchId: null, status: 'idle', counts: null };
      renderConvocatoria();
      renderHome();
      showToast('Asistencia guardada');
    }

    // Paso 7: «¿Vienes en coche?» en la fila propia (Convocatoria) o desde Staff.
    if (btn.dataset.action === 'att-car' || btn.dataset.action === 'staff-att-car') {
      const { matchId, userId } = btn.dataset;
      const fromStaff = btn.dataset.action === 'staff-att-car';
      if (fromStaff ? !isStaff() : userId !== getSessionUser()?.id) {
        showToast('Sin permisos para cambiar esta respuesta', 'error');
        return;
      }
      const ok = await saveAttendanceCar(matchId, userId, btn.dataset.value === 'yes');
      if (!ok) return;
      state.homeAttendanceSummary = { matchId: null, status: 'idle', counts: null };
      if (fromStaff) {
        renderAll();
      } else {
        renderConvocatoria();
        renderHome();
      }
      return;
    }

    if (btn.dataset.action === 'open-match') {
      openMatchModal(btn.dataset.id);
      return;
    }

  });

  $('mvpMatchSelector').addEventListener('change', async (e) => {
    state.mvp.selectedMatchId = e.target.value;
    state.mvp.selectedMatchAuto = false;
    await loadMvpData(state.mvp.selectedMatchId);
    renderMvp();
  });

  $('voteBtn').addEventListener('click', async () => {
    const matchId = $('mvpMatchSelector').value;
    const playerId = $('mvpPlayerSelector').value;

    if (!isUuid(matchId) || !isUuid(playerId)) {
      const error = { message: 'match/player id inválido para MVP UUID', code: 'BAD_MVP_IDS', matchId, playerId };
      console.error(error);
      showToast(error.message, 'error');
      return;
    }

    if (!supabaseClient) {
      const error = { message: 'Supabase no disponible', code: 'NO_CLIENT' };
      console.error(error);
      showToast(error.message, 'error');
      return;
    }

    const ok = await saveMvpVote(matchId, playerId);
    if (!ok) return;

    state.mvp.selectedMatchId = matchId;
    await loadMvpData(matchId);
    $('voteMessage').textContent = 'Voto registrado.';
    renderMvp();
    renderHome();
  });

  $('closeModalBtn')?.addEventListener('click', () => $('matchModal')?.close());
  $('closePlayerModalBtn')?.addEventListener('click', () => $('playerModal')?.close());
  window.addEventListener('hashchange', route);
  // Staff: cada pestaña tiene su ruta y solo se pinta la abierta.
  window.addEventListener('hashchange', () => {
    if (isAdminViewHash()) renderAdmin();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleAutoRefreshOnForeground('visibilitychange');
  });
  window.addEventListener('focus', () => scheduleAutoRefreshOnForeground('focus'));
}

async function init() {
  await loadData();
  bindEvents();

  if (!supabaseClient) {
    $('loginError').textContent = 'No se pudo cargar Supabase SDK.';
    return;
  }

  supabaseClient.auth.onAuthStateChange(async (_event, session) => {
    applyAuthUI(session || null);

    if (!session?.user) {
      return;
    }

    await fetchCurrentProfile(session.user.id);
    if (state.profileStatus !== 'ready') {
      renderAuthDebugPanel();
      return;
    }
    await hydrateSessionData();
    renderAll();
    renderAuthDebugPanel();
  });

  await syncSession();
}

init();

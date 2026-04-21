function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : '';

    if (action === 'getSeats') {
      return getSeats_(e);
    }

    if (action === 'getPanelData') {
      return getPanelData_(e);
    }

    if (action === 'getStops') {
      return getStops_(e);
    }

    if (action === 'getStudentMemos') {
      return getStudentMemos_(e);
    }

    if (action === 'getMyAccess') {
      return getMyAccess_(e);
    }

    return json_({
      success: false,
      message: 'Invalid action',
      receivedAction: action
    });
  } catch (error) {
    return json_({
      success: false,
      message: error.message,
      stack: String(error.stack || '')
    });
  }
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = data.action || '';

    if (action === 'toggleBoarding') {
      return toggleBoarding_(data);
    }

    if (action === 'saveSeatInfo') {
      return saveSeatInfo_(data);
    }

    if (action === 'moveSeat') {
      return moveSeat_(data);
    }

    if (action === 'tempMoveSeat') {
      return tempMoveSeat_(data);
    }

    if (action === 'savePanelData') {
      return savePanelData_(data);
    }

    if (action === 'saveStops') {
      return saveStops_(data);
    }

    if (action === 'saveExitState') {
      return saveExitState_(data);
    }

    if (action === 'resetLiveSession') {
      return resetLiveSession_(data);
    }

    if (action === 'saveStudentMemo') {
      return saveStudentMemo_(data);
    }

    return json_({
      success: false,
      message: 'Invalid action',
      receivedAction: action
    });
  } catch (error) {
    return json_({
      success: false,
      message: error.message,
      stack: String(error.stack || '')
    });
  }
}

/**
 * =========================
 * 설정
 * =========================
 */
const PANEL_DATA_SHEET_NAME = 'panel_data';
const STOPS_SHEET_NAME = 'stops';
const STAFF_ACCESS_SHEET_NAME = 'StaffAccess';

const MASTER_SEATS_SHEET_NAME = 'MasterSeats';
const LIVE_SESSION_SHEET_NAME = 'LiveSession';
const MOVE_LOG_SHEET_NAME = 'MoveLog';
const CENTER_MEMO_LOG_SHEET_NAME = 'CenterMemoLog';
const STUDENT_MEMO_LOG_SHEET_NAME = 'StudentMemoLog';
const EXIT_STATE_SHEET_NAME = 'exit_state';
const SEAT_SYNC_STATE_SHEET_NAME = 'SeatSyncState';

const SEAT_DATA_HEADERS = [
  'bus',
  'seat',
  'name',
  'grade',
  'color',
  'AM',
  'PM',
  'status',
  'studentId'
];

const STAFF_ACCESS_HEADERS = [
  'email',
  'bus',
  'role',
  'active'
];

/**
 * =========================
 * 이메일 로그인 / 권한 제어
 * =========================
 */

function getMyAccess_(e) {
  const access = getRequesterAccess_(e);

  return json_({
    success: true,
    email: access.email,
    bus: access.bus,
    role: access.role,
    active: access.active,
    allBuses: access.allBuses
  });
}

function getRequestEmailFromSource_(requestSource) {
  if (!requestSource) return '';

  const directCandidates = [
    requestSource.email,
    requestSource.userEmail,
    requestSource.requesterEmail
  ];

  for (let i = 0; i < directCandidates.length; i++) {
    const value = String(directCandidates[i] || '').trim().toLowerCase();
    if (value) return value;
  }

  if (requestSource.parameter) {
    const paramCandidates = [
      requestSource.parameter.email,
      requestSource.parameter.userEmail,
      requestSource.parameter.requesterEmail
    ];

    for (let i = 0; i < paramCandidates.length; i++) {
      const value = String(paramCandidates[i] || '').trim().toLowerCase();
      if (value) return value;
    }
  }

  return '';
}

function getCurrentUserEmail_(requestSource) {
  const requestedEmail = getRequestEmailFromSource_(requestSource);
  if (requestedEmail) return requestedEmail;

  try {
    const activeUserEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    if (activeUserEmail) return activeUserEmail;
  } catch (error) {}

  try {
    const effectiveUserEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    if (effectiveUserEmail) return effectiveUserEmail;
  } catch (error) {}

  throw new Error('로그인 이메일을 확인할 수 없습니다. 공개 Web App + Netlify proxy 구조에서는 요청에 email 값을 함께 보내야 합니다.');
}

function getRequesterAccess_(requestSource) {
  const email = getCurrentUserEmail_(requestSource);
  const sheet = getRequiredSheet_(STAFF_ACCESS_SHEET_NAME);
  ensureHeaders_(sheet, STAFF_ACCESS_HEADERS);

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    throw new Error('StaffAccess 시트에 권한 데이터가 없습니다.');
  }

  const headers = values[0].map(String);
  const emailCol = headers.indexOf('email');
  const busCol = headers.indexOf('bus');
  const roleCol = headers.indexOf('role');
  const activeCol = headers.indexOf('active');

  if (emailCol === -1) throw new Error('StaffAccess 헤더에 "email" 이 없습니다.');
  if (busCol === -1) throw new Error('StaffAccess 헤더에 "bus" 가 없습니다.');
  if (roleCol === -1) throw new Error('StaffAccess 헤더에 "role" 이 없습니다.');
  if (activeCol === -1) throw new Error('StaffAccess 헤더에 "active" 가 없습니다.');

  for (let i = 1; i < values.length; i++) {
    const rowEmail = String(values[i][emailCol] || '').trim().toLowerCase();
    if (!rowEmail) continue;
    if (rowEmail !== email) continue;

    const role = String(values[i][roleCol] || '').trim().toLowerCase();
    const active = String(values[i][activeCol] || '').trim().toUpperCase();
    const rawBus = String(values[i][busCol] || '').trim();
    const isAdmin = role === 'admin';
    const allBuses = isAdmin || rawBus.toUpperCase() === 'ALL';
    const bus = allBuses ? 'ALL' : normalizeBusId_(rawBus);

    if (active !== 'Y') {
      throw new Error('이 계정은 비활성화되어 있어 접근할 수 없습니다. email=' + email);
    }

    if (!role) {
      throw new Error('StaffAccess 에 role 값이 없습니다. email=' + email);
    }

    if (!allBuses && !bus) {
      throw new Error('StaffAccess 에 bus 값이 없습니다. email=' + email);
    }

    return {
      email: email,
      role: role,
      active: active,
      bus: bus,
      allBuses: allBuses
    };
  }

  throw new Error('StaffAccess 에 등록되지 않은 계정입니다. email=' + email);
}

function assertAuthorizedForBus_(busValue, requestSource) {
  const requestedBus = normalizeBusId_(busValue || '');
  if (!requestedBus) {
    throw new Error('권한 검사 대상 bus 값이 없습니다.');
  }

  const access = getRequesterAccess_(requestSource);

  if (access.allBuses) {
    return access;
  }

  if (!isSameBusId_(access.bus, requestedBus)) {
    throw new Error('이 버스에 대한 권한이 없습니다. email=' + access.email + ', requestedBus=' + requestedBus);
  }

  return access;
}

/**
 * =========================
 * bus ID 정규화 / 레거시 별칭
 * =========================
 */
const BUS_ALIAS_GROUPS = {
  BUS_12: ['BUS_12', '12', 'seats', 'Seats', 'SEATS'],
  BUS_A: ['BUS_A', 'A', 'A bus', 'A Bus', 'Bus A', 'bus a', 'A_bus', 'a_bus'],
  BUS_B: ['BUS_B', 'B', 'B bus', 'B Bus', 'Bus B', 'bus b', 'B_bus', 'b_bus'],
  BUS_C: ['BUS_C', 'C', 'C bus', 'C Bus', 'Bus C', 'bus c', 'C_bus', 'c_bus'],
  BUS_D: ['BUS_D', 'D', 'D bus', 'D Bus', 'Bus D', 'bus d', 'D_bus', 'd_bus'],
  BUS_E: ['BUS_E', 'E', 'E bus', 'E Bus', 'Bus E', 'bus e', 'E_bus', 'e_bus'],
  BUS_F: ['BUS_F', 'F', 'F bus', 'F Bus', 'Bus F', 'bus f', 'F_bus', 'f_bus'],
  BUS_G: ['BUS_G', 'G', 'G bus', 'G Bus', 'Bus G', 'bus g', 'G_bus', 'g_bus'],
  BUS_H: ['BUS_H', 'H', 'H bus', 'H Bus', 'Bus H', 'bus h', 'H_bus', 'h_bus'],
  BUS_I: ['BUS_I', 'I', 'I bus', 'I Bus', 'Bus I', 'bus i', 'I_bus', 'i_bus'],
  BUS_J: ['BUS_J', 'J', 'J bus', 'J Bus', 'Bus J', 'bus j', 'J_bus', 'j_bus'],
  BUS_K: ['BUS_K', 'K', 'K bus', 'K Bus', 'Bus K', 'bus k', 'K_bus', 'k_bus'],
  BUS_L: ['BUS_L', 'L', 'L bus', 'L Bus', 'Bus L', 'bus l', 'L_bus', 'l_bus'],
  BUS_M: ['BUS_M', 'M', 'M bus', 'M Bus', 'Bus M', 'bus m', 'M_bus', 'm_bus'],
  BUS_N: ['BUS_N', 'N', 'N bus', 'N Bus', 'Bus N', 'bus n', 'N_bus', 'n_bus'],
  BUS_O: ['BUS_O', 'O', 'O bus', 'O Bus', 'Bus O', 'bus o', 'O_bus', 'o_bus'],
  BUS_P: ['BUS_P', 'P', 'P bus', 'P Bus', 'Bus P', 'bus p', 'P_bus', 'p_bus'],
  BUS_Q: ['BUS_Q', 'Q', 'Q bus', 'Q Bus', 'Bus Q', 'bus q', 'Q_bus', 'q_bus'],
  BUS_R: ['BUS_R', 'R', 'R bus', 'R Bus', 'Bus R', 'bus r', 'R_bus', 'r_bus'],
  BUS_S: ['BUS_S', 'S', 'S bus', 'S Bus', 'Bus S', 'bus s', 'S_bus', 's_bus'],
  BUS_T: ['BUS_T', 'T', 'T bus', 'T Bus', 'Bus T', 'bus t', 'T_bus', 't_bus'],
  BUS_U: ['BUS_U', 'U', 'U bus', 'U Bus', 'Bus U', 'bus u', 'U_bus', 'u_bus'],
  BUS_V: ['BUS_V', 'V', 'V bus', 'V Bus', 'Bus V', 'bus v', 'V_bus', 'v_bus'],
  BUS_W: ['BUS_W', 'W', 'W bus', 'W Bus', 'Bus W', 'bus w', 'W_bus', 'w_bus'],
  BUS_X: ['BUS_X', 'X', 'X bus', 'X Bus', 'Bus X', 'bus x', 'X_bus', 'x_bus'],
  BUS_SPARE_1: ['BUS_SPARE_1', 'SPARE_1', 'Spare Bus 1', 'spare bus 1', 'Spare1', 'spare1'],
  BUS_SPARE_2: ['BUS_SPARE_2', 'SPARE_2', 'Spare Bus 2', 'spare bus 2', 'Spare2', 'spare2'],
  BUS_SPARE_3: ['BUS_SPARE_3', 'SPARE_3', 'Spare Bus 3', 'spare bus 3', 'Spare3', 'spare3']
};

function normalizeBusId_(busValue) {
  const raw = String(busValue == null ? '' : busValue).trim();
  if (!raw) return '';

  const compact = raw.replace(/\s+/g, '').toUpperCase();

  const canonicalIds = Object.keys(BUS_ALIAS_GROUPS);
  for (let i = 0; i < canonicalIds.length; i++) {
    const canonicalId = canonicalIds[i];
    const aliases = BUS_ALIAS_GROUPS[canonicalId];

    for (let j = 0; j < aliases.length; j++) {
      const aliasCompact = String(aliases[j] == null ? '' : aliases[j])
        .trim()
        .replace(/\s+/g, '')
        .toUpperCase();

      if (compact === aliasCompact) {
        return canonicalId;
      }
    }
  }

  if (/^BUS_[A-Z0-9_]+$/.test(compact)) {
    return compact;
  }

  return raw;
}

function isSameBusId_(a, b) {
  return normalizeBusId_(a) === normalizeBusId_(b);
}

function getBusAliases_(busValue) {
  const canonical = normalizeBusId_(busValue);
  if (!canonical) return [];

  const aliases = BUS_ALIAS_GROUPS[canonical] || [canonical];
  const result = [];
  const seen = {};

  for (let i = 0; i < aliases.length; i++) {
    const item = String(aliases[i] == null ? '' : aliases[i]).trim();
    if (!item) continue;
    const key = item.toUpperCase();
    if (seen[key]) continue;
    seen[key] = true;
    result.push(item);
  }

  if (!seen[canonical.toUpperCase()]) {
    result.unshift(canonical);
  }

  return result;
}

function getRequiredLegacyBusSheet_(busValue) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const candidates = getBusAliases_(busValue);

  for (let i = 0; i < candidates.length; i++) {
    const sheet = ss.getSheetByName(candidates[i]);
    if (sheet) {
      return sheet;
    }
  }

  throw new Error('원본 버스 시트를 찾지 못했습니다. bus=' + normalizeBusId_(busValue));
}


function resolveLegacyRowBus_(rowBusCellValue, canonicalBusValue, hasBusColumn) {
  if (!hasBusColumn) {
    return canonicalBusValue;
  }

  const normalizedRowBus = normalizeBusId_(rowBusCellValue || '');
  if (normalizedRowBus) {
    return normalizedRowBus;
  }

  return canonicalBusValue;
}

/**
 * =========================
 * 색상 정규화
 * =========================
 */
const COLOR_HEX_TO_NAME_MAP = {
  '#FFF2CC': 'Yellow',
  '#FFE5CC': 'Peach',
  '#FFD6E0': 'Pink',
  '#F5E6CC': 'Beige',
  '#D5F5E3': 'LightGreen',
  '#D9EAF7': 'Sky',
  '#EADCF8': 'Lavender',
  '#D6EAF8': 'LightBlue',
  '#E8DAEF': 'LightPurple',
  '#FAD7A0': 'LightOrange',
  '#E5E7E9': 'LightGray',
  '#FFB3B3': 'SoftRed',
  '#B3E5FC': 'SoftBlue',
  '#C8E6C9': 'SoftGreen',
  '#B2DFDB': 'SoftGreen',
  '#F4B183': 'LightOrange'
};

const COLOR_ALLOWED_NAME_MAP = {
  'PEACH': 'Peach',
  'YELLOW': 'Yellow',
  'MINT': 'LightGreen',
  'SKY': 'Sky',
  'LAVENDER': 'Lavender',
  'PINK': 'Pink',
  'BEIGE': 'Beige',
  'LIGHTBLUE': 'LightBlue',
  'LIGHTGREEN': 'LightGreen',
  'LIGHTPURPLE': 'LightPurple',
  'LIGHTORANGE': 'LightOrange',
  'LIGHTGRAY': 'LightGray',
  'SOFTRED': 'SoftRed',
  'SOFTBLUE': 'SoftBlue',
  'SOFTGREEN': 'SoftGreen'
};

function normalizeColorValue_(colorValue) {
  if (colorValue == null) return '';

  const raw = String(colorValue).trim();
  if (!raw) return '';

  const upper = raw.toUpperCase();

  if (COLOR_ALLOWED_NAME_MAP[upper]) {
    return COLOR_ALLOWED_NAME_MAP[upper];
  }

  if (COLOR_HEX_TO_NAME_MAP[upper]) {
    const mapped = COLOR_HEX_TO_NAME_MAP[upper];
    if (String(mapped).toUpperCase() === 'MINT') {
      return 'LightGreen';
    }
    return COLOR_ALLOWED_NAME_MAP[String(mapped).toUpperCase()] || '';
  }

  if (upper === 'MINT') {
    return 'LightGreen';
  }

  return '';
}

function getDefaultSeatColorName_() {
  return 'LightGray';
}

function getSafeSeatColorName_(colorValue) {
  return normalizeColorValue_(colorValue) || getDefaultSeatColorName_();
}

function applyLegacyColorValidationSafeValue_(rowValues, colorCol) {
  if (!rowValues || colorCol === -1) return rowValues;
  rowValues[colorCol] = getSafeSeatColorName_(rowValues[colorCol]);
  return rowValues;
}

/**
 * =========================
 * GET: seats
 * =========================
 */
function getSeats_(e) {
  return withSeatDataLock_(function () {
    const bus = normalizeBusId_((e.parameter && e.parameter.bus) || '');
    if (!bus) {
      throw new Error('getSeats 호출 시 bus 파라미터가 필요합니다.');
    }

    assertAuthorizedForBus_(bus, e);

    SpreadsheetApp.flush();

    return json_({
      success: true,
      rows: getSeatRowsByLegacyBus_(bus)
    });
  });
}

/**
 * =========================
 * GET: panel_data
 * =========================
 */
function getPanelData_(e) {
  const bus = normalizeBusId_((e.parameter && e.parameter.bus) || '');
  if (!bus) {
    throw new Error('getPanelData 호출 시 bus 파라미터가 필요합니다.');
  }

  assertAuthorizedForBus_(bus, e);

  const sheet = getRequiredSheet_(PANEL_DATA_SHEET_NAME);
  const values = sheet.getDataRange().getValues();

  if (values.length === 0) {
    return json_({
      success: true,
      row: null
    });
  }

  const headers = values[0].map(String);
  const rows = values.slice(1);

  let found = null;

  for (let i = 0; i < rows.length; i++) {
    const obj = rowToObject_(headers, rows[i]);
    if (isSameBusId_(obj.bus || '', bus)) {
      found = obj;
      break;
    }
  }

  return json_({
    success: true,
    row: found
  });
}

/**
 * =========================
 * GET: stops
 * =========================
 */
function getStops_(e) {
  const bus = normalizeBusId_((e.parameter && e.parameter.bus) || '');
  if (!bus) {
    throw new Error('getStops 호출 시 bus 파라미터가 필요합니다.');
  }

  assertAuthorizedForBus_(bus, e);

  const sheet = getRequiredSheet_(STOPS_SHEET_NAME);
  const values = sheet.getDataRange().getValues();

  if (values.length === 0) {
    return json_({
      success: true,
      rows: []
    });
  }

  const headers = values[0].map(String);
  const rows = values.slice(1);

  let result = rows.map((row) => rowToObject_(headers, row));

  if (bus) {
    result = result.filter((r) => isSameBusId_(r.bus || '', bus));
  }

  result.sort((a, b) => {
    const aNo = Number(a.stop_no || 0);
    const bNo = Number(b.stop_no || 0);
    return aNo - bNo;
  });

  return json_({
    success: true,
    rows: result
  });
}

/**
 * =========================
 * GET: student memos
 * =========================
 */
function getStudentMemos_(e) {
  const busValue = normalizeBusId_((e.parameter && e.parameter.bus) || '');
  if (!busValue) {
    throw new Error('getStudentMemos 호출 시 bus 파라미터가 필요합니다.');
  }

  assertAuthorizedForBus_(busValue, e);

  const sheet = getOrCreateSheet_(STUDENT_MEMO_LOG_SHEET_NAME);

  ensureHeaders_(sheet, [
    'saved_at',
    'bus',
    'seat',
    'student_name',
    'grade',
    'student_id',
    'memo'
  ]);

  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    return json_({
      success: true,
      rows: []
    });
  }

  const headers = values[0].map(String);
  const rows = values.slice(1);

  const nameValue = String((e.parameter && e.parameter.name) || '').trim();
  const seatValue = normalizeSeatValue_(e.parameter && e.parameter.seat);

  let result = rows.map((row) => rowToObject_(headers, row));

  if (busValue) {
    result = result.filter((r) => isSameBusId_(r.bus || '', busValue));
  }

  if (nameValue) {
    result = result.filter((r) => String(r.student_name || '').trim() === nameValue);
  }

  if (seatValue) {
    result = result.filter((r) => normalizeSeatValue_(r.seat) === seatValue);
  }

  result.sort((a, b) => String(b.saved_at || '').localeCompare(String(a.saved_at || '')));

  return json_({
    success: true,
    rows: result
  });
}

function getSeatRowsByLegacyBus_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const rows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);

  return rows.map((row) => ({
    bus: canonicalBusValue,
    seat: normalizeSeatValue_(row.seat),
    name: String(row.name || ''),
    grade: String(row.grade || ''),
    color: normalizeColorValue_(row.color),
    AM: String(row.AM || ''),
    PM: String(row.PM || ''),
    status: String(row.status || ''),
    studentId: String(row.studentId || '')
  }));
}

function beginLegacyOnlyTransaction_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  return {
    bus: canonicalBusValue,
    legacyRows: getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue)
  };
}

function rollbackLegacyOnlyTransaction_(busValue, transaction) {
  const canonicalBusValue = normalizeBusId_(busValue);
  if (!transaction) {
    throw new Error('롤백할 legacy transaction 정보가 없습니다. bus=' + canonicalBusValue);
  }

  writeCanonicalRowsToLegacySheet_(canonicalBusValue, transaction.legacyRows || []);
  SpreadsheetApp.flush();
}

/**
 * =========================
 * POST: toggleBoarding
 * =========================
 */
function toggleBoarding_(data) {
  return withSeatDataLock_(function () {
    const busValue = normalizeBusId_(data.bus || '');
    if (!busValue) {
      throw new Error('toggleBoarding 호출 시 bus 값이 필요합니다.');
    }

    assertAuthorizedForBus_(busValue, data);

    const seatValue = normalizeSeatValue_(data.seat);
    const type = String(data.type || '').toUpperCase().trim();
    const nextValue = data.value ? type : '';

    if (type !== 'AM' && type !== 'PM') {
      throw new Error('type 은 AM 또는 PM 이어야 합니다.');
    }

    const transaction = beginLegacyOnlyTransaction_(busValue);

    try {
      updateBoardingInLegacySheet_(busValue, seatValue, type, nextValue);
      SpreadsheetApp.flush();

      return json_({
        success: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    } catch (error) {
      rollbackLegacyOnlyTransaction_(busValue, transaction);

      return json_({
        success: false,
        message: String(error && error.message ? error.message : error),
        stack: String(error && error.stack ? error.stack : ''),
        rolledBack: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    }
  });
}

/**
 * =========================
 * POST: saveSeatInfo
 * =========================
 */
function saveSeatInfo_(data) {
  return withSeatDataLock_(function () {
    const busValue = normalizeBusId_(data.bus || '');
    if (!busValue) {
      throw new Error('saveSeatInfo 호출 시 bus 값이 필요합니다.');
    }

    assertAuthorizedForBus_(busValue, data);

    const transaction = beginLegacyOnlyTransaction_(busValue);

    try {
      updateSeatInfoInLegacySheet_(busValue, data);
      SpreadsheetApp.flush();

      return json_({
        success: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    } catch (error) {
      rollbackLegacyOnlyTransaction_(busValue, transaction);

      return json_({
        success: false,
        message: String(error && error.message ? error.message : error),
        stack: String(error && error.stack ? error.stack : ''),
        rolledBack: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    }
  });
}

/**
 * =========================
 * POST: moveSeat
 * =========================
 */
function moveSeat_(data) {
  return withSeatDataLock_(function () {
    const busValue = normalizeBusId_(data.bus || '');
    if (!busValue) {
      throw new Error('moveSeat 호출 시 bus 값이 필요합니다.');
    }

    assertAuthorizedForBus_(busValue, data);

    const fromSeatValue = normalizeSeatValue_(data.fromSeat);
    const toSeatValue = normalizeSeatValue_(data.toSeat);

    const transaction = beginLegacyOnlyTransaction_(busValue);

    try {
      const result = swapSeatDataInLegacySheet_(busValue, fromSeatValue, toSeatValue);
      SpreadsheetApp.flush();

      const rows = getSeatRowsByLegacyBus_(busValue);

      appendMoveLog_({
        bus: busValue,
        moveType: 'PERMANENT',
        fromSeat: fromSeatValue,
        toSeat: toSeatValue,
        fromNameBefore: result.fromData.name,
        fromGradeBefore: result.fromData.grade,
        fromColorBefore: result.fromData.color,
        fromAMBefore: result.fromData.AM,
        fromPMBefore: result.fromData.PM,
        fromStatusBefore: result.fromData.status,
        fromStudentIdBefore: result.fromData.studentId,
        toNameBefore: result.toData.name,
        toGradeBefore: result.toData.grade,
        toColorBefore: result.toData.color,
        toAMBefore: result.toData.AM,
        toPMBefore: result.toData.PM,
        toStatusBefore: result.toData.status,
        toStudentIdBefore: result.toData.studentId
      });

      return json_({
        success: true,
        rows: rows
      });
    } catch (error) {
      rollbackLegacyOnlyTransaction_(busValue, transaction);

      return json_({
        success: false,
        message: String(error && error.message ? error.message : error),
        stack: String(error && error.stack ? error.stack : ''),
        rolledBack: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    }
  });
}

/**
 * =========================
 * POST: tempMoveSeat
 * =========================
 */
function tempMoveSeat_(data) {
  return withSeatDataLock_(function () {
    const busValue = normalizeBusId_(data.bus || '');
    if (!busValue) {
      throw new Error('tempMoveSeat 호출 시 bus 값이 필요합니다.');
    }

    assertAuthorizedForBus_(busValue, data);

    const fromSeatValue = normalizeSeatValue_(data.fromSeat);
    const toSeatValue = normalizeSeatValue_(data.toSeat);

    const transaction = beginLegacyOnlyTransaction_(busValue);

    try {
      const result = moveSeatDataAndClearSourceInLegacySheet_(busValue, fromSeatValue, toSeatValue);
      SpreadsheetApp.flush();

      const rows = getSeatRowsByLegacyBus_(busValue);

      appendMoveLog_({
        bus: busValue,
        moveType: 'TEMP',
        fromSeat: fromSeatValue,
        toSeat: toSeatValue,
        fromNameBefore: result.fromData.name,
        fromGradeBefore: result.fromData.grade,
        fromColorBefore: result.fromData.color,
        fromAMBefore: result.fromData.AM,
        fromPMBefore: result.fromData.PM,
        fromStatusBefore: result.fromData.status,
        fromStudentIdBefore: result.fromData.studentId,
        toNameBefore: result.toData.name,
        toGradeBefore: result.toData.grade,
        toColorBefore: result.toData.color,
        toAMBefore: result.toData.AM,
        toPMBefore: result.toData.PM,
        toStatusBefore: result.toData.status,
        toStudentIdBefore: result.toData.studentId
      });

      return json_({
        success: true,
        rows: rows
      });
    } catch (error) {
      rollbackLegacyOnlyTransaction_(busValue, transaction);

      return json_({
        success: false,
        message: String(error && error.message ? error.message : error),
        stack: String(error && error.stack ? error.stack : ''),
        rolledBack: true,
        rows: getSeatRowsByLegacyBus_(busValue)
      });
    }
  });
}

/**
 * =========================
 * POST: savePanelData
 * =========================
 */
function savePanelData_(data) {
  const busValue = normalizeBusId_(data.bus || '');
  if (!busValue) {
    throw new Error('savePanelData 호출 시 bus 값이 필요합니다.');
  }

  assertAuthorizedForBus_(busValue, data);

  const sheet = getOrCreateSheet_(PANEL_DATA_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'memo']);

  const refreshed = sheet.getDataRange().getValues();
  const headers = refreshed[0].map(String);

  const busCol = headers.indexOf('bus');
  const memoCol = headers.indexOf('memo');

  if (busCol === -1) throw new Error('panel_data 헤더에 "bus" 가 없습니다.');
  if (memoCol === -1) throw new Error('panel_data 헤더에 "memo" 가 없습니다.');

  const memoValue = data.memo || '';

  let foundRow = -1;

  for (let i = 1; i < refreshed.length; i++) {
    const rowBus = normalizeBusId_(refreshed[i][busCol] || '');
    if (rowBus === busValue) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow !== -1) {
    sheet.getRange(foundRow, busCol + 1).setValue(busValue);
    sheet.getRange(foundRow, memoCol + 1).setValue(memoValue);
  } else {
    const newRow = new Array(headers.length).fill('');
    newRow[busCol] = busValue;
    newRow[memoCol] = memoValue;
    sheet.appendRow(newRow);
  }

  appendCenterMemoLog_({
    bus: busValue,
    memo: memoValue
  });

  return json_({
    success: true
  });
}

/**
 * =========================
 * POST: saveStudentMemo
 * =========================
 */
function saveStudentMemo_(data) {
  const busValue = normalizeBusId_(data.bus || '');
  const seatValue = normalizeSeatValue_(data.seat);
  const studentIdValue = String(data.studentId || '').trim();
  const studentNameValue = String(data.studentName || data.name || '').trim();
  const gradeValue = String(data.grade || '').trim();
  const memoValue = String(data.memo || data.note || '').trim();

  if (!busValue) {
    throw new Error('saveStudentMemo 호출 시 bus 값이 필요합니다.');
  }

  assertAuthorizedForBus_(busValue, data);

  if (!studentNameValue) {
    throw new Error('saveStudentMemo 호출 시 studentName 값이 필요합니다.');
  }

  if (!memoValue) {
    throw new Error('saveStudentMemo 호출 시 memo(note) 값이 필요합니다.');
  }

  const sheet = getOrCreateSheet_(STUDENT_MEMO_LOG_SHEET_NAME);

  ensureHeaders_(sheet, [
    'saved_at',
    'bus',
    'seat',
    'student_name',
    'grade',
    'student_id',
    'memo'
  ]);

  sheet.appendRow([
    nowString_(),
    busValue,
    seatValue,
    studentNameValue,
    gradeValue,
    studentIdValue,
    memoValue
  ]);

  return json_({
    success: true
  });
}

/**
 * =========================
 * POST: saveStops
 * =========================
 */
function saveStops_(data) {
  const busValue = normalizeBusId_(data.bus || '');
  if (!busValue) {
    throw new Error('saveStops 호출 시 bus 값이 필요합니다.');
  }

  assertAuthorizedForBus_(busValue, data);

  const sheet = getOrCreateSheet_(STOPS_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'stop_no', 'stop_name', 'student_count']);

  const refreshed = sheet.getDataRange().getValues();
  const headers = refreshed[0].map(String);

  const busCol = headers.indexOf('bus');
  const stopNoCol = headers.indexOf('stop_no');
  const stopNameCol = headers.indexOf('stop_name');
  const studentCountCol = headers.indexOf('student_count');

  if (busCol === -1) throw new Error('stops 헤더에 "bus" 가 없습니다.');
  if (stopNoCol === -1) throw new Error('stops 헤더에 "stop_no" 가 없습니다.');
  if (stopNameCol === -1) throw new Error('stops 헤더에 "stop_name" 가 없습니다.');
  if (studentCountCol === -1) throw new Error('stops 헤더에 "student_count" 가 없습니다.');

  const rows = Array.isArray(data.rows) ? data.rows : [];

  for (let i = sheet.getLastRow(); i >= 2; i--) {
    const rowBus = normalizeBusId_(sheet.getRange(i, busCol + 1).getValue() || '');
    if (rowBus === busValue) {
      sheet.deleteRow(i);
    }
  }

  const appendRows = rows
    .filter((r) => {
      const stopNo = String(r.stop_no || '').trim();
      const stopName = String(r.stop_name || '').trim();
      const studentCount = String(r.student_count || '').trim();
      return stopNo || stopName || studentCount;
    })
    .map((r) => {
      const newRow = new Array(headers.length).fill('');
      newRow[busCol] = busValue;
      newRow[stopNoCol] = r.stop_no || '';
      newRow[stopNameCol] = r.stop_name || '';
      newRow[studentCountCol] = r.student_count || '';
      return newRow;
    });

  if (appendRows.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, appendRows.length, headers.length).setValues(appendRows);
  }

  return json_({
    success: true
  });
}

/**
 * =========================
 * POST: saveExitState
 * =========================
 */
function saveExitState_(data) {
  const busValue = normalizeBusId_(data.bus || '');
  if (!busValue) {
    throw new Error('saveExitState 호출 시 bus 값이 필요합니다.');
  }

  assertAuthorizedForBus_(busValue, data);

  const sheet = getOrCreateSheet_(EXIT_STATE_SHEET_NAME);
  ensureHeaders_(sheet, [
    'saved_at',
    'bus',
    'memo',
    'seats_json',
    'extra_json'
  ]);

  const memoValue = data.memo || '';
  const seatsJson = safeJsonStringify_(Array.isArray(data.seats) ? data.seats : []);
  const extraJson = safeJsonStringify_(data.extra || {});

  sheet.appendRow([
    nowString_(),
    busValue,
    memoValue,
    seatsJson,
    extraJson
  ]);

  return json_({
    success: true
  });
}

/**
 * =========================
 * POST: resetLiveSession
 * =========================
 */
function resetLiveSession_(data) {
  return withSeatDataLock_(function () {
    const busValue = normalizeBusId_(data.bus || '');
    if (!busValue) {
      throw new Error('resetLiveSession 호출 시 bus 값이 필요합니다.');
    }

    assertAuthorizedForBus_(busValue, data);

    ensureBusSessionsInitialized_(busValue);
    safeSyncExternalSeatEditsIfNeeded_(busValue);
    overwriteLegacyFromMaster_(busValue);
    overwriteLiveSessionFromMaster_(busValue);
    updateSeatSyncStateForBus_(busValue);
    SpreadsheetApp.flush();

    const rows = getSeatRowsByBus_(LIVE_SESSION_SHEET_NAME, busValue);

    return json_({
      success: true,
      rows: rows
    });
  });
}

/**
 * =========================
 * Session / Master 초기화
 * =========================
 */

function ensureBusSessionsInitialized_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);

  ensureSeatDataSheet_(MASTER_SEATS_SHEET_NAME);
  ensureSeatDataSheet_(LIVE_SESSION_SHEET_NAME);
  ensureSeatSyncStateSheet_();

  normalizeSeatDataSheetBusIds_(MASTER_SEATS_SHEET_NAME);
  normalizeSeatDataSheetBusIds_(LIVE_SESSION_SHEET_NAME);
  normalizeSeatSyncStateSheetBusIds_();

  const masterRows = getSeatRowsByBus_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);

  if (masterRows.length === 0) {
    initializeMasterSeatsFromLegacyBusSheet_(canonicalBusValue);
  }

  if (getSeatRowsByBus_(LIVE_SESSION_SHEET_NAME, canonicalBusValue).length === 0) {
    overwriteLiveSessionFromMaster_(canonicalBusValue);
    updateSeatSyncStateForBus_(canonicalBusValue);
    return;
  }

  healLiveSessionIfNeeded_(canonicalBusValue);
}

function initializeMasterSeatsFromLegacyBusSheet_(busValue) {
  const canonicalRows = getCanonicalSeatRowsFromLegacySheet_(busValue);
  writeCanonicalRowsToSeatDataSheet_(MASTER_SEATS_SHEET_NAME, busValue, canonicalRows);
}

function rebuildLiveSessionFromMaster_(busValue) {
  overwriteLiveSessionFromMaster_(busValue);
}

function healLiveSessionIfNeeded_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const masterRows = getSeatRowsByBus_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  const liveRows = getSeatRowsByBus_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

  if (masterRows.length === 0) return;

  if (liveRows.length === 0) {
    overwriteLiveSessionFromMaster_(canonicalBusValue);
    return;
  }

  const masterSeats = masterRows.map((r) => normalizeSeatValue_(r.seat)).sort();
  const liveSeats = liveRows.map((r) => normalizeSeatValue_(r.seat)).sort();

  const sameSeatCount = masterSeats.length === liveSeats.length;
  const sameSeatList =
    sameSeatCount &&
    masterSeats.every((seat, idx) => seat === liveSeats[idx]);

  if (!sameSeatList) {
    overwriteLiveSessionFromMaster_(canonicalBusValue);
    return;
  }

  const masterHasBoarding = masterRows.some((r) => String(r.AM || r.PM || '').trim() !== '');
  const liveHasBoarding = liveRows.some((r) => String(r.AM || r.PM || '').trim() !== '');

  if (masterHasBoarding && !liveHasBoarding) {
    overwriteLiveSessionFromMaster_(canonicalBusValue);
  }
}

/**
 * =========================
 * 외부 직접 수정 감지 / 동기화
 * =========================
 */

function safeSyncExternalSeatEditsIfNeeded_(busValue) {
  try {
    return syncExternalSeatEditsIfNeeded_(busValue);
  } catch (error) {
    try {
      Logger.log('safeSyncExternalSeatEditsIfNeeded_ ignored: ' + String(error && error.message ? error.message : error));
      SpreadsheetApp.flush();
    } catch (innerError) {}

    return {
      changed: false,
      source: 'sync_error_ignored',
      message: String(error && error.message ? error.message : error)
    };
  }
}

function syncExternalSeatEditsIfNeeded_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const state = getSeatSyncStateForBus_(canonicalBusValue);

  const masterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  const legacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  const liveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

  const masterHash = computeSeatRowsHash_(masterRows);
  const legacyHash = computeSeatRowsHash_(legacyRows);
  const liveHash = computeSeatRowsHash_(liveRows);

  if (!state) {
    updateSeatSyncStateHashes_(canonicalBusValue, masterHash, legacyHash, liveHash);
    return {
      changed: false,
      source: 'initial'
    };
  }

  const masterChangedSinceLastSync = state.masterHash !== masterHash;
  const legacyChangedSinceLastSync = state.legacyHash !== legacyHash;
  const liveChangedSinceLastSync = state.liveHash !== liveHash;

  const sameMasterLegacy = masterHash === legacyHash;
  const sameMasterLive = masterHash === liveHash;
  const sameLegacyLive = legacyHash === liveHash;

  if (!masterChangedSinceLastSync && !legacyChangedSinceLastSync && !liveChangedSinceLastSync) {
    return {
      changed: false,
      source: 'none'
    };
  }

  if (!masterChangedSinceLastSync && legacyChangedSinceLastSync && !liveChangedSinceLastSync) {
    overwriteMasterFromLegacy_(canonicalBusValue);
    overwriteLiveSessionFromLegacy_(canonicalBusValue);

    const finalMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
    const finalLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

    updateSeatSyncStateHashes_(
      canonicalBusValue,
      computeSeatRowsHash_(finalMasterRows),
      legacyHash,
      computeSeatRowsHash_(finalLiveRows)
    );
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'legacy_only_changed'
    };
  }

  if (masterChangedSinceLastSync && !legacyChangedSinceLastSync && !liveChangedSinceLastSync) {
    overwriteLegacyFromMaster_(canonicalBusValue);
    overwriteLiveSessionFromMaster_(canonicalBusValue);

    const finalLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
    const finalLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

    updateSeatSyncStateHashes_(
      canonicalBusValue,
      masterHash,
      computeSeatRowsHash_(finalLegacyRows),
      computeSeatRowsHash_(finalLiveRows)
    );
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'master_only_changed'
    };
  }

  if (!masterChangedSinceLastSync && !legacyChangedSinceLastSync && liveChangedSinceLastSync) {
    overwriteMasterFromLiveSession_(canonicalBusValue);
    overwriteLegacyFromLiveSession_(canonicalBusValue);

    const finalMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
    const finalLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);

    updateSeatSyncStateHashes_(
      canonicalBusValue,
      computeSeatRowsHash_(finalMasterRows),
      computeSeatRowsHash_(finalLegacyRows),
      liveHash
    );
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'live_only_changed'
    };
  }

  if (sameMasterLegacy && !sameMasterLive) {
    if (liveChangedSinceLastSync) {
      overwriteMasterFromLiveSession_(canonicalBusValue);
      overwriteLegacyFromLiveSession_(canonicalBusValue);

      const finalMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
      const finalLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);

      updateSeatSyncStateHashes_(
        canonicalBusValue,
        computeSeatRowsHash_(finalMasterRows),
        computeSeatRowsHash_(finalLegacyRows),
        liveHash
      );
      SpreadsheetApp.flush();

      return {
        changed: true,
        source: 'live_wins_over_master_legacy'
      };
    }

    overwriteLiveSessionFromMaster_(canonicalBusValue);
    const newLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);
    updateSeatSyncStateHashes_(canonicalBusValue, masterHash, legacyHash, computeSeatRowsHash_(newLiveRows));
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'master_legacy_to_live'
    };
  }

  if (sameMasterLive && !sameLegacyLive) {
    if (legacyChangedSinceLastSync) {
      overwriteMasterFromLegacy_(canonicalBusValue);
      overwriteLiveSessionFromLegacy_(canonicalBusValue);

      const finalMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
      const finalLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

      updateSeatSyncStateHashes_(
        canonicalBusValue,
        computeSeatRowsHash_(finalMasterRows),
        legacyHash,
        computeSeatRowsHash_(finalLiveRows)
      );
      SpreadsheetApp.flush();

      return {
        changed: true,
        source: 'legacy_wins_over_master_live'
      };
    }

    overwriteLegacyFromMaster_(canonicalBusValue);
    const newLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
    updateSeatSyncStateHashes_(canonicalBusValue, masterHash, computeSeatRowsHash_(newLegacyRows), liveHash);
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'master_live_to_legacy'
    };
  }

  if (sameLegacyLive && !sameMasterLegacy) {
    if (masterChangedSinceLastSync) {
      overwriteLegacyFromMaster_(canonicalBusValue);
      overwriteLiveSessionFromMaster_(canonicalBusValue);

      const finalLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
      const finalLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

      updateSeatSyncStateHashes_(
        canonicalBusValue,
        masterHash,
        computeSeatRowsHash_(finalLegacyRows),
        computeSeatRowsHash_(finalLiveRows)
      );
      SpreadsheetApp.flush();

      return {
        changed: true,
        source: 'master_wins_over_legacy_live'
      };
    }

    overwriteMasterFromLegacy_(canonicalBusValue);
    overwriteLiveSessionFromLegacy_(canonicalBusValue);

    const newMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
    const newLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

    updateSeatSyncStateHashes_(
      canonicalBusValue,
      computeSeatRowsHash_(newMasterRows),
      legacyHash,
      computeSeatRowsHash_(newLiveRows)
    );
    SpreadsheetApp.flush();

    return {
      changed: true,
      source: 'legacy_live_to_master'
    };
  }

  overwriteLegacyFromMaster_(canonicalBusValue);
  overwriteLiveSessionFromMaster_(canonicalBusValue);

  const finalMasterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  const finalLegacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  const finalLiveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

  updateSeatSyncStateHashes_(
    canonicalBusValue,
    computeSeatRowsHash_(finalMasterRows),
    computeSeatRowsHash_(finalLegacyRows),
    computeSeatRowsHash_(finalLiveRows)
  );
  SpreadsheetApp.flush();

  return {
    changed: true,
    source: 'conflict_master_wins'
  };
}

function ensureSeatSyncStateSheet_() {
  const sheet = getOrCreateSheet_(SEAT_SYNC_STATE_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'master_hash', 'legacy_hash', 'live_hash', 'synced_at']);
}

function normalizeSeatSyncStateSheetBusIds_() {
  const sheet = getOrCreateSheet_(SEAT_SYNC_STATE_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'master_hash', 'legacy_hash', 'live_hash', 'synced_at']);

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;

  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  if (busCol === -1) return;

  const newValues = values.map((row) => row.slice());

  for (let i = 1; i < newValues.length; i++) {
    newValues[i][busCol] = normalizeBusId_(newValues[i][busCol]);
  }

  sheet.getRange(1, 1, newValues.length, headers.length).setValues(newValues);
}

function getSeatSyncStateForBus_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getOrCreateSheet_(SEAT_SYNC_STATE_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'master_hash', 'legacy_hash', 'live_hash', 'synced_at']);

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return null;

  const headers = values[0].map(String);
  const rows = values.slice(1);

  for (let i = 0; i < rows.length; i++) {
    const obj = rowToObject_(headers, rows[i]);
    if (isSameBusId_(obj.bus || '', canonicalBusValue)) {
      return {
        rowIndex: i + 2,
        masterHash: String(obj.master_hash || ''),
        legacyHash: String(obj.legacy_hash || ''),
        liveHash: String(obj.live_hash || ''),
        syncedAt: String(obj.synced_at || '')
      };
    }
  }

  return null;
}

function updateSeatSyncStateForBus_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const masterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  const legacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  const liveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);

  const masterHash = computeSeatRowsHash_(masterRows);
  const legacyHash = computeSeatRowsHash_(legacyRows);
  const liveHash = computeSeatRowsHash_(liveRows);

  updateSeatSyncStateHashes_(canonicalBusValue, masterHash, legacyHash, liveHash);
}

function updateSeatSyncStateHashes_(busValue, masterHash, legacyHash, liveHash) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getOrCreateSheet_(SEAT_SYNC_STATE_SHEET_NAME);
  ensureHeaders_(sheet, ['bus', 'master_hash', 'legacy_hash', 'live_hash', 'synced_at']);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const masterHashCol = headers.indexOf('master_hash');
  const legacyHashCol = headers.indexOf('legacy_hash');
  const liveHashCol = headers.indexOf('live_hash');
  const syncedAtCol = headers.indexOf('synced_at');

  let foundRow = -1;

  for (let i = 1; i < values.length; i++) {
    if (isSameBusId_(values[i][busCol] || '', canonicalBusValue)) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow === -1) {
    const row = new Array(headers.length).fill('');
    row[busCol] = canonicalBusValue;
    row[masterHashCol] = masterHash;
    row[legacyHashCol] = legacyHash;
    row[liveHashCol] = liveHash;
    row[syncedAtCol] = nowString_();
    sheet.appendRow(row);
    return;
  }

  const updatedRow = values[foundRow - 1].slice();
  updatedRow[busCol] = canonicalBusValue;
  updatedRow[masterHashCol] = masterHash;
  updatedRow[legacyHashCol] = legacyHash;
  updatedRow[liveHashCol] = liveHash;
  updatedRow[syncedAtCol] = nowString_();
  sheet.getRange(foundRow, 1, 1, headers.length).setValues([updatedRow]);
}

function getCanonicalSeatRowsFromSeatDataSheet_(sheetName, busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const rows = getSeatRowsByBus_(sheetName, canonicalBusValue);

  return rows.map((row) => ({
    seat: normalizeSeatValue_(row.seat),
    name: String(row.name || ''),
    grade: String(row.grade || ''),
    color: normalizeColorValue_(row.color),
    AM: String(row.AM || ''),
    PM: String(row.PM || ''),
    status: String(row.status || ''),
    studentId: String(row.studentId || '')
  }));
}

function getCanonicalSeatRowsFromLegacySheet_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) return [];

  const headers = values[0].map(String);
  const rows = values.slice(1);
  const busCol = headers.indexOf('bus');
  const hasBusColumn = busCol !== -1;

  return rows
    .map((row) => {
      const obj = rowToObject_(headers, row);
      const rowBus = resolveLegacyRowBus_(hasBusColumn ? row[busCol] : '', canonicalBusValue, hasBusColumn);
      const seatValue = normalizeSeatValue_(obj.seat);

      return {
        bus: rowBus,
        seat: seatValue,
        name: String(obj.name || ''),
        grade: String(obj.grade || ''),
        color: normalizeColorValue_(obj.color),
        AM: String(obj.AM || obj.am || ''),
        PM: String(obj.PM || obj.pm || ''),
        status: String(obj.status || ''),
        studentId: String(obj.studentId || obj.student_id || '')
      };
    })
    .filter((row) => row.seat !== '' && row.bus === canonicalBusValue)
    .sort((a, b) => Number(a.seat || 0) - Number(b.seat || 0))
    .map((row) => ({
      seat: row.seat,
      name: row.name,
      grade: row.grade,
      color: row.color,
      AM: row.AM,
      PM: row.PM,
      status: row.status,
      studentId: row.studentId
    }));
}

function computeSeatRowsHash_(rows) {
  const normalized = rows
    .map((row) => [
      normalizeSeatValue_(row.seat),
      String(row.name || ''),
      String(row.grade || ''),
      normalizeColorValue_(row.color),
      String(row.AM || ''),
      String(row.PM || ''),
      String(row.status || ''),
      String(row.studentId || '')
    ])
    .sort((a, b) => Number(a[0] || 0) - Number(b[0] || 0));

  const raw = JSON.stringify(normalized);
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, raw, Utilities.Charset.UTF_8);
  return bytes.map((b) => {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function overwriteMasterFromLegacy_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const canonicalRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  writeCanonicalRowsToSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue, canonicalRows);
}

function overwriteMasterFromLiveSession_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const liveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);
  writeCanonicalRowsToSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue, liveRows);
}

function overwriteLegacyFromMaster_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const masterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  writeCanonicalRowsToLegacySheet_(canonicalBusValue, masterRows);
}

function overwriteLiveSessionFromMaster_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const masterRows = getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue);
  writeCanonicalRowsToSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue, masterRows);
}

function overwriteLiveSessionFromLegacy_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const legacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  writeCanonicalRowsToSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue, legacyRows);
}

function overwriteLegacyFromLiveSession_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const liveRows = getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue);
  writeCanonicalRowsToLegacySheet_(canonicalBusValue, liveRows);
}

function beginSeatSyncTransaction_(busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const state = getSeatSyncStateForBus_(canonicalBusValue);

  return {
    bus: canonicalBusValue,
    masterRows: getCanonicalSeatRowsFromSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue),
    legacyRows: getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue),
    liveRows: getCanonicalSeatRowsFromSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue),
    syncState: state ? {
      rowIndex: state.rowIndex,
      masterHash: state.masterHash,
      legacyHash: state.legacyHash,
      liveHash: state.liveHash,
      syncedAt: state.syncedAt
    } : null
  };
}

function rollbackSeatSyncTransaction_(busValue, transaction) {
  const canonicalBusValue = normalizeBusId_(busValue);
  if (!transaction) {
    throw new Error('롤백할 transaction 정보가 없습니다. bus=' + canonicalBusValue);
  }

  writeCanonicalRowsToSeatDataSheet_(MASTER_SEATS_SHEET_NAME, canonicalBusValue, transaction.masterRows || []);
  writeCanonicalRowsToLegacySheet_(canonicalBusValue, transaction.legacyRows || []);
  writeCanonicalRowsToSeatDataSheet_(LIVE_SESSION_SHEET_NAME, canonicalBusValue, transaction.liveRows || []);
  restoreSeatSyncStateForBus_(canonicalBusValue, transaction.syncState);
}

function restoreSeatSyncStateForBus_(busValue, syncState) {
  const canonicalBusValue = normalizeBusId_(busValue);
  if (syncState && syncState.masterHash && syncState.legacyHash && syncState.liveHash) {
    updateSeatSyncStateHashes_(canonicalBusValue, syncState.masterHash, syncState.legacyHash, syncState.liveHash);
    return;
  }

  updateSeatSyncStateForBus_(canonicalBusValue);
}

/**
 * =========================
 * Canonical row write helpers
 * =========================
 */

function normalizeSeatDataSheetBusIds_(sheetName) {
  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;

  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  if (busCol === -1) return;

  const newValues = values.map((row) => row.slice());

  for (let i = 1; i < newValues.length; i++) {
    newValues[i][busCol] = normalizeBusId_(newValues[i][busCol]);
  }

  sheet.getRange(1, 1, newValues.length, headers.length).setValues(newValues);
}

function writeCanonicalRowsToSeatDataSheet_(sheetName, busValue, canonicalRows) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = headers.indexOf('seat');
  const nameCol = headers.indexOf('name');
  const gradeCol = headers.indexOf('grade');
  const colorCol = headers.indexOf('color');
  const amCol = headers.indexOf('AM');
  const pmCol = headers.indexOf('PM');
  const statusCol = headers.indexOf('status');
  const studentIdCol = headers.indexOf('studentId');

  const targetMap = {};
  canonicalRows.forEach((row) => {
    const seatKey = normalizeSeatValue_(row.seat);
    if (!seatKey) return;
    targetMap[seatKey] = {
      seat: seatKey,
      name: row.name || '',
      grade: row.grade || '',
      color: getSafeSeatColorName_(row.color),
      AM: row.AM || '',
      PM: row.PM || '',
      status: row.status || '',
      studentId: row.studentId || ''
    };
  });

  const newValues = values.map((row) => row.slice());
  const touchedSeats = {};

  for (let i = 1; i < newValues.length; i++) {
    const rowBus = normalizeBusId_(newValues[i][busCol]);
    const rowSeat = normalizeSeatValue_(newValues[i][seatCol]);

    if (rowBus !== canonicalBusValue || !rowSeat) continue;

    const target = targetMap[rowSeat];
    if (!target) {
      continue;
    }

    newValues[i][busCol] = canonicalBusValue;
    newValues[i][nameCol] = target.name;
    newValues[i][gradeCol] = target.grade;
    newValues[i][colorCol] = target.color;
    newValues[i][amCol] = target.AM;
    newValues[i][pmCol] = target.PM;
    newValues[i][statusCol] = target.status;
    newValues[i][studentIdCol] = target.studentId;

    touchedSeats[rowSeat] = true;
  }

  if (newValues.length > 0) {
    sheet.getRange(1, 1, newValues.length, headers.length).setValues(newValues);
  }

  const rowsToAppend = [];
  Object.keys(targetMap)
    .sort((a, b) => Number(a || 0) - Number(b || 0))
    .forEach((seatKey) => {
      if (touchedSeats[seatKey]) return;

      const row = targetMap[seatKey];
      rowsToAppend.push([
        canonicalBusValue,
        row.seat,
        row.name,
        row.grade,
        getSafeSeatColorName_(row.color),
        row.AM,
        row.PM,
        row.status,
        row.studentId
      ]);
    });

  if (rowsToAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, SEAT_DATA_HEADERS.length).setValues(rowsToAppend);
  }
}

function writeCanonicalRowsToLegacySheet_(busValue, canonicalRows) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에 데이터가 없습니다.');
  }

const headers = values[0].map(String);
const busCol = headers.indexOf('bus');
const seatCol = findHeaderIndex_(headers, ['seat']);
const nameCol = findHeaderIndex_(headers, ['name']);
const gradeCol = findHeaderIndex_(headers, ['grade']);
const colorCol = findHeaderIndex_(headers, ['color']);
const statusCol = findHeaderIndex_(headers, ['status']);
const amCol = findHeaderIndex_(headers, ['AM', 'am']);
const pmCol = findHeaderIndex_(headers, ['PM', 'pm']);
const studentIdCol = findHeaderIndex_(headers, ['studentId', 'student_id']);

if (seatCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "seat" 가 없습니다.');

  const targetMap = {};
  canonicalRows.forEach((row) => {
    const seatKey = normalizeSeatValue_(row.seat);
    if (!seatKey) return;

    if (isSeatEffectivelyEmpty_(row)) {
      targetMap[seatKey] = getClearedSeatData_();
      return;
    }

    targetMap[seatKey] = {
      name: row.name || '',
      grade: row.grade || '',
      color: getSafeSeatColorName_(row.color),
      status: row.status || '',
      AM: row.AM || '',
      PM: row.PM || '',
      studentId: row.studentId || ''
    };
  });

  const clearedData = getClearedSeatData_();
  const newValues = values.map((row) => row.slice());

  for (let i = 1; i < newValues.length; i++) {
    const rowSeat = normalizeSeatValue_(newValues[i][seatCol]);
    if (!rowSeat) continue;

    let rowBus = canonicalBusValue;
    if (busCol !== -1) {
      rowBus = normalizeBusId_(newValues[i][busCol]) || canonicalBusValue;
      if (rowBus !== canonicalBusValue) continue;
      newValues[i][busCol] = canonicalBusValue;
    }

    const target = targetMap[rowSeat] || clearedData;

    if (nameCol !== -1) newValues[i][nameCol] = target.name;
    if (gradeCol !== -1) newValues[i][gradeCol] = target.grade;
    if (colorCol !== -1) newValues[i][colorCol] = getSafeSeatColorName_(target.color);
    if (statusCol !== -1) newValues[i][statusCol] = target.status;
    if (amCol !== -1) newValues[i][amCol] = target.AM;
    if (pmCol !== -1) newValues[i][pmCol] = target.PM;
    if (studentIdCol !== -1) newValues[i][studentIdCol] = target.studentId;
  }

  sheet.getRange(1, 1, newValues.length, headers.length).setValues(newValues);
}

function ensureSeatRowExistsInSeatDataSheet_(sheetName, busValue, seatValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const normalizedSeatValue = normalizeSeatValue_(seatValue);
  if (!canonicalBusValue || !normalizedSeatValue) return;

  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  const seatCol = headers.indexOf('seat');

  if (busCol === -1) throw new Error('헤더에 "bus" 가 없습니다.');
  if (seatCol === -1) throw new Error('헤더에 "seat" 가 없습니다.');

  for (let i = 1; i < values.length; i++) {
    const rowBus = normalizeBusId_(values[i][busCol]);
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);
    if (rowBus === canonicalBusValue && isSameSeatValue_(rowSeat, normalizedSeatValue)) {
      return;
    }
  }

  const legacyRows = getCanonicalSeatRowsFromLegacySheet_(canonicalBusValue);
  let seed = null;

  for (let i = 0; i < legacyRows.length; i++) {
    if (isSameSeatValue_(legacyRows[i].seat, normalizedSeatValue)) {
      seed = legacyRows[i];
      break;
    }
  }

  const appendRow = [
    canonicalBusValue,
    normalizedSeatValue,
    seed ? (seed.name || '') : '',
    seed ? (seed.grade || '') : '',
    seed ? normalizeColorValue_(seed.color) : '',
    seed ? (seed.AM || '') : '',
    seed ? (seed.PM || '') : '',
    seed ? (seed.status || '') : '',
    seed ? (seed.studentId || '') : ''
  ];

  sheet.appendRow(appendRow);
}

/**
 * =========================
 * Seat row helpers
 * =========================
 */

function updateSeatInfoInSheet_(sheetName, busValue, data) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = headers.indexOf('seat');
  const nameCol = headers.indexOf('name');
  const gradeCol = headers.indexOf('grade');
  const colorCol = headers.indexOf('color');
  const statusCol = headers.indexOf('status');
  const studentIdCol = headers.indexOf('studentId');

  if (busCol === -1) throw new Error('헤더에 "bus" 가 없습니다.');
  if (seatCol === -1) throw new Error('헤더에 "seat" 가 없습니다.');
  if (nameCol === -1) throw new Error('헤더에 "name" 이 없습니다.');
  if (gradeCol === -1) throw new Error('헤더에 "grade" 가 없습니다.');
  if (colorCol === -1) throw new Error('헤더에 "color" 가 없습니다.');
  if (statusCol === -1) throw new Error('헤더에 "status" 가 없습니다.');
  if (studentIdCol === -1) throw new Error('헤더에 "studentId" 가 없습니다.');

  const seatValue = normalizeSeatValue_(data.seat);
  let foundRowIndex = -1;

  for (let i = 1; i < values.length; i++) {
    const rowBus = normalizeBusId_(values[i][busCol]);
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);

    if (rowBus === canonicalBusValue && isSameSeatValue_(rowSeat, seatValue)) {
      foundRowIndex = i;
      break;
    }
  }

  if (foundRowIndex === -1) {
    throw new Error(
      '해당 seat 행을 찾지 못했습니다. sheet=' + sheetName + ', bus=' + canonicalBusValue + ', seat=' + seatValue
    );
  }

  values[foundRowIndex][busCol] = canonicalBusValue;
  values[foundRowIndex][nameCol] = data.name || '';
  values[foundRowIndex][gradeCol] = data.grade || '';
  values[foundRowIndex][colorCol] = normalizeColorValue_(data.color);
  values[foundRowIndex][statusCol] = data.status || 'active';
  values[foundRowIndex][studentIdCol] = data.studentId || '';

  sheet.getRange(foundRowIndex + 1, 1, 1, headers.length).setValues([values[foundRowIndex]]);
}

function updateBoardingInSheet_(sheetName, busValue, seatValue, type, nextValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = headers.indexOf('seat');
  const amCol = headers.indexOf('AM');
  const pmCol = headers.indexOf('PM');

  if (busCol === -1) throw new Error('헤더에 "bus" 가 없습니다.');
  if (seatCol === -1) throw new Error('헤더에 "seat" 가 없습니다.');
  if (amCol === -1) throw new Error('헤더에 "AM" 이 없습니다.');
  if (pmCol === -1) throw new Error('헤더에 "PM" 이 없습니다.');

  let updated = false;

  for (let i = 1; i < values.length; i++) {
    const rowBus = normalizeBusId_(values[i][busCol]);
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);

    if (rowBus === canonicalBusValue && isSameSeatValue_(rowSeat, seatValue)) {
      sheet.getRange(i + 1, busCol + 1).setValue(canonicalBusValue);
      if (type === 'AM') {
        sheet.getRange(i + 1, amCol + 1).setValue(nextValue);
      } else {
        sheet.getRange(i + 1, pmCol + 1).setValue(nextValue);
      }
      updated = true;
      break;
    }
  }

  if (!updated) {
    throw new Error('해당 seat 행을 찾지 못했습니다. sheet=' + sheetName + ', bus=' + canonicalBusValue + ', seat=' + seatValue);
  }
}

function swapSeatDataInSheet_(sheetName, busValue, fromSeat, toSeat) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const fromSeatValue = normalizeSeatValue_(fromSeat);
  const toSeatValue = normalizeSeatValue_(toSeat);

  if (!fromSeatValue) {
    throw new Error('fromSeat 값이 필요합니다.');
  }

  if (!toSeatValue) {
    throw new Error('toSeat 값이 필요합니다.');
  }

  if (isSameSeatValue_(fromSeatValue, toSeatValue)) {
    return {
      fromData: {},
      toData: {}
    };
  }

  const sheet = getRequiredSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = headers.indexOf('seat');
  const nameCol = headers.indexOf('name');
  const gradeCol = headers.indexOf('grade');
  const colorCol = headers.indexOf('color');
  const amCol = headers.indexOf('AM');
  const pmCol = headers.indexOf('PM');
  const statusCol = headers.indexOf('status');
  const studentIdCol = headers.indexOf('studentId');

  if (busCol === -1) throw new Error('헤더에 "bus" 가 없습니다.');
  if (seatCol === -1) throw new Error('헤더에 "seat" 가 없습니다.');
  if (nameCol === -1) throw new Error('헤더에 "name" 이 없습니다.');
  if (gradeCol === -1) throw new Error('헤더에 "grade" 가 없습니다.');
  if (colorCol === -1) throw new Error('헤더에 "color" 가 없습니다.');
  if (amCol === -1) throw new Error('헤더에 "AM" 이 없습니다.');
  if (pmCol === -1) throw new Error('헤더에 "PM" 이 없습니다.');
  if (statusCol === -1) throw new Error('헤더에 "status" 가 없습니다.');
  if (studentIdCol === -1) throw new Error('헤더에 "studentId" 가 없습니다.');

  let fromRowIndex = -1;
  let toRowIndex = -1;

  for (let i = 1; i < values.length; i++) {
    const rowBus = normalizeBusId_(values[i][busCol]);
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);

    if (rowBus !== canonicalBusValue) continue;

    if (isSameSeatValue_(rowSeat, fromSeatValue)) {
      fromRowIndex = i + 1;
    }

    if (isSameSeatValue_(rowSeat, toSeatValue)) {
      toRowIndex = i + 1;
    }

    if (fromRowIndex !== -1 && toRowIndex !== -1) {
      break;
    }
  }

  if (fromRowIndex === -1) {
    throw new Error(
      '출발 좌석 행을 찾지 못했습니다. sheet=' + sheetName + ', bus=' + canonicalBusValue + ', fromSeat=' + fromSeatValue
    );
  }

  if (toRowIndex === -1) {
    throw new Error(
      '도착 좌석 행을 찾지 못했습니다. sheet=' + sheetName + ', bus=' + canonicalBusValue + ', toSeat=' + toSeatValue
    );
  }

  const fromData = {
    name: sheet.getRange(fromRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(fromRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(fromRowIndex, colorCol + 1).getValue()),
    AM: sheet.getRange(fromRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(fromRowIndex, pmCol + 1).getValue(),
    status: sheet.getRange(fromRowIndex, statusCol + 1).getValue(),
    studentId: sheet.getRange(fromRowIndex, studentIdCol + 1).getValue()
  };

  const toData = {
    name: sheet.getRange(toRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(toRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(toRowIndex, colorCol + 1).getValue()),
    AM: sheet.getRange(toRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(toRowIndex, pmCol + 1).getValue(),
    status: sheet.getRange(toRowIndex, statusCol + 1).getValue(),
    studentId: sheet.getRange(toRowIndex, studentIdCol + 1).getValue()
  };

  sheet.getRange(fromRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(fromRowIndex, nameCol + 1).setValue(toData.name);
  sheet.getRange(fromRowIndex, gradeCol + 1).setValue(toData.grade);
  sheet.getRange(fromRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(toData.color));
  sheet.getRange(fromRowIndex, amCol + 1).setValue(toData.AM);
  sheet.getRange(fromRowIndex, pmCol + 1).setValue(toData.PM);
  sheet.getRange(fromRowIndex, statusCol + 1).setValue(toData.status);
  sheet.getRange(fromRowIndex, studentIdCol + 1).setValue(toData.studentId);

  sheet.getRange(toRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(toRowIndex, nameCol + 1).setValue(fromData.name);
  sheet.getRange(toRowIndex, gradeCol + 1).setValue(fromData.grade);
  sheet.getRange(toRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(fromData.color));
  sheet.getRange(toRowIndex, amCol + 1).setValue(fromData.AM);
  sheet.getRange(toRowIndex, pmCol + 1).setValue(fromData.PM);
  sheet.getRange(toRowIndex, statusCol + 1).setValue(fromData.status);
  sheet.getRange(toRowIndex, studentIdCol + 1).setValue(fromData.studentId);

  return {
    fromData: fromData,
    toData: toData
  };
}

function getSeatRowsByBus_(sheetName, busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredSheet_(sheetName);
  const values = sheet.getDataRange().getValues();

  if (values.length === 0) {
    return [];
  }

  const headers = values[0].map(String);
  const rows = values.slice(1);

  return rows
    .map((row) => rowToObject_(headers, row))
    .filter((obj) => isSameBusId_(obj.bus || '', canonicalBusValue))
    .map((obj) => {
      const cloned = {};
      Object.keys(obj).forEach((key) => {
        cloned[key] = obj[key];
      });
      cloned.bus = canonicalBusValue;
      if (cloned.color != null) {
        cloned.color = normalizeColorValue_(cloned.color);
      }
      return cloned;
    })
    .sort((a, b) => Number(a.seat || 0) - Number(b.seat || 0));
}

function deleteRowsByBus_(sheet, busValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return;

  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  if (busCol === -1) {
    throw new Error('헤더에 "bus" 가 없습니다.');
  }

  for (let i = sheet.getLastRow(); i >= 2; i--) {
    const rowBus = normalizeBusId_(sheet.getRange(i, busCol + 1).getValue() || '');
    if (rowBus === canonicalBusValue) {
      sheet.deleteRow(i);
    }
  }
}

function ensureSeatDataSheet_(sheetName) {
  const sheet = getOrCreateSheet_(sheetName);
  ensureHeaders_(sheet, SEAT_DATA_HEADERS);
}

/**
 * =========================
 * Legacy seats sheet sync
 * =========================
 */

function updateBoardingInLegacySheet_(busValue, seatValue, type, nextValue) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에 데이터가 없습니다.');
  }

  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  const seatCol = findHeaderIndex_(headers, ['seat']);
  const amCol = findHeaderIndex_(headers, ['AM', 'am']);
  const pmCol = findHeaderIndex_(headers, ['PM', 'pm']);

  if (seatCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "seat" 가 없습니다.');
  if (type === 'AM' && amCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "AM" 이 없습니다.');
  if (type === 'PM' && pmCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "PM" 이 없습니다.');

  for (let i = 1; i < values.length; i++) {
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);
    let rowBus = canonicalBusValue;

    if (busCol !== -1) {
      rowBus = normalizeBusId_(values[i][busCol]) || canonicalBusValue;
    }

    if (rowBus !== canonicalBusValue) continue;

    if (isSameSeatValue_(rowSeat, seatValue)) {
      const rowValues = values[i].slice();

      if (busCol !== -1) {
        rowValues[busCol] = canonicalBusValue;
      }

      if (type === 'AM') {
        rowValues[amCol] = nextValue;
      } else {
        rowValues[pmCol] = nextValue;
      }

      if (colorCol !== -1) applyLegacyColorValidationSafeValue_(rowValues, colorCol);
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([rowValues]);
      return;
    }
  }

  throw new Error('원본 시트(' + canonicalBusValue + ')에서 seat=' + seatValue + ' 행을 찾지 못했습니다.');
}

function updateSeatInfoInLegacySheet_(busValue, data) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에 데이터가 없습니다.');
  }

  const headers = values[0].map(String);
  const busCol = headers.indexOf('bus');
  const seatCol = findHeaderIndex_(headers, ['seat']);
  const nameCol = findHeaderIndex_(headers, ['name']);
  const gradeCol = findHeaderIndex_(headers, ['grade']);
  const colorCol = findHeaderIndex_(headers, ['color']);
  const statusCol = findHeaderIndex_(headers, ['status']);
  const studentIdCol = findHeaderIndex_(headers, ['studentId', 'student_id']);

  if (seatCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "seat" 가 없습니다.');

  const seatValue = normalizeSeatValue_(data.seat);
  let found = false;

  for (let i = 1; i < values.length; i++) {
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);
    let rowBus = canonicalBusValue;
    if (busCol !== -1) {
      rowBus = normalizeBusId_(values[i][busCol]) || canonicalBusValue;
    }

    if (rowBus !== canonicalBusValue) continue;

    if (isSameSeatValue_(rowSeat, seatValue)) {
      if (busCol !== -1) sheet.getRange(i + 1, busCol + 1).setValue(canonicalBusValue);
      if (nameCol !== -1) sheet.getRange(i + 1, nameCol + 1).setValue(data.name || '');
      if (gradeCol !== -1) sheet.getRange(i + 1, gradeCol + 1).setValue(data.grade || '');
      if (colorCol !== -1) sheet.getRange(i + 1, colorCol + 1).setValue(getSafeSeatColorName_(data.color));
      if (statusCol !== -1) sheet.getRange(i + 1, statusCol + 1).setValue(data.status || 'active');
      if (studentIdCol !== -1) sheet.getRange(i + 1, studentIdCol + 1).setValue(data.studentId || '');
      found = true;
      break;
    }
  }

  if (!found) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에서 seat=' + seatValue + ' 행을 찾지 못했습니다.');
  }
}

function getClearedSeatData_() {
  return {
    name: '',
    grade: '',
    color: getDefaultSeatColorName_(),
    status: '',
    AM: '',
    PM: '',
    studentId: ''
  };
}

function isSeatEffectivelyEmpty_(row) {
  if (!row) return true;

  const name = String(row.name || '').trim();
  const grade = String(row.grade || '').trim();
  const status = String(row.status || '').trim();
  const am = String(row.AM || '').trim();
  const pm = String(row.PM || '').trim();
  const studentId = String(row.studentId || '').trim();

  return !name && !grade && !status && !am && !pm && !studentId;
}

function moveSeatDataAndClearSourceInLegacySheet_(busValue, fromSeat, toSeat) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에 데이터가 없습니다.');
  }

  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = findHeaderIndex_(headers, ['seat']);
  const nameCol = findHeaderIndex_(headers, ['name']);
  const gradeCol = findHeaderIndex_(headers, ['grade']);
  const colorCol = findHeaderIndex_(headers, ['color']);
  const statusCol = findHeaderIndex_(headers, ['status']);
  const amCol = findHeaderIndex_(headers, ['AM', 'am']);
  const pmCol = findHeaderIndex_(headers, ['PM', 'pm']);
  const studentIdCol = findHeaderIndex_(headers, ['studentId', 'student_id']);

  if (seatCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "seat" 가 없습니다.');
  if (nameCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "name" 이 없습니다.');
  if (gradeCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "grade" 가 없습니다.');
  if (colorCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "color" 가 없습니다.');
  if (statusCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "status" 가 없습니다.');
  if (amCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "AM" 이 없습니다.');
  if (pmCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "PM" 이 없습니다.');

  const fromSeatValue = normalizeSeatValue_(fromSeat);
  const toSeatValue = normalizeSeatValue_(toSeat);

  if (!fromSeatValue) {
    throw new Error('fromSeat 값이 필요합니다.');
  }

  if (!toSeatValue) {
    throw new Error('toSeat 값이 필요합니다.');
  }

  if (isSameSeatValue_(fromSeatValue, toSeatValue)) {
    return {
      fromData: {},
      toData: {}
    };
  }

  let fromRowIndex = -1;
  let toRowIndex = -1;

  for (let i = 1; i < values.length; i++) {
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);
    let rowBus = canonicalBusValue;
    if (busCol !== -1) {
      rowBus = normalizeBusId_(values[i][busCol]) || canonicalBusValue;
    }

    if (rowBus !== canonicalBusValue) continue;

    if (isSameSeatValue_(rowSeat, fromSeatValue)) {
      fromRowIndex = i + 1;
    }
    if (isSameSeatValue_(rowSeat, toSeatValue)) {
      toRowIndex = i + 1;
    }
  }

  if (fromRowIndex === -1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에서 fromSeat=' + fromSeatValue + ' 행을 찾지 못했습니다.');
  }

  if (toRowIndex === -1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에서 toSeat=' + toSeatValue + ' 행을 찾지 못했습니다.');
  }

  const fromData = {
    name: sheet.getRange(fromRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(fromRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(fromRowIndex, colorCol + 1).getValue()),
    status: sheet.getRange(fromRowIndex, statusCol + 1).getValue(),
    AM: sheet.getRange(fromRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(fromRowIndex, pmCol + 1).getValue(),
    studentId: studentIdCol === -1 ? '' : sheet.getRange(fromRowIndex, studentIdCol + 1).getValue()
  };

  const toData = {
    name: sheet.getRange(toRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(toRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(toRowIndex, colorCol + 1).getValue()),
    status: sheet.getRange(toRowIndex, statusCol + 1).getValue(),
    AM: sheet.getRange(toRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(toRowIndex, pmCol + 1).getValue(),
    studentId: studentIdCol === -1 ? '' : sheet.getRange(toRowIndex, studentIdCol + 1).getValue()
  };

  const clearedData = getClearedSeatData_();

  if (busCol !== -1) sheet.getRange(toRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(toRowIndex, nameCol + 1).setValue(fromData.name);
  sheet.getRange(toRowIndex, gradeCol + 1).setValue(fromData.grade);
  sheet.getRange(toRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(fromData.color));
  sheet.getRange(toRowIndex, statusCol + 1).setValue(fromData.status);
  sheet.getRange(toRowIndex, amCol + 1).setValue(fromData.AM);
  sheet.getRange(toRowIndex, pmCol + 1).setValue(fromData.PM);
  if (studentIdCol !== -1) sheet.getRange(toRowIndex, studentIdCol + 1).setValue(fromData.studentId);

  if (busCol !== -1) sheet.getRange(fromRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(fromRowIndex, nameCol + 1).setValue(clearedData.name);
  sheet.getRange(fromRowIndex, gradeCol + 1).setValue(clearedData.grade);
  sheet.getRange(fromRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(clearedData.color));
  sheet.getRange(fromRowIndex, statusCol + 1).setValue(clearedData.status);
  sheet.getRange(fromRowIndex, amCol + 1).setValue(clearedData.AM);
  sheet.getRange(fromRowIndex, pmCol + 1).setValue(clearedData.PM);
  if (studentIdCol !== -1) sheet.getRange(fromRowIndex, studentIdCol + 1).setValue(clearedData.studentId);

  return {
    fromData: fromData,
    toData: toData
  };
}

function swapSeatDataInLegacySheet_(busValue, fromSeat, toSeat) {
  const canonicalBusValue = normalizeBusId_(busValue);
  const sheet = getRequiredLegacyBusSheet_(canonicalBusValue);
  const values = sheet.getDataRange().getValues();

  if (values.length <= 1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에 데이터가 없습니다.');
  }

  const headers = values[0].map(String);

  const busCol = headers.indexOf('bus');
  const seatCol = findHeaderIndex_(headers, ['seat']);
  const nameCol = findHeaderIndex_(headers, ['name']);
  const gradeCol = findHeaderIndex_(headers, ['grade']);
  const colorCol = findHeaderIndex_(headers, ['color']);
  const statusCol = findHeaderIndex_(headers, ['status']);
  const amCol = findHeaderIndex_(headers, ['AM', 'am']);
  const pmCol = findHeaderIndex_(headers, ['PM', 'pm']);
  const studentIdCol = findHeaderIndex_(headers, ['studentId', 'student_id']);

  if (seatCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "seat" 가 없습니다.');
  if (nameCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "name" 이 없습니다.');
  if (gradeCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "grade" 가 없습니다.');
  if (colorCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "color" 가 없습니다.');
  if (statusCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "status" 가 없습니다.');
  if (amCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "AM" 이 없습니다.');
  if (pmCol === -1) throw new Error('원본 시트(' + canonicalBusValue + ') 헤더에 "PM" 이 없습니다.');

  const fromSeatValue = normalizeSeatValue_(fromSeat);
  const toSeatValue = normalizeSeatValue_(toSeat);

  let fromRowIndex = -1;
  let toRowIndex = -1;

  for (let i = 1; i < values.length; i++) {
    const rowSeat = normalizeSeatValue_(values[i][seatCol]);
    let rowBus = canonicalBusValue;
    if (busCol !== -1) {
      rowBus = normalizeBusId_(values[i][busCol]) || canonicalBusValue;
    }

    if (rowBus !== canonicalBusValue) continue;

    if (isSameSeatValue_(rowSeat, fromSeatValue)) {
      fromRowIndex = i + 1;
    }
    if (isSameSeatValue_(rowSeat, toSeatValue)) {
      toRowIndex = i + 1;
    }
  }

  if (fromRowIndex === -1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에서 fromSeat=' + fromSeatValue + ' 행을 찾지 못했습니다.');
  }

  if (toRowIndex === -1) {
    throw new Error('원본 시트(' + canonicalBusValue + ')에서 toSeat=' + toSeatValue + ' 행을 찾지 못했습니다.');
  }

  const fromData = {
    name: sheet.getRange(fromRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(fromRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(fromRowIndex, colorCol + 1).getValue()),
    status: sheet.getRange(fromRowIndex, statusCol + 1).getValue(),
    AM: sheet.getRange(fromRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(fromRowIndex, pmCol + 1).getValue(),
    studentId: studentIdCol === -1 ? '' : sheet.getRange(fromRowIndex, studentIdCol + 1).getValue()
  };

  const toData = {
    name: sheet.getRange(toRowIndex, nameCol + 1).getValue(),
    grade: sheet.getRange(toRowIndex, gradeCol + 1).getValue(),
    color: getSafeSeatColorName_(sheet.getRange(toRowIndex, colorCol + 1).getValue()),
    status: sheet.getRange(toRowIndex, statusCol + 1).getValue(),
    AM: sheet.getRange(toRowIndex, amCol + 1).getValue(),
    PM: sheet.getRange(toRowIndex, pmCol + 1).getValue(),
    studentId: studentIdCol === -1 ? '' : sheet.getRange(toRowIndex, studentIdCol + 1).getValue()
  };

  if (busCol !== -1) sheet.getRange(fromRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(fromRowIndex, nameCol + 1).setValue(toData.name);
  sheet.getRange(fromRowIndex, gradeCol + 1).setValue(toData.grade);
  sheet.getRange(fromRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(toData.color));
  sheet.getRange(fromRowIndex, statusCol + 1).setValue(toData.status);
  sheet.getRange(fromRowIndex, amCol + 1).setValue(toData.AM);
  sheet.getRange(fromRowIndex, pmCol + 1).setValue(toData.PM);
  if (studentIdCol !== -1) sheet.getRange(fromRowIndex, studentIdCol + 1).setValue(toData.studentId);

  if (busCol !== -1) sheet.getRange(toRowIndex, busCol + 1).setValue(canonicalBusValue);
  sheet.getRange(toRowIndex, nameCol + 1).setValue(fromData.name);
  sheet.getRange(toRowIndex, gradeCol + 1).setValue(fromData.grade);
  sheet.getRange(toRowIndex, colorCol + 1).setValue(getSafeSeatColorName_(fromData.color));
  sheet.getRange(toRowIndex, statusCol + 1).setValue(fromData.status);
  sheet.getRange(toRowIndex, amCol + 1).setValue(fromData.AM);
  sheet.getRange(toRowIndex, pmCol + 1).setValue(fromData.PM);
  if (studentIdCol !== -1) sheet.getRange(toRowIndex, studentIdCol + 1).setValue(fromData.studentId);

  return {
    fromData: fromData,
    toData: toData
  };
}

/**
 * =========================
 * Log helpers
 * =========================
 */

function appendCenterMemoLog_(params) {
  const sheet = getOrCreateSheet_(CENTER_MEMO_LOG_SHEET_NAME);

  ensureHeaders_(sheet, [
    'saved_at',
    'bus',
    'memo'
  ]);

  sheet.appendRow([
    nowString_(),
    normalizeBusId_(params.bus || ''),
    params.memo || ''
  ]);
}

function appendMoveLog_(params) {
  const sheet = getOrCreateSheet_(MOVE_LOG_SHEET_NAME);

  ensureHeaders_(sheet, [
    'saved_at',
    'bus',
    'move_type',
    'from_seat',
    'to_seat',
    'from_name_before',
    'from_grade_before',
    'from_color_before',
    'from_am_before',
    'from_pm_before',
    'from_status_before',
    'from_student_id_before',
    'to_name_before',
    'to_grade_before',
    'to_color_before',
    'to_am_before',
    'to_pm_before',
    'to_status_before',
    'to_student_id_before'
  ]);

  sheet.appendRow([
    nowString_(),
    normalizeBusId_(params.bus || ''),
    params.moveType || '',
    params.fromSeat || '',
    params.toSeat || '',
    params.fromNameBefore || '',
    params.fromGradeBefore || '',
    params.fromColorBefore || '',
    params.fromAMBefore || '',
    params.fromPMBefore || '',
    params.fromStatusBefore || '',
    params.fromStudentIdBefore || '',
    params.toNameBefore || '',
    params.toGradeBefore || '',
    params.toColorBefore || '',
    params.toAMBefore || '',
    params.toPMBefore || '',
    params.toStatusBefore || '',
    params.toStudentIdBefore || ''
  ]);
}

function withSeatDataLock_(callback) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);

  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

/**
 * =========================
 * Utils
 * =========================
 */

function getRequiredSheet_(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('시트 탭 이름이 "' + sheetName + '" 인 탭이 없습니다.');
  }
  return sheet;
}

function getOrCreateSheet_(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  return sheet;
}

function ensureHeaders_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    return;
  }

  const readColCount = Math.max(lastCol, headers.length);
  const currentHeaders = sheet.getRange(1, 1, 1, readColCount).getValues()[0]
    .map((v) => String(v || '').trim());

  let needsReset = false;

  for (let i = 0; i < headers.length; i++) {
    if (currentHeaders[i] !== headers[i]) {
      needsReset = true;
      break;
    }
  }

  if (needsReset) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }
}

function rowToObject_(headers, row) {
  const obj = {};
  headers.forEach((h, i) => {
    obj[h] = row[i];
  });
  return obj;
}

function findHeaderIndex_(headers, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const target = String(candidates[i] || '').trim().toLowerCase();

    for (let j = 0; j < headers.length; j++) {
      if (String(headers[j] || '').trim().toLowerCase() === target) {
        return j;
      }
    }
  }
  return -1;
}

function normalizeSeatValue_(value) {
  return String(value == null ? '' : value).trim();
}

function isSameSeatValue_(a, b) {
  return normalizeSeatValue_(a) === normalizeSeatValue_(b);
}

function nowString_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
}

function safeJsonStringify_(value) {
  try {
    return JSON.stringify(value);
  } catch (error) {
    return JSON.stringify({
      error: 'JSON stringify failed',
      message: String(error.message || '')
    });
  }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * =========================
 * Sheet direct edit sync
 * =========================
 */

function onEdit(e) {
  try {
    handleSeatSheetEdit_(e);
  } catch (error) {
    Logger.log('onEdit error: ' + String(error && error.message ? error.message : error));
  }
}

function handleSeatSheetEdit_(e) {
  if (!e || !e.range) return;

  const sheet = e.range.getSheet();
  if (!sheet) return;

  const sheetName = String(sheet.getName() || '').trim();
  if (!sheetName) return;

  if (sheetName === SEAT_SYNC_STATE_SHEET_NAME) return;
  if (sheetName === MOVE_LOG_SHEET_NAME) return;
  if (sheetName === CENTER_MEMO_LOG_SHEET_NAME) return;
  if (sheetName === STUDENT_MEMO_LOG_SHEET_NAME) return;
  if (sheetName === PANEL_DATA_SHEET_NAME) return;
  if (sheetName === STOPS_SHEET_NAME) return;
  if (sheetName === EXIT_STATE_SHEET_NAME) return;

  const editedRow = e.range.getRow();
  if (editedRow <= 1) return;

  if (!isSeatSyncEditSheet_(sheet)) return;

  const busValue = getEditedBusValue_(sheet, sheetName, editedRow);
  if (!busValue) return;

  withSeatDataLock_(function () {
    ensureBusSessionsInitialized_(busValue);

    if (sheetName === MASTER_SEATS_SHEET_NAME) {
      overwriteLegacyFromMaster_(busValue);
      overwriteLiveSessionFromMaster_(busValue);
      updateSeatSyncStateForBus_(busValue);
      SpreadsheetApp.flush();
      return;
    }

    if (sheetName === LIVE_SESSION_SHEET_NAME) {
      overwriteMasterFromLiveSession_(busValue);
      overwriteLegacyFromLiveSession_(busValue);
      updateSeatSyncStateForBus_(busValue);
      SpreadsheetApp.flush();
      return;
    }

    overwriteMasterFromLegacy_(busValue);
    overwriteLiveSessionFromLegacy_(busValue);
    updateSeatSyncStateForBus_(busValue);
    SpreadsheetApp.flush();
  });
}

function isSeatSyncEditSheet_(sheet) {
  const sheetName = String(sheet.getName() || '').trim();

  if (sheetName === MASTER_SEATS_SHEET_NAME || sheetName === LIVE_SESSION_SHEET_NAME) {
    return true;
  }

  const values = sheet.getDataRange().getValues();
  if (values.length === 0) return false;

  const headers = values[0].map(String);
  const seatCol = findHeaderIndex_(headers, ['seat']);

  return seatCol !== -1;
}

function getEditedBusValue_(sheet, sheetName, editedRow) {
  const values = sheet.getDataRange().getValues();
  if (values.length > 1) {
    const headers = values[0].map(String);
    const busCol = headers.indexOf('bus');

    if (busCol !== -1) {
      const busValue = normalizeBusId_(values[editedRow - 1][busCol] || '') || normalizeBusId_(sheetName);
      if (busValue) {
        return busValue;
      }
    }
  }

  return normalizeBusId_(sheetName);
}
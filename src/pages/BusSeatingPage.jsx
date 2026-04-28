import React, { useEffect, useMemo, useRef, useState } from 'react';
import SeatBox from '../components/SeatBox';
import CenterPanel from '../components/CenterPanel';
import seatLayout from '../data/seatLayout';
import '../styles/bus-seating.css';

const WEB_APP_URL  = '/.netlify/functions/proxy';

const DEFAULT_BUS_ID = 'BUS_12';
const FETCH_CREDENTIALS = {
  credentials: 'include',
};

const USER_EMAIL_STORAGE_KEY = 'bus-seating-user-email';

function normalizeBusId(value) {
  const raw = String(value || '').trim();
  if (!raw) return DEFAULT_BUS_ID;

  const upper = raw.toUpperCase().replace(/[-\s]+/g, '_');

  if (upper === 'SEATS' || upper === '12' || upper === 'BUS12') return 'BUS_12';
  if (upper === 'A' || upper === 'A_BUS' || upper === 'BUSA' || upper === 'BUS_A') return 'BUS_A';
  if (upper === 'B' || upper === 'B_BUS' || upper === 'BUSB' || upper === 'BUS_B') return 'BUS_B';
  if (upper === 'C' || upper === 'C_BUS' || upper === 'BUSC' || upper === 'BUS_C') return 'BUS_C';
  if (upper === 'SPARE_1' || upper === 'SPARE_BUS_1' || upper === 'BUS_SPARE_1') return 'BUS_SPARE_1';
  if (upper === 'SPARE_2' || upper === 'SPARE_BUS_2' || upper === 'BUS_SPARE_2') return 'BUS_SPARE_2';
  if (upper === 'SPARE_3' || upper === 'SPARE_BUS_3' || upper === 'BUS_SPARE_3') return 'BUS_SPARE_3';

  const numericBus = upper.match(/^(?:BUS_?)?(\d+)$/);
  if (numericBus) {
    return `BUS_${numericBus[1]}`;
  }

  const alphaBus = upper.match(/^(?:BUS_?)?([A-Z])$/);
  if (alphaBus) {
    return `BUS_${alphaBus[1]}`;
  }

  const spareBus = upper.match(/^(?:BUS_?)?SPARE_?(\d+)$/);
  if (spareBus) {
    return `BUS_SPARE_${spareBus[1]}`;
  }

  if (upper.startsWith('BUS_')) return upper;
  return `BUS_${upper}`;
}

function getBusIdFromUrl() {
  if (typeof window === 'undefined') return DEFAULT_BUS_ID;

  const params = new URLSearchParams(window.location.search || '');
  const busFromQuery = params.get('bus') || params.get('busId') || params.get('bus_id');
  return normalizeBusId(busFromQuery || DEFAULT_BUS_ID);
}

function getRequestedBusIdFromUrl() {
  if (typeof window === 'undefined') return '';

  const params = new URLSearchParams(window.location.search || '');
  const busFromQuery = params.get('bus') || params.get('busId') || params.get('bus_id');
  return busFromQuery ? normalizeBusId(busFromQuery) : '';
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function getEmailFromUrl() {
  if (typeof window === 'undefined') return '';

  const params = new URLSearchParams(window.location.search || '');
  return normalizeEmail(
    params.get('email') ||
    params.get('userEmail') ||
    params.get('user_email') ||
    params.get('staffEmail') ||
    ''
  );
}

function getStoredUserEmail() {
  if (typeof window === 'undefined') return '';

  try {
    return normalizeEmail(window.localStorage.getItem(USER_EMAIL_STORAGE_KEY) || '');
  } catch (error) {
    return '';
  }
}

function persistUserEmail(email) {
  if (typeof window === 'undefined') return;

  const normalized = normalizeEmail(email);

  try {
    if (normalized) {
      window.localStorage.setItem(USER_EMAIL_STORAGE_KEY, normalized);
      return;
    }

    window.localStorage.removeItem(USER_EMAIL_STORAGE_KEY);
  } catch (error) {
    console.error(error);
  }
}

function getInitialUserEmail() {
  const emailFromUrl = getEmailFromUrl();
  if (emailFromUrl) {
    persistUserEmail(emailFromUrl);
    return emailFromUrl;
  }

  return getStoredUserEmail();
}

function getBusTitle(busId) {
  const normalized = normalizeBusId(busId);

  if (normalized === 'BUS_SPARE_1') return 'Spare Bus 1 Seating Chart';
  if (normalized === 'BUS_SPARE_2') return 'Spare Bus 2 Seating Chart';
  if (normalized === 'BUS_SPARE_3') return 'Spare Bus 3 Seating Chart';

  const numericBus = normalized.match(/^BUS_(\d+)$/);
  if (numericBus) {
    return `${numericBus[1]} Bus Seating Chart`;
  }

  const alphaBus = normalized.match(/^BUS_([A-Z])$/);
  if (alphaBus) {
    return `${alphaBus[1]} Bus Seating Chart`;
  }

  return `${normalized} Seating Chart`;
}

const REQUESTED_BUS_ID = getBusIdFromUrl();
const REQUESTED_BUS_ID_FROM_URL = getRequestedBusIdFromUrl();
const BUS_SELECTOR_OPTIONS = Array.from({ length: 24 }, (_, idx) => {
  const letter = String.fromCharCode(65 + idx);
  return {
    busId: `BUS_${letter}`,
    label: `${letter} Bus`,
    shortLabel: letter,
  };
});
const REGULAR_SEAT_COUNT = 45;
const CANVAS_WIDTH = 680;
const CANVAS_HEIGHT = 1080;
const MIN_SCALE = 0.85;
const MAX_SCALE = 2.2;
const LONG_PRESS_MS = 300;
const MOVE_REFRESH_SUPPRESS_MS = 4000;
const MOVE_RECONCILE_DELAY_MS = 1200;
const AUTO_REFRESH_MS = 10000;

const EXTRA_SEAT_IDS = [51, 52, 53, 54, 55, 56, 57, 58, 59, 60];

const CENTER_PANEL_LAYOUT = {
  x: 235,
  y: 735,
  w: 170,
  h: 245,
};

const COLOR_OPTIONS = [
  { label: '기본 회색', value: '#d9d9d9', name: '' },
  { label: '노랑', value: '#FFF2CC', name: 'Yellow' },
  { label: '복숭아', value: '#FFE5CC', name: 'Peach' },
  { label: '핑크', value: '#FFD6E0', name: 'Pink' },
  { label: '베이지', value: '#F5E6CC', name: 'Beige' },
  { label: '민트', value: '#D5F5E3', name: 'Mint' },
  { label: '하늘', value: '#D9EAF7', name: 'Sky' },
  { label: '라벤더', value: '#EADCF8', name: 'Lavender' },
  { label: '연파랑', value: '#D6EAF8', name: 'LightBlue' },
  { label: '연초록', value: '#D5F5E3', name: 'LightGreen' },
  { label: '연보라', value: '#E8DAEF', name: 'LightPurple' },
  { label: '연주황', value: '#FAD7A0', name: 'LightOrange' },
  { label: '연회색', value: '#E5E7E9', name: 'LightGray' },
  { label: '연빨강', value: '#FFB3B3', name: 'SoftRed' },
  { label: '연파랑2', value: '#B3E5FC', name: 'SoftBlue' },
  { label: '연초록2', value: '#C8E6C9', name: 'SoftGreen' },
  { label: '연보라2', value: '#E1BEE7', name: 'LightPurple' },
  { label: '연노랑', value: '#FFF9C4', name: 'Yellow' },
  { label: '연민트', value: '#B2DFDB', name: 'SoftGreen' },
  { label: '주황', value: '#F4B183', name: 'LightOrange' },
];

const COLOR_NAME_TO_HEX = {
  Peach: '#FFE5CC',
  Yellow: '#FFF2CC',
  Mint: '#D5F5E3',
  Sky: '#D9EAF7',
  Lavender: '#EADCF8',
  Pink: '#FFD6E0',
  Beige: '#F5E6CC',
  LightBlue: '#D6EAF8',
  LightGreen: '#D5F5E3',
  LightPurple: '#E8DAEF',
  LightOrange: '#FAD7A0',
  LightGray: '#E5E7E9',
  SoftRed: '#FFB3B3',
  SoftBlue: '#B3E5FC',
  SoftGreen: '#C8E6C9',
};

const COLOR_HEX_TO_NAME = {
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
  '#E1BEE7': 'LightPurple',
  '#FFF9C4': 'Yellow',
  '#B2DFDB': 'SoftGreen',
  '#F4B183': 'LightOrange',
};

function normalizeSeatColor(color) {
  if (!color) return '#d9d9d9';

  const raw = String(color).trim();
  if (!raw) return '#d9d9d9';

  if (raw.startsWith('#')) {
    return raw;
  }

  return COLOR_NAME_TO_HEX[raw] || '#d9d9d9';
}

function normalizeSeatColorName(color) {
  if (!color) return '';

  const raw = String(color).trim();
  if (!raw) return '';

  if (raw.startsWith('#')) {
    return COLOR_HEX_TO_NAME[raw.toUpperCase()] || '';
  }

  return raw;
}


function normalizePhoneNumber(value) {
  return String(value || '').replace(/[^\d+]/g, '');
}

function buildStudentBoardingSmsMessage(seat) {
  const studentName = String(seat?.studentName || '').trim() || '학생';
  const seatLabel = getSeatLabel(seat);

  return `[버스 알림]\n${studentName} 학생이 버스에 탑승했습니다.\n좌석: ${seatLabel}`;
}

function openSmsApp(phone, message) {
  const normalizedPhone = normalizePhoneNumber(phone);

  if (!normalizedPhone) {
    alert('전화번호가 없습니다.');
    return;
  }

  const encodedMessage = encodeURIComponent(message || '');
  window.location.href = `sms:${normalizedPhone}?body=${encodedMessage}`;
}

function createSeatObject(seatNo, isExtraSeat = false) {
  return {
    seatNo,
    isExtraSeat,
    studentId: '',
    phone: '',
    studentName: '',
    grade: '',
    stopCode: '',
    stopName: '',
    stopColor: '#d9d9d9',
    color: '#d9d9d9',
    amBoarded: false,
    pmBoarded: false,
    note: '',
    status: '',
    saveStatus: 'idle',
    saveStatusLabel: '',
    lastFailedType: '',
  };
}

function createEmptySeats() {
  const data = [];
  for (let seatNo = 1; seatNo <= REGULAR_SEAT_COUNT; seatNo += 1) {
    data.push(createSeatObject(seatNo, false));
  }
  return data;
}

function createExtraSeats() {
  return EXTRA_SEAT_IDS.map((seatId) => createSeatObject(seatId, true));
}

function createAllSeats() {
  return [...createEmptySeats(), ...createExtraSeats()];
}

function mergeSheetRowsToSeats(rows) {
  const seats = createAllSeats();

  rows.forEach((row) => {
    const rawSeat = row.seat || row.seatNo || 0;
    const seatNo = Number(rawSeat);
    if (!seatNo) return;

    const idx = seats.findIndex((s) => Number(s.seatNo) === seatNo);
    if (idx === -1) return;

    const nextColor = normalizeSeatColor(row.color || row.stopColor);

    seats[idx] = {
      ...seats[idx],
      studentId: row.studentId || '',
      phone: row.phone || row.Phone || row.PHONE || '',
      studentName: row.name || row.studentName || '',
      grade: row.grade || '',
      status: row.status || '',
      stopCode: row.stopCode || '',
      stopName: row.stopName || '',
      stopColor: nextColor,
      color: nextColor,
      amBoarded: String(row.AM || row.am || '').toUpperCase() === 'AM',
      pmBoarded: String(row.PM || row.pm || '').toUpperCase() === 'PM',
      note: row.note || row.memo || row.studentMemo || '',
    };
  });

  return seats;
}

function createExtraSeatLayouts(layoutMap) {
  const rowPairs = [
    [34, 35],
    [30, 31],
    [26, 27],
    [22, 23],
    [18, 19],
  ];

  const extraLayouts = {};
  let extraIndex = 0;

  rowPairs.forEach(([leftSeatNo, rightSeatNo]) => {
    const leftLayout = layoutMap[leftSeatNo];
    const rightLayout = layoutMap[rightSeatNo];
    if (!leftLayout || !rightLayout) return;

    const centerX =
      (leftLayout.x + leftLayout.w / 2 + rightLayout.x + rightLayout.w / 2) / 2;
    const centerY =
      (leftLayout.y + leftLayout.h / 2 + rightLayout.y + rightLayout.h / 2) / 2;

    const w = leftLayout.w;
    const h = leftLayout.h;
    const gap = 8;

    extraLayouts[EXTRA_SEAT_IDS[extraIndex]] = {
      x: centerX - w - gap / 2,
      y: centerY - h / 2,
      w,
      h,
    };

    extraLayouts[EXTRA_SEAT_IDS[extraIndex + 1]] = {
      x: centerX + gap / 2,
      y: centerY - h / 2,
      w,
      h,
    };

    extraIndex += 2;
  });

  return extraLayouts;
}

function buildFullSeatLayout(layoutMap) {
  return {
    ...layoutMap,
    ...createExtraSeatLayouts(layoutMap),
  };
}

function getSeatLabel(seat) {
  if (!seat) return '';

  if (seat.isExtraSeat) {
    const extraIndex = EXTRA_SEAT_IDS.findIndex((id) => Number(id) === Number(seat.seatNo));
    if (extraIndex !== -1) {
      return `빈좌석 ${extraIndex + 1}`;
    }
  }

  return String(seat.seatNo ?? '');
}

function summarizeSeats(seatList) {
  const regularSeatsOnly = seatList.filter((seat) => !seat.isExtraSeat);
  return {
    amSummary: String(regularSeatsOnly.filter((seat) => seat.amBoarded).length),
    pmSummary: String(regularSeatsOnly.filter((seat) => seat.pmBoarded).length),
  };
}

function copySeatUiState(nextSeat, prevSeat) {
  if (!prevSeat) return nextSeat;

  return {
    ...nextSeat,
    saveStatus: prevSeat.saveStatus || 'idle',
    saveStatusLabel: prevSeat.saveStatusLabel || '',
    lastFailedType: prevSeat.lastFailedType || '',
  };
}


function applySeatRowsToState(rows, setSeats, setPanelData) {
  const mergedSeats = mergeSheetRowsToSeats(rows || []);
  const summary = summarizeSeats(mergedSeats);

  setSeats(mergedSeats);
  setPanelData((prev) => ({
    ...prev,
    amSummary: summary.amSummary,
    pmSummary: summary.pmSummary,
  }));
}

function createErrorWithPayload(message, payload = {}) {
  const error = new Error(message || '처리 중 오류가 발생했습니다.');
  error.payload = payload;
  return error;
}

function getRowsFromError(error) {
  if (!error || !error.payload) return null;
  if (!Array.isArray(error.payload.rows)) return null;
  return error.payload.rows;
}

async function fetchMyAccess(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new Error('사용자 이메일이 필요합니다.');
  }

  const url = `${WEB_APP_URL}?action=getMyAccess&email=${encodeURIComponent(normalizedEmail)}`;
  const response = await fetch(url, FETCH_CREDENTIALS);
  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '사용자 권한 정보를 불러오지 못했습니다.');
  }

  return {
    email: normalizeEmail(data.email || normalizedEmail),
    bus: normalizeBusId(data.bus || REQUESTED_BUS_ID),
    role: String(data.role || '').trim().toLowerCase(),
    active: String(data.active || '').trim().toUpperCase(),
    allBuses: Boolean(data.allBuses),
  };
}

async function fetchSeatsFromSheet(busId, email) {
  const normalizedEmail = normalizeEmail(email);
  const url = `${WEB_APP_URL}?action=getSeats&bus=${encodeURIComponent(busId)}&email=${encodeURIComponent(normalizedEmail)}`;
  const response = await fetch(url, FETCH_CREDENTIALS);
  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '좌석 데이터를 불러오지 못했습니다.');
  }

  return mergeSheetRowsToSeats(data.rows || []);
}

async function fetchPanelDataFromSheet(busId, email) {
  const normalizedEmail = normalizeEmail(email);
  const url = `${WEB_APP_URL}?action=getPanelData&bus=${encodeURIComponent(busId)}&email=${encodeURIComponent(normalizedEmail)}`;
  const response = await fetch(url, FETCH_CREDENTIALS);
  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '패널 데이터를 불러오지 못했습니다.');
  }

  return data.row || null;
}

async function saveBoardingToSheet(busId, email, seatNo, type, nextValue) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'toggleBoarding',
      bus: busId,
      email: normalizeEmail(email),
      seat: seatNo,
      type,
      value: nextValue,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '탑승 상태 저장 실패');
  }

  return data;
}

async function savePanelDataToSheet(busId, email, memo) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'savePanelData',
      bus: busId,
      email: normalizeEmail(email),
      memo,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '메모 저장 실패');
  }

  return data;
}

async function moveSeatInSheet(busId, email, fromSeatNo, toSeatNo) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'moveSeat',
      bus: busId,
      email: normalizeEmail(email),
      fromSeat: fromSeatNo,
      toSeat: toSeatNo,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '좌석 이동 저장 실패');
  }

  return data;
}

async function tempMoveSeatInSheet(busId, email, fromSeatNo, toSeatNo) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'tempMoveSeat',
      bus: busId,
      email: normalizeEmail(email),
      fromSeat: fromSeatNo,
      toSeat: toSeatNo,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '이번만 이동 저장 실패');
  }

  return data;
}

async function saveExitStateToSheet({ busId, email, memo, seats, extra }) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'saveExitState',
      bus: busId,
      email: normalizeEmail(email),
      memo,
      seats,
      extra,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '나가기 저장 실패');
  }

  return data;
}

async function saveStudentMemoToSheet(busId, email, seat) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'saveStudentMemo',
      bus: busId,
      email: normalizeEmail(email),
      seat: seat.seatNo,
      studentId: seat.studentId || '',
      name: seat.studentName || '',
      grade: seat.grade || '',
      note: seat.note || '',
      color: normalizeSeatColorName(seat.color || seat.stopColor),
      status: seat.status || '',
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '학생 메모 저장 실패');
  }

  return data;
}

async function saveSeatInfoToSheet(busId, email, seat) {
  const response = await fetch(WEB_APP_URL, {
    ...FETCH_CREDENTIALS,
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'saveSeatInfo',
      bus: busId,
      email: normalizeEmail(email),
      seat: seat.seatNo,
      studentId: seat.studentId || '',
      phone: seat.phone || '',
      name: seat.studentName || '',
      grade: seat.grade || '',
      color: normalizeSeatColorName(seat.color || seat.stopColor),
      status: seat.status || '',
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw createErrorWithPayload(
      data.message || '학생정보 저장 실패',
      data
    );
  }

  return data;
}

function BusSeatingPage() {
  const [accessInfo, setAccessInfo] = useState(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessError, setAccessError] = useState('');
  const [userEmail, setUserEmail] = useState(getInitialUserEmail);
  const [emailInput, setEmailInput] = useState(getInitialUserEmail);
  const [selectedBusId, setSelectedBusId] = useState(REQUESTED_BUS_ID_FROM_URL || '');
  const [seats, setSeats] = useState(createAllSeats());
  const [selectedSeatNo, setSelectedSeatNo] = useState(null);
  const [moveSourceSeatNo, setMoveSourceSeatNo] = useState(null);
  const [moveMessage, setMoveMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingMemo, setSavingMemo] = useState(false);
  const [moveModal, setMoveModal] = useState(null);
  const [longPressTargetSeatNo, setLongPressTargetSeatNo] = useState(null);
  const [isExiting, setIsExiting] = useState(false);

  const [studentActionModal, setStudentActionModal] = useState(null);
  const [studentMemoModal, setStudentMemoModal] = useState(null);
  const [studentEditModal, setStudentEditModal] = useState(null);
  const [savingStudentMemo, setSavingStudentMemo] = useState(false);
  const [savingStudentInfo, setSavingStudentInfo] = useState(false);
  const [boardingSaveStatus, setBoardingSaveStatus] = useState({
    state: 'idle',
    seatNo: null,
    type: '',
    text: '',
  });

  const [moveSaveStatus, setMoveSaveStatus] = useState({
    state: 'idle',
    text: '',
    moveType: '',
    fromSeatNo: null,
    toSeatNo: null,
  });

  const [panelData, setPanelData] = useState({
    layout: CENTER_PANEL_LAYOUT,
    memo: '',
    amSummary: '0',
    pmSummary: '0',
  });

  const [transform, setTransform] = useState({
    scale: 1,
    x: 0,
    y: 0,
  });

  const containerRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef({
    startDistance: 0,
    startScale: 1,
  });
  const panRef = useRef({
    dragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });
  const longPressTimerRef = useRef(null);
  const rafRef = useRef(null);
  const pendingTransformRef = useRef(null);
  const moveStatusTimerRef = useRef(null);
  const boardingStatusTimerRef = useRef(null);
  const boardingSaveRef = useRef(null);
  const moveRefreshTimerRef = useRef(null);
  const suppressAutoRefreshUntilRef = useRef(0);
  const moveRequestIdRef = useRef(0);
  const moveSavingRef = useRef(false);
  const moveQueueRef = useRef([]);
  const moveQueueActiveRef = useRef(false);
  const initialSeatsLoadedRef = useRef(false);

  const activeBusId = useMemo(() => {
    const requestedBusId = normalizeBusId(selectedBusId || REQUESTED_BUS_ID);

    if (!accessInfo) {
      return requestedBusId;
    }

    if (accessInfo.allBuses || accessInfo.role === 'admin') {
      return requestedBusId;
    }

    return normalizeBusId(accessInfo.bus || requestedBusId);
  }, [accessInfo, selectedBusId]);

  const busTitle = useMemo(() => getBusTitle(activeBusId), [activeBusId]);
  const normalizedUserEmail = useMemo(() => normalizeEmail(userEmail), [userEmail]);
  const seatsCacheKey = useMemo(() => `bus-seating-cache-v2-seats-${activeBusId}`, [activeBusId]);
  const panelCacheKey = useMemo(() => `bus-seating-cache-v2-panel-${activeBusId}`, [activeBusId]);
  const isBusLockedByAccess = Boolean(
    accessInfo &&
      selectedBusId &&
      !accessInfo.allBuses &&
      accessInfo.role !== 'admin' &&
      activeBusId !== normalizeBusId(selectedBusId)
  );
  const shouldShowBusSelector = !selectedBusId;
  const selectorDescription = accessInfo && (accessInfo.allBuses || accessInfo.role === 'admin')
    ? 'ADMIN 권한은 모든 버스를 열어볼 수 있습니다.'
    : '테스트할 버스를 먼저 선택하세요. 잘못 선택했으면 언제든 다시 선택할 수 있습니다.';

  const fullSeatLayout = useMemo(() => buildFullSeatLayout(seatLayout), []);

  const sortedSeats = useMemo(() => {
    const regularSeats = seats
      .filter((seat) => !seat.isExtraSeat)
      .sort((a, b) => Number(b.seatNo) - Number(a.seatNo));

    const extraSeats = seats
      .filter((seat) => seat.isExtraSeat)
      .sort((a, b) => Number(a.seatNo) - Number(b.seatNo));

    return [...regularSeats, ...extraSeats];
  }, [seats]);

  const centerPanelData = useMemo(() => {
    return {
      ...panelData,
      layout: CENTER_PANEL_LAYOUT,
      stops: [],
    };
  }, [panelData]);

  const getSeatByNo = (seatNo) => seats.find((s) => Number(s.seatNo) === Number(seatNo));

  const hasOpenStudentModal =
    Boolean(studentActionModal) ||
    Boolean(studentMemoModal) ||
    Boolean(studentEditModal);

  const isBoardingSaving = boardingSaveStatus.state === 'saving';

  const isBusy =
    isBoardingSaving ||
    savingMemo ||
    isExiting ||
    savingStudentMemo ||
    savingStudentInfo;

  const isInitialLoading = accessLoading || (loading && !initialSeatsLoadedRef.current);

  const hasPendingBoardingWork = () => Boolean(boardingSaveRef.current);

  const hasPendingMoveWork = () =>
    moveSavingRef.current ||
    moveQueueActiveRef.current ||
    moveQueueRef.current.length > 0;

  const hasPendingSyncWork = () => hasPendingBoardingWork() || hasPendingMoveWork();

  const hydrateFromCache = () => {
    try {
      const cachedSeatsRaw = sessionStorage.getItem(seatsCacheKey);
      const cachedPanelRaw = sessionStorage.getItem(panelCacheKey);

      if (cachedSeatsRaw) {
        const cachedSeats = JSON.parse(cachedSeatsRaw);
        if (Array.isArray(cachedSeats) && cachedSeats.length > 0) {
          setSeats(cachedSeats);
          const summary = summarizeSeats(cachedSeats);
          setPanelData((prev) => ({
            ...prev,
            amSummary: summary.amSummary,
            pmSummary: summary.pmSummary,
          }));
          initialSeatsLoadedRef.current = true;
        }
      }

      if (cachedPanelRaw) {
        const cachedPanel = JSON.parse(cachedPanelRaw);
        if (cachedPanel && typeof cachedPanel === 'object') {
          setPanelData((prev) => ({
            ...prev,
            memo: cachedPanel.memo || prev.memo,
            amSummary: cachedPanel.amSummary || prev.amSummary,
            pmSummary: cachedPanel.pmSummary || prev.pmSummary,
          }));
        }
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    try {
      sessionStorage.setItem(seatsCacheKey, JSON.stringify(seats));
    } catch (error) {
      console.error(error);
    }
  }, [seats, seatsCacheKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        panelCacheKey,
        JSON.stringify({
          memo: panelData.memo,
          amSummary: panelData.amSummary,
          pmSummary: panelData.pmSummary,
        })
      );
    } catch (error) {
      console.error(error);
    }
  }, [panelData.memo, panelData.amSummary, panelData.pmSummary, panelCacheKey]);

  const getSeatDisplayText = (seatNo) => {
    const currentSeat = getSeatByNo(seatNo);
    return currentSeat ? getSeatLabel(currentSeat) : `${seatNo}번`;
  };

  const setSeatSaveState = (seatNo, saveStatus, saveStatusLabel = '', lastFailedType = '') => {
    const targetSeatNo = Number(seatNo);

    setSeats((prevSeats) =>
      prevSeats.map((seat) =>
        Number(seat.seatNo) === targetSeatNo
          ? {
              ...seat,
              saveStatus,
              saveStatusLabel,
              lastFailedType,
            }
          : seat
      )
    );
  };

  const clearBoardingStatusLater = (seatNo, delay = 1500) => {
    if (boardingStatusTimerRef.current) {
      clearTimeout(boardingStatusTimerRef.current);
    }

    boardingStatusTimerRef.current = setTimeout(() => {
      setBoardingSaveStatus((prev) => {
        if (prev.state === 'success' && Number(prev.seatNo) === Number(seatNo)) {
          return {
            state: 'idle',
            seatNo: null,
            type: '',
            text: '',
          };
        }
        return prev;
      });

      setSeatSaveState(seatNo, 'idle', '', '');
    }, delay);
  };

  const setMoveStatusAndMessage = (nextStatus) => {
    setMoveSaveStatus(nextStatus);

    if (nextStatus.state === 'saving') {
      setMoveMessage(nextStatus.text || '좌석 이동 저장중입니다...');
      return;
    }

    if (nextStatus.state === 'success') {
      setMoveMessage(nextStatus.text || '좌석 이동이 저장되었습니다.');
      return;
    }

    if (nextStatus.state === 'error') {
      setMoveMessage(nextStatus.text || '좌석 이동 저장에 실패했습니다.');
      return;
    }

    if (nextStatus.state === 'background') {
      setMoveMessage(nextStatus.text || '');
    }
  };

  const clearMoveStatusLater = (delay = 1800) => {
    if (moveStatusTimerRef.current) {
      clearTimeout(moveStatusTimerRef.current);
    }

    moveStatusTimerRef.current = setTimeout(() => {
      setMoveSaveStatus((prev) => {
        if (prev.state === 'success' || prev.state === 'background') {
          return {
            state: 'idle',
            text: '',
            moveType: '',
            fromSeatNo: null,
            toSeatNo: null,
          };
        }
        return prev;
      });
    }, delay);
  };

  const scheduleMoveReconcile = () => {
    if (moveRefreshTimerRef.current) {
      clearTimeout(moveRefreshTimerRef.current);
    }

    moveRefreshTimerRef.current = setTimeout(() => {
      if (!hasPendingSyncWork()) {
        loadSeats(true, { force: true });
      }
    }, MOVE_RECONCILE_DELAY_MS);
  };

  const updateBoardingLocally = (seatNo, type, nextValue) => {
    const seatNoNum = Number(seatNo);

    setSeats((prevSeats) => {
      const nextSeats = prevSeats.map((seat) => {
        if (Number(seat.seatNo) !== seatNoNum) return seat;

        if (type === 'AM') {
          return {
            ...seat,
            amBoarded: nextValue,
          };
        }

        return {
          ...seat,
          pmBoarded: nextValue,
        };
      });

      const summary = summarizeSeats(nextSeats);
      setPanelData((prev) => ({
        ...prev,
        amSummary: summary.amSummary,
        pmSummary: summary.pmSummary,
      }));

      return nextSeats;
    });
  };

  const processBoardingSave = async (seatNo, type, nextValue, previousValue) => {
    const seatLabel = getSeatDisplayText(seatNo);
    const saveText = `${seatLabel} 좌석 ${type} 저장중입니다...`;

    boardingSaveRef.current = {
      seatNo: Number(seatNo),
      type,
    };

    if (boardingStatusTimerRef.current) {
      clearTimeout(boardingStatusTimerRef.current);
    }

    setSeatSaveState(seatNo, 'saving', saveText, '');
    setBoardingSaveStatus({
      state: 'saving',
      seatNo: Number(seatNo),
      type,
      text: saveText,
    });
    setMoveMessage(saveText);

    try {
      await saveBoardingToSheet(activeBusId, normalizedUserEmail, seatNo, type, nextValue);

      const successText = `${seatLabel} 좌석 ${type} 저장 완료`;
      setSeatSaveState(seatNo, 'success', successText, '');
      setBoardingSaveStatus({
        state: 'success',
        seatNo: Number(seatNo),
        type,
        text: successText,
      });
      setMoveMessage(successText);
      clearBoardingStatusLater(seatNo);
      return true;
    } catch (error) {
      console.error(error);

      updateBoardingLocally(seatNo, type, previousValue);

      const failureText = `${seatLabel} 좌석 ${type} 저장 실패`;
      setSeatSaveState(seatNo, 'error', failureText, type);
      setBoardingSaveStatus({
        state: 'error',
        seatNo: Number(seatNo),
        type,
        text: failureText,
      });
      setMoveMessage(
        error?.message
          ? `${failureText}: ${error.message}`
          : `${failureText}. 다시 시도해주세요.`
      );
      scheduleMoveReconcile();
      return false;
    } finally {
      boardingSaveRef.current = null;
    }
  };

  const processMoveQueue = async () => {
    if (moveQueueActiveRef.current) return;

    moveQueueActiveRef.current = true;
    moveSavingRef.current = true;

    try {
      while (moveQueueRef.current.length > 0) {
        const task = moveQueueRef.current[0];

        try {
          const data =
            task.moveType === 'temp'
              ? await tempMoveSeatInSheet(activeBusId, normalizedUserEmail, task.fromSeatNo, task.toSeatNo)
              : await moveSeatInSheet(activeBusId, normalizedUserEmail, task.fromSeatNo, task.toSeatNo);

          moveQueueRef.current.shift();

          if (Array.isArray(data.rows)) {
            applySeatRowsToState(data.rows, setSeats, setPanelData);
          } else {
            await loadSeats(true, { force: true });
          }

          if (moveQueueRef.current.length === 0) {
            setMoveStatusAndMessage({
              state: 'success',
              text: task.successText,
              moveType: task.moveType,
              fromSeatNo: task.fromSeatNo,
              toSeatNo: task.toSeatNo,
            });
            clearMoveStatusLater();
          }
        } catch (error) {
          console.error(error);

          moveQueueRef.current = [];

          setMoveStatusAndMessage({
            state: 'error',
            text: task.errorText,
            moveType: task.moveType,
            fromSeatNo: task.fromSeatNo,
            toSeatNo: task.toSeatNo,
          });

          await loadSeats(true, { force: true });
          break;
        }
      }
    } finally {
      moveQueueActiveRef.current = false;
      moveSavingRef.current = false;

      if (!hasPendingSyncWork()) {
        scheduleMoveReconcile();
      }
    }
  };

  const flushPendingChanges = async () => {
    if (moveQueueRef.current.length > 0) {
      await processMoveQueue();
    }

    while (hasPendingSyncWork()) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };

  const clampTransform = (nextScale, nextX, nextY) => {
    const viewport = containerRef.current;
    const safeScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));

    if (!viewport) {
      return {
        scale: safeScale,
        x: nextX,
        y: nextY,
      };
    }

    const viewportWidth = viewport.clientWidth || CANVAS_WIDTH;
    const viewportHeight = viewport.clientHeight || CANVAS_HEIGHT;
    const scaledWidth = CANVAS_WIDTH * safeScale;
    const scaledHeight = CANVAS_HEIGHT * safeScale;

    let minX = viewportWidth - scaledWidth;
    let maxX = 0;
    let minY = viewportHeight - scaledHeight;
    let maxY = 0;

    if (scaledWidth <= viewportWidth) {
      const centerX = (viewportWidth - scaledWidth) / 2;
      minX = centerX;
      maxX = centerX;
    }

    if (scaledHeight <= viewportHeight) {
      const centerY = (viewportHeight - scaledHeight) / 2;
      minY = centerY;
      maxY = centerY;
    }

    return {
      scale: safeScale,
      x: Math.max(minX, Math.min(maxX, nextX)),
      y: Math.max(minY, Math.min(maxY, nextY)),
    };
  };

  const setTransformSafely = (nextScale, nextX, nextY) => {
    const next = clampTransform(nextScale, nextX, nextY);
    pendingTransformRef.current = next;

    if (rafRef.current) return;

    rafRef.current = requestAnimationFrame(() => {
      if (pendingTransformRef.current) {
        setTransform(pendingTransformRef.current);
      }
      pendingTransformRef.current = null;
      rafRef.current = null;
    });
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setLongPressTargetSeatNo(null);
  };

  const resetView = () => {
    setTransformSafely(1, 0, 0);
  };

  const cancelMoveSelection = () => {
    if (isBusy) return;

    clearLongPressTimer();
    setMoveSourceSeatNo(null);
    setMoveModal(null);
    setMoveMessage('');
    setLongPressTargetSeatNo(null);
  };

  const closeStudentActionModal = () => {
    setStudentActionModal(null);
  };

  const closeStudentMemoModal = () => {
    if (savingStudentMemo) return;
    setStudentMemoModal(null);
  };

  const closeStudentEditModal = () => {
    if (savingStudentInfo) return;
    setStudentEditModal(null);
  };

  const loadSeats = async (silent = false, options = {}) => {
    const force = Boolean(options.force);

    try {
      if (!silent && !initialSeatsLoadedRef.current) setLoading(true);

      if (
        !force &&
        (Date.now() < suppressAutoRefreshUntilRef.current || hasPendingSyncWork())
      ) {
        return;
      }

      const nextSeats = await fetchSeatsFromSheet(activeBusId, normalizedUserEmail);

      setSeats((prevSeats) => {
        const mergedSeats = nextSeats.map((nextSeat) => {
          const prevSeat = prevSeats.find(
            (seat) => Number(seat.seatNo) === Number(nextSeat.seatNo)
          );
          const activeBoardingSave = boardingSaveRef.current;

          if (
            activeBoardingSave &&
            Number(activeBoardingSave.seatNo) === Number(nextSeat.seatNo)
          ) {
            return prevSeat || nextSeat;
          }

          if (prevSeat && prevSeat.saveStatus && prevSeat.saveStatus !== 'idle') {
            return copySeatUiState(nextSeat, prevSeat);
          }

          return nextSeat;
        });

        const summary = summarizeSeats(mergedSeats);

        setPanelData((prev) => ({
          ...prev,
          amSummary: summary.amSummary,
          pmSummary: summary.pmSummary,
        }));

        return mergedSeats;
      });

      initialSeatsLoadedRef.current = true;
    } catch (error) {
      console.error(error);
      if (!silent) {
        setMoveMessage('시트 데이터를 불러오지 못했습니다.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const loadPanelData = async (silent = false) => {
    try {
      const row = await fetchPanelDataFromSheet(activeBusId, normalizedUserEmail);

      setPanelData((prev) => ({
        ...prev,
        memo: row && row.memo ? row.memo : '',
      }));
    } catch (error) {
      console.error(error);
      if (!silent) {
        setMoveMessage('메모 데이터를 불러오지 못했습니다.');
      }
    }
  };

  const loadAll = async (silent = false, options = {}) => {
    await Promise.all([loadSeats(silent, options), loadPanelData(true)]);
  };

  useEffect(() => {
    let cancelled = false;

    const initializeAccessAndData = async () => {
      const resolvedEmail = normalizeEmail(userEmail);

      if (!resolvedEmail) {
        setAccessInfo(null);
        setAccessError('');
        setAccessLoading(false);
        return;
      }

      try {
        setAccessLoading(true);
        setAccessError('');

        const access = await fetchMyAccess(resolvedEmail);
        if (cancelled) return;

        persistUserEmail(resolvedEmail);
        setEmailInput(resolvedEmail);
        setAccessInfo(access);
      } catch (error) {
        console.error(error);
        if (cancelled) return;

        const nextMessage = error.message || '사용자 권한 정보를 확인하지 못했습니다.';

        persistUserEmail('');
        setAccessInfo(null);
        setAccessError(nextMessage);
        setMoveMessage(nextMessage);
        setLoading(false);
        initialSeatsLoadedRef.current = false;
      } finally {
        if (!cancelled) {
          setAccessLoading(false);
        }
      }
    };

    initializeAccessAndData();

    return () => {
      cancelled = true;
    };
  }, [userEmail, selectedBusId]);

  useEffect(() => {
    if (!selectedBusId || !normalizedUserEmail || accessLoading || accessError || !accessInfo) {
      return undefined;
    }

    initialSeatsLoadedRef.current = false;
    hydrateFromCache();
    loadAll(false, { force: true });

    const timer = setInterval(() => {
      if (
        moveSourceSeatNo ||
        moveModal ||
        savingMemo ||
        isExiting ||
        savingStudentMemo ||
        savingStudentInfo ||
        studentActionModal ||
        studentMemoModal ||
        studentEditModal
      ) {
        return;
      }

      if (hasPendingSyncWork()) {
        return;
      }

      if (Date.now() < suppressAutoRefreshUntilRef.current) {
        return;
      }

      loadAll(true);
    }, AUTO_REFRESH_MS);

    return () => clearInterval(timer);
  }, [
    selectedBusId,
    normalizedUserEmail,
    accessLoading,
    accessError,
    accessInfo,
    activeBusId,
    moveSourceSeatNo,
    moveModal,
    savingMemo,
    isExiting,
    savingStudentMemo,
    savingStudentInfo,
    studentActionModal,
    studentMemoModal,
    studentEditModal,
    seatsCacheKey,
    panelCacheKey,
  ]);

  useEffect(() => {
    const handleResize = () => {
      setTransform((prev) => clampTransform(prev.scale, prev.x, prev.y));
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
      if (moveStatusTimerRef.current) {
        clearTimeout(moveStatusTimerRef.current);
      }
      if (boardingStatusTimerRef.current) {
        clearTimeout(boardingStatusTimerRef.current);
      }
      if (moveRefreshTimerRef.current) {
        clearTimeout(moveRefreshTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isBoardingSaving || savingMemo || isExiting || savingStudentMemo || savingStudentInfo) {
        e.preventDefault();
        e.returnValue = '';
      }

      if (hasPendingSyncWork()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isBoardingSaving, savingMemo, isExiting, savingStudentMemo, savingStudentInfo]);

  const handlePanelChange = (key, value) => {
    setPanelData((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSaveMemo = async () => {
    try {
      setSavingMemo(true);
      setMoveMessage('가운데 메모 저장중입니다...');
      await savePanelDataToSheet(activeBusId, normalizedUserEmail, panelData.memo);
      await loadPanelData(true);
      setMoveMessage('가운데 메모가 저장되었습니다.');
    } catch (error) {
      console.error(error);
      alert('메모 저장 중 오류가 발생했습니다.');
      setMoveMessage('가운데 메모 저장에 실패했습니다.');
    } finally {
      setSavingMemo(false);
    }
  };

  const commitMove = (moveType) => {
    if (!moveModal) return;

    const { fromSeatNo, toSeatNo, fromSeat, toSeat } = moveModal;
    const requestId = Date.now();

    moveRequestIdRef.current = requestId;

    const successText =
      moveType === 'temp'
        ? toSeat.studentName
          ? `${getSeatLabel(fromSeat)}와 ${getSeatLabel(toSeat)} 학생 정보가 이번만 서로 교환되었습니다.`
          : `${getSeatLabel(fromSeat)} 학생이 ${getSeatLabel(toSeat)}로 이번만 이동했습니다.`
        : toSeat.studentName
          ? `${getSeatLabel(fromSeat)}와 ${getSeatLabel(toSeat)} 학생 정보가 영구 변경되었습니다.`
          : `${getSeatLabel(fromSeat)} 학생이 ${getSeatLabel(toSeat)}로 영구 변경되었습니다.`;

    const errorText =
      moveType === 'temp'
        ? `${getSeatLabel(fromSeat)} → ${getSeatLabel(toSeat)} 이번만 이동 저장실패`
        : `${getSeatLabel(fromSeat)} → ${getSeatLabel(toSeat)} 영구 변경 저장실패`;

    clearLongPressTimer();
    setMoveModal(null);
    setMoveSourceSeatNo(null);
    setLongPressTargetSeatNo(null);

    suppressAutoRefreshUntilRef.current = Date.now() + MOVE_REFRESH_SUPPRESS_MS;

    setMoveStatusAndMessage({
      state: 'background',
      text: '',
      moveType,
      fromSeatNo,
      toSeatNo,
    });

    moveQueueRef.current.push({
      requestId,
      moveType,
      fromSeatNo,
      toSeatNo,
      successText,
      errorText,
    });

    processMoveQueue();
  };

  const openMoveModalForSeat = (targetSeatNo) => {
    if (!moveSourceSeatNo) return;
    if (Number(moveSourceSeatNo) === Number(targetSeatNo)) return;

    const fromSeat = getSeatByNo(moveSourceSeatNo);
    const toSeat = getSeatByNo(targetSeatNo);

    if (!fromSeat || !toSeat) return;

    const fromLabel = fromSeat.studentName
      ? `${getSeatLabel(fromSeat)} ${fromSeat.studentName}`
      : `${getSeatLabel(fromSeat)} 빈좌석`;

    const toLabel = toSeat.studentName
      ? `${getSeatLabel(toSeat)} ${toSeat.studentName}`
      : `${getSeatLabel(toSeat)} 빈좌석`;

    setMoveModal({
      fromSeatNo: moveSourceSeatNo,
      toSeatNo: targetSeatNo,
      fromSeat,
      toSeat,
      fromLabel,
      toLabel,
    });
  };

  const beginSeatLongPress = (seat) => {
    if (!moveSourceSeatNo) return;
    if (seat.type === 'AM' || seat.type === 'PM') return;
    if (Number(moveSourceSeatNo) === Number(seat.seatNo)) return;
    if (moveModal || savingMemo || isExiting) return;
    if (hasOpenStudentModal) return;
    if (isInitialLoading) return;

    clearLongPressTimer();
    setLongPressTargetSeatNo(seat.seatNo);

    setMoveMessage(
      `${getSeatLabel(seat)} 자리를 0.3초 동안 누르면 이동 선택창이 열립니다.`
    );

    longPressTimerRef.current = setTimeout(() => {
      openMoveModalForSeat(seat.seatNo);
      clearLongPressTimer();
    }, LONG_PRESS_MS);
  };

  const cancelSeatLongPress = () => {
    clearLongPressTimer();

    if (moveSourceSeatNo && !moveModal) {
      const sourceSeat = getSeatByNo(moveSourceSeatNo);
      if (sourceSeat) {
        setMoveMessage(
          `${getSeatLabel(sourceSeat)} ${sourceSeat.studentName || '빈좌석'} 선택됨 → 옮길 좌석을 클릭하거나 0.3초 동안 눌러주세요.`
        );
      }
    }
  };

  const openStudentActionForSeat = (seat) => {
    clearLongPressTimer();
    setMoveModal(null);
    setSelectedSeatNo(seat.seatNo);
    setStudentActionModal({
      ...seat,
    });

    if (seat.studentName || seat.grade || seat.studentId) {
      setMoveMessage(
        `${getSeatLabel(seat)} ${seat.studentName || ''} 학생 작업을 선택하세요.`
      );
    } else {
      setMoveMessage(
        `${getSeatLabel(seat)} 빈좌석입니다. 학생정보 수정으로 바로 입력할 수 있습니다.`
      );
    }
  };

  const handleSeatClick = (seat) => {
    setSelectedSeatNo(seat.seatNo);

    if (isBusy || isInitialLoading) {
      if (isBoardingSaving && boardingSaveStatus.seatNo) {
        setMoveMessage(
          `${getSeatDisplayText(boardingSaveStatus.seatNo)} 좌석 ${boardingSaveStatus.type} 저장이 끝난 뒤 다음 클릭이 가능합니다.`
        );
      }
      return;
    }

    if (hasOpenStudentModal) {
      return;
    }

    if (seat.type === 'AM' || seat.type === 'PM') {
      const type = seat.type;
      const currentSeat = getSeatByNo(seat.seatNo);

      if (!currentSeat) {
        return;
      }

      const currentValue = type === 'AM' ? currentSeat.amBoarded : currentSeat.pmBoarded;
      const nextValue = !currentValue;

      updateBoardingLocally(seat.seatNo, type, nextValue);
      processBoardingSave(seat.seatNo, type, nextValue, currentValue);

      return;
    }

    if (!moveSourceSeatNo) {
      openStudentActionForSeat(seat);
      return;
    }

    if (Number(moveSourceSeatNo) === Number(seat.seatNo)) {
      cancelMoveSelection();
      return;
    }

    openMoveModalForSeat(seat.seatNo);
  };

  const handleStudentMemoSave = async () => {
    if (!studentMemoModal) return;

    try {
      setSavingStudentMemo(true);
      setMoveMessage('학생 메모 저장중입니다...');

      await saveStudentMemoToSheet(activeBusId, normalizedUserEmail, {
        ...studentMemoModal,
      });

      setSeats((prev) =>
        prev.map((seat) =>
          Number(seat.seatNo) === Number(studentMemoModal.seatNo)
            ? {
                ...seat,
                note: studentMemoModal.note,
              }
            : seat
        )
      );

      setStudentMemoModal(null);
      setMoveMessage('학생 메모가 저장되었습니다.');
      await loadSeats(true, { force: true });
    } catch (error) {
      console.error(error);
      alert('학생 메모 저장 중 오류가 발생했습니다.');
      setMoveMessage('학생 메모 저장에 실패했습니다.');
    } finally {
      setSavingStudentMemo(false);
    }
  };

  const handleStudentInfoSave = async () => {
    if (!studentEditModal) return;

    try {
      setSavingStudentInfo(true);
      setMoveMessage('학생정보 저장중입니다...');

      const data = await saveSeatInfoToSheet(activeBusId, normalizedUserEmail, {
        ...studentEditModal,
      });

      if (Array.isArray(data.rows)) {
        applySeatRowsToState(data.rows, setSeats, setPanelData);
      } else {
        setSeats((prev) =>
          prev.map((seat) =>
            Number(seat.seatNo) === Number(studentEditModal.seatNo)
              ? {
                  ...seat,
                  studentId: studentEditModal.studentId || '',
                  phone: studentEditModal.phone || '',
                  studentName: studentEditModal.studentName || '',
                  grade: studentEditModal.grade || '',
                  color: normalizeSeatColor(studentEditModal.color || studentEditModal.stopColor),
                  stopColor: normalizeSeatColor(studentEditModal.color || studentEditModal.stopColor),
                  status: studentEditModal.status || '',
                }
              : seat
          )
        );
      }

      setStudentEditModal(null);
      setMoveMessage('학생정보가 저장되었습니다.');
    } catch (error) {
      console.error(error);

      const rollbackRows = getRowsFromError(error);
      if (rollbackRows) {
        applySeatRowsToState(rollbackRows, setSeats, setPanelData);
      } else {
        await loadSeats(true, { force: true });
      }

      alert('학생정보 저장 중 오류가 발생했습니다.');
      setMoveMessage(
        error?.message
          ? `학생정보 저장 실패: ${error.message}`
          : '학생정보 저장에 실패했습니다.'
      );
    } finally {
      setSavingStudentInfo(false);
    }
  };

  const handleNameClick = (seat) => {
    if (isBusy || isInitialLoading) {
      if (isBoardingSaving && boardingSaveStatus.seatNo) {
        setMoveMessage(
          `${getSeatDisplayText(boardingSaveStatus.seatNo)} 좌석 ${boardingSaveStatus.type} 저장이 끝난 뒤 새 작업을 시작할 수 있습니다.`
        );
      } else {
        setMoveMessage('저장 또는 초기 로딩 중에는 새 작업을 시작할 수 없습니다.');
      }
      return;
    }

    if (moveSourceSeatNo) {
      if (Number(moveSourceSeatNo) === Number(seat.seatNo)) {
        cancelMoveSelection();
        return;
      }
      openMoveModalForSeat(seat.seatNo);
      return;
    }

    openStudentActionForSeat(seat);
  };

  const isInteractiveTarget = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest(`
        [data-interactive="true"],
        textarea,
        input,
        button,
        select,
        option,
        label,
        a,
        [contenteditable="true"]
      `)
    );
  };

  const distanceBetween = (a, b) => {
    const dx = a.clientX - b.clientX;
    const dy = a.clientY - b.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const onPointerDown = (e) => {
    if (!containerRef.current) return;
    if (moveModal || isBusy || hasOpenStudentModal) return;
    if (isInitialLoading) return;
    if (isInteractiveTarget(e.target)) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (error) {}

    pointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (pointersRef.current.size === 1) {
      panRef.current.dragging = true;
      panRef.current.startX = e.clientX;
      panRef.current.startY = e.clientY;
      panRef.current.originX = transform.x;
      panRef.current.originY = transform.y;
    }

    if (pointersRef.current.size === 2) {
      clearLongPressTimer();
      const pts = Array.from(pointersRef.current.values());
      pinchRef.current.startDistance = distanceBetween(pts[0], pts[1]);
      pinchRef.current.startScale = transform.scale;
      panRef.current.dragging = false;
    }
  };

  const onPointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;

    pointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (pointersRef.current.size === 2) {
      clearLongPressTimer();
      const pts = Array.from(pointersRef.current.values());
      const newDistance = distanceBetween(pts[0], pts[1]);
      const ratio =
        pinchRef.current.startDistance > 0
          ? newDistance / pinchRef.current.startDistance
          : 1;

      const nextScale = pinchRef.current.startScale * ratio;
      setTransformSafely(nextScale, transform.x, transform.y);
      return;
    }

    if (pointersRef.current.size === 1 && panRef.current.dragging) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;

      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        clearLongPressTimer();
      }

      setTransformSafely(
        transform.scale,
        panRef.current.originX + dx,
        panRef.current.originY + dy
      );
    }
  };

  const onPointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size === 0) {
      panRef.current.dragging = false;
    }

    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      panRef.current.dragging = true;
      panRef.current.startX = remaining.clientX;
      panRef.current.startY = remaining.clientY;
      panRef.current.originX = transform.x;
      panRef.current.originY = transform.y;
    }
  };

  const handleExit = async () => {
    if (savingMemo || savingStudentMemo || savingStudentInfo) {
      setMoveMessage('저장중에는 나갈 수 없습니다. 완료 후 나가주세요.');
      return;
    }

    if (moveSourceSeatNo || moveModal) {
      setMoveMessage('좌석 이동 선택 상태를 먼저 끝내거나 취소한 뒤 나가주세요.');
      return;
    }

    if (hasOpenStudentModal) {
      setMoveMessage('학생 작업 팝업을 먼저 닫아주세요.');
      return;
    }

    try {
      setIsExiting(true);
      setMoveMessage('나가기 전 현재 변경사항을 저장중입니다...');

      await flushPendingChanges();

      await saveExitStateToSheet({
        busId: activeBusId,
        email: normalizedUserEmail,
        memo: panelData.memo || '',
        seats: seats,
        extra: {
          selectedSeatNo,
          amSummary: panelData.amSummary,
          pmSummary: panelData.pmSummary,
          transform,
          moveSaveStatus,
          exitedAt: new Date().toISOString(),
        },
      });

      setMoveMessage('현재 상태 저장이 완료되었습니다. 화면을 종료합니다.');

      if (window.history.length > 1) {
        window.history.back();
        return;
      }

      window.location.href = window.location.origin;
    } catch (error) {
      console.error(error);
      alert('나가기 저장 중 오류가 발생했습니다.');
      setMoveMessage('나가기 저장에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setIsExiting(false);
    }
  };

  const renderSaveStatusChip = () => {
    if (
      moveSaveStatus.state === 'idle' &&
      boardingSaveStatus.state === 'idle' &&
      !savingMemo &&
      !isInitialLoading &&
      !isExiting &&
      !savingStudentMemo &&
      !savingStudentInfo
    ) {
      return null;
    }

    let label = '저장중';
    let background = '#eef2ff';
    let color = '#1d4ed8';

    if (isInitialLoading) {
      label = '로딩중';
      background = '#f3f4f6';
      color = '#374151';
    } else if (boardingSaveStatus.state === 'saving') {
      label = '탑승 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (boardingSaveStatus.state === 'success') {
      label = '탑승 저장완료';
      background = '#ecfdf5';
      color = '#15803d';
    } else if (boardingSaveStatus.state === 'error') {
      label = '탑승 저장실패';
      background = '#fef2f2';
      color = '#b91c1c';
    } else if (isExiting) {
      label = '나가기 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (savingMemo) {
      label = '메모 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (savingStudentMemo) {
      label = '학생 메모 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (savingStudentInfo) {
      label = '학생정보 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (moveSaveStatus.state === 'saving') {
      label = '좌석 이동 저장중';
      background = '#eef2ff';
      color = '#1d4ed8';
    } else if (moveSaveStatus.state === 'success') {
      label = '저장완료';
      background = '#ecfdf5';
      color = '#15803d';
    } else if (moveSaveStatus.state === 'error') {
      label = '저장실패';
      background = '#fef2f2';
      color = '#b91c1c';
    } else {
      return null;
    }

    return (
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '8px 12px',
          borderRadius: '999px',
          background,
          color,
          fontWeight: 700,
          fontSize: '13px',
          border: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        {label}
      </div>
    );
  };

  const handleEmailAccessSave = async () => {
    const normalized = normalizeEmail(emailInput);

    if (!normalized) {
      alert('StaffAccess 시트에 등록된 이메일을 입력해주세요.');
      return;
    }

    persistUserEmail(normalized);
    setUserEmail(normalized);
    setAccessError('');
    setMoveMessage('사용자 권한을 다시 확인합니다...');
  };

  const handleEmailAccessReset = () => {
    persistUserEmail('');
    setUserEmail('');
    setEmailInput('');
    setAccessInfo(null);
    setAccessError('');
    setMoveMessage('사용자 이메일을 다시 입력해주세요.');
  };

  const handleBusSelect = (busId) => {
    const normalizedBusId = normalizeBusId(busId);
    setSelectedBusId(normalizedBusId);
    setAccessInfo(null);
    setAccessError('');

    if (normalizeEmail(userEmail)) {
      setMoveMessage(`${getBusTitle(normalizedBusId)} 선택됨. 저장된 이메일로 권한을 다시 확인합니다...`);
    } else {
      setMoveMessage(`${getBusTitle(normalizedBusId)} 선택됨. 이메일 확인 후 시작하세요.`);
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('bus', normalizedBusId);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleBackToBusSelector = () => {
    if (isBusy) return;

    clearLongPressTimer();
    setSelectedBusId('');
    setAccessInfo(null);
    setAccessError('');
    setMoveMessage('버스를 다시 선택하세요.');
    setMoveSourceSeatNo(null);
    setMoveModal(null);
    setLongPressTargetSeatNo(null);
    setSelectedSeatNo(null);
    setStudentActionModal(null);
    setStudentMemoModal(null);
    setStudentEditModal(null);
    setSeats(createAllSeats());
    setPanelData({
      layout: CENTER_PANEL_LAYOUT,
      memo: '',
      amSummary: '0',
      pmSummary: '0',
    });
    initialSeatsLoadedRef.current = false;

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('bus');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const shouldShowEmailPrompt =
    !shouldShowBusSelector &&
    !accessLoading &&
    (!normalizedUserEmail || Boolean(accessError));

  const isSeatMovable = (seat) =>
    Boolean(seat && (seat.studentName || seat.grade || seat.studentId));

  return (
    <div className="bus-page">
      <div className="bus-header chart-width">
        <div>
          <h1 className="bus-title">{shouldShowBusSelector ? 'Bus Selection' : busTitle}</h1>
          {accessInfo && (
            <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>
              로그인: {accessInfo.email} / 권한: {accessInfo.role}
              {!accessInfo.allBuses && accessInfo.bus ? ` / 배정 버스: ${accessInfo.bus}` : ''}
            </div>
          )}
        </div>
      </div>

      {accessError && (
        <div className="move-info-bar chart-width" style={{ background: '#fef2f2', color: '#991b1b' }}>
          {accessError}
        </div>
      )}

      {isBusLockedByAccess && !accessError && (
        <div className="move-info-bar chart-width" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
          현재 계정은 {selectedBusId} 권한이 없어 자동으로 {activeBusId} 화면으로 연결했습니다.
        </div>
      )}

      <div className="move-info-bar chart-width">
        {shouldShowBusSelector
          ? '테스트할 버스를 먼저 선택하세요.'
          : accessLoading
            ? '사용자 권한을 확인하는 중입니다...'
            : accessError
              ? accessError
              : isInitialLoading
                ? '구글시트 좌석 데이터를 불러오는 중입니다...'
                : moveMessage || '학생 이름을 누르면 학생 작업 팝업이 열립니다.'}
      </div>

      <div
        className="chart-width"
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: '8px',
        }}
      >
        <button
          type="button"
          data-interactive="true"
          onClick={resetView}
          disabled={shouldShowBusSelector || isBusy || isInitialLoading}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #bbb',
            background: shouldShowBusSelector || isBusy || isInitialLoading ? '#f3f3f3' : '#fff',
            cursor: shouldShowBusSelector || isBusy || isInitialLoading ? 'default' : 'pointer',
          }}
        >
          화면 원위치
        </button>

        <button
          type="button"
          data-interactive="true"
          onClick={cancelMoveSelection}
          disabled={isBusy || isInitialLoading || (!moveSourceSeatNo && !moveModal)}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #bbb',
            background:
              isBusy || isInitialLoading || (!moveSourceSeatNo && !moveModal)
                ? '#f3f3f3'
                : '#fff',
            cursor:
              isBusy || isInitialLoading || (!moveSourceSeatNo && !moveModal)
                ? 'default'
                : 'pointer',
          }}
        >
          이동 취소
        </button>

        <button
          type="button"
          data-interactive="true"
          onClick={handleExit}
          disabled={shouldShowBusSelector || isBusy || isInitialLoading}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #bbb',
            background: shouldShowBusSelector || isBusy || isInitialLoading ? '#f3f3f3' : '#fff',
            cursor: shouldShowBusSelector || isBusy || isInitialLoading ? 'default' : 'pointer',
          }}
        >
          나가기
        </button>

        {normalizedUserEmail && (
          <button
            type="button"
            data-interactive="true"
            onClick={handleEmailAccessReset}
            disabled={shouldShowBusSelector || isBusy || isInitialLoading}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #bbb',
              background: shouldShowBusSelector || isBusy || isInitialLoading ? '#f3f3f3' : '#fff',
              cursor: shouldShowBusSelector || isBusy || isInitialLoading ? 'default' : 'pointer',
            }}
          >
            이메일 변경
          </button>
        )}

        {!shouldShowBusSelector && (
          <button
            type="button"
            data-interactive="true"
            onClick={handleBackToBusSelector}
            disabled={isBusy || isInitialLoading}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #bbb',
              background: isBusy || isInitialLoading ? '#f3f3f3' : '#fff',
              cursor: isBusy || isInitialLoading ? 'default' : 'pointer',
            }}
          >
            버스 다시 선택
          </button>
        )}

        {moveSourceSeatNo && (
          <div style={{ fontSize: '14px' }}>
            현재 선택: <strong>{getSeatLabel(getSeatByNo(moveSourceSeatNo))}</strong>
          </div>
        )}

        {renderSaveStatusChip()}

        {isBusy && (
          <div style={{ fontSize: '13px', color: '#444' }}>
            {isBoardingSaving
              ? `${getSeatDisplayText(boardingSaveStatus.seatNo)} 좌석 ${boardingSaveStatus.type} 저장이 끝날 때까지 다음 클릭은 잠시 막힙니다.`
              : '저장 완료 전에는 화면을 닫거나 나가지 마세요.'}
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className="bus-canvas-viewport chart-width"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          touchAction: 'none',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div
          className="bus-canvas-transform"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: 'top left',
            willChange: 'transform',
          }}
        >
          <div
            className="bus-canvas"
            style={{
              width: CANVAS_WIDTH,
              height: CANVAS_HEIGHT,
              position: 'relative',
            }}
          >
            {sortedSeats.map((seat) => (
              <div
                key={seat.seatNo}
                onPointerDown={() => beginSeatLongPress(seat)}
                onPointerUp={cancelSeatLongPress}
                onPointerLeave={cancelSeatLongPress}
                onPointerCancel={cancelSeatLongPress}
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
              >
                <div style={{ pointerEvents: 'auto' }}>
                  <SeatBox
                    seat={seat}
                    layout={fullSeatLayout[seat.seatNo]}
                    moveMode={Boolean(moveSourceSeatNo)}
                    isMoveSource={Number(moveSourceSeatNo) === Number(seat.seatNo)}
                    isMoveTarget={Boolean(
                      moveSourceSeatNo && Number(moveSourceSeatNo) !== Number(seat.seatNo)
                    )}
                    onSeatClick={handleSeatClick}
                    onNameClick={handleNameClick}
                  />
                </div>
              </div>
            ))}

            <CenterPanel
              panelData={centerPanelData}
              onPanelChange={handlePanelChange}
              onSaveMemo={handleSaveMemo}
              savingMemo={savingMemo}
            />

            <div
              className="driver-label"
              style={{
                left: 525,
                top: 1000,
              }}
            >
              Driver
            </div>

            {selectedSeatNo && (
              <div className="selected-seat-badge">
                선택 좌석: {getSeatLabel(getSeatByNo(selectedSeatNo))}
              </div>
            )}

            {longPressTargetSeatNo && moveSourceSeatNo && !moveModal && (
              <div
                style={{
                  position: 'absolute',
                  right: 12,
                  top: 12,
                  zIndex: 40,
                  background: 'rgba(0,0,0,0.72)',
                  color: '#fff',
                  padding: '8px 10px',
                  borderRadius: '10px',
                  fontSize: '13px',
                }}
              >
                {getSeatLabel(getSeatByNo(longPressTargetSeatNo))} 좌석 길게 누르는 중...
              </div>
            )}
          </div>
        </div>

        {isInitialLoading && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.18)',
              zIndex: 55,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              paddingTop: '24px',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: '12px',
                padding: '12px 16px',
                boxShadow: '0 10px 24px rgba(0,0,0,0.14)',
                fontSize: '14px',
                fontWeight: 600,
              }}
            >
              로딩 중입니다. 잠시만 기다려주세요.
            </div>
          </div>
        )}

        {(isBoardingSaving || savingMemo || isExiting || savingStudentMemo || savingStudentInfo) && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.18)',
              zIndex: 55,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              paddingTop: '24px',
              pointerEvents: 'auto',
            }}
          >
            <div
              style={{
                background: '#fff',
                borderRadius: '12px',
                padding: '12px 16px',
                boxShadow: '0 10px 24px rgba(0,0,0,0.14)',
                fontSize: '14px',
                fontWeight: 600,
              }}
            >
              {isExiting
                ? '나가기 전 현재 상태 저장 중입니다. 잠시만 기다려주세요.'
                : isBoardingSaving
                  ? `${getSeatDisplayText(boardingSaveStatus.seatNo)} 좌석 ${boardingSaveStatus.type} 저장 중입니다. 저장 완료 후 다음 클릭이 가능합니다.`
                  : savingMemo
                    ? '가운데 메모 저장 중입니다. 잠시만 기다려주세요.'
                    : savingStudentMemo
                      ? '학생 메모 저장 중입니다. 잠시만 기다려주세요.'
                      : '학생정보 저장 중입니다. 잠시만 기다려주세요.'}
            </div>
          </div>
        )}

        {shouldShowBusSelector && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 58,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '920px',
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto',
                background: '#fff',
                borderRadius: '18px',
                padding: '20px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '22px',
                  fontWeight: 800,
                  marginBottom: '8px',
                }}
              >
                Bus Selection
              </div>

              <div
                style={{
                  fontSize: '14px',
                  lineHeight: 1.6,
                  marginBottom: '16px',
                  color: '#374151',
                }}
              >
                {selectorDescription}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                  gap: '12px',
                }}
              >
                {BUS_SELECTOR_OPTIONS.map((option) => (
                  <button
                    key={option.busId}
                    type="button"
                    data-interactive="true"
                    onClick={() => handleBusSelect(option.busId)}
                    style={{
                      minHeight: '108px',
                      borderRadius: '16px',
                      border: '1px solid #d1d5db',
                      background: '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                    }}
                  >
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '12px',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '18px',
                        fontWeight: 800,
                      }}
                    >
                      {option.shortLabel}
                    </div>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 700,
                        color: '#111827',
                        textAlign: 'center',
                      }}
                    >
                      {option.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {shouldShowEmailPrompt && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 59,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '420px',
                background: '#fff',
                borderRadius: '14px',
                padding: '18px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '10px',
                }}
              >
                사용자 이메일 확인
              </div>

              <div
                style={{
                  fontSize: '14px',
                  lineHeight: 1.6,
                  marginBottom: '12px',
                  color: '#374151',
                  whiteSpace: 'pre-line',
                }}
              >
                {accessError
                  ? `등록되지 않았거나 잘못 입력된 이메일입니다. 이메일을 바로 수정해서 다시 시도하세요.\n${accessError}`
                  : 'StaffAccess 시트에 등록된 학교 이메일을 입력하세요. 입력한 이메일은 이 브라우저에 저장되어 다음부터 자동으로 사용됩니다.'}
              </div>

              <input
                data-interactive="true"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="예: heungsang.lee@seoulforeign.org"
                style={{
                  width: '100%',
                  height: '52px',
                  fontSize: '16px',
                  padding: '0 14px',
                  borderRadius: '10px',
                  border: '1px solid #bbb',
                  boxSizing: 'border-box',
                  marginBottom: '14px',
                }}
              />

              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  data-interactive="true"
                  onClick={handleEmailAccessSave}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  이메일 저장 후 시작
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={handleBackToBusSelector}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#f7f7f7',
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  버스 다시 선택
                </button>
              </div>
            </div>
          </div>
        )}

        {moveModal && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 60,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '360px',
                background: '#fff',
                borderRadius: '14px',
                padding: '18px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '17px',
                  fontWeight: 700,
                  marginBottom: '10px',
                }}
              >
                좌석 이동 선택
              </div>

              <div
                style={{
                  fontSize: '14px',
                  lineHeight: 1.5,
                  marginBottom: '16px',
                  whiteSpace: 'pre-line',
                }}
              >
                {`${moveModal.fromLabel} 학생 정보를\n${moveModal.toLabel} 자리로 이동할까요?`}
              </div>

              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  data-interactive="true"
                  onClick={() => commitMove('temp')}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  이번만 이동
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={() => commitMove('permanent')}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  영구 변경
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={() => setMoveModal(null)}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#f7f7f7',
                    cursor: 'pointer',
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          </div>
        )}

        {studentActionModal && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 61,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '380px',
                background: '#fff',
                borderRadius: '14px',
                padding: '18px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '14px',
                }}
              >
                학생 작업
              </div>

              <div
                style={{
                  fontSize: '14px',
                  lineHeight: 1.6,
                  marginBottom: '16px',
                  background: '#f8fafc',
                  border: '1px solid #e5e7eb',
                  borderRadius: '10px',
                  padding: '12px',
                }}
              >
                <div>
                  <strong>좌석번호:</strong> {getSeatLabel(studentActionModal)}
                </div>
                <div>
                  <strong>학생 이름:</strong> {studentActionModal.studentName || '-'}
                </div>
                <div>
                  <strong>학년:</strong> {studentActionModal.grade || '-'}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  data-interactive="true"
                  disabled={!isSeatMovable(studentActionModal)}
                  onClick={() => {
                    if (!isSeatMovable(studentActionModal)) return;
                    setMoveSourceSeatNo(studentActionModal.seatNo);
                    setSelectedSeatNo(studentActionModal.seatNo);
                    setStudentActionModal(null);
                    setMoveMessage(
                      `${getSeatLabel(studentActionModal)} ${studentActionModal.studentName || '빈좌석'} 선택됨 → 옮길 좌석을 클릭하거나 0.3초 동안 눌러주세요.`
                    );
                  }}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: !isSeatMovable(studentActionModal) ? '#f3f3f3' : '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: !isSeatMovable(studentActionModal) ? 'default' : 'pointer',
                  }}
                >
                  이동
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={() => {
                    setStudentMemoModal({
                      ...studentActionModal,
                      note: studentActionModal.note || '',
                    });
                    setStudentActionModal(null);
                  }}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  학생 메모
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={() => {
                    setStudentEditModal({
                      ...studentActionModal,
                      studentId: studentActionModal.studentId || '',
                      phone: studentActionModal.phone || '',
                      studentName: studentActionModal.studentName || '',
                      grade: studentActionModal.grade || '',
                      color: normalizeSeatColor(studentActionModal.color || studentActionModal.stopColor),
                      stopColor: normalizeSeatColor(studentActionModal.color || studentActionModal.stopColor),
                    });
                    setStudentActionModal(null);
                  }}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  학생정보 수정
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  onClick={closeStudentActionModal}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#f7f7f7',
                    fontSize: '16px',
                    cursor: 'pointer',
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          </div>
        )}

        {studentMemoModal && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 62,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '420px',
                background: '#fff',
                borderRadius: '14px',
                padding: '18px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '10px',
                }}
              >
                학생 메모
              </div>

              <div
                style={{
                  fontSize: '14px',
                  marginBottom: '10px',
                }}
              >
                {getSeatLabel(studentMemoModal)} / {studentMemoModal.studentName || '이름 없음'}
              </div>

              <textarea
                data-interactive="true"
                value={studentMemoModal.note || ''}
                onChange={(e) =>
                  setStudentMemoModal((prev) => ({
                    ...prev,
                    note: e.target.value,
                  }))
                }
                placeholder="학생 메모를 입력하세요"
                style={{
                  width: '100%',
                  minHeight: '180px',
                  resize: 'vertical',
                  fontSize: '16px',
                  lineHeight: 1.5,
                  padding: '14px',
                  borderRadius: '10px',
                  border: '1px solid #bbb',
                  boxSizing: 'border-box',
                  marginBottom: '14px',
                }}
              />

              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  data-interactive="true"
                  disabled={savingStudentMemo}
                  onClick={handleStudentMemoSave}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: savingStudentMemo ? 'default' : 'pointer',
                  }}
                >
                  저장
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  disabled={savingStudentMemo}
                  onClick={closeStudentMemoModal}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#f7f7f7',
                    fontSize: '16px',
                    cursor: savingStudentMemo ? 'default' : 'pointer',
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          </div>
        )}

        {studentEditModal && (
          <div
            data-interactive="true"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              zIndex: 63,
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '420px',
                background: '#fff',
                borderRadius: '14px',
                padding: '18px',
                boxSizing: 'border-box',
                boxShadow: '0 10px 28px rgba(0,0,0,0.18)',
              }}
            >
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '12px',
                }}
              >
                학생정보 수정
              </div>

              <div
                style={{
                  fontSize: '14px',
                  marginBottom: '12px',
                }}
              >
                좌석번호: {getSeatLabel(studentEditModal)}
              </div>

              <div style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '6px',
                  }}
                >
                  학번
                </div>
                <input
                  data-interactive="true"
                  type="text"
                  value={studentEditModal.studentId || ''}
                  onChange={(e) =>
                    setStudentEditModal((prev) => ({
                      ...prev,
                      studentId: e.target.value,
                    }))
                  }
                  style={{
                    width: '100%',
                    height: '52px',
                    fontSize: '18px',
                    padding: '0 14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '6px',
                  }}
                >
                  전화번호
                </div>
                <input
                  data-interactive="true"
                  type="tel"
                  value={studentEditModal.phone || ''}
                  onChange={(e) =>
                    setStudentEditModal((prev) => ({
                      ...prev,
                      phone: e.target.value,
                    }))
                  }
                  placeholder="예: 01012345678"
                  style={{
                    width: '100%',
                    height: '52px',
                    fontSize: '18px',
                    padding: '0 14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '6px',
                  }}
                >
                  이름
                </div>
                <input
                  data-interactive="true"
                  type="text"
                  value={studentEditModal.studentName || ''}
                  onChange={(e) =>
                    setStudentEditModal((prev) => ({
                      ...prev,
                      studentName: e.target.value,
                    }))
                  }
                  style={{
                    width: '100%',
                    height: '52px',
                    fontSize: '18px',
                    padding: '0 14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '12px' }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '6px',
                  }}
                >
                  학년
                </div>
                <input
                  data-interactive="true"
                  type="text"
                  value={studentEditModal.grade || ''}
                  onChange={(e) =>
                    setStudentEditModal((prev) => ({
                      ...prev,
                      grade: e.target.value,
                    }))
                  }
                  style={{
                    width: '100%',
                    height: '52px',
                    fontSize: '18px',
                    padding: '0 14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '8px',
                  }}
                >
                  색상 선택
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                    gap: '8px',
                  }}
                >
                  {COLOR_OPTIONS.map((option) => {
                    const isSelected = normalizeSeatColor(studentEditModal.color) === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        data-interactive="true"
                        title={option.label}
                        onClick={() =>
                          setStudentEditModal((prev) => ({
                            ...prev,
                            color: option.value,
                            stopColor: option.value,
                          }))
                        }
                        style={{
                          height: '42px',
                          borderRadius: '10px',
                          border: isSelected ? '3px solid #111827' : '1px solid #bbb',
                          background: option.value,
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  data-interactive="true"
                  disabled={savingStudentInfo || !normalizePhoneNumber(studentEditModal.phone)}
                  onClick={() =>
                    openSmsApp(
                      studentEditModal.phone,
                      buildStudentBoardingSmsMessage(studentEditModal)
                    )
                  }
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #16a34a',
                    background:
                      savingStudentInfo || !normalizePhoneNumber(studentEditModal.phone)
                        ? '#f3f3f3'
                        : '#ecfdf5',
                    color:
                      savingStudentInfo || !normalizePhoneNumber(studentEditModal.phone)
                        ? '#6b7280'
                        : '#166534',
                    fontWeight: 700,
                    fontSize: '16px',
                    cursor:
                      savingStudentInfo || !normalizePhoneNumber(studentEditModal.phone)
                        ? 'default'
                        : 'pointer',
                  }}
                >
                  문자 보내기
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  disabled={savingStudentInfo}
                  onClick={handleStudentInfoSave}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#fff',
                    fontWeight: 600,
                    fontSize: '16px',
                    cursor: savingStudentInfo ? 'default' : 'pointer',
                  }}
                >
                  저장
                </button>

                <button
                  type="button"
                  data-interactive="true"
                  disabled={savingStudentInfo}
                  onClick={closeStudentEditModal}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    border: '1px solid #bbb',
                    background: '#f7f7f7',
                    fontSize: '16px',
                    cursor: savingStudentInfo ? 'default' : 'pointer',
                  }}
                >
                  취소
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default BusSeatingPage;
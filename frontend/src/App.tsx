/* cspell:disable */
import { useState, useEffect, useCallback, useRef } from 'react';
import AdminPanel from './AdminPanel';
import { type SavedPartTiming } from './MeetingPartTimer';
import L from 'leaflet';

type Tab = 'inicio' | 'campo' | 'escalas' | 'territorios' | 'relatorios';
type ScheduleSubTab = 'meio_de_semana' | 'fim_de_semana' | 'servico' | 'historico';

interface DrawnArea {
  id: string;
  label: string;
  points?: [number, number][];
  bounds?: [[number, number], [number, number]];
  months?: number;
}

interface FieldNoteItem {
  id: string;
  memberId?: string;
  type: 'revisita' | 'estudante';
  personName: string;
  place: string;
  topicDiscussed: string;
  stoppedAt: string;
  updatedAt: string;
}

interface TimeSession {
  id: string;
  memberId?: string;
  date: string;
  durationSec: number;
  revisitas: number;
  estudos: number;
  synced?: boolean;
}

interface MonthlyReportItem {
  id: string;
  memberId: string;
  monthYear: string;
  totalHours: number;
  revisitas: number;
  estudos: number;
  observacoes?: string;
  status: string;
}

interface MonthlyAttendanceRecord {
  id: string;
  monthLabel: string;
  midweekMeetingsCount: number;
  midweekTotal: number;
  weekendMeetingsCount: number;
  weekendTotal: number;
}

interface AssignmentItem {
  id: string;
  cargo: string;
  data: string;
  local: string;
  status: string;
  memberId: string;
  member?: {
    id: string;
    name: string;
  };
}

interface MidweekPart {
  section: string;
  title: string;
  description?: string;
  assignee: string;
  assistant?: string;
}

interface MidweekMeetingItem {
  id: string;
  weekLabel: string;
  chairman: string;
  openingPrayer: string;
  closingPrayer: string;
  partsJson: string;
}

interface PersonPartHistoryItem {
  id?: string;
  weekLabel: string;
  meetingDate: string;
  section: string;
  partTitle: string;
  roleType: 'Publicador' | 'Ajudante';
  partner?: string;
}

interface ManualPartHistoryRecord {
  id: string;
  personName: string;
  dateStr: string;
  partTitle: string;
  roleType: 'Publicador' | 'Ajudante';
  partner?: string | null;
}

interface WeekendScheduleData {
  weekKey: string;
  meetingDate: string;
  chairman: string;
  publicTalkTitle: string;
  publicTalkSpeaker: string;
  publicTalkOrigin: string;
  watchtowerSongStart: string;
  watchtowerTitle: string;
  watchtowerReader: string;
  watchtowerSongEnd: string;
  awaySpeaker: string;
  awayLocation: string;
  awayDateTime: string;
  awayTalkTitle: string;
  audioPerson: string;
  mics: Array<{ name: string; role: string }>;
  attendants: Array<{ name: string; role: string }>;
}

interface CleaningScheduleItem {
  id: string;
  weekLabel: string;
  groupName: string;
  notes?: string | null;
}

interface CampoGrupoItem {
  id: string;
  nome: string;
  descricao?: string;
  servicoId?: string;
}

interface ServicoItem {
  id: string;
  nome: string;
  descricao?: string;
  gruposSaidaCampo?: CampoGrupoItem[];
}

interface MemberProfile {
  id: string;
  name: string;
  phone: string;
  pin: string;
  role: string;
  monthlyGoal: number;
  yearlyGoal?: number;
  canUseTimer?: boolean;
  canViewAllHours?: boolean;
  canAssignParts?: boolean;
  assignedElderId?: string | null;
  serviceGroup: string;
  timeLogs?: TimeSession[];
  monthlyReports?: MonthlyReportItem[];
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const MES_ATUAL = '2026-12';
const DIAS_MES = 31;
const CENTRO_HORTO: [number, number] = [-9.9508, -67.8248];
const TIMINGS_STORAGE_KEY = '@horto:meeting_part_timings';

function formatTimerClock(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mins}:${secs}` : `${mins}:${secs}`;
}

const MEMBRO_FALLBACK_PADRAO: MemberProfile = {
  id: 'local-default-member',
  name: 'Administrador',
  phone: '',
  pin: '',
  role: 'DESENVOLVEDOR+PIONEIRO_REGULAR',
  monthlyGoal: 50,
  yearlyGoal: 600,
  canUseTimer: true,
  canViewAllHours: true,
  canAssignParts: true,
  serviceGroup: 'Sem grupo',
  timeLogs: [],
  monthlyReports: [],
};

const SERVICOS_PADRAO: ServicoItem[] = [];
const PROGRAMACAO_FIM_DE_SEMANA_PADRAO: Record<string, WeekendScheduleData> = {};
const HORAS_BASE_POR_DIA: Record<number, number> = {};

const MESES_PT_MAP: Record<string, number> = {
  jan: 0,
  janeiro: 0,
  fev: 1,
  fevereiro: 1,
  mar: 2,
  marco: 2,
  março: 2,
  abr: 3,
  abril: 3,
  mai: 4,
  maio: 4,
  jun: 5,
  junho: 5,
  jul: 6,
  julho: 6,
  ago: 7,
  agosto: 7,
  set: 8,
  setembro: 8,
  out: 9,
  outubro: 9,
  nov: 10,
  novembro: 10,
  dez: 11,
  dezembro: 11,
};

function findCurrentWeekIndex(meetings: MidweekMeetingItem[], referenceDate = new Date()): number {
  if (meetings.length === 0) return 0;

  const todayMs = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  ).getTime();

  const parseWeekRange = (label: string): { start: number; end: number } | null => {
    const clean = label
      .toLowerCase()
      .replace(/\./g, '')
      .replace(/[—–]/g, '-');

    const yearMatches = clean.match(/\b(20\d{2})\b/g);
    const defaultYear = yearMatches ? Number(yearMatches[yearMatches.length - 1]) : referenceDate.getFullYear();
    const firstYear = yearMatches ? Number(yearMatches[0]) : defaultYear;

    const crossMonth = clean.match(
      /(\d{1,2})\s+de\s+([a-zç]+)(?:\s+de\s+(20\d{2}))?\s*-\s*(\d{1,2})\s+de\s+([a-zç]+)(?:\s+de\s+(20\d{2}))?/
    );
    if (crossMonth) {
      const d1 = Number(crossMonth[1]);
      const m1 = MESES_PT_MAP[crossMonth[2]];
      const y1 = crossMonth[3] ? Number(crossMonth[3]) : firstYear;
      const d2 = Number(crossMonth[4]);
      const m2 = MESES_PT_MAP[crossMonth[5]];
      const y2 = crossMonth[6] ? Number(crossMonth[6]) : defaultYear;
      if (m1 !== undefined && m2 !== undefined) {
        return {
          start: new Date(y1, m1, d1, 0, 0, 0).getTime(),
          end: new Date(y2, m2, d2, 23, 59, 59).getTime(),
        };
      }
    }

    const sameMonth = clean.match(/(\d{1,2})\s*-\s*(\d{1,2})\s+de\s+([a-zç]+)/);
    if (sameMonth) {
      const d1 = Number(sameMonth[1]);
      const d2 = Number(sameMonth[2]);
      const m = MESES_PT_MAP[sameMonth[3]];
      if (m !== undefined) {
        return {
          start: new Date(defaultYear, m, d1, 0, 0, 0).getTime(),
          end: new Date(defaultYear, m, d2, 23, 59, 59).getTime(),
        };
      }
    }

    return null;
  };

  for (let i = 0; i < meetings.length; i++) {
    const range = parseWeekRange(meetings[i].weekLabel);
    if (range && todayMs >= range.start && todayMs <= range.end) {
      return i;
    }
  }

  let bestIdx = 0;
  let smallestDiff = Number.POSITIVE_INFINITY;
  for (let i = 0; i < meetings.length; i++) {
    const range = parseWeekRange(meetings[i].weekLabel);
    if (range) {
      const diff = Math.abs(todayMs - range.start);
      if (diff < smallestDiff) {
        smallestDiff = diff;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

function normalizeWeekKey(label: string): string {
  const nums = label.match(/\d+/g);
  if (nums && nums.length >= 2) {
    return `${nums[0]}-${nums[1]}`;
  }
  return label.trim().toLowerCase() || 'semana-atual';
}

function formatWeekTwoLines(label: string): { top: string; bottom?: string } {
  const idx = label.indexOf(' de 202');
  if (idx > 0) {
    return {
      top: label.slice(0, idx).trim(),
      bottom: label.slice(idx).trim(),
    };
  }
  return { top: label };
}

function formatNoteDate(rawDate?: string): string {
  if (!rawDate) {
    return new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }
  const parsed = new Date(rawDate);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }
  return rawDate;
}

function roleTokens(role?: string | null): string[] {
  return (role || '')
    .toUpperCase()
    .split('+')
    .map((t) => t.trim())
    .filter(Boolean);
}

function splitRole(role?: string | null): { designation: string; modality: string } {
  const tokens = roleTokens(role);
  const designation = tokens.includes('DESENVOLVEDOR')
    ? 'DESENVOLVEDOR'
    : tokens.includes('ADMIN')
    ? 'ADMIN'
    : tokens.includes('ANCIAO')
    ? 'ANCIAO'
    : tokens.includes('SERVO') || tokens.includes('SERVO_MINISTERIAL')
    ? 'SERVO'
    : 'NENHUMA';

  const modality = tokens.includes('PIONEIRO_ESPECIAL')
    ? 'PIONEIRO_ESPECIAL'
    : tokens.includes('PIONEIRO_REGULAR')
    ? 'PIONEIRO_REGULAR'
    : tokens.includes('PIONEIRO_AUXILIAR')
    ? 'PIONEIRO_AUXILIAR'
    : 'PUBLICADOR';

  return { designation, modality };
}

function combineRole(designation: string, modality: string): string {
  const d = designation.toUpperCase();
  const m = modality.toUpperCase();
  if (!d || d === 'NENHUMA' || d === 'PUBLICADOR') {
    return m || 'PUBLICADOR';
  }
  if (!m || m === 'PUBLICADOR') {
    return d;
  }
  return `${d}+${m}`;
}

function formatRoleLabel(role?: string | null): string {
  const { designation, modality } = splitRole(role);
  const mapDesig: Record<string, string> = {
    ANCIAO: 'Ancião',
    SERVO: 'Servo Ministerial',
    DESENVOLVEDOR: 'Desenvolvedor',
    ADMIN: 'Admin',
  };
  const mapMod: Record<string, string> = {
    PUBLICADOR: 'Publicador',
    PIONEIRO_AUXILIAR: 'Pioneiro Auxiliar',
    PIONEIRO_REGULAR: 'Pioneiro Regular',
    PIONEIRO_ESPECIAL: 'Pioneiro Especial',
  };

  const parts: string[] = [];
  if (mapDesig[designation]) parts.push(mapDesig[designation]);
  if (modality !== 'PUBLICADOR' || parts.length === 0) {
    parts.push(mapMod[modality] || 'Publicador');
  }
  return parts.join(' • ');
}

function isDev(user: MemberProfile | null) {
  if (!user) return false;
  return roleTokens(user.role).includes('DESENVOLVEDOR');
}

function isElderOrDev(user: MemberProfile | null) {
  if (!user) return false;
  const tokens = roleTokens(user.role);
  return tokens.includes('ANCIAO') || tokens.includes('DESENVOLVEDOR') || tokens.includes('ADMIN');
}

function canAccessTerritories(user: MemberProfile | null) {
  if (!user) return false;
  const tokens = roleTokens(user.role);
  return (
    tokens.includes('ANCIAO') ||
    tokens.includes('SERVO') ||
    tokens.includes('SERVO_MINISTERIAL') ||
    tokens.includes('DESENVOLVEDOR') ||
    tokens.includes('ADMIN')
  );
}

function isPioneer(user: MemberProfile | null) {
  if (!user) return false;
  const tokens = roleTokens(user.role);
  return (
    isElderOrDev(user) ||
    tokens.includes('PIONEIRO_ESPECIAL') ||
    tokens.includes('PIONEIRO_REGULAR') ||
    tokens.includes('PIONEIRO_AUXILIAR') ||
    (user.monthlyGoal || 0) > 0
  );
}

function canMemberUseTimer(user: MemberProfile | null) {
  if (!user || !isPioneer(user)) return false;
  return isElderOrDev(user) || user.canUseTimer === true;
}

function parseParts(partsJson: string): MidweekPart[] {
  try {
    const parsed = JSON.parse(partsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildPeoplePartsHistory(meetings: MidweekMeetingItem[]): Record<string, PersonPartHistoryItem[]> {
  const map: Record<string, PersonPartHistoryItem[]> = {};

  const addEntry = (rawName: string | undefined, entry: PersonPartHistoryItem) => {
    const clean = (rawName || '').trim();
    if (!clean) return;
    if (!map[clean]) map[clean] = [];
    map[clean].push(entry);
  };

  meetings.forEach((m) => {
    const partes = parseParts(m.partsJson);
    const cab = partes.find((p) => p.section === 'Cabecalho');
    const meetingDate = cab?.title ? cab.title.split(' • ')[0].trim() : m.weekLabel;

    addEntry(m.chairman, {
      weekLabel: m.weekLabel,
      meetingDate,
      section: 'Presidência',
      partTitle: 'Presidente da Reunião',
      roleType: 'Publicador',
    });

    addEntry(m.openingPrayer, {
      weekLabel: m.weekLabel,
      meetingDate,
      section: 'Oração',
      partTitle: 'Oração Inicial',
      roleType: 'Publicador',
    });

    addEntry(m.closingPrayer, {
      weekLabel: m.weekLabel,
      meetingDate,
      section: 'Oração',
      partTitle: 'Oração Final',
      roleType: 'Publicador',
    });

    partes.forEach((p) => {
      if (p.section === 'Cabecalho') return;
      if (p.section === 'ÁUDIO/VÍDEO & INDICADORES') return;

      const titular = (p.assignee || '').trim();
      const ajudante = (p.assistant || '').trim();

      if (titular) {
        addEntry(titular, {
          weekLabel: m.weekLabel,
          meetingDate,
          section: p.section,
          partTitle: p.title,
          roleType: 'Publicador',
          partner: ajudante || undefined,
        });
      }

      if (ajudante) {
        addEntry(ajudante, {
          weekLabel: m.weekLabel,
          meetingDate,
          section: p.section,
          partTitle: p.title,
          roleType: 'Ajudante',
          partner: titular || undefined,
        });
      }
    });
  });

  return map;
}

function lerCronometroDoUtilizador(userId: string) {
  const savedTimer = localStorage.getItem(`@horto:timer_${userId}`);
  if (savedTimer) {
    try {
      const { running, startTimestamp, accumulated } = JSON.parse(savedTimer);
      if (running && startTimestamp) {
        const now = Math.floor(Date.now() / 1000);
        return { running: true, seconds: accumulated + (now - startTimestamp) };
      }
      return { running: false, seconds: accumulated || 0 };
    } catch {
      return { running: false, seconds: 0 };
    }
  }
  return { running: false, seconds: 0 };
}

function corPorMeses(meses: number): { hex: string; badgeBg: string } {
  if (meses >= 3) return { hex: '#ef4444', badgeBg: '#b91c1c' };
  if (meses === 2) return { hex: '#eab308', badgeBg: '#a16207' };
  if (meses === 1) return { hex: '#22c55e', badgeBg: '#15803d' };
  return { hex: '#64748b', badgeBg: '#475569' };
}

function getAreaCenter(area: DrawnArea): [number, number] | null {
  if (area.points && area.points.length > 0) {
    const somaLat = area.points.reduce((acc, p) => acc + p[0], 0);
    const somaLng = area.points.reduce((acc, p) => acc + p[1], 0);
    return [somaLat / area.points.length, somaLng / area.points.length];
  }
  if (area.bounds && area.bounds.length === 2) {
    return [
      (area.bounds[0][0] + area.bounds[1][0]) / 2,
      (area.bounds[0][1] + area.bounds[1][1]) / 2,
    ];
  }
  return null;
}

function deduplicarAreas(lista: DrawnArea[]): DrawnArea[] {
  const vistosIds = new Set<string>();
  const vistosNomes = new Set<string>();
  return lista.filter((item) => {
    if (vistosIds.has(item.id)) return false;
    const chaveNome = item.label.trim().toLowerCase();
    if (chaveNome && vistosNomes.has(chaveNome)) return false;
    vistosIds.add(item.id);
    if (chaveNome) vistosNomes.add(chaveNome);
    return true;
  });
}

function TerritoryMap({
  areasDesenhadas,
  areasSelecionadasMouse,
  activeAreaId,
  modoDesenhoMouse,
  draftPoints,
  focoCoords,
  onAddCornerPoint,
}: {
  areasDesenhadas: DrawnArea[];
  areasSelecionadasMouse: string[];
  activeAreaId: string | null;
  modoDesenhoMouse: boolean;
  draftPoints: [number, number][];
  focoCoords: [number, number] | null;
  onAddCornerPoint: (pt: [number, number]) => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: CENTRO_HORTO,
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layersRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    map.getContainer().style.cursor = modoDesenhoMouse ? 'crosshair' : '';

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!modoDesenhoMouse) return;
      onAddCornerPoint([e.latlng.lat, e.latlng.lng]);
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [modoDesenhoMouse, onAddCornerPoint]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = layersRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    areasDesenhadas.forEach((area) => {
      const mesesArea = area.months ?? 1;
      const selecionadaParaTrabalhar = areasSelecionadasMouse.includes(area.id);
      const isFocada = activeAreaId === area.id;
      const { hex: corTempo, badgeBg } = corPorMeses(mesesArea);

      const opts: L.PathOptions = {
        color: isFocada ? '#38bdf8' : selecionadaParaTrabalhar ? '#ffffff' : corTempo,
        weight: isFocada ? 4 : selecionadaParaTrabalhar || mesesArea >= 3 ? 3 : 2,
        fillColor: corTempo,
        fillOpacity: mesesArea > 0 ? 0.32 : 0.22,
        interactive: false,
      };

      if (area.points && area.points.length >= 3) {
        L.polygon(area.points, opts).addTo(layerGroup);
      } else if (area.bounds) {
        L.rectangle(area.bounds, opts).addTo(layerGroup);
      }

      const centro = getAreaCenter(area);
      if (centro) {
        const areaLabel = L.divIcon({
          className: 'custom-drawn-label',
          html: `<div style="
            color: #ffffff;
            background: ${isFocada ? '#0284c7' : badgeBg};
            border: 1.5px solid #ffffff;
            padding: 2px 7px;
            border-radius: 9999px;
            font-weight: 800;
            font-size: 10px;
            white-space: nowrap;
            pointer-events: none;
            box-shadow: 0 2px 5px rgba(0,0,0,0.45);
          ">${area.label}${mesesArea > 0 ? ` • ${mesesArea}m` : ''}${selecionadaParaTrabalhar ? ' ✓' : ''}</div>`,
          iconSize: [92, 20],
          iconAnchor: [46, 10],
        });

        L.marker(centro, { icon: areaLabel, interactive: false }).addTo(layerGroup);
      }
    });

    if (draftPoints.length > 0) {
      L.polyline(draftPoints, {
        color: '#38bdf8',
        weight: 2.5,
        dashArray: '4 4',
        interactive: false,
      }).addTo(layerGroup);

      draftPoints.forEach((pt, idx) => {
        L.circleMarker(pt, {
          radius: 5,
          color: '#ffffff',
          fillColor: idx === 0 ? '#22c55e' : '#0284c7',
          fillOpacity: 1,
          weight: 2,
          interactive: false,
        }).addTo(layerGroup);
      });
    }
  }, [areasDesenhadas, areasSelecionadasMouse, activeAreaId, draftPoints]);

  useEffect(() => {
    if (mapInstanceRef.current && focoCoords) {
      mapInstanceRef.current.flyTo(focoCoords, 16, { duration: 0.7 });
    }
  }, [focoCoords]);

  const dicaRodape = modoDesenhoMouse
    ? `Toque nas 4 esquinas da quadra (${draftPoints.length}/4)`
    : 'Use 🎨 Cor na lista p/ escolher cor';

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[#2F4231] shadow-lg">
      <div ref={mapContainerRef} className="w-full h-64 z-0" />
      <div className="bg-[#152017] px-3 py-2 flex justify-between items-center text-[11px] border-t border-[#2F4231]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span> 1m Verde
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block"></span> 2m Amarelo
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span> 3m Vermelho
          </span>
        </div>
        <span className="text-[#8FA38B] font-semibold">{dicaRodape}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const membersRef = useRef<MemberProfile[]>([]);
  const [currentUser, setCurrentUser] = useState<MemberProfile | null>(null);
  const [manualLogout, setManualLogout] = useState(false);

  const [escalas, setEscalas] = useState<AssignmentItem[]>([]);
  const [midweekMeetings, setMidweekMeetings] = useState<MidweekMeetingItem[]>([]);
  const [cleaningSchedules, setCleaningSchedules] = useState<CleaningScheduleItem[]>([]);

  const [servicosList, setServicosList] = useState<ServicoItem[]>(SERVICOS_PADRAO);
  const [subAbaServico, setSubAbaServico] = useState<'servicos' | 'grupos'>('servicos');
  const [novoServicoNome, setNovoServicoNome] = useState('');
  const [novoServicoDescricao, setNovoServicoDescricao] = useState('');
  const [editingServicoId, setEditingServicoId] = useState<string | null>(null);
  const [editServicoNome, setEditServicoNome] = useState('');
  const [editServicoDescricao, setEditServicoDescricao] = useState('');
  const [novoGrupoNome, setNovoGrupoNome] = useState('');
  const [novoGrupoDescricao, setNovoGrupoDescricao] = useState('');
  const [novoGrupoServicoId, setNovoGrupoServicoId] = useState<string>('');

  const [selectedHistoryPerson, setSelectedHistoryPerson] = useState<string>('');
  const [historySearchTerm, setHistorySearchTerm] = useState<string>('');
  const [manualPartsHistory, setManualPartsHistory] = useState<ManualPartHistoryRecord[]>([]);
  const [showManualHistoryForm, setShowManualHistoryForm] = useState(false);
  const [histPersonName, setHistPersonName] = useState('');
  const [histDateStr, setHistDateStr] = useState('');
  const [histPartTitle, setHistPartTitle] = useState('');
  const [histRoleType, setHistRoleType] = useState<'Publicador' | 'Ajudante'>('Publicador');
  const [histPartner, setHistPartner] = useState('');
  const [savingManualHistory, setSavingManualHistory] = useState(false);

  const [attendanceList, setAttendanceList] = useState<MonthlyAttendanceRecord[]>([]);
  const [showAttendanceForm, setShowAttendanceForm] = useState(false);
  const [attMonthLabel, setAttMonthLabel] = useState('Dezembro de 2026');
  const [attMidweekCount, setAttMidweekCount] = useState<number>(4);
  const [attMidweekTotal, setAttMidweekTotal] = useState<string>('');
  const [attWeekendCount, setAttWeekendCount] = useState<number>(4);
  const [attWeekendTotal, setAttWeekendTotal] = useState<string>('');
  const [savingAttendance, setSavingAttendance] = useState(false);

  const [activeTab, setActiveTab] = useState<Tab>('inicio');
  const [scheduleSubTab, setScheduleSubTab] = useState<ScheduleSubTab>('meio_de_semana');
  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(0);
  const [hasManualWeekOverride, setHasManualWeekOverride] = useState<boolean>(false);
  const [showWeekModal, setShowWeekModal] = useState<boolean>(false);
  const [switchingWeek, setSwitchingWeek] = useState<boolean>(false);
  const [importingNextWeeks, setImportingNextWeeks] = useState<boolean>(false);

  const [savedPartTimings, setSavedPartTimings] = useState<SavedPartTiming[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(TIMINGS_STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [activeTimerKey, setActiveTimerKey] = useState<string | null>(null);
  const [partTimerRunning, setPartTimerRunning] = useState<boolean>(false);
  const [partTimerSeconds, setPartTimerSeconds] = useState<number>(0);

  const [importingSampleWeek, setImportingSampleWeek] = useState(false);

  const [weekendByWeek, setWeekendByWeek] = useState<Record<string, WeekendScheduleData>>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:weekend_schedules_by_week') || '{}');
    } catch {
      return {};
    }
  });
  const [showWeekendEditor, setShowWeekendEditor] = useState(false);

  const [darkMode, setDarkMode] = useState(true);
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loadingDb, setLoadingDb] = useState(true);

  const [focoMapa, setFocoMapa] = useState<[number, number] | null>(CENTRO_HORTO);

  const [modoDesenhoMouse, setModoDesenhoMouse] = useState(false);
  const [draftPoints, setDraftPoints] = useState<[number, number][]>([]);
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const [areasDesenhadas, setAreasDesenhadas] = useState<DrawnArea[]>(() => {
    try {
      const raw: DrawnArea[] = JSON.parse(localStorage.getItem('@horto:drawn_territory_areas') || '[]');
      const limpa = deduplicarAreas(raw);
      localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(limpa));
      return limpa;
    } catch {
      return [];
    }
  });
  const [areasSelecionadasMouse, setAreasSelecionadasMouse] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:drawn_selected_ids') || '[]');
    } catch {
      return [];
    }
  });

  const [showNewMemberForm, setShowNewMemberForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDesignation, setNewDesignation] = useState('NENHUMA');
  const [newModality, setNewModality] = useState('PUBLICADOR');
  const [newGoal, setNewGoal] = useState(0);
  const [newGroup, setNewGroup] = useState('');

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editMemberName, setEditMemberName] = useState('');
  const [editMemberDesignation, setEditMemberDesignation] = useState('NENHUMA');
  const [editMemberModality, setEditMemberModality] = useState('PUBLICADOR');
  const [editMemberGoal, setEditMemberGoal] = useState(0);
  const [editMemberGroup, setEditMemberGroup] = useState('');
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  const [memberToDeleteId, setMemberToDeleteId] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingMember, setDeletingMember] = useState(false);

  const [participouPregacaoPorMembro, setParticipouPregacaoPorMembro] = useState<
    Record<string, boolean>
  >(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:participou_pregacao') || '{}');
    } catch {
      return {};
    }
  });

  const [myServiceUnlockedIds, setMyServiceUnlockedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:my_service_unlocked_ids') || '[]');
    } catch {
      return [];
    }
  });
  const [diaSelecionadoCalendario, setDiaSelecionadoCalendario] = useState<number>(1);

  const [horasAjustadasPorMembro, setHorasAjustadasPorMembro] = useState<
    Record<string, Record<number, number>>
  >(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:calendar_day_overrides') || '{}');
    } catch {
      return {};
    }
  });
  const [horasDiaInput, setHorasDiaInput] = useState('');

  const [creditosPorMembro, setCreditosPorMembro] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:hour_credits_by_member') || '{}');
    } catch {
      return {};
    }
  });
  const [creditoInput, setCreditoInput] = useState('');

  const [selectedElderId, setSelectedElderId] = useState<string>(() => {
    return localStorage.getItem('@horto:selected_elder_id') || '';
  });

  const [showNewAssignmentForm, setShowNewAssignmentForm] = useState(false);
  const [novoCargo, setNovoCargo] = useState('');
  const [novoTemaDiscurso, setNovoTemaDiscurso] = useState('');
  const [novaDataEscala, setNovaDataEscala] = useState('');
  const [novoLocalEscala, setNovoLocalEscala] = useState('Salão Principal');
  const [membroDesignadoId, setMembroDesignadoId] = useState('');

  const [showNewMidweekForm, setShowNewMidweekForm] = useState(false);
  const [editingMidweekId, setEditingMidweekId] = useState<string | null>(null);
  const [mwWeekLabel, setMwWeekLabel] = useState('');
  const [mwMeetingDay, setMwMeetingDay] = useState('');
  const [mwBibleReading, setMwBibleReading] = useState('');
  const [mwOpeningSong, setMwOpeningSong] = useState('');
  const [mwClosingSong, setMwClosingSong] = useState('');
  const [mwChairman, setMwChairman] = useState('');
  const [mwOpeningPrayer, setMwOpeningPrayer] = useState('');
  const [mwClosingPrayer, setMwClosingPrayer] = useState('');

  const [showNewCleaningForm, setShowNewCleaningForm] = useState(false);
  const [cleanWeekLabel, setCleanWeekLabel] = useState('');
  const [cleanGroupName, setCleanGroupName] = useState('');
  const [cleanNotes, setCleanNotes] = useState('');

  const [observacoesRelatorio, setObservacoesRelatorio] = useState('');

  const [notesByMember, setNotesByMember] = useState<Record<string, FieldNoteItem[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:field_notes_by_member') || '{}');
    } catch {
      return {};
    }
  });
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteType, setNoteType] = useState<'revisita' | 'estudante'>('revisita');
  const [notePersonName, setNotePersonName] = useState('');
  const [notePlace, setNotePlace] = useState('');
  const [noteTopicDiscussed, setNoteTopicDiscussed] = useState('');
  const [noteStoppedAt, setNoteStoppedAt] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const elapsedSecondsRef = useRef(0);
  const [revisitas, setRevisitas] = useState(0);
  const [estudos, setEstudos] = useState(0);

  const [sessions, setSessions] = useState<TimeSession[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:offline_queue') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    elapsedSecondsRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  useEffect(() => {
    if (!partTimerRunning || !activeTimerKey) return;
    const interval = setInterval(() => {
      setPartTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [partTimerRunning, activeTimerKey]);

  const centralizarMapaNoHorto = () => {
    setFocoMapa([...CENTRO_HORTO]);
  };

  const podeVerHistoricoPartes = isElderOrDev(currentUser);
  const subAbaEscalasEfetiva: ScheduleSubTab =
    !podeVerHistoricoPartes && scheduleSubTab === 'historico'
      ? 'meio_de_semana'
      : scheduleSubTab;

  const abrirHistoricoDaPessoa = (nomePessoa: string) => {
    if (!podeVerHistoricoPartes) return;
    setSelectedHistoryPerson(nomePessoa);
    setHistorySearchTerm('');
    setActiveTab('escalas');
    setScheduleSubTab('historico');
  };

  const salvarHistoricoManualNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeFinal = (histPersonName.trim() || pessoaAtivaHistorico).trim();
    if (!nomeFinal || !histDateStr.trim()) return;

    setSavingManualHistory(true);
    try {
      const res = await fetch(`${API_URL}/parts-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personName: nomeFinal,
          dateStr: histDateStr.trim(),
          partTitle: histPartTitle.trim() || 'Designação na Reunião',
          roleType: histRoleType,
          partner: histPartner.trim() || undefined,
        }),
      });

      if (res.ok) {
        const criado: ManualPartHistoryRecord = await res.json();
        setManualPartsHistory((prev) => [criado, ...prev]);
        setSelectedHistoryPerson(nomeFinal);
        setHistDateStr('');
        setHistPartTitle('');
        setHistPartner('');
        setShowManualHistoryForm(false);
      }
    } catch {
      alert('Erro ao salvar registro de histórico no PostgreSQL.');
    } finally {
      setSavingManualHistory(false);
    }
  };

  const removerHistoricoManualDoBanco = async (id: string) => {
    try {
      const res = await fetch(`${API_URL}/parts-history/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setManualPartsHistory((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      alert('Erro ao remover registro do PostgreSQL.');
    }
  };

  const salvarAssistenciaMensalNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attMonthLabel.trim()) return;

    setSavingAttendance(true);
    try {
      const res = await fetch(`${API_URL}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthLabel: attMonthLabel.trim(),
          midweekMeetingsCount: Math.max(1, Number(attMidweekCount) || 1),
          midweekTotal: Math.max(0, Number(attMidweekTotal) || 0),
          weekendMeetingsCount: Math.max(1, Number(attWeekendCount) || 1),
          weekendTotal: Math.max(0, Number(attWeekendTotal) || 0),
        }),
      });

      if (res.ok) {
        const salvo: MonthlyAttendanceRecord = await res.json();
        setAttendanceList((prev) => {
          const existe = prev.some((item) => item.monthLabel === salvo.monthLabel);
          if (existe) {
            return prev.map((item) => (item.monthLabel === salvo.monthLabel ? salvo : item));
          }
          return [...prev, salvo];
        });
        setShowAttendanceForm(false);
        alert(`✅ Assistência de "${salvo.monthLabel}" gravada no PostgreSQL (Neon)!`);
      }
    } catch {
      alert('Erro ao salvar assistência mensal no PostgreSQL.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const preencherEdicaoAssistencia = (reg: MonthlyAttendanceRecord) => {
    setAttMonthLabel(reg.monthLabel);
    setAttMidweekCount(reg.midweekMeetingsCount);
    setAttMidweekTotal(String(reg.midweekTotal));
    setAttWeekendCount(reg.weekendMeetingsCount);
    setAttWeekendTotal(String(reg.weekendTotal));
    setShowAttendanceForm(true);
  };

  const carregarAnotacoesDoBanco = useCallback(async (memberId: string) => {
    try {
      const res = await fetch(`${API_URL}/field-notes?memberId=${encodeURIComponent(memberId)}`);
      if (!res.ok) return;
      const lista = await res.json();
      if (!Array.isArray(lista)) return;

      const normalizadas: FieldNoteItem[] = lista.map((n) => ({
        id: n.id,
        memberId: n.memberId,
        type: n.type === 'estudante' ? 'estudante' : 'revisita',
        personName: n.personName || '',
        place: n.place || '',
        topicDiscussed: n.topicDiscussed || '',
        stoppedAt: n.stoppedAt || '',
        updatedAt: formatNoteDate(n.updatedAt),
      }));

      setNotesByMember((prev) => {
        const proximo = { ...prev, [memberId]: normalizadas };
        localStorage.setItem('@horto:field_notes_by_member', JSON.stringify(proximo));
        return proximo;
      });
    } catch {
      // Offline: mantém cache local
    }
  }, []);

  const abrirNovaAnotacao = () => {
    setEditingNoteId(null);
    setNoteType('revisita');
    setNotePersonName('');
    setNotePlace('');
    setNoteTopicDiscussed('');
    setNoteStoppedAt('');
    setShowNoteForm(true);
  };

  const abrirEdicaoAnotacao = (item: FieldNoteItem) => {
    setEditingNoteId(item.id);
    setNoteType(item.type);
    setNotePersonName(item.personName);
    setNotePlace(item.place);
    setNoteTopicDiscussed(item.topicDiscussed);
    setNoteStoppedAt(item.stoppedAt);
    setShowNoteForm(true);
  };

  const salvarAnotacaoCampo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !notePersonName.trim() || !notePlace.trim()) return;

    const dataAtual = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });

    const payload = {
      memberId: currentUser.id,
      type: noteType,
      personName: notePersonName.trim(),
      place: notePlace.trim(),
      topicDiscussed: noteTopicDiscussed.trim(),
      stoppedAt: noteStoppedAt.trim(),
    };

    setSavingNote(true);
    try {
      const endpoint = editingNoteId
        ? `${API_URL}/field-notes/${editingNoteId}`
        : `${API_URL}/field-notes`;
      const method = editingNoteId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await carregarAnotacoesDoBanco(currentUser.id);
        setShowNoteForm(false);
        setEditingNoteId(null);
        return;
      }
    } catch {
      // Sem ligação: guarda localmente
    } finally {
      setSavingNote(false);
    }

    setNotesByMember((prev) => {
      const listaAtual = prev[currentUser.id] || [];
      const listaAtualizada = editingNoteId
        ? listaAtual.map((n) =>
            n.id === editingNoteId ? { ...n, ...payload, updatedAt: dataAtual } : n
          )
        : [{ id: crypto.randomUUID(), ...payload, updatedAt: dataAtual }, ...listaAtual];
      const proximoMapa = { ...prev, [currentUser.id]: listaAtualizada };
      localStorage.setItem('@horto:field_notes_by_member', JSON.stringify(proximoMapa));
      return proximoMapa;
    });

    setShowNoteForm(false);
    setEditingNoteId(null);
    setNotePersonName('');
    setNotePlace('');
    setNoteTopicDiscussed('');
    setNoteStoppedAt('');
  };

  const removerAnotacaoCampo = async (noteId: string) => {
    if (!currentUser) return;
    try {
      await fetch(`${API_URL}/field-notes/${noteId}`, { method: 'DELETE' });
    } catch {
      // Sem ligação: remove localmente
    }

    setNotesByMember((prev) => {
      const listaAtual = prev[currentUser.id] || [];
      const listaAtualizada = listaAtual.filter((n) => n.id !== noteId);
      const proximoMapa = { ...prev, [currentUser.id]: listaAtualizada };
      localStorage.setItem('@horto:field_notes_by_member', JSON.stringify(proximoMapa));
      return proximoMapa;
    });

    if (editingNoteId === noteId) {
      setShowNoteForm(false);
      setEditingNoteId(null);
    }
  };

  const alternarSelecaoAreaMouse = (areaId: string) => {
    setAreasSelecionadasMouse((prev) => {
      const existe = prev.includes(areaId);
      const atualizada = existe ? prev.filter((id) => id !== areaId) : [...prev, areaId];
      localStorage.setItem('@horto:drawn_selected_ids', JSON.stringify(atualizada));
      return atualizada;
    });
  };

  const definirMesesAreaDesenhada = useCallback((areaId: string, meses: number) => {
    setAreasDesenhadas((prev) => {
      const atualizada = prev.map((a) => {
        if (a.id !== areaId) return a;
        if (meses === 3 && (a.months || 0) < 3) {
          alert(`🚨 AVISO: A quadra "${a.label}" chegou a 3 meses (vermelho)!`);
        }
        return { ...a, months: meses };
      });
      localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(atualizada));
      return atualizada;
    });
  }, []);

  const pedirCorQuadra = useCallback(
    (areaId: string) => {
      setActiveAreaId(areaId);
      setAreasSelecionadasMouse((prev) => {
        if (prev.includes(areaId)) return prev;
        const atualizada = [...prev, areaId];
        localStorage.setItem('@horto:drawn_selected_ids', JSON.stringify(atualizada));
        return atualizada;
      });

      const alvo = areasDesenhadas.find((a) => a.id === areaId);
      if (alvo) {
        const centro = getAreaCenter(alvo);
        if (centro) setFocoMapa(centro);
      }

      const resposta = window.prompt(
        `Escolha a cor para "${alvo?.label || 'Quadra'}":\n- verde (1 mês)\n- amarelo (2 meses)\n- vermelho (3 meses)\n- livre (0 meses)`,
        'verde'
      );
      if (resposta === null) return;

      const limpa = resposta.trim().toLowerCase();
      if (limpa === 'verde' || limpa === '1' || limpa === '1m') {
        definirMesesAreaDesenhada(areaId, 1);
      } else if (limpa === 'amarelo' || limpa === '2' || limpa === '2m') {
        definirMesesAreaDesenhada(areaId, 2);
      } else if (limpa === 'vermelho' || limpa === '3' || limpa === '3m') {
        definirMesesAreaDesenhada(areaId, 3);
      } else if (limpa === 'livre' || limpa === '0' || limpa === 'sem cor') {
        definirMesesAreaDesenhada(areaId, 0);
      } else {
        alert('Use: verde, amarelo, vermelho ou livre.');
      }
    },
    [areasDesenhadas, definirMesesAreaDesenhada]
  );

  const salvarQuadraPoligono = useCallback((pts: [number, number][]) => {
    setAreasDesenhadas((prev) => {
      const semDuplicatas = deduplicarAreas(prev);
      const proximoNumero = semDuplicatas.length + 1;
      const nomePadrao = `Quadra ${proximoNumero}`;
      const labelDigitado = window.prompt('Nome ou número da quadra:', nomePadrao);
      if (labelDigitado === null) return semDuplicatas;

      const nomeFinal = labelDigitado.trim() || nomePadrao;
      const novaArea: DrawnArea = {
        id: crypto.randomUUID(),
        label: nomeFinal,
        points: pts,
        months: 1,
      };

      const atualizada = deduplicarAreas([...semDuplicatas, novaArea]);
      localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(atualizada));
      setActiveAreaId(novaArea.id);
      return atualizada;
    });
  }, []);

  const adicionarEsquinaQuadra = useCallback(
    (pt: [number, number]) => {
      setDraftPoints((prev) => {
        const proximos = [...prev, pt];
        if (proximos.length === 4) {
          setTimeout(() => {
            salvarQuadraPoligono(proximos);
            setDraftPoints([]);
          }, 0);
        }
        return proximos;
      });
    },
    [salvarQuadraPoligono]
  );

  const fecharQuadraManual = () => {
    if (draftPoints.length < 3) {
      alert('Marque pelo menos 3 esquinas da quadra.');
      return;
    }
    const pts = draftPoints;
    setDraftPoints([]);
    salvarQuadraPoligono(pts);
  };

  const limparEsquinasRascunho = () => {
    setDraftPoints([]);
  };

  const removerAreaDesenhada = (areaId: string) => {
    setAreasDesenhadas((prev) => {
      const atualizada = prev.filter((a) => a.id !== areaId);
      localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(atualizada));
      return atualizada;
    });
    setAreasSelecionadasMouse((prev) => {
      const atualizada = prev.filter((id) => id !== areaId);
      localStorage.setItem('@horto:drawn_selected_ids', JSON.stringify(atualizada));
      return atualizada;
    });
    if (activeAreaId === areaId) {
      setActiveAreaId(null);
    }
  };

  const aplicarUtilizador = useCallback(
    (u: MemberProfile | null, allList?: MemberProfile[]) => {
      setCurrentUser(u);
      setMemberToDeleteId(null);
      setDeletePassword('');
      setEditingMemberId(null);
      setHorasDiaInput('');
      setCreditoInput('');
      setShowNoteForm(false);
      setEditingNoteId(null);

      if (u) {
        setManualLogout(false);
        localStorage.setItem('@horto:current_user_id', u.id);
        void carregarAnotacoesDoBanco(u.id);

        const baseLista = allList || membersRef.current;
        const ancioes = baseLista.filter((m) => isElderOrDev(m));
        const salvoLocal = localStorage.getItem('@horto:selected_elder_id');
        setSelectedElderId(u.assignedElderId || salvoLocal || ancioes[0]?.id || '');

        if (!canMemberUseTimer(u)) {
          setIsRunning(false);
          setElapsedSeconds(0);
          return;
        }
        const estado = lerCronometroDoUtilizador(u.id);
        setIsRunning(estado.running);
        setElapsedSeconds(estado.seconds);
      } else {
        setManualLogout(true);
        setIsAdminMode(false);
        localStorage.removeItem('@horto:current_user_id');
        setIsRunning(false);
        setElapsedSeconds(0);
      }
    },
    [carregarAnotacoesDoBanco]
  );

  const sincronizarServicosDoBanco = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/servicos`);
      if (res.ok) {
        const dadosSrv: ServicoItem[] = await res.json();
        if (Array.isArray(dadosSrv)) {
          setServicosList(dadosSrv);
          setNovoGrupoServicoId((prev) =>
            dadosSrv.some((s) => s.id === prev) ? prev : dadosSrv[0]?.id || ''
          );
        }
      }
    } catch {
      // Offline: mantém estado atual
    }
  }, []);

  const carregarDadosDoBanco = useCallback(
    async (ignorarSelecaoAutomatica = false) => {
      try {
        const [
          resMembers,
          resAssignments,
          resMidweek,
          resCleaning,
          resServicos,
          resPartsHistory,
          resAttendance,
        ] = await Promise.all([
          fetch(`${API_URL}/members`).catch(() => null),
          fetch(`${API_URL}/assignments`).catch(() => null),
          fetch(`${API_URL}/midweek-meetings`).catch(() => null),
          fetch(`${API_URL}/cleaning-schedules`).catch(() => null),
          fetch(`${API_URL}/servicos`).catch(() => null),
          fetch(`${API_URL}/parts-history`).catch(() => null),
          fetch(`${API_URL}/attendance`).catch(() => null),
        ]);

        let listaMembros: MemberProfile[] = [];
        if (resMembers && resMembers.ok) {
          const dadosMembros = await resMembers.json();
          if (Array.isArray(dadosMembros)) {
            listaMembros = dadosMembros;
          }
        }

        if (resAssignments && resAssignments.ok) {
          const dadosEscalas = await resAssignments.json();
          if (Array.isArray(dadosEscalas)) setEscalas(dadosEscalas);
        }

        if (resMidweek && resMidweek.ok) {
          const dadosMidweek: MidweekMeetingItem[] = await resMidweek.json();
          if (Array.isArray(dadosMidweek)) {
            setMidweekMeetings(dadosMidweek);
            setSelectedWeekIndex((prev) =>
              hasManualWeekOverride ? prev : findCurrentWeekIndex(dadosMidweek)
            );
          }
        }

        if (resCleaning && resCleaning.ok) {
          const dadosCleaning = await resCleaning.json();
          if (Array.isArray(dadosCleaning)) setCleaningSchedules(dadosCleaning);
        }

        if (resServicos && resServicos.ok) {
          const dadosSrv: ServicoItem[] = await resServicos.json();
          if (Array.isArray(dadosSrv)) {
            setServicosList(dadosSrv);
            setNovoGrupoServicoId((prev) =>
              dadosSrv.some((s) => s.id === prev) ? prev : dadosSrv[0]?.id || ''
            );
          }
        }

        if (resPartsHistory && resPartsHistory.ok) {
          const dadosHist: ManualPartHistoryRecord[] = await resPartsHistory.json();
          if (Array.isArray(dadosHist)) setManualPartsHistory(dadosHist);
        }

        if (resAttendance && resAttendance.ok) {
          const dadosAtt: MonthlyAttendanceRecord[] = await resAttendance.json();
          if (Array.isArray(dadosAtt)) setAttendanceList(dadosAtt);
        }

        const listaFinalMembros: MemberProfile[] =
          listaMembros.length > 0 ? listaMembros : [MEMBRO_FALLBACK_PADRAO];

        setMembers(listaFinalMembros);
        setMembroDesignadoId((prev) => prev || listaFinalMembros[0]?.id || '');

        if (!ignorarSelecaoAutomatica) {
          const savedUserId = localStorage.getItem('@horto:current_user_id');
          const encontrado = savedUserId
            ? listaFinalMembros.find((m) => m.id === savedUserId) || listaFinalMembros[0]
            : listaFinalMembros[0];

          if (encontrado) {
            aplicarUtilizador(encontrado, listaFinalMembros);
          }
        }
      } catch (err) {
        console.warn('Modo Offline: a usar cache local.', err);
        if (!ignorarSelecaoAutomatica) {
          setMembers((prev) => (prev.length > 0 ? prev : [MEMBRO_FALLBACK_PADRAO]));
          aplicarUtilizador(MEMBRO_FALLBACK_PADRAO, [MEMBRO_FALLBACK_PADRAO]);
        }
      } finally {
        setLoadingDb(false);
      }
    },
    [aplicarUtilizador, hasManualWeekOverride]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void carregarDadosDoBanco(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [carregarDadosDoBanco]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!hasManualWeekOverride && midweekMeetings.length > 0) {
        const autoIdx = findCurrentWeekIndex(midweekMeetings);
        setSelectedWeekIndex((prev) => (prev === autoIdx ? prev : autoIdx));
      }
    }, 60_000);
    return () => clearInterval(interval);
  }, [hasManualWeekOverride, midweekMeetings]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void carregarDadosDoBanco(manualLogout);
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [carregarDadosDoBanco, manualLogout]);

  const toggleInlineTimer = (key: string) => {
    if (activeTimerKey === key) {
      setPartTimerRunning((prev) => !prev);
    } else {
      setActiveTimerKey(key);
      setPartTimerSeconds(0);
      setPartTimerRunning(true);
    }
  };

  const apagarTempoSalvoDaParte = (timingId: string) => {
    setSavedPartTimings((prev) => {
      const atualizada = prev.filter((t) => t.id !== timingId);
      localStorage.setItem(TIMINGS_STORAGE_KEY, JSON.stringify(atualizada));
      return atualizada;
    });
  };

  const editarPessoaDaReuniao = async (
    meeting: MidweekMeetingItem,
    campo: 'chairman' | 'openingPrayer' | 'closingPrayer' | 'part',
    partSection?: string,
    partTitle?: string,
    valorAtual = ''
  ) => {
    const novoNome = window.prompt(
      `Editar nome designado (${partTitle || campo}):`,
      valorAtual
    );
    if (novoNome === null) return;
    const limpo = novoNome.trim();

    const partesAtuais = parseParts(meeting.partsJson);
    const body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts: MidweekPart[];
    } = {
      weekLabel: meeting.weekLabel,
      chairman: meeting.chairman,
      openingPrayer: meeting.openingPrayer,
      closingPrayer: meeting.closingPrayer,
      parts: partesAtuais,
    };

    if (campo === 'chairman') body.chairman = limpo;
    else if (campo === 'openingPrayer') body.openingPrayer = limpo;
    else if (campo === 'closingPrayer') body.closingPrayer = limpo;
    else {
      body.parts = partesAtuais.map((p) =>
        p.section === partSection && p.title === partTitle
          ? { ...p, assignee: limpo }
          : p
      );
    }

    try {
      const res = await fetch(`${API_URL}/midweek-meetings/${meeting.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await carregarDadosDoBanco(true);
      }
    } catch {
      alert('Erro ao atualizar o nome no PostgreSQL.');
    }
  };

  const saveInlineTimer = async (
    meetingType: 'Meio de Semana' | 'Fim de Semana',
    partTitle: string,
    assignee: string,
    descriptionOrMinutes?: string | number
  ) => {
    const secondsToSave = partTimerSeconds;
    if (secondsToSave <= 0) {
      alert('Inicie o cronômetro antes de salvar.');
      return;
    }

    setPartTimerRunning(false);

    let targetMinutes = 10;
    if (typeof descriptionOrMinutes === 'number') {
      targetMinutes = descriptionOrMinutes;
    } else if (descriptionOrMinutes) {
      const m = descriptionOrMinutes.match(/(\d+)\s*min/i);
      if (m) targetMinutes = Number(m[1]);
    }

    const weekLabelAtual = semanaSelecionada?.weekLabel || chaveSemanaAtual;
    const nowStr = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const newRecord: SavedPartTiming = {
      id: crypto.randomUUID(),
      meetingType,
      weekLabel: weekLabelAtual,
      partTitle: partTitle.trim(),
      assignee: (assignee || '').trim() || 'Sem nome',
      targetMinutes,
      elapsedSeconds: secondsToSave,
      savedAt: nowStr,
    };

    // 1) Salva no localStorage e exibe o selo ✓ MM:SS imediatamente
    setSavedPartTimings((prev) => {
      const filtrada = prev.filter(
        (t) =>
          !(
            t.meetingType === meetingType &&
            t.weekLabel === weekLabelAtual &&
            t.partTitle.trim().toLowerCase() === partTitle.trim().toLowerCase()
          )
      );
      const updated = [newRecord, ...filtrada];
      localStorage.setItem(TIMINGS_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });

    setPartTimerSeconds(0);
    setActiveTimerKey(null);

    // 2) Salva no PostgreSQL e atualiza a aba Histórico imediatamente
    try {
      const res = await fetch(`${API_URL}/parts-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personName: newRecord.assignee,
          dateStr: `${nowStr} (${weekLabelAtual})`,
          partTitle: `${newRecord.partTitle} • Tempo: ${formatTimerClock(secondsToSave)}`,
          roleType: 'Publicador',
        }),
      });

      if (res.ok) {
        const criado: ManualPartHistoryRecord = await res.json();
        setManualPartsHistory((prev) => [criado, ...prev]);
      }
    } catch {
      // Se estiver offline ou rota indisponível, continua salvo no selo via localStorage
    }
  };

  const renderSavedBadge = (
    meetingType: 'Meio de Semana' | 'Fim de Semana',
    partTitle: string
  ) => {
    const tempoSalvo = getSavedTimingForPart(meetingType, partTitle);
    if (!tempoSalvo) return null;
    return (
      <div className="flex items-center gap-1 shrink-0">
        <span
          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
            tempoSalvo.elapsedSeconds > tempoSalvo.targetMinutes * 60
              ? 'bg-red-950/90 text-red-300 border-red-700'
              : 'bg-emerald-950/90 text-emerald-300 border-emerald-700'
          }`}
        >
          ✓ {formatTimerClock(tempoSalvo.elapsedSeconds)}
        </span>
        {podeEnviarDesignacoes && (
          <button
            type="button"
            onClick={() => apagarTempoSalvoDaParte(tempoSalvo.id)}
            className="px-1.5 py-0.5 rounded-lg bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
            title="Apagar tempo salvo"
          >
            🗑️
          </button>
        )}
      </div>
    );
  };

  const renderInlineTimerControls = (
    meetingType: 'Meio de Semana' | 'Fim de Semana',
    timerKey: string,
    partTitle: string,
    assignee: string,
    descriptionOrMinutes?: string | number
  ) => {
    if (!podeEnviarDesignacoes) return null;
    const isThisActive = activeTimerKey === timerKey;
    return (
      <div className="flex items-center gap-1 shrink-0">
        {isThisActive && (
          <span className="text-[11px] font-mono font-extrabold text-[#C89B3C] px-1">
            {formatTimerClock(partTimerSeconds)}
          </span>
        )}
        <button
          type="button"
          onClick={() => toggleInlineTimer(timerKey)}
          className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
            isThisActive && partTimerRunning
              ? 'bg-amber-600 text-white border-amber-400'
              : 'bg-[#1A261C] hover:bg-[#253526] text-[#C89B3C] border-[#2F4231]'
          }`}
          title={isThisActive && partTimerRunning ? 'Pausar' : 'Iniciar cronômetro'}
        >
          {isThisActive && partTimerRunning ? '⏸' : '▶ ⏱️'}
        </button>
        {isThisActive && partTimerSeconds > 0 && (
          <>
            <button
              type="button"
              onClick={() =>
                void saveInlineTimer(
                  meetingType,
                  partTitle,
                  assignee,
                  descriptionOrMinutes
                )
              }
              className="px-2 py-0.5 rounded-lg bg-[#C89B3C] hover:bg-[#d8ab4c] text-[#121A13] text-[10px] font-bold cursor-pointer"
              title="Salvar tempo"
            >
              ⏹ Salvar
            </button>
            <button
              type="button"
              onClick={() => {
                setPartTimerRunning(false);
                setPartTimerSeconds(0);
                setActiveTimerKey(null);
              }}
              className="px-1.5 py-0.5 rounded-lg bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
              title="Zerar cronômetro"
            >
              🗑️
            </button>
          </>
        )}
      </div>
    );
  };

  const importarSemanaAtualEzequiel = async () => {
    setImportingSampleWeek(true);
    try {
      const parts: MidweekPart[] = [
        {
          section: 'Cabecalho',
          title: 'quarta-feira, 16 de dezembro de 2026 • EZEQUIEL 5-6',
          description: 'Cântico 49: Como alegrar a Jeová',
          assignee: 'Cântico 133: Quero ser um jovem leal',
        },
        {
          section: 'TESOUROS DA PALAVRA DE DEUS',
          title: '1. Pessoas que adoram ídolos deixam Jeová muito triste',
          description: '(10 min)',
          assignee: '',
        },
        {
          section: 'TESOUROS DA PALAVRA DE DEUS',
          title: '2. Joias espirituais',
          description: '(10 min)',
          assignee: '',
        },
        {
          section: 'TESOUROS DA PALAVRA DE DEUS',
          title: '3. Leitura da Bíblia',
          description: '(4 min) Eze. 6:1-10 (th lição 5)',
          assignee: '',
        },
        {
          section: 'FAÇA SEU MELHOR NO MINISTÉRIO',
          title: '4. Iniciando conversas',
          description:
            '(3 min) TESTEMUNHO PÚBLICO. A pessoa quer discutir com você. (lmd lição 4 ponto 5)',
          assignee: '',
          assistant: '',
        },
        {
          section: 'FAÇA SEU MELHOR NO MINISTÉRIO',
          title: '5. Cultivando o interesse',
          description:
            '(4 min) DE CASA EM CASA. Ofereça uma revista que fale sobre o assunto que vocês conversaram da última vez. (lmd lição 9 ponto 4)',
          assignee: '',
          assistant: '',
        },
        {
          section: 'FAÇA SEU MELHOR NO MINISTÉRIO',
          title: '6. O que você diria?',
          description:
            '(5 min) Consideração. DE CASA EM CASA. Faça um resumo da lmd lição 1 ponto 4b. Mostre a imagem. Depois, pergunte',
          assignee: '',
        },
        {
          section: 'NOSSA VIDA CRISTÃ',
          title: 'Cântico 153: Jeová, me dá coragem',
          assignee: '',
        },
        {
          section: 'NOSSA VIDA CRISTÃ',
          title: '7. Por que não participamos de cerimônias nacionalistas?',
          description: '(15 min) Consideração.',
          assignee: '',
        },
        {
          section: 'NOSSA VIDA CRISTÃ',
          title: '8. Estudo bíblico de congregação',
          description: '(30 min) wcg cap. 21',
          assignee: '',
          assistant: '',
        },
        {
          section: 'ÁUDIO/VÍDEO & INDICADORES',
          title: 'Áudio',
          description: 'Áudio e Vídeo',
          assignee: '',
        },
        {
          section: 'ÁUDIO/VÍDEO & INDICADORES',
          title: 'Microfone Volante',
          description: 'Palco e Microfone',
          assignee: '',
        },
        {
          section: 'ÁUDIO/VÍDEO & INDICADORES',
          title: 'Microfone Volante',
          description: 'Microfone',
          assignee: '',
        },
        {
          section: 'ÁUDIO/VÍDEO & INDICADORES',
          title: 'Indicador',
          description: 'Interno',
          assignee: '',
        },
        {
          section: 'ÁUDIO/VÍDEO & INDICADORES',
          title: 'Indicador',
          description: 'Externo',
          assignee: '',
        },
      ];

      const res = await fetch(`${API_URL}/midweek-meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: '14–20 de dez. de 2026',
          chairman: '',
          openingPrayer: '',
          closingPrayer: '',
          parts,
          actorId: currentUser?.id,
        }),
      });

      if (res.ok) {
        setHasManualWeekOverride(false);
        await carregarDadosDoBanco(true);
      }
    } catch {
      alert('Erro ao importar semana no PostgreSQL.');
    } finally {
      setImportingSampleWeek(false);
    }
  };

  // Novo: puxa as próximas semanas direto do JW pelo backend
  const importarProximasSemanasJw = async () => {
    setImportingNextWeeks(true);
    const urls = [
      'https://wol.jw.org/pt/wol/meetings/r5/lp-t/2026/52',
      'https://wol.jw.org/pt/wol/meetings/r5/lp-t/2027/1',
      'https://wol.jw.org/pt/wol/meetings/r5/lp-t/2027/2',
    ];
    let importadas = 0;
    try {
      for (const url of urls) {
        const res = await fetch(`${API_URL}/midweek-meetings/import-jw`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        });
        if (res.ok) importadas += 1;
      }
      await carregarDadosDoBanco(true);
      alert(
        importadas > 0
          ? `✅ ${importadas} semana(s) seguinte(s) importada(s) do JW!`
          : 'Não foi possível importar as próximas semanas.'
      );
    } catch {
      alert('Erro ao importar próximas semanas do JW.');
    } finally {
      setImportingNextWeeks(false);
    }
  };

  const podeVerTerritorios = canAccessTerritories(currentUser);
  const abaEfetiva: Tab =
    currentUser && !podeVerTerritorios && activeTab === 'territorios' ? 'inicio' : activeTab;

  const ehAnciaoOuDev = isElderOrDev(currentUser);
  const ehPioneiro = isPioneer(currentUser);
  const ehPublicadorComum =
    !isElderOrDev(currentUser) &&
    !isPioneer(currentUser) &&
    !canAccessTerritories(currentUser);
  const participouPregacao = currentUser
    ? Boolean(participouPregacaoPorMembro[currentUser.id])
    : false;
  const podeAtivarCronometro = canMemberUseTimer(currentUser);
  const podeVerTodasHoras = Boolean(
    currentUser &&
      !ehPublicadorComum &&
      (currentUser.canViewAllHours || isElderOrDev(currentUser))
  );
  const podeEnviarDesignacoes = Boolean(
    currentUser && (currentUser.canAssignParts || isElderOrDev(currentUser))
  );
  const podeGerirPermissoes = isElderOrDev(currentUser);
  const podeVerMyService = Boolean(
    ehPioneiro &&
      currentUser &&
      (isElderOrDev(currentUser) || myServiceUnlockedIds.includes(currentUser.id))
  );

  const ancioesDisponiveis = members.filter((m) => isElderOrDev(m));

  const criarServicoConsolidado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoServicoNome.trim()) return;

    const payload = {
      nome: novoServicoNome.trim(),
      descricao: novoServicoDescricao.trim() || undefined,
    };

    try {
      const res = await fetch(`${API_URL}/servicos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const criado: ServicoItem = await res.json();
        await sincronizarServicosDoBanco();
        setNovoGrupoServicoId(criado.id);
        setNovoServicoNome('');
        setNovoServicoDescricao('');
        return;
      }
    } catch {
      // Fallback local
    }

    const novoLocal: ServicoItem = {
      id: crypto.randomUUID(),
      nome: payload.nome,
      descricao: payload.descricao,
      gruposSaidaCampo: [],
    };
    setServicosList((prev) => [...prev, novoLocal]);
    setNovoGrupoServicoId(novoLocal.id);
    setNovoServicoNome('');
    setNovoServicoDescricao('');
  };

  const iniciarEdicaoServico = (srv: ServicoItem) => {
    setEditingServicoId(srv.id);
    setEditServicoNome(srv.nome);
    setEditServicoDescricao(srv.descricao || '');
  };

  const cancelarEdicaoServico = () => {
    setEditingServicoId(null);
    setEditServicoNome('');
    setEditServicoDescricao('');
  };

  const salvarEdicaoServico = async (e: React.FormEvent, servicoId: string) => {
    e.preventDefault();
    if (!editServicoNome.trim()) return;

    const payload = {
      nome: editServicoNome.trim(),
      descricao: editServicoDescricao.trim() || undefined,
    };

    try {
      const res = await fetch(`${API_URL}/servicos/${servicoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await sincronizarServicosDoBanco();
        cancelarEdicaoServico();
        return;
      }
    } catch {
      // Fallback local
    }

    setServicosList((prev) =>
      prev.map((srv) =>
        srv.id === servicoId
          ? { ...srv, nome: payload.nome, descricao: payload.descricao }
          : srv
      )
    );
    cancelarEdicaoServico();
  };

  const removerServicoConsolidado = async (servicoId: string) => {
    const alvo = servicosList.find((s) => s.id === servicoId);
    const qtdGrupos = alvo?.gruposSaidaCampo?.length || 0;
    const msgConfirmacao =
      qtdGrupos > 0
        ? `Apagar o serviço "${alvo?.nome}" e os seus ${qtdGrupos} grupo(s) vinculado(s)?`
        : `Apagar o serviço "${alvo?.nome}"?`;

    if (!window.confirm(msgConfirmacao)) return;

    try {
      const res = await fetch(`${API_URL}/servicos/${servicoId}`, { method: 'DELETE' });
      if (res.ok) {
        await sincronizarServicosDoBanco();
        if (editingServicoId === servicoId) {
          cancelarEdicaoServico();
        }
        return;
      }
    } catch {
      // Fallback local
    }

    setServicosList((prev) => {
      const restante = prev.filter((srv) => srv.id !== servicoId);
      if (novoGrupoServicoId === servicoId) {
        setNovoGrupoServicoId(restante[0]?.id || '');
      }
      return restante;
    });

    if (editingServicoId === servicoId) {
      cancelarEdicaoServico();
    }
  };

  const criarGrupoSaidaCampoConsolidado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoGrupoNome.trim()) return;

    let listaAtualServicos = [...servicosList];
    const servicoExiste = listaAtualServicos.some((s) => s.id === novoGrupoServicoId);
    let servicoAlvoId = servicoExiste ? novoGrupoServicoId : listaAtualServicos[0]?.id;

    if (!servicoAlvoId) {
      try {
        const resSrv = await fetch(`${API_URL}/servicos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: 'Saída de Campo',
            descricao: 'Atividades regulares de campo',
          }),
        });
        if (resSrv.ok) {
          const srvCriado: ServicoItem = await resSrv.json();
          servicoAlvoId = srvCriado.id;
          listaAtualServicos = [{ ...srvCriado, gruposSaidaCampo: srvCriado.gruposSaidaCampo || [] }];
          setNovoGrupoServicoId(srvCriado.id);
        }
      } catch {
        // Fallback local se offline
      }
    }

    if (!servicoAlvoId) {
      const srvLocal: ServicoItem = {
        id: crypto.randomUUID(),
        nome: 'Saída de Campo',
        descricao: 'Atividades regulares de campo',
        gruposSaidaCampo: [],
      };
      listaAtualServicos = [srvLocal];
      servicoAlvoId = srvLocal.id;
      setNovoGrupoServicoId(srvLocal.id);
    }

    const payload = {
      nome: novoGrupoNome.trim(),
      descricao: novoGrupoDescricao.trim() || undefined,
      servicoId: servicoAlvoId,
    };

    try {
      const res = await fetch(`${API_URL}/servicos/grupos-saida-campo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await sincronizarServicosDoBanco();
        setNovoGrupoNome('');
        setNovoGrupoDescricao('');
        return;
      }
    } catch {
      // Fallback local
    }

    const grupoLocal: CampoGrupoItem = {
      id: crypto.randomUUID(),
      nome: payload.nome,
      descricao: payload.descricao,
      servicoId: servicoAlvoId,
    };

    setServicosList(
      listaAtualServicos.map((srv) =>
        srv.id === servicoAlvoId
          ? { ...srv, gruposSaidaCampo: [...(srv.gruposSaidaCampo || []), grupoLocal] }
          : srv
      )
    );
    setNovoGrupoNome('');
    setNovoGrupoDescricao('');
  };

  const removerGrupoSaidaCampoConsolidado = async (servicoId: string, grupoId: string) => {
    try {
      const res = await fetch(`${API_URL}/servicos/grupos-saida-campo/${grupoId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await sincronizarServicosDoBanco();
        return;
      }
    } catch {
      // Fallback local
    }
    setServicosList((prev) =>
      prev.map((srv) =>
        srv.id === servicoId
          ? { ...srv, gruposSaidaCampo: (srv.gruposSaidaCampo || []).filter((g) => g.id !== grupoId) }
          : srv
      )
    );
  };

  const todosGruposCampo = servicosList.flatMap((srv) =>
    (srv.gruposSaidaCampo || []).map((grp) => ({
      ...grp,
      servicoId: srv.id,
      servicoNome: srv.nome,
    }))
  );

  const alternarParticipacaoPregacao = (valor: boolean) => {
    if (!currentUser) return;
    setParticipouPregacaoPorMembro((prev) => {
      const atualizado = { ...prev, [currentUser.id]: valor };
      localStorage.setItem('@horto:participou_pregacao', JSON.stringify(atualizado));
      return atualizado;
    });
  };

  const alternarMyServiceMembro = (memberId: string) => {
    if (!podeGerirPermissoes) return;
    const target = members.find((m) => m.id === memberId);
    if (target && isElderOrDev(target)) {
      alert('🛡️ Anciãos e Desenvolvedores já possuem todas as permissões ativas.');
      return;
    }
    setMyServiceUnlockedIds((prev) => {
      const exists = prev.includes(memberId);
      const updated = exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
      localStorage.setItem('@horto:my_service_unlocked_ids', JSON.stringify(updated));
      return updated;
    });
  };

  const abrirEdicaoMembro = (m: MemberProfile) => {
    const { designation, modality } = splitRole(m.role);
    setMemberToDeleteId(null);
    setDeletePassword('');
    setEditingMemberId(m.id);
    setEditMemberName(m.name);
    setEditMemberDesignation(designation);
    setEditMemberModality(modality);
    setEditMemberGoal(m.monthlyGoal || 0);
    setEditMemberGroup(m.serviceGroup || '');
  };

  const salvarEdicaoMembro = async (targetMember: MemberProfile) => {
    if (!currentUser || !podeGerirPermissoes) return;
    const roleCombinado = combineRole(editMemberDesignation, editMemberModality);
    const temAcessoTotal =
      roleTokens(roleCombinado).includes('ANCIAO') ||
      roleTokens(roleCombinado).includes('DESENVOLVEDOR') ||
      roleTokens(roleCombinado).includes('ADMIN');

    const payload = {
      actorId: currentUser.id,
      name: editMemberName.trim() || targetMember.name,
      role: roleCombinado,
      monthlyGoal: Number(editMemberGoal) || 0,
      yearlyGoal: (Number(editMemberGoal) || 0) * 12,
      serviceGroup: editMemberGroup.trim() || targetMember.serviceGroup,
      ...(temAcessoTotal
        ? {
            canUseTimer: true,
            canViewAllHours: true,
            canAssignParts: true,
          }
        : {}),
    };

    setSavingMemberEdit(true);
    try {
      const res = await fetch(`${API_URL}/members/${targetMember.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          alert(`⚠️ ${data.error}`);
          return;
        }
        await carregarDadosDoBanco(true);
        if (currentUser.id === targetMember.id) {
          setCurrentUser((prev) => (prev ? { ...prev, ...payload } : prev));
        }
        setEditingMemberId(null);
        alert(`✅ Dados de "${payload.name}" atualizados no PostgreSQL!`);
        return;
      }
    } catch {
      // Fallback local caso offline
    } finally {
      setSavingMemberEdit(false);
    }

    setMembers((prev) =>
      prev.map((item) => (item.id === targetMember.id ? { ...item, ...payload } : item))
    );
    if (currentUser.id === targetMember.id) {
      setCurrentUser((prev) => (prev ? { ...prev, ...payload } : prev));
    }
    setEditingMemberId(null);
  };

  const salvarHorasDoDiaNoCalendario = (dia: number, novoValorHoras: number) => {
    if (!currentUser) return;
    const valorLimpo = Math.max(0, +novoValorHoras.toFixed(2));
    setHorasAjustadasPorMembro((prev) => {
      const atualMembro = prev[currentUser.id] || {};
      const atualizado = {
        ...prev,
        [currentUser.id]: {
          ...atualMembro,
          [dia]: valorLimpo,
        },
      };
      localStorage.setItem('@horto:calendar_day_overrides', JSON.stringify(atualizado));
      return atualizado;
    });
  };

  const aplicarHorasDigitadasNoDia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !podeVerMyService) return;
    const parsed = Number(horasDiaInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0) {
      alert('Digite um número válido (ex: 1 ou 1.5).');
      return;
    }
    salvarHorasDoDiaNoCalendario(diaSelecionadoCalendario, parsed);
    setHorasDiaInput('');
  };

  const removerHorasDoDiaNoCalendario = (dia: number) => {
    salvarHorasDoDiaNoCalendario(dia, 0);
  };

  const salvarCreditoHoras = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const valor = Number(creditoInput.replace(',', '.'));
    if (Number.isNaN(valor) || valor < 0) {
      alert('Digite um valor válido de horas de crédito (ex: 1 ou 1.5).');
      return;
    }
    setCreditosPorMembro((prev) => {
      const atualizado = {
        ...prev,
        [currentUser.id]: +((prev[currentUser.id] || 0) + valor).toFixed(2),
      };
      localStorage.setItem('@horto:hour_credits_by_member', JSON.stringify(atualizado));
      return atualizado;
    });
    setCreditoInput('');
  };

  const limparCreditosHoras = () => {
    if (!currentUser) return;
    setCreditosPorMembro((prev) => {
      const atualizado = { ...prev, [currentUser.id]: 0 };
      localStorage.setItem('@horto:hour_credits_by_member', JSON.stringify(atualizado));
      return atualizado;
    });
  };

  // Otimizado: não recria o setInterval nem grava no localStorage a cada segundo
  useEffect(() => {
    if (!currentUser || !podeAtivarCronometro) return;
    const storageKey = `@horto:timer_${currentUser.id}`;

    if (!isRunning) {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          running: false,
          startTimestamp: null,
          accumulated: elapsedSecondsRef.current,
        })
      );
      return;
    }

    const startTimestamp = Math.floor(Date.now() / 1000) - elapsedSecondsRef.current;
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        running: true,
        startTimestamp,
        accumulated: elapsedSecondsRef.current,
      })
    );

    const interval = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      setElapsedSeconds(now - startTimestamp);
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, currentUser, podeAtivarCronometro]);

  const formatTime = (totalSeconds: number) => {
    const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  };

  const alternarCronometro = () => {
    if (!podeAtivarCronometro) {
      alert('🔒 O cronômetro está bloqueado para este perfil. Peça liberação a um Ancião ou Desenvolvedor.');
      return;
    }
    setIsRunning(!isRunning);
  };

  const zerarCronometroAtual = () => {
    if (!currentUser || !podeAtivarCronometro) return;
    setIsRunning(false);
    setElapsedSeconds(0);
    localStorage.removeItem(`@horto:timer_${currentUser.id}`);
  };

  const removerSessaoGravada = async (sessionId: string) => {
    try {
      const res = await fetch(`${API_URL}/timelogs/${sessionId}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          alert(`⚠️ ${data.error}`);
          return;
        }
        await carregarDadosDoBanco(true);
      }
    } catch {
      alert('Erro ao remover sessão do banco.');
    }
  };

  const finalizarSessao = async () => {
    if (!currentUser || !podeAtivarCronometro) {
      alert('🔒 O cronômetro está bloqueado para este perfil.');
      return;
    }
    setIsRunning(false);

    const novoRegistro: TimeSession = {
      id: crypto.randomUUID(),
      memberId: currentUser.id,
      date: new Date().toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      durationSec: elapsedSeconds,
      revisitas,
      estudos,
      synced: false,
    };

    const novaFila = [novoRegistro, ...sessions];
    setSessions(novaFila);
    localStorage.setItem('@horto:offline_queue', JSON.stringify(novaFila));
    setElapsedSeconds(0);
    localStorage.removeItem(`@horto:timer_${currentUser.id}`);

    try {
      const res = await fetch(`${API_URL}/timelogs/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: currentUser.id,
          logs: [novoRegistro],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          alert(`⚠️ ${data.error}`);
          return;
        }
        const filaAtualizada = novaFila.map((s) =>
          s.id === novoRegistro.id ? { ...s, synced: true } : s
        );
        setSessions(filaAtualizada);
        localStorage.setItem('@horto:offline_queue', JSON.stringify(filaAtualizada));
        await carregarDadosDoBanco(false);
        alert(`✅ Sessão de ${currentUser.name} gravada no banco PostgreSQL (Neon)!`);
        return;
      }
    } catch {
      // Sem ligação
    }

    alert(`⚡ Modo Offline: Sessão guardada no aparelho de ${currentUser.name}!`);
  };

  const confirmarEscalaNoBanco = async (escalaId: string) => {
    try {
      const res = await fetch(`${API_URL}/assignments/${escalaId}/confirm`, { method: 'POST' });
      if (res.ok) await carregarDadosDoBanco(false);
    } catch {
      alert('Erro ao confirmar presença na escala.');
    }
  };

  const removerEscalaNoBanco = async (escalaId: string) => {
    if (!podeEnviarDesignacoes) return;
    try {
      const res = await fetch(`${API_URL}/assignments/${escalaId}`, { method: 'DELETE' });
      if (res.ok) await carregarDadosDoBanco(false);
    } catch {
      alert('Erro ao remover designação.');
    }
  };

  const criarNovaEscalaNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEnviarDesignacoes || !novoCargo.trim() || !novaDataEscala.trim() || !membroDesignadoId) return;

    try {
      const res = await fetch(`${API_URL}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cargo: novoCargo,
          theme: novoTemaDiscurso,
          data: novaDataEscala,
          local: novoLocalEscala,
          memberId: membroDesignadoId,
          actorId: currentUser?.id,
        }),
      });

      if (res.ok) {
        setNovoCargo('');
        setNovoTemaDiscurso('');
        setNovaDataEscala('');
        setShowNewAssignmentForm(false);
        await carregarDadosDoBanco(false);
        alert('📅 Nova designação / parte gravada no PostgreSQL!');
      }
    } catch {
      alert('Erro ao criar nova designação.');
    }
  };

  const abrirEdicaoReuniaoMeioSemana = (reuniao: MidweekMeetingItem) => {
    const partes = parseParts(reuniao.partsJson);
    const cab = partes.find((p) => p.section === 'Cabecalho');
    const tituloCab = cab?.title || '';
    const [diaParte, leituraParte] = tituloCab.includes(' • ')
      ? tituloCab.split(' • ')
      : [tituloCab, ''];

    setEditingMidweekId(reuniao.id);
    setMwWeekLabel(reuniao.weekLabel);
    setMwMeetingDay(diaParte || reuniao.weekLabel);
    setMwBibleReading(leituraParte || '');
    setMwOpeningSong(cab?.description || '');
    setMwClosingSong(cab?.assignee || '');
    setMwChairman(reuniao.chairman);
    setMwOpeningPrayer(reuniao.openingPrayer);
    setMwClosingPrayer(reuniao.closingPrayer);
    setShowNewMidweekForm(true);
  };

  const salvarReuniaoMeioSemana = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEnviarDesignacoes || !mwWeekLabel.trim() || !mwChairman.trim()) return;

    const baseAtual = editingMidweekId
      ? midweekMeetings.find((m) => m.id === editingMidweekId)
      : null;
    const partesAnteriores = baseAtual ? parseParts(baseAtual.partsJson) : [];
    const partesSemCab = partesAnteriores.filter((p) => p.section !== 'Cabecalho');

    const parts: MidweekPart[] = [
      {
        section: 'Cabecalho',
        title: mwBibleReading.trim()
          ? `${mwMeetingDay.trim() || mwWeekLabel.trim()} • ${mwBibleReading.trim()}`
          : mwMeetingDay.trim() || mwWeekLabel.trim(),
        description: mwOpeningSong.trim(),
        assignee: mwClosingSong.trim(),
      },
      ...partesSemCab,
    ];

    try {
      const isEditing = Boolean(editingMidweekId);
      const endpoint = isEditing
        ? `${API_URL}/midweek-meetings/${editingMidweekId}`
        : `${API_URL}/midweek-meetings`;
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: mwWeekLabel.trim(),
          chairman: mwChairman.trim(),
          openingPrayer: mwOpeningPrayer.trim() || mwChairman.trim(),
          closingPrayer: mwClosingPrayer.trim() || mwChairman.trim(),
          parts,
          actorId: currentUser?.id,
        }),
      });

      if (res.ok) {
        setShowNewMidweekForm(false);
        setEditingMidweekId(null);
        setMwWeekLabel('');
        setMwMeetingDay('');
        setMwBibleReading('');
        setMwOpeningSong('');
        setMwClosingSong('');
        setMwChairman('');
        setMwOpeningPrayer('');
        setMwClosingPrayer('');
        await carregarDadosDoBanco(false);
        alert('📖 Programação do meio de semana salva no PostgreSQL!');
      }
    } catch {
      alert('Erro ao salvar reunião do meio de semana.');
    }
  };

  const removerReuniaoMeioSemana = async (id: string) => {
    if (!podeEnviarDesignacoes) return;
    try {
      const res = await fetch(`${API_URL}/midweek-meetings/${id}`, { method: 'DELETE' });
      if (res.ok) await carregarDadosDoBanco(false);
    } catch {
      alert('Erro ao remover programação do meio de semana.');
    }
  };

  const criarEscalaLimpeza = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEnviarDesignacoes || !cleanWeekLabel.trim() || !cleanGroupName.trim()) return;

    try {
      const res = await fetch(`${API_URL}/cleaning-schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: cleanWeekLabel.trim(),
          groupName: cleanGroupName.trim(),
          notes: cleanNotes.trim() || null,
          actorId: currentUser?.id,
        }),
      });

      if (res.ok) {
        setCleanWeekLabel('');
        setCleanGroupName('');
        setCleanNotes('');
        setShowNewCleaningForm(false);
        await carregarDadosDoBanco(false);
        alert('🧹 Escala de limpeza salva no PostgreSQL!');
      }
    } catch {
      alert('Erro ao salvar escala de limpeza.');
    }
  };

  const removerEscalaLimpeza = async (id: string) => {
    if (!podeEnviarDesignacoes) return;
    try {
      const res = await fetch(`${API_URL}/cleaning-schedules/${id}`, { method: 'DELETE' });
      if (res.ok) await carregarDadosDoBanco(false);
    } catch {
      alert('Erro ao remover escala de limpeza.');
    }
  };

  const alternarPermissaoMembro = async (
    targetMember: MemberProfile,
    campo: 'canUseTimer' | 'canViewAllHours' | 'canAssignParts'
  ) => {
    if (!currentUser || !podeGerirPermissoes) return;
    if (isElderOrDev(targetMember)) {
      alert('🛡️ Anciãos e Desenvolvedores já possuem todas as permissões ativas permanentemente.');
      return;
    }

    const valorAtual =
      campo === 'canUseTimer'
        ? Boolean(targetMember.canUseTimer)
        : campo === 'canViewAllHours'
        ? Boolean(targetMember.canViewAllHours)
        : Boolean(targetMember.canAssignParts);

    try {
      const res = await fetch(`${API_URL}/members/${targetMember.id}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: currentUser.id,
          [campo]: !valorAtual,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.error) {
          alert(`⚠️ ${data.error}`);
          return;
        }
        await carregarDadosDoBanco(false);
      }
    } catch {
      alert('Erro ao atualizar permissão no banco.');
    }
  };

  const confirmarRemocaoMembro = async (targetMember: MemberProfile) => {
    if (!currentUser || !podeGerirPermissoes) {
      alert('🔒 Apenas Anciãos e Desenvolvedores podem remover membros.');
      return;
    }

    if (!deletePassword.trim()) {
      alert('🔑 Digite a sua senha para confirmar a remoção.');
      return;
    }

    setDeletingMember(true);
    try {
      const query = new URLSearchParams({
        actorId: currentUser.id,
        pin: deletePassword.trim(),
      });

      const res = await fetch(`${API_URL}/members/${targetMember.id}?${query.toString()}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok || data.deleted === false) {
        alert(`⚠️ ${data.error || 'Não foi possível remover o membro.'}`);
        return;
      }

      setMemberToDeleteId(null);
      setDeletePassword('');
      await carregarDadosDoBanco(false);
      alert(`🗑️ Membro "${data.removedName || targetMember.name}" removido do PostgreSQL.`);
    } catch {
      alert('Erro de conexão ao tentar remover o membro.');
    } finally {
      setDeletingMember(false);
    }
  };

  const enviarRelatorioMensalNoBanco = async (horasTotais: number) => {
    if (!currentUser) return;
    const elderIdEscolhido = selectedElderId || ancioesDisponiveis[0]?.id || undefined;
    const obsFinal =
      observacoesRelatorio.trim() ||
      (!ehPioneiro
        ? `Participou da pregação: ${participouPregacao ? 'Sim' : 'Não'}`
        : '');

    try {
      const res = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: currentUser.id,
          monthYear: MES_ATUAL,
          totalHours: ehPioneiro ? horasTotais : 0,
          revisitas,
          estudos,
          observacoes: obsFinal,
          elderId: elderIdEscolhido,
        }),
      });

      if (res.ok) {
        await carregarDadosDoBanco(false);
        alert(
          `📊 Relatório de ${MES_ATUAL} de ${currentUser.name} salvo no PostgreSQL e agendado para envio automático todo dia 1!`
        );
      }
    } catch {
      alert('Sem conexão para enviar o relatório no momento.');
    }
  };

  const cadastrarNovoMembro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;

    const roleFinal = combineRole(newDesignation, newModality);
    const temAcessoTotal =
      roleTokens(roleFinal).includes('ANCIAO') ||
      roleTokens(roleFinal).includes('DESENVOLVEDOR') ||
      roleTokens(roleFinal).includes('ADMIN');

    try {
      const res = await fetch(`${API_URL}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          phone: newPhone,
          pin: '1234',
          role: roleFinal,
          monthlyGoal: newGoal,
          yearlyGoal: newGoal * 12,
          serviceGroup: newGroup.trim() || 'Sem grupo',
          ...(temAcessoTotal
            ? {
                canUseTimer: true,
                canViewAllHours: true,
                canAssignParts: true,
              }
            : {}),
        }),
      });

      if (res.ok) {
        const criado: MemberProfile = await res.json();
        await carregarDadosDoBanco(true);
        aplicarUtilizador(criado);
        setShowNewMemberForm(false);
        setNewName('');
        setNewPhone('');
        setNewDesignation('NENHUMA');
        setNewModality('PUBLICADOR');
        setNewGoal(0);
        setNewGroup('');
        alert(`🎉 Membro "${criado.name}" registado com sucesso no PostgreSQL!`);
        return;
      }
    } catch {
      // Fallback local
    }

    const criadoLocal: MemberProfile = {
      id: crypto.randomUUID(),
      name: newName.trim(),
      phone: newPhone.trim(),
      pin: '1234',
      role: roleFinal,
      monthlyGoal: newGoal,
      yearlyGoal: newGoal * 12,
      serviceGroup: newGroup.trim() || 'Sem grupo',
      canUseTimer: true,
      canViewAllHours: true,
      canAssignParts: true,
      timeLogs: [],
      monthlyReports: [],
    };
    const novaLista = [...members, criadoLocal];
    setMembers(novaLista);
    aplicarUtilizador(criadoLocal, novaLista);
    setShowNewMemberForm(false);
    setNewName('');
    setNewPhone('');
    setNewDesignation('NENHUMA');
    setNewModality('PUBLICADOR');
    setNewGoal(0);
    setNewGroup('');
  };

  const selecionarUsuario = (u: MemberProfile) => {
    aplicarUtilizador(u);
    setActiveTab('inicio');
  };

  const cardStyle = darkMode
    ? 'bg-[#1A261C] border-[#2F4231] text-[#EAECE9]'
    : 'bg-[#F4F5F0] border-[#D5DDD3] text-[#1C281D]';

  if (!currentUser) {
    return (
      <div className="bg-[#121A13] text-[#EAECE9] min-h-screen flex items-center justify-center p-5 font-sans">
        <div className="max-w-sm w-full bg-[#1A261C] border border-[#2F4231] rounded-3xl p-6 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#253526] border border-[#4A634C] flex items-center justify-center text-2xl mb-3">
            🌿
          </div>
          <h1 className="text-xl font-extrabold text-center uppercase tracking-wider">
            Horto Florestal{' '}
            <span className="text-xs bg-[#8FA38B] text-[#121A13] px-1.5 py-0.5 rounded">APP</span>
          </h1>
          <p className="text-xs text-center text-[#A5B8A3] mt-1 mb-5">
            {loadingDb ? 'A ligar ao PostgreSQL...' : 'Escolha o seu nome ou registe-se na congregação:'}
          </p>

          {!showNewMemberForm ? (
            <>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {members.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => selecionarUsuario(u)}
                    className="w-full p-3.5 rounded-xl bg-[#233325] hover:bg-[#2F4432] border border-[#3A523D] flex justify-between items-center text-left transition cursor-pointer"
                  >
                    <div>
                      <strong className="text-sm block text-white">{u.name}</strong>
                      <span className="text-[11px] text-[#A5B8A3]">{u.serviceGroup}</span>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-[#466044] text-white text-right">
                      {formatRoleLabel(u.role)}
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowNewMemberForm(true)}
                className="mt-4 w-full py-3 rounded-xl font-bold text-xs uppercase bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
              >
                + Cadastrar Novo Membro no Banco
              </button>
            </>
          ) : (
            <form onSubmit={cadastrarNovoMembro} className="space-y-3 text-xs">
              <div>
                <label className="block mb-1 text-[#A5B8A3]">Nome Completo:</label>
                <input
                  type="text"
                  required
                  placeholder="Nome completo"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                />
              </div>
              <div>
                <label className="block mb-1 text-[#A5B8A3]">Telefone / WhatsApp:</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 68999991234"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block mb-1 text-[#A5B8A3]">Designação:</label>
                  <select
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                  >
                    <option value="NENHUMA">Nenhuma (Publicador)</option>
                    <option value="SERVO">Servo Ministerial</option>
                    <option value="ANCIAO">Ancião</option>
                    <option value="DESENVOLVEDOR">Desenvolvedor</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-[#A5B8A3]">Modalidade:</label>
                  <select
                    value={newModality}
                    onChange={(e) => {
                      const mod = e.target.value;
                      setNewModality(mod);
                      if (mod === 'PIONEIRO_ESPECIAL') setNewGoal(100);
                      else if (mod === 'PIONEIRO_REGULAR') setNewGoal(50);
                      else if (mod === 'PIONEIRO_AUXILIAR') setNewGoal(30);
                      else setNewGoal(0);
                    }}
                    className="w-full p-2.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                  >
                    <option value="PUBLICADOR">Publicador</option>
                    <option value="PIONEIRO_AUXILIAR">Pioneiro Auxiliar (30h)</option>
                    <option value="PIONEIRO_REGULAR">Pioneiro Regular (50h)</option>
                    <option value="PIONEIRO_ESPECIAL">Pioneiro Especial (100h)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block mb-1 text-[#A5B8A3]">Grupo de Campo:</label>
                <input
                  type="text"
                  placeholder="Nome do grupo"
                  value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewMemberForm(false)}
                  className="flex-1 py-2.5 rounded-lg border border-[#4A634C] text-[#EAECE9] cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg font-bold bg-[#466044] text-white cursor-pointer"
                >
                  Salvar no Banco
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (isAdminMode && ehAnciaoOuDev) {
    return (
      <AdminPanel
        apiUrl={API_URL}
        currentUser={currentUser}
        members={members}
        midweekMeetings={midweekMeetings}
        servicosList={servicosList}
        attendanceList={attendanceList}
        mesAtual={MES_ATUAL}
        onRefreshData={() => carregarDadosDoBanco(true)}
        onExitAdmin={() => setIsAdminMode(false)}
      />
    );
  }

  const logsDoBanco = currentUser.timeLogs || [];
  const segundosNoBanco = logsDoBanco.reduce((acc, item) => acc + item.durationSec, 0);
  const overridesDoMembro = horasAjustadasPorMembro[currentUser.id] || {};
  const anotacoesDoMembro = notesByMember[currentUser.id] || [];

  const resumoPorDia: Record<number, { horas: number; revisitas: number; estudos: number; sessoes: number }> = {};
  for (let d = 1; d <= DIAS_MES; d++) {
    const temOverride = overridesDoMembro[d] !== undefined;
    resumoPorDia[d] = {
      horas: temOverride ? overridesDoMembro[d] : HORAS_BASE_POR_DIA[d] || 0,
      revisitas: 0,
      estudos: 0,
      sessoes: temOverride ? (overridesDoMembro[d] > 0 ? 1 : 0) : HORAS_BASE_POR_DIA[d] ? 1 : 0,
    };
  }

  logsDoBanco.forEach((l) => {
    const match = l.date.match(/^(\d{2})\/\d{2}/);
    if (match) {
      const dia = Number(match[1]);
      if (dia >= 1 && dia <= DIAS_MES && overridesDoMembro[dia] === undefined) {
        resumoPorDia[dia].horas = +(resumoPorDia[dia].horas + l.durationSec / 3600).toFixed(2);
        resumoPorDia[dia].revisitas += l.revisitas || 0;
        resumoPorDia[dia].estudos += l.estudos || 0;
        resumoPorDia[dia].sessoes += 1;
      }
    }
  });

  const totalHorasCalendario = +Object.values(resumoPorDia)
    .reduce((acc, item) => acc + item.horas, 0)
    .toFixed(2);

  const horasSalvas = +(totalHorasCalendario + segundosNoBanco / 3600).toFixed(2);
  const creditosDoMes = +(creditosPorMembro[currentUser.id] || 0).toFixed(2);
  const horasComCreditos = +(horasSalvas + creditosDoMes).toFixed(2);

  const metaMensal = currentUser.monthlyGoal || 50;
  const metaAnual = currentUser.yearlyGoal || (metaMensal > 0 ? metaMensal * 12 : 600);

  const horasRelatoriosAnteriores = (currentUser.monthlyReports || [])
    .filter((r) => r.monthYear !== MES_ATUAL)
    .reduce((acc, r) => acc + r.totalHours, 0);
  const horasAnoAcumuladas = +(horasRelatoriosAnteriores + horasComCreditos).toFixed(2);
  const faltamNoMes = Math.max(0, +(metaMensal - horasComCreditos).toFixed(2));
  const faltamNoAno = Math.max(0, +(metaAnual - horasAnoAcumuladas).toFixed(2));
  const progressoPercentual = Math.min(Math.round((horasComCreditos / metaMensal) * 100), 100);

  const infoDiaSelecionado = resumoPorDia[diaSelecionadoCalendario] || {
    horas: 0,
    revisitas: 0,
    estudos: 0,
    sessoes: 0,
  };

  const meuRelatorioMes = (currentUser.monthlyReports || []).find((r) => r.monthYear === MES_ATUAL);
  const limpezaDoMeuGrupo = cleaningSchedules.filter(
    (c) => c.groupName.trim().toLowerCase() === currentUser.serviceGroup.trim().toLowerCase()
  );

  // Deduplica semanas com o mesmo weekLabel no modal
  const listaSemanasDisponiveis = midweekMeetings.filter(
    (m, idx, arr) =>
      arr.findIndex(
        (x) => x.weekLabel.trim().toLowerCase() === m.weekLabel.trim().toLowerCase()
      ) === idx
  );

  const historicoPorPessoa = (() => {
    const base = buildPeoplePartsHistory(listaSemanasDisponiveis);
    manualPartsHistory.forEach((item) => {
      const nome = item.personName.trim();
      if (!nome) return;
      if (!base[nome]) base[nome] = [];
      base[nome].unshift({
        id: item.id,
        weekLabel: 'Registro Manual',
        meetingDate: item.dateStr,
        section: 'Histórico Manual • PostgreSQL',
        partTitle: item.partTitle,
        roleType: item.roleType === 'Ajudante' ? 'Ajudante' : 'Publicador',
        partner: item.partner || undefined,
      });
    });
    return base;
  })();

  const pessoasComHistorico = Object.keys(historicoPorPessoa).sort((a, b) =>
    a.localeCompare(b, 'pt-BR')
  );
  const pessoasFiltradasHistorico = pessoasComHistorico.filter((nome) =>
    nome.toLowerCase().includes(historySearchTerm.trim().toLowerCase())
  );
  const pessoaAtivaHistorico =
    selectedHistoryPerson && historicoPorPessoa[selectedHistoryPerson]
      ? selectedHistoryPerson
      : historicoPorPessoa[currentUser.name]
      ? currentUser.name
      : pessoasFiltradasHistorico[0] || pessoasComHistorico[0] || '';
  const registrosPessoaHistorico = pessoaAtivaHistorico
    ? historicoPorPessoa[pessoaAtivaHistorico] || []
    : [];

  const autoWeekIdx = findCurrentWeekIndex(listaSemanasDisponiveis);
  const indiceSeguro =
    selectedWeekIndex < listaSemanasDisponiveis.length ? selectedWeekIndex : autoWeekIdx;
  const semanaSelecionada = listaSemanasDisponiveis[indiceSeguro] || null;
  const isSemanaAtualVigente = indiceSeguro === autoWeekIdx;
  const partesSemana = semanaSelecionada ? parseParts(semanaSelecionada.partsJson) : [];
  const parteCabecalho = partesSemana.find((p) => p.section === 'Cabecalho');
  const partesTesouros = partesSemana.filter((p) => p.section === 'TESOUROS DA PALAVRA DE DEUS');
  const partesMinisterio = partesSemana.filter((p) => p.section === 'FAÇA SEU MELHOR NO MINISTÉRIO');
  const partesVidaCrista = partesSemana.filter((p) => p.section === 'NOSSA VIDA CRISTÃ');
  const partesAudioIndicadores = partesSemana.filter(
    (p) => p.section === 'ÁUDIO/VÍDEO & INDICADORES'
  );

  const chaveSemanaAtual = semanaSelecionada
    ? normalizeWeekKey(semanaSelecionada.weekLabel)
    : 'semana-atual';

  const dadosFimDeSemana: WeekendScheduleData = (() => {
    const salvo = weekendByWeek[chaveSemanaAtual];
    if (salvo) return salvo;
    if (PROGRAMACAO_FIM_DE_SEMANA_PADRAO[chaveSemanaAtual]) {
      return PROGRAMACAO_FIM_DE_SEMANA_PADRAO[chaveSemanaAtual];
    }
    return {
      weekKey: chaveSemanaAtual,
      meetingDate: semanaSelecionada?.weekLabel || '',
      chairman: semanaSelecionada?.chairman || '',
      publicTalkTitle: '',
      publicTalkSpeaker: '',
      publicTalkOrigin: '',
      watchtowerSongStart: '',
      watchtowerTitle: '',
      watchtowerReader: '',
      watchtowerSongEnd: '',
      awaySpeaker: '',
      awayLocation: '',
      awayDateTime: '',
      awayTalkTitle: '',
      audioPerson: '',
      mics: [
        { name: '', role: 'Palco e Microfone' },
        { name: '', role: 'Microfone' },
      ],
      attendants: [
        { name: '', role: 'Interno' },
        { name: '', role: 'Externo' },
      ],
    };
  })();

  const getSavedTimingForPart = (
    meetingType: 'Meio de Semana' | 'Fim de Semana',
    partTitle: string
  ): SavedPartTiming | undefined => {
    const wk = semanaSelecionada?.weekLabel || chaveSemanaAtual;
    return savedPartTimings.find(
      (t) =>
        t.meetingType === meetingType &&
        t.weekLabel === wk &&
        t.partTitle.trim().toLowerCase() === partTitle.trim().toLowerCase()
    );
  };

  const salvarFimDeSemanaLocal = (atualizada: WeekendScheduleData) => {
    setWeekendByWeek((prev) => {
      const proximo = { ...prev, [chaveSemanaAtual]: { ...atualizada, weekKey: chaveSemanaAtual } };
      localStorage.setItem('@horto:weekend_schedules_by_week', JSON.stringify(proximo));
      return proximo;
    });
  };

  const canticoFinalTexto = parteCabecalho?.assignee || '';

  const escolherSemanaNoModal = (idx: number) => {
    setShowWeekModal(false);
    setShowNewMidweekForm(false);
    setShowWeekendEditor(false);
    setEditingMidweekId(null);
    setActiveTimerKey(null);
    setPartTimerRunning(false);
    setPartTimerSeconds(0);
    setSwitchingWeek(true);
    setHasManualWeekOverride(idx !== autoWeekIdx);
    setSelectedWeekIndex(idx);
    setTimeout(() => {
      setSwitchingWeek(false);
    }, 220);
  };

  const quadraAtiva = areasDesenhadas.find((a) => a.id === activeAreaId) || null;
  const mostrarHistoricoWeb = podeVerHistoricoPartes && subAbaEscalasEfetiva === 'historico';

  return (
    <div className={darkMode ? 'bg-[#121A13] text-[#EAECE9] min-h-screen' : 'bg-[#2C3A2B] text-white min-h-screen'}>
      <div
        className={`${
          mostrarHistoricoWeb ? 'max-w-md md:max-w-4xl' : 'max-w-md'
        } mx-auto p-5 flex flex-col justify-between min-h-screen font-sans transition-all`}
      >
        <div>
          <div className="flex justify-between items-center mb-4">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-1.5 px-3 rounded-full bg-[#1E2B20] border border-[#3A4D3C] text-xs font-medium cursor-pointer text-white"
            >
              {darkMode ? '🌙 Noturno' : '☀️ Claro'}
            </button>

            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  isOnline
                    ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                    : 'bg-[#253226] border-[#526953] text-[#B7C9B5]'
                }`}
              >
                {isOnline ? '🗄️ PostgreSQL Online' : '⚡ Offline'}
              </span>

              {ehAnciaoOuDev && (
                <button
                  type="button"
                  onClick={() => setIsAdminMode(true)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#9E8B5E] hover:bg-[#8A784E] text-white cursor-pointer"
                >
                  🛡️ Admin
                </button>
              )}

              <button
                type="button"
                onClick={() => aplicarUtilizador(null)}
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#2C3E2E] border border-[#4A634C] text-[#EAECE9] cursor-pointer"
              >
                👤 Trocar ({members.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-[#253526] border border-[#4A634C] flex items-center justify-center font-bold text-lg">
              🌿
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-wider uppercase leading-tight">
                Horto Florestal{' '}
                <span className="text-[10px] bg-[#8FA38B] text-[#121A13] px-1.5 py-0.5 rounded">APP</span>
              </h1>
              <p className="text-sm text-[#A5B8A3]">
                Olá, <strong className="text-white">{currentUser.name}</strong>! •{' '}
                <span className="text-xs">{formatRoleLabel(currentUser.role)}</span>
                {ehAnciaoOuDev && (
                  <span className="ml-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700">
                    {isDev(currentUser) ? 'Dev • Acesso Total' : 'Acesso Total'}
                  </span>
                )}
              </p>
            </div>
          </div>

          {abaEfetiva === 'inicio' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between py-2 px-1">
                <div>
                  <span className="text-xs text-[#A5B8A3] block">
                    Programação {isSemanaAtualVigente && semanaSelecionada ? '• Semana Atual' : ''}
                  </span>
                  <strong className="text-lg font-extrabold text-white">
                    {semanaSelecionada ? semanaSelecionada.weekLabel : 'Nenhuma semana cadastrada'}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('escalas');
                    setScheduleSubTab('meio_de_semana');
                  }}
                  className="px-4 py-1.5 rounded-full font-bold text-sm bg-[#C89B3C] hover:bg-[#d8ab4c] text-[#121A13] cursor-pointer"
                >
                  Ver
                </button>
              </div>

              {ehPioneiro ? (
                <>
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-[#8FA38B] font-bold block">
                        {MES_ATUAL} • Hourglass
                      </span>
                      <span className="text-xs font-semibold text-white">
                        {podeAtivarCronometro
                          ? isElderOrDev(currentUser)
                            ? 'Cronômetro Liberado (Ancião / Dev)'
                            : 'Cronômetro Liberado pelo Ancião/Dev'
                          : 'Bloqueado (Requer liberação de Ancião/Dev)'}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${
                        podeAtivarCronometro
                          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700'
                          : 'bg-amber-950/70 text-amber-300 border-amber-700'
                      }`}
                    >
                      {podeAtivarCronometro ? '🔓 Liberado' : '🔒 Bloqueado'}
                    </span>
                  </div>

                  <div className={`rounded-3xl p-6 text-center shadow-xl border ${cardStyle}`}>
                    <div
                      className={`w-48 h-48 mx-auto rounded-full border-8 flex flex-col items-center justify-center mb-5 transition ${
                        podeAtivarCronometro
                          ? isRunning
                            ? 'border-emerald-500 shadow-[0_0_24px_rgba(34,197,94,0.22)]'
                            : 'border-[#4A6B4D]'
                          : 'border-[#39473A] opacity-85'
                      }`}
                    >
                      <span className="text-[10px] uppercase tracking-widest opacity-70 mb-1">
                        {isRunning ? 'Em andamento' : podeAtivarCronometro ? 'Pronto para iniciar' : 'Bloqueado'}
                      </span>
                      <span className="text-4xl font-mono font-extrabold tracking-tight">
                        {formatTime(elapsedSeconds)}
                      </span>
                      <span className="text-[11px] text-[#8FA38B] font-semibold mt-1.5">
                        Mês: {horasComCreditos}h
                      </span>
                    </div>

                    {podeAtivarCronometro ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={alternarCronometro}
                            className="py-3 px-4 rounded-xl font-bold uppercase text-xs tracking-wider bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                          >
                            {isRunning ? '⏸ Pausar' : '▶ Iniciar'}
                          </button>
                          <button
                            type="button"
                            onClick={finalizarSessao}
                            disabled={elapsedSeconds === 0}
                            className="py-3 px-4 rounded-xl font-bold uppercase text-xs tracking-wider bg-[#EAECE9] text-[#1A261C] disabled:opacity-40 cursor-pointer"
                          >
                            ⏹ Salvar
                          </button>
                        </div>
                        {elapsedSeconds > 0 && (
                          <button
                            type="button"
                            onClick={zerarCronometroAtual}
                            className="w-full py-2 rounded-xl font-semibold text-xs bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/70 cursor-pointer"
                          >
                            ↺ Zerar Tempo do Relógio
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl p-3.5 bg-[#121A13]/60 border border-[#2F4231] text-left">
                        <p className="text-xs font-bold text-amber-300">
                          🔒 Cronômetro bloqueado para este membro
                        </p>
                        <p className="text-[11px] opacity-80 mt-0.5">
                          Um Ancião ou Desenvolvedor pode liberar o cronômetro na aba Relatórios.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className={`rounded-2xl p-3 border ${cardStyle}`}>
                      <span className="text-[10px] uppercase opacity-70 block">Horas Mês</span>
                      <strong className="text-base font-extrabold">{horasComCreditos}h</strong>
                    </div>
                    <div className={`rounded-2xl p-3 border ${cardStyle}`}>
                      <span className="text-[10px] uppercase opacity-70 block">Revisitas</span>
                      <strong className="text-base font-extrabold">{revisitas}</strong>
                    </div>
                    <div className={`rounded-2xl p-3 border ${cardStyle}`}>
                      <span className="text-[10px] uppercase opacity-70 block">Estudos</span>
                      <strong className="text-base font-extrabold">{estudos}</strong>
                    </div>
                  </div>
                </>
              ) : (
                <div className={`rounded-2xl p-4 border space-y-3 ${cardStyle}`}>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold">Participou da pregação no mês?</span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        participouPregacao
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : 'bg-[#233325] text-[#A5B8A3] border-[#3A523D]'
                      }`}
                    >
                      {participouPregacao ? '✓ Sim' : 'Não'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => alternarParticipacaoPregacao(true)}
                      className={`py-2.5 rounded-xl font-bold text-xs cursor-pointer border ${
                        participouPregacao
                          ? 'bg-[#466044] text-white border-emerald-400'
                          : 'bg-[#121A13]/60 text-[#A5B8A3] border-[#2F4231]'
                      }`}
                    >
                      ✓ Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => alternarParticipacaoPregacao(false)}
                      className={`py-2.5 rounded-xl font-bold text-xs cursor-pointer border ${
                        !participouPregacao
                          ? 'bg-[#2E3E30] text-white border-[#648C61]'
                          : 'bg-[#121A13]/60 text-[#A5B8A3] border-[#2F4231]'
                      }`}
                    >
                      ✕ Não
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('campo')}
                className={`w-full rounded-2xl p-3.5 border flex items-center justify-between text-left transition hover:border-emerald-500/70 cursor-pointer ${cardStyle}`}
              >
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-extrabold block">
                    Aba Dedicada de Campo
                  </span>
                  <strong className="text-xs text-white">
                    {ehPioneiro
                      ? `Calendário • Créditos (${creditosDoMes}h) • ${anotacoesDoMembro.length} Anotações`
                      : `Revisitas • Estudos • ${anotacoesDoMembro.length} Anotações`}
                  </strong>
                </div>
                <span className="text-xs font-bold text-emerald-300">Abrir →</span>
              </button>
            </div>
          )}

          {abaEfetiva === 'campo' && (
            <div className="space-y-3.5">
              {ehPioneiro && podeVerMyService && (
                <div className={`rounded-2xl p-4 border space-y-3 ${cardStyle}`}>
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-extrabold block">
                        My Service • Metas e Calendário
                      </span>
                      <strong className="text-xs">
                        {formatRoleLabel(currentUser.role)} • Meta Mensal {metaMensal}h / Anual {metaAnual}h
                      </strong>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 font-bold">
                      {progressoPercentual}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#121A13]/50 border border-[#2F4231]">
                      <span className="text-[10px] opacity-75 block">Faltam no Mês</span>
                      <strong className="text-sm text-amber-300">{faltamNoMes}h</strong>
                      <span className="text-[10px] opacity-70 block">
                        Feitas: {horasComCreditos}h / {metaMensal}h
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#121A13]/50 border border-[#2F4231]">
                      <span className="text-[10px] opacity-75 block">Faltam no Ano</span>
                      <strong className="text-sm text-emerald-300">{faltamNoAno}h</strong>
                      <span className="text-[10px] opacity-70 block">
                        Feitas: {horasAnoAcumuladas}h / {metaAnual}h
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center text-[11px] mb-2">
                      <span className="font-bold">Calendário • {MES_ATUAL}</span>
                      <span className="text-[#8FA38B]">Dia {diaSelecionadoCalendario}</span>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
                      {Array.from({ length: DIAS_MES }, (_, idx) => {
                        const dia = idx + 1;
                        const infoDia = resumoPorDia[dia];
                        const temHoras = infoDia.horas > 0;
                        const selecionado = diaSelecionadoCalendario === dia;
                        return (
                          <button
                            key={dia}
                            type="button"
                            onClick={() => setDiaSelecionadoCalendario(dia)}
                            className={`py-1 px-0.5 rounded-lg font-semibold transition cursor-pointer flex flex-col items-center leading-tight ${
                              selecionado
                                ? 'bg-[#466044] text-white ring-1 ring-emerald-300'
                                : temHoras
                                ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                                : 'bg-[#121A13]/40 text-[#A5B8A3] hover:bg-[#233325]'
                            }`}
                          >
                            <span>{dia}</span>
                            <span className="text-[9px] opacity-90">
                              {temHoras ? `${infoDia.horas}h` : '-'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-[11px] opacity-90 mt-2 bg-[#121A13]/50 border border-[#2F4231] px-3 py-2 rounded-xl flex justify-between items-center gap-2">
                      <div>
                        <strong className="block text-white">
                          Dia {diaSelecionadoCalendario} • {infoDiaSelecionado.horas}h marcadas
                        </strong>
                        <span className="text-[10px] opacity-75">
                          Toque para ajustar ou remover as horas deste dia
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {infoDiaSelecionado.horas > 0 && (
                          <button
                            type="button"
                            onClick={() => removerHorasDoDiaNoCalendario(diaSelecionadoCalendario)}
                            className="px-2 py-1 rounded-lg bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                          >
                            ✕ Remover dia
                          </button>
                        )}
                        <span className="text-xs font-extrabold text-emerald-300">
                          {infoDiaSelecionado.horas}h
                        </span>
                      </div>
                    </div>

                    <form onSubmit={aplicarHorasDigitadasNoDia} className="mt-2.5 flex gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder={`Horas no dia ${diaSelecionadoCalendario} (ex: 1 ou 1.5)`}
                        value={horasDiaInput}
                        onChange={(e) => setHorasDiaInput(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#466044] hover:bg-[#537150] text-white text-xs font-bold cursor-pointer"
                      >
                        Salvar dia
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {ehPioneiro && (
                <div className={`rounded-2xl p-4 border space-y-2.5 ${cardStyle}`}>
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-sky-400 font-extrabold block">
                        Créditos de Horas • Mês Atual
                      </span>
                      <strong className="text-sm text-white">{creditosDoMes}h de crédito</strong>
                    </div>

                    {creditosDoMes > 0 && (
                      <button
                        type="button"
                        onClick={limparCreditosHoras}
                        className="px-2.5 py-1 rounded-lg bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                      >
                        ✕ Zerar créditos
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] opacity-80">
                    Total com créditos: <strong className="text-emerald-300">{horasComCreditos}h</strong>{' '}
                    (Horas: {horasSalvas}h + Créditos: {creditosDoMes}h)
                  </p>

                  <form onSubmit={salvarCreditoHoras} className="flex gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Adicionar horas de crédito (ex: 1 ou 2.5)"
                      value={creditoInput}
                      onChange={(e) => setCreditoInput(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#121A13] border border-[#3A523D] text-white text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#466044] hover:bg-[#537150] text-white text-xs font-bold cursor-pointer"
                    >
                      + Adicionar
                    </button>
                  </form>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className={`border rounded-xl p-3 flex items-center justify-between ${cardStyle}`}>
                  <span className="text-xs font-semibold">Revisitas: {revisitas}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setRevisitas(Math.max(0, revisitas - 1))}
                      className="w-7 h-7 rounded-lg bg-[#253526] text-white font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevisitas(revisitas + 1)}
                      className="w-7 h-7 rounded-lg bg-[#466044] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className={`border rounded-xl p-3 flex items-center justify-between ${cardStyle}`}>
                  <span className="text-xs font-semibold">Estudos: {estudos}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setEstudos(Math.max(0, estudos - 1))}
                      className="w-7 h-7 rounded-lg bg-[#253526] text-white font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => setEstudos(estudos + 1)}
                      className="w-7 h-7 rounded-lg bg-[#466044] text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className={`rounded-2xl p-4 border space-y-3 ${cardStyle}`}>
                <div className="flex justify-between items-center gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-[#8FA38B] font-extrabold block">
                      Caderno de Campo • PostgreSQL
                    </span>
                    <strong className="text-xs">
                      Estudantes e Revisitas ({anotacoesDoMembro.length})
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showNoteForm) {
                        setShowNoteForm(false);
                        setEditingNoteId(null);
                      } else {
                        abrirNovaAnotacao();
                      }
                    }}
                    className="text-[11px] bg-[#466044] hover:bg-[#537150] text-white px-2.5 py-1.5 rounded-xl font-bold cursor-pointer"
                  >
                    {showNoteForm ? '✕ Fechar' : '+ Anotar'}
                  </button>
                </div>

                {showNoteForm && (
                  <form
                    onSubmit={salvarAnotacaoCampo}
                    className="p-3 rounded-xl bg-[#121A13]/60 border border-[#2F4231] space-y-2.5 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNoteType('revisita')}
                        className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                          noteType === 'revisita'
                            ? 'bg-sky-700 text-white border-sky-300'
                            : 'bg-[#121A13] text-[#A5B8A3] border-[#3A523D]'
                        }`}
                      >
                        🔄 Revisita
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteType('estudante')}
                        className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                          noteType === 'estudante'
                            ? 'bg-emerald-700 text-white border-emerald-300'
                            : 'bg-[#121A13] text-[#A5B8A3] border-[#3A523D]'
                        }`}
                      >
                        📖 Estudante
                      </button>
                    </div>

                    <div>
                      <label className="block mb-1 text-[#A5B8A3]">Nome da pessoa:</label>
                      <input
                        type="text"
                        required
                        placeholder="Nome do morador / estudante"
                        value={notePersonName}
                        onChange={(e) => setNotePersonName(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>

                    <div>
                      <label className="block mb-1 text-[#A5B8A3]">Lugar / Endereço:</label>
                      <input
                        type="text"
                        required
                        placeholder="Rua, número e referência"
                        value={notePlace}
                        onChange={(e) => setNotePlace(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>

                    <div>
                      <label className="block mb-1 text-[#A5B8A3]">Onde parou:</label>
                      <input
                        type="text"
                        placeholder="Publicação, lição e parágrafo"
                        value={noteStoppedAt}
                        onChange={(e) => setNoteStoppedAt(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>

                    <div>
                      <label className="block mb-1 text-[#A5B8A3]">Descrição do que foi falado:</label>
                      <textarea
                        rows={2}
                        placeholder="Resumo da conversa e próximo assunto"
                        value={noteTopicDiscussed}
                        onChange={(e) => setNoteTopicDiscussed(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingNote}
                      className="w-full py-2 rounded-lg font-bold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white cursor-pointer"
                    >
                      {savingNote
                        ? 'Salvando...'
                        : editingNoteId
                        ? '💾 Atualizar no Banco'
                        : '💾 Salvar no Banco'}
                    </button>
                  </form>
                )}

                {anotacoesDoMembro.length > 0 ? (
                  <div className="space-y-2">
                    {anotacoesDoMembro.map((item) => {
                      const ehEstudante = item.type === 'estudante';
                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl bg-[#121A13]/45 border border-[#2F4231] space-y-1.5 text-xs"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                    ehEstudante
                                      ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                                      : 'bg-sky-950 text-sky-300 border-sky-700'
                                  }`}
                                >
                                  {ehEstudante ? '📖 Estudante' : '🔄 Revisita'}
                                </span>
                                <strong className="text-sm text-white">{item.personName}</strong>
                              </div>
                              <p className="text-[11px] text-[#A5B8A3] mt-0.5">
                                📍 {item.place} • <span className="opacity-75">{item.updatedAt}</span>
                              </p>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => abrirEdicaoAnotacao(item)}
                                className="px-2 py-0.5 rounded bg-[#253526] hover:bg-[#314733] text-white border border-[#4A634C] text-[10px] font-bold cursor-pointer"
                              >
                                ✏️
                              </button>
                              <button
                                type="button"
                                onClick={() => removerAnotacaoCampo(item.id)}
                                className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>

                          {item.stoppedAt && (
                            <div className="px-2.5 py-1 rounded-lg bg-[#1A261C] border border-[#2F4231] text-[11px] text-amber-200">
                              🔖 <strong>Onde parou:</strong> {item.stoppedAt}
                            </div>
                          )}

                          {item.topicDiscussed && (
                            <p className="text-[11px] text-[#EAECE9]/90 leading-relaxed">
                              💬 {item.topicDiscussed}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] opacity-75 text-center py-2">
                    Nenhuma anotação ainda. Toque em <strong>+ Anotar</strong> para registrar o lugar, onde parou e o que foi falado.
                  </p>
                )}
              </div>
            </div>
          )}

          {abaEfetiva === 'escalas' && (
            <div className="relative space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('inicio')}
                  className="w-9 h-9 rounded-full bg-[#1E201E] border border-[#343834] flex items-center justify-center text-white text-base font-bold cursor-pointer shrink-0"
                >
                  ‹
                </button>

                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => listaSemanasDisponiveis.length > 0 && setShowWeekModal(!showWeekModal)}
                    className="bg-transparent hover:bg-[#1E261F] text-white text-sm font-extrabold px-3 py-1 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>
                      {semanaSelecionada ? semanaSelecionada.weekLabel : 'Sem semanas cadastradas'}
                    </span>
                    {listaSemanasDisponiveis.length > 0 && (
                      <span className="text-xs text-[#A5B8A3]">⌄</span>
                    )}
                  </button>
                  {semanaSelecionada && (
                    <span className="text-[10px] text-[#8FA38B]">
                      {isSemanaAtualVigente ? (
                        '● Semana atual (automática)'
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setHasManualWeekOverride(false);
                            setSelectedWeekIndex(autoWeekIdx);
                          }}
                          className="text-[#C89B3C] underline cursor-pointer"
                        >
                          Voltar para semana atual
                        </button>
                      )}
                    </span>
                  )}
                </div>

                {podeEnviarDesignacoes ? (
                  subAbaEscalasEfetiva === 'fim_de_semana' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowWeekModal(false);
                        setShowWeekendEditor((prev) => !prev);
                      }}
                      className="text-[11px] bg-[#466044] hover:bg-[#537150] text-white px-2.5 py-1.5 rounded-xl font-bold cursor-pointer shrink-0"
                    >
                      {showWeekendEditor ? '✕ Fechar' : '✏️ Editar'}
                    </button>
                  ) : subAbaEscalasEfetiva === 'meio_de_semana' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowWeekModal(false);
                        if (showNewMidweekForm) {
                          setShowNewMidweekForm(false);
                          setEditingMidweekId(null);
                        } else {
                          setEditingMidweekId(null);
                          setShowNewMidweekForm(true);
                        }
                      }}
                      className="text-[11px] bg-[#466044] hover:bg-[#537150] text-white px-2.5 py-1.5 rounded-xl font-bold cursor-pointer shrink-0"
                    >
                      {showNewMidweekForm ? '✕ Fechar' : '+ Semana'}
                    </button>
                  ) : (
                    <div className="w-9" />
                  )
                ) : (
                  <div className="w-9" />
                )}
              </div>

              {showWeekModal && listaSemanasDisponiveis.length > 0 && (
                <div
                  className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
                  onClick={() => setShowWeekModal(false)}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-72 max-h-[75vh] overflow-y-auto rounded-3xl bg-[#252625] border border-[#3C3E3C] p-4 shadow-2xl space-y-2"
                  >
                    {listaSemanasDisponiveis.map((m, idx) => {
                      const isSelected = idx === indiceSeguro;
                      const isAuto = idx === autoWeekIdx;
                      const linhas = formatWeekTwoLines(m.weekLabel);
                      return (
                        <button
                          key={`${m.id}-${idx}`}
                          type="button"
                          onClick={() => escolherSemanaNoModal(idx)}
                          className={`w-full py-2.5 px-3 rounded-2xl flex items-center justify-center relative text-center transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#363836] text-white font-bold'
                              : 'text-[#EAECE9] hover:bg-[#2F312F]'
                          }`}
                        >
                          {isSelected && (
                            <span className="absolute left-4 text-sm font-extrabold text-white">✓</span>
                          )}
                          <div className="leading-snug text-[15px]">
                            <span className="block">{linhas.top}</span>
                            {linhas.bottom && <span className="block">{linhas.bottom}</span>}
                            {isAuto && (
                              <span className="text-[10px] text-[#C89B3C] font-bold uppercase block">
                                Semana Atual
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {podeEnviarDesignacoes && (
                      <button
                        type="button"
                        disabled={importingNextWeeks}
                        onClick={() => void importarProximasSemanasJw()}
                        className="w-full mt-2 py-2.5 px-3 rounded-2xl bg-[#466044] hover:bg-[#537150] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        {importingNextWeeks
                          ? '⏳ Importando do JW...'
                          : '+ Puxar Próximas Semanas (JW)'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                className={`grid ${
                  podeVerHistoricoPartes ? 'grid-cols-4' : 'grid-cols-3'
                } border-b border-[#2F4231] text-[10px] font-extrabold uppercase tracking-wider`}
              >
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('meio_de_semana')}
                  className={`py-2.5 text-center border-b-2 transition cursor-pointer ${
                    subAbaEscalasEfetiva === 'meio_de_semana'
                      ? 'border-[#C89B3C] text-[#C89B3C]'
                      : 'border-transparent text-[#8FA38B]'
                  }`}
                >
                  Meio Sem.
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('fim_de_semana')}
                  className={`py-2.5 text-center border-b-2 transition cursor-pointer ${
                    subAbaEscalasEfetiva === 'fim_de_semana'
                      ? 'border-[#C89B3C] text-[#C89B3C]'
                      : 'border-transparent text-[#8FA38B]'
                  }`}
                >
                  Fim Sem.
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleSubTab('servico')}
                  className={`py-2.5 text-center border-b-2 transition cursor-pointer ${
                    subAbaEscalasEfetiva === 'servico'
                      ? 'border-[#C89B3C] text-[#C89B3C]'
                      : 'border-transparent text-[#8FA38B]'
                  }`}
                >
                  Serviço
                </button>
                {podeVerHistoricoPartes && (
                  <button
                    type="button"
                    onClick={() => setScheduleSubTab('historico')}
                    className={`py-2.5 text-center border-b-2 transition cursor-pointer ${
                      subAbaEscalasEfetiva === 'historico'
                        ? 'border-[#C89B3C] text-[#C89B3C]'
                        : 'border-transparent text-[#8FA38B]'
                    }`}
                  >
                    Histórico
                  </button>
                )}
              </div>

              {showNewMidweekForm && podeEnviarDesignacoes && subAbaEscalasEfetiva === 'meio_de_semana' && (
                <form onSubmit={salvarReuniaoMeioSemana} className={`rounded-2xl p-4 border space-y-2.5 text-xs ${cardStyle}`}>
                  <h3 className="font-bold text-sm text-emerald-400">
                    {editingMidweekId ? 'Editar Reunião' : 'Nova Semana no PostgreSQL'}
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block mb-1 opacity-80">Intervalo da Semana:</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 14–20 de dez. de 2026"
                        value={mwWeekLabel}
                        onChange={(e) => setMwWeekLabel(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 opacity-80">Data da Reunião:</label>
                      <input
                        type="text"
                        placeholder="Ex: quarta-feira, 16 de dezembro"
                        value={mwMeetingDay}
                        onChange={(e) => setMwMeetingDay(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block mb-1 opacity-80">Leitura Bíblica:</label>
                      <input
                        type="text"
                        placeholder="Ex: EZEQUIEL 5-6"
                        value={mwBibleReading}
                        onChange={(e) => setMwBibleReading(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 opacity-80">Cântico Inicial:</label>
                      <input
                        type="text"
                        placeholder="Ex: Cântico 49"
                        value={mwOpeningSong}
                        onChange={(e) => setMwOpeningSong(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block mb-1 opacity-80">Presidente:</label>
                      <input
                        type="text"
                        required
                        placeholder="Nome"
                        value={mwChairman}
                        onChange={(e) => setMwChairman(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 opacity-80">Oração Inicial:</label>
                      <input
                        type="text"
                        placeholder="Nome"
                        value={mwOpeningPrayer}
                        onChange={(e) => setMwOpeningPrayer(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 opacity-80">Oração Final:</label>
                      <input
                        type="text"
                        placeholder="Nome"
                        value={mwClosingPrayer}
                        onChange={(e) => setMwClosingPrayer(e.target.value)}
                        className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Cântico Final"
                    value={mwClosingSong}
                    onChange={(e) => setMwClosingSong(e.target.value)}
                    className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer"
                  >
                    💾 Salvar Semana no PostgreSQL
                  </button>
                </form>
              )}

              {subAbaEscalasEfetiva === 'meio_de_semana' && (
                <div className="space-y-4">
                  {switchingWeek ? (
                    <div className="py-16 flex justify-center items-center">
                      <div className="w-6 h-6 border-2 border-[#A5B8A3] border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : semanaSelecionada ? (
                    <div className="space-y-4">
                      {/* Cabeçalho limpo no padrão do app */}
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <h2 className="text-xl font-extrabold text-white leading-snug">
                            {parteCabecalho
                              ? parteCabecalho.title.split(' • ')[0]
                              : semanaSelecionada.weekLabel}
                          </h2>
                          {parteCabecalho && parteCabecalho.title.includes(' • ') && (
                            <p className="text-sm font-extrabold uppercase tracking-wide text-[#C89B3C] mt-0.5">
                              {parteCabecalho.title.split(' • ')[1]}
                            </p>
                          )}
                        </div>
                        {podeEnviarDesignacoes && (
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <button
                              type="button"
                              onClick={() => abrirEdicaoReuniaoMeioSemana(semanaSelecionada)}
                              className="px-2.5 py-1 rounded-lg bg-[#253526] hover:bg-[#314733] text-white border border-[#4A634C] text-[10px] font-bold cursor-pointer"
                            >
                              ✏️ Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => removerReuniaoMeioSemana(semanaSelecionada.id)}
                              className="px-2 py-1 rounded-lg bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                            >
                              🗑️
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Presidência / Cântico / Oração Inicial */}
                      <div className="space-y-2.5 text-sm border-b border-[#2F4231] pb-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] uppercase tracking-wider text-[#8FA38B] block">
                              Presidente
                            </span>
                            <div className="flex items-center gap-1.5">
                              {semanaSelecionada.chairman ? (
                                podeVerHistoricoPartes ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirHistoricoDaPessoa(semanaSelecionada.chairman)}
                                    className="text-white hover:text-[#C89B3C] font-bold text-base text-left cursor-pointer"
                                  >
                                    {semanaSelecionada.chairman}
                                  </button>
                                ) : (
                                  <strong className="text-white font-bold text-base">
                                    {semanaSelecionada.chairman}
                                  </strong>
                                )
                              ) : (
                                <span className="text-sm italic text-[#8FA38B]">Sem nome</span>
                              )}
                              {podeEnviarDesignacoes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void editarPessoaDaReuniao(
                                      semanaSelecionada,
                                      'chairman',
                                      undefined,
                                      'Presidente',
                                      semanaSelecionada.chairman
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-[#1A261C] hover:bg-[#253526] text-[#A5B8A3] border border-[#2F4231] text-[10px] cursor-pointer"
                                  title="Editar Presidente"
                                >
                                  ✏️
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge('Meio de Semana', 'Presidente da Reunião')}
                            {renderInlineTimerControls(
                              'Meio de Semana',
                              'cabecalho::presidente',
                              'Presidente da Reunião',
                              semanaSelecionada.chairman,
                              3
                            )}
                          </div>
                        </div>

                        {parteCabecalho?.description && (
                          <p className="text-sm font-bold text-[#EAECE9]">{parteCabecalho.description}</p>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] uppercase tracking-wider text-[#8FA38B] block">
                              Oração inicial
                            </span>
                            <div className="flex items-center gap-1.5">
                              {semanaSelecionada.openingPrayer ? (
                                podeVerHistoricoPartes ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirHistoricoDaPessoa(semanaSelecionada.openingPrayer)}
                                    className="text-white hover:text-[#C89B3C] font-bold text-base text-left cursor-pointer"
                                  >
                                    {semanaSelecionada.openingPrayer}
                                  </button>
                                ) : (
                                  <strong className="text-white font-bold text-base">
                                    {semanaSelecionada.openingPrayer}
                                  </strong>
                                )
                              ) : (
                                <span className="text-sm italic text-[#8FA38B]">Sem nome</span>
                              )}
                              {podeEnviarDesignacoes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void editarPessoaDaReuniao(
                                      semanaSelecionada,
                                      'openingPrayer',
                                      undefined,
                                      'Oração Inicial',
                                      semanaSelecionada.openingPrayer
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-[#1A261C] hover:bg-[#253526] text-[#A5B8A3] border border-[#2F4231] text-[10px] cursor-pointer"
                                  title="Editar Oração Inicial"
                                >
                                  ✏️
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge('Meio de Semana', 'Oração Inicial')}
                            {renderInlineTimerControls(
                              'Meio de Semana',
                              'cabecalho::oracao-inicial',
                              'Oração Inicial',
                              semanaSelecionada.openingPrayer,
                              2
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Seções coloridas no padrão contínuo */}
                      {[
                        { label: 'Tesouros da Palavra de Deus', bg: '#387482', items: partesTesouros },
                        { label: 'Faça Seu Melhor no Ministério', bg: '#99732C', items: partesMinisterio },
                        { label: 'Nossa Vida Cristã', bg: '#8F2D2B', items: partesVidaCrista },
                      ].map((secao) =>
                        secao.items.length > 0 ? (
                          <div key={secao.label} className="space-y-3">
                            <div
                              style={{ backgroundColor: secao.bg }}
                              className="text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md"
                            >
                              {secao.label}
                            </div>
                            <div className="space-y-3 px-1">
                              {secao.items.map((item, idx) => {
                                const isSongOnly = item.title.toUpperCase().startsWith('CÂNTICO');
                                const timerKey = `${secao.label}::${item.title}`;
                                return (
                                  <div
                                    key={`${secao.label}-${idx}`}
                                    className="space-y-0.5 pb-2.5 border-b border-[#2F4231]/60 last:border-0"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p
                                        className={
                                          isSongOnly
                                            ? 'text-sm font-extrabold text-white leading-snug'
                                            : 'text-sm text-[#A5B8A3] leading-snug'
                                        }
                                      >
                                        {item.title}{' '}
                                        {item.description ? (
                                          <span className="text-[#EAECE9]/80">{item.description}</span>
                                        ) : (
                                          ''
                                        )}
                                      </p>
                                      {!isSongOnly && (
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {renderSavedBadge('Meio de Semana', item.title)}
                                          {renderInlineTimerControls(
                                            'Meio de Semana',
                                            timerKey,
                                            item.title,
                                            item.assignee,
                                            item.description || item.title
                                          )}
                                        </div>
                                      )}
                                    </div>
                                    {!isSongOnly && (
                                      <div className="flex items-center gap-1.5">
                                        {item.assignee ? (
                                          podeVerHistoricoPartes ? (
                                            <button
                                              type="button"
                                              onClick={() => abrirHistoricoDaPessoa(item.assignee)}
                                              className="block text-base font-extrabold text-white hover:text-[#C89B3C] text-left cursor-pointer"
                                            >
                                              {item.assignee}
                                            </button>
                                          ) : (
                                            <p className="text-base font-extrabold text-white">
                                              {item.assignee}
                                            </p>
                                          )
                                        ) : (
                                          <span className="text-sm italic text-[#8FA38B]">Sem nome</span>
                                        )}
                                        {podeEnviarDesignacoes && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void editarPessoaDaReuniao(
                                                semanaSelecionada,
                                                'part',
                                                item.section,
                                                item.title,
                                                item.assignee
                                              )
                                            }
                                            className="px-1.5 py-0.5 rounded bg-[#1A261C] hover:bg-[#253526] text-[#A5B8A3] border border-[#2F4231] text-[10px] cursor-pointer"
                                            title="Editar designado"
                                          >
                                            ✏️
                                          </button>
                                        )}
                                      </div>
                                    )}
                                    {item.assistant && (
                                      podeVerHistoricoPartes ? (
                                        <button
                                          type="button"
                                          onClick={() => abrirHistoricoDaPessoa(item.assistant!)}
                                          className="block text-sm font-semibold text-[#8FA38B] hover:text-white text-left cursor-pointer"
                                        >
                                          {item.assistant}
                                        </button>
                                      ) : (
                                        <p className="text-sm font-semibold text-[#8FA38B]">
                                          {item.assistant}
                                        </p>
                                      )
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : null
                      )}

                      {/* Cântico Final e Oração Final */}
                      <div className="space-y-2.5 pt-2 border-t border-[#2F4231] text-sm px-1">
                        {canticoFinalTexto && (
                          <p className="text-sm font-extrabold text-white">{canticoFinalTexto}</p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[11px] uppercase tracking-wider text-[#8FA38B] block">
                              Oração final
                            </span>
                            <div className="flex items-center gap-1.5">
                              {semanaSelecionada.closingPrayer ? (
                                podeVerHistoricoPartes ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirHistoricoDaPessoa(semanaSelecionada.closingPrayer)}
                                    className="text-white hover:text-[#C89B3C] font-bold text-base text-left cursor-pointer"
                                  >
                                    {semanaSelecionada.closingPrayer}
                                  </button>
                                ) : (
                                  <strong className="text-white font-bold text-base">
                                    {semanaSelecionada.closingPrayer}
                                  </strong>
                                )
                              ) : (
                                <span className="text-sm italic text-[#8FA38B]">Sem nome</span>
                              )}
                              {podeEnviarDesignacoes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void editarPessoaDaReuniao(
                                      semanaSelecionada,
                                      'closingPrayer',
                                      undefined,
                                      'Oração Final',
                                      semanaSelecionada.closingPrayer
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-[#1A261C] hover:bg-[#253526] text-[#A5B8A3] border border-[#2F4231] text-[10px] cursor-pointer"
                                  title="Editar Oração Final"
                                >
                                  ✏️
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge('Meio de Semana', 'Oração Final')}
                            {renderInlineTimerControls(
                              'Meio de Semana',
                              'rodape::oracao-final',
                              'Oração Final',
                              semanaSelecionada.closingPrayer,
                              2
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Áudio/Vídeo & Indicadores */}
                      {partesAudioIndicadores.length > 0 && (
                        <div className="space-y-2.5 pt-2">
                          <div className="bg-[#3B7A57] text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md">
                            Áudio/Vídeo & Indicadores
                          </div>
                          <div className="space-y-2 px-1">
                            {partesAudioIndicadores.map((item, idx) => (
                              <div key={`av-${idx}`} className="space-y-0.5">
                                <span className="text-[11px] text-[#8FA38B] block">{item.title}</span>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-base text-white">
                                    {item.assignee ? (
                                      <strong className="font-extrabold">{item.assignee}</strong>
                                    ) : (
                                      <span className="text-sm italic text-[#8FA38B]">Sem nome</span>
                                    )}{' '}
                                    {item.description && (
                                      <em className="text-sm font-normal text-[#A5B8A3] italic">
                                        {item.description}
                                      </em>
                                    )}
                                  </p>
                                  {podeEnviarDesignacoes && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void editarPessoaDaReuniao(
                                          semanaSelecionada,
                                          'part',
                                          item.section,
                                          item.title,
                                          item.assignee
                                        )
                                      }
                                      className="px-1.5 py-0.5 rounded bg-[#1A261C] hover:bg-[#253526] text-[#A5B8A3] border border-[#2F4231] text-[10px] cursor-pointer"
                                      title="Editar designado"
                                    >
                                      ✏️
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className={`rounded-2xl p-4 border text-xs space-y-3 text-center ${cardStyle}`}>
                      <p className="opacity-85">
                        Nenhuma semana do meio de semana cadastrada no PostgreSQL ainda.
                      </p>
                      {podeEnviarDesignacoes && (
                        <button
                          type="button"
                          disabled={importingSampleWeek}
                          onClick={importarSemanaAtualEzequiel}
                          className="w-full py-2.5 rounded-xl font-bold bg-[#C89B3C] hover:bg-[#d8ab4c] text-[#121A13] cursor-pointer disabled:opacity-50"
                        >
                          {importingSampleWeek
                            ? 'Carregando...'
                            : '📥 Carregar Semana 14–20 de dez. de 2026 (Ezequiel 5-6)'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {subAbaEscalasEfetiva === 'fim_de_semana' && (
                <div className="space-y-4">
                  {switchingWeek ? (
                    <div className="py-16 flex justify-center items-center">
                      <div className="w-6 h-6 border-2 border-[#A5B8A3] border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : (
                    <>
                      {showWeekendEditor && podeEnviarDesignacoes && (
                        <div className={`rounded-2xl p-4 border space-y-2.5 text-xs ${cardStyle}`}>
                          <h3 className="font-bold text-sm text-emerald-400">
                            Editar Fim de Semana • {semanaSelecionada?.weekLabel || chaveSemanaAtual}
                          </h3>
                          <div>
                            <label className="block mb-1 opacity-80">Data da reunião:</label>
                            <input
                              type="text"
                              placeholder="Ex: sábado, 19 de dezembro de 2026"
                              value={dadosFimDeSemana.meetingDate}
                              onChange={(e) =>
                                salvarFimDeSemanaLocal({
                                  ...dadosFimDeSemana,
                                  meetingDate: e.target.value,
                                })
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div>
                            <label className="block mb-1 opacity-80">Presidente:</label>
                            <input
                              type="text"
                              placeholder="Nome do presidente"
                              value={dadosFimDeSemana.chairman}
                              onChange={(e) =>
                                salvarFimDeSemanaLocal({
                                  ...dadosFimDeSemana,
                                  chairman: e.target.value,
                                })
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div>
                            <label className="block mb-1 opacity-80">Tema do Discurso Público:</label>
                            <input
                              type="text"
                              placeholder="Título do discurso"
                              value={dadosFimDeSemana.publicTalkTitle}
                              onChange={(e) =>
                                salvarFimDeSemanaLocal({
                                  ...dadosFimDeSemana,
                                  publicTalkTitle: e.target.value,
                                })
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Orador Local:</label>
                              <input
                                type="text"
                                placeholder="Nome do orador"
                                value={dadosFimDeSemana.publicTalkSpeaker}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    publicTalkSpeaker: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Origem / Congregação:</label>
                              <input
                                type="text"
                                placeholder="Congregação"
                                value={dadosFimDeSemana.publicTalkOrigin}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    publicTalkOrigin: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Cântico Sentinela:</label>
                              <input
                                type="text"
                                placeholder="Cântico inicial"
                                value={dadosFimDeSemana.watchtowerSongStart}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    watchtowerSongStart: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Leitor de A Sentinela:</label>
                              <input
                                type="text"
                                placeholder="Nome do leitor"
                                value={dadosFimDeSemana.watchtowerReader}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    watchtowerReader: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block mb-1 opacity-80">Tema de A Sentinela:</label>
                            <input
                              type="text"
                              placeholder="Título do estudo"
                              value={dadosFimDeSemana.watchtowerTitle}
                              onChange={(e) =>
                                salvarFimDeSemanaLocal({
                                  ...dadosFimDeSemana,
                                  watchtowerTitle: e.target.value,
                                })
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div>
                            <label className="block mb-1 opacity-80">Cântico Final Sentinela:</label>
                            <input
                              type="text"
                              placeholder="Cântico final"
                              value={dadosFimDeSemana.watchtowerSongEnd}
                              onChange={(e) =>
                                salvarFimDeSemanaLocal({
                                  ...dadosFimDeSemana,
                                  watchtowerSongEnd: e.target.value,
                                })
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Orador Fora:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.awaySpeaker}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    awaySpeaker: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Local Discurso Fora:</label>
                              <input
                                type="text"
                                placeholder="Congregação"
                                value={dadosFimDeSemana.awayLocation}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    awayLocation: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Data e Hora Fora:</label>
                              <input
                                type="text"
                                placeholder="Data e horário"
                                value={dadosFimDeSemana.awayDateTime}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    awayDateTime: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Tema Fora:</label>
                              <input
                                type="text"
                                placeholder="Título do discurso"
                                value={dadosFimDeSemana.awayTalkTitle}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    awayTalkTitle: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Áudio:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.audioPerson}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    audioPerson: e.target.value,
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Mic. Volante 1:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.mics[0]?.name || ''}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    mics: [
                                      {
                                        name: e.target.value,
                                        role: dadosFimDeSemana.mics[0]?.role || 'Palco e Microfone',
                                      },
                                      dadosFimDeSemana.mics[1] || {
                                        name: '',
                                        role: 'Microfone',
                                      },
                                    ],
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Mic. Volante 2:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.mics[1]?.name || ''}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    mics: [
                                      dadosFimDeSemana.mics[0] || {
                                        name: '',
                                        role: 'Palco e Microfone',
                                      },
                                      {
                                        name: e.target.value,
                                        role: dadosFimDeSemana.mics[1]?.role || 'Microfone',
                                      },
                                    ],
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block mb-1 opacity-80">Indicador Interno:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.attendants[0]?.name || ''}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    attendants: [
                                      { name: e.target.value, role: 'Interno' },
                                      dadosFimDeSemana.attendants[1] || {
                                        name: '',
                                        role: 'Externo',
                                      },
                                    ],
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                            <div>
                              <label className="block mb-1 opacity-80">Indicador Externo:</label>
                              <input
                                type="text"
                                placeholder="Nome"
                                value={dadosFimDeSemana.attendants[1]?.name || ''}
                                onChange={(e) =>
                                  salvarFimDeSemanaLocal({
                                    ...dadosFimDeSemana,
                                    attendants: [
                                      dadosFimDeSemana.attendants[0] || {
                                        name: '',
                                        role: 'Interno',
                                      },
                                      { name: e.target.value, role: 'Externo' },
                                    ],
                                  })
                                }
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="space-y-3">
                        <h2 className="text-xl font-extrabold text-white leading-snug">
                          {dadosFimDeSemana.meetingDate || 'Fim de Semana sem programação'}
                        </h2>
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-xs text-[#A5B8A3] block">Presidente</span>
                            <strong className="text-base font-extrabold text-white">
                              {dadosFimDeSemana.chairman || '—'}
                            </strong>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge('Fim de Semana', 'Presidente (Fim de Semana)')}
                            {renderInlineTimerControls(
                              'Fim de Semana',
                              'fds::presidente',
                              'Presidente (Fim de Semana)',
                              dadosFimDeSemana.chairman,
                              3
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="bg-[#387482] text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md flex justify-between items-center gap-2">
                          <span>Discurso Público</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge(
                              'Fim de Semana',
                              dadosFimDeSemana.publicTalkTitle || 'Discurso Público'
                            )}
                            {renderInlineTimerControls(
                              'Fim de Semana',
                              'fds::discurso-publico',
                              dadosFimDeSemana.publicTalkTitle || 'Discurso Público',
                              dadosFimDeSemana.publicTalkSpeaker,
                              30
                            )}
                          </div>
                        </div>
                        <p className="text-base font-extrabold text-white leading-snug pt-0.5">
                          {dadosFimDeSemana.publicTalkTitle || '—'}
                        </p>
                        <p className="text-base font-extrabold text-white">
                          {dadosFimDeSemana.publicTalkSpeaker || '—'}
                        </p>
                        {dadosFimDeSemana.publicTalkOrigin && (
                          <p className="text-sm text-[#BDBFBD]">{dadosFimDeSemana.publicTalkOrigin}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="bg-[#2D6A5B] text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md flex justify-between items-center gap-2">
                          <span>Estudo de A Sentinela</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderSavedBadge(
                              'Fim de Semana',
                              dadosFimDeSemana.watchtowerTitle || 'Estudo de A Sentinela'
                            )}
                            {renderInlineTimerControls(
                              'Fim de Semana',
                              'fds::sentinela',
                              dadosFimDeSemana.watchtowerTitle || 'Estudo de A Sentinela',
                              dadosFimDeSemana.watchtowerReader,
                              60
                            )}
                          </div>
                        </div>
                        {dadosFimDeSemana.watchtowerSongStart && (
                          <p className="text-sm font-extrabold text-white pt-0.5">
                            {dadosFimDeSemana.watchtowerSongStart}
                          </p>
                        )}
                        <p className="text-base font-extrabold text-white leading-snug">
                          {dadosFimDeSemana.watchtowerTitle || '—'}
                        </p>
                        <div className="pt-0.5">
                          <span className="text-xs text-[#A5B8A3] block">Leitor de A Sentinela</span>
                          <strong className="text-base font-extrabold text-white">
                            {dadosFimDeSemana.watchtowerReader || '—'}
                          </strong>
                        </div>
                        {dadosFimDeSemana.watchtowerSongEnd && (
                          <p className="text-sm font-extrabold text-white pt-0.5">
                            {dadosFimDeSemana.watchtowerSongEnd}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="bg-[#8F2D2B] text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md">
                          Discursos Fora
                        </div>
                        <p className="text-base font-extrabold text-white pt-0.5">
                          {dadosFimDeSemana.awaySpeaker || '—'}
                        </p>
                        {dadosFimDeSemana.awayLocation && (
                          <p className="text-sm text-[#BDBFBD]">{dadosFimDeSemana.awayLocation}</p>
                        )}
                        {dadosFimDeSemana.awayDateTime && (
                          <p className="text-sm text-[#BDBFBD]">{dadosFimDeSemana.awayDateTime}</p>
                        )}
                        {dadosFimDeSemana.awayTalkTitle && (
                          <p className="text-sm text-[#BDBFBD]">{dadosFimDeSemana.awayTalkTitle}</p>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <div className="bg-[#3B7A57] text-white font-extrabold text-xs uppercase tracking-wider px-3 py-1.5 rounded-md">
                          Áudio/Vídeo & Indicadores
                        </div>

                        <div>
                          <span className="text-xs text-[#A5B8A3] block">Áudio</span>
                          <p className="text-base text-white">
                            <strong className="font-extrabold">
                              {dadosFimDeSemana.audioPerson || '—'}
                            </strong>{' '}
                            <em className="text-sm font-normal text-[#BDBFBD] italic">
                              Áudio e Vídeo
                            </em>
                          </p>
                        </div>

                        <div>
                          <span className="text-xs text-[#A5B8A3] block">Microfone Volante</span>
                          <div className="space-y-0.5">
                            {dadosFimDeSemana.mics.map((m, i) => (
                              <p key={`mic-${i}`} className="text-base text-white">
                                <strong className="font-extrabold">{m.name || '—'}</strong>{' '}
                                <em className="text-sm font-normal text-[#BDBFBD] italic">
                                  {m.role}
                                </em>
                              </p>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="text-xs text-[#A5B8A3] block">Indicador</span>
                          <div className="space-y-0.5">
                            {dadosFimDeSemana.attendants.map((att, i) => (
                              <p key={`att-${i}`} className="text-base text-white">
                                <strong className="font-extrabold">{att.name || '—'}</strong>{' '}
                                <em className="text-sm font-normal text-[#BDBFBD] italic">
                                  {att.role}
                                </em>
                              </p>
                            ))}
                          </div>
                        </div>
                      </div>

                      {podeEnviarDesignacoes && (
                        <div className={`rounded-2xl p-3 border space-y-2 text-xs ${cardStyle}`}>
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-[#8FA38B] uppercase text-[10px]">
                              Designações no BD ({escalas.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowNewAssignmentForm((prev) => !prev)}
                              className="text-[10px] bg-[#466044] text-white px-2 py-0.5 rounded font-bold cursor-pointer"
                            >
                              {showNewAssignmentForm ? '✕ Fechar' : '+ Designação'}
                            </button>
                          </div>

                          {showNewAssignmentForm && (
                            <form onSubmit={criarNovaEscalaNoBanco} className="space-y-2 pt-1">
                              <input
                                type="text"
                                required
                                placeholder="Cargo / Parte (ex: Discurso Público)"
                                value={novoCargo}
                                onChange={(e) => setNovoCargo(e.target.value)}
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                              <input
                                type="text"
                                placeholder="Tema do discurso..."
                                value={novoTemaDiscurso}
                                onChange={(e) => setNovoTemaDiscurso(e.target.value)}
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  required
                                  placeholder="Data e hora"
                                  value={novaDataEscala}
                                  onChange={(e) => setNovaDataEscala(e.target.value)}
                                  className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                                />
                                <input
                                  type="text"
                                  value={novoLocalEscala}
                                  onChange={(e) => setNovoLocalEscala(e.target.value)}
                                  className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                                />
                              </div>
                              <select
                                value={membroDesignadoId}
                                onChange={(e) => setMembroDesignadoId(e.target.value)}
                                className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                              >
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name} ({m.serviceGroup})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="submit"
                                className="w-full py-2 rounded-lg font-bold bg-emerald-700 text-white cursor-pointer"
                              >
                                💾 Salvar no PostgreSQL
                              </button>
                            </form>
                          )}

                          {escalas.map((item) => {
                            const nomeResponsavel = item.member?.name || 'Membro';
                            const isMine = item.memberId === currentUser.id;
                            const isConfirmado = item.status === 'confirmado';
                            return (
                              <div
                                key={item.id}
                                className="p-2.5 rounded-xl bg-[#121A13]/50 border border-[#2F4231] flex justify-between items-center gap-2"
                              >
                                <div>
                                  <strong className="text-white block">{item.cargo}</strong>
                                  <span className="opacity-75">
                                    {item.data} • {nomeResponsavel}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  {isMine && !isConfirmado && (
                                    <button
                                      type="button"
                                      onClick={() => confirmarEscalaNoBanco(item.id)}
                                      className="px-2 py-0.5 rounded bg-[#466044] text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      ✓ Confirmar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => removerEscalaNoBanco(item.id)}
                                    className="px-2 py-0.5 rounded bg-red-950/90 text-red-200 text-[10px] font-bold cursor-pointer"
                                  >
                                    🗑️
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {subAbaEscalasEfetiva === 'servico' && (
                <div className="space-y-4">
                  <div className={`rounded-2xl p-3.5 border space-y-3 ${cardStyle}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-extrabold block">
                          Módulo Consolidado • 1:N
                        </span>
                        <strong className="text-xs text-white">
                          Serviços e Grupos de Saída de Campo
                        </strong>
                      </div>
                      <div className="flex gap-1 bg-[#121A13]/70 p-1 rounded-xl border border-[#2F4231]">
                        <button
                          type="button"
                          onClick={() => setSubAbaServico('servicos')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            subAbaServico === 'servicos'
                              ? 'bg-[#466044] text-white'
                              : 'text-[#A5B8A3]'
                          }`}
                        >
                          Serviços ({servicosList.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubAbaServico('grupos')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            subAbaServico === 'grupos'
                              ? 'bg-[#466044] text-white'
                              : 'text-[#A5B8A3]'
                          }`}
                        >
                          Grupos Campo ({todosGruposCampo.length})
                        </button>
                      </div>
                    </div>

                    {subAbaServico === 'servicos' ? (
                      <div className="space-y-3 text-xs">
                        {podeEnviarDesignacoes && (
                          <form
                            onSubmit={criarServicoConsolidado}
                            className="p-2.5 rounded-xl bg-[#121A13]/50 border border-[#2F4231] space-y-2"
                          >
                            <input
                              type="text"
                              required
                              placeholder="Nome do Serviço (ex: Saída de Campo)"
                              value={novoServicoNome}
                              onChange={(e) => setNovoServicoNome(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                            <input
                              type="text"
                              placeholder="Descrição (opcional)"
                              value={novoServicoDescricao}
                              onChange={(e) => setNovoServicoDescricao(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                            <button
                              type="submit"
                              className="w-full py-2 rounded-lg font-bold bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                            >
                              + Adicionar Serviço
                            </button>
                          </form>
                        )}

                        <div className="space-y-2">
                          {servicosList.map((srv) => {
                            const estaEditando = editingServicoId === srv.id;

                            return (
                              <div
                                key={srv.id}
                                className="p-3 rounded-xl bg-[#121A13]/45 border border-[#2F4231] space-y-2"
                              >
                                {estaEditando ? (
                                  <form
                                    onSubmit={(e) => salvarEdicaoServico(e, srv.id)}
                                    className="space-y-2"
                                  >
                                    <input
                                      type="text"
                                      required
                                      value={editServicoNome}
                                      onChange={(e) => setEditServicoNome(e.target.value)}
                                      placeholder="Nome do Serviço"
                                      className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                                    />
                                    <input
                                      type="text"
                                      value={editServicoDescricao}
                                      onChange={(e) => setEditServicoDescricao(e.target.value)}
                                      placeholder="Descrição (opcional)"
                                      className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                                    />
                                    <div className="flex gap-1.5">
                                      <button
                                        type="submit"
                                        className="flex-1 py-1.5 rounded-lg font-bold bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                                      >
                                        💾 Salvar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={cancelarEdicaoServico}
                                        className="px-3 py-1.5 rounded-lg font-bold bg-[#253526] hover:bg-[#314733] text-[#A5B8A3] border border-[#3A523D] cursor-pointer"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <>
                                    <div className="flex justify-between items-start gap-2">
                                      <div>
                                        <strong className="text-sm text-white block">{srv.nome}</strong>
                                        {srv.descricao && (
                                          <p className="text-[11px] opacity-80 mt-0.5">{srv.descricao}</p>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700 font-bold">
                                          {(srv.gruposSaidaCampo || []).length} grupo(s)
                                        </span>

                                        {podeEnviarDesignacoes && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => iniciarEdicaoServico(srv)}
                                              className="px-2 py-0.5 rounded bg-[#253526] hover:bg-[#314733] text-white border border-[#4A634C] text-[10px] font-bold cursor-pointer"
                                            >
                                              ✏️ Editar
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => removerServicoConsolidado(srv.id)}
                                              className="px-2 py-1 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                                            >
                                              🗑️
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    {(srv.gruposSaidaCampo || []).length > 0 && (
                                      <div className="flex flex-wrap gap-1.5 pt-1">
                                        {(srv.gruposSaidaCampo || []).map((grp) => (
                                          <span
                                            key={grp.id}
                                            className="text-[10px] px-2 py-0.5 rounded-full bg-[#233325] text-emerald-200 border border-[#3A523D]"
                                          >
                                            🌿 {grp.nome}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        {podeEnviarDesignacoes && (
                          <form
                            onSubmit={criarGrupoSaidaCampoConsolidado}
                            className="p-2.5 rounded-xl bg-[#121A13]/50 border border-[#2F4231] space-y-2"
                          >
                            <select
                              value={novoGrupoServicoId}
                              onChange={(e) => setNovoGrupoServicoId(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            >
                              {servicosList.length === 0 ? (
                                <option value="">
                                  Serviço: Saída de Campo (será criado automaticamente)
                                </option>
                              ) : (
                                servicosList.map((srv) => (
                                  <option key={srv.id} value={srv.id}>
                                    Serviço: {srv.nome}
                                  </option>
                                ))
                              )}
                            </select>
                            <input
                              type="text"
                              required
                              placeholder="Nome do Grupo de Saída de Campo"
                              value={novoGrupoNome}
                              onChange={(e) => setNovoGrupoNome(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                            <input
                              type="text"
                              placeholder="Observações / ponto de saída (opcional)"
                              value={novoGrupoDescricao}
                              onChange={(e) => setNovoGrupoDescricao(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                            <button
                              type="submit"
                              className="w-full py-2 rounded-lg font-bold bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                            >
                              + Adicionar Grupo de Saída de Campo
                            </button>
                          </form>
                        )}

                        <div className="space-y-2">
                          {todosGruposCampo.map((grp) => (
                            <div
                              key={grp.id}
                              className="p-3 rounded-xl bg-[#121A13]/45 border border-[#2F4231] flex justify-between items-center gap-2"
                            >
                              <div>
                                <strong className="text-white block">{grp.nome}</strong>
                                <span className="text-[10px] text-emerald-300 block">
                                  Serviço: {grp.servicoNome}
                                </span>
                                {grp.descricao && (
                                  <span className="text-[11px] opacity-80 block mt-0.5">
                                    {grp.descricao}
                                  </span>
                                )}
                              </div>
                              {podeEnviarDesignacoes && (
                                <button
                                  type="button"
                                  onClick={() => removerGrupoSaidaCampoConsolidado(grp.servicoId, grp.id)}
                                  className="px-2 py-1 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer shrink-0"
                                >
                                  🗑️
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center">
                    <h2 className="text-xs uppercase tracking-widest text-[#8FA38B] font-bold">
                      Limpeza da Semana ({cleaningSchedules.length})
                    </h2>
                    {podeEnviarDesignacoes && (
                      <button
                        type="button"
                        onClick={() => setShowNewCleaningForm(!showNewCleaningForm)}
                        className="text-[11px] bg-[#466044] hover:bg-[#537150] text-white px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                      >
                        {showNewCleaningForm ? '✕ Fechar' : '+ Limpeza'}
                      </button>
                    )}
                  </div>

                  {showNewCleaningForm && podeEnviarDesignacoes && (
                    <form
                      onSubmit={criarEscalaLimpeza}
                      className={`rounded-2xl p-4 border space-y-2.5 text-xs ${cardStyle}`}
                    >
                      <h3 className="font-bold text-sm text-emerald-400">Nova Escala de Limpeza</h3>
                      <div>
                        <label className="block mb-1 opacity-80">Semana:</label>
                        <input
                          type="text"
                          required
                          placeholder="Semana da limpeza"
                          value={cleanWeekLabel}
                          onChange={(e) => setCleanWeekLabel(e.target.value)}
                          className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                        />
                      </div>
                      <div>
                        <label className="block mb-1 opacity-80">Grupo Responsável:</label>
                        <input
                          type="text"
                          required
                          placeholder="Nome do grupo responsável"
                          value={cleanGroupName}
                          onChange={(e) => setCleanGroupName(e.target.value)}
                          className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                        />
                      </div>
                      <div>
                        <label className="block mb-1 opacity-80">Observações:</label>
                        <input
                          type="text"
                          placeholder="Observações (opcional)"
                          value={cleanNotes}
                          onChange={(e) => setCleanNotes(e.target.value)}
                          className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer"
                      >
                        💾 Salvar Escala de Limpeza
                      </button>
                    </form>
                  )}

                  {cleaningSchedules.map((clean) => (
                    <div key={clean.id} className={`rounded-2xl p-4 border ${cardStyle}`}>
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#8FA38B] font-bold block">
                            {clean.weekLabel}
                          </span>
                          <h3 className="font-bold text-sm text-white mt-0.5">🧹 {clean.groupName}</h3>
                          {clean.notes && <p className="text-xs opacity-80 mt-1">{clean.notes}</p>}
                        </div>
                        {podeEnviarDesignacoes && (
                          <button
                            type="button"
                            onClick={() => removerEscalaLimpeza(clean.id)}
                            className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                          >
                            🗑️
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {podeVerHistoricoPartes && subAbaEscalasEfetiva === 'historico' && (
                <div className="space-y-3.5 text-xs">
                  <div className={`rounded-2xl p-4 border space-y-3 ${cardStyle}`}>
                    <div className="flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-[#C89B3C] font-extrabold block">
                          Anciãos e Desenvolvedores • PostgreSQL
                        </span>
                        <strong className="text-sm text-white">
                          Histórico de Partes por Pessoa ({pessoasComHistorico.length})
                        </strong>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        {pessoaAtivaHistorico && (
                          <>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700">
                              Publicador:{' '}
                              {registrosPessoaHistorico.filter((r) => r.roleType === 'Publicador').length}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-sky-950 text-sky-300 border border-sky-700">
                              Ajudante:{' '}
                              {registrosPessoaHistorico.filter((r) => r.roleType === 'Ajudante').length}
                            </span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setHistPersonName(pessoaAtivaHistorico || '');
                            setShowManualHistoryForm((prev) => !prev);
                          }}
                          className="px-3 py-1 rounded-xl bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                        >
                          {showManualHistoryForm ? '✕ Fechar' : '+ Registrar Parte'}
                        </button>
                      </div>
                    </div>

                    {showManualHistoryForm && (
                      <form
                        onSubmit={salvarHistoricoManualNoBanco}
                        className="p-3 rounded-xl bg-[#121A13]/60 border border-[#2F4231] space-y-2.5"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                              Nome da Pessoa:
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="Nome do publicador"
                              value={histPersonName}
                              onChange={(e) => setHistPersonName(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                              Data / Semana:
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="Ex: 16/12/2026"
                              value={histDateStr}
                              onChange={(e) => setHistDateStr(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                              Parte / Designação:
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="Ex: Leitura da Bíblia"
                              value={histPartTitle}
                              onChange={(e) => setHistPartTitle(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                              Função:
                            </label>
                            <select
                              value={histRoleType}
                              onChange={(e) =>
                                setHistRoleType(e.target.value as 'Publicador' | 'Ajudante')
                              }
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            >
                              <option value="Publicador">Publicador</option>
                              <option value="Ajudante">Ajudante</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                              Com quem fez (opcional):
                            </label>
                            <input
                              type="text"
                              placeholder="Nome do parceiro"
                              value={histPartner}
                              onChange={(e) => setHistPartner(e.target.value)}
                              className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingManualHistory}
                          className="w-full py-2 rounded-lg font-bold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white cursor-pointer"
                        >
                          {savingManualHistory ? 'Salvando...' : '💾 Salvar Registro no PostgreSQL'}
                        </button>
                      </form>
                    )}

                    {pessoasComHistorico.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                            Buscar Pessoa:
                          </label>
                          <input
                            type="text"
                            placeholder="Digite o nome..."
                            value={historySearchTerm}
                            onChange={(e) => setHistorySearchTerm(e.target.value)}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase text-[#8FA38B] font-bold mb-1">
                            Pessoa Selecionada:
                          </label>
                          <select
                            value={pessoaAtivaHistorico}
                            onChange={(e) => setSelectedHistoryPerson(e.target.value)}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white font-semibold"
                          >
                            {pessoasFiltradasHistorico.map((nome) => (
                              <option key={nome} value={nome}>
                                {nome} ({(historicoPorPessoa[nome] || []).length} parte(s))
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <p className="opacity-75 text-center py-3">
                        Nenhum registro no histórico ainda. Clique em <strong>+ Registrar Parte</strong> para começar do zero.
                      </p>
                    )}
                  </div>

                  {pessoaAtivaHistorico && (
                    <div className={`rounded-2xl border overflow-hidden ${cardStyle}`}>
                      <div className="px-4 py-2.5 bg-[#121A13]/60 border-b border-[#2F4231] flex justify-between items-center">
                        <strong className="text-sm text-white">{pessoaAtivaHistorico}</strong>
                        <span className="text-[11px] text-[#A5B8A3]">
                          {registrosPessoaHistorico.length} registro(s)
                        </span>
                      </div>

                      {registrosPessoaHistorico.length === 0 ? (
                        <p className="opacity-75 text-center py-6">
                          Nenhuma parte registrada para esta pessoa.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-[#121A13]/80 text-[#A5B8A3] uppercase text-[10px] tracking-wider border-b border-[#2F4231]">
                                <th className="py-2.5 px-3">Quando</th>
                                <th className="py-2.5 px-3">Parte</th>
                                <th className="py-2.5 px-3">Função</th>
                                <th className="py-2.5 px-3">Com quem fez</th>
                                <th className="py-2.5 px-3 text-right">Ação</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#2F4231]/70">
                              {registrosPessoaHistorico.map((reg, idx) => {
                                const ehAjudante = reg.roleType === 'Ajudante';
                                return (
                                  <tr
                                    key={`${reg.id || reg.weekLabel}-${reg.partTitle}-${idx}`}
                                    className="hover:bg-[#121A13]/40 transition"
                                  >
                                    <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                      <strong className="text-white block">{reg.weekLabel}</strong>
                                      <span className="text-[11px] text-[#A5B8A3]">
                                        {reg.meetingDate}
                                      </span>
                                    </td>

                                    <td className="py-2.5 px-3 align-top">
                                      <span className="font-bold text-white block">
                                        {reg.partTitle}
                                      </span>
                                      <span className="text-[10px] text-[#8FA38B]">
                                        {reg.section}
                                      </span>
                                    </td>

                                    <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                      <span
                                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                          ehAjudante
                                            ? 'bg-sky-950 text-sky-300 border-sky-700'
                                            : 'bg-emerald-950 text-emerald-300 border-emerald-700'
                                        }`}
                                      >
                                        {ehAjudante ? 'Ajudante' : 'Publicador'}
                                      </span>
                                    </td>

                                    <td className="py-2.5 px-3 align-top">
                                      {reg.partner ? (
                                        <div>
                                          <span className="text-[10px] text-[#8FA38B] block">
                                            {ehAjudante ? 'Titular' : 'Ajudante'}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => abrirHistoricoDaPessoa(reg.partner!)}
                                            className="font-bold text-[#C89B3C] hover:underline cursor-pointer text-left"
                                          >
                                            {reg.partner}
                                          </button>
                                        </div>
                                      ) : (
                                        <span className="opacity-60">—</span>
                                      )}
                                    </td>

                                    <td className="py-2.5 px-3 align-top text-right">
                                      {reg.id ? (
                                        <button
                                          type="button"
                                          onClick={() => removerHistoricoManualDoBanco(reg.id!)}
                                          className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                                        >
                                          🗑️
                                        </button>
                                      ) : (
                                        <span className="text-[10px] opacity-50">Auto</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {abaEfetiva === 'territorios' && podeVerTerritorios && (
            <div className="space-y-3">
              <div className="flex justify-between items-center gap-2">
                <h2 className="text-xs uppercase tracking-widest text-[#8FA38B] font-bold">
                  Mapa de Territórios • Horto ({areasDesenhadas.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setModoDesenhoMouse(!modoDesenhoMouse);
                      setDraftPoints([]);
                    }}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                      modoDesenhoMouse
                        ? 'bg-sky-700 hover:bg-sky-600 text-white border-sky-300'
                        : 'bg-[#253526] hover:bg-[#314733] text-white border-[#4A634C]'
                    }`}
                  >
                    {modoDesenhoMouse ? '✋ Mover Mapa' : '🖱️ Marcar Quadra'}
                  </button>
                  <button
                    type="button"
                    onClick={centralizarMapaNoHorto}
                    className="text-[11px] bg-[#253526] hover:bg-[#314733] border border-[#4A634C] text-white px-2.5 py-1 rounded-lg font-semibold cursor-pointer"
                  >
                    🎯 Centralizar
                  </button>
                </div>
              </div>

              {modoDesenhoMouse && (
                <div
                  className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 text-[11px] ${cardStyle}`}
                >
                  <span className="text-[#A5B8A3]">
                    Esquinas marcadas: <strong className="text-white">{draftPoints.length} / 4</strong>
                  </span>
                  <div className="flex gap-1.5">
                    {draftPoints.length > 0 && (
                      <button
                        type="button"
                        onClick={limparEsquinasRascunho}
                        className="px-2 py-1 rounded bg-[#253526] text-[#EAECE9] font-semibold cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                    {draftPoints.length >= 3 && (
                      <button
                        type="button"
                        onClick={fecharQuadraManual}
                        className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        ✓ Fechar Quadra
                      </button>
                    )}
                  </div>
                </div>
              )}

              <TerritoryMap
                areasDesenhadas={areasDesenhadas}
                areasSelecionadasMouse={areasSelecionadasMouse}
                activeAreaId={activeAreaId}
                modoDesenhoMouse={modoDesenhoMouse}
                draftPoints={draftPoints}
                focoCoords={focoMapa}
                onAddCornerPoint={adicionarEsquinaQuadra}
              />

              {quadraAtiva && (
                <div
                  className={`rounded-2xl p-3.5 border border-sky-400/80 space-y-2.5 ${cardStyle}`}
                >
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-extrabold text-sky-300">
                      🎯 Selecionada: {quadraAtiva.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveAreaId(null)}
                      className="text-[11px] px-2 py-0.5 rounded bg-[#253526] text-[#A5B8A3] cursor-pointer"
                    >
                      ✕ Fechar
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => definirMesesAreaDesenhada(quadraAtiva.id, 1)}
                      className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                        (quadraAtiva.months ?? 1) === 1
                          ? 'bg-emerald-700 text-white border-emerald-300'
                          : 'bg-[#121A13]/60 text-emerald-300 border-emerald-800/70'
                      }`}
                    >
                      🟢 1m
                    </button>
                    <button
                      type="button"
                      onClick={() => definirMesesAreaDesenhada(quadraAtiva.id, 2)}
                      className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                        (quadraAtiva.months ?? 1) === 2
                          ? 'bg-yellow-600 text-white border-yellow-200'
                          : 'bg-[#121A13]/60 text-yellow-300 border-yellow-800/70'
                      }`}
                    >
                      🟡 2m
                    </button>
                    <button
                      type="button"
                      onClick={() => definirMesesAreaDesenhada(quadraAtiva.id, 3)}
                      className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                        (quadraAtiva.months ?? 1) >= 3
                          ? 'bg-red-700 text-white border-red-300'
                          : 'bg-[#121A13]/60 text-red-300 border-red-800/70'
                      }`}
                    >
                      🔴 3m
                    </button>
                    <button
                      type="button"
                      onClick={() => definirMesesAreaDesenhada(quadraAtiva.id, 0)}
                      className={`py-1.5 rounded-lg font-bold border cursor-pointer ${
                        (quadraAtiva.months ?? 1) === 0
                          ? 'bg-slate-600 text-white border-slate-300'
                          : 'bg-[#121A13]/60 text-slate-300 border-slate-700'
                      }`}
                    >
                      ⚪ Livre
                    </button>
                  </div>
                </div>
              )}

              {areasDesenhadas.length > 0 ? (
                <div className={`rounded-2xl p-3.5 border space-y-2.5 ${cardStyle}`}>
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold">
                      Quadras ({areasSelecionadasMouse.length} selecionadas p/ trabalhar)
                    </span>
                    <span className="text-[10px] text-[#8FA38B]">Use 🎨 Cor</span>
                  </div>
                  <div className="space-y-2">
                    {areasDesenhadas.map((area) => {
                      const mesesArea = area.months ?? 1;
                      const isVermelho = mesesArea >= 3;
                      const isAmarelo = mesesArea === 2;
                      const isVerde = mesesArea === 1;
                      const escolhida = areasSelecionadasMouse.includes(area.id);
                      const isAtiva = activeAreaId === area.id;

                      const bordaClasse = isAtiva
                        ? 'border-sky-400 bg-sky-950/30 ring-1 ring-sky-400'
                        : isVermelho
                        ? 'border-red-500 bg-red-950/35'
                        : isAmarelo
                        ? 'border-yellow-500/80 bg-yellow-950/20'
                        : isVerde
                        ? 'border-emerald-500/80 bg-emerald-950/20'
                        : 'border-[#2F4231] bg-[#121A13]/45';

                      const badgeClasse = isVermelho
                        ? 'bg-red-950 text-red-200 border border-red-600'
                        : isAmarelo
                        ? 'bg-yellow-950 text-yellow-200 border border-yellow-600'
                        : isVerde
                        ? 'bg-emerald-950 text-emerald-200 border border-emerald-600'
                        : 'bg-slate-800 text-slate-200 border border-slate-600';

                      return (
                        <div
                          key={area.id}
                          className={`p-2.5 rounded-xl border space-y-2 text-xs transition ${bordaClasse}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex-1 text-left font-bold text-white truncate">
                              {escolhida ? '✓ ' : ''}
                              {area.label} •{' '}
                              <span className="opacity-85">
                                {mesesArea > 0
                                  ? `${mesesArea} ${mesesArea === 1 ? 'mês' : 'meses'}`
                                  : 'Livre'}
                              </span>
                            </span>

                            <button
                              type="button"
                              onClick={() => alternarSelecaoAreaMouse(area.id)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer shrink-0 ${
                                escolhida
                                  ? 'bg-sky-700 text-white border-sky-300'
                                  : 'bg-[#253526] text-[#A5B8A3] border-[#3A523D]'
                              }`}
                            >
                              {escolhida ? '✓ Selecionada' : 'Selecionar'}
                            </button>

                            <button
                              type="button"
                              onClick={() => pedirCorQuadra(area.id)}
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#2E3E30] hover:bg-[#3A523D] text-emerald-200 border border-[#4A634C] cursor-pointer shrink-0"
                            >
                              🎨 Cor
                            </button>

                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badgeClasse}`}
                            >
                              {isVermelho
                                ? '🔴 3m'
                                : isAmarelo
                                ? '🟡 2m'
                                : isVerde
                                ? '🟢 1m'
                                : '⚪ Livre'}
                            </span>

                            <button
                              type="button"
                              onClick={() => removerAreaDesenhada(area.id)}
                              className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer shrink-0"
                            >
                              🗑️
                            </button>
                          </div>

                          {isVermelho && (
                            <div className="p-2 rounded-lg bg-red-950/90 border border-red-500 text-red-100 text-[11px] font-bold">
                              🚨 Aviso: Esta quadra chegou a 3 meses (vermelho)!
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className={`rounded-2xl p-4 border text-xs opacity-80 text-center ${cardStyle}`}>
                  Nenhuma quadra marcada ainda. Clique em <strong>🖱️ Marcar Quadra</strong> acima e
                  toque nas 4 esquinas da quadra no mapa.
                </div>
              )}
            </div>
          )}

          {abaEfetiva === 'relatorios' && (
            <div>
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-xs uppercase tracking-widest text-[#8FA38B] font-bold">
                  Relatório {MES_ATUAL} • {currentUser.name}
                </h2>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    meuRelatorioMes
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                      : 'bg-yellow-950 text-yellow-300 border border-yellow-700'
                  }`}
                >
                  {meuRelatorioMes ? '✅ Entregue no BD' : '⏳ Pendente de envio'}
                </span>
              </div>

              <div className={`rounded-2xl p-4 border mb-4 ${cardStyle}`}>
                {ehPioneiro ? (
                  <div className="grid grid-cols-3 gap-2 text-center mb-3">
                    <div className="p-2 rounded-xl bg-[#121A13]/40">
                      <span className="text-xs opacity-75 block">Horas</span>
                      <strong className="text-lg">{horasComCreditos}h</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#121A13]/40">
                      <span className="text-xs opacity-75 block">Revisitas</span>
                      <strong className="text-lg">{revisitas}</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-[#121A13]/40">
                      <span className="text-xs opacity-75 block">Estudos</span>
                      <strong className="text-lg">{estudos}</strong>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 mb-3">
                    <div className="p-3 rounded-xl bg-[#121A13]/40 border border-[#2F4231]">
                      <span className="text-xs opacity-80 block mb-2 font-semibold">
                        Participou da pregação?
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => alternarParticipacaoPregacao(true)}
                          className={`py-2 rounded-lg font-bold text-xs cursor-pointer border ${
                            participouPregacao
                              ? 'bg-[#466044] text-white border-emerald-400'
                              : 'bg-[#121A13]/60 text-[#A5B8A3] border-[#2F4231]'
                          }`}
                        >
                          ✓ Sim
                        </button>
                        <button
                          type="button"
                          onClick={() => alternarParticipacaoPregacao(false)}
                          className={`py-2 rounded-lg font-bold text-xs cursor-pointer border ${
                            !participouPregacao
                              ? 'bg-[#2E3E30] text-white border-[#648C61]'
                              : 'bg-[#121A13]/60 text-[#A5B8A3] border-[#2F4231]'
                          }`}
                        >
                          ✕ Não
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-[#121A13]/40">
                        <span className="text-xs opacity-75 block">Revisitas</span>
                        <strong className="text-lg">{revisitas}</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[#121A13]/40">
                        <span className="text-xs opacity-75 block">Estudos</span>
                        <strong className="text-lg">{estudos}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {!ehPublicadorComum && (
                  <>
                    <label className="block text-[11px] opacity-80 mb-1">
                      Ancião para envio automático todo dia 1:
                    </label>
                    <select
                      value={selectedElderId || ancioesDisponiveis[0]?.id || ''}
                      onChange={async (e) => {
                        const novoElderId = e.target.value;
                        setSelectedElderId(novoElderId);
                        localStorage.setItem('@horto:selected_elder_id', novoElderId);
                        if (currentUser) {
                          try {
                            await fetch(`${API_URL}/members/${currentUser.id}/elder`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ elderId: novoElderId || null }),
                            });
                          } catch {
                            // Offline: fica salvo localmente
                          }
                        }
                      }}
                      className="w-full p-2.5 mb-2.5 rounded-xl bg-[#121A13] border border-[#3A523D] text-xs text-white"
                    >
                      {ancioesDisponiveis.map((anc) => (
                        <option key={anc.id} value={anc.id}>
                          {anc.name} ({formatRoleLabel(anc.role)})
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      placeholder="Observações para o Secretário (opcional)..."
                      value={observacoesRelatorio}
                      onChange={(e) => setObservacoesRelatorio(e.target.value)}
                      className="w-full p-2.5 mb-2.5 rounded-xl bg-[#121A13] border border-[#3A523D] text-xs text-white"
                    />

                    <button
                      type="button"
                      onClick={() => enviarRelatorioMensalNoBanco(horasComCreditos)}
                      className="w-full py-2.5 rounded-xl text-xs font-bold uppercase bg-[#466044] hover:bg-[#537150] text-white cursor-pointer"
                    >
                      {meuRelatorioMes
                        ? `🔄 Atualizar Relatório (${MES_ATUAL}) no Banco`
                        : `📤 Enviar Relatório (${MES_ATUAL}) ao Secretário`}
                    </button>
                  </>
                )}
              </div>

              {podeVerTodasHoras && (
                <div className={`rounded-2xl p-4 border mb-4 space-y-3 text-xs ${cardStyle}`}>
                  <div className="flex justify-between items-center gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-widest text-sky-400 font-extrabold block">
                        Assistência às Reuniões • PostgreSQL
                      </span>
                      <strong className="text-xs text-white">
                        Assistência Mensal ({attendanceList.length})
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAttendanceForm((prev) => !prev)}
                      className="text-[11px] bg-[#466044] hover:bg-[#537150] text-white px-2.5 py-1.5 rounded-xl font-bold cursor-pointer"
                    >
                      {showAttendanceForm ? '✕ Fechar' : '+ Lançar Mês'}
                    </button>
                  </div>

                  {showAttendanceForm && (
                    <form
                      onSubmit={salvarAssistenciaMensalNoBanco}
                      className="p-3 rounded-xl bg-[#121A13]/60 border border-[#2F4231] space-y-2.5"
                    >
                      <div>
                        <label className="block mb-1 text-[#A5B8A3]">Mês de Referência:</label>
                        <input
                          type="text"
                          required
                          placeholder="Ex: Dezembro de 2026"
                          value={attMonthLabel}
                          onChange={(e) => setAttMonthLabel(e.target.value)}
                          className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block mb-1 text-[#A5B8A3]">Reuniões Meio Sem.:</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={attMidweekCount}
                            onChange={(e) => setAttMidweekCount(Number(e.target.value))}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                          />
                        </div>
                        <div>
                          <label className="block mb-1 text-[#A5B8A3]">Total Meio Sem.:</label>
                          <input
                            type="number"
                            min={0}
                            required
                            placeholder="Ex: 240"
                            value={attMidweekTotal}
                            onChange={(e) => setAttMidweekTotal(e.target.value)}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block mb-1 text-[#A5B8A3]">Reuniões Fim Sem.:</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={attWeekendCount}
                            onChange={(e) => setAttWeekendCount(Number(e.target.value))}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                          />
                        </div>
                        <div>
                          <label className="block mb-1 text-[#A5B8A3]">Total Fim Sem.:</label>
                          <input
                            type="number"
                            min={0}
                            required
                            placeholder="Ex: 280"
                            value={attWeekendTotal}
                            onChange={(e) => setAttWeekendTotal(e.target.value)}
                            className="w-full p-2 rounded-lg bg-[#121A13] border border-[#3A523D] text-white"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingAttendance}
                        className="w-full py-2 rounded-lg font-bold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white cursor-pointer"
                      >
                        {savingAttendance ? 'Salvando...' : '💾 Salvar Assistência no PostgreSQL'}
                      </button>
                    </form>
                  )}

                  {attendanceList.length > 0 ? (
                    <div className="space-y-2">
                      {attendanceList.map((att) => {
                        const mediaMeio = Math.round(
                          att.midweekTotal / Math.max(1, att.midweekMeetingsCount)
                        );
                        const mediaFim = Math.round(
                          att.weekendTotal / Math.max(1, att.weekendMeetingsCount)
                        );
                        return (
                          <div
                            key={att.id}
                            className="p-3 rounded-xl bg-[#121A13]/45 border border-[#2F4231] space-y-2"
                          >
                            <div className="flex justify-between items-center">
                              <strong className="text-sm text-white">📅 {att.monthLabel}</strong>
                              <button
                                type="button"
                                onClick={() => preencherEdicaoAssistencia(att)}
                                className="px-2 py-0.5 rounded bg-[#253526] hover:bg-[#314733] text-white border border-[#4A634C] text-[10px] font-bold cursor-pointer"
                              >
                                ✏️ Editar
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                              <div className="p-2 rounded-lg bg-[#1A261C] border border-[#2F4231]">
                                <span className="text-[#A5B8A3] block">Meio de Semana</span>
                                <strong className="text-white">
                                  Média: {mediaMeio} ({att.midweekTotal} / {att.midweekMeetingsCount} reun.)
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-[#1A261C] border border-[#2F4231]">
                                <span className="text-[#A5B8A3] block">Fim de Semana</span>
                                <strong className="text-emerald-300">
                                  Média: {mediaFim} ({att.weekendTotal} / {att.weekendMeetingsCount} reun.)
                                </strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] opacity-75 text-center py-2">
                      Nenhuma assistência registrada ainda. Toque em <strong>+ Lançar Mês</strong> para registrar.
                    </p>
                  )}
                </div>
              )}

              <div className={`rounded-2xl p-4 border mb-4 space-y-2.5 text-xs ${cardStyle}`}>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8FA38B] font-bold block">
                    Grupo de Campo
                  </span>
                  <strong className="text-sm text-white">🌿 {currentUser.serviceGroup}</strong>
                </div>

                <div className="pt-2.5 border-t border-[#2F4231]">
                  <span className="text-[10px] uppercase tracking-wider text-[#8FA38B] font-bold block">
                    Escala de Limpeza
                  </span>
                  {limpezaDoMeuGrupo.length > 0 ? (
                    <div className="space-y-1.5 mt-1">
                      {limpezaDoMeuGrupo.map((item) => (
                        <div key={item.id} className="p-2 rounded-lg bg-[#121A13]/40">
                          <strong className="text-white block">🧹 {item.weekLabel}</strong>
                          {item.notes && <span className="opacity-80 block mt-0.5">{item.notes}</span>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="opacity-75 block mt-0.5">
                      Nenhuma escala de limpeza designada para {currentUser.serviceGroup} no momento.
                    </span>
                  )}
                </div>
              </div>

              {podeVerTodasHoras && (
                <div className={`rounded-2xl p-4 border mb-4 border-emerald-700/60 ${cardStyle}`}>
                  <h3 className="text-xs font-extrabold uppercase text-emerald-400 mb-2">
                    🛡️ Horas e Permissões • {MES_ATUAL} ({members.length} membros)
                  </h3>
                  <div className="space-y-2 text-xs">
                    {members.map((m) => {
                      const membroTotalPerm = isElderOrDev(m);
                      const membroPioneiro = isPioneer(m);
                      const relatorioEntregue = (m.monthlyReports || []).find(
                        (r) => r.monthYear === MES_ATUAL
                      );
                      const segMembro = (m.timeLogs || []).reduce(
                        (acc, l) => acc + l.durationSec,
                        0
                      );
                      const horasMembro = relatorioEntregue
                        ? relatorioEntregue.totalHours
                        : +(segMembro / 3600).toFixed(2);
                      const timerLiberado = membroTotalPerm || canMemberUseTimer(m);
                      const myServiceLiberado =
                        membroTotalPerm || myServiceUnlockedIds.includes(m.id);
                      const veTodasHorasMembro = membroTotalPerm || Boolean(m.canViewAllHours);
                      const enviaDesignacoesMembro = membroTotalPerm || Boolean(m.canAssignParts);

                      const confirmandoRemocao = memberToDeleteId === m.id;
                      const editandoEsteMembro = editingMemberId === m.id;

                      return (
                        <div key={m.id} className="p-2.5 rounded-lg bg-[#121A13]/40 space-y-2">
                          <div className="flex justify-between items-center gap-2">
                            <div>
                              <strong>{m.name}</strong>
                              <span className="block text-[10px] opacity-75">
                                {formatRoleLabel(m.role)} • {m.serviceGroup}
                                {membroPioneiro && (
                                  <>
                                    {' '}
                                    - Total: <strong>{horasMembro}h</strong>
                                  </>
                                )}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {relatorioEntregue ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px] font-bold">
                                  ✅ {membroPioneiro ? `${relatorioEntregue.totalHours}h • ` : ''}
                                  {relatorioEntregue.estudos} est.
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-yellow-950/70 text-yellow-300 border border-yellow-800 text-[10px]">
                                  ⏳ Aguardando
                                </span>
                              )}
                            </div>
                          </div>

                          {podeGerirPermissoes && (
                            <>
                              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#2F4231]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editandoEsteMembro) {
                                      setEditingMemberId(null);
                                    } else {
                                      abrirEdicaoMembro(m);
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-950/90 hover:bg-sky-900 text-sky-200 border border-sky-700/70 cursor-pointer"
                                >
                                  {editandoEsteMembro ? '✕ Fechar Edição' : '✏️ Editar'}
                                </button>

                                {(membroPioneiro || membroTotalPerm) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => alternarPermissaoMembro(m, 'canUseTimer')}
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                        timerLiberado
                                          ? 'bg-emerald-900/70 text-emerald-200'
                                          : 'bg-red-950/80 text-red-300'
                                      }`}
                                    >
                                      {timerLiberado
                                        ? '⏱️ Cronômetro Liberado'
                                        : '🔒 Liberar Cronômetro'}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => alternarMyServiceMembro(m.id)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                        myServiceLiberado
                                          ? 'bg-emerald-900/70 text-emerald-200'
                                          : 'bg-[#233325] text-[#A5B8A3]'
                                      }`}
                                    >
                                      {myServiceLiberado
                                        ? '📅 My Service Liberado'
                                        : '🔒 Liberar My Service'}
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() => alternarPermissaoMembro(m, 'canViewAllHours')}
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                    veTodasHorasMembro
                                      ? 'bg-emerald-900/70 text-emerald-200'
                                      : 'bg-[#233325] text-[#A5B8A3]'
                                  }`}
                                >
                                  {veTodasHorasMembro
                                    ? '👁️ Vê Todas Horas'
                                    : '👁️‍🗨️ Só Próprias Horas'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => alternarPermissaoMembro(m, 'canAssignParts')}
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                    enviaDesignacoesMembro
                                      ? 'bg-emerald-900/70 text-emerald-200'
                                      : 'bg-[#233325] text-[#A5B8A3]'
                                  }`}
                                >
                                  {enviaDesignacoesMembro
                                    ? '📋 Envia Designações'
                                    : '🚫 Não Envia Partes'}
                                </button>

                                {m.id !== currentUser.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirmandoRemocao) {
                                        setMemberToDeleteId(null);
                                        setDeletePassword('');
                                      } else {
                                        setEditingMemberId(null);
                                        setMemberToDeleteId(m.id);
                                        setDeletePassword('');
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 cursor-pointer"
                                  >
                                    {confirmandoRemocao ? '✕ Cancelar' : '🗑️ Remover'}
                                  </button>
                                )}
                              </div>

                              {editandoEsteMembro && (
                                <div className="p-2.5 rounded-lg bg-sky-950/35 border border-sky-700/70 space-y-2 text-[11px]">
                                  <p className="font-bold text-sky-300">
                                    ✏️ Editar Designação e Modalidade • {m.name}
                                  </p>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                      <label className="block text-[10px] opacity-80 mb-0.5">
                                        Nome:
                                      </label>
                                      <input
                                        type="text"
                                        value={editMemberName}
                                        onChange={(e) => setEditMemberName(e.target.value)}
                                        className="w-full px-2 py-1 rounded bg-[#121A13] border border-[#3A523D] text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] opacity-80 mb-0.5">
                                        Grupo de Campo:
                                      </label>
                                      <input
                                        type="text"
                                        value={editMemberGroup}
                                        onChange={(e) => setEditMemberGroup(e.target.value)}
                                        className="w-full px-2 py-1 rounded bg-[#121A13] border border-[#3A523D] text-white"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                      <label className="block text-[10px] opacity-80 mb-0.5">
                                        Designação:
                                      </label>
                                      <select
                                        value={editMemberDesignation}
                                        onChange={(e) => setEditMemberDesignation(e.target.value)}
                                        className="w-full px-2 py-1 rounded bg-[#121A13] border border-[#3A523D] text-white"
                                      >
                                        <option value="NENHUMA">Nenhuma (Publicador)</option>
                                        <option value="SERVO">Servo Ministerial</option>
                                        <option value="ANCIAO">Ancião</option>
                                        <option value="DESENVOLVEDOR">Desenvolvedor</option>
                                      </select>
                                    </div>

                                    <div>
                                      <label className="block text-[10px] opacity-80 mb-0.5">
                                        Modalidade:
                                      </label>
                                      <select
                                        value={editMemberModality}
                                        onChange={(e) => {
                                          const mod = e.target.value;
                                          setEditMemberModality(mod);
                                          if (mod === 'PIONEIRO_ESPECIAL') {
                                            setEditMemberGoal(100);
                                          } else if (mod === 'PIONEIRO_REGULAR') {
                                            setEditMemberGoal(50);
                                          } else if (mod === 'PIONEIRO_AUXILIAR') {
                                            setEditMemberGoal(30);
                                          } else {
                                            setEditMemberGoal(0);
                                          }
                                        }}
                                        className="w-full px-2 py-1 rounded bg-[#121A13] border border-[#3A523D] text-white"
                                      >
                                        <option value="PUBLICADOR">Publicador</option>
                                        <option value="PIONEIRO_AUXILIAR">
                                          Pioneiro Auxiliar (30h)
                                        </option>
                                        <option value="PIONEIRO_REGULAR">
                                          Pioneiro Regular (50h)
                                        </option>
                                        <option value="PIONEIRO_ESPECIAL">
                                          Pioneiro Especial (100h)
                                        </option>
                                      </select>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] opacity-80 mb-0.5">
                                      Meta Mensal (h):
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={editMemberGoal}
                                      onChange={(e) => setEditMemberGoal(Number(e.target.value))}
                                      className="w-full px-2 py-1 rounded bg-[#121A13] border border-[#3A523D] text-white"
                                    />
                                  </div>

                                  <button
                                    type="button"
                                    disabled={savingMemberEdit}
                                    onClick={() => salvarEdicaoMembro(m)}
                                    className="w-full py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[10px] disabled:opacity-50 cursor-pointer"
                                  >
                                    {savingMemberEdit
                                      ? 'Salvando...'
                                      : '💾 Salvar Alterações do Membro'}
                                  </button>
                                </div>
                              )}

                              {confirmandoRemocao && m.id !== currentUser.id && (
                                <div className="p-2 rounded-lg bg-red-950/40 border border-red-800/70 space-y-1.5">
                                  <p className="text-[10px] text-red-200 font-semibold">
                                    🔑 Digite a senha de {currentUser.name} para remover{' '}
                                    <strong>{m.name}</strong>:
                                  </p>
                                  <div className="flex gap-1.5">
                                    <input
                                      type="password"
                                      placeholder="Sua senha (PIN)"
                                      value={deletePassword}
                                      onChange={(e) => setDeletePassword(e.target.value)}
                                      className="flex-1 px-2 py-1 rounded bg-[#121A13] border border-red-800 text-white text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      disabled={deletingMember}
                                      onClick={() => confirmarRemocaoMembro(m)}
                                      className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-600 text-white text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                      {deletingMember ? '...' : 'Confirmar'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {ehPioneiro && (
                <>
                  <h3 className="text-xs uppercase tracking-widest text-[#8FA38B] mb-2 font-bold">
                    Sessões Gravadas no PostgreSQL ({logsDoBanco.length})
                  </h3>
                  <div className="space-y-2">
                    {logsDoBanco.map((s) => (
                      <div
                        key={s.id}
                        className={`rounded-xl p-3 border flex justify-between items-center gap-2 text-xs ${cardStyle}`}
                      >
                        <div>
                          <strong className="block">{s.date}</strong>
                          <span className="opacity-75">Duração: {formatTime(s.durationSec)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px]">
                            🗄️ Salvo no Neon DB
                          </span>
                          <button
                            type="button"
                            onClick={() => removerSessaoGravada(s.id)}
                            className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                          >
                            🗑️ Remover
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <nav className="mt-6 bg-[#1A261C] border border-[#2F4231] rounded-2xl p-2 flex justify-around text-[11px] text-[#A5B8A3]">
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`flex flex-col items-center px-2 py-1 rounded-xl cursor-pointer ${
              abaEfetiva === 'inicio' ? 'text-white font-bold bg-[#28382A]' : ''
            }`}
          >
            🏠<span>Início</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('campo')}
            className={`flex flex-col items-center px-2 py-1 rounded-xl cursor-pointer ${
              abaEfetiva === 'campo' ? 'text-white font-bold bg-[#28382A]' : ''
            }`}
          >
            📖<span>Campo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('escalas')}
            className={`flex flex-col items-center px-2 py-1 rounded-xl cursor-pointer ${
              abaEfetiva === 'escalas' ? 'text-white font-bold bg-[#28382A]' : ''
            }`}
          >
            📅<span>Escalas</span>
          </button>
          {podeVerTerritorios && (
            <button
              type="button"
              onClick={() => setActiveTab('territorios')}
              className={`flex flex-col items-center px-2 py-1 rounded-xl cursor-pointer ${
                abaEfetiva === 'territorios' ? 'text-white font-bold bg-[#28382A]' : ''
              }`}
            >
              🗺️<span>Mapas</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('relatorios')}
            className={`flex flex-col items-center px-2 py-1 rounded-xl cursor-pointer ${
              abaEfetiva === 'relatorios' ? 'text-white font-bold bg-[#28382A]' : ''
            }`}
          >
            📊<span>Relatórios</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
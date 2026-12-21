/* cspell:disable */
import { useState, useEffect, useRef } from 'react';
import MeetingPartTimer, { type TimerPartOption } from './MeetingPartTimer';

export interface AdminMemberProfile {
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
  timeLogs?: Array<{
    id: string;
    date: string;
    durationSec: number;
    revisitas: number;
    estudos: number;
  }>;
  monthlyReports?: Array<{
    id: string;
    monthYear: string;
    totalHours: number;
    revisitas: number;
    estudos: number;
    observacoes?: string;
    status: string;
  }>;
}

export interface AdminMidweekMeeting {
  id: string;
  weekLabel: string;
  chairman: string;
  openingPrayer: string;
  closingPrayer: string;
  partsJson: string;
}

export interface AdminServicoItem {
  id: string;
  nome: string;
  descricao?: string;
  gruposSaidaCampo?: Array<{
    id: string;
    nome: string;
    descricao?: string;
  }>;
}

export interface AdminAttendanceRecord {
  id: string;
  monthLabel: string;
  midweekMeetingsCount: number;
  midweekTotal: number;
  weekendMeetingsCount: number;
  weekendTotal: number;
}

interface MidweekPartItem {
  section: string;
  title: string;
  description?: string;
  assignee: string;
  assistant?: string;
}

interface ManualPartHistoryItem {
  id: string;
  personName: string;
  dateStr: string;
  partTitle: string;
  roleType: 'Publicador' | 'Ajudante';
  partner?: string | null;
}

interface UnifiedPersonHistoryEntry {
  id?: string;
  whenLabel: string;
  dateStr: string;
  section: string;
  partTitle: string;
  roleType: 'Publicador' | 'Ajudante';
  partner?: string;
  source: 'Reunião' | 'Manual';
}

interface AbsenceRecord {
  id: string;
  memberId: string;
  memberName: string;
  onlyPublicWitnessing: boolean;
  dateFrom: string;
  dateTo: string;
  notes: string;
}

interface WeekendScheduleAdmin {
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

interface AdminTerritoryArea {
  id: string;
  label: string;
  points?: [number, number][];
  bounds?: [[number, number], [number, number]];
  months?: number;
  assignedTo?: string;
  checkoutDate?: string;
}

interface AnnouncementItem {
  id: string;
  category: string;
  title: string;
  content: string;
  date: string;
  pinned?: boolean;
}

interface CongregationConfigData {
  congregationName: string;
  congregationNumber: string;
  cityState: string;
  circuitName: string;
  circuitOverseer: string;
  midweekScheduleText: string;
  weekendScheduleText: string;
  onlineMeetingInfo: string;
  allowPublishersEditPhone: boolean;
  hideAssignmentDecline: boolean;
  autoTerritoryMonthsAlert: number;
}

type AdminSection =
  | 'dashboard'
  | 'pessoas_todos'
  | 'pessoas_adicionar'
  | 'pessoas_em_falta'
  | 'relatorios_resumo'
  | 'relatorios_detalhes'
  | 'relatorios_medias'
  | 'designacoes_meio_semana'
  | 'designacoes_fim_semana'
  | 'designacoes_historico'
  | 'designacoes_privilegios'
  | 'designacoes_ausencias'
  | 'congregacao_grupos'
  | 'congregacao_assistencia'
  | 'congregacao_territorios'
  | 'congregacao_permissoes'
  | 'congregacao_anuncios'
  | 'congregacao_configuracoes';

type DetailSortKey = 'name' | 'serviceGroup' | 'hours' | 'estudos' | 'revisitas';

interface AdminPanelProps {
  apiUrl: string;
  currentUser: AdminMemberProfile;
  members: AdminMemberProfile[];
  midweekMeetings: AdminMidweekMeeting[];
  servicosList: AdminServicoItem[];
  attendanceList: AdminAttendanceRecord[];
  mesAtual: string;
  onRefreshData: () => Promise<void>;
  onExitAdmin: () => void;
}

const PRIVILEGIOS_LISTA = [
  'Presidente',
  'Oração',
  'Tesouros / Joias',
  'Leitura da Bíblia',
  'Iniciando Conversas',
  'Discurso / Estudo',
  'Discurso Público',
  'Leitor A Sentinela',
  'Áudio / Vídeo',
  'Microfone Volante',
  'Indicador',
  'Limpeza',
] as const;

const SECOES_REUNIAO = [
  'TESOUROS DA PALAVRA DE DEUS',
  'FAÇA SEU MELHOR NO MINISTÉRIO',
  'NOSSA VIDA CRISTÃ',
  'ÁUDIO/VÍDEO & INDICADORES',
] as const;

const CONFIG_PADRAO: CongregationConfigData = {
  congregationName: 'Congregação Horto Florestal',
  congregationNumber: '',
  cityState: 'Rio Branco - AC',
  circuitName: '',
  circuitOverseer: '',
  midweekScheduleText: 'Quarta-feira às 19h30',
  weekendScheduleText: 'Sábado às 18h00',
  onlineMeetingInfo: '',
  allowPublishersEditPhone: true,
  hideAssignmentDecline: false,
  autoTerritoryMonthsAlert: 3,
};

function getRoleTokens(role?: string | null): string[] {
  return (role || '')
    .toUpperCase()
    .split('+')
    .map((t) => t.trim())
    .filter(Boolean);
}

function parseRoleParts(role?: string | null): { designation: string; modality: string } {
  const tokens = getRoleTokens(role);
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

function buildCombinedRole(designation: string, modality: string): string {
  const d = designation.toUpperCase();
  const m = modality.toUpperCase();
  if (!d || d === 'NENHUMA' || d === 'PUBLICADOR') return m || 'PUBLICADOR';
  if (!m || m === 'PUBLICADOR') return d;
  return `${d}+${m}`;
}

function getBadges(role?: string | null): Array<{ label: string; bg: string; text: string; short: string }> {
  const tokens = getRoleTokens(role);
  const list: Array<{ label: string; bg: string; text: string; short: string }> = [];

  if (tokens.includes('ANCIAO')) {
    list.push({ label: 'Ancião', bg: '#373433', text: '#FFFFFF', short: 'A' });
  } else if (tokens.includes('SERVO') || tokens.includes('SERVO_MINISTERIAL')) {
    list.push({ label: 'Servo Ministerial', bg: '#9E8B5E', text: '#FFFFFF', short: 'SM' });
  } else if (tokens.includes('DESENVOLVEDOR') || tokens.includes('ADMIN')) {
    list.push({ label: 'Admin / Dev', bg: '#1F4D36', text: '#FFFFFF', short: 'ADM' });
  }

  if (tokens.includes('PIONEIRO_ESPECIAL')) {
    list.push({ label: 'Pioneiro Especial', bg: '#166534', text: '#FFFFFF', short: 'PE' });
  } else if (tokens.includes('PIONEIRO_REGULAR')) {
    list.push({ label: 'Pioneiro Regular', bg: '#2E7D32', text: '#FFFFFF', short: 'PR' });
  } else if (tokens.includes('PIONEIRO_AUXILIAR')) {
    list.push({ label: 'Pioneiro Auxiliar', bg: '#0369A1', text: '#FFFFFF', short: 'PA' });
  } else {
    list.push({ label: 'Publicador Batizado', bg: '#4B5563', text: '#FFFFFF', short: 'PB' });
  }

  return list;
}

function isTechnicalProfile(m: AdminMemberProfile): boolean {
  return m.id === 'local-default-member' || m.name.trim().toLowerCase() === 'administrador';
}

function parsePartsSafe(partsJson: string): MidweekPartItem[] {
  try {
    const parsed = JSON.parse(partsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeWeekKeyAdmin(label: string): string {
  const nums = label.match(/\d+/g);
  if (nums && nums.length >= 2) return `${nums[0]}-${nums[1]}`;
  return label.trim().toLowerCase() || 'semana-atual';
}

function corBarraSecao(sectionName: string): string {
  if (sectionName === 'TESOUROS DA PALAVRA DE DEUS') return '#387482';
  if (sectionName === 'FAÇA SEU MELHOR NO MINISTÉRIO') return '#99732C';
  if (sectionName === 'NOSSA VIDA CRISTÃ') return '#8F2D2B';
  return '#3B7A57';
}

function buildAdminPeopleHistoryMap(
  meetings: AdminMidweekMeeting[],
  manualRecords: ManualPartHistoryItem[]
): Record<string, UnifiedPersonHistoryEntry[]> {
  const map: Record<string, UnifiedPersonHistoryEntry[]> = {};

  const pushEntry = (rawName: string | undefined, entry: UnifiedPersonHistoryEntry) => {
    const clean = (rawName || '').trim();
    if (!clean) return;
    if (!map[clean]) map[clean] = [];
    map[clean].push(entry);
  };

  manualRecords.forEach((rec) => {
    pushEntry(rec.personName, {
      id: rec.id,
      whenLabel: 'Registro Manual',
      dateStr: rec.dateStr,
      section: 'Histórico Manual • PostgreSQL',
      partTitle: rec.partTitle,
      roleType: rec.roleType === 'Ajudante' ? 'Ajudante' : 'Publicador',
      partner: rec.partner || undefined,
      source: 'Manual',
    });
  });

  meetings.forEach((m) => {
    const partes = parsePartsSafe(m.partsJson);
    const cab = partes.find((p) => p.section === 'Cabecalho');
    const dateStr = cab?.title ? cab.title.split(' • ')[0].trim() : m.weekLabel;

    pushEntry(m.chairman, {
      whenLabel: m.weekLabel,
      dateStr,
      section: 'Presidência',
      partTitle: 'Presidente da Reunião',
      roleType: 'Publicador',
      source: 'Reunião',
    });

    pushEntry(m.openingPrayer, {
      whenLabel: m.weekLabel,
      dateStr,
      section: 'Oração',
      partTitle: 'Oração Inicial',
      roleType: 'Publicador',
      source: 'Reunião',
    });

    pushEntry(m.closingPrayer, {
      whenLabel: m.weekLabel,
      dateStr,
      section: 'Oração',
      partTitle: 'Oração Final',
      roleType: 'Publicador',
      source: 'Reunião',
    });

    partes.forEach((p) => {
      if (p.section === 'Cabecalho') return;
      if (p.section === 'ÁUDIO/VÍDEO & INDICADORES') return;

      const titular = (p.assignee || '').trim();
      const ajudante = (p.assistant || '').trim();

      if (titular) {
        pushEntry(titular, {
          whenLabel: m.weekLabel,
          dateStr,
          section: p.section,
          partTitle: p.title,
          roleType: 'Publicador',
          partner: ajudante || undefined,
          source: 'Reunião',
        });
      }

      if (ajudante) {
        pushEntry(ajudante, {
          whenLabel: m.weekLabel,
          dateStr,
          section: p.section,
          partTitle: p.title,
          roleType: 'Ajudante',
          partner: titular || undefined,
          source: 'Reunião',
        });
      }
    });
  });

  return map;
}

export default function AdminPanel({
  apiUrl,
  currentUser,
  members,
  midweekMeetings,
  servicosList,
  attendanceList,
  mesAtual,
  onRefreshData,
  onExitAdmin,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Período selecionado nos relatórios
  const [selectedReportMonth, setSelectedReportMonth] = useState<string>(mesAtual);
  const [sentToBranchByMonth, setSentToBranchByMonth] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:admin_sent_to_branch') || '{}');
    } catch {
      return {};
    }
  });

  // Filtros e ordenação — Detalhes do Mês
  const [detailHidePending, setDetailHidePending] = useState(false);
  const [detailGroupByService, setDetailGroupByService] = useState(true);
  const [detailOnlyPioneers, setDetailOnlyPioneers] = useState(false);
  const [detailSortKey, setDetailSortKey] = useState<DetailSortKey>('name');
  const [detailSortAsc, setDetailSortAsc] = useState(true);

  // Lançamento rápido administrativo de relatório
  const [quickReportMember, setQuickReportMember] = useState<AdminMemberProfile | null>(null);
  const [quickHours, setQuickHours] = useState<string>('0');
  const [quickRevisitas, setQuickRevisitas] = useState<string>('0');
  const [quickEstudos, setQuickEstudos] = useState<string>('0');
  const [quickObs, setQuickObs] = useState<string>('Participou da pregação: Sim');
  const [savingQuickReport, setSavingQuickReport] = useState(false);

  // Designações (Meio de Semana, Fim de Semana, Privilégios, Ausências)
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>('');
  const [showNewWeekBox, setShowNewWeekBox] = useState(false);
  const [newWeekLabel, setNewWeekLabel] = useState('');
  const [newMeetingDate, setNewMeetingDate] = useState('');
  const [newBibleReading, setNewBibleReading] = useState('');
  const [newOpeningSong, setNewOpeningSong] = useState('');
  const [newClosingSong, setNewClosingSong] = useState('');
  const [newChairman, setNewChairman] = useState('');
  const [newOpeningPrayer, setNewOpeningPrayer] = useState('');
  const [newClosingPrayer, setNewClosingPrayer] = useState('');
  const [savingWeek, setSavingWeek] = useState(false);

  // Nova / Editar Parte dentro da semana selecionada
  const [showPartForm, setShowPartForm] = useState(false);
  const [editingPartIndex, setEditingPartIndex] = useState<number | null>(null);
  const [partSection, setPartSection] = useState<string>(SECOES_REUNIAO[0]);
  const [partTitle, setPartTitle] = useState('');
  const [partDuration, setPartDuration] = useState('10 min');
  const [partAssignee, setPartAssignee] = useState('');
  const [partAssistant, setPartAssistant] = useState('');
  const [savingPart, setSavingPart] = useState(false);

  // Histórico de Partes por Pessoa (PostgreSQL + Semanas)
  const [manualHistoryList, setManualHistoryList] = useState<ManualPartHistoryItem[]>([]);
  const [selectedHistoryPerson, setSelectedHistoryPerson] = useState<string>('');
  const [historyFilterSearch, setHistoryFilterSearch] = useState<string>('');
  const [historyFilterRole, setHistoryFilterRole] = useState<'TODOS' | 'Publicador' | 'Ajudante'>('TODOS');
  const [showAddHistoryForm, setShowAddHistoryForm] = useState<boolean>(false);
  const [histFormPerson, setHistFormPerson] = useState<string>('');
  const [histFormDate, setHistFormDate] = useState<string>('');
  const [histFormPart, setHistFormPart] = useState<string>('');
  const [histFormRole, setHistFormRole] = useState<'Publicador' | 'Ajudante'>('Publicador');
  const [histFormPartner, setHistFormPartner] = useState<string>('');
  const [savingHistoryRecord, setSavingHistoryRecord] = useState<boolean>(false);

  useEffect(() => {
    let ativo = true;
    const buscarHistoricoManual = async () => {
      try {
        const res = await fetch(`${apiUrl}/parts-history`);
        if (!res.ok || !ativo) return;
        const dados: ManualPartHistoryItem[] = await res.json();
        if (Array.isArray(dados) && ativo) {
          setManualHistoryList(dados);
        }
      } catch {
        // Offline
      }
    };
    void buscarHistoricoManual();
    return () => {
      ativo = false;
    };
  }, [apiUrl]);

  // Fim de semana
  const [weekendSchedules, setWeekendSchedules] = useState<Record<string, WeekendScheduleAdmin>>(
    () => {
      try {
        return JSON.parse(localStorage.getItem('@horto:weekend_schedules_by_week') || '{}');
      } catch {
        return {};
      }
    }
  );
  const [selectedWeekendKey] = useState<string>('semana-atual');

  // Matriz de Privilégios
  const [privilegesByMember, setPrivilegesByMember] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:admin_privileges_matrix') || '{}');
    } catch {
      return {};
    }
  });
  const [privFilterSearch, setPrivFilterSearch] = useState('');
  const [privFilterDesignation, setPrivFilterDesignation] = useState('TODOS');
  const [privFilterGroup, setPrivFilterGroup] = useState('TODOS');
  const [privSavedFeedback, setPrivSavedFeedback] = useState(false);

  // Ausências
  const [absencesList, setAbsencesList] = useState<AbsenceRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:admin_absences') || '[]');
    } catch {
      return [];
    }
  });
  const [showAbsenceForm, setShowAbsenceForm] = useState(false);
  const [absMemberId, setAbsMemberId] = useState('');
  const [absOnlyPublic, setAbsOnlyPublic] = useState(false);
  const [absFrom, setAbsFrom] = useState('');
  const [absTo, setAbsTo] = useState('');
  const [absNotes, setAbsNotes] = useState('');

  // Congregação (Assistência form, Territórios, Quadro de Anúncios, Configurações)
  const [showAdminAttForm, setShowAdminAttForm] = useState(false);
  const [admAttMonth, setAdmAttMonth] = useState('Dezembro de 2026');
  const [admAttMidCount, setAdmAttMidCount] = useState<number>(4);
  const [admAttMidTotal, setAdmAttMidTotal] = useState<string>('');
  const [admAttEndCount, setAdmAttEndCount] = useState<number>(4);
  const [admAttEndTotal, setAdmAttEndTotal] = useState<string>('');
  const [savingAdmAtt, setSavingAdmAtt] = useState(false);

  const [territoriesAdmin, setTerritoriesAdmin] = useState<AdminTerritoryArea[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:drawn_territory_areas') || '[]');
    } catch {
      return [];
    }
  });
  const [territorySubTab, setTerritorySubTab] = useState<'retirar' | 'devolver' | 'todas'>('retirar');
  const [territorySearch, setTerritorySearch] = useState('');
  const [territoryAssigneeSelect, setTerritoryAssigneeSelect] = useState<Record<string, string>>({});

  const [announcementCategories, setAnnouncementCategories] = useState<string[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem('@horto:admin_announcement_cats') ||
          '["Geral", "Serviço de Campo", "Reuniões"]'
      );
    } catch {
      return ['Geral', 'Serviço de Campo', 'Reuniões'];
    }
  });
  const [activeAnnCategory, setActiveAnnCategory] = useState<string>('Geral');
  const [announcementsList, setAnnouncementsList] = useState<AnnouncementItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('@horto:admin_announcements') || '[]');
    } catch {
      return [];
    }
  });
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  const [congConfig, setCongConfig] = useState<CongregationConfigData>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('@horto:admin_cong_config') || 'null');
      return saved ? { ...CONFIG_PADRAO, ...saved } : CONFIG_PADRAO;
    } catch {
      return CONFIG_PADRAO;
    }
  });
  const [configSearchTerm, setConfigSearchTerm] = useState('');
  const [configSavedNotice, setConfigSavedNotice] = useState(false);

  // Menus sanfona na barra lateral
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    pessoas: true,
    relatorios: true,
    designacoes: true,
    congregacao: true,
  });

  // Busca global (Ctrl + /)
  const [globalSearch, setGlobalSearch] = useState('');
  const globalSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        globalSearchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Filtros - Todos os Publicadores
  const [filterSearch, setFilterSearch] = useState('');
  const [filterDesignation, setFilterDesignation] = useState('TODOS');
  const [filterModality, setFilterModality] = useState('TODOS');
  const [filterGroup, setFilterGroup] = useState('TODOS');
  const [sortByGroup, setSortByGroup] = useState(false);

  // Formulário Adicionar / Editar Publicador
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [formFirstName, setFormFirstName] = useState('');
  const [formLastName, setFormLastName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formGroup, setFormGroup] = useState('');
  const [formDesignation, setFormDesignation] = useState('NENHUMA');
  const [formModality, setFormModality] = useState('PUBLICADOR');
  const [formGoal, setFormGoal] = useState<number>(0);
  const [formCanTimer, setFormCanTimer] = useState(false);
  const [formCanViewAll, setFormCanViewAll] = useState(false);
  const [formCanAssign, setFormCanAssign] = useState(false);
  const [savingPerson, setSavingPerson] = useState(false);

  // Widgets visíveis no Dashboard
  const [visibleWidgets, setVisibleWidgets] = useState<string[]>([
    'relatorios',
    'reunioes',
    'grupos',
    'assistencia',
  ]);

  const toggleMenu = (key: string) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const navigateTo = (target: AdminSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  const toggleSentToBranch = (monthKey: string) => {
    setSentToBranchByMonth((prev) => {
      const next = { ...prev, [monthKey]: !prev[monthKey] };
      localStorage.setItem('@horto:admin_sent_to_branch', JSON.stringify(next));
      return next;
    });
  };

  // Ignora perfil técnico de fallback nas estatísticas, grupos e cobranças de relatório
  const publicadoresReais = members.filter((m) => !isTechnicalProfile(m));

  // Mapa unificado de Histórico de Partes por Pessoa
  const peopleHistoryMap = buildAdminPeopleHistoryMap(midweekMeetings, manualHistoryList);
  const pessoasComHistoricoList = Array.from(
    new Set([...Object.keys(peopleHistoryMap), ...publicadoresReais.map((m) => m.name)])
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const pessoasFiltradasHist = pessoasComHistoricoList.filter((nome) =>
    nome.toLowerCase().includes(historyFilterSearch.trim().toLowerCase())
  );

  const pessoaAtivaHist =
    selectedHistoryPerson && pessoasComHistoricoList.includes(selectedHistoryPerson)
      ? selectedHistoryPerson
      : pessoasFiltradasHist[0] || pessoasComHistoricoList[0] || '';

  const registrosHistoricoDaPessoa = (pessoaAtivaHist ? peopleHistoryMap[pessoaAtivaHist] || [] : []).filter(
    (reg) => historyFilterRole === 'TODOS' || reg.roleType === historyFilterRole
  );

  const abrirHistoricoDePessoaNoAdmin = (nomePessoa: string) => {
    const clean = nomePessoa.trim();
    if (!clean) return;
    setSelectedHistoryPerson(clean);
    setHistoryFilterSearch('');
    setHistoryFilterRole('TODOS');
    navigateTo('designacoes_historico');
  };

  const salvarNovoRegistroHistoricoNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeFinal = (histFormPerson.trim() || pessoaAtivaHist).trim();
    if (!nomeFinal || !histFormDate.trim() || !histFormPart.trim()) return;

    setSavingHistoryRecord(true);
    try {
      const res = await fetch(`${apiUrl}/parts-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personName: nomeFinal,
          dateStr: histFormDate.trim(),
          partTitle: histFormPart.trim(),
          roleType: histFormRole,
          partner: histFormPartner.trim() || undefined,
        }),
      });
      if (res.ok) {
        const criado: ManualPartHistoryItem = await res.json();
        setManualHistoryList((prev) => [criado, ...prev]);
        setSelectedHistoryPerson(nomeFinal);
        setShowAddHistoryForm(false);
        setHistFormDate('');
        setHistFormPart('');
        setHistFormPartner('');
      }
    } catch {
      alert('Erro ao salvar registro de histórico no PostgreSQL.');
    } finally {
      setSavingHistoryRecord(false);
    }
  };

  const excluirRegistroHistoricoManual = async (id: string) => {
    try {
      const res = await fetch(`${apiUrl}/parts-history/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setManualHistoryList((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      alert('Erro ao excluir registro do PostgreSQL.');
    }
  };

  const exportarHistoricoPessoaCSV = () => {
    if (!pessoaAtivaHist) return;
    const cabecalho = ['Pessoa', 'Quando / Semana', 'Data', 'Secao', 'Parte', 'Funcao', 'Com quem fez'];
    const linhas = registrosHistoricoDaPessoa.map((r) =>
      [
        `"${pessoaAtivaHist}"`,
        `"${r.whenLabel}"`,
        `"${r.dateStr}"`,
        `"${r.section}"`,
        `"${r.partTitle}"`,
        `"${r.roleType}"`,
        `"${r.partner || ''}"`,
      ].join(';')
    );
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `historico-partes-${pessoaAtivaHist.replace(/\s+/g, '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Meses disponíveis nos relatórios
  const mesesDisponiveis = (() => {
    const set = new Set<string>([mesAtual, '2026-11', '2026-10']);
    publicadoresReais.forEach((m) => {
      (m.monthlyReports || []).forEach((r) => {
        if (r.monthYear) set.add(r.monthYear);
      });
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  })();

  // Listas derivadas
  const gruposUnicos = Array.from(
    new Set(publicadoresReais.map((m) => m.serviceGroup).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const membrosComRelatorioMes = publicadoresReais.filter((m) =>
    (m.monthlyReports || []).some((r) => r.monthYear === selectedReportMonth)
  );
  const membrosEmFalta = publicadoresReais.filter(
    (m) => !(m.monthlyReports || []).some((r) => r.monthYear === selectedReportMonth)
  );

  const percentualRelatado =
    publicadoresReais.length > 0
      ? Math.round((membrosComRelatorioMes.length / publicadoresReais.length) * 100)
      : 0;

  // Agregação por categoria para Resumo e Médias
  const resumoCategorias = (() => {
    const categorias = {
      publicadores: { titulo: 'Publicadores', relatorios: 0, horas: 0, estudos: 0, revisitas: 0 },
      auxiliares: { titulo: 'Pioneiros Auxiliares', relatorios: 0, horas: 0, estudos: 0, revisitas: 0 },
      regulares: {
        titulo: 'Pioneiros Regulares / Especiais',
        relatorios: 0,
        horas: 0,
        estudos: 0,
        revisitas: 0,
      },
    };

    publicadoresReais.forEach((m) => {
      const rel = (m.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
      if (!rel) return;

      const { modality } = parseRoleParts(m.role);
      if (modality === 'PIONEIRO_REGULAR' || modality === 'PIONEIRO_ESPECIAL') {
        categorias.regulares.relatorios += 1;
        categorias.regulares.horas += rel.totalHours || 0;
        categorias.regulares.estudos += rel.estudos || 0;
        categorias.regulares.revisitas += rel.revisitas || 0;
      } else if (modality === 'PIONEIRO_AUXILIAR') {
        categorias.auxiliares.relatorios += 1;
        categorias.auxiliares.horas += rel.totalHours || 0;
        categorias.auxiliares.estudos += rel.estudos || 0;
        categorias.auxiliares.revisitas += rel.revisitas || 0;
      } else {
        categorias.publicadores.relatorios += 1;
        categorias.publicadores.horas += rel.totalHours || 0;
        categorias.publicadores.estudos += rel.estudos || 0;
        categorias.publicadores.revisitas += rel.revisitas || 0;
      }
    });

    const total = {
      titulo: 'Total da Congregação',
      relatorios:
        categorias.publicadores.relatorios +
        categorias.auxiliares.relatorios +
        categorias.regulares.relatorios,
      horas: +(
        categorias.publicadores.horas +
        categorias.auxiliares.horas +
        categorias.regulares.horas
      ).toFixed(2),
      estudos:
        categorias.publicadores.estudos +
        categorias.auxiliares.estudos +
        categorias.regulares.estudos,
      revisitas:
        categorias.publicadores.revisitas +
        categorias.auxiliares.revisitas +
        categorias.regulares.revisitas,
    };

    return { ...categorias, total };
  })();

  const membrosFiltrados = publicadoresReais
    .filter((m) => {
      const q = (filterSearch || globalSearch).trim().toLowerCase();
      if (q) {
        const bateNome = m.name.toLowerCase().includes(q);
        const bateTel = (m.phone || '').toLowerCase().includes(q);
        const bateGrupo = (m.serviceGroup || '').toLowerCase().includes(q);
        if (!bateNome && !bateTel && !bateGrupo) return false;
      }

      const { designation, modality } = parseRoleParts(m.role);
      if (filterDesignation !== 'TODOS' && designation !== filterDesignation) return false;
      if (filterModality !== 'TODOS' && modality !== filterModality) return false;
      if (filterGroup !== 'TODOS' && m.serviceGroup !== filterGroup) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortByGroup) {
        const cmpGrp = (a.serviceGroup || '').localeCompare(b.serviceGroup || '', 'pt-BR');
        if (cmpGrp !== 0) return cmpGrp;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });

  // Ordenação da tabela Detalhes do Mês
  const handleDetailSort = (key: DetailSortKey) => {
    if (detailSortKey === key) {
      setDetailSortAsc((prev) => !prev);
    } else {
      setDetailSortKey(key);
      setDetailSortAsc(true);
    }
  };

  const ordenarListaDetalhes = (lista: AdminMemberProfile[]) => {
    return [...lista].sort((a, b) => {
      const relA = (a.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
      const relB = (b.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);

      let cmp = 0;
      if (detailSortKey === 'name') {
        cmp = a.name.localeCompare(b.name, 'pt-BR');
      } else if (detailSortKey === 'serviceGroup') {
        cmp = (a.serviceGroup || '').localeCompare(b.serviceGroup || '', 'pt-BR');
      } else if (detailSortKey === 'hours') {
        cmp = (relA?.totalHours || 0) - (relB?.totalHours || 0);
      } else if (detailSortKey === 'estudos') {
        cmp = (relA?.estudos || 0) - (relB?.estudos || 0);
      } else if (detailSortKey === 'revisitas') {
        cmp = (relA?.revisitas || 0) - (relB?.revisitas || 0);
      }
      return detailSortAsc ? cmp : -cmp;
    });
  };

  const membrosDetalhesFiltrados = ordenarListaDetalhes(
    publicadoresReais.filter((m) => {
      const rel = (m.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
      if (detailHidePending && !rel) return false;
      if (detailOnlyPioneers) {
        const { modality } = parseRoleParts(m.role);
        if (modality === 'PUBLICADOR' && (m.monthlyGoal || 0) === 0) return false;
      }
      return true;
    })
  );

  // Abrir formulário de lançamento rápido de relatório
  const abrirLancamentoRapidoRelatorio = (m: AdminMemberProfile) => {
    const relExistente = (m.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
    setQuickReportMember(m);
    setQuickHours(String(relExistente?.totalHours ?? 0));
    setQuickRevisitas(String(relExistente?.revisitas ?? 0));
    setQuickEstudos(String(relExistente?.estudos ?? 0));
    setQuickObs(relExistente?.observacoes || 'Lançado pelo Administrador');
  };

  const salvarLancamentoRapidoRelatorio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReportMember) return;

    setSavingQuickReport(true);
    try {
      const res = await fetch(`${apiUrl}/reports/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: quickReportMember.id,
          monthYear: selectedReportMonth,
          totalHours: Math.max(0, Number(quickHours.replace(',', '.')) || 0),
          revisitas: Math.max(0, Number(quickRevisitas) || 0),
          estudos: Math.max(0, Number(quickEstudos) || 0),
          observacoes: quickObs.trim(),
          elderId: currentUser.id,
        }),
      });
      if (res.ok) {
        await onRefreshData();
        setQuickReportMember(null);
      }
    } catch {
      alert('Erro ao salvar relatório no PostgreSQL.');
    } finally {
      setSavingQuickReport(false);
    }
  };

  // ==================== DESIGNAÇÕES ====================
  const reuniaoAtiva =
    midweekMeetings.find((m) => m.id === selectedMeetingId) || midweekMeetings[0] || null;
  const partesDaReuniaoAtiva = reuniaoAtiva ? parsePartsSafe(reuniaoAtiva.partsJson) : [];
  const cabecalhoReuniaoAtiva = partesDaReuniaoAtiva.find((p) => p.section === 'Cabecalho');
  const partesCorpoReuniao = partesDaReuniaoAtiva.filter((p) => p.section !== 'Cabecalho');

  const criarNovaSemanaAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWeekLabel.trim() || !newChairman.trim()) return;

    setSavingWeek(true);
    try {
      const parts: MidweekPartItem[] = [
        {
          section: 'Cabecalho',
          title: newBibleReading.trim()
            ? `${newMeetingDate.trim() || newWeekLabel.trim()} • ${newBibleReading.trim()}`
            : newMeetingDate.trim() || newWeekLabel.trim(),
          description: newOpeningSong.trim(),
          assignee: newClosingSong.trim(),
        },
      ];

      const res = await fetch(`${apiUrl}/midweek-meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: newWeekLabel.trim(),
          chairman: newChairman.trim(),
          openingPrayer: newOpeningPrayer.trim() || newChairman.trim(),
          closingPrayer: newClosingPrayer.trim() || newChairman.trim(),
          parts,
          actorId: currentUser.id,
        }),
      });

      if (res.ok) {
        const criada = await res.json();
        await onRefreshData();
        if (criada?.id) setSelectedMeetingId(criada.id);
        setShowNewWeekBox(false);
        setNewWeekLabel('');
        setNewMeetingDate('');
        setNewBibleReading('');
        setNewOpeningSong('');
        setNewClosingSong('');
        setNewChairman('');
        setNewOpeningPrayer('');
        setNewClosingPrayer('');
      }
    } catch {
      alert('Erro ao salvar semana no PostgreSQL.');
    } finally {
      setSavingWeek(false);
    }
  };

  const abrirNovaParteAdmin = () => {
    setEditingPartIndex(null);
    setPartSection(SECOES_REUNIAO[0]);
    setPartTitle('');
    setPartDuration('10 min');
    setPartAssignee('');
    setPartAssistant('');
    setShowPartForm(true);
  };

  const abrirEditarParteAdmin = (idxNoCorpo: number) => {
    const alvo = partesCorpoReuniao[idxNoCorpo];
    if (!alvo) return;
    setEditingPartIndex(idxNoCorpo);
    setPartSection(alvo.section);
    setPartTitle(alvo.title);
    setPartDuration(alvo.description || '');
    setPartAssignee(alvo.assignee || '');
    setPartAssistant(alvo.assistant || '');
    setShowPartForm(true);
  };

  const salvarParteNaSemana = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reuniaoAtiva || !partTitle.trim()) return;

    const novaParte: MidweekPartItem = {
      section: partSection,
      title: partTitle.trim(),
      description: partDuration.trim() || undefined,
      assignee: partAssignee.trim(),
      assistant: partAssistant.trim() || undefined,
    };

    const corpoAtualizado = [...partesCorpoReuniao];
    if (editingPartIndex !== null) {
      corpoAtualizado[editingPartIndex] = novaParte;
    } else {
      corpoAtualizado.push(novaParte);
    }

    const todasPartes = [
      ...(cabecalhoReuniaoAtiva ? [cabecalhoReuniaoAtiva] : []),
      ...corpoAtualizado,
    ];

    setSavingPart(true);
    try {
      const res = await fetch(`${apiUrl}/midweek-meetings/${reuniaoAtiva.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: reuniaoAtiva.weekLabel,
          chairman: reuniaoAtiva.chairman,
          openingPrayer: reuniaoAtiva.openingPrayer,
          closingPrayer: reuniaoAtiva.closingPrayer,
          parts: todasPartes,
          actorId: currentUser.id,
        }),
      });
      if (res.ok) {
        await onRefreshData();
        setShowPartForm(false);
        setEditingPartIndex(null);
      }
    } catch {
      alert('Erro ao salvar parte no PostgreSQL.');
    } finally {
      setSavingPart(false);
    }
  };

  const trocarDesignadoDiretoNaLinha = async (idxNoCorpo: number, novoNome: string) => {
    if (!reuniaoAtiva) return;
    const corpoAtualizado = partesCorpoReuniao.map((p, i) =>
      i === idxNoCorpo ? { ...p, assignee: novoNome } : p
    );
    const todasPartes = [
      ...(cabecalhoReuniaoAtiva ? [cabecalhoReuniaoAtiva] : []),
      ...corpoAtualizado,
    ];

    try {
      const res = await fetch(`${apiUrl}/midweek-meetings/${reuniaoAtiva.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: reuniaoAtiva.weekLabel,
          chairman: reuniaoAtiva.chairman,
          openingPrayer: reuniaoAtiva.openingPrayer,
          closingPrayer: reuniaoAtiva.closingPrayer,
          parts: todasPartes,
          actorId: currentUser.id,
        }),
      });
      if (res.ok) {
        await onRefreshData();
      }
    } catch {
      alert('Erro ao atualizar designado no PostgreSQL.');
    }
  };

  const removerParteNaSemana = async (idxNoCorpo: number) => {
    if (!reuniaoAtiva) return;
    const corpoAtualizado = partesCorpoReuniao.filter((_, i) => i !== idxNoCorpo);
    const todasPartes = [
      ...(cabecalhoReuniaoAtiva ? [cabecalhoReuniaoAtiva] : []),
      ...corpoAtualizado,
    ];

    try {
      const res = await fetch(`${apiUrl}/midweek-meetings/${reuniaoAtiva.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekLabel: reuniaoAtiva.weekLabel,
          chairman: reuniaoAtiva.chairman,
          openingPrayer: reuniaoAtiva.openingPrayer,
          closingPrayer: reuniaoAtiva.closingPrayer,
          parts: todasPartes,
          actorId: currentUser.id,
        }),
      });
      if (res.ok) {
        await onRefreshData();
      }
    } catch {
      alert('Erro ao remover parte.');
    }
  };

  const removerSemanaInteiraAdmin = async (id: string) => {
    if (!window.confirm('Remover esta semana completa do PostgreSQL?')) return;
    try {
      const res = await fetch(`${apiUrl}/midweek-meetings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await onRefreshData();
        setSelectedMeetingId('');
      }
    } catch {
      alert('Erro ao remover semana.');
    }
  };

  // Fim de semana helpers
  const chaveFdsAtiva = reuniaoAtiva
    ? normalizeWeekKeyAdmin(reuniaoAtiva.weekLabel)
    : selectedWeekendKey;

  const dadosFdsAtual: WeekendScheduleAdmin = weekendSchedules[chaveFdsAtiva] || {
    weekKey: chaveFdsAtiva,
    meetingDate: reuniaoAtiva?.weekLabel || '',
    chairman: reuniaoAtiva?.chairman || '',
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

  const salvarFimDeSemanaAdmin = (atualizado: WeekendScheduleAdmin) => {
    setWeekendSchedules((prev) => {
      const next = { ...prev, [chaveFdsAtiva]: { ...atualizado, weekKey: chaveFdsAtiva } };
      localStorage.setItem('@horto:weekend_schedules_by_week', JSON.stringify(next));
      return next;
    });
  };

  // Opções compartilhadas para o Cronômetro das Partes (Meio e Fim de Semana)
  const timerPartOptions: TimerPartOption[] = [
    ...(reuniaoAtiva
      ? [
          {
            meetingType: 'Meio de Semana' as const,
            weekLabel: reuniaoAtiva.weekLabel,
            partTitle: 'Presidente da Reunião',
            assignee: reuniaoAtiva.chairman,
            targetMinutes: 3,
          },
          {
            meetingType: 'Meio de Semana' as const,
            weekLabel: reuniaoAtiva.weekLabel,
            partTitle: 'Oração Inicial',
            assignee: reuniaoAtiva.openingPrayer,
            targetMinutes: 2,
          },
          ...partesCorpoReuniao
            .filter((p) => p.section !== 'ÁUDIO/VÍDEO & INDICADORES')
            .map((p): TimerPartOption => {
              const matchMin = (p.description || p.title).match(/(\d+)\s*min/i);
              return {
                meetingType: 'Meio de Semana',
                weekLabel: reuniaoAtiva.weekLabel,
                partTitle: p.title,
                assignee: p.assignee,
                targetMinutes: matchMin ? Number(matchMin[1]) : 10,
              };
            }),
          {
            meetingType: 'Meio de Semana' as const,
            weekLabel: reuniaoAtiva.weekLabel,
            partTitle: 'Oração Final',
            assignee: reuniaoAtiva.closingPrayer,
            targetMinutes: 2,
          },
        ]
      : []),
    {
      meetingType: 'Fim de Semana' as const,
      weekLabel: reuniaoAtiva?.weekLabel || chaveFdsAtiva,
      partTitle: 'Presidente (Fim de Semana)',
      assignee: dadosFdsAtual.chairman,
      targetMinutes: 3,
    },
    {
      meetingType: 'Fim de Semana' as const,
      weekLabel: reuniaoAtiva?.weekLabel || chaveFdsAtiva,
      partTitle: dadosFdsAtual.publicTalkTitle || 'Discurso Público',
      assignee: dadosFdsAtual.publicTalkSpeaker,
      targetMinutes: 30,
    },
    {
      meetingType: 'Fim de Semana' as const,
      weekLabel: reuniaoAtiva?.weekLabel || chaveFdsAtiva,
      partTitle: dadosFdsAtual.watchtowerTitle || 'Estudo de A Sentinela',
      assignee: dadosFdsAtual.watchtowerReader,
      targetMinutes: 60,
    },
  ];

  // Matriz de Privilégios helpers
  const alternarPrivilegio = (memberId: string, priv: string) => {
    setPrivSavedFeedback(false);
    setPrivilegesByMember((prev) => {
      const atuais = prev[memberId] || [];
      const existe = atuais.includes(priv);
      const proximos = existe ? atuais.filter((x) => x !== priv) : [...atuais, priv];
      const atualizado = { ...prev, [memberId]: proximos };
      localStorage.setItem('@horto:admin_privileges_matrix', JSON.stringify(atualizado));
      return atualizado;
    });
  };

  // Ausências helpers
  const adicionarAusencia = (e: React.FormEvent) => {
    e.preventDefault();
    const alvo = publicadoresReais.find((m) => m.id === absMemberId) || publicadoresReais[0];
    if (!alvo || !absFrom || !absTo) return;

    const novoReg: AbsenceRecord = {
      id: crypto.randomUUID(),
      memberId: alvo.id,
      memberName: alvo.name,
      onlyPublicWitnessing: absOnlyPublic,
      dateFrom: absFrom,
      dateTo: absTo,
      notes: absNotes.trim(),
    };

    const listaAtualizada = [novoReg, ...absencesList];
    setAbsencesList(listaAtualizada);
    localStorage.setItem('@horto:admin_absences', JSON.stringify(listaAtualizada));
    setShowAbsenceForm(false);
    setAbsFrom('');
    setAbsTo('');
    setAbsNotes('');
  };

  const removerAusencia = (id: string) => {
    const listaAtualizada = absencesList.filter((a) => a.id !== id);
    setAbsencesList(listaAtualizada);
    localStorage.setItem('@horto:admin_absences', JSON.stringify(listaAtualizada));
  };

  // ==================== CONGREGAÇÃO ====================
  const salvarAssistenciaAdminNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admAttMonth.trim()) return;

    setSavingAdmAtt(true);
    try {
      const res = await fetch(`${apiUrl}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthLabel: admAttMonth.trim(),
          midweekMeetingsCount: Math.max(1, Number(admAttMidCount) || 1),
          midweekTotal: Math.max(0, Number(admAttMidTotal) || 0),
          weekendMeetingsCount: Math.max(1, Number(admAttEndCount) || 1),
          weekendTotal: Math.max(0, Number(admAttEndTotal) || 0),
        }),
      });
      if (res.ok) {
        await onRefreshData();
        setShowAdminAttForm(false);
      }
    } catch {
      alert('Erro ao salvar assistência no PostgreSQL.');
    } finally {
      setSavingAdmAtt(false);
    }
  };

  const retirarTerritorio = (areaId: string) => {
    const nomeResp =
      territoryAssigneeSelect[areaId] || publicadoresReais[0]?.name || currentUser.name;
    const hoje = new Date().toLocaleDateString('pt-BR');
    const atualizada = territoriesAdmin.map((t) =>
      t.id === areaId
        ? { ...t, assignedTo: nomeResp, checkoutDate: hoje, months: t.months || 1 }
        : t
    );
    setTerritoriesAdmin(atualizada);
    localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(atualizada));
  };

  const devolverTerritorio = (areaId: string, marcarConcluido: boolean) => {
    const atualizada = territoriesAdmin.map((t) =>
      t.id === areaId
        ? {
            ...t,
            assignedTo: undefined,
            checkoutDate: undefined,
            months: marcarConcluido ? 1 : t.months ?? 0,
          }
        : t
    );
    setTerritoriesAdmin(atualizada);
    localStorage.setItem('@horto:drawn_territory_areas', JSON.stringify(atualizada));
  };

  const alternarPermissaoAdminNoBanco = async (
    targetMember: AdminMemberProfile,
    campo: 'canUseTimer' | 'canViewAllHours' | 'canAssignParts'
  ) => {
    const valorAtual = Boolean(targetMember[campo]);
    try {
      const res = await fetch(`${apiUrl}/members/${targetMember.id}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: currentUser.id,
          [campo]: !valorAtual,
        }),
      });
      if (res.ok) {
        await onRefreshData();
      }
    } catch {
      alert('Erro ao atualizar permissão no PostgreSQL.');
    }
  };

  const adicionarCategoriaAnuncio = () => {
    const nova = window.prompt('Nome da nova aba de anúncios (ex: Eventos, Manutenção):');
    if (!nova || !nova.trim()) return;
    const limpa = nova.trim();
    if (!announcementCategories.includes(limpa)) {
      const atualizadas = [...announcementCategories, limpa];
      setAnnouncementCategories(atualizadas);
      localStorage.setItem('@horto:admin_announcement_cats', JSON.stringify(atualizadas));
    }
    setActiveAnnCategory(limpa);
  };

  const salvarAnuncio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;

    const novo: AnnouncementItem = {
      id: crypto.randomUUID(),
      category: activeAnnCategory,
      title: annTitle.trim(),
      content: annContent.trim(),
      date: new Date().toLocaleDateString('pt-BR'),
      pinned: annPinned,
    };

    const atualizada = [novo, ...announcementsList];
    setAnnouncementsList(atualizada);
    localStorage.setItem('@horto:admin_announcements', JSON.stringify(atualizada));
    setShowAnnouncementForm(false);
    setAnnTitle('');
    setAnnContent('');
    setAnnPinned(false);
  };

  const removerAnuncio = (id: string) => {
    const atualizada = announcementsList.filter((a) => a.id !== id);
    setAnnouncementsList(atualizada);
    localStorage.setItem('@horto:admin_announcements', JSON.stringify(atualizada));
  };

  const salvarConfiguracoesCongregacao = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('@horto:admin_cong_config', JSON.stringify(congConfig));
    setConfigSavedNotice(true);
    setTimeout(() => setConfigSavedNotice(false), 2500);
  };

  // Abrir formulário de criação / edição de publicador
  const abrirNovoPublicador = () => {
    setEditingMemberId(null);
    setFormFirstName('');
    setFormLastName('');
    setFormPhone('');
    setFormGroup(gruposUnicos[0] || 'Grupo 1 - Horto');
    setFormDesignation('NENHUMA');
    setFormModality('PUBLICADOR');
    setFormGoal(0);
    setFormCanTimer(false);
    setFormCanViewAll(false);
    setFormCanAssign(false);
    navigateTo('pessoas_adicionar');
  };

  const abrirEdicaoPublicador = (m: AdminMemberProfile) => {
    const partesNome = m.name.trim().split(' ');
    const primeiro = partesNome[0] || '';
    const restante = partesNome.slice(1).join(' ');
    const { designation, modality } = parseRoleParts(m.role);

    setEditingMemberId(m.id);
    setFormFirstName(primeiro);
    setFormLastName(restante);
    setFormPhone(m.phone || '');
    setFormGroup(m.serviceGroup || 'Grupo 1 - Horto');
    setFormDesignation(designation);
    setFormModality(modality);
    setFormGoal(m.monthlyGoal || 0);
    setFormCanTimer(Boolean(m.canUseTimer));
    setFormCanViewAll(Boolean(m.canViewAllHours));
    setFormCanAssign(Boolean(m.canAssignParts));
    navigateTo('pessoas_adicionar');
  };

  const salvarPublicadorNoBanco = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeCompleto = `${formFirstName.trim()} ${formLastName.trim()}`.trim();
    if (!nomeCompleto || !formPhone.trim()) return;

    const roleFinal = buildCombinedRole(formDesignation, formModality);
    const ehAdminOuAnciao =
      formDesignation === 'ANCIAO' ||
      formDesignation === 'DESENVOLVEDOR' ||
      formDesignation === 'ADMIN';

    setSavingPerson(true);
    try {
      if (editingMemberId) {
        const res = await fetch(`${apiUrl}/members/${editingMemberId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorId: currentUser.id,
            name: nomeCompleto,
            phone: formPhone.trim(),
            role: roleFinal,
            monthlyGoal: Number(formGoal) || 0,
            yearlyGoal: (Number(formGoal) || 0) * 12,
            serviceGroup: formGroup.trim() || 'Sem grupo',
            canUseTimer: ehAdminOuAnciao ? true : formCanTimer,
            canViewAllHours: ehAdminOuAnciao ? true : formCanViewAll,
            canAssignParts: ehAdminOuAnciao ? true : formCanAssign,
          }),
        });
        if (res.ok) {
          await onRefreshData();
          navigateTo('pessoas_todos');
        }
      } else {
        const res = await fetch(`${apiUrl}/members`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nomeCompleto,
            phone: formPhone.trim(),
            pin: '1234',
            role: roleFinal,
            monthlyGoal: Number(formGoal) || 0,
            yearlyGoal: (Number(formGoal) || 0) * 12,
            serviceGroup: formGroup.trim() || 'Sem grupo',
            canUseTimer: ehAdminOuAnciao ? true : formCanTimer,
            canViewAllHours: ehAdminOuAnciao ? true : formCanViewAll,
            canAssignParts: ehAdminOuAnciao ? true : formCanAssign,
          }),
        });
        if (res.ok) {
          await onRefreshData();
          navigateTo('pessoas_todos');
        }
      }
    } catch {
      alert('Erro ao salvar publicador no PostgreSQL.');
    } finally {
      setSavingPerson(false);
    }
  };

  // Exportar CSV da lista de publicadores, relatórios, histórico ou assistência
  const exportarCSVAtual = () => {
    if (section === 'designacoes_historico') {
      exportarHistoricoPessoaCSV();
      return;
    }

    if (section === 'congregacao_assistencia') {
      const cabecalho = [
        'Mês',
        'Reuniões Meio Semana',
        'Total Meio Semana',
        'Média Meio Semana',
        'Reuniões Fim Semana',
        'Total Fim Semana',
        'Média Fim Semana',
      ];
      const linhas = attendanceList.map((att) =>
        [
          `"${att.monthLabel}"`,
          String(att.midweekMeetingsCount),
          String(att.midweekTotal),
          String(Math.round(att.midweekTotal / Math.max(1, att.midweekMeetingsCount))),
          String(att.weekendMeetingsCount),
          String(att.weekendTotal),
          String(Math.round(att.weekendTotal / Math.max(1, att.weekendMeetingsCount))),
        ].join(';')
      );
      const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
      const link = document.createElement('a');
      link.setAttribute('href', encodeURI(csvContent));
      link.setAttribute('download', `assistencia-horto-florestal.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (section === 'relatorios_detalhes' || section === 'relatorios_resumo') {
      const cabecalho = ['Nome', 'Grupo', 'Situação', 'Status', 'Horas', 'Revisitas', 'Estudos', 'Observações'];
      const linhas = membrosDetalhesFiltrados.map((m) => {
        const rel = (m.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
        return [
          `"${m.name}"`,
          `"${m.serviceGroup || ''}"`,
          `"${m.role}"`,
          rel ? '"Relatado"' : '"Em falta"',
          String(rel?.totalHours ?? 0),
          String(rel?.revisitas ?? 0),
          String(rel?.estudos ?? 0),
          `"${rel?.observacoes || ''}"`,
        ].join(';');
      });
      const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
      const link = document.createElement('a');
      link.setAttribute('href', encodeURI(csvContent));
      link.setAttribute('download', `relatorios-horto-${selectedReportMonth}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const cabecalho = ['Nome', 'Telefone', 'Grupo de Campo', 'Designação/Modalidade', 'Meta Mensal', 'Relatório Mês'];
    const linhas = membrosFiltrados.map((m) => {
      const rel = (m.monthlyReports || []).find((r) => r.monthYear === selectedReportMonth);
      return [
        `"${m.name}"`,
        `"${m.phone || ''}"`,
        `"${m.serviceGroup || ''}"`,
        `"${m.role}"`,
        String(m.monthlyGoal || 0),
        rel ? `"Enviado (${rel.totalHours}h)"` : '"Em falta"',
      ].join(';');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `publicadores-horto-florestal-${selectedReportMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const cabecalhoPagina = (): { rotulo: string; titulo: string } => {
    switch (section) {
      case 'dashboard':
        return { rotulo: 'PAINEL ADMINISTRATIVO', titulo: 'Visão Geral da Congregação' };
      case 'pessoas_todos':
        return { rotulo: 'LISTA DE CONTATO', titulo: congConfig.congregationName };
      case 'pessoas_adicionar':
        return {
          rotulo: 'CADASTRO DE PUBLICADOR',
          titulo: editingMemberId ? 'Editar Publicador' : 'Adicionar Publicador',
        };
      case 'pessoas_em_falta':
        return { rotulo: 'RELATÓRIOS PENDENTES', titulo: `Em Falta • ${selectedReportMonth}` };
      case 'relatorios_resumo':
        return { rotulo: 'SERVIÇO DE CAMPO E ASSISTÊNCIA', titulo: `Resumo • ${selectedReportMonth}` };
      case 'relatorios_detalhes':
        return { rotulo: 'RELATÓRIOS INDIVIDUAIS', titulo: `Detalhes do Mês • ${selectedReportMonth}` };
      case 'relatorios_medias':
        return { rotulo: 'ESTATÍSTICAS CONSOLIDADAS', titulo: 'Médias da Congregação' };
      case 'designacoes_meio_semana':
        return { rotulo: 'PROGRAMAÇÃO SEMANAL', titulo: 'Reunião do Meio de Semana' };
      case 'designacoes_fim_semana':
        return { rotulo: 'PROGRAMAÇÃO SEMANAL', titulo: 'Reunião do Fim de Semana' };
      case 'designacoes_historico':
        return { rotulo: 'REGISTRO DE PARTICIPAÇÕES', titulo: 'Histórico de Partes por Pessoa' };
      case 'designacoes_privilegios':
        return { rotulo: 'APTIDÕES E DESIGNAÇÕES', titulo: 'Matriz de Privilégios' };
      case 'designacoes_ausencias':
        return { rotulo: 'DISPONIBILIDADE', titulo: 'Ausências Registradas' };
      case 'congregacao_grupos':
        return { rotulo: 'ORGANIZAÇÃO DE CAMPO', titulo: 'Grupos de Serviço de Campo' };
      case 'congregacao_assistencia':
        return { rotulo: 'CONTROLE MENSAL', titulo: 'Assistência às Reuniões' };
      case 'congregacao_territorios':
        return { rotulo: 'MAPAS E QUADRAS', titulo: 'Territórios da Congregação' };
      case 'congregacao_permissoes':
        return { rotulo: 'CONTROLE DE ACESSO', titulo: 'Perfis e Permissões' };
      case 'congregacao_anuncios':
        return { rotulo: 'COMUNICAÇÃO INTERNA', titulo: 'Quadro de Anúncios' };
      case 'congregacao_configuracoes':
        return { rotulo: 'ADMINISTRAÇÃO GERAL', titulo: 'Configurações da Congregação' };
    }
  };

  const infoHeader = cabecalhoPagina();
  const isSentToBranch = Boolean(sentToBranchByMonth[selectedReportMonth]);

  const toggleWidget = (wId: string) => {
    setVisibleWidgets((prev) =>
      prev.includes(wId) ? prev.filter((x) => x !== wId) : [...prev, wId]
    );
  };

  const isReportSection =
    section === 'relatorios_resumo' ||
    section === 'relatorios_detalhes' ||
    section === 'relatorios_medias';

  return (
    <div className="min-h-screen bg-[#F8F8F7] text-[#212529] font-sans flex flex-col">
      {/* BARRA SUPERIOR FIXA */}
      <header className="h-[50px] bg-[#373433] text-white flex items-center justify-between sticky top-0 z-40 shadow-sm print:hidden">
        <div className="flex items-center h-full">
          <div className="w-[220px] h-full bg-[#9E8B5E] px-4 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-2.5 text-white font-bold tracking-wide text-sm cursor-pointer"
            >
              <span className="text-lg">🌿</span>
              <span>Horto Admin</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden text-white text-lg px-1.5 py-0.5 rounded hover:bg-black/15 cursor-pointer"
              title="Abrir Menu"
            >
              ☰
            </button>
          </div>

          <div className="hidden sm:flex items-center ml-4 bg-[#4A4645] rounded-[2px] px-3 py-1.5 w-72 border border-[#5C5756]">
            <span className="text-xs text-gray-300 mr-2">🔍</span>
            <input
              ref={globalSearchRef}
              type="text"
              value={globalSearch}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                if (e.target.value.trim() && section !== 'pessoas_todos') {
                  setSection('pessoas_todos');
                }
              }}
              placeholder="Pesquisa... (Ctrl + /)"
              className="bg-transparent text-xs text-white placeholder-gray-300 focus:outline-none w-full"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="text-xs text-gray-300 hover:text-white ml-1 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 pr-4 text-xs">
          <button
            type="button"
            onClick={onExitAdmin}
            className="px-3 py-1.5 rounded-[2px] bg-[#4A4645] hover:bg-[#5C5756] text-white font-semibold border border-[#6E6968] cursor-pointer"
          >
            📱 Modo App
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-gray-200 font-medium">
            <span>👤</span>
            <span>{currentUser.name}</span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 relative">
        {/* BARRA LATERAL ESQUERDA (220px, menu sanfona) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-[50px] left-0 z-30 block' : 'hidden'
          } md:block w-[220px] bg-[#EFEFED] border-r border-[#DCDCD8] shrink-0 select-none print:hidden`}
        >
          <nav className="py-3 text-[12px] text-[#373433]">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className={`w-full px-4 py-2.5 flex items-center gap-2.5 font-bold uppercase tracking-wider text-left cursor-pointer transition ${
                section === 'dashboard'
                  ? 'bg-[#E2DFD7] text-[#212529] border-l-4 border-[#9E8B5E]'
                  : 'hover:bg-[#E7E6E2]'
              }`}
            >
              <span>🏠</span>
              <span>PAINEL</span>
            </button>

            {/* MÓDULO 1: PESSOAS */}
            <div className="mt-1">
              <button
                type="button"
                onClick={() => toggleMenu('pessoas')}
                className="w-full px-4 py-2.5 flex items-center justify-between font-bold uppercase tracking-wider hover:bg-[#E7E6E2] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span>👥</span>
                  <span>PESSOAS</span>
                </span>
                <span className="text-[10px]">{openMenus.pessoas ? '▾' : '▸'}</span>
              </button>
              {openMenus.pessoas && (
                <div className="bg-[#F5F5F3] py-1">
                  <button
                    type="button"
                    onClick={() => navigateTo('pessoas_todos')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'pessoas_todos'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Todos os Publicadores
                  </button>
                  <button
                    type="button"
                    onClick={abrirNovoPublicador}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'pessoas_adicionar'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Adicionar
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('pessoas_em_falta')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] flex items-center justify-between cursor-pointer ${
                      section === 'pessoas_em_falta'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    <span>Em falta</span>
                    {membrosEmFalta.length > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-red-600 text-white font-bold">
                        {membrosEmFalta.length}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* MÓDULO 2: RELATÓRIOS */}
            <div className="mt-1">
              <button
                type="button"
                onClick={() => toggleMenu('relatorios')}
                className="w-full px-4 py-2.5 flex items-center justify-between font-bold uppercase tracking-wider hover:bg-[#E7E6E2] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span>📊</span>
                  <span>RELATÓRIOS</span>
                </span>
                <span className="text-[10px]">{openMenus.relatorios ? '▾' : '▸'}</span>
              </button>
              {openMenus.relatorios && (
                <div className="bg-[#F5F5F3] py-1">
                  <button
                    type="button"
                    onClick={() => navigateTo('relatorios_resumo')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'relatorios_resumo'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Resumo
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('relatorios_detalhes')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'relatorios_detalhes'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Detalhes do Mês
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('relatorios_medias')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'relatorios_medias'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Médias
                  </button>
                </div>
              )}
            </div>

            {/* MÓDULO 3: DESIGNAÇÕES */}
            <div className="mt-1">
              <button
                type="button"
                onClick={() => toggleMenu('designacoes')}
                className="w-full px-4 py-2.5 flex items-center justify-between font-bold uppercase tracking-wider hover:bg-[#E7E6E2] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span>📋</span>
                  <span>DESIGNAÇÕES</span>
                </span>
                <span className="text-[10px]">{openMenus.designacoes ? '▾' : '▸'}</span>
              </button>
              {openMenus.designacoes && (
                <div className="bg-[#F5F5F3] py-1">
                  <button
                    type="button"
                    onClick={() => navigateTo('designacoes_meio_semana')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_meio_semana'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Meio de Semana
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('designacoes_fim_semana')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_fim_semana'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Fim de Semana
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('designacoes_historico')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_historico'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Histórico de Partes
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('designacoes_privilegios')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_privilegios'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Privilégios
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('designacoes_ausencias')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_ausencias'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Ausências
                  </button>
                </div>
              )}
            </div>

            {/* MÓDULO 4: CONGREGAÇÃO */}
            <div className="mt-1">
              <button
                type="button"
                onClick={() => toggleMenu('congregacao')}
                className="w-full px-4 py-2.5 flex items-center justify-between font-bold uppercase tracking-wider hover:bg-[#E7E6E2] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <span>🏛️</span>
                  <span>CONGREGAÇÃO</span>
                </span>
                <span className="text-[10px]">{openMenus.congregacao ? '▾' : '▸'}</span>
              </button>
              {openMenus.congregacao && (
                <div className="bg-[#F5F5F3] py-1">
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_grupos')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_grupos'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Grupos de Campo
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_assistencia')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_assistencia'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Assistência às Reuniões
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_territorios')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_territorios'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Territórios
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_permissoes')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_permissoes'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Perfis e Permissões
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_anuncios')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_anuncios'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Quadro de Anúncios
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('congregacao_configuracoes')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'congregacao_configuracoes'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Configurações
                  </button>
                </div>
              )}
            </div>
          </nav>
        </aside>

        {/* ÁREA DE CONTEÚDO */}
        <main className="flex-1 p-6 md:p-8 max-w-[980px]">
          {/* Cabeçalho padrão de página */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 mb-6 border-b border-[#E2E2DE]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#6C757D] block">
                {infoHeader.rotulo}
              </span>
              <h1 className="text-[28px] font-light text-[#212529] leading-tight mt-0.5">
                {infoHeader.titulo}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {(isReportSection || section === 'pessoas_em_falta') && (
                <div className="flex items-center gap-1.5 bg-white border border-[#CED4DA] rounded-[2px] px-2.5 py-1.5 text-xs">
                  <span className="text-[#6C757D]">📅 Mês:</span>
                  <select
                    value={selectedReportMonth}
                    onChange={(e) => setSelectedReportMonth(e.target.value)}
                    className="font-bold text-[#212529] bg-transparent focus:outline-none cursor-pointer"
                  >
                    {mesesDisponiveis.map((mKey) => (
                      <option key={mKey} value={mKey}>
                        {mKey}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {section === 'pessoas_todos' && (
                <button
                  type="button"
                  onClick={abrirNovoPublicador}
                  className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                >
                  + Adicionar Publicador
                </button>
              )}

              {section === 'designacoes_meio_semana' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowNewWeekBox((prev) => !prev)}
                    className="px-3.5 py-2 rounded-[2px] bg-[#373433] hover:bg-[#4A4645] text-white text-xs font-semibold cursor-pointer"
                  >
                    {showNewWeekBox ? '✕ Fechar Semana' : '+ Nova Semana'}
                  </button>
                  {reuniaoAtiva && (
                    <button
                      type="button"
                      onClick={abrirNovaParteAdmin}
                      className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                    >
                      + Adicionar Parte
                    </button>
                  )}
                </>
              )}

              {section === 'designacoes_historico' && (
                <button
                  type="button"
                  onClick={() => {
                    setHistFormPerson(pessoaAtivaHist || '');
                    setShowAddHistoryForm((prev) => !prev);
                  }}
                  className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                >
                  {showAddHistoryForm ? '✕ Fechar' : '+ Registrar Parte'}
                </button>
              )}

              {section === 'designacoes_ausencias' && (
                <button
                  type="button"
                  onClick={() => {
                    setAbsMemberId(publicadoresReais[0]?.id || '');
                    setShowAbsenceForm((prev) => !prev);
                  }}
                  className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                >
                  {showAbsenceForm ? '✕ Fechar' : '+ Nova Ausência'}
                </button>
              )}

              {section === 'congregacao_assistencia' && (
                <button
                  type="button"
                  onClick={() => setShowAdminAttForm((prev) => !prev)}
                  className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                >
                  {showAdminAttForm ? '✕ Fechar' : '+ Lançar Assistência'}
                </button>
              )}

              {section === 'congregacao_anuncios' && (
                <button
                  type="button"
                  onClick={() => setShowAnnouncementForm((prev) => !prev)}
                  className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                >
                  {showAnnouncementForm ? '✕ Fechar' : '+ Adicionar Anúncio'}
                </button>
              )}

              {(section === 'pessoas_todos' ||
                isReportSection ||
                section === 'congregacao_assistencia' ||
                section === 'designacoes_historico') && (
                <button
                  type="button"
                  onClick={exportarCSVAtual}
                  className="px-3 py-2 rounded-[2px] bg-white hover:bg-gray-100 text-[#212529] border border-[#CED4DA] text-xs font-semibold cursor-pointer"
                >
                  📥 Exportar CSV
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-[2px] bg-white hover:bg-gray-100 text-[#212529] border border-[#CED4DA] text-xs font-semibold cursor-pointer"
                title="Imprimir página"
              >
                🖨️ Imprimir
              </button>
            </div>
          </div>

          {/* ================= 1. DASHBOARD (PAINEL INICIAL) ================= */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="text-center py-2">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#9E8B5E] text-white flex items-center justify-center font-bold text-lg mb-2">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <h2 className="text-xl font-light text-[#212529]">
                  Olá, <strong className="font-semibold">{currentUser.name}</strong>
                </h2>
                <p className="text-xs text-[#6C757D] mt-0.5">
                  {congConfig.congregationName} • Período ativo: {selectedReportMonth}
                </p>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] divide-y divide-[#DEE2E6]">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-[#9E8B5E] font-bold">✓</span>
                    <button
                      type="button"
                      onClick={() => navigateTo('relatorios_resumo')}
                      className="text-[#1890FF] hover:underline font-medium text-left cursor-pointer"
                    >
                      Enviar relatório mensal da congregação ({selectedReportMonth})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSentToBranch(selectedReportMonth)}
                    className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-[2px] cursor-pointer ${
                      isSentToBranch ? 'bg-emerald-700 text-white' : 'bg-[#DC3545] text-white'
                    }`}
                  >
                    {isSentToBranch ? 'ENVIADO À FILIAL' : 'NÃO ENVIADO'}
                  </button>
                </div>

                {membrosEmFalta.length > 0 && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-amber-600 font-bold">!</span>
                      <button
                        type="button"
                        onClick={() => navigateTo('pessoas_em_falta')}
                        className="text-[#1890FF] hover:underline font-medium text-left cursor-pointer"
                      >
                        Verificar {membrosEmFalta.length} publicador(es) com relatório em falta
                      </button>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-[2px] bg-amber-600 text-white">
                      PENDENTE
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6C757D]">
                  Visão Geral (Widgets)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(['relatorios', 'reunioes', 'grupos', 'assistencia', 'anuncios'] as const).map(
                    (w) => {
                      const ativo = visibleWidgets.includes(w);
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() => toggleWidget(w)}
                          className={`px-2 py-1 rounded-[2px] text-[11px] font-medium border cursor-pointer ${
                            ativo
                              ? 'bg-[#373433] text-white border-[#373433]'
                              : 'bg-white text-[#495057] border-[#CED4DA]'
                          }`}
                        >
                          {ativo ? '✓ ' : '+ '}
                          {w.charAt(0).toUpperCase() + w.slice(1)}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleWidgets.includes('relatorios') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">
                        📊 Relatórios ({selectedReportMonth})
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleWidget('relatorios')}
                        className="text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex items-center gap-4 my-2">
                      <div className="w-20 h-20 rounded-full border-[8px] border-[#9E8B5E] flex items-center justify-center font-extrabold text-base text-[#212529] shrink-0">
                        {percentualRelatado}%
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <strong className="text-base block text-[#212529]">
                          {membrosComRelatorioMes.length} / {publicadoresReais.length} Relatado mês
                        </strong>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-2 py-0.5 rounded-[2px] bg-[#EFEFED] text-[#373433] font-semibold">
                            Entregues: {membrosComRelatorioMes.length}
                          </span>
                          <span className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 font-semibold">
                            Em falta: {membrosEmFalta.length}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('relatorios_resumo')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Abrir resumo completo →
                    </button>
                  </div>
                )}

                {visibleWidgets.includes('reunioes') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">📅 Reuniões Programadas</span>
                      <button
                        type="button"
                        onClick={() => toggleWidget('reunioes')}
                        className="text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    {midweekMeetings.length > 0 ? (
                      <div className="space-y-2 text-xs">
                        {midweekMeetings.slice(0, 3).map((m) => (
                          <div
                            key={m.id}
                            className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px] flex justify-between"
                          >
                            <strong className="text-[#212529]">{m.weekLabel}</strong>
                            <span className="text-[#6C757D]">Pres.: {m.chairman}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6C757D] py-4">
                        Nenhuma semana cadastrada no PostgreSQL ainda.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateTo('designacoes_meio_semana')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Abrir programação das reuniões →
                    </button>
                  </div>
                )}

                {visibleWidgets.includes('grupos') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">🌿 Grupos de Serviço de Campo</span>
                      <button
                        type="button"
                        onClick={() => toggleWidget('grupos')}
                        className="text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {gruposUnicos.length > 0 ? (
                        gruposUnicos.map((grp) => {
                          const doGrupo = publicadoresReais.filter((m) => m.serviceGroup === grp);
                          const relGrupo = doGrupo.filter((m) =>
                            (m.monthlyReports || []).some((r) => r.monthYear === selectedReportMonth)
                          );
                          return (
                            <div
                              key={grp}
                              className="flex justify-between items-center py-1.5 border-b border-[#F1F1EF] last:border-0"
                            >
                              <strong className="text-[#212529]">{grp}</strong>
                              <span className="px-2 py-0.5 rounded-[2px] bg-[#EFEFED] text-[#373433] font-semibold">
                                {relGrupo.length}/{doGrupo.length} Relatado
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-[#6C757D]">Nenhum grupo vinculado aos publicadores.</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('congregacao_grupos')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Ver cartões dos grupos →
                    </button>
                  </div>
                )}

                {visibleWidgets.includes('assistencia') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">🏛️ Assistência às Reuniões</span>
                      <button
                        type="button"
                        onClick={() => toggleWidget('assistencia')}
                        className="text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    {attendanceList.length > 0 ? (
                      <div className="space-y-2 text-xs">
                        {attendanceList.slice(-2).map((att) => {
                          const medFim = Math.round(
                            att.weekendTotal / Math.max(1, att.weekendMeetingsCount)
                          );
                          const medMeio = Math.round(
                            att.midweekTotal / Math.max(1, att.midweekMeetingsCount)
                          );
                          return (
                            <div
                              key={att.id}
                              className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]"
                            >
                              <strong className="block text-[#212529] mb-1">{att.monthLabel}</strong>
                              <div className="flex justify-between text-[#495057]">
                                <span>Meio Sem.: média {medMeio}</span>
                                <span>Fim Sem.: média {medFim}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6C757D] py-4">
                        Nenhum lançamento de assistência no PostgreSQL ainda.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateTo('congregacao_assistencia')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Ver tabela de assistência →
                    </button>
                  </div>
                )}

                {visibleWidgets.includes('anuncios') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">📌 Quadro de Anúncios</span>
                      <button
                        type="button"
                        onClick={() => toggleWidget('anuncios')}
                        className="text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    {announcementsList.length > 0 ? (
                      <div className="space-y-2 text-xs">
                        {announcementsList.slice(0, 2).map((ann) => (
                          <div
                            key={ann.id}
                            className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]"
                          >
                            <strong className="block text-[#212529]">{ann.title}</strong>
                            <span className="text-[11px] text-[#6C757D]">
                              {ann.category} • {ann.date}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6C757D] py-4">Nenhum anúncio publicado.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateTo('congregacao_anuncios')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Gerenciar quadro de anúncios →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 2. PESSOAS: TODOS OS PUBLICADORES ================= */}
          {section === 'pessoas_todos' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 space-y-3 print:hidden">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Buscar nome ou telefone..."
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white text-[#212529]"
                  />

                  <select
                    value={filterDesignation}
                    onChange={(e) => setFilterDesignation(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white text-[#212529]"
                  >
                    <option value="TODOS">Designação: Todas</option>
                    <option value="ANCIAO">Ancião</option>
                    <option value="SERVO">Servo Ministerial</option>
                    <option value="DESENVOLVEDOR">Desenvolvedor</option>
                    <option value="NENHUMA">Sem designação</option>
                  </select>

                  <select
                    value={filterModality}
                    onChange={(e) => setFilterModality(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white text-[#212529]"
                  >
                    <option value="TODOS">Situação: Todas</option>
                    <option value="PUBLICADOR">Publicador Batizado</option>
                    <option value="PIONEIRO_AUXILIAR">Pioneiro Auxiliar</option>
                    <option value="PIONEIRO_REGULAR">Pioneiro Regular</option>
                    <option value="PIONEIRO_ESPECIAL">Pioneiro Especial</option>
                  </select>

                  <select
                    value={filterGroup}
                    onChange={(e) => setFilterGroup(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white text-[#212529]"
                  >
                    <option value="TODOS">Grupo: Todos</option>
                    {gruposUnicos.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-[#6C757D]">
                    Exibindo <strong>{membrosFiltrados.length}</strong> de {publicadoresReais.length}{' '}
                    publicador(es)
                  </span>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-[#212529]">
                    <input
                      type="checkbox"
                      checked={sortByGroup}
                      onChange={(e) => setSortByGroup(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Ordenar por grupo</span>
                  </label>
                </div>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Nome & Situação</th>
                      <th className="py-3 px-4">Celular</th>
                      <th className="py-3 px-4">Grupo de Campo</th>
                      <th className="py-3 px-4">Meta</th>
                      <th className="py-3 px-4 text-right print:hidden">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {membrosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#6C757D]">
                          Nenhum publicador cadastrado ainda. Clique em{' '}
                          <strong>+ Adicionar Publicador</strong> acima para cadastrar.
                        </td>
                      </tr>
                    ) : (
                      membrosFiltrados.map((m) => {
                        const badges = getBadges(m.role);
                        return (
                          <tr key={m.id} className="hover:bg-[#FAF9F5]">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-[#E5E2D9] text-[#373433] font-bold flex items-center justify-center shrink-0">
                                  {m.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => abrirEdicaoPublicador(m)}
                                    className="text-sm font-semibold text-[#1890FF] hover:underline text-left cursor-pointer"
                                  >
                                    {m.name}
                                  </button>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {badges.map((b, idx) => (
                                      <span
                                        key={idx}
                                        style={{ backgroundColor: b.bg, color: b.text }}
                                        className="text-[10px] font-bold px-1.5 py-0.5 rounded-[2px]"
                                      >
                                        {b.label}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#212529]">{m.phone || '—'}</td>
                            <td className="py-3 px-4 text-[#495057]">{m.serviceGroup || '—'}</td>
                            <td className="py-3 px-4 font-semibold">
                              {m.monthlyGoal > 0 ? `${m.monthlyGoal}h/mês` : '—'}
                            </td>
                            <td className="py-3 px-4 text-right print:hidden">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => abrirHistoricoDePessoaNoAdmin(m.name)}
                                  className="px-2.5 py-1 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-[#212529] font-semibold cursor-pointer"
                                  title="Ver histórico de partes"
                                >
                                  📜 Partes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => abrirEdicaoPublicador(m)}
                                  className="px-2.5 py-1 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-[#212529] font-semibold cursor-pointer"
                                >
                                  ✏️ Editar
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 3. PESSOAS: ADICIONAR / EDITAR ================= */}
          {section === 'pessoas_adicionar' && (
            <form onSubmit={salvarPublicadorNoBanco} className="space-y-5 max-w-2xl text-xs">
              <fieldset className="bg-white border border-[#DEE2E6] rounded-[2px] p-5 space-y-3">
                <legend className="px-2 font-bold uppercase text-[#6C757D] text-[11px]">
                  Nome
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-semibold">Primeiro Nome *</label>
                    <input
                      type="text"
                      required
                      value={formFirstName}
                      onChange={(e) => setFormFirstName(e.target.value)}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">Sobrenome *</label>
                    <input
                      type="text"
                      required
                      value={formLastName}
                      onChange={(e) => setFormLastName(e.target.value)}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="bg-white border border-[#DEE2E6] rounded-[2px] p-5 space-y-3">
                <legend className="px-2 font-bold uppercase text-[#6C757D] text-[11px]">
                  Contato & Grupo
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-semibold">Celular / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: 68999991234"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">Grupo de Serviço de Campo</label>
                    <input
                      type="text"
                      value={formGroup}
                      onChange={(e) => setFormGroup(e.target.value)}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="bg-white border border-[#DEE2E6] rounded-[2px] p-5 space-y-3">
                <legend className="px-2 font-bold uppercase text-[#6C757D] text-[11px]">
                  Congregação & Privilégios
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block mb-1 font-semibold">Designação</label>
                    <select
                      value={formDesignation}
                      onChange={(e) => setFormDesignation(e.target.value)}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    >
                      <option value="NENHUMA">Nenhum</option>
                      <option value="SERVO">SM (Servo Ministerial)</option>
                      <option value="ANCIAO">Ancião</option>
                      <option value="DESENVOLVEDOR">Desenvolvedor</option>
                    </select>
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold">Situação</label>
                    <select
                      value={formModality}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormModality(val);
                        if (val === 'PIONEIRO_ESPECIAL') setFormGoal(100);
                        else if (val === 'PIONEIRO_REGULAR') setFormGoal(50);
                        else if (val === 'PIONEIRO_AUXILIAR') setFormGoal(30);
                        else setFormGoal(0);
                      }}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    >
                      <option value="PUBLICADOR">Publicador Batizado</option>
                      <option value="PIONEIRO_AUXILIAR">Pioneiro Auxiliar (30h)</option>
                      <option value="PIONEIRO_REGULAR">Pioneiro Regular (50h)</option>
                      <option value="PIONEIRO_ESPECIAL">Pioneiro Especial (100h)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold">Meta Mensal (horas)</label>
                    <input
                      type="number"
                      min={0}
                      value={formGoal}
                      onChange={(e) => setFormGoal(Number(e.target.value))}
                      className="w-full p-2.5 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-2 border-t border-[#EFEFEF]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCanTimer}
                      onChange={(e) => setFormCanTimer(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Liberar cronômetro no aplicativo</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCanViewAll}
                      onChange={(e) => setFormCanViewAll(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Pode visualizar relatórios e horas da congregação</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formCanAssign}
                      onChange={(e) => setFormCanAssign(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Pode editar escalas e enviar designações</span>
                  </label>
                </div>
              </fieldset>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingPerson}
                  className="px-5 py-2.5 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingPerson ? 'Salvando...' : 'Salvar'}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('pessoas_todos')}
                  className="px-4 py-2.5 rounded-[2px] bg-white border border-[#CED4DA] text-[#212529] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* ================= 4. PESSOAS: EM FALTA ================= */}
          {section === 'pessoas_em_falta' && (
            <div className="space-y-4">
              {publicadoresReais.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-sm text-[#6C757D]">
                  Nenhum publicador cadastrado ainda.
                </div>
              ) : membrosEmFalta.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-sm text-emerald-700 font-semibold">
                  🎉 Todos os {publicadoresReais.length} publicadores já entregaram o relatório de{' '}
                  {selectedReportMonth}!
                </div>
              ) : (
                gruposUnicos.map((grp) => {
                  const pendentesGrupo = membrosEmFalta.filter((m) => m.serviceGroup === grp);
                  if (pendentesGrupo.length === 0) return null;
                  return (
                    <div key={grp} className="bg-white border border-[#DEE2E6] rounded-[2px] p-4">
                      <h3 className="font-bold text-sm text-[#212529] pb-2 mb-2 border-b border-[#EFEFEF]">
                        {grp} ({pendentesGrupo.length} em falta)
                      </h3>
                      <div className="divide-y divide-[#F5F5F3] text-xs">
                        {pendentesGrupo.map((m) => (
                          <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <button
                                type="button"
                                onClick={() => abrirEdicaoPublicador(m)}
                                className="text-[#1890FF] font-semibold hover:underline cursor-pointer"
                              >
                                {m.name}
                              </button>
                              <span className="text-[#6C757D] ml-2">{m.phone}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  navigateTo('relatorios_detalhes');
                                  abrirLancamentoRapidoRelatorio(m);
                                }}
                                className="px-2 py-0.5 rounded-[2px] bg-[#9E8B5E] text-white font-semibold text-[10px] cursor-pointer"
                              >
                                + Lançar Relatório
                              </button>
                              <span className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                                NÃO RELATADO
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ================= 5. RELATÓRIOS: RESUMO ================= */}
          {section === 'relatorios_resumo' && (
            <div className="space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#DEE2E6] rounded-[2px] p-3 print:hidden">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('relatorios_detalhes')}
                    className="px-3 py-1.5 rounded-[2px] bg-[#373433] hover:bg-[#4A4645] text-white font-semibold cursor-pointer"
                  >
                    📋 Detalhes do Mês
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('pessoas_em_falta')}
                    className="px-3 py-1.5 rounded-[2px] bg-white hover:bg-gray-100 text-[#212529] border border-[#CED4DA] font-semibold cursor-pointer"
                  >
                    ⚠️ Em Falta ({membrosEmFalta.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSentToBranch(selectedReportMonth)}
                  className={`px-3.5 py-1.5 rounded-[2px] font-bold uppercase cursor-pointer ${
                    isSentToBranch
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#9E8B5E] hover:bg-[#8A784E] text-white'
                  }`}
                >
                  {isSentToBranch ? '✅ Enviado à Filial' : '📤 Marcar Enviado à Filial'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex justify-between items-center">
                  <div>
                    <span className="text-[11px] uppercase text-[#6C757D] font-bold block">
                      Publicadores Ativos
                    </span>
                    <span className="text-[11px] text-[#6C757D]">
                      {membrosComRelatorioMes.length} de {publicadoresReais.length} relataram (
                      {percentualRelatado}%)
                    </span>
                  </div>
                  <strong className="text-2xl font-bold text-[#212529]">
                    {publicadoresReais.length}
                  </strong>
                </div>

                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex justify-between items-center">
                  <div>
                    <span className="text-[11px] uppercase text-[#6C757D] font-bold block">
                      Assistência Média • Fim de Semana
                    </span>
                    <span className="text-[11px] text-[#6C757D]">
                      {attendanceList.length > 0
                        ? `Último mês (${attendanceList[attendanceList.length - 1].monthLabel})`
                        : 'Sem registros lançados'}
                    </span>
                  </div>
                  <strong className="text-2xl font-bold text-[#9E8B5E]">
                    {attendanceList.length > 0
                      ? Math.round(
                          attendanceList[attendanceList.length - 1].weekendTotal /
                            Math.max(1, attendanceList[attendanceList.length - 1].weekendMeetingsCount)
                        )
                      : '—'}
                  </strong>
                </div>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Tipo de Publicador</th>
                      <th className="py-3 px-4 text-right">Nº de Relatórios</th>
                      <th className="py-3 px-4 text-right">Horas</th>
                      <th className="py-3 px-4 text-right">Revisitas</th>
                      <th className="py-3 px-4 text-right">Estudos Bíblicos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    <tr>
                      <td className="py-3 px-4 font-semibold text-[#212529]">
                        {resumoCategorias.publicadores.titulo}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigateTo('relatorios_detalhes')}
                          className="text-[#1890FF] font-bold hover:underline cursor-pointer"
                        >
                          {resumoCategorias.publicadores.relatorios}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.publicadores.horas > 0
                          ? `${resumoCategorias.publicadores.horas}h`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.publicadores.revisitas}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.publicadores.estudos}
                      </td>
                    </tr>

                    <tr>
                      <td className="py-3 px-4 font-semibold text-[#212529]">
                        {resumoCategorias.auxiliares.titulo}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigateTo('relatorios_detalhes')}
                          className="text-[#1890FF] font-bold hover:underline cursor-pointer"
                        >
                          {resumoCategorias.auxiliares.relatorios}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">
                        {resumoCategorias.auxiliares.horas}h
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.auxiliares.revisitas}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.auxiliares.estudos}
                      </td>
                    </tr>

                    <tr>
                      <td className="py-3 px-4 font-semibold text-[#212529]">
                        {resumoCategorias.regulares.titulo}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigateTo('relatorios_detalhes')}
                          className="text-[#1890FF] font-bold hover:underline cursor-pointer"
                        >
                          {resumoCategorias.regulares.relatorios}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">
                        {resumoCategorias.regulares.horas}h
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.regulares.revisitas}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.regulares.estudos}
                      </td>
                    </tr>

                    <tr className="bg-[#F8F8F7] border-t-2 border-[#DEE2E6] font-bold text-[#212529]">
                      <td className="py-3 px-4">{resumoCategorias.total.titulo}</td>
                      <td className="py-3 px-4 text-right">{resumoCategorias.total.relatorios}</td>
                      <td className="py-3 px-4 text-right text-[#9E8B5E]">
                        {resumoCategorias.total.horas}h
                      </td>
                      <td className="py-3 px-4 text-right">{resumoCategorias.total.revisitas}</td>
                      <td className="py-3 px-4 text-right">{resumoCategorias.total.estudos}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 6. RELATÓRIOS: DETALHES DO MÊS ================= */}
          {section === 'relatorios_detalhes' && (
            <div className="space-y-4 text-xs">
              <fieldset className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 print:hidden">
                <legend className="px-2 font-bold uppercase text-[#6C757D] text-[11px]">
                  Filtrar por
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={detailHidePending}
                      onChange={(e) => setDetailHidePending(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Ocultar relatórios pendentes</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={detailGroupByService}
                      onChange={(e) => setDetailGroupByService(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Agrupar por grupo de campo</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={detailOnlyPioneers}
                      onChange={(e) => setDetailOnlyPioneers(e.target.checked)}
                      className="accent-[#9E8B5E] w-4 h-4"
                    />
                    <span>Somente Pioneiros</span>
                  </label>
                </div>
              </fieldset>

              {quickReportMember && (
                <form
                  onSubmit={salvarLancamentoRapidoRelatorio}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <div className="flex justify-between items-center">
                    <strong className="text-sm text-[#212529]">
                      ✍️ Lançar / Editar Relatório ({selectedReportMonth}) • {quickReportMember.name}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setQuickReportMember(null)}
                      className="text-xs text-gray-500 hover:text-black cursor-pointer"
                    >
                      ✕ Fechar
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Horas</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={quickHours}
                        onChange={(e) => setQuickHours(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Revisitas</label>
                      <input
                        type="number"
                        min={0}
                        value={quickRevisitas}
                        onChange={(e) => setQuickRevisitas(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Estudos Bíblicos</label>
                      <input
                        type="number"
                        min={0}
                        value={quickEstudos}
                        onChange={(e) => setQuickEstudos(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Observações</label>
                      <input
                        type="text"
                        value={quickObs}
                        onChange={(e) => setQuickObs(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingQuickReport}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingQuickReport ? 'Salvando...' : '💾 Gravar no PostgreSQL'}
                  </button>
                </form>
              )}

              {membrosDetalhesFiltrados.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhum publicador para exibir com os filtros atuais.
                </div>
              ) : (
                (detailGroupByService ? gruposUnicos : ['TODOS']).map((grupoAtual) => {
                  const linhasTabela =
                    grupoAtual === 'TODOS'
                      ? membrosDetalhesFiltrados
                      : membrosDetalhesFiltrados.filter((m) => m.serviceGroup === grupoAtual);

                  if (linhasTabela.length === 0) return null;

                  return (
                    <div
                      key={grupoAtual}
                      className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto"
                    >
                      {grupoAtual !== 'TODOS' && (
                        <div className="px-4 py-2.5 bg-[#EFEFED] border-b border-[#DEE2E6] font-bold text-[#212529] flex justify-between">
                          <span>🌿 {grupoAtual}</span>
                          <span className="text-[#6C757D] font-normal">
                            {linhasTabela.length} publicador(es)
                          </span>
                        </div>
                      )}

                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F8F8F7] border-b border-[#DEE2E6] text-[#495057] uppercase text-[10px]">
                            <th
                              onClick={() => handleDetailSort('name')}
                              className="py-2.5 px-3 cursor-pointer hover:text-black"
                            >
                              Nome {detailSortKey === 'name' ? (detailSortAsc ? '▲' : '▼') : ''}
                            </th>
                            <th
                              onClick={() => handleDetailSort('serviceGroup')}
                              className="py-2.5 px-3 cursor-pointer hover:text-black"
                            >
                              Grupo{' '}
                              {detailSortKey === 'serviceGroup' ? (detailSortAsc ? '▲' : '▼') : ''}
                            </th>
                            <th className="py-2.5 px-3">Situação</th>
                            <th
                              onClick={() => handleDetailSort('hours')}
                              className="py-2.5 px-3 text-right cursor-pointer hover:text-black"
                            >
                              Horas {detailSortKey === 'hours' ? (detailSortAsc ? '▲' : '▼') : ''}
                            </th>
                            <th
                              onClick={() => handleDetailSort('revisitas')}
                              className="py-2.5 px-3 text-right cursor-pointer hover:text-black"
                            >
                              Rev.{' '}
                              {detailSortKey === 'revisitas' ? (detailSortAsc ? '▲' : '▼') : ''}
                            </th>
                            <th
                              onClick={() => handleDetailSort('estudos')}
                              className="py-2.5 px-3 text-right cursor-pointer hover:text-black"
                            >
                              Estudos{' '}
                              {detailSortKey === 'estudos' ? (detailSortAsc ? '▲' : '▼') : ''}
                            </th>
                            <th className="py-2.5 px-3">Observações</th>
                            <th className="py-2.5 px-3 text-right print:hidden">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEFEF]">
                          {linhasTabela.map((m) => {
                            const rel = (m.monthlyReports || []).find(
                              (r) => r.monthYear === selectedReportMonth
                            );
                            const badges = getBadges(m.role);
                            return (
                              <tr
                                key={m.id}
                                className={
                                  rel ? 'bg-emerald-50/60 hover:bg-emerald-50' : 'hover:bg-gray-50'
                                }
                              >
                                <td className="py-2.5 px-3 font-semibold text-[#212529]">
                                  <span
                                    className={`inline-block w-2 h-2 rounded-full mr-2 ${
                                      rel ? 'bg-emerald-600' : 'bg-red-500'
                                    }`}
                                  />
                                  {m.name}
                                </td>
                                <td className="py-2.5 px-3 text-[#6C757D]">{m.serviceGroup}</td>
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap gap-1">
                                    {badges.map((b, i) => (
                                      <span
                                        key={i}
                                        style={{ backgroundColor: b.bg, color: b.text }}
                                        className="text-[9px] font-bold px-1.5 py-0.5 rounded-[2px]"
                                      >
                                        {b.short}
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold">
                                  {rel ? `${rel.totalHours}h` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {rel ? rel.revisitas : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {rel ? rel.estudos : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-[#6C757D] max-w-[180px] truncate">
                                  {rel ? rel.observacoes || 'Relatado' : 'Em falta'}
                                </td>
                                <td className="py-2.5 px-3 text-right print:hidden">
                                  <button
                                    type="button"
                                    onClick={() => abrirLancamentoRapidoRelatorio(m)}
                                    className="px-2 py-0.5 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-[10px] font-semibold cursor-pointer"
                                  >
                                    {rel ? '✏️ Editar' : '+ Lançar'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ================= 7. RELATÓRIOS: MÉDIAS DA CONGREGAÇÃO ================= */}
          {section === 'relatorios_medias' && (
            <div className="space-y-4 text-xs">
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4">
                <p className="text-[#495057]">
                  Médias calculadas com base nos relatórios entregues em{' '}
                  <strong>{selectedReportMonth}</strong>.
                </p>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Categoria</th>
                      <th className="py-3 px-4 text-right">Relatórios</th>
                      <th className="py-3 px-4 text-right">Média de Horas</th>
                      <th className="py-3 px-4 text-right">Média de Revisitas</th>
                      <th className="py-3 px-4 text-right">Média de Estudos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {[
                      resumoCategorias.publicadores,
                      resumoCategorias.auxiliares,
                      resumoCategorias.regulares,
                    ].map((cat) => {
                      const div = Math.max(1, cat.relatorios);
                      return (
                        <tr key={cat.titulo}>
                          <td className="py-3 px-4 font-semibold text-[#212529]">{cat.titulo}</td>
                          <td className="py-3 px-4 text-right">{cat.relatorios}</td>
                          <td className="py-3 px-4 text-right font-bold">
                            {cat.relatorios > 0 ? `${(cat.horas / div).toFixed(1)}h` : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {cat.relatorios > 0 ? (cat.revisitas / div).toFixed(1) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {cat.relatorios > 0 ? (cat.estudos / div).toFixed(1) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#F8F8F7] border-t-2 border-[#DEE2E6] font-bold">
                      <td className="py-3 px-4">Total Geral</td>
                      <td className="py-3 px-4 text-right">{resumoCategorias.total.relatorios}</td>
                      <td className="py-3 px-4 text-right text-[#9E8B5E]">
                        {resumoCategorias.total.relatorios > 0
                          ? `${(
                              resumoCategorias.total.horas / resumoCategorias.total.relatorios
                            ).toFixed(1)}h`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.total.relatorios > 0
                          ? (
                              resumoCategorias.total.revisitas / resumoCategorias.total.relatorios
                            ).toFixed(1)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {resumoCategorias.total.relatorios > 0
                          ? (
                              resumoCategorias.total.estudos / resumoCategorias.total.relatorios
                            ).toFixed(1)
                          : '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 8. DESIGNAÇÕES: MEIO DE SEMANA ================= */}
          {section === 'designacoes_meio_semana' && (
            <div className="space-y-4 text-xs">
              <div className="print:hidden">
                <MeetingPartTimer
                  apiUrl={apiUrl}
                  theme="light"
                  weekLabel={reuniaoAtiva?.weekLabel || 'Semana Atual'}
                  defaultMeetingType="Meio de Semana"
                  options={timerPartOptions}
                  canControl={true}
                  onSavedToPostgres={() => void onRefreshData()}
                />
              </div>

              {showNewWeekBox && (
                <form
                  onSubmit={criarNovaSemanaAdmin}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <strong className="text-sm text-[#212529] block">
                    📅 Cadastrar Nova Semana no PostgreSQL
                  </strong>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Intervalo da Semana *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 14–20 de dez. de 2026"
                        value={newWeekLabel}
                        onChange={(e) => setNewWeekLabel(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Data da Reunião</label>
                      <input
                        type="text"
                        placeholder="Ex: quarta-feira, 16 de dezembro"
                        value={newMeetingDate}
                        onChange={(e) => setNewMeetingDate(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Leitura Bíblica</label>
                      <input
                        type="text"
                        placeholder="Ex: EZEQUIEL 3-5"
                        value={newBibleReading}
                        onChange={(e) => setNewBibleReading(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Presidente *</label>
                      <input
                        type="text"
                        required
                        placeholder="Nome do presidente"
                        value={newChairman}
                        onChange={(e) => setNewChairman(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Oração Inicial</label>
                      <input
                        type="text"
                        placeholder="Nome"
                        value={newOpeningPrayer}
                        onChange={(e) => setNewOpeningPrayer(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Oração Final</label>
                      <input
                        type="text"
                        placeholder="Nome"
                        value={newClosingPrayer}
                        onChange={(e) => setNewClosingPrayer(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Cântico Inicial</label>
                      <input
                        type="text"
                        placeholder="Ex: Cântico 10"
                        value={newOpeningSong}
                        onChange={(e) => setNewOpeningSong(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Cântico Final</label>
                      <input
                        type="text"
                        placeholder="Ex: Cântico 42"
                        value={newClosingSong}
                        onChange={(e) => setNewClosingSong(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingWeek}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingWeek ? 'Salvando...' : '💾 Salvar Semana no PostgreSQL'}
                  </button>
                </form>
              )}

              {midweekMeetings.length > 0 && (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#495057]">Semana selecionada:</span>
                    <select
                      value={reuniaoAtiva?.id || ''}
                      onChange={(e) => {
                        setSelectedMeetingId(e.target.value);
                        setShowPartForm(false);
                      }}
                      className="p-1.5 rounded-[2px] border border-[#CED4DA] font-bold text-[#212529] bg-white"
                    >
                      {midweekMeetings.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.weekLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {reuniaoAtiva && (
                    <button
                      type="button"
                      onClick={() => removerSemanaInteiraAdmin(reuniaoAtiva.id)}
                      className="px-2.5 py-1 rounded-[2px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold cursor-pointer"
                    >
                      🗑️ Remover Semana
                    </button>
                  )}
                </div>
              )}

              {showPartForm && reuniaoAtiva && (
                <form
                  onSubmit={salvarParteNaSemana}
                  className="bg-white border-2 border-[#373433] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <div className="flex justify-between items-center">
                    <strong className="text-sm text-[#212529]">
                      {editingPartIndex !== null
                        ? '✏️ Editar Parte da Reunião'
                        : '➕ Adicionar Parte na Reunião'}
                    </strong>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPartForm(false);
                        setEditingPartIndex(null);
                      }}
                      className="text-xs text-gray-500 hover:text-black cursor-pointer"
                    >
                      ✕ Fechar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Seção</label>
                      <select
                        value={partSection}
                        onChange={(e) => setPartSection(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                      >
                        {SECOES_REUNIAO.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Título Numerado *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 1. Discurso de Tesouros"
                        value={partTitle}
                        onChange={(e) => setPartTitle(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Duração / Detalhe</label>
                      <input
                        type="text"
                        placeholder="Ex: 10 min"
                        value={partDuration}
                        onChange={(e) => setPartDuration(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Titular Designado (Publicador)</label>
                      <input
                        type="text"
                        list="lista-publicadores-admin"
                        placeholder="Escolha ou digite o nome..."
                        value={partAssignee}
                        onChange={(e) => setPartAssignee(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Ajudante (opcional)</label>
                      <input
                        type="text"
                        list="lista-publicadores-admin"
                        placeholder="Nome do ajudante..."
                        value={partAssistant}
                        onChange={(e) => setPartAssistant(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>

                  <datalist id="lista-publicadores-admin">
                    {publicadoresReais.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>

                  <button
                    type="submit"
                    disabled={savingPart}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingPart ? 'Salvando...' : '💾 Salvar Parte no PostgreSQL'}
                  </button>
                </form>
              )}

              {!reuniaoAtiva ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhuma semana cadastrada ainda. Clique em <strong>+ Nova Semana</strong> no topo
                  para criar a primeira programação.
                </div>
              ) : (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] flex flex-col md:flex-row overflow-hidden">
                  <div className="md:w-36 bg-[#9E8B5E] text-white p-4 flex flex-col items-center justify-start text-center shrink-0">
                    <span className="text-[10px] uppercase tracking-widest font-bold opacity-90">
                      MEIO DE SEMANA
                    </span>
                    <strong className="text-sm mt-1 leading-snug">{reuniaoAtiva.weekLabel}</strong>
                    {cabecalhoReuniaoAtiva?.title && (
                      <span className="text-[11px] mt-2 opacity-90 border-t border-white/25 pt-2">
                        {cabecalhoReuniaoAtiva.title}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-[#EFEFEF]">
                      <div>
                        <span className="text-[10px] uppercase text-[#6C757D] font-bold block">
                          Presidente
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirHistoricoDePessoaNoAdmin(reuniaoAtiva.chairman)}
                          className="text-sm font-bold text-[#1890FF] hover:underline cursor-pointer text-left"
                        >
                          {reuniaoAtiva.chairman}
                        </button>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#6C757D] font-bold block">
                          Oração Inicial
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirHistoricoDePessoaNoAdmin(reuniaoAtiva.openingPrayer)}
                          className="text-sm font-bold text-[#1890FF] hover:underline cursor-pointer text-left"
                        >
                          {reuniaoAtiva.openingPrayer}
                        </button>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#6C757D] font-bold block">
                          Oração Final
                        </span>
                        <button
                          type="button"
                          onClick={() => abrirHistoricoDePessoaNoAdmin(reuniaoAtiva.closingPrayer)}
                          className="text-sm font-bold text-[#1890FF] hover:underline cursor-pointer text-left"
                        >
                          {reuniaoAtiva.closingPrayer}
                        </button>
                      </div>
                    </div>

                    {partesCorpoReuniao.length === 0 ? (
                      <p className="text-[#6C757D] py-4 text-center">
                        Nenhuma parte interna adicionada ainda. Clique em{' '}
                        <strong>+ Adicionar Parte</strong> acima.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {partesCorpoReuniao.map((parte, idx) => {
                          const preenchido = Boolean(parte.assignee && parte.assignee.trim());
                          return (
                            <div
                              key={`${parte.title}-${idx}`}
                              style={{ borderLeftColor: corBarraSecao(parte.section) }}
                              className="border border-[#E5E5E0] border-l-4 rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F5]"
                            >
                              <div className="space-y-0.5">
                                <span
                                  style={{ color: corBarraSecao(parte.section) }}
                                  className="text-[10px] font-extrabold uppercase tracking-wider block"
                                >
                                  {parte.section} {parte.description ? `• ${parte.description}` : ''}
                                </span>
                                <strong className="text-sm text-[#1890FF] block">
                                  {parte.title}
                                </strong>
                                {parte.assistant && (
                                  <span className="text-[11px] text-[#6C757D] block">
                                    Ajudante:{' '}
                                    <button
                                      type="button"
                                      onClick={() => abrirHistoricoDePessoaNoAdmin(parte.assistant!)}
                                      className="font-bold text-[#1890FF] hover:underline cursor-pointer"
                                    >
                                      {parte.assistant}
                                    </button>
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 print:hidden">
                                <div className="flex items-center gap-1.5 bg-white border border-[#CED4DA] rounded-[2px] px-2 py-1">
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                      preenchido ? 'bg-emerald-600' : 'bg-red-500'
                                    }`}
                                    title={preenchido ? 'Designado' : 'Pendente'}
                                  />
                                  <select
                                    value={parte.assignee || ''}
                                    onChange={(e) =>
                                      trocarDesignadoDiretoNaLinha(idx, e.target.value)
                                    }
                                    className="text-xs font-semibold text-[#212529] bg-transparent focus:outline-none max-w-[170px]"
                                  >
                                    <option value="">Não selecionado</option>
                                    {parte.assignee &&
                                      !publicadoresReais.some((m) => m.name === parte.assignee) && (
                                        <option value={parte.assignee}>{parte.assignee}</option>
                                      )}
                                    {publicadoresReais.map((m) => (
                                      <option key={m.id} value={m.name}>
                                        {m.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                {preenchido && (
                                  <button
                                    type="button"
                                    onClick={() => abrirHistoricoDePessoaNoAdmin(parte.assignee)}
                                    className="px-2 py-1 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-xs cursor-pointer"
                                    title={`Ver histórico de ${parte.assignee}`}
                                  >
                                    📜
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => abrirEditarParteAdmin(idx)}
                                  className="px-2 py-1 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-xs cursor-pointer"
                                  title="Editar parte"
                                >
                                  ✏️
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removerParteNaSemana(idx)}
                                  className="px-2 py-1 rounded-[2px] border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs cursor-pointer"
                                  title="Remover parte"
                                >
                                  🗑️
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= 9. DESIGNAÇÕES: FIM DE SEMANA ================= */}
          {section === 'designacoes_fim_semana' && (
            <div className="space-y-4 text-xs">
              <div className="print:hidden">
                <MeetingPartTimer
                  apiUrl={apiUrl}
                  theme="light"
                  weekLabel={reuniaoAtiva?.weekLabel || chaveFdsAtiva}
                  defaultMeetingType="Fim de Semana"
                  options={timerPartOptions}
                  canControl={true}
                  onSavedToPostgres={() => void onRefreshData()}
                />
              </div>

              {midweekMeetings.length > 0 && (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-3 flex items-center gap-2 print:hidden">
                  <span className="font-bold text-[#495057]">Semana de referência:</span>
                  <select
                    value={reuniaoAtiva?.id || ''}
                    onChange={(e) => setSelectedMeetingId(e.target.value)}
                    className="p-1.5 rounded-[2px] border border-[#CED4DA] font-bold text-[#212529] bg-white"
                  >
                    {midweekMeetings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.weekLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block mb-1 font-semibold">Data da Reunião de Fim de Semana</label>
                    <input
                      type="text"
                      placeholder="Ex: sábado, 19 de dezembro de 2026"
                      value={dadosFdsAtual.meetingDate}
                      onChange={(e) =>
                        salvarFimDeSemanaAdmin({ ...dadosFdsAtual, meetingDate: e.target.value })
                      }
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">Presidente</label>
                    <input
                      type="text"
                      list="lista-pub-fds"
                      placeholder="Nome do presidente"
                      value={dadosFdsAtual.chairman}
                      onChange={(e) =>
                        salvarFimDeSemanaAdmin({ ...dadosFdsAtual, chairman: e.target.value })
                      }
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                    />
                  </div>
                </div>

                <fieldset className="border border-[#DEE2E6] rounded-[2px] p-4 space-y-3">
                  <legend className="px-2 font-bold uppercase text-[#387482] text-[11px]">
                    Discurso Público
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Tema do Discurso</label>
                      <input
                        type="text"
                        value={dadosFdsAtual.publicTalkTitle}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            publicTalkTitle: e.target.value,
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Orador</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.publicTalkSpeaker}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            publicTalkSpeaker: e.target.value,
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Congregação de Origem</label>
                      <input
                        type="text"
                        value={dadosFdsAtual.publicTalkOrigin}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            publicTalkOrigin: e.target.value,
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="border border-[#DEE2E6] rounded-[2px] p-4 space-y-3">
                  <legend className="px-2 font-bold uppercase text-[#2D6A5B] text-[11px]">
                    Estudo de A Sentinela
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Tema do Estudo</label>
                      <input
                        type="text"
                        value={dadosFdsAtual.watchtowerTitle}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            watchtowerTitle: e.target.value,
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Leitor de A Sentinela</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.watchtowerReader}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            watchtowerReader: e.target.value,
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Cânticos (Início / Fim)</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Início"
                          value={dadosFdsAtual.watchtowerSongStart}
                          onChange={(e) =>
                            salvarFimDeSemanaAdmin({
                              ...dadosFdsAtual,
                              watchtowerSongStart: e.target.value,
                            })
                          }
                          className="w-1/2 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                        <input
                          type="text"
                          placeholder="Fim"
                          value={dadosFdsAtual.watchtowerSongEnd}
                          onChange={(e) =>
                            salvarFimDeSemanaAdmin({
                              ...dadosFdsAtual,
                              watchtowerSongEnd: e.target.value,
                            })
                          }
                          className="w-1/2 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                      </div>
                    </div>
                  </div>
                </fieldset>

                <fieldset className="border border-[#DEE2E6] rounded-[2px] p-4 space-y-3">
                  <legend className="px-2 font-bold uppercase text-[#3B7A57] text-[11px]">
                    Áudio/Vídeo & Indicadores
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Áudio e Vídeo</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.audioPerson}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({ ...dadosFdsAtual, audioPerson: e.target.value })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Microfone Volante 1</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.mics[0]?.name || ''}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            mics: [
                              { name: e.target.value, role: 'Palco e Microfone' },
                              dadosFdsAtual.mics[1] || { name: '', role: 'Microfone' },
                            ],
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Microfone Volante 2</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.mics[1]?.name || ''}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            mics: [
                              dadosFdsAtual.mics[0] || { name: '', role: 'Palco e Microfone' },
                              { name: e.target.value, role: 'Microfone' },
                            ],
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Indicador Interno</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.attendants[0]?.name || ''}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            attendants: [
                              { name: e.target.value, role: 'Interno' },
                              dadosFdsAtual.attendants[1] || { name: '', role: 'Externo' },
                            ],
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Indicador Externo</label>
                      <input
                        type="text"
                        list="lista-pub-fds"
                        value={dadosFdsAtual.attendants[1]?.name || ''}
                        onChange={(e) =>
                          salvarFimDeSemanaAdmin({
                            ...dadosFdsAtual,
                            attendants: [
                              dadosFdsAtual.attendants[0] || { name: '', role: 'Interno' },
                              { name: e.target.value, role: 'Externo' },
                            ],
                          })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                </fieldset>

                <datalist id="lista-pub-fds">
                  {publicadoresReais.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
              </div>
            </div>
          )}

          {/* ================= 10. DESIGNAÇÕES: HISTÓRICO DE PARTES POR PESSOA ================= */}
          {section === 'designacoes_historico' && (
            <div className="space-y-4 text-xs">
              {showAddHistoryForm && (
                <form
                  onSubmit={salvarNovoRegistroHistoricoNoBanco}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <strong className="text-sm text-[#212529] block">
                    📜 Registrar Parte no Histórico (PostgreSQL)
                  </strong>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Nome da Pessoa *</label>
                      <input
                        type="text"
                        required
                        list="lista-pessoas-historico-admin"
                        placeholder="Nome do publicador..."
                        value={histFormPerson}
                        onChange={(e) => setHistFormPerson(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Data *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 16/12/2026"
                        value={histFormDate}
                        onChange={(e) => setHistFormDate(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Parte / Designação *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: 3. Leitura da Bíblia"
                        value={histFormPart}
                        onChange={(e) => setHistFormPart(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Função na Parte</label>
                      <select
                        value={histFormRole}
                        onChange={(e) =>
                          setHistFormRole(e.target.value as 'Publicador' | 'Ajudante')
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                      >
                        <option value="Publicador">Publicador (Titular)</option>
                        <option value="Ajudante">Ajudante</option>
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Com quem fez (opcional)</label>
                      <input
                        type="text"
                        list="lista-pessoas-historico-admin"
                        placeholder="Nome do ajudante ou titular..."
                        value={histFormPartner}
                        onChange={(e) => setHistFormPartner(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>

                  <datalist id="lista-pessoas-historico-admin">
                    {pessoasComHistoricoList.map((nome) => (
                      <option key={nome} value={nome} />
                    ))}
                  </datalist>

                  <button
                    type="submit"
                    disabled={savingHistoryRecord}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingHistoryRecord ? 'Salvando...' : '💾 Salvar no PostgreSQL'}
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 space-y-3 print:hidden">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block mb-1 font-semibold text-[#495057]">Buscar Pessoa:</label>
                    <input
                      type="text"
                      placeholder="Digite o nome..."
                      value={historyFilterSearch}
                      onChange={(e) => setHistoryFilterSearch(e.target.value)}
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                    />
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold text-[#495057]">
                      Pessoa Selecionada:
                    </label>
                    <select
                      value={pessoaAtivaHist}
                      onChange={(e) => setSelectedHistoryPerson(e.target.value)}
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white font-bold text-[#212529]"
                    >
                      {pessoasFiltradasHist.length === 0 ? (
                        <option value="">Nenhuma pessoa encontrada</option>
                      ) : (
                        pessoasFiltradasHist.map((nome) => (
                          <option key={nome} value={nome}>
                            {nome} ({(peopleHistoryMap[nome] || []).length} parte(s))
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block mb-1 font-semibold text-[#495057]">
                      Filtrar por Função:
                    </label>
                    <select
                      value={historyFilterRole}
                      onChange={(e) =>
                        setHistoryFilterRole(
                          e.target.value as 'TODOS' | 'Publicador' | 'Ajudante'
                        )
                      }
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                    >
                      <option value="TODOS">Todas (Publicador e Ajudante)</option>
                      <option value="Publicador">Somente como Publicador (Titular)</option>
                      <option value="Ajudante">Somente como Ajudante</option>
                    </select>
                  </div>
                </div>

                {pessoaAtivaHist && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFEFEF]">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm text-[#212529]">{pessoaAtivaHist}</strong>
                      <span className="px-2 py-0.5 rounded-[2px] bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                        Publicador:{' '}
                        {(peopleHistoryMap[pessoaAtivaHist] || []).filter(
                          (r) => r.roleType === 'Publicador'
                        ).length}
                      </span>
                      <span className="px-2 py-0.5 rounded-[2px] bg-sky-100 text-sky-800 font-bold text-[11px]">
                        Ajudante:{' '}
                        {(peopleHistoryMap[pessoaAtivaHist] || []).filter(
                          (r) => r.roleType === 'Ajudante'
                        ).length}
                      </span>
                    </div>
                    <span className="text-[#6C757D]">
                      Total exibido: <strong>{registrosHistoricoDaPessoa.length}</strong> registro(s)
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4">Quando / Semana</th>
                      <th className="py-3 px-4">Parte</th>
                      <th className="py-3 px-4">Função</th>
                      <th className="py-3 px-4">Com quem fez</th>
                      <th className="py-3 px-4 text-right print:hidden">Origem / Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {!pessoaAtivaHist || registrosHistoricoDaPessoa.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#6C757D]">
                          Nenhuma parte registrada para{' '}
                          <strong>{pessoaAtivaHist || 'esta seleção'}</strong> ainda. Clique em{' '}
                          <strong>+ Registrar Parte</strong> acima ou preencha as designações nas
                          reuniões da semana.
                        </td>
                      </tr>
                    ) : (
                      registrosHistoricoDaPessoa.map((reg, idx) => {
                        const ehAjudante = reg.roleType === 'Ajudante';
                        return (
                          <tr
                            key={`${reg.id || reg.whenLabel}-${reg.partTitle}-${idx}`}
                            className="hover:bg-[#FAF9F5]"
                          >
                            <td className="py-3 px-4 font-bold text-[#212529] whitespace-nowrap">
                              {reg.dateStr}
                            </td>
                            <td className="py-3 px-4 text-[#495057]">{reg.whenLabel}</td>
                            <td className="py-3 px-4">
                              <strong className="text-[#212529] block">{reg.partTitle}</strong>
                              <span className="text-[10px] text-[#6C757D]">{reg.section}</span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-[2px] text-[10px] font-bold ${
                                  ehAjudante
                                    ? 'bg-sky-100 text-sky-800 border border-sky-200'
                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                }`}
                              >
                                {ehAjudante ? 'Ajudante' : 'Publicador'}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              {reg.partner ? (
                                <div>
                                  <span className="text-[10px] text-[#6C757D] block">
                                    {ehAjudante ? 'Fez com (Titular):' : 'Fez com (Ajudante):'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => abrirHistoricoDePessoaNoAdmin(reg.partner!)}
                                    className="font-bold text-[#1890FF] hover:underline cursor-pointer text-left"
                                  >
                                    {reg.partner}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[#6C757D]">Individual</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right print:hidden">
                              {reg.id ? (
                                <button
                                  type="button"
                                  onClick={() => excluirRegistroHistoricoManual(reg.id!)}
                                  className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold cursor-pointer"
                                  title="Remover registro manual"
                                >
                                  🗑️
                                </button>
                              ) : (
                                <span className="text-[10px] text-[#6C757D] bg-[#F1F1EF] px-2 py-0.5 rounded-[2px]">
                                  Reunião
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 11. DESIGNAÇÕES: MATRIZ DE PRIVILÉGIOS ================= */}
          {section === 'designacoes_privilegios' && (
            <div className="space-y-4 text-xs">
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div className="flex flex-wrap gap-2.5 flex-1">
                  <input
                    type="text"
                    placeholder="Buscar publicador..."
                    value={privFilterSearch}
                    onChange={(e) => setPrivFilterSearch(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white w-48"
                  />
                  <select
                    value={privFilterDesignation}
                    onChange={(e) => setPrivFilterDesignation(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                  >
                    <option value="TODOS">Designação: Todas</option>
                    <option value="ANCIAO">Anciãos</option>
                    <option value="SERVO">Servos Ministeriais</option>
                    <option value="NENHUMA">Não designados</option>
                  </select>
                  <select
                    value={privFilterGroup}
                    onChange={(e) => setPrivFilterGroup(e.target.value)}
                    className="p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                  >
                    <option value="TODOS">Grupo: Todos</option>
                    {gruposUnicos.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {privSavedFeedback && (
                    <span className="text-emerald-700 font-bold">✓ Matriz salva</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setPrivSavedFeedback(true)}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer"
                  >
                    💾 Salvar Privilégios
                  </button>
                </div>
              </div>

              {publicadoresReais.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhum publicador cadastrado ainda. Adicione publicadores para configurar os privilégios.
                </div>
              ) : (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] text-[10px] uppercase">
                        <th className="py-2.5 px-3 sticky left-0 bg-[#F1F1EF] z-10 min-w-[170px]">
                          Publicador
                        </th>
                        {PRIVILEGIOS_LISTA.map((priv) => (
                          <th key={priv} className="py-2.5 px-2 text-center min-w-[78px]">
                            {priv}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEFEF]">
                      {publicadoresReais
                        .filter((m) => {
                          if (
                            privFilterSearch.trim() &&
                            !m.name.toLowerCase().includes(privFilterSearch.trim().toLowerCase())
                          ) {
                            return false;
                          }
                          const { designation } = parseRoleParts(m.role);
                          if (
                            privFilterDesignation !== 'TODOS' &&
                            designation !== privFilterDesignation
                          ) {
                            return false;
                          }
                          if (privFilterGroup !== 'TODOS' && m.serviceGroup !== privFilterGroup) {
                            return false;
                          }
                          return true;
                        })
                        .map((m) => {
                          const ativos = privilegesByMember[m.id] || [];
                          return (
                            <tr key={m.id} className="hover:bg-[#FAF9F5]">
                              <td className="py-2.5 px-3 font-semibold text-[#212529] sticky left-0 bg-white z-10 border-r border-[#EFEFEF]">
                                <span className="block">{m.name}</span>
                                <span className="text-[10px] text-[#6C757D] font-normal">
                                  {m.serviceGroup}
                                </span>
                              </td>
                              {PRIVILEGIOS_LISTA.map((priv) => {
                                const marcado = ativos.includes(priv);
                                return (
                                  <td key={priv} className="py-2.5 px-2 text-center">
                                    <input
                                      type="checkbox"
                                      checked={marcado}
                                      onChange={() => alternarPrivilegio(m.id, priv)}
                                      className="accent-[#9E8B5E] w-4 h-4 cursor-pointer"
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= 12. DESIGNAÇÕES: AUSÊNCIAS ================= */}
          {section === 'designacoes_ausencias' && (
            <div className="space-y-4 text-xs">
              {showAbsenceForm && (
                <form
                  onSubmit={adicionarAusencia}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <strong className="text-sm text-[#212529] block">
                    📅 Registrar Período de Ausência
                  </strong>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block mb-1 font-semibold">Publicador *</label>
                      <select
                        value={absMemberId}
                        onChange={(e) => setAbsMemberId(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                      >
                        {publicadoresReais.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">De *</label>
                      <input
                        type="date"
                        required
                        value={absFrom}
                        onChange={(e) => setAbsFrom(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Até *</label>
                      <input
                        type="date"
                        required
                        value={absTo}
                        onChange={(e) => setAbsTo(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={absOnlyPublic}
                        onChange={(e) => setAbsOnlyPublic(e.target.checked)}
                        className="accent-[#9E8B5E] w-4 h-4"
                      />
                      <span>Apenas Testemunho Público</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Observações (opcional)..."
                      value={absNotes}
                      onChange={(e) => setAbsNotes(e.target.value)}
                      className="flex-1 min-w-[200px] p-2 rounded-[2px] border border-[#CED4DA]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer"
                  >
                    💾 Salvar Ausência
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Nome</th>
                      <th className="py-3 px-4">Apenas Test. Público</th>
                      <th className="py-3 px-4">De</th>
                      <th className="py-3 px-4">Até</th>
                      <th className="py-3 px-4">Observações</th>
                      <th className="py-3 px-4 text-right print:hidden">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {absencesList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[#6C757D]">
                          Nenhuma ausência registrada. Clique em <strong>+ Nova Ausência</strong> para adicionar.
                        </td>
                      </tr>
                    ) : (
                      absencesList.map((abs) => (
                        <tr key={abs.id}>
                          <td className="py-3 px-4 font-semibold text-[#212529]">{abs.memberName}</td>
                          <td className="py-3 px-4">{abs.onlyPublicWitnessing ? 'Sim' : 'Não'}</td>
                          <td className="py-3 px-4">{abs.dateFrom}</td>
                          <td className="py-3 px-4">{abs.dateTo}</td>
                          <td className="py-3 px-4 text-[#6C757D]">{abs.notes || '—'}</td>
                          <td className="py-3 px-4 text-right print:hidden">
                            <button
                              type="button"
                              onClick={() => removerAusencia(abs.id)}
                              className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold cursor-pointer"
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 13. CONGREGAÇÃO: GRUPOS DE CAMPO ================= */}
          {section === 'congregacao_grupos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {gruposUnicos.length === 0 ? (
                <div className="col-span-2 bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhum grupo de campo cadastrado ainda. Adicione publicadores para visualizar os cartões de grupo.
                </div>
              ) : (
                gruposUnicos.map((grp) => {
                  const membrosGrp = publicadoresReais.filter((m) => m.serviceGroup === grp);
                  const qtdAnciaos = membrosGrp.filter((m) =>
                    getRoleTokens(m.role).includes('ANCIAO')
                  ).length;
                  const qtdServos = membrosGrp.filter(
                    (m) =>
                      getRoleTokens(m.role).includes('SERVO') ||
                      getRoleTokens(m.role).includes('SERVO_MINISTERIAL')
                  ).length;
                  const qtdPioneiros = membrosGrp.filter(
                    (m) =>
                      getRoleTokens(m.role).includes('PIONEIRO_REGULAR') ||
                      getRoleTokens(m.role).includes('PIONEIRO_AUXILIAR') ||
                      getRoleTokens(m.role).includes('PIONEIRO_ESPECIAL')
                  ).length;

                  return (
                    <div key={grp} className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 space-y-3">
                      <div className="flex justify-between items-center border-b border-[#EFEFEF] pb-2">
                        <strong className="text-sm text-[#212529]">{grp}</strong>
                        <span className="text-[11px] text-[#6C757D]">
                          {servicosList.length} serviço(s) ativo(s)
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <div className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]">
                          <strong className="text-base block">{membrosGrp.length}</strong>
                          <span className="text-[9px] uppercase text-[#6C757D]">Public.</span>
                        </div>
                        <div className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]">
                          <strong className="text-base block">{qtdAnciaos}</strong>
                          <span className="text-[9px] uppercase text-[#6C757D]">Anciãos</span>
                        </div>
                        <div className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]">
                          <strong className="text-base block">{qtdServos}</strong>
                          <span className="text-[9px] uppercase text-[#6C757D]">SM</span>
                        </div>
                        <div className="p-2 bg-[#F8F8F7] border border-[#E5E5E0] rounded-[2px]">
                          <strong className="text-base block">{qtdPioneiros}</strong>
                          <span className="text-[9px] uppercase text-[#6C757D]">Pion.</span>
                        </div>
                      </div>

                      <div className="divide-y divide-[#F5F5F3]">
                        {membrosGrp.map((m) => (
                          <div key={m.id} className="py-1.5 flex items-center justify-between">
                            <span className="font-medium text-[#212529]">{m.name}</span>
                            <div className="flex gap-1">
                              {getBadges(m.role).map((b, i) => (
                                <span
                                  key={i}
                                  style={{ backgroundColor: b.bg, color: b.text }}
                                  className="text-[9px] font-bold px-1.5 py-0.5 rounded-[2px]"
                                >
                                  {b.short}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ================= 14. CONGREGAÇÃO: ASSISTÊNCIA ÀS REUNIÕES ================= */}
          {section === 'congregacao_assistencia' && (
            <div className="space-y-4 text-xs">
              {showAdminAttForm && (
                <form
                  onSubmit={salvarAssistenciaAdminNoBanco}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <strong className="text-sm text-[#212529] block">
                    🏛️ Lançar / Atualizar Assistência Mensal no PostgreSQL
                  </strong>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block mb-1 font-semibold">Mês *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Dezembro de 2026"
                        value={admAttMonth}
                        onChange={(e) => setAdmAttMonth(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Reun. Meio Sem.</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={admAttMidCount}
                        onChange={(e) => setAdmAttMidCount(Number(e.target.value))}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Total Meio Sem.</label>
                      <input
                        type="number"
                        min={0}
                        required
                        placeholder="Ex: 240"
                        value={admAttMidTotal}
                        onChange={(e) => setAdmAttMidTotal(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Reun. Fim Sem.</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={admAttEndCount}
                        onChange={(e) => setAdmAttEndCount(Number(e.target.value))}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 font-semibold">Total Fim Sem.</label>
                      <input
                        type="number"
                        min={0}
                        required
                        placeholder="Ex: 280"
                        value={admAttEndTotal}
                        onChange={(e) => setAdmAttEndTotal(e.target.value)}
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingAdmAtt}
                    className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingAdmAtt ? 'Salvando...' : '💾 Salvar no PostgreSQL'}
                  </button>
                </form>
              )}

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-3 px-4">Mês</th>
                      <th className="py-3 px-4">Meio de Semana (Reun. / Total / Média)</th>
                      <th className="py-3 px-4">Fim de Semana (Reun. / Total / Média)</th>
                      <th className="py-3 px-4 text-right print:hidden">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {attendanceList.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#6C757D]">
                          Nenhum registro de assistência lançado ainda. Clique em{' '}
                          <strong>+ Lançar Assistência</strong> acima.
                        </td>
                      </tr>
                    ) : (
                      attendanceList.map((att) => {
                        const medMeio = Math.round(
                          att.midweekTotal / Math.max(1, att.midweekMeetingsCount)
                        );
                        const medFim = Math.round(
                          att.weekendTotal / Math.max(1, att.weekendMeetingsCount)
                        );
                        return (
                          <tr key={att.id}>
                            <td className="py-3 px-4 font-bold text-[#212529]">{att.monthLabel}</td>
                            <td className="py-3 px-4">
                              {att.midweekMeetingsCount} reun. • Total: {att.midweekTotal} •{' '}
                              <strong className="text-[#9E8B5E]">Média: {medMeio}</strong>
                            </td>
                            <td className="py-3 px-4">
                              {att.weekendMeetingsCount} reun. • Total: {att.weekendTotal} •{' '}
                              <strong className="text-emerald-700">Média: {medFim}</strong>
                            </td>
                            <td className="py-3 px-4 text-right print:hidden">
                              <button
                                type="button"
                                onClick={() => {
                                  setAdmAttMonth(att.monthLabel);
                                  setAdmAttMidCount(att.midweekMeetingsCount);
                                  setAdmAttMidTotal(String(att.midweekTotal));
                                  setAdmAttEndCount(att.weekendMeetingsCount);
                                  setAdmAttEndTotal(String(att.weekendTotal));
                                  setShowAdminAttForm(true);
                                }}
                                className="px-2 py-0.5 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-[10px] font-semibold cursor-pointer"
                              >
                                ✏️ Editar
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 15. CONGREGAÇÃO: TERRITÓRIOS ================= */}
          {section === 'congregacao_territorios' && (
            <div className="space-y-4 text-xs">
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTerritorySubTab('retirar')}
                    className={`px-3 py-1.5 rounded-[2px] font-bold cursor-pointer ${
                      territorySubTab === 'retirar'
                        ? 'bg-[#373433] text-white'
                        : 'bg-[#F8F8F7] text-[#495057] border border-[#CED4DA]'
                    }`}
                  >
                    Disponíveis p/ Retirar ({territoriesAdmin.filter((t) => !t.assignedTo).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTerritorySubTab('devolver')}
                    className={`px-3 py-1.5 rounded-[2px] font-bold cursor-pointer ${
                      territorySubTab === 'devolver'
                        ? 'bg-[#373433] text-white'
                        : 'bg-[#F8F8F7] text-[#495057] border border-[#CED4DA]'
                    }`}
                  >
                    Em Campo / Devolver ({territoriesAdmin.filter((t) => Boolean(t.assignedTo)).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTerritorySubTab('todas')}
                    className={`px-3 py-1.5 rounded-[2px] font-bold cursor-pointer ${
                      territorySubTab === 'todas'
                        ? 'bg-[#373433] text-white'
                        : 'bg-[#F8F8F7] text-[#495057] border border-[#CED4DA]'
                    }`}
                  >
                    Todas ({territoriesAdmin.length})
                  </button>
                </div>

                <input
                  type="text"
                  placeholder="Buscar quadra..."
                  value={territorySearch}
                  onChange={(e) => setTerritorySearch(e.target.value)}
                  className="p-1.5 rounded-[2px] border border-[#CED4DA] bg-white w-48"
                />
              </div>

              {territoriesAdmin.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhuma quadra desenhada no mapa ainda. Abra o <strong>Modo App &gt; Mapas</strong>{' '}
                  para marcar as quadras do Horto Florestal.
                </div>
              ) : (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                        <th className="py-3 px-4">Quadra / Território</th>
                        <th className="py-3 px-4">Situação / Tempo</th>
                        <th className="py-3 px-4">Responsável</th>
                        <th className="py-3 px-4 text-right print:hidden">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEFEF]">
                      {territoriesAdmin
                        .filter((t) => {
                          if (territorySubTab === 'retirar' && t.assignedTo) return false;
                          if (territorySubTab === 'devolver' && !t.assignedTo) return false;
                          if (
                            territorySearch.trim() &&
                            !t.label.toLowerCase().includes(territorySearch.trim().toLowerCase())
                          ) {
                            return false;
                          }
                          return true;
                        })
                        .map((t) => {
                          const meses = t.months ?? 0;
                          return (
                            <tr key={t.id}>
                              <td className="py-3 px-4 font-bold text-[#212529]">{t.label}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-[2px] text-[10px] font-bold ${
                                    meses >= 3
                                      ? 'bg-red-100 text-red-800'
                                      : meses === 2
                                      ? 'bg-yellow-100 text-yellow-800'
                                      : meses === 1
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-gray-100 text-gray-700'
                                  }`}
                                >
                                  {meses > 0 ? `${meses} mês(es)` : 'Livre'}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                {t.assignedTo ? (
                                  <span>
                                    <strong>{t.assignedTo}</strong>{' '}
                                    {t.checkoutDate && (
                                      <span className="text-[#6C757D]">(desde {t.checkoutDate})</span>
                                    )}
                                  </span>
                                ) : (
                                  <select
                                    value={
                                      territoryAssigneeSelect[t.id] ||
                                      publicadoresReais[0]?.name ||
                                      currentUser.name
                                    }
                                    onChange={(e) =>
                                      setTerritoryAssigneeSelect((prev) => ({
                                        ...prev,
                                        [t.id]: e.target.value,
                                      }))
                                    }
                                    className="p-1 rounded-[2px] border border-[#CED4DA] bg-white"
                                  >
                                    {publicadoresReais.length === 0 ? (
                                      <option value={currentUser.name}>{currentUser.name}</option>
                                    ) : (
                                      publicadoresReais.map((m) => (
                                        <option key={m.id} value={m.name}>
                                          {m.name}
                                        </option>
                                      ))
                                    )}
                                  </select>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right print:hidden">
                                {!t.assignedTo ? (
                                  <button
                                    type="button"
                                    onClick={() => retirarTerritorio(t.id)}
                                    className="px-3 py-1 rounded-[2px] bg-[#9E8B5E] text-white font-bold cursor-pointer"
                                  >
                                    Retirar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => devolverTerritorio(t.id, true)}
                                    className="px-3 py-1 rounded-[2px] bg-emerald-700 text-white font-bold cursor-pointer"
                                  >
                                    ✓ Devolver
                                  </button>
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

          {/* ================= 16. CONGREGAÇÃO: PERFIS E PERMISSÕES ================= */}
          {section === 'congregacao_permissoes' && (
            <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                    <th className="py-3 px-4">Usuário</th>
                    <th className="py-3 px-4">Designação / Situação</th>
                    <th className="py-3 px-4 text-center">Cronômetro</th>
                    <th className="py-3 px-4 text-center">Ver Todas Horas</th>
                    <th className="py-3 px-4 text-center">Enviar Designações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF]">
                  {publicadoresReais.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#6C757D]">
                        Nenhum usuário cadastrado ainda.
                      </td>
                    </tr>
                  ) : (
                    publicadoresReais.map((m) => {
                      const tokens = getRoleTokens(m.role);
                      const isFullAdmin =
                        tokens.includes('ANCIAO') ||
                        tokens.includes('DESENVOLVEDOR') ||
                        tokens.includes('ADMIN');

                      return (
                        <tr key={m.id}>
                          <td className="py-3 px-4 font-semibold text-[#212529]">{m.name}</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {getBadges(m.role).map((b, i) => (
                                <span
                                  key={i}
                                  style={{ backgroundColor: b.bg, color: b.text }}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-[2px]"
                                >
                                  {b.label}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              disabled={isFullAdmin}
                              checked={isFullAdmin || Boolean(m.canUseTimer)}
                              onChange={() => alternarPermissaoAdminNoBanco(m, 'canUseTimer')}
                              className="accent-[#9E8B5E] w-4 h-4 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              disabled={isFullAdmin}
                              checked={isFullAdmin || Boolean(m.canViewAllHours)}
                              onChange={() => alternarPermissaoAdminNoBanco(m, 'canViewAllHours')}
                              className="accent-[#9E8B5E] w-4 h-4 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-4 text-center">
                            <input
                              type="checkbox"
                              disabled={isFullAdmin}
                              checked={isFullAdmin || Boolean(m.canAssignParts)}
                              onChange={() => alternarPermissaoAdminNoBanco(m, 'canAssignParts')}
                              className="accent-[#9E8B5E] w-4 h-4 cursor-pointer"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ================= 17. CONGREGAÇÃO: QUADRO DE ANÚNCIOS ================= */}
          {section === 'congregacao_anuncios' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-1.5 border-b border-[#DEE2E6] pb-2 print:hidden">
                {announcementCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveAnnCategory(cat)}
                    className={`px-3 py-1.5 rounded-[2px] font-bold cursor-pointer ${
                      activeAnnCategory === cat
                        ? 'bg-[#9E8B5E] text-white'
                        : 'bg-white text-[#495057] border border-[#CED4DA]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={adicionarCategoriaAnuncio}
                  className="w-7 h-7 rounded-full bg-[#1890FF] text-white font-bold flex items-center justify-center cursor-pointer"
                  title="Nova categoria"
                >
                  +
                </button>
              </div>

              {showAnnouncementForm && (
                <form
                  onSubmit={salvarAnuncio}
                  className="bg-white border-2 border-[#9E8B5E] rounded-[2px] p-4 space-y-3 print:hidden"
                >
                  <strong className="text-sm text-[#212529] block">
                    📌 Novo Anúncio em &ldquo;{activeAnnCategory}&rdquo;
                  </strong>
                  <div>
                    <label className="block mb-1 font-semibold">Título *</label>
                    <input
                      type="text"
                      required
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-semibold">Conteúdo *</label>
                    <textarea
                      rows={3}
                      required
                      value={annContent}
                      onChange={(e) => setAnnContent(e.target.value)}
                      className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={annPinned}
                        onChange={(e) => setAnnPinned(e.target.checked)}
                        className="accent-[#9E8B5E] w-4 h-4"
                      />
                      <span>Fixar no topo do quadro</span>
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] text-white font-bold cursor-pointer"
                    >
                      Publicar Anúncio
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {announcementsList.filter((a) => a.category === activeAnnCategory).length === 0 ? (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                    Nenhum anúncio nesta categoria. Clique em <strong>+ Adicionar Anúncio</strong>{' '}
                    acima.
                  </div>
                ) : (
                  announcementsList
                    .filter((a) => a.category === activeAnnCategory)
                    .map((ann) => (
                      <div
                        key={ann.id}
                        className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 space-y-1.5"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            {ann.pinned && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-[2px] bg-[#9E8B5E] text-white mr-2">
                                Fixado
                              </span>
                            )}
                            <strong className="text-sm text-[#212529]">{ann.title}</strong>
                            <span className="text-[11px] text-[#6C757D] ml-2">{ann.date}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removerAnuncio(ann.id)}
                            className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold cursor-pointer print:hidden"
                          >
                            🗑️
                          </button>
                        </div>
                        <p className="text-[#495057] whitespace-pre-line">{ann.content}</p>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}

          {/* ================= 18. CONGREGAÇÃO: CONFIGURAÇÕES ================= */}
          {section === 'congregacao_configuracoes' && (
            <form onSubmit={salvarConfiguracoesCongregacao} className="space-y-4 text-xs">
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-3 flex items-center justify-between gap-3 print:hidden">
                <input
                  type="text"
                  placeholder="Filtrar configurações (ex: circuito, horário, território, telefone)..."
                  value={configSearchTerm}
                  onChange={(e) => setConfigSearchTerm(e.target.value)}
                  className="flex-1 p-2 rounded-[2px] border border-[#CED4DA] bg-white"
                />
                {configSavedNotice && (
                  <span className="text-emerald-700 font-bold">✓ Configurações salvas</span>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white font-bold cursor-pointer"
                >
                  💾 Salvar
                </button>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] divide-y divide-[#EFEFEF]">
                {[
                  {
                    key: 'nome',
                    label: 'Nome da Congregação',
                    control: (
                      <input
                        type="text"
                        value={congConfig.congregationName}
                        onChange={(e) =>
                          setCongConfig({ ...congConfig, congregationName: e.target.value })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    ),
                  },
                  {
                    key: 'numero cidade',
                    label: 'Número & Cidade / Estado',
                    control: (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Nº Congregação"
                          value={congConfig.congregationNumber}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, congregationNumber: e.target.value })
                          }
                          className="w-1/3 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                        <input
                          type="text"
                          value={congConfig.cityState}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, cityState: e.target.value })
                          }
                          className="w-2/3 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                      </div>
                    ),
                  },
                  {
                    key: 'circuito superintendente',
                    label: 'Circuito & Superintendente de Circuito',
                    control: (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Circuito (ex: AC-01)"
                          value={congConfig.circuitName}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, circuitName: e.target.value })
                          }
                          className="w-1/3 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                        <input
                          type="text"
                          placeholder="Nome do Superintendente"
                          value={congConfig.circuitOverseer}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, circuitOverseer: e.target.value })
                          }
                          className="w-2/3 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                      </div>
                    ),
                  },
                  {
                    key: 'horario reuniao meio fim semana',
                    label: 'Horários das Reuniões (Meio / Fim de Semana)',
                    control: (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={congConfig.midweekScheduleText}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, midweekScheduleText: e.target.value })
                          }
                          className="w-1/2 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                        <input
                          type="text"
                          value={congConfig.weekendScheduleText}
                          onChange={(e) =>
                            setCongConfig({ ...congConfig, weekendScheduleText: e.target.value })
                          }
                          className="w-1/2 p-2 rounded-[2px] border border-[#CED4DA]"
                        />
                      </div>
                    ),
                  },
                  {
                    key: 'zoom link reuniao online',
                    label: 'Informações da Reunião Online (Zoom / ID)',
                    control: (
                      <input
                        type="text"
                        placeholder="ID da sala ou link de acesso..."
                        value={congConfig.onlineMeetingInfo}
                        onChange={(e) =>
                          setCongConfig({ ...congConfig, onlineMeetingInfo: e.target.value })
                        }
                        className="w-full p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    ),
                  },
                  {
                    key: 'telefone dados publicadores editar',
                    label: 'Permitir que publicadores editem seu telefone',
                    control: (
                      <input
                        type="checkbox"
                        checked={congConfig.allowPublishersEditPhone}
                        onChange={(e) =>
                          setCongConfig({
                            ...congConfig,
                            allowPublishersEditPhone: e.target.checked,
                          })
                        }
                        className="accent-[#9E8B5E] w-4 h-4 cursor-pointer"
                      />
                    ),
                  },
                  {
                    key: 'territorio alerta meses',
                    label: 'Alerta automático de território vencido (meses)',
                    control: (
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={congConfig.autoTerritoryMonthsAlert}
                        onChange={(e) =>
                          setCongConfig({
                            ...congConfig,
                            autoTerritoryMonthsAlert: Number(e.target.value),
                          })
                        }
                        className="w-24 p-2 rounded-[2px] border border-[#CED4DA]"
                      />
                    ),
                  },
                ]
                  .filter(
                    (row) =>
                      !configSearchTerm.trim() ||
                      row.label.toLowerCase().includes(configSearchTerm.trim().toLowerCase()) ||
                      row.key.includes(configSearchTerm.trim().toLowerCase())
                  )
                  .map((row) => (
                    <div
                      key={row.key}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <span className="font-semibold text-[#212529] sm:w-1/2">{row.label}</span>
                      <div className="sm:w-1/2 flex justify-end">{row.control}</div>
                    </div>
                  ))}
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
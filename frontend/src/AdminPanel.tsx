/* cspell:disable */
import { useState, useEffect, useRef } from 'react';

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

type AdminSection =
  | 'dashboard'
  | 'pessoas_todos'
  | 'pessoas_adicionar'
  | 'pessoas_em_falta'
  | 'relatorios_resumo'
  | 'designacoes_semana'
  | 'congregacao_grupos'
  | 'congregacao_assistencia';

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
  const [congregationReportSent, setCongregationReportSent] = useState(false);

  const toggleMenu = (key: string) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const navigateTo = (target: AdminSection) => {
    setSection(target);
    setMobileMenuOpen(false);
  };

  // Listas derivadas
  const gruposUnicos = Array.from(
    new Set(members.map((m) => m.serviceGroup).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const membrosComRelatorioMes = members.filter((m) =>
    (m.monthlyReports || []).some((r) => r.monthYear === mesAtual)
  );
  const membrosEmFalta = members.filter(
    (m) => !(m.monthlyReports || []).some((r) => r.monthYear === mesAtual)
  );

  const percentualRelatado =
    members.length > 0 ? Math.round((membrosComRelatorioMes.length / members.length) * 100) : 0;

  const membrosFiltrados = members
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

  // Abrir formulário de criação / edição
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

  // Exportar CSV da lista de publicadores
  const exportarPublicadoresCSV = () => {
    const cabecalho = ['Nome', 'Telefone', 'Grupo de Campo', 'Designação/Modalidade', 'Meta Mensal', 'Relatório Mês'];
    const linhas = membrosFiltrados.map((m) => {
      const rel = (m.monthlyReports || []).find((r) => r.monthYear === mesAtual);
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
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `publicadores-horto-florestal-${mesAtual}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const cabecalhoPagina = (): { rotulo: string; titulo: string } => {
    switch (section) {
      case 'dashboard':
        return { rotulo: 'PAINEL ADMINISTRATIVO', titulo: 'Visão Geral da Congregação' };
      case 'pessoas_todos':
        return { rotulo: 'LISTA DE CONTATO', titulo: 'Congregação Horto Florestal' };
      case 'pessoas_adicionar':
        return {
          rotulo: 'CADASTRO DE PUBLICADOR',
          titulo: editingMemberId ? 'Editar Publicador' : 'Adicionar Publicador',
        };
      case 'pessoas_em_falta':
        return { rotulo: 'RELATÓRIOS PENDENTES', titulo: `Em Falta • ${mesAtual}` };
      case 'relatorios_resumo':
        return { rotulo: 'SERVIÇO DE CAMPO E ASSISTÊNCIA', titulo: `Resumo • ${mesAtual}` };
      case 'designacoes_semana':
        return { rotulo: 'PROGRAMAÇÃO SEMANAL', titulo: 'Reunião do Meio de Semana' };
      case 'congregacao_grupos':
        return { rotulo: 'ORGANIZAÇÃO DE CAMPO', titulo: 'Grupos de Serviço de Campo' };
      case 'congregacao_assistencia':
        return { rotulo: 'CONTROLE MENSAL', titulo: 'Assistência às Reuniões' };
    }
  };

  const infoHeader = cabecalhoPagina();

  const toggleWidget = (wId: string) => {
    setVisibleWidgets((prev) =>
      prev.includes(wId) ? prev.filter((x) => x !== wId) : [...prev, wId]
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F8F7] text-[#212529] font-sans flex flex-col">
      {/* BARRA SUPERIOR FIXA (~50px, grafite #373433 + bloco dourado 220px à esquerda) */}
      <header className="h-[50px] bg-[#373433] text-white flex items-center justify-between sticky top-0 z-40 shadow-sm print:hidden">
        <div className="flex items-center h-full">
          {/* Bloco Logo 220px dourado #9E8B5E */}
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

          {/* Campo de busca global Ctrl + / */}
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

        {/* Direita: Voltar ao App Mobile + Perfil */}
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
        {/* BARRA LATERAL ESQUERDA (220px, fundo cinza claro translúcido, menu sanfona) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-[50px] left-0 z-30 block' : 'hidden'
          } md:block w-[220px] bg-[#EFEFED] border-r border-[#DCDCD8] shrink-0 select-none print:hidden`}
        >
          <nav className="py-3 text-[12px] text-[#373433]">
            {/* Painel */}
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
                    Resumo & Detalhes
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
                    onClick={() => navigateTo('designacoes_semana')}
                    className={`w-full pl-10 pr-4 py-2 text-left text-[13px] cursor-pointer ${
                      section === 'designacoes_semana'
                        ? 'font-bold text-[#9E8B5E] bg-[#ECEAE4]'
                        : 'text-[#495057] hover:text-[#212529]'
                    }`}
                  >
                    Reuniões da Semana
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
                </div>
              )}
            </div>
          </nav>
        </aside>

        {/* ÁREA DE CONTEÚDO (fundo #F8F8F7, largura útil ~860px, bastante respiro) */}
        <main className="flex-1 p-6 md:p-8 max-w-[920px]">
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

            <div className="flex items-center gap-2 print:hidden">
              {section === 'pessoas_todos' && (
                <>
                  <button
                    type="button"
                    onClick={abrirNovoPublicador}
                    className="px-3.5 py-2 rounded-[2px] bg-[#9E8B5E] hover:bg-[#8A784E] text-white text-xs font-semibold cursor-pointer"
                  >
                    + Adicionar Publicador
                  </button>
                  <button
                    type="button"
                    onClick={exportarPublicadoresCSV}
                    className="px-3 py-2 rounded-[2px] bg-white hover:bg-gray-100 text-[#212529] border border-[#CED4DA] text-xs font-semibold cursor-pointer"
                  >
                    📥 Exportar CSV
                  </button>
                </>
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
              {/* Saudação centralizada */}
              <div className="text-center py-2">
                <div className="w-12 h-12 mx-auto rounded-full bg-[#9E8B5E] text-white flex items-center justify-center font-bold text-lg mb-2">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <h2 className="text-xl font-light text-[#212529]">
                  Olá, <strong className="font-semibold">{currentUser.name}</strong>
                </h2>
                <p className="text-xs text-[#6C757D] mt-0.5">
                  Congregação Horto Florestal • Período ativo: {mesAtual}
                </p>
              </div>

              {/* Faixa de Itens de Ação */}
              <div className="bg-white border border-[#DEE2E6] rounded-[2px] divide-y divide-[#DEE2E6]">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-[#9E8B5E] font-bold">✓</span>
                    <button
                      type="button"
                      onClick={() => navigateTo('relatorios_resumo')}
                      className="text-[#1890FF] hover:underline font-medium text-left cursor-pointer"
                    >
                      Enviar relatório mensal da congregação ({mesAtual})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCongregationReportSent((prev) => !prev)}
                    className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-[2px] cursor-pointer ${
                      congregationReportSent
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#DC3545] text-white'
                    }`}
                  >
                    {congregationReportSent ? 'ENVIADO' : 'NÃO ENVIADO'}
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

              {/* Barra Visão Geral + Adicionar Widget */}
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6C757D]">
                  Visão Geral (Widgets)
                </h3>
                <div className="flex gap-1.5">
                  {(['relatorios', 'reunioes', 'grupos', 'assistencia'] as const).map((w) => {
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
                  })}
                </div>
              </div>

              {/* Grade de Widgets em 2 colunas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleWidgets.includes('relatorios') && (
                  <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2 mb-3">
                      <span className="font-bold text-sm text-[#212529]">📊 Relatórios ({mesAtual})</span>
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
                          {membrosComRelatorioMes.length} / {members.length} Relatado mês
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
                      onClick={() => navigateTo('designacoes_semana')}
                      className="mt-3 text-xs text-[#1890FF] hover:underline font-semibold text-left cursor-pointer"
                    >
                      Ver programação das reuniões →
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
                          const doGrupo = members.filter((m) => m.serviceGroup === grp);
                          const relGrupo = doGrupo.filter((m) =>
                            (m.monthlyReports || []).some((r) => r.monthYear === mesAtual)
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
              </div>
            </div>
          )}

          {/* ================= 2. PESSOAS: TODOS OS PUBLICADORES ================= */}
          {section === 'pessoas_todos' && (
            <div className="space-y-4">
              {/* Barra de filtros em card */}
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
                    Exibindo <strong>{membrosFiltrados.length}</strong> de {members.length} registros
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

              {/* Tabela de Publicadores */}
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
                    {membrosFiltrados.map((m) => {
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
                            <button
                              type="button"
                              onClick={() => abrirEdicaoPublicador(m)}
                              className="px-2.5 py-1 rounded-[2px] border border-[#CED4DA] bg-white hover:bg-gray-100 text-[#212529] font-semibold cursor-pointer"
                            >
                              ✏️ Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 3. PESSOAS: ADICIONAR / EDITAR (FIELDSETS) ================= */}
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
              {membrosEmFalta.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-sm text-emerald-700 font-semibold">
                  🎉 Todos os {members.length} publicadores já entregaram o relatório de {mesAtual}!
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
                          <div key={m.id} className="py-2.5 flex items-center justify-between">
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
                            <span className="px-2 py-0.5 rounded-[2px] bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                              NÃO RELATADO
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ================= 5. RELATÓRIOS: RESUMO & DETALHES ================= */}
          {section === 'relatorios_resumo' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4">
                  <span className="text-[11px] uppercase text-[#6C757D] font-bold block">
                    Publicadores Ativos
                  </span>
                  <strong className="text-2xl font-bold text-[#212529] mt-1 block">
                    {members.length}
                  </strong>
                </div>
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4">
                  <span className="text-[11px] uppercase text-[#6C757D] font-bold block">
                    Relatórios Entregues
                  </span>
                  <strong className="text-2xl font-bold text-emerald-700 mt-1 block">
                    {membrosComRelatorioMes.length} / {members.length}
                  </strong>
                </div>
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-4">
                  <span className="text-[11px] uppercase text-[#6C757D] font-bold block">
                    Total Horas & Estudos
                  </span>
                  <strong className="text-2xl font-bold text-[#9E8B5E] mt-1 block">
                    {membrosComRelatorioMes.reduce((acc, m) => {
                      const r = (m.monthlyReports || []).find((x) => x.monthYear === mesAtual);
                      return acc + (r?.totalHours || 0);
                    }, 0)}
                    h •{' '}
                    {membrosComRelatorioMes.reduce((acc, m) => {
                      const r = (m.monthlyReports || []).find((x) => x.monthYear === mesAtual);
                      return acc + (r?.estudos || 0);
                    }, 0)}{' '}
                    est.
                  </strong>
                </div>
              </div>

              <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                      <th className="py-2.5 px-4">Nome</th>
                      <th className="py-2.5 px-4">Grupo</th>
                      <th className="py-2.5 px-4">Horas</th>
                      <th className="py-2.5 px-4">Estudos</th>
                      <th className="py-2.5 px-4">Observações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF]">
                    {members.map((m) => {
                      const rel = (m.monthlyReports || []).find((r) => r.monthYear === mesAtual);
                      return (
                        <tr key={m.id} className={rel ? 'bg-emerald-50/40' : ''}>
                          <td className="py-2.5 px-4 font-semibold text-[#212529]">{m.name}</td>
                          <td className="py-2.5 px-4 text-[#6C757D]">{m.serviceGroup}</td>
                          <td className="py-2.5 px-4 font-bold">
                            {rel ? `${rel.totalHours}h` : '—'}
                          </td>
                          <td className="py-2.5 px-4">{rel ? rel.estudos : '—'}</td>
                          <td className="py-2.5 px-4 text-[#6C757D]">
                            {rel ? rel.observacoes || 'Enviado' : 'Pendente'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= 6. DESIGNAÇÕES: REUNIÕES DA SEMANA ================= */}
          {section === 'designacoes_semana' && (
            <div className="space-y-4 text-xs">
              {midweekMeetings.length === 0 ? (
                <div className="bg-white border border-[#DEE2E6] rounded-[2px] p-6 text-center text-[#6C757D]">
                  Nenhuma programação cadastrada no PostgreSQL. Use o botão <strong>Modo App</strong>{' '}
                  no topo para criar semanas ou adicione registros.
                </div>
              ) : (
                midweekMeetings.map((m) => (
                  <div
                    key={m.id}
                    className="bg-white border border-[#DEE2E6] rounded-[2px] flex overflow-hidden"
                  >
                    <div className="w-28 bg-[#9E8B5E] text-white p-3 flex flex-col items-center justify-center text-center shrink-0">
                      <span className="text-[10px] uppercase font-bold">Semana</span>
                      <strong className="text-xs mt-1">{m.weekLabel}</strong>
                    </div>
                    <div className="p-4 flex-1 space-y-1">
                      <p>
                        <strong>Presidente:</strong> {m.chairman}
                      </p>
                      <p>
                        <strong>Oração Inicial:</strong> {m.openingPrayer} •{' '}
                        <strong>Oração Final:</strong> {m.closingPrayer}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================= 7. CONGREGAÇÃO: GRUPOS DE CAMPO ================= */}
          {section === 'congregacao_grupos' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {gruposUnicos.map((grp) => {
                const membrosGrp = members.filter((m) => m.serviceGroup === grp);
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

                    {/* Mini-cards de estatística */}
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
              })}
            </div>
          )}

          {/* ================= 8. CONGREGAÇÃO: ASSISTÊNCIA ÀS REUNIÕES ================= */}
          {section === 'congregacao_assistencia' && (
            <div className="bg-white border border-[#DEE2E6] rounded-[2px] overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F1F1EF] border-b border-[#DEE2E6] text-[#495057] uppercase text-[11px]">
                    <th className="py-3 px-4">Mês</th>
                    <th className="py-3 px-4">Meio de Semana (Reun. / Total / Média)</th>
                    <th className="py-3 px-4">Fim de Semana (Reun. / Total / Média)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF]">
                  {attendanceList.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-[#6C757D]">
                        Nenhum registro de assistência lançado ainda.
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
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
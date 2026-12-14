import React, { useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  History,
  LogOut,
  MessageCircle,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Type,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AllowedPartKey,
  AssignmentHistoryItem,
  CircuitVisitReport,
  FontScale,
  Participant,
  ParticipantCategory,
  PermanentDeleteCheckResult,
  RegistrationRequest,
  ThemeMode,
  TrashedParticipant,
  UserNotification,
  UserProfile,
  WeekWorkbook,
} from '../types';
import {
  CircuitVisitReportTab,
  CircuitVisitSavePayload,
} from './CircuitVisitReportTab';
import { PWAInstallButton } from './PWAInstallButton';
import {
  MoveToTrashConfirmModal,
  PublisherTrashPanel,
} from './PublisherTrashModal';
import {
  ALLOWED_PART_LABELS,
  buildAssignmentWhatsAppUrl,
  CATEGORY_LABELS,
  REGULAR_PIONEER_KEYS,
  ROLE_LABELS,
  canonicalPublisherKey,
  formatRotationMeta,
  formatShortDate,
} from '../utils/workbookTemplates';

interface ParticipantsAndMoreViewProps {
  profile: UserProfile | null;
  isElder: boolean;
  isAdmin?: boolean;
  theme: ThemeMode;
  fontScale: FontScale;
  onToggleTheme: () => void;
  onChangeFontScale: (scale: FontScale) => void;
  participants: Participant[];
  trashedParticipants?: TrashedParticipant[];
  participantPhones: Record<string, string>;
  onLoadParticipantPhone: (participantId: string) => Promise<string>;
  historyItems: AssignmentHistoryItem[];
  notifications: UserNotification[];
  weeks: WeekWorkbook[];
  registrationRequests: RegistrationRequest[];
  onMarkNotificationRead: (id: string) => Promise<void>;
  onSaveParticipant: (
    payload: {
      id?: string;
      name: string;
      category: ParticipantCategory;
      active: boolean;
      allowedParts: AllowedPartKey[];
      isRegularPioneer?: boolean;
      linkedUserId?: string;
      phone?: string;
    }
  ) => Promise<void>;
  onDeleteParticipant: (participantId: string, reason?: string) => Promise<void>;
  onRestoreParticipant?: (trashId: string) => Promise<void>;
  onPermanentDeleteParticipant?: (
    item: TrashedParticipant
  ) => Promise<PermanentDeleteCheckResult>;
  onDeduplicateParticipants?: () => Promise<void>;
  onApproveRegistration: (
    req: RegistrationRequest,
    participantId: string,
    grantElder: boolean
  ) => Promise<void>;
  onSelectWeekAndOpenWorkbook: (weekIndex: number) => void;
  onSyncOfficialRoster: () => Promise<void>;
  circuitVisits: CircuitVisitReport[];
  onSaveCircuitVisit: (payload: CircuitVisitSavePayload) => Promise<CircuitVisitReport | void>;
  onDeleteCircuitVisit: (visitId: string) => Promise<void>;
  onOpenPortalSelector?: () => void;
  onRequestElderAccess?: () => Promise<void>;
  onSignOut: () => void;
}

type SubSection =
  | 'menu'
  | 'participantes'
  | 'lixeira'
  | 'notificacoes'
  | 'historico'
  | 'visita_superintendente';

export const ParticipantsAndMoreView: React.FC<ParticipantsAndMoreViewProps> = ({
  profile,
  isElder,
  isAdmin = false,
  theme,
  fontScale,
  onToggleTheme,
  onChangeFontScale,
  participants,
  trashedParticipants = [],
  participantPhones,
  onLoadParticipantPhone,
  historyItems,
  notifications,
  weeks,
  registrationRequests,
  onMarkNotificationRead,
  onSaveParticipant,
  onDeleteParticipant,
  onRestoreParticipant,
  onPermanentDeleteParticipant,
  onDeduplicateParticipants,
  onApproveRegistration,
  onSelectWeekAndOpenWorkbook,
  onSyncOfficialRoster,
  circuitVisits,
  onSaveCircuitVisit,
  onDeleteCircuitVisit,
  onOpenPortalSelector,
  onRequestElderAccess,
  onSignOut,
}) => {
  const [subSection, setSubSection] = useState<SubSection>('menu');
  const [searchTerm, setSearchTerm] = useState('');
  const [catFilter, setCatFilter] = useState<'todos' | ParticipantCategory>('todos');
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [editingParticipant, setEditingParticipant] = useState<{
    id?: string;
    name: string;
    category: ParticipantCategory;
    active: boolean;
    allowedParts: AllowedPartKey[];
    isRegularPioneer: boolean;
    linkedUserId?: string;
    phone: string;
  } | null>(null);
  const [loadingPhone, setLoadingPhone] = useState(false);
  const [savingParticipant, setSavingParticipant] = useState(false);
  const [syncingRoster, setSyncingRoster] = useState(false);
  const [deduplicating, setDeduplicating] = useState(false);
  const [trashTarget, setTrashTarget] = useState<Participant | null>(null);
  const [movingToTrash, setMovingToTrash] = useState(false);

  const [approvingReq, setApprovingReq] = useState<RegistrationRequest | null>(null);
  const [linkParticipantId, setLinkParticipantId] = useState('');
  const [grantElderFlag, setGrantElderFlag] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingRequests = registrationRequests.filter((r) => r.status === 'pendente');

  const duplicateKeyCounts = participants.reduce((acc, p) => {
    const key = canonicalPublisherKey(p.name);
    if (key) acc.set(key, (acc.get(key) || 0) + 1);
    return acc;
  }, new Map<string, number>());

  const duplicateExtraCount = Array.from(duplicateKeyCounts.values()).reduce(
    (sum, count) => sum + (count > 1 ? count - 1 : 0),
    0
  );

  const filteredParticipants = participants
    .filter((p) => {
      if (catFilter !== 'todos' && p.category !== catFilter) return false;
      if (searchTerm.trim()) {
        return p.name.toLowerCase().includes(searchTerm.trim().toLowerCase());
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const participantHistory = selectedParticipant
    ? historyItems.filter((h) => h.participantId === selectedParticipant.id)
    : [];

  const openParticipantDetail = (p: Participant) => {
    setSelectedParticipant(p);
    if (isElder && !Object.prototype.hasOwnProperty.call(participantPhones, p.id)) {
      void onLoadParticipantPhone(p.id);
    }
  };

  const openNewParticipant = () => {
    setLoadingPhone(false);
    setEditingParticipant({
      name: '',
      category: 'estudante',
      active: true,
      allowedParts: ['ministerio'],
      isRegularPioneer: false,
      phone: '',
    });
  };

  const openEditParticipant = (p: Participant) => {
    const cached = participantPhones[p.id] ?? '';
    const isRegPioneer =
      typeof p.isRegularPioneer === 'boolean'
        ? p.isRegularPioneer
        : REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(p.name));
    setEditingParticipant({
      id: p.id,
      name: p.name,
      category: p.category,
      active: p.active,
      allowedParts: [...p.allowedParts],
      isRegularPioneer: isRegPioneer,
      linkedUserId: p.linkedUserId,
      phone: cached,
    });
    if (isElder && !Object.prototype.hasOwnProperty.call(participantPhones, p.id)) {
      setLoadingPhone(true);
      void onLoadParticipantPhone(p.id)
        .then((loaded) => {
          setEditingParticipant((prev) =>
            prev && prev.id === p.id && !prev.phone ? { ...prev, phone: loaded } : prev
          );
        })
        .finally(() => setLoadingPhone(false));
    } else {
      setLoadingPhone(false);
    }
  };

  const handleSaveParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParticipant || editingParticipant.name.trim().length < 2) return;
    setSavingParticipant(true);
    try {
      await onSaveParticipant({
        ...editingParticipant,
        name: editingParticipant.name.trim(),
        phone: editingParticipant.phone.trim(),
      });
      setEditingParticipant(null);
    } finally {
      setSavingParticipant(false);
    }
  };

  const toggleAllowedPart = (key: AllowedPartKey) => {
    if (!editingParticipant) return;
    const exists = editingParticipant.allowedParts.includes(key);
    const next = exists
      ? editingParticipant.allowedParts.filter((k) => k !== key)
      : [...editingParticipant.allowedParts, key];
    setEditingParticipant({ ...editingParticipant, allowedParts: next });
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar when inside a subsection */}
      {subSection !== 'menu' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              setSubSection(subSection === 'lixeira' ? 'participantes' : 'menu')
            }
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {subSection === 'lixeira' ? '← Voltar ao Diretório' : '← Voltar ao Menu'}
          </button>
        </div>
      )}

      {/* MENU HUB */}
      {subSection === 'menu' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Congregação & Central */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Participantes, Notificações e Histórico
            </h1>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              <button
                type="button"
                onClick={() => setSubSection('participantes')}
                className="w-full min-h-[60px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-[#0e6ba8]/10 dark:bg-[#3898d4]/15 flex items-center justify-center text-[#0e6ba8] dark:text-[#58b4ec]">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      Diretório de Irmãos ({participants.length})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Anciãos, Servos Ministeriais e Publicadores
                      {isElder && pendingRequests.length > 0
                        ? ` · ${pendingRequests.length} pendente(s)`
                        : ''}
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 shrink-0" aria-hidden="true">›</span>
              </button>

              <button
                type="button"
                onClick={() => setSubSection('notificacoes')}
                className="w-full min-h-[60px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-700 dark:text-amber-400">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      Notificações
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {unreadCount > 0
                        ? `${unreadCount} aviso(s) de designação não lido(s)`
                        : 'Todos os avisos em dia'}
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 shrink-0" aria-hidden="true">›</span>
              </button>

              <button
                type="button"
                onClick={() => setSubSection('historico')}
                className="w-full min-h-[60px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-[#1b7f6e]/10 flex items-center justify-center text-[#1b7f6e] dark:text-[#38b29d]">
                    <History className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      Histórico Geral e Semanas Anteriores
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {weeks.length} semana(s) · {historyItems.length} registro(s) de designação
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 shrink-0" aria-hidden="true">›</span>
              </button>

              <button
                type="button"
                onClick={() => setSubSection('visita_superintendente')}
                className="w-full min-h-[60px] py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-xl px-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-[#0e6ba8]/10 dark:bg-[#3898d4]/15 flex items-center justify-center text-[#0e6ba8] dark:text-[#58b4ec]">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                      Relatório da Visita do Superintendente de Circuito
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {circuitVisits.length} visita(s) no histórico · Estatísticas e impressão
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 shrink-0" aria-hidden="true">›</span>
              </button>
            </div>
          </section>

          {/* Right: Acessibilidade & Perfil */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Acessibilidade e Minha Conta
            </h2>

            {/* Font Scale Control */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <Type className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                <span>Tamanho da Letra no Celular</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'normal', label: 'Normal' },
                    { id: 'large', label: 'Grande' },
                    { id: 'xlarge', label: 'Extra Grande' },
                  ] as { id: FontScale; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFontScale(opt.id)}
                    className={`min-h-[46px] px-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                      fontScale === opt.id
                        ? 'bg-[#0e6ba8] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Light / Dark Mode Control */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Aparência do Fundo de Rio
              </p>
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {theme === 'dark' ? (
                    <Moon className="w-4 h-4 text-sky-400" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-600" />
                  )}
                  <span>{theme === 'dark' ? 'Modo Escuro Ativo' : 'Modo Claro Ativo'}</span>
                </span>
                <span className="text-xs text-[#0e6ba8] dark:text-[#58b4ec]">Alternar</span>
              </button>
            </div>

            {/* Install App on Laptop or Phone */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Aplicativo no Notebook ou Celular
              </p>
              <PWAInstallButton variant="card" />
            </div>

            {/* Account Summary */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="text-sm space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  {profile?.displayName}
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Perfil: {isElder ? 'Ancião (Organizador)' : ROLE_LABELS[profile?.role || 'publicador']}
                </p>
              </div>

              {!isElder && onRequestElderAccess && (
                <button
                  type="button"
                  onClick={() => void onRequestElderAccess()}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/15 dark:bg-[#3898d4]/15 dark:hover:bg-[#3898d4]/25 text-[#0e6ba8] dark:text-[#58b4ec] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Solicitar Acesso de Ancião / Secretário</span>
                </button>
              )}

              {onOpenPortalSelector && (
                <button
                  type="button"
                  onClick={onOpenPortalSelector}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Escolher entre Apostila e Relatório</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[48px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair da Conta</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUBSECTION: PARTICIPANTES */}
      {subSection === 'participantes' && (
        <div className="space-y-5">
          {/* Elder-only Pending Registration Requests */}
          {isElder && pendingRequests.length > 0 && (
            <section className="rounded-2xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-5 space-y-3">
              <h2 className="text-base font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <UserCheck className="w-5 h-5" />
                <span>Novas Contas Aguardando Vínculo ({pendingRequests.length})</span>
              </h2>
              <div className="divide-y divide-amber-200/70 dark:divide-amber-800/60">
                {pendingRequests.map((req) => (
                  <div
                    key={req.uid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{req.displayName}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Categoria solicitada: {ROLE_LABELS[req.requestedCategory]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setApprovingReq(req);
                        setLinkParticipantId('');
                        setGrantElderFlag(req.requestedCategory === 'anciao');
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0e6ba8] text-white text-sm font-semibold cursor-pointer"
                    >
                      Vincular à Congregação
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Diretório de Irmãos
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {participants.length} cadastrados · Congregação José dos Reis
                </p>
              </div>
              {isElder && (
                <div className="flex flex-wrap items-center gap-2">
                  {duplicateExtraCount > 0 && onDeduplicateParticipants && (
                    <button
                      type="button"
                      disabled={deduplicating}
                      onClick={async () => {
                        setDeduplicating(true);
                        try {
                          await onDeduplicateParticipants();
                        } finally {
                          setDeduplicating(false);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>
                        {deduplicating
                          ? 'Limpando...'
                          : `Limpar Duplicados (${duplicateExtraCount})`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={syncingRoster}
                    onClick={async () => {
                      setSyncingRoster(true);
                      try {
                        await onSyncOfficialRoster();
                      } finally {
                        setSyncingRoster(false);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingRoster ? 'animate-spin' : ''}`} />
                    <span>{syncingRoster ? 'Sincronizando...' : 'Sincronizar Diretório'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubSection('lixeira')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>
                      🗑️ Lixeira
                      {trashedParticipants.length > 0 ? ` (${trashedParticipants.length})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={openNewParticipant}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar irmão/irmã</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por nome..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'todos', label: `Todos (${participants.length})` },
                    {
                      key: 'anciao',
                      label: `Anciãos (${participants.filter((p) => p.category === 'anciao').length})`,
                    },
                    {
                      key: 'servo_ministerial',
                      label: `Servos (${participants.filter((p) => p.category === 'servo_ministerial').length})`,
                    },
                    {
                      key: 'estudante',
                      label: `Publicadores (${participants.filter((p) => p.category === 'estudante').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCatFilter(tab.key)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-sm font-medium cursor-pointer ${
                      catFilter === tab.key
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredParticipants.length === 0 ? (
                <p className="py-8 text-center text-slate-500 dark:text-slate-400">
                  Nenhum participante encontrado.
                </p>
              ) : (
                filteredParticipants.map((p) => {
                  const isDup = (duplicateKeyCounts.get(canonicalPublisherKey(p.name)) || 0) > 1;
                  return (
                    <div
                      key={p.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => openParticipantDetail(p)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <p className="text-base font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                          <span>
                            {p.name} {!p.active && '(Inativo)'}
                          </span>
                          {isDup && (
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                              · Duplicado
                            </span>
                          )}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {CATEGORY_LABELS[p.category]}
                          {(typeof p.isRegularPioneer === 'boolean'
                            ? p.isRegularPioneer
                            : REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(p.name))) && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {' '}
                              · Pioneiro Regular
                            </span>
                          )}
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-num">
                            {formatRotationMeta(p)}
                          </span>
                          {p.lastAssignedPart ? ` (${p.lastAssignedPart})` : ''}
                        </p>
                      </button>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openParticipantDetail(p)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-medium cursor-pointer"
                        >
                          Histórico
                        </button>
                        {isElder && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditParticipant(p)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#0e6ba8]/10 text-[#0e6ba8] dark:text-[#58b4ec] text-xs sm:text-sm font-medium cursor-pointer"
                            >
                              Editar
                            </button>

                            <button
                              type="button"
                              onClick={() => setTrashTarget(p)}
                              className="min-h-[40px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Excluir</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* SUBSECTION: LIXEIRA DE PUBLICADORES */}
      {subSection === 'lixeira' && isElder && (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <PublisherTrashPanel
            trashedParticipants={trashedParticipants}
            isAdmin={isAdmin}
            onRestoreParticipant={async (trashId) => {
              if (onRestoreParticipant) {
                await onRestoreParticipant(trashId);
              }
            }}
            onPermanentDeleteParticipant={async (item) => {
              if (onPermanentDeleteParticipant) {
                return onPermanentDeleteParticipant(item);
              }
              return { blocked: true, deleted: false, reasons: [] };
            }}
          />
        </section>
      )}

      {/* SUBSECTION: NOTIFICAÇÕES */}
      {subSection === 'notificacoes' && (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Notificações de Designação
          </h2>

          {notifications.length === 0 ? (
            <p className="py-8 text-center text-slate-500 dark:text-slate-400">
              Nenhuma notificação registrada até o momento.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p
                      className={`text-base ${
                        n.read
                          ? 'font-medium text-slate-700 dark:text-slate-300'
                          : 'font-bold text-slate-900 dark:text-white'
                      }`}
                    >
                      {n.title}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{n.message}</p>
                  </div>

                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(n.id)}
                      className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Marcar como lida</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* SUBSECTION: HISTÓRICO */}
      {subSection === 'historico' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Arquivo de Semanas da Apostila
            </h2>
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {weeks.map((w, idx) => (
                <li key={w.weekId} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{w.weekLabel}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {w.bibleReading || 'Leitura não informada'} · {w.status === 'publicada' ? 'Publicada' : 'Rascunho'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectWeekAndOpenWorkbook(idx)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-medium cursor-pointer"
                  >
                    Abrir
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Últimas Designações Realizadas
            </h2>
            {historyItems.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                O histórico será preenchido automaticamente quando as escalas forem publicadas.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {historyItems.slice(0, 25).map((h) => (
                  <li key={h.id} className="py-3 text-sm space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {h.participantName} · {h.partTitle}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {h.weekLabel} · {h.roleInPart} · Sala {h.room}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* SUBSECTION: RELATÓRIO DA VISITA DO SUPERINTENDENTE DE CIRCUITO */}
      {subSection === 'visita_superintendente' && (
        isElder ? (
          <CircuitVisitReportTab
            visits={circuitVisits}
            onSaveVisit={onSaveCircuitVisit}
            onDeleteVisit={onDeleteCircuitVisit}
          />
        ) : (
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-[#0e6ba8]/10 dark:bg-[#3898d4]/15 flex items-center justify-center text-[#0e6ba8] dark:text-[#58b4ec]">
                <Briefcase className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Relatório da Visita do Superintendente de Circuito
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Seu perfil atual é <strong>{ROLE_LABELS[profile?.role || 'publicador']}</strong>. O registro completo, estatísticas e impressão das visitas ficam liberados após o vínculo de Ancião pelo administrador da congregação.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {onRequestElderAccess && (
                <button
                  type="button"
                  onClick={() => void onRequestElderAccess()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Solicitar Acesso de Ancião</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubSection('menu')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Voltar ao Menu
              </button>
            </div>
          </section>
        )
      )}

      {/* Participant History Modal */}
      {selectedParticipant && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {CATEGORY_LABELS[selectedParticipant.category]}
                  {(typeof selectedParticipant.isRegularPioneer === 'boolean'
                    ? selectedParticipant.isRegularPioneer
                    : REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(selectedParticipant.name))) &&
                    ' · Pioneiro Regular'}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Histórico de {selectedParticipant.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedParticipant(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {isElder && (() => {
                const phone = participantPhones[selectedParticipant.id] || '';
                const waHref = buildAssignmentWhatsAppUrl(
                  phone,
                  `Olá, ${selectedParticipant.name.split(/\s+/)[0]}! Tudo bem?`
                );
                return (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        WhatsApp (acesso restrito aos anciãos)
                      </p>
                      <p className="font-semibold text-slate-900 dark:text-white font-mono-num">
                        {phone || 'Não cadastrado'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Conversar</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const target = selectedParticipant;
                          setSelectedParticipant(null);
                          openEditParticipant(target);
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-white text-xs font-semibold cursor-pointer"
                      >
                        {phone ? 'Alterar Número' : 'Cadastrar WhatsApp'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {participantHistory.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Nenhuma designação publicada para este participante até o momento.
                  {selectedParticipant.lastAssignedAt
                    ? ` Última referência cadastrada: ${formatShortDate(selectedParticipant.lastAssignedAt)}.`
                    : ''}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {participantHistory.map((item) => (
                    <li key={item.id} className="py-3 text-sm space-y-0.5">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {item.partTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.weekLabel} ({formatShortDate(item.meetingDate)}) · {item.roleInPart} · Sala {item.room}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Elder-only Add/Edit Participant Modal */}
      {isElder && editingParticipant && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingParticipant.id ? 'Editar Participante' : 'Novo Participante'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingParticipant(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParticipantSubmit} className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={editingParticipant.name}
                  onChange={(e) =>
                    setEditingParticipant({ ...editingParticipant, name: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Categoria
                  </label>
                  <select
                    value={editingParticipant.category}
                    onChange={(e) =>
                      setEditingParticipant({
                        ...editingParticipant,
                        category: e.target.value as ParticipantCategory,
                      })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                  >
                    <option value="anciao">Ancião</option>
                    <option value="servo_ministerial">Servo Ministerial</option>
                    <option value="estudante">Publicador</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Situação
                  </label>
                  <select
                    value={editingParticipant.active ? 'ativo' : 'inativo'}
                    onChange={(e) =>
                      setEditingParticipant({
                        ...editingParticipant,
                        active: e.target.value === 'ativo',
                      })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                  >
                    <option value="ativo">Ativo nas Escalas</option>
                    <option value="inativo">Inativo temporariamente</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-1">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editingParticipant.isRegularPioneer}
                    onChange={(e) =>
                      setEditingParticipant({
                        ...editingParticipant,
                        isRegularPioneer: e.target.checked,
                      })
                    }
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Pioneiro Regular
                  </span>
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400 pl-7">
                  Marque para acumular com Ancião, Servo Ministerial ou Publicador (exibe nos Cartões S-21 e filtros).
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  WhatsApp (visível apenas para Anciãos)
                </label>
                <input
                  type="tel"
                  maxLength={40}
                  value={editingParticipant.phone}
                  onChange={(e) =>
                    setEditingParticipant({ ...editingParticipant, phone: e.target.value })
                  }
                  placeholder={loadingPhone ? 'Carregando número...' : 'Ex.: (11) 99999-9999'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Armazenado em área privada para avisar o irmão sobre suas designações pelo WhatsApp.
                </p>
              </div>

              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                  Designações permitidas
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(ALLOWED_PART_LABELS) as AllowedPartKey[]).map((key) => {
                    const checked = editingParticipant.allowedParts.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleAllowedPart(key)}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-medium text-left border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#0e6ba8]/10 border-[#0e6ba8] text-[#0e6ba8] dark:text-[#58b4ec]'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ALLOWED_PART_LABELS[key]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {editingParticipant.id && (
                  <button
                    type="button"
                    disabled={savingParticipant}
                    onClick={() => {
                      const found = participants.find((p) => p.id === editingParticipant.id);
                      if (!found) return;
                      setEditingParticipant(null);
                      setTrashTarget(found);
                    }}
                    className="sm:w-auto min-h-[48px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Excluir</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingParticipant}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {savingParticipant ? 'Salvando...' : 'Salvar Participante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Elder-only Approve Registration Request Modal */}
      {isElder && approvingReq && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Vincular {approvingReq.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setApprovingReq(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Associar ao participante cadastrado
                </label>
                <select
                  value={linkParticipantId}
                  onChange={(e) => setLinkParticipantId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                >
                  <option value="">Apenas liberar acesso sem vínculo nominal</option>
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({CATEGORY_LABELS[p.category]})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setGrantElderFlag(!grantElderFlag)}
                className={`w-full min-h-[46px] px-4 rounded-xl border text-sm font-medium flex items-center justify-between cursor-pointer ${
                  grantElderFlag
                    ? 'bg-[#0e6ba8]/10 border-[#0e6ba8] text-[#0e6ba8] dark:text-[#58b4ec]'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Conceder permissão de Ancião (Editor)</span>
                </span>
                <span>{grantElderFlag ? 'Sim' : 'Não'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                await onApproveRegistration(approvingReq, linkParticipantId, grantElderFlag);
                setApprovingReq(null);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#0e6ba8] text-white font-semibold text-sm cursor-pointer"
            >
              Confirmar Vínculo
            </button>
          </div>
        </div>
      )}

      <MoveToTrashConfirmModal
        isOpen={Boolean(trashTarget)}
        publisherName={trashTarget?.name || ''}
        privilegeText={
          trashTarget
            ? `${CATEGORY_LABELS[trashTarget.category]}${
                (typeof trashTarget.isRegularPioneer === 'boolean'
                  ? trashTarget.isRegularPioneer
                  : REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(trashTarget.name)))
                  ? ' · Pioneiro Regular'
                  : ''
              }`
            : ''
        }
        submitting={movingToTrash}
        onCancel={() => setTrashTarget(null)}
        onConfirm={async (reason) => {
          if (!trashTarget) return;
          setMovingToTrash(true);
          try {
            await onDeleteParticipant(trashTarget.id, reason);
            setTrashTarget(null);
          } finally {
            setMovingToTrash(false);
          }
        }}
      />
    </div>
  );
};

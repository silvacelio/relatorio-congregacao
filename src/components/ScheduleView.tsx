import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Edit3,
  Eye,
  FileDown,
  FileText,
  MessageCircle,
  Printer,
  Save,
  Send,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Participant,
  ParticipantCategory,
  SundayMeetingSchedule,
  WeekSchedule,
  WeekWorkbook,
} from '../types';
import {
  buildAssignmentWhatsAppMessage,
  buildAssignmentWhatsAppUrl,
  CATEGORY_LABELS,
  countScheduleFilled,
  createBlankSundayMeeting,
  findCurrentWeekIndex,
  formatMonthYearUpper,
  formatRotationMeta,
  formatScheduleForWhatsApp,
  formatShortDate,
  getAssignedIdsInSchedule,
  getAssignedNamesInSchedule,
  getMondayIso,
  sortParticipantsForRotation,
  syncScheduleWithWorkbook,
} from '../utils/workbookTemplates';
import {
  AssignmentSlipData,
  buildMinistrySheetBlock,
  buildOfficialBoardData,
  buildSundayRows,
  buildThursdayRows,
  BulletinPdfMode,
  BulletinRowKind,
  extractWeekAssignmentSlips,
  generateAssignmentSlipsPdf,
  generateBulletinBoardPdf,
  getEffectiveSundayIso,
  getEffectiveThursdayIso,
  printBulletinBoardPdf,
  shareBulletinBoardPdf,
} from '../utils/bulletinPdf';

interface ScheduleViewProps {
  isElder: boolean;
  uid: string;
  weeks: WeekWorkbook[];
  selectedWeekIndex: number;
  onSelectWeekIndex: (idx: number) => void;
  workbook?: WeekWorkbook;
  schedule?: WeekSchedule;
  schedules?: WeekSchedule[];
  participants: Participant[];
  participantPhones: Record<string, string>;
  onLoadParticipantPhone: (participantId: string) => Promise<string>;
  onSaveParticipantPhone: (participantId: string, phone: string) => Promise<void>;
  onSaveSchedule: (
    schedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>,
    publishNow: boolean,
    isNew: boolean
  ) => Promise<void>;
  onDeleteSchedule: (weekId: string) => Promise<void>;
  onDuplicateNextWeek?: (workbook: WeekWorkbook) => Promise<void>;
  onCreateUpcomingWeeks?: (count: 1 | 4) => Promise<void>;
  onSyncOfficialRoster?: () => Promise<void>;
}

type FilterMode = 'todos' | ParticipantCategory;

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  isElder,
  uid,
  weeks,
  selectedWeekIndex,
  onSelectWeekIndex,
  workbook,
  schedule,
  schedules = [],
  participants,
  participantPhones,
  onLoadParticipantPhone,
  onSaveParticipantPhone,
  onSaveSchedule,
  onDeleteSchedule,
  onDuplicateNextWeek,
  onCreateUpcomingWeeks,
  onSyncOfficialRoster,
}) => {
  const [filterMode, setFilterMode] = useState<FilterMode>('todos');
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Omit<WeekSchedule, 'createdAt' | 'updatedAt'> | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [creatingUpcoming, setCreatingUpcoming] = useState<1 | 4 | null>(null);
  const [publishingWeek, setPublishingWeek] = useState(false);
  const [syncingRoster, setSyncingRoster] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfMode, setPdfMode] = useState<BulletinPdfMode>('official_board');
  const [pdfScope, setPdfScope] = useState<'current' | 'all'>('current');
  const [pdfDownloadedName, setPdfDownloadedName] = useState<string | null>(null);
  const [pdfStatusMsg, setPdfStatusMsg] = useState<string | null>(null);
  const [slipsModalOpen, setSlipsModalOpen] = useState(false);
  const [slipsDownloadedName, setSlipsDownloadedName] = useState<string | null>(null);
  const [sortByRotation, setSortByRotation] = useState(true);
  const [easyReadMode, setEasyReadMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jvm_easy_read') === '1';
    } catch {
      return false;
    }
  });
  const [deleteConfirm, setDeleteConfirm] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  interface WhatsAppRecipientOption {
    label: string;
    participantId: string;
    participantName: string;
    partTitle: string;
    room?: string;
    assistantName?: string;
    roleHint?: string;
  }

  const [whatsAppModal, setWhatsAppModal] = useState<{
    recipients: WhatsAppRecipientOption[];
    activeIdx: number;
    phone: string;
    message: string;
    loadingPhone: boolean;
    savingPhone: boolean;
  } | null>(null);

  type SundayFieldKey = keyof SundayMeetingSchedule;

  type QuickAssignTarget =
    | {
        kind: 'chairman' | 'openingPrayer' | 'closingPrayer' | 'cbsConductor' | 'cbsReader';
        label: string;
        onlyElders: boolean;
        selectedId: string;
        selectedName: string;
      }
    | {
        kind: 'treasures' | 'christianLife';
        index: number;
        label: string;
        onlyEldersAndServants: boolean;
        allowCustomName: boolean;
        selectedId: string;
        selectedName: string;
      }
    | {
        kind: 'ministry';
        index: number;
        label: string;
        studentId: string;
        studentName: string;
        assistantId: string;
        assistantName: string;
        room: 'Principal' | 'Sala B';
      }
    | {
        kind: 'sundayField';
        fieldKey: SundayFieldKey;
        label: string;
        onlyElders?: boolean;
        onlyEldersAndServants?: boolean;
        allowPairJoin?: boolean;
        value: string;
      }
    | {
        kind: 'salaBNote';
        label: string;
        value: string;
      }
    | {
        kind: 'meetingDates';
        thursdayDate: string;
        sundayDate: string;
      };

  const [quickAssign, setQuickAssign] = useState<QuickAssignTarget | null>(null);
  const [quickSearch, setQuickSearch] = useState('');
  const [quickAssistantSearch, setQuickAssistantSearch] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);

  const toggleEasyReadMode = () => {
    setEasyReadMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('jvm_easy_read', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const displaySchedule = React.useMemo(() => {
    if (!workbook) return undefined;
    if (schedule) return syncScheduleWithWorkbook(schedule, workbook, uid);
    if (isElder) return syncScheduleWithWorkbook(undefined, workbook, uid);
    return undefined;
  }, [schedule, workbook, isElder, uid]);

  const fillStats = countScheduleFilled(schedule, workbook);

  const activeParticipants = useMemo(() => {
    const active = participants.filter((p) => p.active);
    return sortByRotation
      ? sortParticipantsForRotation(active)
      : [...active].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [participants, sortByRotation]);

  const eldersOnly = useMemo(
    () => activeParticipants.filter((p) => p.category === 'anciao'),
    [activeParticipants]
  );
  const eldersAndServants = useMemo(
    () =>
      activeParticipants.filter(
        (p) => p.category === 'anciao' || p.category === 'servo_ministerial'
      ),
    [activeParticipants]
  );
  const publishersOnly = useMemo(
    () => activeParticipants.filter((p) => p.category === 'estudante'),
    [activeParticipants]
  );
  const studentsFirst = useMemo(
    () => [...publishersOnly, ...eldersAndServants],
    [publishersOnly, eldersAndServants]
  );

  const assignedInDisplayIds = useMemo(
    () => getAssignedIdsInSchedule(displaySchedule),
    [displaySchedule]
  );
  const assignedInDisplayNames = useMemo(
    () => getAssignedNamesInSchedule(displaySchedule),
    [displaySchedule]
  );
  const assignedInEditorIds = useMemo(
    () => getAssignedIdsInSchedule(editingSchedule || undefined),
    [editingSchedule]
  );
  const assignedInEditorNames = useMemo(
    () => getAssignedNamesInSchedule(editingSchedule || undefined),
    [editingSchedule]
  );

  const isParticipantInWeek = (
    p: Participant,
    ids: Set<string>,
    names: Set<string>
  ) => ids.has(p.id) || names.has(p.name.trim().toLowerCase());

  const isBibleReadingPart = (part?: { id?: string; title?: string }) =>
    part?.id === 'tes-3' || (part?.title || '').toLowerCase().includes('leitura da bíblia');

  const getParticipantCategory = (participantId?: string): ParticipantCategory | null => {
    if (!participantId) return null;
    return participants.find((p) => p.id === participantId)?.category || null;
  };

  const matchesFilter = (participantId?: string, secondParticipantId?: string) => {
    if (filterMode === 'todos') return true;
    const cat1 = getParticipantCategory(participantId);
    const cat2 = getParticipantCategory(secondParticipantId);
    return cat1 === filterMode || cat2 === filterMode;
  };

  const openScheduleEditor = () => {
    if (!workbook) return;
    setEditingSchedule(syncScheduleWithWorkbook(schedule, workbook, uid));
  };

  const handleCopyWhatsApp = async () => {
    if (!workbook || !schedule) return;
    const text = formatScheduleForWhatsApp(workbook, schedule);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 3000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const handleSave = async (publishNow: boolean) => {
    if (!editingSchedule) return;
    setSaving(true);
    try {
      await onSaveSchedule(editingSchedule, publishNow, !schedule);
      setEditingSchedule(null);
    } finally {
      setSaving(false);
    }
  };

  const buildScheduleClone = (): Omit<WeekSchedule, 'createdAt' | 'updatedAt'> | null => {
    if (!workbook) return null;
    return syncScheduleWithWorkbook(schedule, workbook, uid);
  };

  const requestClearField = (
    label: string,
    assigneeName: string,
    mutate: (clone: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>) => void
  ) => {
    setDeleteConfirm({
      title: `Remover ${label}`,
      description: `Deseja remover "${assigneeName}" da designação "${label}"?`,
      onConfirm: async () => {
        const clone = buildScheduleClone();
        if (!clone) return;
        mutate(clone);
        await onSaveSchedule(clone, false, !schedule);
      },
    });
  };

  const requestDeleteFullSchedule = () => {
    if (!schedule) return;
    setDeleteConfirm({
      title: 'Excluir Escala da Semana',
      description: `Deseja excluir toda a escala de "${schedule.weekLabel}"? O conteúdo da Apostila permanecerá intacto.`,
      onConfirm: async () => {
        await onDeleteSchedule(schedule.weekId);
      },
    });
  };

  const openQuickAssign = (target: QuickAssignTarget) => {
    setQuickAssign(target);
    setQuickSearch('');
    setQuickAssistantSearch('');
  };

  const handleSaveQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workbook || !quickAssign) return;
    setSavingQuick(true);
    try {
      const next = syncScheduleWithWorkbook(schedule, workbook, uid);
      if (quickAssign.kind === 'chairman') {
        next.chairmanId = quickAssign.selectedId;
        next.chairmanName = quickAssign.selectedName.trim();
      } else if (quickAssign.kind === 'openingPrayer') {
        next.openingPrayerId = quickAssign.selectedId;
        next.openingPrayerName = quickAssign.selectedName.trim();
      } else if (quickAssign.kind === 'closingPrayer') {
        next.closingPrayerId = quickAssign.selectedId;
        next.closingPrayerName = quickAssign.selectedName.trim();
      } else if (quickAssign.kind === 'cbsConductor') {
        next.cbsConductorId = quickAssign.selectedId;
        next.cbsConductorName = quickAssign.selectedName.trim();
      } else if (quickAssign.kind === 'cbsReader') {
        next.cbsReaderId = quickAssign.selectedId;
        next.cbsReaderName = quickAssign.selectedName.trim();
      } else if (quickAssign.kind === 'treasures') {
        const item = next.treasuresAssignments[quickAssign.index];
        if (item) {
          next.treasuresAssignments[quickAssign.index] = {
            ...item,
            participantId: quickAssign.selectedId,
            participantName: quickAssign.selectedName.trim(),
          };
        }
      } else if (quickAssign.kind === 'christianLife') {
        const item = next.christianLifeAssignments[quickAssign.index];
        if (item) {
          next.christianLifeAssignments[quickAssign.index] = {
            ...item,
            participantId: quickAssign.selectedId,
            participantName: quickAssign.selectedName.trim(),
          };
        }
      } else if (quickAssign.kind === 'ministry') {
        const item = next.ministryAssignments[quickAssign.index];
        if (item) {
          next.ministryAssignments[quickAssign.index] = {
            ...item,
            studentId: quickAssign.studentId,
            studentName: quickAssign.studentName.trim(),
            assistantId: quickAssign.assistantId,
            assistantName: quickAssign.assistantName.trim(),
            room: quickAssign.room,
          };
        }
      } else if (quickAssign.kind === 'sundayField') {
        const currentSun = next.sundayMeeting || createBlankSundayMeeting(workbook.startDate);
        next.sundayMeeting = {
          ...currentSun,
          [quickAssign.fieldKey]: quickAssign.value.trim(),
        };
      } else if (quickAssign.kind === 'salaBNote') {
        next.salaBNote = quickAssign.value.trim();
      } else if (quickAssign.kind === 'meetingDates') {
        next.thursdayDate = quickAssign.thursdayDate.trim();
        const currentSun = next.sundayMeeting || createBlankSundayMeeting(workbook.startDate);
        next.sundayMeeting = {
          ...currentSun,
          date: quickAssign.sundayDate.trim(),
        };
      }

      const keepPublished = schedule ? schedule.status === 'publicada' : true;
      await onSaveSchedule(next, keepPublished, !schedule);
      setQuickAssign(null);
    } finally {
      setSavingQuick(false);
    }
  };

  const openWhatsAppForPart = (recipients: WhatsAppRecipientOption[]) => {
    if (!workbook || recipients.length === 0) return;
    const first = recipients[0];
    const meetingDateIso = getEffectiveThursdayIso(workbook, displaySchedule);
    const cachedPhone = first.participantId ? participantPhones[first.participantId] ?? '' : '';
    const message = buildAssignmentWhatsAppMessage({
      participantName: first.participantName,
      partTitle: first.partTitle,
      weekLabel: workbook.weekLabel,
      meetingDateIso,
      room: first.room,
      assistantName: first.assistantName,
      roleHint: first.roleHint,
    });
    const needsLoad =
      Boolean(first.participantId) &&
      !Object.prototype.hasOwnProperty.call(participantPhones, first.participantId);

    setWhatsAppModal({
      recipients,
      activeIdx: 0,
      phone: cachedPhone,
      message,
      loadingPhone: needsLoad,
      savingPhone: false,
    });

    if (needsLoad && first.participantId) {
      const targetPid = first.participantId;
      void onLoadParticipantPhone(targetPid)
        .then((loaded) => {
          setWhatsAppModal((prev) => {
            if (!prev) return prev;
            const curr = prev.recipients[prev.activeIdx];
            if (!curr || curr.participantId !== targetPid) return prev;
            return {
              ...prev,
              phone: prev.phone || loaded,
              loadingPhone: false,
            };
          });
        })
        .catch(() => {
          setWhatsAppModal((prev) => (prev ? { ...prev, loadingPhone: false } : prev));
        });
    }
  };

  const selectWhatsAppRecipientIdx = (idx: number) => {
    if (!workbook || !whatsAppModal) return;
    const rec = whatsAppModal.recipients[idx];
    if (!rec) return;
    const meetingDateIso = getEffectiveThursdayIso(workbook, displaySchedule);
    const cachedPhone = rec.participantId ? participantPhones[rec.participantId] ?? '' : '';
    const message = buildAssignmentWhatsAppMessage({
      participantName: rec.participantName,
      partTitle: rec.partTitle,
      weekLabel: workbook.weekLabel,
      meetingDateIso,
      room: rec.room,
      assistantName: rec.assistantName,
      roleHint: rec.roleHint,
    });
    const needsLoad =
      Boolean(rec.participantId) &&
      !Object.prototype.hasOwnProperty.call(participantPhones, rec.participantId);

    setWhatsAppModal({
      ...whatsAppModal,
      activeIdx: idx,
      phone: cachedPhone,
      message,
      loadingPhone: needsLoad,
    });

    if (needsLoad && rec.participantId) {
      const targetPid = rec.participantId;
      void onLoadParticipantPhone(targetPid).then((loaded) => {
        setWhatsAppModal((prev) => {
          if (!prev) return prev;
          const curr = prev.recipients[prev.activeIdx];
          if (!curr || curr.participantId !== targetPid) return prev;
          return {
            ...prev,
            phone: prev.phone || loaded,
            loadingPhone: false,
          };
        });
      });
    }
  };

  const formatOptionLabel = (
    p: Participant,
    inWeekIds?: Set<string>,
    inWeekNames?: Set<string>
  ) => {
    const inWeek =
      inWeekIds && inWeekNames && isParticipantInWeek(p, inWeekIds, inWeekNames)
        ? ' · Já nesta semana'
        : '';
    return `${p.name} (${CATEGORY_LABELS[p.category]} · ${formatRotationMeta(p)}${inWeek})`;
  };

  const downloadSingleSlip = (slip: AssignmentSlipData) => {
    generateAssignmentSlipsPdf([slip]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Designações Nominais da Semana
              {workbook ? ` · ${fillStats.filled}/${fillStats.total} preenchidos` : ''}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Escala de Designações
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {workbook && displaySchedule && (
              <button
                type="button"
                onClick={toggleEasyReadMode}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  easyReadMode
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                }`}
              >
                <Eye className="w-4 h-4" />
                <span>{easyReadMode ? 'Sair da Leitura Fácil' : 'Leitura Fácil'}</span>
              </button>
            )}

            {workbook && (schedule || isElder) && (
              <button
                type="button"
                onClick={() => {
                  setPdfDownloadedName(null);
                  setPdfStatusMsg(null);
                  setPdfScope('current');
                  setPdfModalOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>PDF Quadro</span>
              </button>
            )}

            {isElder && workbook && displaySchedule && (
              <button
                type="button"
                onClick={() => {
                  setSlipsDownloadedName(null);
                  setSlipsModalOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Bilhetes S-89</span>
              </button>
            )}

            {workbook && schedule && !easyReadMode && (
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
              >
                {copiedWhatsApp ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Copiado para WhatsApp</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar p/ WhatsApp</span>
                  </>
                )}
              </button>
            )}

            {isElder && workbook && !easyReadMode && (
              <>
                {onDuplicateNextWeek && (
                  <button
                    type="button"
                    disabled={duplicating}
                    onClick={async () => {
                      setDuplicating(true);
                      try {
                        await onDuplicateNextWeek(workbook);
                      } finally {
                        setDuplicating(false);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <CalendarPlus className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                    <span>{duplicating ? 'Duplicando...' : 'Duplicar p/ Próxima'}</span>
                  </button>
                )}
                {displaySchedule && (workbook.status === 'rascunho' || schedule?.status !== 'publicada') && (
                  <button
                    type="button"
                    disabled={publishingWeek}
                    onClick={async () => {
                      setPublishingWeek(true);
                      try {
                        await onSaveSchedule(displaySchedule, true, !schedule);
                      } finally {
                        setPublishingWeek(false);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>{publishingWeek ? 'Publicando...' : 'Publicar Semana'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={openScheduleEditor}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>{schedule ? 'Editar Escala' : 'Montar Escala'}</span>
                </button>
                {schedule && (
                  <button
                    type="button"
                    onClick={requestDeleteFullSchedule}
                    aria-label="Excluir escala da semana"
                    className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Excluir</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Active Week Navigation & Upcoming Weeks Bar */}
        {weeks.length > 0 && workbook && (() => {
          const todayMonday = getMondayIso(new Date());
          const currentWeekIdx = findCurrentWeekIndex(weeks);
          const isOnCurrentWeek = selectedWeekIndex === currentWeekIdx;
          return (
            <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={selectedWeekIndex >= weeks.length - 1}
                  onClick={() => onSelectWeekIndex(selectedWeekIndex + 1)}
                  aria-label="Semana anterior"
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                <select
                  aria-label="Selecionar semana da escala"
                  value={selectedWeekIndex}
                  onChange={(e) => onSelectWeekIndex(Number(e.target.value))}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0e6ba8] text-white text-sm font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#3898d4]"
                >
                  {weeks.map((w, idx) => {
                    const isThisWeek = w.startDate === todayMonday || w.weekId === todayMonday;
                    return (
                      <option
                        key={w.weekId}
                        value={idx}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        {w.weekLabel}
                        {isThisWeek ? ' (Semana Atual)' : ''}
                        {w.status === 'rascunho' ? ' · Rascunho' : ''}
                      </option>
                    );
                  })}
                </select>

                <button
                  type="button"
                  disabled={selectedWeekIndex <= 0}
                  onClick={() => onSelectWeekIndex(selectedWeekIndex - 1)}
                  aria-label="Próxima semana"
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <span>Próxima</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                {!isOnCurrentWeek && (
                  <button
                    type="button"
                    onClick={() => onSelectWeekIndex(currentWeekIdx)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] text-xs font-semibold cursor-pointer"
                  >
                    Ir p/ Semana Atual
                  </button>
                )}
              </div>

              {isElder && onCreateUpcomingWeeks && !easyReadMode && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={creatingUpcoming !== null}
                    onClick={async () => {
                      setCreatingUpcoming(1);
                      try {
                        await onCreateUpcomingWeeks(1);
                      } finally {
                        setCreatingUpcoming(null);
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-600/25 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CalendarPlus className="w-4 h-4 shrink-0" />
                    <span>
                      {creatingUpcoming === 1 ? 'Criando...' : '+ Próxima Semana (Limpa)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={creatingUpcoming !== null}
                    onClick={async () => {
                      setCreatingUpcoming(4);
                      try {
                        await onCreateUpcomingWeeks(4);
                      } finally {
                        setCreatingUpcoming(null);
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Calendar className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec] shrink-0" />
                    <span>
                      {creatingUpcoming === 4 ? 'Gerando...' : '+ Gerar 4 Semanas'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* Filter Controls */}
        {!easyReadMode && (
          <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'todos', label: 'Todos' },
                { key: 'anciao', label: 'Anciãos' },
                { key: 'servo_ministerial', label: 'Servos Ministeriais' },
                { key: 'estudante', label: 'Publicadores' },
              ] as { key: FilterMode; label: string }[]
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilterMode(item.key)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  filterMode === item.key
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Schedule Display */}
      {!workbook ? (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <ClipboardList className="w-10 h-10 mx-auto text-slate-400 mb-3" />
          <p className="text-base text-slate-600 dark:text-slate-300">
            Crie ou selecione uma semana da Apostila para visualizar sua escala.
          </p>
        </section>
      ) : !displaySchedule ? (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-4">
          <ClipboardList className="w-10 h-10 mx-auto text-slate-400" />
          <p className="text-base text-slate-700 dark:text-slate-200">
            A escala de <strong>{workbook.weekLabel}</strong> ainda não foi publicada.
          </p>
        </section>
      ) : easyReadMode ? (
        <div className="space-y-5">
          <section className="rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-sm font-semibold text-[#0e6ba8] dark:text-[#58b4ec]">
                  Modo Leitura Fácil · {workbook.weekLabel}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  Reunião de Quinta-feira ({formatShortDate(getEffectiveThursdayIso(workbook, displaySchedule))})
                </h2>
              </div>
              <div className="text-sm sm:text-base text-slate-700 dark:text-slate-200 font-medium">
                Cânticos: <strong className="font-mono-num">{workbook.openingSong || '—'} · {workbook.transitionSong || '—'} · {workbook.closingSong || '—'}</strong>
              </div>
            </div>

            <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-base sm:text-lg">
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-slate-600 dark:text-slate-300">Presidente</dt>
                <dd className="font-bold text-slate-900 dark:text-white">{displaySchedule.chairmanName || 'A definir'}</dd>
              </div>
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-slate-600 dark:text-slate-300">Oração Inicial</dt>
                <dd className="font-bold text-slate-900 dark:text-white">{displaySchedule.openingPrayerName || 'A definir'}</dd>
              </div>
              {displaySchedule.treasuresAssignments.map((a, idx) => {
                const wbPart = workbook.treasuresParts[idx];
                return (
                  <div key={a.partId} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <dt className="text-slate-700 dark:text-slate-200">
                      {wbPart?.number || idx + 1}. {wbPart?.title || a.partTitle}
                    </dt>
                    <dd className="font-bold text-slate-900 dark:text-white">{a.participantName || 'A definir'}</dd>
                  </div>
                );
              })}
              {displaySchedule.ministryAssignments.map((a, idx) => {
                const wbPart = workbook.ministryParts[idx];
                const duo = a.studentName
                  ? `${a.studentName}${a.assistantName ? ` / ${a.assistantName}` : ''}`
                  : 'A definir';
                return (
                  <div key={a.partId} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <dt className="text-slate-700 dark:text-slate-200">
                      {wbPart?.number || idx + 4}. {wbPart?.title || a.partTitle} · Sala {a.room}
                    </dt>
                    <dd className="font-bold text-slate-900 dark:text-white">{duo}</dd>
                  </div>
                );
              })}
              {displaySchedule.christianLifeAssignments.map((a, idx) => {
                const wbPart = workbook.christianLifeParts[idx];
                return (
                  <div key={a.partId} className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <dt className="text-slate-700 dark:text-slate-200">
                      {wbPart?.number || idx + 7}. {wbPart?.title || a.partTitle}
                    </dt>
                    <dd className="font-bold text-slate-900 dark:text-white">{a.participantName || 'A definir'}</dd>
                  </div>
                );
              })}
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-slate-600 dark:text-slate-300">Dirigente do Estudo Bíblico</dt>
                <dd className="font-bold text-slate-900 dark:text-white">{displaySchedule.cbsConductorName || 'A definir'}</dd>
              </div>
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-slate-600 dark:text-slate-300">Leitor do Estudo Bíblico</dt>
                <dd className="font-bold text-slate-900 dark:text-white">{displaySchedule.cbsReaderName || 'A definir'}</dd>
              </div>
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <dt className="text-slate-600 dark:text-slate-300">Oração Final</dt>
                <dd className="font-bold text-slate-900 dark:text-white">{displaySchedule.closingPrayerName || 'A definir'}</dd>
              </div>
            </dl>
          </section>

          {(() => {
            const sun = displaySchedule.sundayMeeting || createBlankSundayMeeting(workbook.startDate);
            const sunItems = [
              { label: 'Presidente', val: sun.chairman },
              { label: 'Oração Inicial', val: sun.openingPrayer },
              { label: 'Orador', val: sun.speaker },
              { label: 'Tema do Discurso', val: sun.talkTheme },
              { label: 'Dir. A Sentinela', val: sun.watchtowerConductor },
              { label: 'Leitor A Sentinela', val: sun.watchtowerReader },
              { label: 'Indicadores Aud/Ent', val: sun.attendants },
              { label: 'Microfone Volante', val: sun.micHandlers },
              { label: 'Operador Vídeo', val: sun.videoOperator },
              { label: 'Operador Áudio', val: sun.audioOperator },
              { label: 'Indicador Zoom', val: sun.zoomAttendant },
              { label: 'Oração Final', val: sun.closingPrayer },
            ];
            return (
              <section className="rounded-3xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4">
                <h2 className="text-xl sm:text-2xl font-bold text-[#0e6ba8] dark:text-[#58b4ec] pb-3 border-b border-slate-200 dark:border-slate-800">
                  Reunião de Domingo ({formatShortDate(getEffectiveSundayIso(workbook, displaySchedule))})
                </h2>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-slate-200 dark:divide-slate-800 text-base sm:text-lg">
                  {sunItems.map((it) => (
                    <div key={it.label} className="py-3 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">{it.label}</dt>
                      <dd className="font-bold text-slate-900 dark:text-white text-right">{it.val || 'A definir'}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 font-medium">
                <Calendar className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec]" />
                Quinta: <strong>{formatShortDate(getEffectiveThursdayIso(workbook, displaySchedule))}</strong>
                <span className="mx-1 opacity-40">·</span>
                Domingo: <strong>{formatShortDate(getEffectiveSundayIso(workbook, displaySchedule))}</strong>
              </span>
              {isElder && (
                <button
                  type="button"
                  onClick={() =>
                    openQuickAssign({
                      kind: 'meetingDates',
                      thursdayDate: getEffectiveThursdayIso(workbook, displaySchedule),
                      sundayDate: getEffectiveSundayIso(workbook, displaySchedule),
                    })
                  }
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-white/90 hover:bg-slate-100 dark:bg-slate-900/90 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0e6ba8] dark:text-[#64b5e8] cursor-pointer"
                >
                  Alterar Datas
                </button>
              )}
            </div>
            {isElder && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Toque em qualquer nome ou em <strong>Selecionar</strong> para escolher da lista ou digitar.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Presidência e Orações */}
            <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Presidência e Orações
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {schedule?.status === 'publicada' ? 'Publicada' : 'Rascunho'}
                </span>
              </div>

              <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                {matchesFilter(displaySchedule.chairmanId) && (
                  <div className="py-3.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-400">Presidente</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right">
                      {isElder ? (
                        <button
                          type="button"
                          onClick={() =>
                            openQuickAssign({
                              kind: 'chairman',
                              label: 'Presidente',
                              onlyElders: true,
                              selectedId: displaySchedule.chairmanId,
                              selectedName: displaySchedule.chairmanName,
                            })
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            displaySchedule.chairmanName
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                              : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                          }`}
                        >
                          <span>{displaySchedule.chairmanName || 'Selecionar'}</span>
                          {displaySchedule.chairmanName ? (
                            <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span>{displaySchedule.chairmanName || 'A definir'}</span>
                      )}
                      {isElder && displaySchedule.chairmanName && (
                        <>
                          <button
                            type="button"
                            title="Avisar Presidente pelo WhatsApp"
                            aria-label="Avisar Presidente pelo WhatsApp"
                            onClick={() =>
                              openWhatsAppForPart([
                                {
                                  label: 'Presidente',
                                  participantId: displaySchedule.chairmanId,
                                  participantName: displaySchedule.chairmanName,
                                  partTitle: 'Presidente da Reunião',
                                  room: 'Salão Principal',
                                },
                              ])
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover Presidente"
                            onClick={() =>
                              requestClearField('Presidente', displaySchedule.chairmanName, (c) => {
                                c.chairmanId = '';
                                c.chairmanName = '';
                              })
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </dd>
                  </div>
                )}
                {matchesFilter(displaySchedule.openingPrayerId) && (
                  <div className="py-3.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-400">Oração Inicial</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right">
                      {isElder ? (
                        <button
                          type="button"
                          onClick={() =>
                            openQuickAssign({
                              kind: 'openingPrayer',
                              label: 'Oração Inicial',
                              onlyElders: false,
                              selectedId: displaySchedule.openingPrayerId,
                              selectedName: displaySchedule.openingPrayerName,
                            })
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            displaySchedule.openingPrayerName
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                              : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                          }`}
                        >
                          <span>{displaySchedule.openingPrayerName || 'Selecionar'}</span>
                          {displaySchedule.openingPrayerName ? (
                            <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span>{displaySchedule.openingPrayerName || 'A definir'}</span>
                      )}
                      {isElder && displaySchedule.openingPrayerName && (
                        <>
                          <button
                            type="button"
                            title="Avisar Oração Inicial pelo WhatsApp"
                            aria-label="Avisar Oração Inicial pelo WhatsApp"
                            onClick={() =>
                              openWhatsAppForPart([
                                {
                                  label: 'Oração Inicial',
                                  participantId: displaySchedule.openingPrayerId,
                                  participantName: displaySchedule.openingPrayerName,
                                  partTitle: 'Oração Inicial',
                                  room: 'Salão Principal',
                                },
                              ])
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover Oração Inicial"
                            onClick={() =>
                              requestClearField(
                                'Oração Inicial',
                                displaySchedule.openingPrayerName,
                                (c) => {
                                  c.openingPrayerId = '';
                                  c.openingPrayerName = '';
                                }
                              )
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </dd>
                  </div>
                )}
                {matchesFilter(displaySchedule.closingPrayerId) && (
                  <div className="py-3.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-400">Oração Final</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right">
                      {isElder ? (
                        <button
                          type="button"
                          onClick={() =>
                            openQuickAssign({
                              kind: 'closingPrayer',
                              label: 'Oração Final',
                              onlyElders: false,
                              selectedId: displaySchedule.closingPrayerId,
                              selectedName: displaySchedule.closingPrayerName,
                            })
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            displaySchedule.closingPrayerName
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                              : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                          }`}
                        >
                          <span>{displaySchedule.closingPrayerName || 'Selecionar'}</span>
                          {displaySchedule.closingPrayerName ? (
                            <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span>{displaySchedule.closingPrayerName || 'A definir'}</span>
                      )}
                      {isElder && displaySchedule.closingPrayerName && (
                        <>
                          <button
                            type="button"
                            title="Avisar Oração Final pelo WhatsApp"
                            aria-label="Avisar Oração Final pelo WhatsApp"
                            onClick={() =>
                              openWhatsAppForPart([
                                {
                                  label: 'Oração Final',
                                  participantId: displaySchedule.closingPrayerId,
                                  participantName: displaySchedule.closingPrayerName,
                                  partTitle: 'Oração Final',
                                  room: 'Salão Principal',
                                },
                              ])
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover Oração Final"
                            onClick={() =>
                              requestClearField(
                                'Oração Final',
                                displaySchedule.closingPrayerName,
                                (c) => {
                                  c.closingPrayerId = '';
                                  c.closingPrayerName = '';
                                }
                              )
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* 1. Tesouros da Palavra */}
            <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
              <h2 className="text-base font-bold text-[#3f5d6b] dark:text-[#78b3cf] pb-3 border-b border-slate-200/80 dark:border-slate-800">
                1. Tesouros da Palavra de Deus
              </h2>
              <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                {displaySchedule.treasuresAssignments.map((a, idx) => {
                  if (!matchesFilter(a.participantId)) return null;
                  const wbPart = workbook.treasuresParts[idx];
                  const partLabel = `${wbPart?.number || idx + 1}. ${wbPart?.title || a.partTitle}`;
                  const isReading = isBibleReadingPart(wbPart || { id: a.partId, title: a.partTitle });
                  return (
                    <div key={a.partId} className="py-3.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">{partLabel}</dt>
                      <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                        {isElder ? (
                          <button
                            type="button"
                            onClick={() =>
                              openQuickAssign({
                                kind: 'treasures',
                                index: idx,
                                label: partLabel,
                                onlyEldersAndServants: !isReading,
                                allowCustomName: isReading,
                                selectedId: a.participantId,
                                selectedName: a.participantName,
                              })
                            }
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              a.participantName
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                                : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                            }`}
                          >
                            <span>{a.participantName || 'Selecionar'}</span>
                            {a.participantName ? (
                              <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        ) : (
                          <span>{a.participantName || 'A definir'}</span>
                        )}
                        {isElder && a.participantName && (
                          <>
                            <button
                              type="button"
                              title={`Avisar ${a.participantName} pelo WhatsApp`}
                              aria-label={`Avisar ${partLabel} pelo WhatsApp`}
                              onClick={() =>
                                openWhatsAppForPart([
                                  {
                                    label: partLabel,
                                    participantId: a.participantId,
                                    participantName: a.participantName,
                                    partTitle: partLabel,
                                    room: 'Salão Principal',
                                  },
                                ])
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            {isReading && (
                              <button
                                type="button"
                                title="Baixar Bilhete S-89"
                                aria-label={`Baixar bilhete S-89 de ${partLabel}`}
                                onClick={() =>
                                  downloadSingleSlip({
                                    id: `${workbook.weekId}_${a.partId}`,
                                    weekId: workbook.weekId,
                                    name: a.participantName,
                                    dateFormatted: formatShortDate(
                                      getEffectiveThursdayIso(workbook, displaySchedule)
                                    ),
                                    partNumberAndTitle: partLabel,
                                    room: 'Salão Principal',
                                    notes: (wbPart?.reference || workbook.bibleReading || '').trim(),
                                    isStudentPart: true,
                                  })
                                }
                                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#0e6ba8] dark:text-[#64b5e8] hover:bg-[#0e6ba8]/10 transition-colors cursor-pointer"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Remover designação de ${partLabel}`}
                              onClick={() =>
                                requestClearField(partLabel, a.participantName, (c) => {
                                  c.treasuresAssignments[idx].participantId = '';
                                  c.treasuresAssignments[idx].participantName = '';
                                })
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>

            {/* 2. Faça Seu Melhor no Ministério */}
            <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#9a6715] dark:text-[#e6b35a]">
                  2. Faça Seu Melhor no Ministério
                </h2>
                {isElder ? (
                  <button
                    type="button"
                    onClick={() =>
                      openQuickAssign({
                        kind: 'salaBNote',
                        label: 'Observação da Sala B (Folha do Ministério)',
                        value: displaySchedule.salaBNote ?? 'SEM SALA B',
                      })
                    }
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Sala B: {displaySchedule.salaBNote || 'SEM SALA B'}</span>
                    <Edit3 className="w-3 h-3 opacity-70" />
                  </button>
                ) : (
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Sala B: {displaySchedule.salaBNote || 'SEM SALA B'}
                  </span>
                )}
              </div>
              <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                {displaySchedule.ministryAssignments.map((a, idx) => {
                  if (!matchesFilter(a.studentId, a.assistantId)) return null;
                  const wbPart = workbook.ministryParts[idx];
                  const partLabel = `${wbPart?.number || idx + 4}. ${wbPart?.title || a.partTitle}`;
                  const hasPeople = Boolean(a.studentName || a.assistantName);
                  const duoText = hasPeople
                    ? `${a.studentName || 'A definir'}${a.assistantName ? ` / ${a.assistantName}` : ''}`
                    : '';
                  return (
                    <div key={a.partId} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <dt className="text-slate-600 dark:text-slate-300">
                          {partLabel} · Sala {a.room}
                        </dt>
                      </div>
                      <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                        {isElder ? (
                          <button
                            type="button"
                            onClick={() =>
                              openQuickAssign({
                                kind: 'ministry',
                                index: idx,
                                label: partLabel,
                                studentId: a.studentId,
                                studentName: a.studentName,
                                assistantId: a.assistantId,
                                assistantName: a.assistantName,
                                room: a.room,
                              })
                            }
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              hasPeople
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                                : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                            }`}
                          >
                            <span>{duoText || 'Selecionar'}</span>
                            {hasPeople ? (
                              <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        ) : (
                          <span>{duoText || 'A definir'}</span>
                        )}
                        {isElder && hasPeople && (
                          <>
                            <button
                              type="button"
                              title={`Avisar ${duoText} pelo WhatsApp`}
                              aria-label={`Avisar ${partLabel} pelo WhatsApp`}
                              onClick={() => {
                                const recs: WhatsAppRecipientOption[] = [];
                                if (a.studentName) {
                                  recs.push({
                                    label: `Estudante: ${a.studentName}`,
                                    participantId: a.studentId,
                                    participantName: a.studentName,
                                    partTitle: partLabel,
                                    room: a.room,
                                    assistantName: a.assistantName || undefined,
                                    roleHint: 'Titular / Estudante',
                                  });
                                }
                                if (a.assistantName) {
                                  recs.push({
                                    label: `Ajudante: ${a.assistantName}`,
                                    participantId: a.assistantId,
                                    participantName: a.assistantName,
                                    partTitle: partLabel,
                                    room: a.room,
                                    assistantName: a.studentName || undefined,
                                    roleHint: 'Ajudante',
                                  });
                                }
                                openWhatsAppForPart(recs);
                              }}
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            {a.studentName && (
                              <button
                                type="button"
                                title="Baixar Bilhete S-89"
                                aria-label={`Baixar bilhete S-89 de ${partLabel}`}
                                onClick={() =>
                                  downloadSingleSlip({
                                    id: `${workbook.weekId}_${a.partId}`,
                                    weekId: workbook.weekId,
                                    name: a.studentName,
                                    assistant: a.assistantName || undefined,
                                    dateFormatted: formatShortDate(
                                      getEffectiveThursdayIso(workbook, displaySchedule)
                                    ),
                                    partNumberAndTitle: partLabel,
                                    room: a.room === 'Sala B' ? 'Sala B' : 'Salão Principal',
                                    notes: (wbPart?.reference || '').trim(),
                                    isStudentPart: true,
                                  })
                                }
                                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#0e6ba8] dark:text-[#64b5e8] hover:bg-[#0e6ba8]/10 transition-colors cursor-pointer"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Remover designação de ${partLabel}`}
                              onClick={() =>
                                requestClearField(partLabel, duoText, (c) => {
                                  c.ministryAssignments[idx].studentId = '';
                                  c.ministryAssignments[idx].studentName = '';
                                  c.ministryAssignments[idx].assistantId = '';
                                  c.ministryAssignments[idx].assistantName = '';
                                })
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>

            {/* 3. Nossa Vida Cristã + Estudo Bíblico */}
            <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
              <h2 className="text-base font-bold text-[#8a2e3b] dark:text-[#e27a89] pb-3 border-b border-slate-200/80 dark:border-slate-800">
                3. Nossa Vida Cristã e Estudo Bíblico
              </h2>
              <dl className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                {displaySchedule.christianLifeAssignments.map((a, idx) => {
                  if (!matchesFilter(a.participantId)) return null;
                  const wbPart = workbook.christianLifeParts[idx];
                  const partLabel = `${wbPart?.number || idx + 7}. ${wbPart?.title || a.partTitle}`;
                  return (
                    <div key={a.partId} className="py-3.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-600 dark:text-slate-300">{partLabel}</dt>
                      <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                        {isElder ? (
                          <button
                            type="button"
                            onClick={() =>
                              openQuickAssign({
                                kind: 'christianLife',
                                index: idx,
                                label: partLabel,
                                onlyEldersAndServants: true,
                                allowCustomName: false,
                                selectedId: a.participantId,
                                selectedName: a.participantName,
                              })
                            }
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              a.participantName
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                                : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                            }`}
                          >
                            <span>{a.participantName || 'Selecionar'}</span>
                            {a.participantName ? (
                              <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                        ) : (
                          <span>{a.participantName || 'A definir'}</span>
                        )}
                        {isElder && a.participantName && (
                          <>
                            <button
                              type="button"
                              title={`Avisar ${a.participantName} pelo WhatsApp`}
                              aria-label={`Avisar ${partLabel} pelo WhatsApp`}
                              onClick={() =>
                                openWhatsAppForPart([
                                  {
                                    label: partLabel,
                                    participantId: a.participantId,
                                    participantName: a.participantName,
                                    partTitle: partLabel,
                                    room: 'Salão Principal',
                                  },
                                ])
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remover designação de ${partLabel}`}
                              onClick={() =>
                                requestClearField(partLabel, a.participantName, (c) => {
                                  c.christianLifeAssignments[idx].participantId = '';
                                  c.christianLifeAssignments[idx].participantName = '';
                                })
                              }
                              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </dd>
                    </div>
                  );
                })}

                {matchesFilter(displaySchedule.cbsConductorId) && (
                  <div className="py-3.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">Dirigente do Estudo Bíblico</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                      {isElder ? (
                        <button
                          type="button"
                          onClick={() =>
                            openQuickAssign({
                              kind: 'cbsConductor',
                              label: 'Dirigente do Estudo Bíblico',
                              onlyElders: true,
                              selectedId: displaySchedule.cbsConductorId,
                              selectedName: displaySchedule.cbsConductorName,
                            })
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            displaySchedule.cbsConductorName
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                              : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                          }`}
                        >
                          <span>{displaySchedule.cbsConductorName || 'Selecionar'}</span>
                          {displaySchedule.cbsConductorName ? (
                            <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span>{displaySchedule.cbsConductorName || 'A definir'}</span>
                      )}
                      {isElder && displaySchedule.cbsConductorName && (
                        <>
                          <button
                            type="button"
                            title="Avisar Dirigente pelo WhatsApp"
                            aria-label="Avisar Dirigente pelo WhatsApp"
                            onClick={() =>
                              openWhatsAppForPart([
                                {
                                  label: 'Dirigente do Estudo Bíblico',
                                  participantId: displaySchedule.cbsConductorId,
                                  participantName: displaySchedule.cbsConductorName,
                                  partTitle: 'Dirigente do Estudo Bíblico de Congregação',
                                  room: 'Salão Principal',
                                },
                              ])
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover Dirigente do Estudo Bíblico"
                            onClick={() =>
                              requestClearField(
                                'Dirigente do Estudo Bíblico',
                                displaySchedule.cbsConductorName,
                                (c) => {
                                  c.cbsConductorId = '';
                                  c.cbsConductorName = '';
                                }
                              )
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </dd>
                  </div>
                )}

                {matchesFilter(displaySchedule.cbsReaderId) && (
                  <div className="py-3.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-600 dark:text-slate-300">Leitor do Estudo Bíblico</dt>
                    <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                      {isElder ? (
                        <button
                          type="button"
                          onClick={() =>
                            openQuickAssign({
                              kind: 'cbsReader',
                              label: 'Leitor do Estudo Bíblico',
                              onlyElders: false,
                              selectedId: displaySchedule.cbsReaderId,
                              selectedName: displaySchedule.cbsReaderName,
                            })
                          }
                          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                            displaySchedule.cbsReaderName
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                              : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                          }`}
                        >
                          <span>{displaySchedule.cbsReaderName || 'Selecionar'}</span>
                          {displaySchedule.cbsReaderName ? (
                            <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span>{displaySchedule.cbsReaderName || 'A definir'}</span>
                      )}
                      {isElder && displaySchedule.cbsReaderName && (
                        <>
                          <button
                            type="button"
                            title="Avisar Leitor pelo WhatsApp"
                            aria-label="Avisar Leitor pelo WhatsApp"
                            onClick={() =>
                              openWhatsAppForPart([
                                {
                                  label: 'Leitor do Estudo Bíblico',
                                  participantId: displaySchedule.cbsReaderId,
                                  participantName: displaySchedule.cbsReaderName,
                                  partTitle: 'Leitor do Estudo Bíblico de Congregação',
                                  room: 'Salão Principal',
                                },
                              ])
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remover Leitor do Estudo Bíblico"
                            onClick={() =>
                              requestClearField(
                                'Leitor do Estudo Bíblico',
                                displaySchedule.cbsReaderName,
                                (c) => {
                                  c.cbsReaderId = '';
                                  c.cbsReaderName = '';
                                }
                              )
                            }
                            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Reunião de Domingo */}
            {(() => {
              const sun = displaySchedule.sundayMeeting || createBlankSundayMeeting(workbook.startDate);
              const sundayDateFmt = formatShortDate(getEffectiveSundayIso(workbook, displaySchedule));
              const sundayFields: {
                key: SundayFieldKey;
                label: string;
                onlyElders?: boolean;
                onlyEldersAndServants?: boolean;
                allowPairJoin?: boolean;
              }[] = [
                { key: 'chairman', label: 'Presidente', onlyElders: true },
                { key: 'openingPrayer', label: 'Oração Inicial', onlyEldersAndServants: true },
                { key: 'speaker', label: 'Orador (Opcional)' },
                { key: 'talkTheme', label: 'Tema do Discurso (Opcional)' },
                { key: 'watchtowerConductor', label: 'Dir. A Sentinela', onlyElders: true },
                { key: 'watchtowerReader', label: 'Leitor A Sentinela', onlyEldersAndServants: true },
                { key: 'attendants', label: 'Indicadores Aud/Ent', allowPairJoin: true },
                { key: 'micHandlers', label: 'Microfone Volante', allowPairJoin: true },
                { key: 'videoOperator', label: 'Operador Vídeo', allowPairJoin: true },
                { key: 'audioOperator', label: 'Operador Áudio', allowPairJoin: true },
                { key: 'zoomAttendant', label: 'Indicador Zoom', allowPairJoin: true },
                { key: 'closingPrayer', label: 'Oração Final', onlyEldersAndServants: true },
              ];

              return (
                <section className="lg:col-span-2 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                    <div>
                      <h2 className="text-base font-bold text-[#0e6ba8] dark:text-[#58b4ec]">
                        Reunião de Domingo ({sundayDateFmt})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Discurso Público, A Sentinela e Equipe de Apoio (toque para escolher da lista ou digitar)
                      </p>
                    </div>
                    {isElder && (
                      <button
                        type="button"
                        onClick={() =>
                          openQuickAssign({
                            kind: 'meetingDates',
                            thursdayDate: getEffectiveThursdayIso(workbook, displaySchedule),
                            sundayDate: getEffectiveSundayIso(workbook, displaySchedule),
                          })
                        }
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Data: {sundayDateFmt}
                      </button>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-slate-200/70 dark:divide-slate-800 text-sm sm:text-base">
                    {sundayFields.map((field) => {
                      const val = sun[field.key] || '';
                      return (
                        <div
                          key={field.key}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <dt className="text-slate-600 dark:text-slate-300">{field.label}</dt>
                          <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-right shrink-0">
                            {isElder ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openQuickAssign({
                                    kind: 'sundayField',
                                    fieldKey: field.key,
                                    label: `Domingo · ${field.label}`,
                                    onlyElders: field.onlyElders,
                                    onlyEldersAndServants: field.onlyEldersAndServants,
                                    allowPairJoin: field.allowPairJoin,
                                    value: val,
                                  })
                                }
                                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer max-w-[230px] ${
                                  val
                                    ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                                    : 'bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 text-[#0e6ba8] dark:text-[#64b5e8] border border-[#0e6ba8]/25'
                                }`}
                              >
                                <span className="truncate">{val || 'Selecionar / Digitar'}</span>
                                {val ? (
                                  <Edit3 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                ) : (
                                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                )}
                              </button>
                            ) : (
                              <span>{val || 'A definir'}</span>
                            )}
                            {isElder && val && (
                              <button
                                type="button"
                                aria-label={`Remover ${field.label}`}
                                onClick={() =>
                                  requestClearField(`Domingo · ${field.label}`, val, (c) => {
                                    const s =
                                      c.sundayMeeting ||
                                      createBlankSundayMeeting(workbook.startDate);
                                    c.sundayMeeting = { ...s, [field.key]: '' };
                                  })
                                }
                                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </section>
              );
            })()}
          </div>
        </div>
      )}

      {/* Elder-only Schedule Assignment Drawer */}
      {isElder && editingSchedule && workbook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-editor-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Designações exclusivas de Anciãos
                </p>
                <h3
                  id="schedule-editor-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Escala · {workbook.weekLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingSchedule(null)}
                aria-label="Fechar escala"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {activeParticipants.length < 13 && onSyncOfficialRoster && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="text-sm text-amber-950 dark:text-amber-100">
                    <p className="font-semibold">
                      {activeParticipants.length === 0
                        ? 'A lista de irmãos ainda está vazia nesta base.'
                        : `Apenas ${activeParticipants.length} participante(s) carregado(s).`}
                    </p>
                    <p className="text-xs opacity-80">
                      Toque para carregar os 101 irmãos oficiais (7 Anciãos, 6 Servos e 88 Publicadores) nas listas abaixo.
                    </p>
                  </div>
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
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs sm:text-sm font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {syncingRoster ? 'Carregando...' : 'Carregar 101 Irmãos Agora'}
                  </button>
                </div>
              )}

              {/* Ordem de Sugestão (Rodízio Inteligente) */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                  <ArrowUpDown className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec]" />
                  <span>Sugestão de Rodízio nas Listas</span>
                </div>
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setSortByRotation(true)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      sortByRotation
                        ? 'bg-[#0e6ba8] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Rodízio (mais tempo sem parte)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortByRotation(false)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      !sortByRotation
                        ? 'bg-[#0e6ba8] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Alfabética (A–Z)
                  </button>
                </div>
              </div>

              {/* Datas & Sala B */}
              <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Datas da Semana e Sala B
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Data de Quinta-feira
                    </label>
                    <input
                      type="date"
                      value={editingSchedule.thursdayDate || getEffectiveThursdayIso(workbook, editingSchedule)}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          thursdayDate: e.target.value,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Data de Domingo
                    </label>
                    <input
                      type="date"
                      value={
                        editingSchedule.sundayMeeting?.date ||
                        getEffectiveSundayIso(workbook, editingSchedule)
                      }
                      onChange={(e) => {
                        const base =
                          editingSchedule.sundayMeeting ||
                          createBlankSundayMeeting(workbook.startDate);
                        setEditingSchedule({
                          ...editingSchedule,
                          sundayMeeting: { ...base, date: e.target.value },
                        });
                      }}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Observação Sala B (Ex: SEM SALA B)
                    </label>
                    <input
                      type="text"
                      value={editingSchedule.salaBNote ?? ''}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          salaBNote: e.target.value,
                        })
                      }
                      placeholder="Ex: SEM SALA B ou VISITA SUPERINTENDENTE"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Presidência e Orações */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Presidência e Orações (Quinta-feira)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Presidente ({eldersOnly.length} anciãos)
                    </label>
                    <select
                      value={editingSchedule.chairmanId}
                      onChange={(e) => {
                        const found = activeParticipants.find((p) => p.id === e.target.value);
                        setEditingSchedule({
                          ...editingSchedule,
                          chairmanId: found?.id || '',
                          chairmanName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar ancião ({eldersOnly.length})...</option>
                      {eldersOnly.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editingSchedule.chairmanName}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          chairmanId: '',
                          chairmanName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Oração Inicial ({eldersAndServants.length})
                    </label>
                    <select
                      value={editingSchedule.openingPrayerId}
                      onChange={(e) => {
                        const found = eldersAndServants.find((p) => p.id === e.target.value);
                        setEditingSchedule({
                          ...editingSchedule,
                          openingPrayerId: found?.id || '',
                          openingPrayerName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar irmão ({eldersAndServants.length})...</option>
                      {eldersAndServants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editingSchedule.openingPrayerName}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          openingPrayerId: '',
                          openingPrayerName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Oração Final ({eldersAndServants.length})
                    </label>
                    <select
                      value={editingSchedule.closingPrayerId}
                      onChange={(e) => {
                        const found = eldersAndServants.find((p) => p.id === e.target.value);
                        setEditingSchedule({
                          ...editingSchedule,
                          closingPrayerId: found?.id || '',
                          closingPrayerName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar irmão ({eldersAndServants.length})...</option>
                      {eldersAndServants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editingSchedule.closingPrayerName}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          closingPrayerId: '',
                          closingPrayerName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Tesouros */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#3f5d6b] dark:text-[#78b3cf]">
                    1. Tesouros da Palavra de Deus
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Discurso e Joias: apenas Anciãos e Servos Ministeriais
                  </span>
                </div>
                {editingSchedule.treasuresAssignments.map((item, idx) => {
                  const wbPart = workbook.treasuresParts[idx];
                  const isReading = isBibleReadingPart(wbPart || { id: item.partId, title: item.partTitle });
                  const optionsList = isReading ? studentsFirst : eldersAndServants;
                  return (
                    <div
                      key={item.partId}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-start p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                    >
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200 pt-2">
                        {wbPart?.number || idx + 1}. {wbPart?.title || item.partTitle}
                      </span>
                      <div className="space-y-2">
                        <select
                          value={item.participantId}
                          onChange={(e) => {
                            const found = optionsList.find((p) => p.id === e.target.value);
                            const next = [...editingSchedule.treasuresAssignments];
                            next[idx] = {
                              ...next[idx],
                              participantId: found?.id || '',
                              participantName: found?.name || '',
                            };
                            setEditingSchedule({ ...editingSchedule, treasuresAssignments: next });
                          }}
                          className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        >
                          <option value="">
                            {isReading
                              ? `Selecionar da lista (${optionsList.length})...`
                              : `Selecionar ancião ou servo (${optionsList.length})...`}
                          </option>
                          {isReading ? (
                            <>
                              <optgroup label={`Publicadores (${publishersOnly.length})`}>
                                {publishersOnly.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                                {eldersAndServants.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                                  </option>
                                ))}
                              </optgroup>
                            </>
                          ) : (
                            optionsList.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                              </option>
                            ))
                          )}
                        </select>
                        <input
                          type="text"
                          value={item.participantName}
                          onChange={(e) => {
                            const next = [...editingSchedule.treasuresAssignments];
                            next[idx] = {
                              ...next[idx],
                              participantId: '',
                              participantName: e.target.value,
                            };
                            setEditingSchedule({ ...editingSchedule, treasuresAssignments: next });
                          }}
                          placeholder="Ou digitar nome da pessoa..."
                          className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Ministério */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#9a6715] dark:text-[#e6b35a]">
                  2. Faça Seu Melhor no Ministério
                </h4>
                {editingSchedule.ministryAssignments.map((item, idx) => (
                  <div key={item.partId} className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {workbook.ministryParts[idx]?.number || idx + 4}.{' '}
                        {workbook.ministryParts[idx]?.title || item.partTitle}
                      </span>
                      <select
                        value={item.room}
                        onChange={(e) => {
                          const next = [...editingSchedule.ministryAssignments];
                          next[idx] = {
                            ...next[idx],
                            room: e.target.value as 'Principal' | 'Sala B',
                          };
                          setEditingSchedule({ ...editingSchedule, ministryAssignments: next });
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <option value="Principal">Sala Principal</option>
                        <option value="Sala B">Sala B</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <select
                          value={item.studentId}
                          onChange={(e) => {
                            const found = studentsFirst.find((p) => p.id === e.target.value);
                            const next = [...editingSchedule.ministryAssignments];
                            next[idx] = {
                              ...next[idx],
                              studentId: found?.id || '',
                              studentName: found?.name || '',
                            };
                            setEditingSchedule({ ...editingSchedule, ministryAssignments: next });
                          }}
                          className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        >
                          <option value="">Publicador / Estudante ({studentsFirst.length})...</option>
                          <optgroup label={`Publicadores (${publishersOnly.length})`}>
                            {publishersOnly.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                            {eldersAndServants.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        <input
                          type="text"
                          value={item.studentName}
                          onChange={(e) => {
                            const next = [...editingSchedule.ministryAssignments];
                            next[idx] = {
                              ...next[idx],
                              studentId: '',
                              studentName: e.target.value,
                            };
                            setEditingSchedule({ ...editingSchedule, ministryAssignments: next });
                          }}
                          placeholder="Ou digitar nome da pessoa..."
                          className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <select
                          value={item.assistantId}
                          onChange={(e) => {
                            const found = studentsFirst.find((p) => p.id === e.target.value);
                            const next = [...editingSchedule.ministryAssignments];
                            next[idx] = {
                              ...next[idx],
                              assistantId: found?.id || '',
                              assistantName: found?.name || '',
                            };
                            setEditingSchedule({ ...editingSchedule, ministryAssignments: next });
                          }}
                          className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        >
                          <option value="">Ajudante opcional ({studentsFirst.length})...</option>
                          <optgroup label={`Publicadores (${publishersOnly.length})`}>
                            {publishersOnly.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                            {eldersAndServants.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        <input
                          type="text"
                          value={item.assistantName}
                          onChange={(e) => {
                            const next = [...editingSchedule.ministryAssignments];
                            next[idx] = {
                              ...next[idx],
                              assistantId: '',
                              assistantName: e.target.value,
                            };
                            setEditingSchedule({ ...editingSchedule, ministryAssignments: next });
                          }}
                          placeholder="Ou digitar nome do(a) ajudante..."
                          className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Nossa Vida Cristã e Estudo Bíblico */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#8a2e3b] dark:text-[#e27a89]">
                    3. Nossa Vida Cristã e Estudo Bíblico
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Apenas Anciãos e Servos Ministeriais
                  </span>
                </div>
                {editingSchedule.christianLifeAssignments.map((item, idx) => (
                  <div key={item.partId} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-start p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 pt-2">
                      {workbook.christianLifeParts[idx]?.number || idx + 7}.{' '}
                      {workbook.christianLifeParts[idx]?.title || item.partTitle}
                    </span>
                    <div className="space-y-1.5">
                      <select
                        value={item.participantId}
                        onChange={(e) => {
                          const found = eldersAndServants.find((p) => p.id === e.target.value);
                          const next = [...editingSchedule.christianLifeAssignments];
                          next[idx] = {
                            ...next[idx],
                            participantId: found?.id || '',
                            participantName: found?.name || '',
                          };
                          setEditingSchedule({ ...editingSchedule, christianLifeAssignments: next });
                        }}
                        className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      >
                        <option value="">Selecionar ancião ou servo ({eldersAndServants.length})...</option>
                        {eldersAndServants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={item.participantName}
                        onChange={(e) => {
                          const next = [...editingSchedule.christianLifeAssignments];
                          next[idx] = {
                            ...next[idx],
                            participantId: '',
                            participantName: e.target.value,
                          };
                          setEditingSchedule({ ...editingSchedule, christianLifeAssignments: next });
                        }}
                        placeholder="Ou digitar nome..."
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                  </div>
                ))}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Dirigente do Estudo Bíblico ({eldersOnly.length} anciãos)
                    </label>
                    <select
                      value={editingSchedule.cbsConductorId}
                      onChange={(e) => {
                        const found = eldersOnly.find((p) => p.id === e.target.value);
                        setEditingSchedule({
                          ...editingSchedule,
                          cbsConductorId: found?.id || '',
                          cbsConductorName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar ancião ({eldersOnly.length})...</option>
                      {eldersOnly.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editingSchedule.cbsConductorName}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          cbsConductorId: '',
                          cbsConductorName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Leitor do Estudo Bíblico ({eldersAndServants.length})
                    </label>
                    <select
                      value={editingSchedule.cbsReaderId}
                      onChange={(e) => {
                        const found = eldersAndServants.find((p) => p.id === e.target.value);
                        setEditingSchedule({
                          ...editingSchedule,
                          cbsReaderId: found?.id || '',
                          cbsReaderName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar leitor ({eldersAndServants.length})...</option>
                      {eldersAndServants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatOptionLabel(p, assignedInEditorIds, assignedInEditorNames)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editingSchedule.cbsReaderName}
                      onChange={(e) =>
                        setEditingSchedule({
                          ...editingSchedule,
                          cbsReaderId: '',
                          cbsReaderName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Reunião de Domingo */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0e6ba8] dark:text-[#58b4ec]">
                    Reunião de Domingo (Discurso, A Sentinela e Apoio)
                  </h4>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Digite livremente (ex: RUBEM/VALMIR)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      { key: 'chairman', label: 'Presidente' },
                      { key: 'openingPrayer', label: 'Oração Inicial' },
                      { key: 'speaker', label: 'Orador (Opcional)' },
                      { key: 'talkTheme', label: 'Tema do Discurso (Opcional)' },
                      { key: 'watchtowerConductor', label: 'Dir. A Sentinela' },
                      { key: 'watchtowerReader', label: 'Leitor A Sentinela' },
                      { key: 'attendants', label: 'Indicadores Aud/Ent (Ex: RUBEM/VALMIR)' },
                      { key: 'micHandlers', label: 'Microfone Volante (Ex: ALEX/LAERT)' },
                      { key: 'videoOperator', label: 'Operador Vídeo (Ex: ROBERTO/TAUAN)' },
                      { key: 'audioOperator', label: 'Operador Áudio (Ex: ROBERTO/TAUAN)' },
                      { key: 'zoomAttendant', label: 'Indicador Zoom' },
                      { key: 'closingPrayer', label: 'Oração Final' },
                    ] as { key: SundayFieldKey; label: string }[]
                  ).map((f) => {
                    const sun =
                      editingSchedule.sundayMeeting ||
                      createBlankSundayMeeting(workbook.startDate);
                    return (
                      <div key={f.key}>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          {f.label}
                        </label>
                        <input
                          type="text"
                          value={sun[f.key] || ''}
                          onChange={(e) =>
                            setEditingSchedule({
                              ...editingSchedule,
                              sundayMeeting: { ...sun, [f.key]: e.target.value },
                            })
                          }
                          placeholder={`Digitar ${f.label.toLowerCase()}...`}
                          className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{saving ? 'Publicando...' : 'Publicar Escala, Gravar Histórico e Notificar'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer disabled:opacity-60"
              >
                Salvar Rascunho
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Single-Part Assign Modal on Escala Cards */}
      {isElder && quickAssign && workbook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="escala-quick-assign-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {quickAssign.kind === 'meetingDates'
                    ? 'Datas das reuniões de Quinta e Domingo'
                    : quickAssign.kind === 'salaBNote'
                    ? 'Coluna Sala B na folha do Ministério'
                    : quickAssign.kind === 'sundayField'
                    ? 'Escolha da lista ou digite livremente (ex: RUBEM/VALMIR)'
                    : quickAssign.kind === 'chairman' || quickAssign.kind === 'cbsConductor'
                    ? 'Anciãos (ou digite o nome)'
                    : quickAssign.kind === 'ministry' ||
                      ((quickAssign.kind === 'treasures' || quickAssign.kind === 'christianLife') &&
                        !quickAssign.onlyEldersAndServants)
                    ? 'Publicadores, Anciãos ou Servos (ou digite o nome)'
                    : 'Anciãos e Servos Ministeriais (ou digite o nome)'}
                </p>
                <h3
                  id="escala-quick-assign-title"
                  className="text-lg font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  {quickAssign.kind === 'meetingDates'
                    ? 'Datas da Semana (Quinta e Domingo)'
                    : quickAssign.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQuickAssign(null)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickAssign} className="p-6 overflow-y-auto space-y-4">
              {activeParticipants.length < 13 &&
                onSyncOfficialRoster &&
                quickAssign.kind !== 'meetingDates' &&
                quickAssign.kind !== 'salaBNote' && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs">
                      <span className="text-amber-950 dark:text-amber-100 font-medium">
                        Lista de 101 irmãos não carregada.
                      </span>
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
                        className="min-h-[36px] px-3 rounded-lg bg-[#0e6ba8] text-white font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {syncingRoster ? 'Carregando...' : 'Carregar 101'}
                      </button>
                  </div>
                )}

              {quickAssign.kind !== 'meetingDates' && quickAssign.kind !== 'salaBNote' && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#0e6ba8] dark:text-[#58b4ec]" />
                    Ordem:
                  </span>
                  <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setSortByRotation(true)}
                      className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        sortByRotation
                          ? 'bg-[#0e6ba8] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Rodízio
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortByRotation(false)}
                      className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        !sortByRotation
                          ? 'bg-[#0e6ba8] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      A–Z
                    </button>
                  </div>
                </div>
              )}

              {quickAssign.kind === 'meetingDates' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                      Data da Reunião de Quinta-feira
                    </label>
                    <input
                      type="date"
                      value={quickAssign.thursdayDate}
                      onChange={(e) =>
                        setQuickAssign({ ...quickAssign, thursdayDate: e.target.value })
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                      Data da Reunião de Domingo
                    </label>
                    <input
                      type="date"
                      value={quickAssign.sundayDate}
                      onChange={(e) =>
                        setQuickAssign({ ...quickAssign, sundayDate: e.target.value })
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
              ) : quickAssign.kind === 'salaBNote' ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={quickAssign.value}
                    onChange={(e) =>
                      setQuickAssign({ ...quickAssign, value: e.target.value })
                    }
                    placeholder="Ex: SEM SALA B ou VISITA SUPERINTENDENTE DE CIRCUITO"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    {[
                      'SEM SALA B',
                      'VISITA SUPERINTENDENTE DE CIRCUITO',
                      'ASSEMBLEIA DE CIRCUITO',
                      'CONGRESSO REGIONAL',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setQuickAssign({ ...quickAssign, value: preset })}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              ) : quickAssign.kind === 'sundayField' ? (
                (() => {
                  const sunTarget = quickAssign;
                  const groups = sunTarget.onlyElders
                    ? [{ group: `Anciãos (${eldersOnly.length})`, items: eldersOnly }]
                    : sunTarget.onlyEldersAndServants
                    ? [{ group: `Anciãos e Servos (${eldersAndServants.length})`, items: eldersAndServants }]
                    : [
                        { group: `Anciãos e Servos (${eldersAndServants.length})`, items: eldersAndServants },
                        { group: `Publicadores (${publishersOnly.length})`, items: publishersOnly },
                      ];
                  const filterQuery = quickSearch.trim().toLowerCase();
                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          Nome ou texto da designação
                        </label>
                        {sunTarget.value && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickSearch('');
                              setQuickAssign({ ...sunTarget, value: '' });
                            }}
                            className="text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={sunTarget.value}
                        onChange={(e) => {
                          setQuickSearch(e.target.value);
                          setQuickAssign({ ...sunTarget, value: e.target.value });
                        }}
                        placeholder={
                          sunTarget.allowPairJoin
                            ? 'Digite (ex: RUBEM/VALMIR) ou toque nos nomes abaixo...'
                            : 'Digite livremente ou busque na lista abaixo...'
                        }
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                      {sunTarget.fieldKey !== 'talkTheme' && (
                        <>
                          <input
                            type="text"
                            value={quickSearch}
                            onChange={(e) => setQuickSearch(e.target.value)}
                            placeholder="Filtrar lista de irmãos..."
                            className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                          />
                          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                            {groups.map(({ group, items }) => {
                              const filtered = filterQuery
                                ? items.filter((p) => p.name.toLowerCase().includes(filterQuery))
                                : items;
                              if (filtered.length === 0) return null;
                              return (
                                <div key={group}>
                                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                                    {group}
                                  </div>
                                  {filtered.map((p) => {
                                    const inWeek = isParticipantInWeek(
                                      p,
                                      assignedInDisplayIds,
                                      assignedInDisplayNames
                                    );
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                          setQuickSearch('');
                                          if (sunTarget.allowPairJoin && sunTarget.value.trim()) {
                                            const parts = sunTarget.value.split('/').map((s) => s.trim());
                                            if (parts.length < 2 && !parts.includes(p.name)) {
                                              setQuickAssign({
                                                ...sunTarget,
                                                value: `${sunTarget.value.trim()}/${p.name}`,
                                              });
                                              return;
                                            }
                                          }
                                          setQuickAssign({ ...sunTarget, value: p.name });
                                        }}
                                        className="w-full min-h-[46px] px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
                                      >
                                        <span className="font-medium">{p.name}</span>
                                        <span className="text-right shrink-0">
                                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                                            {CATEGORY_LABELS[p.category]} · {formatRotationMeta(p)}
                                          </span>
                                          {inWeek && (
                                            <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                              Já nesta semana
                                            </span>
                                          )}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()
              ) : quickAssign.kind === 'ministry' ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        Titular / Estudante
                      </label>
                      {quickAssign.studentName && (
                        <span className="text-xs font-semibold text-[#0e6ba8] dark:text-[#64b5e8]">
                          Selecionado: {quickAssign.studentName}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={quickAssign.studentName}
                      onChange={(e) => {
                        setQuickSearch(e.target.value);
                        setQuickAssign({
                          ...quickAssign,
                          studentId: '',
                          studentName: e.target.value,
                        });
                      }}
                      placeholder="Buscar na lista ou digitar nome..."
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                      {[
                        { group: `Publicadores (${publishersOnly.length})`, items: publishersOnly },
                        { group: `Anciãos e Servos (${eldersAndServants.length})`, items: eldersAndServants },
                      ].map(({ group, items }) => {
                        const q = quickSearch.trim().toLowerCase();
                        const filtered = q
                          ? items.filter((p) => p.name.toLowerCase().includes(q))
                          : items;
                        if (filtered.length === 0) return null;
                        return (
                          <div key={group}>
                            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                              {group}
                            </div>
                            {filtered.map((p) => {
                              const selected =
                                quickAssign.studentId === p.id ||
                                quickAssign.studentName.toLowerCase() === p.name.toLowerCase();
                              const inWeek = isParticipantInWeek(
                                p,
                                assignedInDisplayIds,
                                assignedInDisplayNames
                              );
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setQuickSearch('');
                                    setQuickAssign({
                                      ...quickAssign,
                                      studentId: p.id,
                                      studentName: p.name,
                                    });
                                  }}
                                  className={`w-full min-h-[46px] px-3 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[#0e6ba8]/15 text-[#0e6ba8] dark:text-[#7ec6f2] font-semibold'
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <span>{p.name}</span>
                                  <span className="text-right shrink-0">
                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal font-mono-num">
                                      {CATEGORY_LABELS[p.category]} · {formatRotationMeta(p)}
                                    </span>
                                    {inWeek && (
                                      <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                        Já nesta semana
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        Ajudante (opcional)
                      </label>
                      {quickAssign.assistantName && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuickAssign({
                              ...quickAssign,
                              assistantId: '',
                              assistantName: '',
                            })
                          }
                          className="text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Limpar ajudante
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={quickAssign.assistantName}
                      onChange={(e) => {
                        setQuickAssistantSearch(e.target.value);
                        setQuickAssign({
                          ...quickAssign,
                          assistantId: '',
                          assistantName: e.target.value,
                        });
                      }}
                      placeholder="Buscar ajudante ou digitar nome..."
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                      {[
                        { group: `Publicadores (${publishersOnly.length})`, items: publishersOnly },
                        { group: `Anciãos e Servos (${eldersAndServants.length})`, items: eldersAndServants },
                      ].map(({ group, items }) => {
                        const q = quickAssistantSearch.trim().toLowerCase();
                        const filtered = q
                          ? items.filter((p) => p.name.toLowerCase().includes(q))
                          : items;
                        if (filtered.length === 0) return null;
                        return (
                          <div key={group}>
                            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                              {group}
                            </div>
                            {filtered.map((p) => {
                              const selected =
                                quickAssign.assistantId === p.id ||
                                quickAssign.assistantName.toLowerCase() === p.name.toLowerCase();
                              const inWeek = isParticipantInWeek(
                                p,
                                assignedInDisplayIds,
                                assignedInDisplayNames
                              );
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setQuickAssistantSearch('');
                                    setQuickAssign({
                                      ...quickAssign,
                                      assistantId: p.id,
                                      assistantName: p.name,
                                    });
                                  }}
                                  className={`w-full min-h-[46px] px-3 py-2 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-[#0e6ba8]/15 text-[#0e6ba8] dark:text-[#7ec6f2] font-semibold'
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <span>{p.name}</span>
                                  <span className="text-right shrink-0">
                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal font-mono-num">
                                      {CATEGORY_LABELS[p.category]} · {formatRotationMeta(p)}
                                    </span>
                                    {inWeek && (
                                      <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                        Já nesta semana
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
                      Sala
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['Principal', 'Sala B'] as const).map((roomOpt) => (
                        <button
                          key={roomOpt}
                          type="button"
                          onClick={() => setQuickAssign({ ...quickAssign, room: roomOpt })}
                          className={`min-h-[44px] rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                            quickAssign.room === roomOpt
                              ? 'bg-[#0e6ba8] text-white border-[#0e6ba8]'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {roomOpt === 'Principal' ? 'Sala Principal' : 'Sala B'}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                (() => {
                  const target = quickAssign;
                  const isEldersOnly =
                    target.kind === 'chairman' || target.kind === 'cbsConductor';
                  const isRestrictedEldersServants =
                    isEldersOnly ||
                    target.kind === 'openingPrayer' ||
                    target.kind === 'closingPrayer' ||
                    target.kind === 'cbsReader' ||
                    ((target.kind === 'treasures' || target.kind === 'christianLife') &&
                      target.onlyEldersAndServants);

                  const groups = isEldersOnly
                    ? [{ group: `Anciãos (${eldersOnly.length})`, items: eldersOnly }]
                    : isRestrictedEldersServants
                    ? [{ group: `Anciãos e Servos Ministeriais (${eldersAndServants.length})`, items: eldersAndServants }]
                    : [
                        { group: `Publicadores (${publishersOnly.length})`, items: publishersOnly },
                        { group: `Anciãos e Servos (${eldersAndServants.length})`, items: eldersAndServants },
                      ];

                  const filterQuery = quickSearch.trim().toLowerCase();

                  return (
                    <div className="space-y-3">
                      {target.selectedName && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-[#0e6ba8]/10 border border-[#0e6ba8]/25 flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#0e6ba8] dark:text-[#7ec6f2]">
                            Designado(a): {target.selectedName}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickSearch('');
                              setQuickAssign({ ...target, selectedId: '', selectedName: '' });
                            }}
                            className="text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Limpar
                          </button>
                        </div>
                      )}

                      <input
                        type="text"
                        value={target.selectedName}
                        onChange={(e) => {
                          setQuickSearch(e.target.value);
                          setQuickAssign({
                            ...target,
                            selectedId: '',
                            selectedName: e.target.value,
                          });
                        }}
                        placeholder="Buscar na lista ou digitar o nome..."
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                      />

                      <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                        {groups.map(({ group, items }) => {
                          const filtered = filterQuery
                            ? items.filter((p) => p.name.toLowerCase().includes(filterQuery))
                            : items;
                          if (filtered.length === 0) return null;
                          return (
                            <div key={group}>
                              <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                                {group}
                              </div>
                              {filtered.map((p) => {
                                const isSel =
                                  target.selectedId === p.id ||
                                  target.selectedName.toLowerCase() === p.name.toLowerCase();
                                const inWeek = isParticipantInWeek(
                                  p,
                                  assignedInDisplayIds,
                                  assignedInDisplayNames
                                );
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                      setQuickSearch('');
                                      setQuickAssign({
                                        ...target,
                                        selectedId: p.id,
                                        selectedName: p.name,
                                      });
                                    }}
                                    className={`w-full min-h-[48px] px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isSel
                                        ? 'bg-[#0e6ba8]/15 text-[#0e6ba8] dark:text-[#7ec6f2] font-semibold'
                                        : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    <span>{p.name}</span>
                                    <span className="text-right shrink-0">
                                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-normal font-mono-num">
                                        {CATEGORY_LABELS[p.category]} · {formatRotationMeta(p)}
                                      </span>
                                      {inWeek && (
                                        <span className="block text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                          Já nesta semana
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {savingQuick ? 'Salvando...' : 'Salvar'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickAssign(null)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-app Delete Confirmation Modal */}
      {isElder && deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3
              id="confirm-delete-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {deleteConfirm.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {deleteConfirm.description}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteConfirm.onConfirm();
                    setDeleteConfirm(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="flex-1 min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deleting ? 'Removendo...' : 'Confirmar Exclusão'}</span>
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteConfirm(null)}
                className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulletin Board PDF Preview & Download Modal */}
      {pdfModalOpen && workbook && (() => {
        const availableEntries =
          pdfScope === 'all' && weeks.length > 0
            ? weeks
                .filter((w) => isElder || schedules.some((s) => s.weekId === w.weekId && s.status === 'publicada'))
                .map((w) => ({
                  workbook: w,
                  schedule: schedules.find((s) => s.weekId === w.weekId) || (w.weekId === workbook.weekId ? schedule : undefined),
                }))
            : [{ workbook, schedule }];

        const rowColors: Record<BulletinRowKind, string> = {
          white: 'bg-white text-slate-900',
          green: 'bg-[#6fa33c] text-slate-950',
          amber: 'bg-[#fef3c7] text-slate-950',
          song: 'bg-[#fde8dd] text-slate-950',
          red: 'bg-[#f24e4e] text-slate-950',
          bluegray: 'bg-[#e5eaf2] text-slate-950',
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-modal-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
          >
            <div className="w-full sm:max-w-5xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Congregação José dos Reis · Impressão A4
                  </p>
                  <h3
                    id="pdf-modal-title"
                    className="text-lg font-bold text-slate-900 dark:text-white"
                  >
                    PDF para o Quadro de Anúncios
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(false)}
                  aria-label="Fechar visualização do PDF"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'official_board', label: 'Quadro Oficial (Padrão Nº 32078)' },
                      { id: 'thursday_sunday', label: 'Quinta + Domingo (Colorido)' },
                      { id: 'ministry_sheet', label: 'Faça Seu Melhor no Ministério' },
                      { id: 'thursday_full', label: 'Quinta Completo' },
                    ] as { id: BulletinPdfMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPdfMode(m.id);
                        setPdfStatusMsg(null);
                      }}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        pdfMode === m.id
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfScope('current')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      pdfScope === 'current'
                        ? 'bg-[#0e6ba8] text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Semana Atual ({formatShortDate(workbook.startDate)})
                  </button>
                  {weeks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPdfScope('all')}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        pdfScope === 'all'
                          ? 'bg-[#0e6ba8] text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Todas as Semanas ({weeks.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-slate-100/80 dark:bg-slate-950/60">
                {pdfMode === 'official_board' ? (
                  <div className="space-y-6">
                    {availableEntries.map((entry, idx) => {
                      const data = buildOfficialBoardData(entry.workbook, entry.schedule, uid);
                      return (
                        <div
                          key={entry.workbook.weekId}
                          className="max-w-4xl mx-auto bg-white p-5 sm:p-7 shadow-sm border border-slate-300 text-slate-900 space-y-5 overflow-x-auto"
                        >
                          <div className="text-center space-y-1">
                            <p className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900">
                              {data.congregationHeader}
                            </p>
                            <p className="text-xs sm:text-sm font-bold text-[#0f766e]">
                              {data.subtitle}
                            </p>
                          </div>

                          {[
                            {
                              heading: 'REUNIÃO VIDA E MINISTÉRIO CRISTÃO (MEIO DE SEMANA)',
                              sections: data.midweekSections,
                            },
                            {
                              heading:
                                'REUNIÃO DE FIM DE SEMANA (DISCURSO PÚBLICO E ESTUDO DE A SENTINELA)',
                              sections: data.weekendSections,
                            },
                          ].map((block) => (
                            <div key={block.heading} className="space-y-1.5">
                              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                                {block.heading}
                              </h4>
                              <table className="w-full border-collapse text-xs text-slate-800">
                                <thead>
                                  <tr className="bg-[#0f766e] text-white">
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-left font-bold w-[52%]">
                                      Parte
                                    </th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-left font-bold w-[25%]">
                                      Designado
                                    </th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-left font-bold w-[23%]">
                                      Ajudante
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.sections.map((sec) => (
                                    <React.Fragment key={sec.title}>
                                      <tr className="bg-[#ccebe6]">
                                        <td
                                          colSpan={3}
                                          className="border border-slate-300 px-2.5 py-1 font-extrabold text-[#115e59]"
                                        >
                                          {sec.title}
                                        </td>
                                      </tr>
                                      {sec.rows.map((row, rIdx) => (
                                        <tr key={`${sec.title}-${rIdx}`} className="bg-white">
                                          {row.italic ? (
                                            <td
                                              colSpan={3}
                                              className="border border-slate-300 px-2.5 py-1.5 italic text-slate-700"
                                            >
                                              {row.part}
                                            </td>
                                          ) : (
                                            <>
                                              <td className="border border-slate-300 px-2.5 py-1.5">
                                                {row.part}
                                              </td>
                                              <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-slate-900">
                                                {row.assignee}
                                              </td>
                                              <td className="border border-slate-300 px-2.5 py-1.5 font-medium text-slate-900">
                                                {row.helper}
                                              </td>
                                            </>
                                          )}
                                        </tr>
                                      ))}
                                    </React.Fragment>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}

                          <p className="text-center text-[11px] text-slate-500 pt-1">
                            Congregação José dos Reis — Designações {data.footerRange} — pág.{' '}
                            {idx + 1} de {availableEntries.length}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : pdfMode === 'ministry_sheet' ? (
                  <div className="max-w-3xl mx-auto bg-white p-3 sm:p-4 shadow-sm border border-slate-300 space-y-3 overflow-x-auto text-slate-950">
                    <div className="border-2 border-slate-900 text-center">
                      <div className="py-1.5 px-3 font-extrabold text-sm border-b-2 border-slate-900">
                        DESIGNAÇÕES - FAÇA SEU MELHOR NO MINISTÉRIO
                      </div>
                      <div className="py-1 px-3 font-bold text-xs sm:text-sm">
                        {formatMonthYearUpper(availableEntries[0]?.workbook.startDate) || 'CONGREGAÇÃO JOSÉ DOS REIS'}
                      </div>
                    </div>

                    {availableEntries.map((entry) => {
                      const block = buildMinistrySheetBlock(entry.workbook, entry.schedule, uid);
                      return (
                        <table key={block.weekId} className="w-full border-collapse text-xs text-slate-950">
                          <thead>
                            <tr>
                              <th
                                colSpan={4}
                                className="border-2 border-slate-900 bg-white py-1 px-2 text-center font-extrabold text-sm"
                              >
                                {block.dateShort}
                              </th>
                            </tr>
                            <tr className="bg-[#a4bdd9]">
                              <th className="border-2 border-slate-900 px-2 py-1 text-center font-bold w-16">
                                Data
                              </th>
                              <th className="border-2 border-slate-900 px-2 py-1 text-center font-bold">
                                Designação
                              </th>
                              <th className="border-2 border-slate-900 px-2 py-1 text-center font-bold">
                                Salão Principal
                              </th>
                              <th className="border-2 border-slate-900 px-2 py-1 text-center font-bold w-36">
                                Sala B
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((r, rIdx) => (
                              <tr key={`${block.weekId}-${rIdx}`}>
                                <td className="border-2 border-slate-900 px-2 py-1 text-center font-bold">
                                  {r.dateShort}
                                </td>
                                <td
                                  className={`border-2 border-slate-900 px-2 py-1 ${
                                    r.isAssistant ? 'font-bold' : ''
                                  }`}
                                >
                                  {r.designation}
                                </td>
                                <td className="border-2 border-slate-900 px-2 py-1">
                                  {r.mainHall}
                                </td>
                                {block.mergedSalaBNote ? (
                                  rIdx === 0 ? (
                                    <td
                                      rowSpan={block.rows.length}
                                      className="border-2 border-slate-900 px-2 py-2 text-center font-extrabold align-middle"
                                    >
                                      {block.mergedSalaBNote}
                                    </td>
                                  ) : null
                                ) : (
                                  <td className="border-2 border-slate-900 px-2 py-1">
                                    {r.salaB}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {availableEntries.map((entry) => {
                      const thursRows = buildThursdayRows(
                        entry.workbook,
                        entry.schedule,
                        pdfMode === 'thursday_full',
                        uid
                      );
                      const sunRows = buildSundayRows(entry.workbook, entry.schedule);
                      const thursDateFmt = formatShortDate(
                        getEffectiveThursdayIso(entry.workbook, entry.schedule)
                      );
                      const sunDateFmt = formatShortDate(
                        getEffectiveSundayIso(entry.workbook, entry.schedule)
                      );

                      return (
                        <div key={entry.workbook.weekId} className="space-y-2">
                          <div className="text-center">
                            <p className="text-sm font-bold tracking-wide text-slate-900 dark:text-white">
                              CONGREGAÇÃO JOSÉ DOS REIS · {entry.workbook.weekLabel}
                            </p>
                          </div>
                          <div
                            className={`grid gap-4 ${
                              pdfMode === 'thursday_sunday'
                                ? 'grid-cols-1 lg:grid-cols-2'
                                : 'grid-cols-1 max-w-xl mx-auto'
                            }`}
                          >
                            {/* Quinta-feira */}
                            <div className="bg-white p-2 shadow-sm border border-slate-300 overflow-x-auto">
                              <table className="w-full border-collapse text-xs sm:text-sm text-slate-950">
                                <thead>
                                  <tr>
                                    <th
                                      colSpan={2}
                                      className="border-2 border-slate-900 bg-white px-3 py-2 text-center font-extrabold text-base text-slate-950"
                                    >
                                      {thursDateFmt}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {thursRows.map((row, rIdx) =>
                                    row.merged ? (
                                      <tr key={`t-${entry.workbook.weekId}-${rIdx}`}>
                                        <td
                                          colSpan={2}
                                          className={`border-2 border-slate-900 px-3 py-1.5 text-center font-extrabold tracking-wide ${rowColors[row.kind]}`}
                                        >
                                          {row.label}
                                        </td>
                                      </tr>
                                    ) : (
                                      <tr key={`t-${entry.workbook.weekId}-${rIdx}`}>
                                        <td
                                          className={`border-2 border-slate-900 px-2.5 py-1.5 font-bold w-[40%] ${rowColors[row.kind]}`}
                                        >
                                          {row.label}
                                        </td>
                                        <td
                                          className={`border-2 border-slate-900 px-2.5 py-1.5 text-center font-extrabold ${rowColors[row.kind]}`}
                                        >
                                          {row.value}
                                        </td>
                                      </tr>
                                    )
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {/* Domingo */}
                            {pdfMode === 'thursday_sunday' && (
                              <div className="bg-white p-2 shadow-sm border border-slate-300 overflow-x-auto">
                                <table className="w-full border-collapse text-xs sm:text-sm text-slate-950">
                                  <thead>
                                    <tr>
                                      <th
                                        colSpan={2}
                                        className="border-2 border-slate-900 bg-white px-3 py-2 text-center font-extrabold text-base text-slate-950"
                                      >
                                        {sunDateFmt}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {sunRows.map((row, rIdx) => (
                                      <tr key={`s-${entry.workbook.weekId}-${rIdx}`}>
                                        <td
                                          className={`border-2 border-slate-900 px-2.5 py-1.5 font-bold w-[42%] ${rowColors[row.kind]}`}
                                        >
                                          {row.label}
                                        </td>
                                        <td
                                          className={`border-2 border-slate-900 px-2.5 py-1.5 text-center font-extrabold ${rowColors[row.kind]}`}
                                        >
                                          {row.value}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(pdfDownloadedName || pdfStatusMsg) && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-sm font-medium flex items-center justify-center gap-2">
                    <Check className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {pdfStatusMsg ||
                        `PDF baixado (${pdfDownloadedName}). Pronto para imprimir e colar no quadro!`}
                    </span>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const name = generateBulletinBoardPdf(availableEntries, {
                      mode: pdfMode,
                      uid,
                    });
                    if (name) {
                      setPdfDownloadedName(name);
                      setPdfStatusMsg(null);
                    }
                  }}
                  className="flex-1 min-w-[180px] min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>Baixar PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareBulletinBoardPdf(availableEntries, {
                      mode: pdfMode,
                      uid,
                    });
                    if (res.status === 'shared') {
                      setPdfStatusMsg(`PDF (${res.fileName}) compartilhado!`);
                    } else if (res.status === 'downloaded') {
                      setPdfDownloadedName(res.fileName);
                      setPdfStatusMsg(
                        `PDF baixado (${res.fileName}) — envie o arquivo diretamente no grupo do WhatsApp!`
                      );
                    }
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Enviar p/ WhatsApp (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const name = printBulletinBoardPdf(availableEntries, {
                      mode: pdfMode,
                      uid,
                    });
                    if (name) {
                      setPdfStatusMsg(`Janela de impressão aberta para ${name}.`);
                    }
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(false)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Individual WhatsApp Notification Modal (Elder-only) */}
      {isElder && whatsAppModal && workbook && (() => {
        const activeRec = whatsAppModal.recipients[whatsAppModal.activeIdx];
        if (!activeRec) return null;
        const waUrl = buildAssignmentWhatsAppUrl(whatsAppModal.phone, whatsAppModal.message);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="whatsapp-individual-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
          >
            <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Lembrete Individual via WhatsApp
                  </p>
                  <h3
                    id="whatsapp-individual-title"
                    className="text-lg font-bold text-slate-900 dark:text-white mt-0.5"
                  >
                    Avisar {activeRec.participantName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setWhatsAppModal(null)}
                  aria-label="Fechar"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                {whatsAppModal.recipients.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {whatsAppModal.recipients.map((rec, idx) => (
                      <button
                        key={`${rec.label}-${rec.participantName}-${idx}`}
                        type="button"
                        onClick={() => selectWhatsAppRecipientIdx(idx)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          whatsAppModal.activeIdx === idx
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {rec.label}: {rec.participantName}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="wa-phone-input"
                      className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100"
                    >
                      WhatsApp do Irmão (com DDD)
                    </label>
                    {whatsAppModal.loadingPhone && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Buscando número salvo...
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      id="wa-phone-input"
                      type="tel"
                      maxLength={40}
                      value={whatsAppModal.phone}
                      onChange={(e) =>
                        setWhatsAppModal((prev) =>
                          prev ? { ...prev, phone: e.target.value } : prev
                        )
                      }
                      placeholder="(11) 99999-9999"
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
                    />
                    {activeRec.participantId && (
                      <button
                        type="button"
                        disabled={whatsAppModal.savingPhone}
                        onClick={async () => {
                          const targetPid = activeRec.participantId;
                          const phoneToSave = whatsAppModal.phone.trim();
                          setWhatsAppModal((prev) =>
                            prev ? { ...prev, savingPhone: true } : prev
                          );
                          try {
                            await onSaveParticipantPhone(targetPid, phoneToSave);
                          } finally {
                            setWhatsAppModal((prev) =>
                              prev ? { ...prev, savingPhone: false } : prev
                            );
                          }
                        }}
                        className="min-h-[46px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        <span>{whatsAppModal.savingPhone ? 'Salvando...' : 'Salvar Número'}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    O número salvo fica restrito apenas aos anciãos da congregação.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="wa-message-input"
                    className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    Mensagem Personalizada
                  </label>
                  <textarea
                    id="wa-message-input"
                    rows={6}
                    value={whatsAppModal.message}
                    onChange={(e) =>
                      setWhatsAppModal((prev) =>
                        prev ? { ...prev, message: e.target.value } : prev
                      )
                    }
                    className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white leading-relaxed"
                  />
                </div>

                {!waUrl && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                    Informe um número válido com DDD (mínimo 10 dígitos) para habilitar o envio direto pelo WhatsApp.
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5">
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Abrir no WhatsApp</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-sm flex items-center justify-center gap-2 opacity-70 cursor-not-allowed"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Abrir no WhatsApp</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWhatsAppModal(null)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* S-89 Assignment Slips Preview & Batch/Single PDF Modal (Elder-only) */}
      {isElder && slipsModalOpen && workbook && displaySchedule && (() => {
        const slips = extractWeekAssignmentSlips(workbook, displaySchedule, uid, false);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="s89-modal-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
          >
            <div className="w-full sm:max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Formulário S-89 · Designação para a Reunião Nossa Vida e Ministério Cristão
                  </p>
                  <h3
                    id="s89-modal-title"
                    className="text-lg font-bold text-slate-900 dark:text-white"
                  >
                    Bilhetes S-89 · {workbook.weekLabel}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSlipsModalOpen(false)}
                  aria-label="Fechar bilhetes S-89"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-4 bg-slate-50/80 dark:bg-slate-950/50">
                {slips.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-600 dark:text-slate-300">
                    Nenhuma designação de estudante (Leitura da Bíblia ou Ministério) foi preenchida ainda nesta semana.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {slips.map((slip) => (
                      <div
                        key={slip.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 p-4 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                              Designação S-89
                            </span>
                            <span className="text-xs font-mono-num font-semibold text-[#0e6ba8] dark:text-[#64b5e8] shrink-0">
                              {slip.dateFormatted}
                            </span>
                          </div>
                          <p className="text-sm text-slate-800 dark:text-slate-100">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">Nome: </span>
                            <span className="font-bold">{slip.name}</span>
                          </p>
                          {slip.assistant && (
                            <p className="text-xs text-slate-700 dark:text-slate-200">
                              <span className="font-semibold text-slate-500 dark:text-slate-400">Ajudante: </span>
                              {slip.assistant}
                            </p>
                          )}
                          <p className="text-xs text-slate-700 dark:text-slate-200">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">Designação: </span>
                            {slip.partNumberAndTitle}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Local: {slip.room === 'Sala B' ? 'Sala B' : 'Salão Principal'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const name = generateAssignmentSlipsPdf([slip]);
                            if (name) setSlipsDownloadedName(name);
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Baixar Bilhete Individual (.pdf)</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {slipsDownloadedName && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-sm font-medium flex items-center justify-center gap-2">
                    <Check className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>PDF gerado ({slipsDownloadedName}). Pronto para imprimir ou enviar ao estudante!</span>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={slips.length === 0}
                  onClick={() => {
                    const name = generateAssignmentSlipsPdf(slips);
                    if (name) setSlipsDownloadedName(name);
                  }}
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileDown className="w-5 h-5" />
                  <span>Baixar Todos em A4 (4 por folha)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlipsModalOpen(false)}
                  className="min-h-[48px] px-6 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

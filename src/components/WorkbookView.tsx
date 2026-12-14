import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Copy,
  Edit3,
  Music,
  NotebookPen,
  Plus,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Participant,
  UserNote,
  WeekSchedule,
  WeekWorkbook,
  WorkbookPart,
} from '../types';
import {
  CATEGORY_LABELS,
  countScheduleFilled,
  createBlankWorkbook,
  formatRotationMeta,
  formatWeekLabelFromDate,
  getAssignedIdsInSchedule,
  getAssignedNamesInSchedule,
  getNextAvailableWeekStartDate,
  sortParticipantsForRotation,
  syncScheduleWithWorkbook,
} from '../utils/workbookTemplates';

interface WorkbookViewProps {
  isElder: boolean;
  uid: string;
  weeks: WeekWorkbook[];
  selectedWeekIndex: number;
  onSelectWeekIndex: (idx: number) => void;
  workbook?: WeekWorkbook;
  schedule?: WeekSchedule;
  participants: Participant[];
  notesMap: Record<string, UserNote>;
  activeNoteTarget: { partId: string; partTitle: string } | null;
  onSetActiveNoteTarget: (target: { partId: string; partTitle: string } | null) => void;
  onSaveNote: (payload: {
    weekId: string;
    partKey: string;
    partTitle: string;
    content: string;
    scriptures: string;
  }) => Promise<void>;
  onSaveWorkbook: (
    workbook: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onSaveSchedule: (
    schedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>,
    publishNow: boolean,
    isNew: boolean
  ) => Promise<void>;
  onDuplicateNextWeek?: (workbook: WeekWorkbook) => Promise<void>;
  onDeleteWeek?: (weekId: string) => Promise<void>;
  onSyncOfficialRoster?: () => Promise<void>;
  triggerCreateBlank?: boolean;
  onConsumeCreateBlank?: () => void;
}

export const WorkbookView: React.FC<WorkbookViewProps> = ({
  isElder,
  uid,
  weeks,
  selectedWeekIndex,
  onSelectWeekIndex,
  workbook,
  schedule,
  participants,
  notesMap,
  activeNoteTarget,
  onSetActiveNoteTarget,
  onSaveNote,
  onSaveWorkbook,
  onSaveSchedule,
  onDuplicateNextWeek,
  onDeleteWeek,
  onSyncOfficialRoster,
  triggerCreateBlank,
  onConsumeCreateBlank,
}) => {
  const [noteContent, setNoteContent] = useState('');
  const [noteScriptures, setNoteScriptures] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [editingDraft, setEditingDraft] = useState<Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> | null>(null);
  const [isNewWeekMode, setIsNewWeekMode] = useState(false);
  const [savingWorkbook, setSavingWorkbook] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [duplicating, setDuplicating] = useState(false);
  const [syncingRoster, setSyncingRoster] = useState(false);
  const [confirmDeleteWeekId, setConfirmDeleteWeekId] = useState<string | null>(null);
  const [deletingWeek, setDeletingWeek] = useState(false);

  // Quick inline participant assignment state directly on Apostila parts
  const [assignTarget, setAssignTarget] = useState<{
    section: 'opening' | 'treasures' | 'ministry' | 'christianLife' | 'cbs' | 'closing';
    index: number;
    partTitle: string;
    allowCustomName: boolean;
    onlyEldersAndServants: boolean;
    primaryId: string;
    primaryName: string;
    secondaryId: string;
    secondaryName: string;
    room: 'Principal' | 'Sala B';
  } | null>(null);
  const [savingAssign, setSavingAssign] = useState(false);
  const [inlineTitleEdit, setInlineTitleEdit] = useState<{
    section: 'treasures' | 'ministry' | 'christianLife';
    index: number;
    title: string;
    reference: string;
  } | null>(null);
  const [savingTitle, setSavingTitle] = useState(false);
  const [inlineCbsEdit, setInlineCbsEdit] = useState<{
    publication: string;
    lesson: string;
    paragraphs: string;
    conductorId: string;
    conductorName: string;
    readerId: string;
    readerName: string;
  } | null>(null);
  const [savingCbs, setSavingCbs] = useState(false);

  const fillStats = countScheduleFilled(schedule, workbook);

  const [sortByRotation, setSortByRotation] = useState(true);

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
  const servantsOnly = useMemo(
    () => activeParticipants.filter((p) => p.category === 'servo_ministerial'),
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
  const studentsAndOthers = useMemo(
    () => [...publishersOnly, ...eldersAndServants],
    [publishersOnly, eldersAndServants]
  );

  const assignedIds = useMemo(() => getAssignedIdsInSchedule(schedule), [schedule]);
  const assignedNames = useMemo(() => getAssignedNamesInSchedule(schedule), [schedule]);

  const formatAssignOption = (p: Participant, includeCategory = false) => {
    const inWeek =
      assignedIds.has(p.id) || assignedNames.has(p.name.trim().toLowerCase())
        ? ' · Já nesta semana'
        : '';
    const cat = includeCategory ? `${CATEGORY_LABELS[p.category]} · ` : '';
    return `${p.name} (${cat}${formatRotationMeta(p)}${inWeek})`;
  };

  useEffect(() => {
    if (activeNoteTarget && workbook) {
      const key = `${workbook.weekId}__${activeNoteTarget.partId}`;
      const existing = notesMap[key];
      setNoteContent(existing?.content || '');
      setNoteScriptures(existing?.scriptures || '');
    }
  }, [activeNoteTarget, workbook, notesMap]);

  useEffect(() => {
    if (triggerCreateBlank && isElder) {
      openBlankEditor();
      onConsumeCreateBlank?.();
    }
  }, [triggerCreateBlank, isElder]);

  const openBlankEditor = () => {
    const iso = getNextAvailableWeekStartDate(
      weeks.map((w) => w.weekId),
      weeks.map((w) => w.startDate),
      workbook?.startDate
    );
    setEditingDraft(createBlankWorkbook(iso, formatWeekLabelFromDate(iso), uid));
    setIsNewWeekMode(true);
    setEditorError('');
  };

  const openExistingEditor = () => {
    if (!workbook) return;
    setEditingDraft({
      weekId: workbook.weekId,
      weekLabel: workbook.weekLabel,
      startDate: workbook.startDate,
      bibleReading: workbook.bibleReading,
      openingSong: workbook.openingSong,
      transitionSong: workbook.transitionSong,
      closingSong: workbook.closingSong,
      status: workbook.status,
      treasuresParts: workbook.treasuresParts.map((p) => ({ ...p })),
      ministryParts: workbook.ministryParts.map((p) => ({ ...p })),
      christianLifeParts: workbook.christianLifeParts.map((p) => ({ ...p })),
      cbsPublication: workbook.cbsPublication,
      cbsLesson: workbook.cbsLesson,
      cbsParagraphs: workbook.cbsParagraphs,
      updatedBy: uid,
    });
    setIsNewWeekMode(false);
    setEditorError('');
  };

  const handleSaveNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workbook || !activeNoteTarget) return;
    setSavingNote(true);
    try {
      await onSaveNote({
        weekId: workbook.weekId,
        partKey: activeNoteTarget.partId,
        partTitle: activeNoteTarget.partTitle,
        content: noteContent,
        scriptures: noteScriptures,
      });
      onSetActiveNoteTarget(null);
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveWorkbookSubmit = async (publishNow: boolean) => {
    if (!editingDraft) return;
    if (!editingDraft.startDate || editingDraft.startDate.length < 8) {
      setEditorError('Informe a data de início da semana.');
      return;
    }
    const cleanId = editingDraft.startDate.trim();
    const draftToSave: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> = {
      ...editingDraft,
      weekId: cleanId,
      weekLabel: editingDraft.weekLabel.trim() || formatWeekLabelFromDate(cleanId),
      status: publishNow ? 'publicada' : editingDraft.status,
      updatedBy: uid,
    };

    setSavingWorkbook(true);
    setEditorError('');
    try {
      await onSaveWorkbook(draftToSave, isNewWeekMode);
      setEditingDraft(null);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Erro ao salvar Apostila.');
    } finally {
      setSavingWorkbook(false);
    }
  };

  const updatePartField = (
    section: 'treasuresParts' | 'ministryParts' | 'christianLifeParts',
    index: number,
    field: keyof WorkbookPart,
    value: string | number
  ) => {
    if (!editingDraft) return;
    const list = [...editingDraft[section]];
    list[index] = { ...list[index], [field]: value };
    setEditingDraft({ ...editingDraft, [section]: list });
  };

  const addPartRow = (section: 'ministryParts' | 'christianLifeParts') => {
    if (!editingDraft) return;
    const baseNum = section === 'ministryParts' ? 4 : 7;
    const list = [...editingDraft[section]];
    list.push({
      id: `${section}-${Date.now()}`,
      number: String(baseNum + list.length),
      title: '',
      minutes: 5,
      reference: '',
    });
    const renumbered = list.map((p, idx) => ({ ...p, number: String(baseNum + idx) }));
    setEditingDraft({ ...editingDraft, [section]: renumbered });
  };

  const removePartRow = (section: 'ministryParts' | 'christianLifeParts', index: number) => {
    if (!editingDraft) return;
    const baseNum = section === 'ministryParts' ? 4 : 7;
    const list = [...editingDraft[section]];
    if (list.length <= 1) return;
    list.splice(index, 1);
    const renumbered = list.map((p, idx) => ({ ...p, number: String(baseNum + idx) }));
    setEditingDraft({ ...editingDraft, [section]: renumbered });
  };

  const handleRemovePartDirectly = async (
    section: 'ministry' | 'christianLife',
    index: number
  ) => {
    if (!workbook || !isElder) return;
    const field = section === 'ministry' ? 'ministryParts' : 'christianLifeParts';
    const baseNum = section === 'ministry' ? 4 : 7;
    const currentList = [...workbook[field]];
    if (currentList.length <= 1) return;
    currentList.splice(index, 1);
    const renumbered = currentList.map((p, idx) => ({
      ...p,
      number: String(baseNum + idx),
    }));
    await onSaveWorkbook(
      {
        weekId: workbook.weekId,
        weekLabel: workbook.weekLabel,
        startDate: workbook.startDate,
        bibleReading: workbook.bibleReading,
        openingSong: workbook.openingSong,
        transitionSong: workbook.transitionSong,
        closingSong: workbook.closingSong,
        status: workbook.status,
        treasuresParts: workbook.treasuresParts.map((p) => ({ ...p })),
        ministryParts:
          section === 'ministry'
            ? renumbered
            : workbook.ministryParts.map((p) => ({ ...p })),
        christianLifeParts:
          section === 'christianLife'
            ? renumbered
            : workbook.christianLifeParts.map((p) => ({ ...p })),
        cbsPublication: workbook.cbsPublication,
        cbsLesson: workbook.cbsLesson,
        cbsParagraphs: workbook.cbsParagraphs,
        updatedBy: uid,
      },
      false
    );
  };

  const handleSaveInlineTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workbook || !inlineTitleEdit) return;
    setSavingTitle(true);
    try {
      const nextTitle = inlineTitleEdit.title.trim();
      const nextReference = inlineTitleEdit.reference.trim();
      const treasuresParts = workbook.treasuresParts.map((p, idx) =>
        inlineTitleEdit.section === 'treasures' && idx === inlineTitleEdit.index
          ? { ...p, title: nextTitle, reference: nextReference }
          : { ...p }
      );
      const ministryParts = workbook.ministryParts.map((p, idx) =>
        inlineTitleEdit.section === 'ministry' && idx === inlineTitleEdit.index
          ? { ...p, title: nextTitle, reference: nextReference }
          : { ...p }
      );
      const christianLifeParts = workbook.christianLifeParts.map((p, idx) =>
        inlineTitleEdit.section === 'christianLife' && idx === inlineTitleEdit.index
          ? { ...p, title: nextTitle, reference: nextReference }
          : { ...p }
      );
      await onSaveWorkbook(
        {
          weekId: workbook.weekId,
          weekLabel: workbook.weekLabel,
          startDate: workbook.startDate,
          bibleReading: workbook.bibleReading,
          openingSong: workbook.openingSong,
          transitionSong: workbook.transitionSong,
          closingSong: workbook.closingSong,
          status: workbook.status,
          treasuresParts,
          ministryParts,
          christianLifeParts,
          cbsPublication: workbook.cbsPublication,
          cbsLesson: workbook.cbsLesson,
          cbsParagraphs: workbook.cbsParagraphs,
          updatedBy: uid,
        },
        false
      );
      setInlineTitleEdit(null);
    } finally {
      setSavingTitle(false);
    }
  };

  const handleSaveInlineCbs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workbook || !inlineCbsEdit) return;
    setSavingCbs(true);
    try {
      await onSaveWorkbook(
        {
          weekId: workbook.weekId,
          weekLabel: workbook.weekLabel,
          startDate: workbook.startDate,
          bibleReading: workbook.bibleReading,
          openingSong: workbook.openingSong,
          transitionSong: workbook.transitionSong,
          closingSong: workbook.closingSong,
          status: workbook.status,
          treasuresParts: workbook.treasuresParts.map((p) => ({ ...p })),
          ministryParts: workbook.ministryParts.map((p) => ({ ...p })),
          christianLifeParts: workbook.christianLifeParts.map((p) => ({ ...p })),
          cbsPublication: inlineCbsEdit.publication.trim(),
          cbsLesson: inlineCbsEdit.lesson.trim(),
          cbsParagraphs: inlineCbsEdit.paragraphs.trim(),
          updatedBy: uid,
        },
        false
      );

      const nextConductorName = inlineCbsEdit.conductorName.trim();
      const nextReaderName = inlineCbsEdit.readerName.trim();
      const hasScheduleChanges =
        (schedule?.cbsConductorId || '') !== inlineCbsEdit.conductorId ||
        (schedule?.cbsConductorName || '') !== nextConductorName ||
        (schedule?.cbsReaderId || '') !== inlineCbsEdit.readerId ||
        (schedule?.cbsReaderName || '') !== nextReaderName;

      if (hasScheduleChanges) {
        const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
        synced.cbsConductorId = inlineCbsEdit.conductorId;
        synced.cbsConductorName = nextConductorName;
        synced.cbsReaderId = inlineCbsEdit.readerId;
        synced.cbsReaderName = nextReaderName;
        if (!schedule) {
          synced.status = 'publicada';
        }
        await onSaveSchedule(synced, false, !schedule);
      }

      setInlineCbsEdit(null);
    } finally {
      setSavingCbs(false);
    }
  };

  const isBibleReadingPart = (part: WorkbookPart) =>
    part.id === 'tes-3' || part.title.toLowerCase().includes('leitura da bíblia');

  const handleSaveQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workbook || !assignTarget) return;
    setSavingAssign(true);
    try {
      const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
      if (assignTarget.section === 'opening') {
        synced.chairmanId = assignTarget.primaryId;
        synced.chairmanName = assignTarget.primaryName.trim();
        synced.openingPrayerId = assignTarget.secondaryId;
        synced.openingPrayerName = assignTarget.secondaryName.trim();
      } else if (assignTarget.section === 'closing') {
        synced.closingPrayerId = assignTarget.primaryId;
        synced.closingPrayerName = assignTarget.primaryName.trim();
      } else if (assignTarget.section === 'treasures') {
        if (synced.treasuresAssignments[assignTarget.index]) {
          synced.treasuresAssignments[assignTarget.index].participantId = assignTarget.primaryId;
          synced.treasuresAssignments[assignTarget.index].participantName = assignTarget.primaryName.trim();
        }
      } else if (assignTarget.section === 'ministry') {
        if (synced.ministryAssignments[assignTarget.index]) {
          synced.ministryAssignments[assignTarget.index].studentId = assignTarget.primaryId;
          synced.ministryAssignments[assignTarget.index].studentName = assignTarget.primaryName.trim();
          synced.ministryAssignments[assignTarget.index].assistantId = assignTarget.secondaryId;
          synced.ministryAssignments[assignTarget.index].assistantName = assignTarget.secondaryName.trim();
          synced.ministryAssignments[assignTarget.index].room = assignTarget.room;
        }
      } else if (assignTarget.section === 'christianLife') {
        if (synced.christianLifeAssignments[assignTarget.index]) {
          synced.christianLifeAssignments[assignTarget.index].participantId = assignTarget.primaryId;
          synced.christianLifeAssignments[assignTarget.index].participantName = assignTarget.primaryName.trim();
        }
      } else if (assignTarget.section === 'cbs') {
        synced.cbsConductorId = assignTarget.primaryId;
        synced.cbsConductorName = assignTarget.primaryName.trim();
        synced.cbsReaderId = assignTarget.secondaryId;
        synced.cbsReaderName = assignTarget.secondaryName.trim();
      }
      if (!schedule) {
        synced.status = 'publicada';
      }
      await onSaveSchedule(synced, false, !schedule);
      setAssignTarget(null);
    } finally {
      setSavingAssign(false);
    }
  };

  const handleClearQuickAssign = async (
    section: 'opening' | 'treasures' | 'ministry' | 'christianLife' | 'cbs' | 'closing',
    index: number
  ) => {
    if (!workbook || !schedule) return;
    const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
    if (section === 'opening') {
      synced.chairmanId = '';
      synced.chairmanName = '';
      synced.openingPrayerId = '';
      synced.openingPrayerName = '';
    } else if (section === 'closing') {
      synced.closingPrayerId = '';
      synced.closingPrayerName = '';
    } else if (section === 'treasures' && synced.treasuresAssignments[index]) {
      synced.treasuresAssignments[index].participantId = '';
      synced.treasuresAssignments[index].participantName = '';
    } else if (section === 'ministry' && synced.ministryAssignments[index]) {
      synced.ministryAssignments[index].studentId = '';
      synced.ministryAssignments[index].studentName = '';
      synced.ministryAssignments[index].assistantId = '';
      synced.ministryAssignments[index].assistantName = '';
    } else if (section === 'christianLife' && synced.christianLifeAssignments[index]) {
      synced.christianLifeAssignments[index].participantId = '';
      synced.christianLifeAssignments[index].participantName = '';
    } else if (section === 'cbs') {
      synced.cbsConductorId = '';
      synced.cbsConductorName = '';
      synced.cbsReaderId = '';
      synced.cbsReaderName = '';
    }
    await onSaveSchedule(synced, false, false);
  };

  const renderPartCard = (
    part: WorkbookPart,
    section: 'treasures' | 'ministry' | 'christianLife',
    index: number,
    sectionColorClass: string
  ) => {
    if (!workbook) return null;
    const noteKey = `${workbook.weekId}__${part.id}`;
    const existingNote = notesMap[noteKey];

    const isReading = section === 'treasures' && isBibleReadingPart(part);
    const allowCustomName = section === 'ministry' || isReading;
    const onlyEldersAndServants =
      (section === 'treasures' && !isReading) || section === 'christianLife';

    let assignedDisplay = '';
    let primaryId = '';
    let primaryName = '';
    let secondaryId = '';
    let secondaryName = '';
    let room: 'Principal' | 'Sala B' = 'Principal';

    if (section === 'treasures') {
      const a = schedule?.treasuresAssignments[index];
      primaryId = a?.participantId || '';
      primaryName = a?.participantName || '';
      assignedDisplay = primaryName;
    } else if (section === 'ministry') {
      const a = schedule?.ministryAssignments[index];
      primaryId = a?.studentId || '';
      primaryName = a?.studentName || '';
      secondaryId = a?.assistantId || '';
      secondaryName = a?.assistantName || '';
      room = a?.room || 'Principal';
      assignedDisplay = primaryName
        ? secondaryName
          ? `${primaryName} / ${secondaryName} (Sala ${room})`
          : `${primaryName} (Sala ${room})`
        : '';
    } else if (section === 'christianLife') {
      const a = schedule?.christianLifeAssignments[index];
      primaryId = a?.participantId || '';
      primaryName = a?.participantName || '';
      assignedDisplay = primaryName;
    }

    return (
      <div
        key={part.id}
        className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
      >
        <div className="space-y-1.5 min-w-0 flex-1">
          {inlineTitleEdit &&
          inlineTitleEdit.section === section &&
          inlineTitleEdit.index === index ? (
            <form onSubmit={handleSaveInlineTitle} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-mono-num text-sm font-bold ${sectionColorClass}`}>
                  {part.number}.
                </span>
                <input
                  type="text"
                  value={inlineTitleEdit.title}
                  onChange={(e) =>
                    setInlineTitleEdit({ ...inlineTitleEdit, title: e.target.value })
                  }
                  placeholder="Título da parte..."
                  className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={inlineTitleEdit.reference}
                onChange={(e) =>
                  setInlineTitleEdit({ ...inlineTitleEdit, reference: e.target.value })
                }
                placeholder="Referência / Tema (opcional)..."
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingTitle}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0e6ba8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingTitle ? 'Salvando...' : 'Salvar'}
                </button>
                <button
                  type="button"
                  onClick={() => setInlineTitleEdit(null)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`font-mono-num text-sm font-bold ${sectionColorClass}`}>
                {part.number}.
              </span>
              <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                {part.title || 'Campo em branco para preenchimento'}
              </h4>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                ({part.minutes} min)
              </span>
              {isElder && (
                <button
                  type="button"
                  aria-label={`Editar título de ${part.title || part.number}`}
                  onClick={() =>
                    setInlineTitleEdit({
                      section,
                      index,
                      title: part.title || '',
                      reference: part.reference || '',
                    })
                  }
                  className="min-h-[32px] min-w-[32px] px-2 rounded-lg inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#0e6ba8] dark:text-slate-400 dark:hover:text-[#58b4ec] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar título</span>
                </button>
              )}
            </div>
          )}
          {part.reference && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {part.reference}
            </p>
          )}

          {/* Nome da pessoa designada visível na própria Apostila */}
          <div className="pt-1 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500 dark:text-slate-400">Participante:</span>
            <span
              className={
                assignedDisplay
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'italic text-slate-500 dark:text-slate-400'
              }
            >
              {assignedDisplay || 'Nome a definir'}
            </span>
            {isElder && assignedDisplay && (
              <button
                type="button"
                aria-label={`Remover participante de ${part.title || part.number}`}
                onClick={() => handleClearQuickAssign(section, index)}
                className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {existingNote && existingNote.content.trim() && (
            <p className="text-xs text-[#1b7f6e] dark:text-[#38b29d] font-medium pt-0.5">
              Anotação pessoal salva ({existingNote.content.trim().slice(0, 60)}
              {existingNote.content.trim().length > 60 ? '...' : ''})
            </p>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
          {isElder && (
            <button
              type="button"
              onClick={() =>
                setAssignTarget({
                  section,
                  index,
                  partTitle: `${part.number}. ${part.title || 'Parte'}`,
                  allowCustomName,
                  onlyEldersAndServants,
                  primaryId,
                  primaryName,
                  secondaryId,
                  secondaryName,
                  room,
                })
              }
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 dark:bg-[#3898d4]/15 dark:hover:bg-[#3898d4]/25 text-[#0e6ba8] dark:text-[#58b4ec] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{assignedDisplay ? 'Alterar Nome' : 'Colocar Nome'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onSetActiveNoteTarget({
                partId: part.id,
                partTitle: `${part.number}. ${part.title || 'Parte da Apostila'}`,
              })
            }
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <NotebookPen className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
            <span>{existingNote ? 'Editar Notas' : 'Anotar'}</span>
          </button>

          {isElder &&
            ((section === 'ministry' && workbook.ministryParts.length > 1) ||
              (section === 'christianLife' && workbook.christianLifeParts.length > 1)) && (
              <button
                type="button"
                onClick={() => handleRemovePartDirectly(section, index)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Excluir parte</span>
              </button>
            )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Week Switcher */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Conteúdo Semanal e Preparação Pessoal (Separado da Escala)
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              Apostila Vida e Ministério
            </h1>
          </div>

          {isElder && (
            <div className="flex flex-wrap items-center gap-2.5">
              {workbook && onDuplicateNextWeek && (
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
                  <Copy className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                  <span>{duplicating ? 'Duplicando...' : 'Duplicar p/ Próxima'}</span>
                </button>
              )}
              {workbook && (
                <button
                  type="button"
                  onClick={openExistingEditor}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Editar Semana</span>
                </button>
              )}
              <button
                type="button"
                onClick={openBlankEditor}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Semana em Branco</span>
              </button>
            </div>
          )}
        </div>

        {weeks.length > 0 && workbook && (
          <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0e6ba8] text-white text-sm font-semibold inline-flex items-center gap-2">
                <span>{workbook.weekLabel}</span>
                {workbook.status === 'rascunho' && (
                  <span className="text-xs font-normal opacity-90">(Rascunho)</span>
                )}
              </span>

              {isElder && onDeleteWeek && (
                confirmDeleteWeekId === workbook.weekId ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingWeek}
                      onClick={async () => {
                        setDeletingWeek(true);
                        try {
                          await onDeleteWeek(workbook.weekId);
                          setConfirmDeleteWeekId(null);
                        } finally {
                          setDeletingWeek(false);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {deletingWeek ? 'Excluindo...' : 'Confirmar exclusão'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteWeekId(null)}
                      className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="Excluir semana selecionada"
                    onClick={() => setConfirmDeleteWeekId(workbook.weekId)}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir semana</span>
                  </button>
                )
              )}
            </div>

            {weeks.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="workbook-history-select"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Histórico:
                </label>
                <select
                  id="workbook-history-select"
                  value={selectedWeekIndex}
                  onChange={(e) => {
                    setConfirmDeleteWeekId(null);
                    onSelectWeekIndex(Number(e.target.value));
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {weeks.map((w, idx) => (
                    <option key={w.weekId} value={idx}>
                      {w.weekLabel}
                      {w.status === 'rascunho' ? ' (Rascunho)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Workbook Content */}
      {!workbook ? (
        <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <BookOpen className="w-10 h-10 mx-auto text-slate-400 mb-3" />
          <p className="text-base text-slate-600 dark:text-slate-300">
            Nenhuma apostila disponível para esta seleção.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Week Banner & Abertura */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {workbook.weekLabel}
                  </h2>
                  <span className="font-mono-num text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec]">
                    {fillStats.filled}/{fillStats.total} preenchidos
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  Leitura da Bíblia: <strong className="text-slate-900 dark:text-white">{workbook.bibleReading || 'A definir'}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm font-medium text-[#0e6ba8] dark:text-[#58b4ec]">
                <Music className="w-4 h-4 shrink-0" />
                <span className="font-mono-num">
                  Cântico Inicial: {workbook.openingSong || '—'}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  <span className="text-slate-500 dark:text-slate-400">Presidente:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {schedule?.chairmanName || 'Nome a definir'}
                  </strong>
                </span>
                <span>
                  <span className="text-slate-500 dark:text-slate-400">Oração Inicial:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {schedule?.openingPrayerName || 'Nome a definir'}
                  </strong>
                </span>
              </div>
              {isElder && (
                <div className="flex items-center gap-2">
                  {(schedule?.chairmanName || schedule?.openingPrayerName) && (
                    <button
                      type="button"
                      aria-label="Remover Presidente e Oração Inicial"
                      onClick={() => handleClearQuickAssign('opening', 0)}
                      className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setAssignTarget({
                        section: 'opening',
                        index: 0,
                        partTitle: 'Abertura (Presidente e Oração Inicial)',
                        allowCustomName: false,
                        onlyEldersAndServants: true,
                        primaryId: schedule?.chairmanId || '',
                        primaryName: schedule?.chairmanName || '',
                        secondaryId: schedule?.openingPrayerId || '',
                        secondaryName: schedule?.openingPrayerName || '',
                        room: 'Principal',
                      })
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 dark:bg-[#3898d4]/15 text-[#0e6ba8] dark:text-[#58b4ec] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Definir Abertura</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 1. Tesouros da Palavra de Deus */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#3f5d6b] dark:text-[#78b3cf] pb-3 border-b border-slate-200/80 dark:border-slate-800">
              1. Tesouros da Palavra de Deus
            </h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {workbook.treasuresParts.map((part, idx) =>
                renderPartCard(part, 'treasures', idx, 'text-[#3f5d6b] dark:text-[#78b3cf]')
              )}
            </div>
          </section>

          {/* 2. Faça Seu Melhor no Ministério */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#9a6715] dark:text-[#e6b35a] pb-3 border-b border-slate-200/80 dark:border-slate-800">
              2. Faça Seu Melhor no Ministério
            </h3>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {workbook.ministryParts.map((part, idx) =>
                renderPartCard(part, 'ministry', idx, 'text-[#9a6715] dark:text-[#e6b35a]')
              )}
            </div>
          </section>

          {/* 3. Nossa Vida Cristã */}
          <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#8a2e3b] dark:text-[#e27a89]">
                3. Nossa Vida Cristã
              </h3>
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Music className="w-4 h-4 shrink-0 text-[#8a2e3b] dark:text-[#e27a89]" />
                <span className="font-mono-num">
                  Cântico de Transição: {workbook.transitionSong || '—'}
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {workbook.christianLifeParts.map((part, idx) =>
                renderPartCard(part, 'christianLife', idx, 'text-[#8a2e3b] dark:text-[#e27a89]')
              )}

              {/* Estudo Bíblico de Congregação */}
              <div className="py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-mono-num text-sm font-bold text-[#8a2e3b] dark:text-[#e27a89]">
                      EBC.
                    </span>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                      Estudo Bíblico de Congregação
                    </h4>
                    <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      (30 min)
                    </span>
                  </div>
                  {inlineCbsEdit ? (
                    <form onSubmit={handleSaveInlineCbs} className="space-y-3 pt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Publicação / Livro
                          </label>
                          <input
                            type="text"
                            value={inlineCbsEdit.publication}
                            onChange={(e) =>
                              setInlineCbsEdit({ ...inlineCbsEdit, publication: e.target.value })
                            }
                            placeholder="Ex.: Jael — Mulher de Fé"
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Capítulo / Lição
                          </label>
                          <input
                            type="text"
                            value={inlineCbsEdit.lesson}
                            onChange={(e) =>
                              setInlineCbsEdit({ ...inlineCbsEdit, lesson: e.target.value })
                            }
                            placeholder="Ex.: Cap. 18"
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Parágrafos
                          </label>
                          <input
                            type="text"
                            value={inlineCbsEdit.paragraphs}
                            onChange={(e) =>
                              setInlineCbsEdit({ ...inlineCbsEdit, paragraphs: e.target.value })
                            }
                            placeholder="Ex.: Parágrafos 1–8"
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            Dirigente (selecionar ou digitar)
                          </label>
                          <select
                            value={inlineCbsEdit.conductorId}
                            onChange={(e) => {
                              const found = activeParticipants.find((p) => p.id === e.target.value);
                              setInlineCbsEdit({
                                ...inlineCbsEdit,
                                conductorId: found?.id || '',
                                conductorName: found?.name || '',
                              });
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          >
                            <option value="">Selecionar dirigente...</option>
                            <optgroup label={`Anciãos (${eldersOnly.length})`}>
                              {eldersOnly.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={`Servos Ministeriais (${servantsOnly.length})`}>
                              {servantsOnly.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={`Publicadores (${publishersOnly.length})`}>
                              {publishersOnly.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                          <input
                            type="text"
                            value={inlineCbsEdit.conductorName}
                            onChange={(e) =>
                              setInlineCbsEdit({
                                ...inlineCbsEdit,
                                conductorId: '',
                                conductorName: e.target.value,
                              })
                            }
                            placeholder="Ou digitar nome do dirigente..."
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                            Leitor (selecionar ou digitar)
                          </label>
                          <select
                            value={inlineCbsEdit.readerId}
                            onChange={(e) => {
                              const found = activeParticipants.find((p) => p.id === e.target.value);
                              setInlineCbsEdit({
                                ...inlineCbsEdit,
                                readerId: found?.id || '',
                                readerName: found?.name || '',
                              });
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          >
                            <option value="">Selecionar leitor...</option>
                            <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                              {eldersAndServants.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({CATEGORY_LABELS[p.category]})
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label={`Publicadores (${publishersOnly.length})`}>
                              {publishersOnly.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                          <input
                            type="text"
                            value={inlineCbsEdit.readerName}
                            onChange={(e) =>
                              setInlineCbsEdit({
                                ...inlineCbsEdit,
                                readerId: '',
                                readerName: e.target.value,
                              })
                            }
                            placeholder="Ou digitar nome do leitor..."
                            className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          disabled={savingCbs}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#0e6ba8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {savingCbs ? 'Salvando...' : 'Salvar Estudo'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineCbsEdit(null)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm text-slate-700 dark:text-slate-200">
                          {workbook.cbsPublication || 'Publicação a definir'}
                          {workbook.cbsLesson ? ` · ${workbook.cbsLesson}` : ''}
                          {workbook.cbsParagraphs ? ` · ${workbook.cbsParagraphs}` : ''}
                        </p>
                        {isElder && (
                          <button
                            type="button"
                            onClick={() =>
                              setInlineCbsEdit({
                                publication: workbook.cbsPublication || '',
                                lesson: workbook.cbsLesson || '',
                                paragraphs: workbook.cbsParagraphs || '',
                                conductorId: schedule?.cbsConductorId || '',
                                conductorName: schedule?.cbsConductorName || '',
                                readerId: schedule?.cbsReaderId || '',
                                readerName: schedule?.cbsReaderName || '',
                              })
                            }
                            className="min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#0e6ba8] dark:text-slate-400 dark:hover:text-[#58b4ec] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Preencher estudo</span>
                          </button>
                        )}
                      </div>
                      <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <span>
                          <span className="text-slate-500 dark:text-slate-400">Dirigente:</span>{' '}
                          <strong
                            className={
                              schedule?.cbsConductorName
                                ? 'text-slate-900 dark:text-white'
                                : 'italic font-normal text-slate-500 dark:text-slate-400'
                            }
                          >
                            {schedule?.cbsConductorName || 'A definir'}
                          </strong>
                        </span>
                        <span>
                          <span className="text-slate-500 dark:text-slate-400">Leitor:</span>{' '}
                          <strong
                            className={
                              schedule?.cbsReaderName
                                ? 'text-slate-900 dark:text-white'
                                : 'italic font-normal text-slate-500 dark:text-slate-400'
                            }
                          >
                            {schedule?.cbsReaderName || 'A definir'}
                          </strong>
                        </span>
                        {isElder && (schedule?.cbsConductorName || schedule?.cbsReaderName) && (
                          <button
                            type="button"
                            aria-label="Remover Dirigente e Leitor do Estudo Bíblico"
                            onClick={() => handleClearQuickAssign('cbs', 0)}
                            className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                  {isElder && (
                    <button
                      type="button"
                      onClick={() =>
                        setAssignTarget({
                          section: 'cbs',
                          index: 0,
                          partTitle: 'Estudo Bíblico de Congregação',
                          allowCustomName: false,
                          onlyEldersAndServants: true,
                          primaryId: schedule?.cbsConductorId || '',
                          primaryName: schedule?.cbsConductorName || '',
                          secondaryId: schedule?.cbsReaderId || '',
                          secondaryName: schedule?.cbsReaderName || '',
                          room: 'Principal',
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 dark:bg-[#3898d4]/15 dark:hover:bg-[#3898d4]/25 text-[#0e6ba8] dark:text-[#58b4ec] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Definir Dirigente / Leitor</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onSetActiveNoteTarget({
                        partId: 'cbs-estudo',
                        partTitle: 'Estudo Bíblico de Congregação',
                      })
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
                  >
                    <NotebookPen className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                    <span>
                      {notesMap[`${workbook.weekId}__cbs-estudo`] ? 'Editar Notas' : 'Anotar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-2">
                  <Music className="w-4 h-4 text-[#0e6ba8] dark:text-[#3898d4]" />
                  <span className="font-mono-num">
                    Cântico Final: {workbook.closingSong || '—'}
                  </span>
                </span>
                <span>Comentários Finais (3 min)</span>
                <span>
                  Oração Concludente:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {schedule?.closingPrayerName || 'Nome a definir'}
                  </strong>
                </span>
              </div>

              {isElder && (
                <div className="flex items-center gap-2">
                  {schedule?.closingPrayerName && (
                    <button
                      type="button"
                      aria-label="Remover Oração Concludente"
                      onClick={() => handleClearQuickAssign('closing', 0)}
                      className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setAssignTarget({
                        section: 'closing',
                        index: 0,
                        partTitle: 'Encerramento · Oração Concludente',
                        allowCustomName: false,
                        onlyEldersAndServants: true,
                        primaryId: schedule?.closingPrayerId || '',
                        primaryName: schedule?.closingPrayerName || '',
                        secondaryId: '',
                        secondaryName: '',
                        room: 'Principal',
                      })
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 dark:bg-[#3898d4]/15 text-[#0e6ba8] dark:text-[#58b4ec] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Definir Oração</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Personal Preparation Notes Modal */}
      {activeNoteTarget && workbook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Preparação Pessoal Privada · {workbook.weekLabel}
                </p>
                <h3
                  id="note-modal-title"
                  className="text-lg font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  {activeNoteTarget.partTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSetActiveNoteTarget(null)}
                aria-label="Fechar anotações"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNoteSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="note-scriptures"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1"
                >
                  Textos bíblicos ou pontos-chave
                </label>
                <input
                  id="note-scriptures"
                  type="text"
                  value={noteScriptures}
                  onChange={(e) => setNoteScriptures(e.target.value)}
                  placeholder="Ex.: Salmo 37:29; Isaías 1:18"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
                />
              </div>

              <div>
                <label
                  htmlFor="note-content"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1"
                >
                  Suas anotações pessoais (somente você vê)
                </label>
                <textarea
                  id="note-content"
                  rows={6}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Escreva aqui seus comentários, introdução da parte ou lembretes pessoais..."
                  className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={savingNote}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingNote ? 'Salvando...' : 'Salvar Anotações'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetActiveNoteTarget(null)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium text-sm cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Elder-Only Workbook Editor Modal (Blank weekly fields) */}
      {isElder && editingDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workbook-editor-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <h3
                id="workbook-editor-title"
                className="text-lg font-bold text-slate-900 dark:text-white"
              >
                {isNewWeekMode ? 'Nova Semana em Branco' : `Editar Apostila: ${editingDraft.weekLabel}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                aria-label="Fechar editor"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* General Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Data de Início (Segunda-feira)
                  </label>
                  <input
                    type="date"
                    disabled={!isNewWeekMode}
                    value={editingDraft.startDate}
                    onChange={(e) =>
                      setEditingDraft({
                        ...editingDraft,
                        startDate: e.target.value,
                        weekId: e.target.value,
                        weekLabel: formatWeekLabelFromDate(e.target.value),
                      })
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Título da Semana
                  </label>
                  <input
                    type="text"
                    value={editingDraft.weekLabel}
                    onChange={(e) => setEditingDraft({ ...editingDraft, weekLabel: e.target.value })}
                    placeholder="Ex.: Semana da reunião"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Leitura Semanal da Bíblia
                  </label>
                  <input
                    type="text"
                    value={editingDraft.bibleReading}
                    onChange={(e) =>
                      setEditingDraft({ ...editingDraft, bibleReading: e.target.value })
                    }
                    placeholder="Ex.: Isaías 1–2"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Cânt. Início
                    </label>
                    <input
                      type="text"
                      value={editingDraft.openingSong}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, openingSong: e.target.value })
                      }
                      placeholder="45"
                      className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Transição
                    </label>
                    <input
                      type="text"
                      value={editingDraft.transitionSong}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, transitionSong: e.target.value })
                      }
                      placeholder="88"
                      className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Final
                    </label>
                    <input
                      type="text"
                      value={editingDraft.closingSong}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, closingSong: e.target.value })
                      }
                      placeholder="112"
                      className="w-full min-h-[44px] px-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {/* Tesouros */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#3f5d6b] dark:text-[#78b3cf]">
                  1. Tesouros da Palavra de Deus
                </h4>
                {editingDraft.treasuresParts.map((part, idx) => (
                  <div key={part.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <input
                      type="text"
                      value={part.title}
                      onChange={(e) => updatePartField('treasuresParts', idx, 'title', e.target.value)}
                      placeholder={`Título da parte ${part.number}`}
                      className="sm:col-span-6 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={part.minutes}
                      onChange={(e) =>
                        updatePartField('treasuresParts', idx, 'minutes', Number(e.target.value) || 10)
                      }
                      className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                    />
                    <input
                      type="text"
                      value={part.reference}
                      onChange={(e) =>
                        updatePartField('treasuresParts', idx, 'reference', e.target.value)
                      }
                      placeholder="Referência / trecho"
                      className="sm:col-span-4 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                ))}
              </div>

              {/* Ministério */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#9a6715] dark:text-[#e6b35a]">
                    2. Faça Seu Melhor no Ministério
                  </h4>
                  <button
                    type="button"
                    onClick={() => addPartRow('ministryParts')}
                    className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar parte
                  </button>
                </div>
                {editingDraft.ministryParts.map((part, idx) => (
                  <div key={part.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 items-center">
                    <input
                      type="text"
                      value={part.title}
                      onChange={(e) => updatePartField('ministryParts', idx, 'title', e.target.value)}
                      placeholder="Ex.: Iniciando conversas"
                      className="sm:col-span-5 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={part.minutes}
                      onChange={(e) =>
                        updatePartField('ministryParts', idx, 'minutes', Number(e.target.value) || 4)
                      }
                      className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                    />
                    <input
                      type="text"
                      value={part.reference}
                      onChange={(e) =>
                        updatePartField('ministryParts', idx, 'reference', e.target.value)
                      }
                      placeholder="Cenário / lição"
                      className="sm:col-span-4 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removePartRow('ministryParts', idx)}
                      aria-label="Remover parte"
                      className="sm:col-span-1 min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Nossa Vida Cristã + Estudo Bíblico */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#8a2e3b] dark:text-[#e27a89]">
                    3. Nossa Vida Cristã
                  </h4>
                  <button
                    type="button"
                    onClick={() => addPartRow('christianLifeParts')}
                    className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar parte
                  </button>
                </div>
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="sm:col-span-5">Título da parte (não o nome do irmão)</span>
                  <span className="sm:col-span-2">Min</span>
                  <span className="sm:col-span-4">Referência / Fonte</span>
                </div>
                {editingDraft.christianLifeParts.map((part, idx) => (
                  <div key={part.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 items-center">
                    <input
                      type="text"
                      value={part.title}
                      onChange={(e) =>
                        updatePartField('christianLifeParts', idx, 'title', e.target.value)
                      }
                      placeholder="Tema da parte (ex.: Necessidades Locais)"
                      className="sm:col-span-5 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      max={45}
                      value={part.minutes}
                      onChange={(e) =>
                        updatePartField('christianLifeParts', idx, 'minutes', Number(e.target.value) || 15)
                      }
                      className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono-num"
                    />
                    <input
                      type="text"
                      value={part.reference}
                      onChange={(e) =>
                        updatePartField('christianLifeParts', idx, 'reference', e.target.value)
                      }
                      placeholder="Fonte / observação"
                      className="sm:col-span-4 min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => removePartRow('christianLifeParts', idx)}
                      aria-label="Remover parte"
                      className="sm:col-span-1 min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Publicação do Estudo Bíblico
                    </label>
                    <input
                      type="text"
                      value={editingDraft.cbsPublication}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, cbsPublication: e.target.value })
                      }
                      placeholder="Ex.: Jael — Mulher de Fé"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Capítulo / Lição
                    </label>
                    <input
                      type="text"
                      value={editingDraft.cbsLesson}
                      onChange={(e) => setEditingDraft({ ...editingDraft, cbsLesson: e.target.value })}
                      placeholder="Ex.: Cap. 18"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Parágrafos
                    </label>
                    <input
                      type="text"
                      value={editingDraft.cbsParagraphs}
                      onChange={(e) =>
                        setEditingDraft({ ...editingDraft, cbsParagraphs: e.target.value })
                      }
                      placeholder="Ex.: Parágrafos 1–8"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                </div>
              </div>

              {editorError && (
                <p className="text-sm text-rose-600 dark:text-rose-400">{editorError}</p>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={savingWorkbook}
                onClick={() => handleSaveWorkbookSubmit(true)}
                className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingWorkbook ? 'Salvando...' : 'Salvar e Publicar Apostila'}
              </button>
              <button
                type="button"
                disabled={savingWorkbook}
                onClick={() => handleSaveWorkbookSubmit(false)}
                className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer disabled:opacity-60"
              >
                Salvar Rascunho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Inline Participant Name Modal on Apostila */}
      {isElder && assignTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-assign-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {assignTarget.onlyEldersAndServants
                    ? 'Apenas Anciãos e Servos Ministeriais'
                    : 'Participante da Parte'}
                </p>
                <h3
                  id="quick-assign-title"
                  className="text-lg font-bold text-slate-900 dark:text-white mt-0.5"
                >
                  {assignTarget.partTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickAssign} className="space-y-4">
              {activeParticipants.length < 13 && onSyncOfficialRoster && (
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

              {assignTarget.section === 'opening' ? (
                <>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Presidente (selecionar ou digitar)
                    </label>
                    <select
                      value={assignTarget.primaryId}
                      onChange={(e) => {
                        const found = eldersAndServants.find((p) => p.id === e.target.value);
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: found?.id || '',
                          primaryName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar irmão...</option>
                      <optgroup label={`Anciãos (${eldersOnly.length})`}>
                        {eldersOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={`Servos Ministeriais (${servantsOnly.length})`}>
                        {servantsOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <input
                      type="text"
                      value={assignTarget.primaryName}
                      onChange={(e) =>
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: '',
                          primaryName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome do presidente..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Oração Inicial (selecionar ou digitar)
                    </label>
                    <select
                      value={assignTarget.secondaryId}
                      onChange={(e) => {
                        const found = eldersAndServants.find((p) => p.id === e.target.value);
                        setAssignTarget({
                          ...assignTarget,
                          secondaryId: found?.id || '',
                          secondaryName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar irmão...</option>
                      {eldersAndServants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatAssignOption(p, true)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={assignTarget.secondaryName}
                      onChange={(e) =>
                        setAssignTarget({
                          ...assignTarget,
                          secondaryId: '',
                          secondaryName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome da oração inicial..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                </>
              ) : assignTarget.section === 'cbs' ? (
                <>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Dirigente (selecionar ou digitar)
                    </label>
                    <select
                      value={assignTarget.primaryId}
                      onChange={(e) => {
                        const found = activeParticipants.find((p) => p.id === e.target.value);
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: found?.id || '',
                          primaryName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar dirigente...</option>
                      <optgroup label={`Anciãos (${eldersOnly.length})`}>
                        {eldersOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={`Servos Ministeriais (${servantsOnly.length})`}>
                        {servantsOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={`Publicadores (${publishersOnly.length})`}>
                        {publishersOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <input
                      type="text"
                      value={assignTarget.primaryName}
                      onChange={(e) =>
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: '',
                          primaryName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome do dirigente..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Leitor (selecionar ou digitar)
                    </label>
                    <select
                      value={assignTarget.secondaryId}
                      onChange={(e) => {
                        const found = activeParticipants.find((p) => p.id === e.target.value);
                        setAssignTarget({
                          ...assignTarget,
                          secondaryId: found?.id || '',
                          secondaryName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar leitor...</option>
                      <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                        {eldersAndServants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p, true)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={`Publicadores (${publishersOnly.length})`}>
                        {publishersOnly.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <input
                      type="text"
                      value={assignTarget.secondaryName}
                      onChange={(e) =>
                        setAssignTarget({
                          ...assignTarget,
                          secondaryId: '',
                          secondaryName: e.target.value,
                        })
                      }
                      placeholder="Ou digitar nome do leitor..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {assignTarget.section === 'ministry'
                        ? 'Selecionar Estudante da Lista'
                        : 'Selecionar Participante da Lista'}
                    </label>
                    <select
                      value={assignTarget.primaryId}
                      onChange={(e) => {
                        const list = assignTarget.onlyEldersAndServants
                          ? eldersAndServants
                          : studentsAndOthers;
                        const found = list.find((p) => p.id === e.target.value);
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: found?.id || '',
                          primaryName: found?.name || '',
                        });
                      }}
                      className="w-full min-h-[46px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    >
                      <option value="">Selecionar da lista...</option>
                      {assignTarget.onlyEldersAndServants ? (
                        eldersAndServants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatAssignOption(p, true)}
                          </option>
                        ))
                      ) : (
                        <>
                          <optgroup label={`Publicadores (${publishersOnly.length})`}>
                            {publishersOnly.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatAssignOption(p)}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                            {eldersAndServants.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatAssignOption(p, true)}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Ou digitar o nome da pessoa diretamente
                    </label>
                    <input
                      type="text"
                      value={assignTarget.primaryName}
                      onChange={(e) =>
                        setAssignTarget({
                          ...assignTarget,
                          primaryId: '',
                          primaryName: e.target.value,
                        })
                      }
                      placeholder="Digite o nome completo..."
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                  </div>

                  {assignTarget.section === 'ministry' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                          Ajudante (opcional — selecionar ou digitar)
                        </label>
                        <select
                          value={assignTarget.secondaryId}
                          onChange={(e) => {
                            const found = studentsAndOthers.find((p) => p.id === e.target.value);
                            setAssignTarget({
                              ...assignTarget,
                              secondaryId: found?.id || '',
                              secondaryName: found?.name || '',
                            });
                          }}
                          className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm mb-2"
                        >
                          <option value="">Sem ajudante / selecionar...</option>
                          <optgroup label={`Publicadores (${publishersOnly.length})`}>
                            {publishersOnly.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatAssignOption(p)}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label={`Anciãos e Servos (${eldersAndServants.length})`}>
                            {eldersAndServants.map((p) => (
                              <option key={p.id} value={p.id}>
                                {formatAssignOption(p, true)}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        <input
                          type="text"
                          value={assignTarget.secondaryName}
                          onChange={(e) =>
                            setAssignTarget({
                              ...assignTarget,
                              secondaryId: '',
                              secondaryName: e.target.value,
                            })
                          }
                          placeholder="Ou digitar nome do(a) ajudante..."
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                          Sala
                        </label>
                        <select
                          value={assignTarget.room}
                          onChange={(e) =>
                            setAssignTarget({
                              ...assignTarget,
                              room: e.target.value as 'Principal' | 'Sala B',
                            })
                          }
                          className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm"
                        >
                          <option value="Principal">Sala Principal</option>
                          <option value="Sala B">Sala B</option>
                        </select>
                      </div>
                    </>
                  )}
                </>
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={savingAssign}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  {savingAssign ? 'Salvando...' : 'Salvar Nome na Parte'}
                </button>
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="min-h-[48px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-medium text-sm cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

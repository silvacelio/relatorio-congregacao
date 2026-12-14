import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  FileDown,
  FileSpreadsheet,
  IdCard,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ParticipantS21Metadata, ServiceReport } from '../types';
import {
  S21CardPublisherInfo,
  S21ServiceYearOption,
  buildS21CardRows,
  exportBatchS21Pdf,
  exportSingleS21Pdf,
  formatS21Date,
  getDefaultServiceYearId,
  getPioneerCodeForRow,
  getPreviousServiceYearOption,
  getServiceYearOptions,
} from '../utils/s21Pdf';
import {
  OFFICIAL_ELDERS,
  OFFICIAL_MINISTERIAL_SERVANTS,
  canonicalPublisherKey,
} from '../utils/workbookTemplates';
import { exportS21SummaryToExcel } from '../utils/excelReports';

interface CartoesS21PanelProps {
  roster: Array<S21CardPublisherInfo & { participantId?: string }>;
  groups: { groupNumber: number; name: string }[];
  reports: ServiceReport[];
  participantS21Meta?: Record<string, ParticipantS21Metadata>;
  onLoadS21Meta?: (participantId: string) => Promise<ParticipantS21Metadata>;
  onLoadBatchS21Meta?: (
    participantIds: string[]
  ) => Promise<Record<string, ParticipantS21Metadata>>;
  onSaveS21Meta?: (participantId: string, meta: ParticipantS21Metadata) => Promise<void>;
  onSaveReport: (report: Omit<ServiceReport, 'id'>) => Promise<void>;
  onUpdateReport?: (
    id: string,
    patch: Partial<Omit<ServiceReport, 'id' | 'uid' | 'createdAt'>>
  ) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
  onRenamePublisher?: (payload: {
    participantId?: string;
    oldName: string;
    newName: string;
  }) => Promise<void>;
}

export const CartoesS21Panel: React.FC<CartoesS21PanelProps> = ({
  roster,
  groups,
  reports,
  participantS21Meta = {},
  onLoadS21Meta,
  onLoadBatchS21Meta,
  onSaveS21Meta,
  onSaveReport,
  onUpdateReport,
  onDeleteReport,
  onRenamePublisher,
}) => {
  const serviceYearOptions = useMemo(() => getServiceYearOptions(), []);
  const [selectedYearId, setSelectedYearId] = useState<string>(() => getDefaultServiceYearId());
  const [showBackSide, setShowBackSide] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('todos');
  const [privilegeFilter, setPrivilegeFilter] = useState<string>('todos');
  const [selectedPublisherKey, setSelectedPublisherKey] = useState<string>(() => roster[0]?.key || '');
  const [exportingBatchPdf, setExportingBatchPdf] = useState(false);

  // Quick modal editor for a specific month inside S-21
  const [editingMonth, setEditingMonth] = useState<{
    monthKey: string;
    monthLabel: string;
    existingReport: ServiceReport | null;
  } | null>(null);
  const [editParticipated, setEditParticipated] = useState(true);
  const [editHours, setEditHours] = useState<number>(0);
  const [editCreditHours, setEditCreditHours] = useState<number>(0);
  const [editStudies, setEditStudies] = useState<number>(0);
  const [editAuxPioneer, setEditAuxPioneer] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Rename publisher modal
  const [renamingPub, setRenamingPub] = useState<{
    participantId?: string;
    oldName: string;
    newName: string;
  } | null>(null);
  const [savingRename, setSavingRename] = useState(false);

  // Personal/Spiritual S-21 11/23 Metadata Modal
  const [editingS21Meta, setEditingS21Meta] = useState<{
    participantId: string;
    name: string;
    birthDate: string;
    baptismDate: string;
    gender: '' | 'M' | 'F';
    hope: '' | 'outras_ovelhas' | 'ungido';
    isSpecialPioneer: boolean;
    isFieldMissionary: boolean;
  } | null>(null);
  const [savingS21Meta, setSavingS21Meta] = useState(false);

  const selectedYear = useMemo(
    () =>
      serviceYearOptions.find((y) => y.id === selectedYearId) ||
      serviceYearOptions[2] ||
      serviceYearOptions[0],
    [serviceYearOptions, selectedYearId]
  );

  const previousYear = useMemo(
    () => getPreviousServiceYearOption(selectedYear),
    [selectedYear]
  );

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter((pub) => {
      if (groupFilter !== 'todos' && pub.groupName !== groupFilter) return false;
      if (privilegeFilter !== 'todos') {
        if (
          privilegeFilter === 'Ancião e Pioneiro Regular' &&
          !(pub.isElderRole && pub.isRegularPioneer)
        ) {
          return false;
        }
        if (privilegeFilter === 'Pioneiro Regular' && !pub.isRegularPioneer) return false;
        if (privilegeFilter === 'Ancião' && !(pub.privilege === 'Ancião' || pub.isElderRole)) {
          return false;
        }
        if (
          privilegeFilter === 'Servo Ministerial' &&
          !(pub.privilege === 'Servo Ministerial' || pub.isServantRole)
        ) {
          return false;
        }
        if (
          privilegeFilter === 'Publicador' &&
          (pub.privilege !== 'Publicador' ||
            pub.isRegularPioneer ||
            pub.isElderRole ||
            pub.isServantRole)
        ) {
          return false;
        }
      }
      if (q && !pub.name.toLowerCase().includes(q) && !pub.groupName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [roster, groupFilter, privilegeFilter, search]);

  const activePublisher = useMemo(() => {
    const found = filteredRoster.find((p) => p.key === selectedPublisherKey);
    if (found) return found;
    return filteredRoster[0] || roster[0] || null;
  }, [filteredRoster, roster, selectedPublisherKey]);

  const activeParticipantId = activePublisher?.participantId || '';

  useEffect(() => {
    if (!activeParticipantId || !onLoadS21Meta) return;
    if (Object.prototype.hasOwnProperty.call(participantS21Meta, activeParticipantId)) return;
    void onLoadS21Meta(activeParticipantId);
  }, [activeParticipantId, onLoadS21Meta, participantS21Meta]);

  const elderKeysSet = useMemo(
    () => new Set(OFFICIAL_ELDERS.map((n) => canonicalPublisherKey(n))),
    []
  );
  const servantKeysSet = useMemo(
    () => new Set(OFFICIAL_MINISTERIAL_SERVANTS.map((n) => canonicalPublisherKey(n))),
    []
  );

  const enrichedActivePublisher = useMemo(() => {
    if (!activePublisher) return null;
    const meta = activePublisher.participantId
      ? participantS21Meta[activePublisher.participantId]
      : undefined;
    return {
      ...activePublisher,
      birthDate: meta?.birthDate ?? activePublisher.birthDate ?? '',
      baptismDate: meta?.baptismDate ?? activePublisher.baptismDate ?? '',
      gender: meta?.gender ?? activePublisher.gender ?? '',
      hope: meta?.hope ?? activePublisher.hope ?? '',
      isSpecialPioneer: meta?.isSpecialPioneer ?? Boolean(activePublisher.isSpecialPioneer),
      isFieldMissionary: meta?.isFieldMissionary ?? Boolean(activePublisher.isFieldMissionary),
      isElderRole:
        typeof activePublisher.isElderRole === 'boolean'
          ? activePublisher.isElderRole
          : elderKeysSet.has(activePublisher.key),
      isServantRole:
        typeof activePublisher.isServantRole === 'boolean'
          ? activePublisher.isServantRole
          : servantKeysSet.has(activePublisher.key),
    };
  }, [activePublisher, elderKeysSet, participantS21Meta, servantKeysSet]);

  const frontSummary = useMemo(() => {
    if (!enrichedActivePublisher) return null;
    return buildS21CardRows(enrichedActivePublisher.key, reports, selectedYear);
  }, [enrichedActivePublisher, reports, selectedYear]);

  const backSummary = useMemo(() => {
    if (!enrichedActivePublisher || !showBackSide) return null;
    return buildS21CardRows(enrichedActivePublisher.key, reports, previousYear);
  }, [enrichedActivePublisher, previousYear, reports, showBackSide]);

  // Quick count of reported months per publisher in selected Service Year
  const monthCountByPublisher = useMemo(() => {
    const validMonths = new Set(selectedYear.months.map((m) => m.value));
    const map = new Map<string, Set<string>>();
    for (const r of reports) {
      if (!validMonths.has(r.month)) continue;
      const k = canonicalPublisherKey(r.publisherName);
      if (!map.has(k)) map.set(k, new Set());
      map.get(k)!.add(r.month);
    }
    return map;
  }, [reports, selectedYear]);

  const openMonthEditor = (
    monthKey: string,
    monthLabel: string,
    existingReport: ServiceReport | null
  ) => {
    setEditingMonth({ monthKey, monthLabel, existingReport });
    if (existingReport) {
      setEditParticipated(existingReport.participated);
      setEditHours(Number(existingReport.hours) || 0);
      setEditCreditHours(Number(existingReport.creditHours) || 0);
      setEditStudies(Number(existingReport.bibleStudies) || 0);
      setEditAuxPioneer(Boolean(existingReport.isAuxiliaryPioneer));
      setEditNotes(existingReport.observations || '');
    } else {
      setEditParticipated(true);
      setEditHours(0);
      setEditCreditHours(0);
      setEditStudies(0);
      setEditAuxPioneer(false);
      setEditNotes('');
    }
  };

  const handleSaveMonthEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonth || !enrichedActivePublisher) return;
    setSavingEdit(true);
    try {
      const safeHours = Math.max(0, Math.min(500, Number(editHours) || 0));
      const safeCreditHours = Math.max(0, Math.min(500, Number(editCreditHours) || 0));
      const safeStudies = Math.max(0, Math.min(200, Number(editStudies) || 0));
      const safeNotes = editNotes.trim().slice(0, 1000);

      if (editingMonth.existingReport && onUpdateReport) {
        await onUpdateReport(editingMonth.existingReport.id, {
          participated: editParticipated,
          hours: safeHours,
          creditHours: safeCreditHours,
          bibleStudies: safeStudies,
          isAuxiliaryPioneer: editAuxPioneer,
          observations: safeNotes,
        });
      } else {
        await onSaveReport({
          publisherName: enrichedActivePublisher.name,
          month: editingMonth.monthKey,
          participated: editParticipated,
          hours: safeHours,
          creditHours: safeCreditHours,
          bibleStudies: safeStudies,
          isAuxiliaryPioneer: editAuxPioneer,
          observations: safeNotes,
          status: editingMonth.existingReport ? 'duplicado' : 'unico',
        });
      }
      setEditingMonth(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenS21MetaModal = () => {
    if (!enrichedActivePublisher?.participantId) return;
    setEditingS21Meta({
      participantId: enrichedActivePublisher.participantId,
      name: enrichedActivePublisher.name,
      birthDate: enrichedActivePublisher.birthDate || '',
      baptismDate: enrichedActivePublisher.baptismDate || '',
      gender: enrichedActivePublisher.gender || '',
      hope: enrichedActivePublisher.hope || '',
      isSpecialPioneer: Boolean(enrichedActivePublisher.isSpecialPioneer),
      isFieldMissionary: Boolean(enrichedActivePublisher.isFieldMissionary),
    });
  };

  const handleSaveS21MetaForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingS21Meta || !onSaveS21Meta) return;
    setSavingS21Meta(true);
    try {
      await onSaveS21Meta(editingS21Meta.participantId, {
        birthDate: editingS21Meta.birthDate,
        baptismDate: editingS21Meta.baptismDate,
        gender: editingS21Meta.gender,
        hope: editingS21Meta.hope,
        isSpecialPioneer: editingS21Meta.isSpecialPioneer,
        isFieldMissionary: editingS21Meta.isFieldMissionary,
      });
      setEditingS21Meta(null);
    } finally {
      setSavingS21Meta(false);
    }
  };

  const handleExportBatchPdf = async () => {
    if (filteredRoster.length === 0) return;
    setExportingBatchPdf(true);
    try {
      const ids = filteredRoster
        .map((p) => p.participantId)
        .filter((id): id is string => Boolean(id));
      const loadedMeta = onLoadBatchS21Meta
        ? await onLoadBatchS21Meta(ids)
        : participantS21Meta;

      const preparedRoster = filteredRoster.map((p) => {
        const meta = p.participantId ? loadedMeta[p.participantId] : undefined;
        return {
          ...p,
          birthDate: meta?.birthDate ?? p.birthDate ?? '',
          baptismDate: meta?.baptismDate ?? p.baptismDate ?? '',
          gender: meta?.gender ?? p.gender ?? '',
          hope: meta?.hope ?? p.hope ?? '',
          isSpecialPioneer: meta?.isSpecialPioneer ?? Boolean(p.isSpecialPioneer),
          isFieldMissionary: meta?.isFieldMissionary ?? Boolean(p.isFieldMissionary),
          isElderRole:
            typeof p.isElderRole === 'boolean' ? p.isElderRole : elderKeysSet.has(p.key),
          isServantRole:
            typeof p.isServantRole === 'boolean' ? p.isServantRole : servantKeysSet.has(p.key),
        };
      });

      const slug =
        groupFilter === 'todos'
          ? 'todos'
          : groupFilter
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/[^a-z0-9]+/g, '-');

      exportBatchS21Pdf(preparedRoster, reports, selectedYear, slug, showBackSide);
    } finally {
      setExportingBatchPdf(false);
    }
  };

  const handleExportServiceYearExcel = () => {
    exportS21SummaryToExcel({
      yearId: selectedYear.id,
      yearLabel: selectedYear.label,
      rows: filteredRoster.map((pub) => {
        const card = buildS21CardRows(pub.key, reports, selectedYear);
        const privLabel =
          pub.isElderRole && pub.isRegularPioneer
            ? 'Ancião · Pioneiro Regular'
            : pub.isServantRole && pub.isRegularPioneer
            ? 'Servo Ministerial · Pioneiro Regular'
            : pub.privilege;
        return {
          groupName: pub.groupName,
          name: pub.name,
          privilege: privLabel,
          activeMonths: card.activeMonths,
          auxPioneerMonths: card.auxPioneerMonths,
          totalHours: card.totalHours,
          totalStudies: card.totalStudies,
        };
      }),
    });
  };

  const renderOfficialS21HalfCard = (
    yearOption: S21ServiceYearOption,
    summary: ReturnType<typeof buildS21CardRows>,
    isVerso: boolean
  ) => {
    if (!enrichedActivePublisher) return null;

    const CheckSquare = ({ checked }: { checked: boolean }) => (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center w-4 h-4 border border-slate-800 dark:border-slate-300 text-[10px] font-bold leading-none shrink-0 ${
          checked
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'bg-white text-transparent dark:bg-slate-900'
        }`}
      >
        X
      </span>
    );

    const birthFmt = formatS21Date(enrichedActivePublisher.birthDate);
    const bapFmt = formatS21Date(enrichedActivePublisher.baptismDate);

    return (
      <div className="space-y-1">
        {isVerso && (
          <p className="text-xs italic font-medium text-slate-600 dark:text-slate-300 pl-1">
            (verso do registro)
          </p>
        )}

        <div className="rounded-xl border-2 border-slate-800 dark:border-slate-500 bg-white dark:bg-slate-950/60 p-3.5 sm:p-5 space-y-3">
          {/* Official Form Header */}
          <h4 className="text-center text-xs sm:text-sm font-extrabold tracking-wide text-slate-900 dark:text-white uppercase">
            Registro de Publicador de Congregação
          </h4>

          {/* Personal & Spiritual Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs text-slate-900 dark:text-slate-100">
            <div className="sm:col-span-7 space-y-1.5">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {enrichedActivePublisher.name}
              </p>
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="text-slate-700 dark:text-slate-300">Data de nascimento:</span>
                <span className="font-bold tabular-nums">{birthFmt || '—'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="text-slate-700 dark:text-slate-300">Data de batismo:</span>
                <span className="font-bold tabular-nums">{bapFmt || '—'}</span>
              </div>
            </div>

            <div className="sm:col-span-5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="font-bold">Grupo:</span>
                <span>{enrichedActivePublisher.groupName || 'Sem grupo definido'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <CheckSquare checked={enrichedActivePublisher.gender === 'M'} />
                  <span>Masculino</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckSquare checked={enrichedActivePublisher.gender === 'F'} />
                  <span>Feminino</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <CheckSquare checked={enrichedActivePublisher.hope === 'outras_ovelhas'} />
                  <span>Outras ovelhas</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckSquare checked={enrichedActivePublisher.hope === 'ungido'} />
                  <span>Ungido</span>
                </span>
              </div>
            </div>
          </div>

          {/* Privileges Row */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-900 dark:text-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare checked={enrichedActivePublisher.isElderRole} />
              <span>Ancião</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare checked={enrichedActivePublisher.isServantRole} />
              <span>Servo ministerial</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare checked={enrichedActivePublisher.isRegularPioneer} />
              <span>Pioneiro Regular</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare checked={Boolean(enrichedActivePublisher.isSpecialPioneer)} />
              <span>Pioneiro Especial</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare checked={Boolean(enrichedActivePublisher.isFieldMissionary)} />
              <span>Missionário em campo</span>
            </span>
          </div>

          {/* 12-Month Official S-21 11/23 Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular-nums border border-slate-700 dark:border-slate-500">
              <thead>
                <tr className="border-b border-slate-700 dark:border-slate-500 bg-slate-50/80 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100">
                  <th className="p-2 text-left border-r border-slate-700 dark:border-slate-500 align-top min-w-[105px]">
                    <div className="font-bold leading-tight">Ano de Serviço</div>
                    <div className="text-sm font-extrabold text-red-700 dark:text-red-400 mt-1">
                      {yearOption.slashLabel}
                    </div>
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 font-bold leading-tight w-[84px]">
                    Participou no ministério?
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 font-bold leading-tight w-[72px]">
                    Estudos bíblicos
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 font-bold leading-tight w-[78px]">
                    Pioneiro Auxiliar ou PR
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 leading-tight w-[96px]">
                    <div className="font-extrabold">HORAS</div>
                    <div className="text-[10px] font-normal text-slate-600 dark:text-slate-300 leading-tight">
                      (se for pioneiro ou missionário em campo)
                    </div>
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 font-bold leading-tight w-[62px] align-bottom">
                    Créd hs
                  </th>
                  <th className="p-1.5 text-center border-r border-slate-700 dark:border-slate-500 font-bold align-bottom min-w-[140px]">
                    Observações
                  </th>
                  <th className="p-1.5 text-right font-bold align-bottom print:hidden w-[92px]">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map((row) => {
                  const pCode = getPioneerCodeForRow(enrichedActivePublisher, row);
                  return (
                    <tr
                      key={row.monthKey}
                      className="border-b border-slate-400 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-2 py-1.5 font-medium text-slate-900 dark:text-slate-100 border-r border-slate-700 dark:border-slate-500 whitespace-nowrap">
                        {row.monthName}
                      </td>
                      <td className="px-2 py-1.5 text-center border-r border-slate-700 dark:border-slate-500">
                        <div className="inline-flex items-center justify-center gap-1">
                          <CheckSquare checked={row.participated === true} />
                          {row.participated === false && (
                            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Não
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-center text-slate-800 dark:text-slate-200 border-r border-slate-700 dark:border-slate-500">
                        {row.latestReport && row.bibleStudies > 0 ? row.bibleStudies : ''}
                      </td>
                      <td className="px-2 py-1.5 text-center font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-700 dark:border-slate-500">
                        {pCode}
                      </td>
                      <td className="px-2 py-1.5 text-center font-semibold text-slate-900 dark:text-white border-r border-slate-700 dark:border-slate-500">
                        {row.latestReport && row.hours > 0 ? row.hours : ''}
                      </td>
                      <td className="px-2 py-1.5 text-center font-medium text-slate-800 dark:text-slate-200 border-r border-slate-700 dark:border-slate-500">
                        {row.latestReport && row.creditHours > 0 ? row.creditHours : ''}
                      </td>
                      <td
                        className="px-2 py-1.5 text-slate-700 dark:text-slate-300 border-r border-slate-700 dark:border-slate-500 max-w-[190px] truncate"
                        title={row.observations || undefined}
                      >
                        {row.observations || ''}
                      </td>
                      <td className="px-2 py-1 text-right whitespace-nowrap print:hidden">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              openMonthEditor(row.monthKey, row.monthLabel, row.latestReport)
                            }
                            className="min-h-[28px] px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {row.latestReport ? (
                              <>
                                <Edit3 className="w-3 h-3 shrink-0" />
                                <span>Editar</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3 shrink-0" />
                                <span>Lançar</span>
                              </>
                            )}
                          </button>
                          {row.latestReport && (
                            <button
                              type="button"
                              onClick={() => void onDeleteReport(row.latestReport!.id)}
                              title={`Remover lançamento de ${row.monthLabel}`}
                              aria-label={`Remover lançamento de ${row.monthLabel}`}
                              className="min-h-[28px] min-w-[28px] rounded-md inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-700 dark:border-slate-500 bg-slate-50/70 dark:bg-slate-900/70 font-bold text-slate-900 dark:text-white">
                  <td
                    colSpan={4}
                    className="px-2.5 py-2 text-right border-r border-slate-700 dark:border-slate-500"
                  >
                    Total
                  </td>
                  <td className="px-2 py-2 text-center border-r border-slate-700 dark:border-slate-500">
                    {summary.totalHours > 0 ? summary.totalHours : ''}
                  </td>
                  <td className="px-2 py-2 text-center border-r border-slate-700 dark:border-slate-500">
                    {summary.totalCreditHours > 0 ? summary.totalCreditHours : ''}
                  </td>
                  <td colSpan={2} className="px-2.5 py-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Participou: {summary.activeMonths}/12 meses · Estudos: {summary.totalStudies} · Média:{' '}
                    {summary.activeMonths > 0
                      ? (summary.totalHours / summary.activeMonths).toFixed(1).replace('.', ',')
                      : '0,0'}{' '}
                    h/mês
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 pl-1">
          S-21 11/23
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#0e6ba8] dark:text-[#58b4ec] shrink-0" />
              <span>Cartões S-21 (11/23) — Registro de Publicador de Congregação</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Modelo oficial frente e verso ({selectedYear.slashLabel} e {previousYear.slashLabel}) com todos os lançamentos já existentes preservados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Selecionar Ano de Serviço"
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white"
            >
              {serviceYearOptions.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>

            <label className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showBackSide}
                onChange={(e) => setShowBackSide(e.target.checked)}
                className="w-4 h-4 rounded text-[#0e6ba8]"
              />
              <span>Frente e Verso ({previousYear.slashLabel})</span>
            </label>

            <button
              type="button"
              onClick={handleExportServiceYearExcel}
              title="Baixar resumo anual em planilha Excel (.xlsx)"
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Resumo Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              disabled={filteredRoster.length === 0 || exportingBatchPdf}
              onClick={() => void handleExportBatchPdf()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>
                {exportingBatchPdf
                  ? 'Preparando PDF...'
                  : `Baixar PDF (${filteredRoster.length} cartões)`}
              </span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar publicador pelo nome..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
            />
          </div>

          <select
            aria-label="Filtrar cartões por grupo"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
          >
            <option value="todos">Todos os grupos ({roster.length})</option>
            {groups.map((g) => (
              <option key={g.groupNumber} value={g.name}>
                {g.name}
              </option>
            ))}
            <option value="Sem grupo definido">Sem grupo definido</option>
          </select>

          <select
            aria-label="Filtrar cartões por privilégio"
            value={privilegeFilter}
            onChange={(e) => setPrivilegeFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
          >
            <option value="todos">Todos os privilégios</option>
            <option value="Ancião">Ancião</option>
            <option value="Ancião e Pioneiro Regular">Ancião e Pioneiro Regular</option>
            <option value="Servo Ministerial">Servo Ministerial</option>
            <option value="Pioneiro Regular">Pioneiro Regular</option>
            <option value="Publicador">Publicador</option>
          </select>
        </div>
      </section>

      {/* Split Layout: Publisher Selector List + Official S-21 11/23 Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm print:hidden">
          <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec]" />
              <span>Publicadores ({filteredRoster.length})</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedYear.slashLabel}
            </span>
          </div>

          <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
            {filteredRoster.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum publicador encontrado com os filtros atuais.
              </p>
            ) : (
              filteredRoster.map((pub) => {
                const isSelected = enrichedActivePublisher?.key === pub.key;
                const monthsDone = monthCountByPublisher.get(pub.key)?.size || 0;
                return (
                  <button
                    key={pub.key}
                    type="button"
                    onClick={() => setSelectedPublisherKey(pub.key)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl my-0.5 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0e6ba8]/12 dark:bg-[#3898d4]/20 text-[#0e6ba8] dark:text-[#58b4ec]'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold truncate">{pub.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {pub.isElderRole && pub.isRegularPioneer
                          ? 'Ancião · Pion. Regular'
                          : pub.isServantRole && pub.isRegularPioneer
                          ? 'Servo Ministerial · Pion. Regular'
                          : pub.privilege}{' '}
                        · {pub.groupName}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                        monthsDone > 0
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {monthsDone}/12
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: S-21 11/23 Card Sheet */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5">
          {enrichedActivePublisher && frontSummary ? (
            <>
              {/* Action Controls Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800 print:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  {enrichedActivePublisher.participantId && onSaveS21Meta && (
                    <button
                      type="button"
                      onClick={handleOpenS21MetaModal}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <IdCard className="w-4 h-4 shrink-0" />
                      <span>Editar Dados S-21</span>
                    </button>
                  )}

                  {onRenamePublisher && (
                    <button
                      type="button"
                      onClick={() =>
                        setRenamingPub({
                          participantId: enrichedActivePublisher.participantId,
                          oldName: enrichedActivePublisher.name,
                          newName: enrichedActivePublisher.name,
                        })
                      }
                      title={`Corrigir nome de ${enrichedActivePublisher.name}`}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Corrigir nome</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>Imprimir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportSingleS21Pdf(
                        enrichedActivePublisher,
                        reports,
                        selectedYear,
                        showBackSide
                      )
                    }
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>Baixar PDF S-21</span>
                  </button>
                </div>
              </div>

              {/* Front Side (Selected Service Year) */}
              {renderOfficialS21HalfCard(selectedYear, frontSummary, false)}

              {/* Back Side (Previous Service Year) */}
              {showBackSide &&
                backSummary &&
                renderOfficialS21HalfCard(previousYear, backSummary, true)}
            </>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Selecione um publicador ao lado para visualizar o Cartão S-21.
            </p>
          )}
        </div>
      </div>

      {/* Modal: Quick Launch / Edit Month on S-21 Card */}
      {editingMonth && enrichedActivePublisher && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveMonthEdit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec]">
                  Cartão S-21 · {editingMonth.monthLabel}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {enrichedActivePublisher.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMonth(null)}
                aria-label="Fechar edição do cartão"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Participou no ministério neste mês?
              </span>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    checked={editParticipated === true}
                    onChange={() => setEditParticipated(true)}
                    className="w-4 h-4 text-emerald-600"
                  />
                  Sim
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    checked={editParticipated === false}
                    onChange={() => setEditParticipated(false)}
                    className="w-4 h-4 text-emerald-600"
                  />
                  Não
                </label>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Horas
                </label>
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={editHours}
                  onChange={(e) => setEditHours(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Créd hs
                </label>
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={editCreditHours}
                  onChange={(e) => setEditCreditHours(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Estudos
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={editStudies}
                  onChange={(e) => setEditStudies(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editAuxPioneer}
                onChange={(e) => setEditAuxPioneer(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600"
              />
              Pioneiro Auxiliar (PA)
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMonth(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingEdit ? 'Salvando...' : 'Salvar no Cartão'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Editar Dados Pessoais/Espirituais do Cartão S-21 11/23 */}
      {editingS21Meta && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveS21MetaForm}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec]">
                  Dados Complementares · S-21 11/23
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {editingS21Meta.name}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Estes dados ficam protegidos (visíveis apenas para anciãos) e preenchem frente e verso do cartão.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingS21Meta(null)}
                aria-label="Fechar dados S-21"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Data de nascimento
                </label>
                <input
                  type="date"
                  value={editingS21Meta.birthDate}
                  onChange={(e) =>
                    setEditingS21Meta((prev) =>
                      prev ? { ...prev, birthDate: e.target.value } : null
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Data de batismo
                </label>
                <input
                  type="date"
                  value={editingS21Meta.baptismDate}
                  onChange={(e) =>
                    setEditingS21Meta((prev) =>
                      prev ? { ...prev, baptismDate: e.target.value } : null
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sexo
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-slate-800 dark:text-slate-200">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="s21-gender"
                      checked={editingS21Meta.gender === 'M'}
                      onChange={() =>
                        setEditingS21Meta((prev) => (prev ? { ...prev, gender: 'M' } : null))
                      }
                    />
                    Masculino
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="s21-gender"
                      checked={editingS21Meta.gender === 'F'}
                      onChange={() =>
                        setEditingS21Meta((prev) => (prev ? { ...prev, gender: 'F' } : null))
                      }
                    />
                    Feminino
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-500">
                    <input
                      type="radio"
                      name="s21-gender"
                      checked={editingS21Meta.gender === ''}
                      onChange={() =>
                        setEditingS21Meta((prev) => (prev ? { ...prev, gender: '' } : null))
                      }
                    />
                    Não informado
                  </label>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Esperança
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-slate-800 dark:text-slate-200">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="s21-hope"
                      checked={editingS21Meta.hope === 'outras_ovelhas'}
                      onChange={() =>
                        setEditingS21Meta((prev) =>
                          prev ? { ...prev, hope: 'outras_ovelhas' } : null
                        )
                      }
                    />
                    Outras ovelhas
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="s21-hope"
                      checked={editingS21Meta.hope === 'ungido'}
                      onChange={() =>
                        setEditingS21Meta((prev) => (prev ? { ...prev, hope: 'ungido' } : null))
                      }
                    />
                    Ungido
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-500">
                    <input
                      type="radio"
                      name="s21-hope"
                      checked={editingS21Meta.hope === ''}
                      onChange={() =>
                        setEditingS21Meta((prev) => (prev ? { ...prev, hope: '' } : null))
                      }
                    />
                    Não informado
                  </label>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Designações adicionais do formulário S-21 11/23
              </p>
              <div className="flex flex-wrap gap-5 text-xs text-slate-800 dark:text-slate-200">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingS21Meta.isSpecialPioneer}
                    onChange={(e) =>
                      setEditingS21Meta((prev) =>
                        prev ? { ...prev, isSpecialPioneer: e.target.checked } : null
                      )
                    }
                    className="w-4 h-4 rounded text-[#0e6ba8]"
                  />
                  Pioneiro Especial
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingS21Meta.isFieldMissionary}
                    onChange={(e) =>
                      setEditingS21Meta((prev) =>
                        prev ? { ...prev, isFieldMissionary: e.target.checked } : null
                      )
                    }
                    className="w-4 h-4 rounded text-[#0e6ba8]"
                  />
                  Missionário em campo
                </label>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Ancião, Servo ministerial e Pioneiro Regular são sincronizados automaticamente do cadastro de privilégios.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingS21Meta(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingS21Meta}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingS21Meta ? 'Salvando...' : 'Salvar Dados S-21'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Corrigir Nome no Cartão S-21 */}
      {renamingPub && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onRenamePublisher || renamingPub.newName.trim().length < 2) return;
              setSavingRename(true);
              try {
                await onRenamePublisher({
                  participantId: renamingPub.participantId,
                  oldName: renamingPub.oldName,
                  newName: renamingPub.newName.trim(),
                });
                setSelectedPublisherKey(canonicalPublisherKey(renamingPub.newName.trim()));
                setRenamingPub(null);
              } finally {
                setSavingRename(false);
              }
            }}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Corrigir Nome do Publicador
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Atualiza o nome na lista, nos grupos, no cartão S-21 e nos relatórios já salvos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRenamingPub(null)}
                aria-label="Fechar correção de nome"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nome completo corrigido
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={renamingPub.newName}
                onChange={(e) =>
                  setRenamingPub((prev) => (prev ? { ...prev, newName: e.target.value } : null))
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenamingPub(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingRename || renamingPub.newName.trim().length < 2}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingRename ? 'Salvando...' : 'Salvar Nome'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

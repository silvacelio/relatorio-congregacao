import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderCog,
  Info,
  Link2,
  MessageCircle,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AllowedPartKey,
  FieldServiceGroup,
  GroupVisit,
  MeetingAttendance,
  Participant,
  ParticipantCategory,
  ParticipantS21Metadata,
  PermanentDeleteCheckResult,
  ServiceReport,
  TrashedParticipant,
} from '../types';
import { CartoesS21Panel } from './CartoesS21Panel';
import { AssistenciaPanel } from './AssistenciaPanel';
import { VisitasGruposPanel } from './VisitasGruposPanel';
import {
  MoveToTrashConfirmModal,
  PublisherTrashModal,
} from './PublisherTrashModal';
import {
  DEFAULT_FIELD_GROUP_NAMES,
  OFFICIAL_ELDERS,
  OFFICIAL_MINISTERIAL_SERVANTS,
  OFFICIAL_PUBLISHERS,
  REGULAR_PIONEER_KEYS,
  REMOVED_OFFICIAL_NAMES,
  canonicalPublisherKey,
  resolveFieldGroupName,
} from '../utils/workbookTemplates';
import {
  exportLaunchedReportsToExcel,
  exportMonthlyReportsToExcel,
  parseSpreadsheetReports,
} from '../utils/excelReports';

interface ServiceReportsTabProps {
  simpleMode?: boolean;
  isElder: boolean;
  isAdmin?: boolean;
  participants: Participant[];
  trashedParticipants?: TrashedParticipant[];
  participantPhones?: Record<string, string>;
  participantS21Meta?: Record<string, ParticipantS21Metadata>;
  onLoadParticipantPhone?: (participantId: string) => Promise<string>;
  onLoadParticipantS21Meta?: (participantId: string) => Promise<ParticipantS21Metadata>;
  onLoadBatchParticipantS21Meta?: (
    participantIds: string[]
  ) => Promise<Record<string, ParticipantS21Metadata>>;
  onSaveParticipantS21Meta?: (
    participantId: string,
    meta: ParticipantS21Metadata
  ) => Promise<void>;
  reports: ServiceReport[];
  fieldGroups: FieldServiceGroup[];
  groupVisits?: GroupVisit[];
  meetingAttendance?: MeetingAttendance[];
  initialMonth?: string;
  initialGroupNumber?: number;
  onSaveReport: (report: Omit<ServiceReport, 'id'>) => Promise<void>;
  onUpdateReport?: (id: string, patch: Partial<Omit<ServiceReport, 'id' | 'uid' | 'createdAt'>>) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
  onSaveParticipant?: (payload: {
    id?: string;
    name: string;
    category: ParticipantCategory;
    active: boolean;
    allowedParts: AllowedPartKey[];
    isRegularPioneer?: boolean;
    linkedUserId?: string;
    phone?: string;
  }) => Promise<void>;
  onDeleteParticipant?: (participantId: string, reason?: string) => Promise<void>;
  onRestoreParticipant?: (trashId: string) => Promise<void>;
  onPermanentDeleteParticipant?: (
    item: TrashedParticipant
  ) => Promise<PermanentDeleteCheckResult>;
  onRenameRosterPerson?: (payload: {
    participantId?: string;
    oldName: string;
    newName: string;
    newCategory?: ParticipantCategory;
    isRegularPioneer?: boolean;
  }) => Promise<void>;
  onBulkUpdatePrivileges?: (
    updates: Array<{
      participantId?: string;
      name: string;
      category: ParticipantCategory;
      isRegularPioneer: boolean;
    }>
  ) => Promise<void>;
  onConfirmReports?: (reports: ServiceReport[], monthLabel: string) => Promise<void>;
  onSaveFieldGroups: (
    groups: Array<{
      groupNumber: number;
      name: string;
      overseerName: string;
      assistantName: string;
      memberKeys: string[];
    }>
  ) => Promise<void>;
  onSaveGroupVisit?: (
    payload: Omit<GroupVisit, 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteGroupVisit?: (visitId: string) => Promise<void>;
  onSaveAttendance?: (
    payload: Omit<MeetingAttendance, 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteAttendance?: (monthKey: string) => Promise<void>;
}

const PUBLIC_APP_ORIGIN = 'https://congregacao-jose-dos-reis.vercel.app';

const MONTHS_LIST = [
  { value: '2025-09', label: 'Setembro de 2025' },
  { value: '2025-10', label: 'Outubro de 2025' },
  { value: '2025-11', label: 'Novembro de 2025' },
  { value: '2025-12', label: 'Dezembro de 2025' },
  { value: '2026-01', label: 'Janeiro de 2026' },
  { value: '2026-02', label: 'Fevereiro de 2026' },
  { value: '2026-03', label: 'Março de 2026' },
  { value: '2026-04', label: 'Abril de 2026' },
  { value: '2026-05', label: 'Maio de 2026' },
  { value: '2026-06', label: 'Junho de 2026' },
  { value: '2026-07', label: 'Julho de 2026' },
  { value: '2026-08', label: 'Agosto de 2026' },
  { value: '2026-09', label: 'Setembro de 2026' },
  { value: '2026-10', label: 'Outubro de 2026' },
  { value: '2026-11', label: 'Novembro de 2026' },
  { value: '2026-12', label: 'Dezembro de 2026' },
  { value: '2027-01', label: 'Janeiro de 2027' },
  { value: '2027-02', label: 'Fevereiro de 2027' },
  { value: '2027-03', label: 'Março de 2027' },
  { value: '2027-04', label: 'Abril de 2027' },
  { value: '2027-05', label: 'Maio de 2027' },
  { value: '2027-06', label: 'Junho de 2027' },
  { value: '2027-07', label: 'Julho de 2027' },
  { value: '2027-08', label: 'Agosto de 2027' },
];

function getDefaultReportMonth(): string {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  if (now.getDate() <= 20) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  const candidate = `${year}-${String(month).padStart(2, '0')}`;
  if (MONTHS_LIST.some((m) => m.value === candidate)) {
    return candidate;
  }
  return '2026-11';
}

function getSyncedAppBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('congregacao-jose-dos-reis')) {
      return window.location.origin;
    }
  }
  return PUBLIC_APP_ORIGIN;
}

function normalizeHeaderName(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

type RosterPrivilege = 'Ancião' | 'Servo Ministerial' | 'Pioneiro Regular' | 'Publicador';
type RosterPrivilegeFilter =
  | 'todos'
  | RosterPrivilege
  | 'Ancião e Pioneiro Regular';
type StatusFilter = 'todos' | 'recebidas' | 'pendentes';
type ReviewViewTab = 'acompanhamento' | 'fila';
type ElderReportsSection =
  | 'relatorios'
  | 'visitas'
  | 'cartoes_s21'
  | 'assistencia'
  | 'enviar_relatorio';

interface RosterEntry {
  key: string;
  name: string;
  privilege: RosterPrivilege;
  isRegularPioneer: boolean;
  isElder?: boolean;
  participantId?: string;
}

interface EditableGroupDraft {
  groupNumber: number;
  name: string;
  overseerName: string;
  assistantName: string;
  memberKeys: string[];
}

export const ServiceReportsTab: React.FC<ServiceReportsTabProps> = ({
  simpleMode = false,
  isElder,
  isAdmin = false,
  participants,
  trashedParticipants = [],
  participantPhones = {},
  participantS21Meta = {},
  onLoadParticipantPhone,
  onLoadParticipantS21Meta,
  onLoadBatchParticipantS21Meta,
  onSaveParticipantS21Meta,
  reports,
  fieldGroups,
  groupVisits = [],
  meetingAttendance = [],
  initialMonth,
  initialGroupNumber,
  onSaveReport,
  onUpdateReport,
  onDeleteReport,
  onSaveParticipant,
  onDeleteParticipant,
  onRestoreParticipant,
  onPermanentDeleteParticipant,
  onRenameRosterPerson,
  onBulkUpdatePrivileges,
  onConfirmReports,
  onSaveFieldGroups,
  onSaveGroupVisit,
  onDeleteGroupVisit,
  onSaveAttendance,
  onDeleteAttendance,
}) => {
  const defaultMonth = useMemo(() => {
    if (initialMonth && MONTHS_LIST.some((m) => m.value === initialMonth)) {
      return initialMonth;
    }
    return getDefaultReportMonth();
  }, [initialMonth]);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [trackingMonth, setTrackingMonth] = useState<string>(defaultMonth);

  const [publisherName, setPublisherName] = useState('');
  const [publisherMenuOpen, setPublisherMenuOpen] = useState(false);
  const [participated, setParticipated] = useState<boolean | null>(null);
  const [hours, setHours] = useState<number>(0);
  const [bibleStudies, setBibleStudies] = useState<number>(0);
  const [isAuxiliaryPioneer, setIsAuxiliaryPioneer] = useState<boolean>(false);
  const [observations, setObservations] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [simpleSubmittedDone, setSimpleSubmittedDone] = useState(false);

  const [activeSection, setActiveSection] = useState<ElderReportsSection>('relatorios');
  const [reviewTab, setReviewTab] = useState<ReviewViewTab>('acompanhamento');
  const effectiveReviewTab: ReviewViewTab = isElder ? reviewTab : 'fila';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [privilegeFilter, setPrivilegeFilter] = useState<RosterPrivilegeFilter>('todos');
  const [groupFilter, setGroupFilter] = useState<'todos' | 'sem_grupo' | number>(
    initialGroupNumber && initialGroupNumber >= 1 && initialGroupNumber <= 5
      ? initialGroupNumber
      : 'todos'
  );
  const [filterMonth, setFilterMonth] = useState<string>('todos');
  const [searchTerm, setSearchTerm] = useState('');

  // 5 Groups & WhatsApp reminder controls
  const [includePendingNamesInMsg, setIncludePendingNamesInMsg] = useState<boolean>(true);
  const [copiedGroupNum, setCopiedGroupNum] = useState<number | 'all' | 'link' | null>(null);
  const [showGroupEditor, setShowGroupEditor] = useState(false);
  const [groupDrafts, setGroupDrafts] = useState<EditableGroupDraft[]>([]);
  const [groupEditorSearch, setGroupEditorSearch] = useState('');
  const [groupEditorFilter, setGroupEditorFilter] = useState<'todos' | 'sem_grupo' | number>(
    'todos'
  );
  const [savingGroups, setSavingGroups] = useState(false);
  const [confirmingReports, setConfirmingReports] = useState(false);
  const [importingCsvMsg, setImportingCsvMsg] = useState<string | null>(null);
  const [confirmRosterDeleteKey, setConfirmRosterDeleteKey] = useState<string | null>(null);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [trashPublisherTarget, setTrashPublisherTarget] = useState<{
    participantId: string;
    name: string;
    privilegeText?: string;
    groupName?: string;
  } | null>(null);
  const [movingToTrash, setMovingToTrash] = useState(false);

  // Add & save new publisher directly in Lista / Form
  const [addingPerson, setAddingPerson] = useState<{
    name: string;
    category: ParticipantCategory;
    isRegularPioneer: boolean;
    groupNumber: number | null;
  } | null>(null);
  const [savingAddedPerson, setSavingAddedPerson] = useState(false);

  // Privileges manager modal (Anciãos, Servos Ministeriais, Pioneiros Regulares)
  const [showPrivilegesModal, setShowPrivilegesModal] = useState(false);
  const [privilegeDrafts, setPrivilegeDrafts] = useState<
    Record<string, { category: ParticipantCategory; isRegularPioneer: boolean }>
  >({});
  const [privModalSearch, setPrivModalSearch] = useState('');
  const [privModalFilter, setPrivModalFilter] = useState<
    'todos' | 'pioneiro' | 'anciao' | 'anciao_pioneiro' | 'servo_ministerial'
  >('todos');
  const [savingPrivileges, setSavingPrivileges] = useState(false);

  // Edit / fix wrong name in Lista / Roster
  const [editingRosterPerson, setEditingRosterPerson] = useState<{
    participantId?: string;
    oldName: string;
    newName: string;
    newCategory: ParticipantCategory;
    isRegularPioneer: boolean;
  } | null>(null);
  const [savingRosterRename, setSavingRosterRename] = useState(false);

  // Edit / fix submitted report in Lançados / unmatched reports
  const [editingReport, setEditingReport] = useState<{
    id: string;
    publisherName: string;
    month: string;
    participated: boolean;
    hours: number;
    creditHours: number;
    bibleStudies: number;
    isAuxiliaryPioneer: boolean;
    observations: string;
    status: 'unico' | 'duplicado';
  } | null>(null);
  const [editReportMenuOpen, setEditReportMenuOpen] = useState(false);
  const [savingReportEdit, setSavingReportEdit] = useState(false);

  const formCardRef = useRef<HTMLDivElement>(null);
  const hoursInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const canonicalRoster = useMemo<RosterEntry[]>(() => {
    const activeFromDb = participants.filter((p) => p.active);
    const byKey = new Map<string, RosterEntry>();

    const elderSet = new Set(OFFICIAL_ELDERS.map((n) => canonicalPublisherKey(n)));
    const servantSet = new Set(OFFICIAL_MINISTERIAL_SERVANTS.map((n) => canonicalPublisherKey(n)));

    const trashedKeySet = new Set(
      trashedParticipants.map((t) => canonicalPublisherKey(t.name)).filter(Boolean)
    );

    if (activeFromDb.length >= 13) {
      for (const p of activeFromDb) {
        const key = canonicalPublisherKey(p.name);
        if (!key || byKey.has(key) || REMOVED_OFFICIAL_NAMES.has(key)) continue;
        const isRegularPioneer =
          typeof p.isRegularPioneer === 'boolean'
            ? p.isRegularPioneer
            : REGULAR_PIONEER_KEYS.has(key);
        const isElderRole = p.category === 'anciao';
        const isServantRole = p.category === 'servo_ministerial';
        let privilege: RosterPrivilege = 'Publicador';
        if (isElderRole) {
          privilege = 'Ancião';
        } else if (isServantRole) {
          privilege = 'Servo Ministerial';
        } else if (isRegularPioneer) {
          privilege = 'Pioneiro Regular';
        }
        byKey.set(key, {
          key,
          name: p.name.trim(),
          privilege,
          isRegularPioneer,
          isElder: isElderRole,
          participantId: p.id,
        });
      }
    } else {
      for (const name of OFFICIAL_ELDERS) {
        const key = canonicalPublisherKey(name);
        if (trashedKeySet.has(key)) continue;
        const isRegularPioneer = REGULAR_PIONEER_KEYS.has(key);
        byKey.set(key, {
          key,
          name,
          privilege: 'Ancião',
          isRegularPioneer,
          isElder: true,
        });
      }
      for (const name of OFFICIAL_MINISTERIAL_SERVANTS) {
        const key = canonicalPublisherKey(name);
        if (!byKey.has(key) && !trashedKeySet.has(key)) {
          byKey.set(key, {
            key,
            name,
            privilege: 'Servo Ministerial',
            isRegularPioneer: false,
            isElder: false,
          });
        }
      }
      for (const name of OFFICIAL_PUBLISHERS) {
        const key = canonicalPublisherKey(name);
        if (!byKey.has(key) && !trashedKeySet.has(key)) {
          const isRegularPioneer = REGULAR_PIONEER_KEYS.has(key);
          byKey.set(key, {
            key,
            name,
            privilege: isRegularPioneer ? 'Pioneiro Regular' : 'Publicador',
            isRegularPioneer,
            isElder: false,
          });
        }
      }
    }

    return Array.from(byKey.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
    );
  }, [participants, trashedParticipants]);

  // Normalized 5 groups (always 1..5, merging Firestore saved data)
  const resolvedGroups = useMemo<EditableGroupDraft[]>(() => {
    const byNum = new Map(fieldGroups.map((g) => [g.groupNumber, g]));
    return [1, 2, 3, 4, 5].map((num) => {
      const saved = byNum.get(num);
      const rawKeys = Array.isArray(saved?.memberKeys) ? saved.memberKeys : [];
      return {
        groupNumber: num,
        name: resolveFieldGroupName(num, saved?.name),
        overseerName: saved?.overseerName?.trim() || '',
        assistantName: saved?.assistantName?.trim() || '',
        memberKeys: Array.from(
          new Set(rawKeys.map((k) => canonicalPublisherKey(k)).filter(Boolean))
        ),
      };
    });
  }, [fieldGroups]);

  const publisherGroupMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of resolvedGroups) {
      for (const key of g.memberKeys) {
        const canon = canonicalPublisherKey(key);
        if (canon && !map.has(canon)) {
          map.set(canon, g.groupNumber);
        }
      }
    }
    return map;
  }, [resolvedGroups]);

  const normalizedPublisherKey = canonicalPublisherKey(publisherName);

  const matchedRosterEntry = useMemo(
    () => canonicalRoster.find((p) => p.key === normalizedPublisherKey) ?? null,
    [canonicalRoster, normalizedPublisherKey]
  );

  const filteredRosterChoices = useMemo(() => {
    const q = normalizeHeaderName(publisherName);
    if (!q) return canonicalRoster;
    return canonicalRoster.filter((entry) => normalizeHeaderName(entry.name).includes(q));
  }, [canonicalRoster, publisherName]);

  const existingDuplicate = useMemo(() => {
    if (!normalizedPublisherKey) return false;
    return reports.some(
      (r) =>
        r.month === selectedMonth &&
        canonicalPublisherKey(r.publisherName) === normalizedPublisherKey
    );
  }, [reports, selectedMonth, normalizedPublisherKey]);

  const reportCounts = useMemo(() => {
    const counts = new Map<string, number>();
    reports.forEach((r) => {
      const key = `${r.month}::${canonicalPublisherKey(r.publisherName)}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [reports]);

  const isReportDuplicate = (r: ServiceReport) => {
    const key = `${r.month}::${canonicalPublisherKey(r.publisherName)}`;
    return r.status === 'duplicado' || (reportCounts.get(key) || 0) > 1;
  };

  const duplicateCount = useMemo(
    () => reports.filter((r) => isReportDuplicate(r)).length,
    [reports, reportCounts]
  );

  // Months that actually have reports stored in shared Firestore
  const activeMonthsSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      if (!r.month) continue;
      map.set(r.month, (map.get(r.month) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, count]) => ({
        month,
        count,
        label: MONTHS_LIST.find((m) => m.value === month)?.label ?? month,
      }));
  }, [reports]);

  const monthReports = useMemo(
    () => reports.filter((r) => r.month === trackingMonth),
    [reports, trackingMonth]
  );

  const reportsByPublisherKey = useMemo(() => {
    const map = new Map<string, ServiceReport[]>();
    for (const r of monthReports) {
      const key = canonicalPublisherKey(r.publisherName);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    }
    return map;
  }, [monthReports]);

  const rosterKeySet = useMemo(
    () => new Set(canonicalRoster.map((entry) => entry.key)),
    [canonicalRoster]
  );

  const unmatchedMonthReports = useMemo(
    () =>
      monthReports.filter((r) => {
        const k = canonicalPublisherKey(r.publisherName);
        return !k || !rosterKeySet.has(k);
      }),
    [monthReports, rosterKeySet]
  );

  const rosterRows = useMemo(() => {
    return canonicalRoster.map((entry, idx) => {
      const matched = reportsByPublisherKey.get(entry.key) ?? [];
      const latestReport = matched[matched.length - 1] ?? null;
      const groupNumber = publisherGroupMap.get(entry.key) ?? null;
      return {
        index: idx + 1,
        ...entry,
        groupNumber,
        matchedReports: matched,
        latestReport,
        received: matched.length > 0,
        hasDuplicate: matched.length > 1 || matched.some((r) => r.status === 'duplicado'),
      };
    });
  }, [canonicalRoster, reportsByPublisherKey, publisherGroupMap]);

  const groupSummaries = useMemo(() => {
    return resolvedGroups.map((g) => {
      const members = rosterRows.filter((r) => r.groupNumber === g.groupNumber);
      const received = members.filter((r) => r.received);
      const pending = members.filter((r) => !r.received);
      return {
        ...g,
        total: members.length,
        receivedCount: received.length,
        pendingCount: pending.length,
        pendingNames: pending.map((p) => p.name),
      };
    });
  }, [resolvedGroups, rosterRows]);

  const stats = useMemo(() => {
    const totalRegistered = rosterRows.length;
    const receivedRows = rosterRows.filter((r) => r.received);
    const receivedCount = receivedRows.length;
    const pendingCount = Math.max(0, totalRegistered - receivedCount);
    const participatedCount = receivedRows.filter((r) => r.latestReport?.participated).length;
    const pct = totalRegistered > 0 ? (receivedCount / totalRegistered) * 100 : 0;

    const regularPioneerRosterCount = rosterRows.filter((r) => r.isRegularPioneer).length;
    const nonRegularRosterCount = Math.max(0, totalRegistered - regularPioneerRosterCount);

    const uniqueByKey = new Map<string, ServiceReport>();
    for (const r of monthReports) {
      uniqueByKey.set(canonicalPublisherKey(r.publisherName), r);
    }
    let auxPioneerCount = 0;
    let totalHours = 0;
    let totalStudies = 0;
    uniqueByKey.forEach((r) => {
      if (r.isAuxiliaryPioneer) auxPioneerCount += 1;
      totalHours += Number(r.hours) || 0;
      totalStudies += Number(r.bibleStudies) || 0;
    });

    return {
      totalRegistered,
      receivedCount,
      pendingCount,
      participatedCount,
      pctFormatted: pct.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      regularPioneerRosterCount,
      nonRegularRosterCount,
      auxPioneerCount,
      totalHours,
      totalStudies,
      monthEntriesCount: monthReports.length,
    };
  }, [rosterRows, monthReports]);

  const filteredRosterRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rosterRows.filter((row) => {
      if (statusFilter === 'recebidas' && !row.received) return false;
      if (statusFilter === 'pendentes' && row.received) return false;
      if (privilegeFilter !== 'todos') {
        if (privilegeFilter === 'Ancião e Pioneiro Regular' && !(row.isElder && row.isRegularPioneer)) {
          return false;
        }
        if (privilegeFilter === 'Pioneiro Regular' && !row.isRegularPioneer) return false;
        if (privilegeFilter === 'Ancião' && !(row.privilege === 'Ancião' || row.isElder)) return false;
        if (privilegeFilter === 'Servo Ministerial' && row.privilege !== 'Servo Ministerial') return false;
        if (
          privilegeFilter === 'Publicador' &&
          (row.privilege !== 'Publicador' || row.isRegularPioneer || row.isElder)
        ) {
          return false;
        }
      }
      if (groupFilter === 'sem_grupo' && row.groupNumber !== null) return false;
      if (typeof groupFilter === 'number' && row.groupNumber !== groupFilter) return false;
      if (q && !row.name.toLowerCase().includes(q) && !row.privilege.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rosterRows, statusFilter, privilegeFilter, groupFilter, searchTerm]);

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return reports
      .filter((r) => {
        if (filterMonth !== 'todos' && r.month !== filterMonth) return false;
        if (q && !r.publisherName.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.month.localeCompare(a.month));
  }, [reports, filterMonth, searchTerm]);

  const trackingMonthLabel =
    MONTHS_LIST.find((m) => m.value === trackingMonth)?.label ?? trackingMonth;

  const unconfirmedMonthReports = useMemo(
    () => monthReports.filter((r) => !r.secretaryReceived),
    [monthReports]
  );

  const unconfirmedFilteredReports = useMemo(
    () => filteredReports.filter((r) => !r.secretaryReceived),
    [filteredReports]
  );

  const myConfirmedReportsCount = useMemo(
    () => reports.filter((r) => Boolean(r.secretaryReceived)).length,
    [reports]
  );

  const buildReportLink = (_groupNum?: number) => {
    const base = getSyncedAppBaseUrl();
    return `${base}/enviar-relatorio`;
  };

  const buildGroupWhatsAppMessage = (groupNum: number) => {
    const g = groupSummaries.find((item) => item.groupNumber === groupNum);
    const groupTitle = resolveFieldGroupName(groupNum, g?.name);
    const overseerNote = g?.overseerName ? ` (${g.overseerName})` : '';
    const link = buildReportLink();

    const lines: string[] = [
      `Olá, irmãos do *${groupTitle}*${overseerNote}!`,
      ``,
      `Lembrete carinhoso para o envio do *Relatório de Serviço de Campo* referente a *${trackingMonthLabel}*.`,
      ``,
      `Toque no link único abaixo para enviar seu relatório:`,
      link,
    ];

    if (includePendingNamesInMsg && g && g.total > 0) {
      if (g.pendingNames.length === 0) {
        lines.push('', '✅ Todos os irmãos deste grupo já enviaram o relatório deste mês!');
      } else {
        lines.push(
          '',
          `Ainda aguardando (${g.pendingNames.length}):`,
          ...g.pendingNames.slice(0, 25).map((name) => `• ${name}`)
        );
        if (g.pendingNames.length > 25) {
          lines.push(`... e mais ${g.pendingNames.length - 25} irmão(s).`);
        }
      }
    }

    lines.push('', 'Muito obrigado! Congregação José dos Reis.');
    return lines.join('\n');
  };

  const buildAllGroupsBroadcastMessage = () => {
    const link = buildReportLink();
    const lines: string[] = [
      `*Congregação José dos Reis — Relatório de Serviço (${trackingMonthLabel})*`,
      ``,
      `Irmãos dos *5 Grupos de Serviço*, já está aberto o envio do relatório de *${trackingMonthLabel}*.`,
      `Por favor, enviem pelo link único abaixo:`,
      link,
    ];

    const anyAssigned = groupSummaries.some((g) => g.total > 0);
    if (anyAssigned) {
      lines.push('', '*Resumo atual por Grupo:*');
      groupSummaries.forEach((g) => {
        if (g.total > 0) {
          lines.push(
            `• *${g.name}*: ${g.receivedCount}/${g.total} recebidos (${g.pendingCount} pendentes)`
          );
        }
      });
    }
    return lines.join('\n');
  };

  const handleCopyGroupMessage = async (groupNum: number | 'all' | 'link') => {
    const text =
      groupNum === 'link'
        ? buildReportLink()
        : groupNum === 'all'
        ? buildAllGroupsBroadcastMessage()
        : buildGroupWhatsAppMessage(groupNum);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedGroupNum(groupNum);
      setTimeout(() => setCopiedGroupNum((prev) => (prev === groupNum ? null : prev)), 2500);
    } catch {
      // Fallback via prompt-free WhatsApp share
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.location.assign(waUrl);
    }
  };

  const handleOpenGroupWhatsApp = (groupNum: number | 'all') => {
    const text =
      groupNum === 'all'
        ? buildAllGroupsBroadcastMessage()
        : buildGroupWhatsAppMessage(groupNum);
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const linkEl = document.createElement('a');
    linkEl.href = waUrl;
    linkEl.target = '_blank';
    linkEl.rel = 'noopener noreferrer';
    document.body.appendChild(linkEl);
    linkEl.click();
    document.body.removeChild(linkEl);
  };

  const handleRemindIndividual = async (row: (typeof rosterRows)[number]) => {
    let rawPhone = row.participantId ? participantPhones[row.participantId] || '' : '';
    if (!rawPhone && row.participantId && onLoadParticipantPhone) {
      try {
        rawPhone = await onLoadParticipantPhone(row.participantId);
      } catch {
        rawPhone = '';
      }
    }
    const digits = rawPhone.replace(/\D/g, '');
    const intlPhone =
      digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits.length >= 12 ? digits : '';
    const link = buildReportLink(row.groupNumber ?? undefined);
    const message = [
      `Olá, ${row.name.split(' ')[0]}! Tudo bem?`,
      ``,
      `Lembrete carinhoso do seu *Relatório de Serviço de Campo* de *${trackingMonthLabel}* (Congregação José dos Reis - Nº 32078).`,
      ``,
      `Você pode preencher e enviar em menos de 1 minuto pelo link:`,
      link,
      ``,
      `Muito obrigado pelo seu zelo e colaboração!`,
    ].join('\n');

    const waUrl = intlPhone
      ? `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    const linkEl = document.createElement('a');
    linkEl.href = waUrl;
    linkEl.target = '_blank';
    linkEl.rel = 'noopener noreferrer';
    document.body.appendChild(linkEl);
    linkEl.click();
    document.body.removeChild(linkEl);
  };

  const handleSendReceiptWhatsApp = async (
    targetPublisherName: string,
    monthCode: string,
    participantId?: string
  ) => {
    const resolvedParticipantId =
      participantId ||
      canonicalRoster.find((p) => p.key === canonicalPublisherKey(targetPublisherName))
        ?.participantId;

    let rawPhone = resolvedParticipantId ? participantPhones[resolvedParticipantId] || '' : '';
    if (!rawPhone && resolvedParticipantId && onLoadParticipantPhone) {
      try {
        rawPhone = await onLoadParticipantPhone(resolvedParticipantId);
      } catch {
        rawPhone = '';
      }
    }
    const digits = rawPhone.replace(/\D/g, '');
    const intlPhone =
      digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits.length >= 12 ? digits : '';

    const monthLabel = MONTHS_LIST.find((m) => m.value === monthCode)?.label ?? monthCode;
    const firstName = targetPublisherName.trim().split(' ')[0] || 'irmão(ã)';
    const message = `Olá, ${firstName}! Confirmando que o secretário recebeu seu relatório de serviço de ${monthLabel}. Muito obrigado!`;

    const waUrl = intlPhone
      ? `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    const linkEl = document.createElement('a');
    linkEl.href = waUrl;
    linkEl.target = '_blank';
    linkEl.rel = 'noopener noreferrer';
    document.body.appendChild(linkEl);
    linkEl.click();
    document.body.removeChild(linkEl);
  };

  const handleConfirmReportList = async (
    targetReports: ServiceReport[],
    monthLabelOverride?: string
  ) => {
    if (!onConfirmReports || targetReports.length === 0) return;
    setConfirmingReports(true);
    try {
      await onConfirmReports(targetReports, monthLabelOverride ?? trackingMonthLabel);
    } finally {
      setConfirmingReports(false);
    }
  };

  const openGroupEditorModal = () => {
    setGroupDrafts(
      resolvedGroups.map((g) => ({
        ...g,
        memberKeys: [...g.memberKeys],
      }))
    );
    setGroupEditorSearch('');
    setGroupEditorFilter('todos');
    setShowGroupEditor(true);
  };

  const assignMemberToGroupDraft = (memberKey: string, targetGroupNum: number | null) => {
    const canon = canonicalPublisherKey(memberKey);
    setGroupDrafts((prev) =>
      prev.map((g) => {
        const without = g.memberKeys.filter((k) => canonicalPublisherKey(k) !== canon);
        if (targetGroupNum === g.groupNumber) {
          return { ...g, memberKeys: [...without, canon] };
        }
        return { ...g, memberKeys: without };
      })
    );
  };

  const handleQuickChangeGroup = async (memberKey: string, targetGroupNum: number | null) => {
    const canon = canonicalPublisherKey(memberKey);
    const updated = resolvedGroups.map((g) => {
      const without = g.memberKeys.filter((k) => canonicalPublisherKey(k) !== canon);
      if (targetGroupNum === g.groupNumber) {
        return { ...g, memberKeys: [...without, canon] };
      }
      return { ...g, memberKeys: without };
    });
    await onSaveFieldGroups(updated);
  };

  const openAddPersonModal = (prefillName = '') => {
    setAddingPerson({
      name: prefillName.trim(),
      category: 'estudante',
      isRegularPioneer: false,
      groupNumber: typeof groupFilter === 'number' ? groupFilter : null,
    });
  };

  const handleSaveAddedPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingPerson || !onSaveParticipant) return;
    const cleanName = addingPerson.name.trim().slice(0, 120);
    if (cleanName.length < 2) return;
    setSavingAddedPerson(true);
    try {
      const allowedParts: AllowedPartKey[] =
        addingPerson.category === 'anciao'
          ? ['presidente', 'oracao', 'tesouros', 'joias', 'vida_crista', 'estudo_dirigente', 'estudo_leitor']
          : addingPerson.category === 'servo_ministerial'
          ? ['oracao', 'tesouros', 'joias', 'vida_crista', 'estudo_leitor']
          : ['leitura', 'ministerio'];

      await onSaveParticipant({
        name: cleanName,
        category: addingPerson.category,
        active: true,
        allowedParts,
        isRegularPioneer: addingPerson.isRegularPioneer,
      });

      if (addingPerson.groupNumber !== null) {
        await handleQuickChangeGroup(canonicalPublisherKey(cleanName), addingPerson.groupNumber);
      }

      if (publisherName.trim() && canonicalPublisherKey(publisherName) === canonicalPublisherKey(cleanName)) {
        setPublisherName(cleanName);
        setPublisherMenuOpen(false);
      }
      setAddingPerson(null);
    } finally {
      setSavingAddedPerson(false);
    }
  };

  const openPrivilegesModal = () => {
    const initial: Record<string, { category: ParticipantCategory; isRegularPioneer: boolean }> = {};
    for (const entry of canonicalRoster) {
      initial[entry.key] = {
        category: entry.isElder
          ? 'anciao'
          : entry.privilege === 'Servo Ministerial'
          ? 'servo_ministerial'
          : 'estudante',
        isRegularPioneer: entry.isRegularPioneer,
      };
    }
    setPrivilegeDrafts(initial);
    setPrivModalSearch('');
    setPrivModalFilter('todos');
    setShowPrivilegesModal(true);
  };

  const privilegeModalSummary = useMemo(() => {
    let elders = 0;
    let servants = 0;
    let pioneers = 0;
    let elderPioneers = 0;
    let changedCount = 0;

    for (const entry of canonicalRoster) {
      const draft = privilegeDrafts[entry.key];
      const cat: ParticipantCategory =
        draft?.category ??
        (entry.isElder
          ? 'anciao'
          : entry.privilege === 'Servo Ministerial'
          ? 'servo_ministerial'
          : 'estudante');
      const isPion = draft ? draft.isRegularPioneer : entry.isRegularPioneer;

      if (cat === 'anciao') elders += 1;
      if (cat === 'servo_ministerial') servants += 1;
      if (isPion) pioneers += 1;
      if (cat === 'anciao' && isPion) elderPioneers += 1;

      const origCat: ParticipantCategory = entry.isElder
        ? 'anciao'
        : entry.privilege === 'Servo Ministerial'
        ? 'servo_ministerial'
        : 'estudante';
      if (draft && (draft.category !== origCat || draft.isRegularPioneer !== entry.isRegularPioneer)) {
        changedCount += 1;
      }
    }

    return { elders, servants, pioneers, elderPioneers, changedCount };
  }, [canonicalRoster, privilegeDrafts]);

  const filteredPrivilegeModalRoster = useMemo(() => {
    const q = privModalSearch.trim().toLowerCase();
    return canonicalRoster.filter((entry) => {
      const draft = privilegeDrafts[entry.key];
      const cat: ParticipantCategory =
        draft?.category ??
        (entry.isElder
          ? 'anciao'
          : entry.privilege === 'Servo Ministerial'
          ? 'servo_ministerial'
          : 'estudante');
      const isPion = draft ? draft.isRegularPioneer : entry.isRegularPioneer;

      if (privModalFilter === 'pioneiro' && !isPion) return false;
      if (privModalFilter === 'anciao' && cat !== 'anciao') return false;
      if (privModalFilter === 'anciao_pioneiro' && !(cat === 'anciao' && isPion)) return false;
      if (privModalFilter === 'servo_ministerial' && cat !== 'servo_ministerial') return false;
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [canonicalRoster, privilegeDrafts, privModalFilter, privModalSearch]);

  const handleSavePrivilegesModal = async () => {
    if (!onBulkUpdatePrivileges) return;
    const updates: Array<{
      participantId?: string;
      name: string;
      category: ParticipantCategory;
      isRegularPioneer: boolean;
    }> = [];

    for (const entry of canonicalRoster) {
      const draft = privilegeDrafts[entry.key];
      if (!draft) continue;
      const origCat: ParticipantCategory = entry.isElder
        ? 'anciao'
        : entry.privilege === 'Servo Ministerial'
        ? 'servo_ministerial'
        : 'estudante';
      if (draft.category !== origCat || draft.isRegularPioneer !== entry.isRegularPioneer) {
        updates.push({
          participantId: entry.participantId,
          name: entry.name,
          category: draft.category,
          isRegularPioneer: draft.isRegularPioneer,
        });
      }
    }

    if (updates.length === 0) {
      setShowPrivilegesModal(false);
      return;
    }

    setSavingPrivileges(true);
    try {
      await onBulkUpdatePrivileges(updates);
      setShowPrivilegesModal(false);
    } finally {
      setSavingPrivileges(false);
    }
  };

  const handleAutoSplitGroups = () => {
    const buckets: string[][] = [[], [], [], [], []];
    canonicalRoster.forEach((entry, idx) => {
      buckets[idx % 5].push(entry.key);
    });
    setGroupDrafts((prev) =>
      prev.map((g, idx) => ({
        ...g,
        memberKeys: buckets[idx] || [],
      }))
    );
  };

  const handleSaveGroupEditor = async () => {
    setSavingGroups(true);
    try {
      await onSaveFieldGroups(groupDrafts);
      setShowGroupEditor(false);
    } finally {
      setSavingGroups(false);
    }
  };

  const handleImportCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportingCsvMsg(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseSpreadsheetReports({
        buffer,
        fileName: file.name,
        fallbackMonth: trackingMonth,
      });

      if (parsed.error) {
        setImportingCsvMsg(parsed.error);
        return;
      }

      if (parsed.rows.length === 0) {
        setImportingCsvMsg(
          parsed.skippedPending > 0
            ? `Nenhuma alteração ou novo relatório encontrado (${parsed.skippedPending} linha(s) pendente(s) sem dados).`
            : 'A planilha não possui linhas de relatório preenchidas para importar.'
        );
        return;
      }

      const rosterNameByKey = new Map<string, string>(
        canonicalRoster.map((r) => [r.key, r.name])
      );
      const existingByKey = new Map<string, ServiceReport>();
      for (const r of reports) {
        const k = `${r.month}::${canonicalPublisherKey(r.publisherName)}`;
        if (!existingByKey.has(k)) {
          existingByKey.set(k, r);
        }
      }

      let importedCount = 0;
      let updatedCount = 0;
      let unchangedCount = 0;

      for (const row of parsed.rows) {
        const canonPub = canonicalPublisherKey(row.publisherName);
        if (!canonPub) continue;
        const resolvedDisplayName = rosterNameByKey.get(canonPub) ?? row.publisherName;
        const pubMonthKey = `${row.month}::${canonPub}`;
        const existing = existingByKey.get(pubMonthKey);

        if (!existing) {
          await onSaveReport({
            publisherName: resolvedDisplayName.slice(0, 120),
            month: row.month,
            participated: row.participated,
            hours: row.hours,
            bibleStudies: row.bibleStudies,
            isAuxiliaryPioneer: row.isAuxiliaryPioneer,
            observations: row.observations,
            status: 'unico',
          });
          existingByKey.set(pubMonthKey, {
            id: `imported-${pubMonthKey}`,
            uid: '',
            publisherName: resolvedDisplayName,
            month: row.month,
            participated: row.participated,
            hours: row.hours,
            bibleStudies: row.bibleStudies,
            isAuxiliaryPioneer: row.isAuxiliaryPioneer,
            observations: row.observations,
            status: 'unico',
          });
          importedCount += 1;
        } else if (onUpdateReport && !existing.id.startsWith('imported-')) {
          const changed =
            Boolean(existing.participated) !== row.participated ||
            (Number(existing.hours) || 0) !== row.hours ||
            (Number(existing.bibleStudies) || 0) !== row.bibleStudies ||
            Boolean(existing.isAuxiliaryPioneer) !== row.isAuxiliaryPioneer ||
            (existing.observations || '').trim() !== row.observations.trim();

          if (changed) {
            await onUpdateReport(existing.id, {
              participated: row.participated,
              hours: row.hours,
              bibleStudies: row.bibleStudies,
              isAuxiliaryPioneer: row.isAuxiliaryPioneer,
              observations: row.observations,
            });
            updatedCount += 1;
          } else {
            unchangedCount += 1;
          }
        } else {
          unchangedCount += 1;
        }
      }

      const parts: string[] = [];
      if (importedCount > 0) parts.push(`${importedCount} novo(s)`);
      if (updatedCount > 0) parts.push(`${updatedCount} atualizado(s)`);
      if (unchangedCount > 0) parts.push(`${unchangedCount} sem alteração`);
      if (parsed.skippedPending > 0) parts.push(`${parsed.skippedPending} pendente(s)`);

      setImportingCsvMsg(
        importedCount > 0 || updatedCount > 0
          ? `Planilha sincronizada com sucesso: ${parts.join(' · ')}.`
          : `Nenhuma novidade para gravar (${parts.join(' · ')}).`
      );
      setTimeout(() => setImportingCsvMsg(null), 7000);
    } catch (err) {
      console.error('Erro ao importar planilha Excel/CSV:', err);
      setImportingCsvMsg(
        'Não foi possível ler esta planilha. Use um arquivo Excel (.xlsx, .xls) ou CSV válido.'
      );
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedName = matchedRosterEntry?.name || publisherName.trim();
    if (!resolvedName || resolvedName.length < 2) {
      setFormError('Selecione o nome do publicador na lista.');
      setPublisherMenuOpen(true);
      return;
    }

    if (simpleMode && !matchedRosterEntry && resolvedName.length < 3) {
      setFormError('Por favor, selecione seu nome na lista ou digite seu nome completo.');
      setPublisherMenuOpen(true);
      return;
    }

    if (participated === null) {
      setFormError('Por favor, responda Sim ou Não em: Participou da pregação neste mês?');
      return;
    }

    setSubmitting(true);
    setSuccessMsg(null);
    try {
      const status = existingDuplicate ? 'duplicado' : 'unico';
      await onSaveReport({
        publisherName: resolvedName,
        month: selectedMonth,
        participated,
        hours: Number(hours) || 0,
        bibleStudies: Number(bibleStudies) || 0,
        isAuxiliaryPioneer,
        observations: observations.trim(),
        status,
      });

      setTrackingMonth(selectedMonth);
      setSuccessMsg(
        existingDuplicate
          ? 'Relatório enviado com aviso de DUPLICIDADE! Quando o secretário confirmar o recebimento, você verá a confirmação aqui e em Notificações.'
          : 'Relatório enviado com sucesso. Obrigado por colaborar!'
      );
      if (simpleMode) {
        setSimpleSubmittedDone(true);
      }
      setPublisherName('');
      setPublisherMenuOpen(false);
      setParticipated(null);
      setHours(0);
      setBibleStudies(0);
      setIsAuxiliaryPioneer(false);
      setObservations('');
      if (!simpleMode) {
        setTimeout(() => setSuccessMsg(null), 6000);
      }
    } catch (err) {
      console.error('Erro ao enviar relatório:', err);
      setFormError('Não foi possível enviar o relatório. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRegister = (name: string) => {
    setPublisherName(name);
    setPublisherMenuOpen(false);
    setFormError(null);
    setSelectedMonth(trackingMonth);
    setParticipated(true);
    setHours(0);
    setBibleStudies(0);
    setIsAuxiliaryPioneer(false);
    setObservations('');
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => hoursInputRef.current?.focus(), 250);
  };

  const openReportEditor = (report: ServiceReport) => {
    setEditingReport({
      id: report.id,
      publisherName: report.publisherName,
      month: report.month,
      participated: Boolean(report.participated),
      hours: Number(report.hours) || 0,
      creditHours: Number(report.creditHours) || 0,
      bibleStudies: Number(report.bibleStudies) || 0,
      isAuxiliaryPioneer: Boolean(report.isAuxiliaryPioneer),
      observations: report.observations || '',
      status: report.status === 'duplicado' ? 'duplicado' : 'unico',
    });
    setEditReportMenuOpen(false);
  };

  const handleSaveReportEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport || !onUpdateReport || editingReport.publisherName.trim().length < 2) return;
    setSavingReportEdit(true);
    try {
      await onUpdateReport(editingReport.id, {
        publisherName: editingReport.publisherName.trim().slice(0, 120),
        month: editingReport.month,
        participated: editingReport.participated,
        hours: Math.max(0, Math.min(500, Number(editingReport.hours) || 0)),
        creditHours: Math.max(0, Math.min(500, Number(editingReport.creditHours) || 0)),
        bibleStudies: Math.max(0, Math.min(200, Number(editingReport.bibleStudies) || 0)),
        isAuxiliaryPioneer: editingReport.isAuxiliaryPioneer,
        observations: editingReport.observations.trim().slice(0, 1000),
        status: editingReport.status,
      });
      setEditingReport(null);
    } finally {
      setSavingReportEdit(false);
    }
  };

  const handleSaveRosterRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRosterPerson || !onRenameRosterPerson || editingRosterPerson.newName.trim().length < 2) {
      return;
    }
    setSavingRosterRename(true);
    try {
      await onRenameRosterPerson({
        participantId: editingRosterPerson.participantId,
        oldName: editingRosterPerson.oldName,
        newName: editingRosterPerson.newName.trim(),
        newCategory: editingRosterPerson.newCategory,
        isRegularPioneer: editingRosterPerson.isRegularPioneer,
      });
      setEditingRosterPerson(null);
    } finally {
      setSavingRosterRename(false);
    }
  };

  const editReportRosterChoices = useMemo(() => {
    if (!editingReport) return [];
    const q = normalizeHeaderName(editingReport.publisherName);
    if (!q) return canonicalRoster;
    return canonicalRoster.filter((entry) => normalizeHeaderName(entry.name).includes(q));
  }, [canonicalRoster, editingReport]);

  const exportCsv = () => {
    if (isElder && effectiveReviewTab === 'acompanhamento') {
      const groupTotals = resolvedGroups.map((g) => {
        const membersInGroup = rosterRows.filter((r) => r.groupNumber === g.groupNumber);
        const receivedMembers = membersInGroup.filter((r) => r.received);
        return {
          groupNumber: g.groupNumber,
          name: g.name,
          overseerName: g.overseerName,
          total: membersInGroup.length,
          receivedCount: receivedMembers.length,
          pendingCount: Math.max(0, membersInGroup.length - receivedMembers.length),
          hours: receivedMembers.reduce(
            (acc, r) => acc + (Number(r.latestReport?.hours) || 0),
            0
          ),
          studies: receivedMembers.reduce(
            (acc, r) => acc + (Number(r.latestReport?.bibleStudies) || 0),
            0
          ),
        };
      });

      exportMonthlyReportsToExcel({
        monthCode: trackingMonth,
        monthLabel: trackingMonthLabel,
        rows: filteredRosterRows.map((row) => ({
          index: row.index,
          groupName: row.groupNumber
            ? resolvedGroups.find((g) => g.groupNumber === row.groupNumber)?.name ||
              resolveFieldGroupName(row.groupNumber)
            : 'Sem grupo',
          name: row.name,
          privilegeLabel:
            row.isElder && row.isRegularPioneer
              ? 'Ancião · Pioneiro Regular'
              : row.privilege === 'Servo Ministerial' && row.isRegularPioneer
              ? 'Servo Ministerial · Pioneiro Regular'
              : row.privilege,
          isRegularPioneer: row.isRegularPioneer,
          received: row.received,
          hasDuplicate: row.hasDuplicate,
          secretaryReceived: Boolean(row.latestReport?.secretaryReceived),
          participated: row.latestReport ? row.latestReport.participated : null,
          hours: row.latestReport && row.latestReport.hours > 0 ? row.latestReport.hours : 0,
          bibleStudies:
            row.latestReport && row.latestReport.bibleStudies > 0
              ? row.latestReport.bibleStudies
              : 0,
          isAuxiliaryPioneer: Boolean(row.latestReport?.isAuxiliaryPioneer),
          observations: row.latestReport?.observations || '',
        })),
        groupSummaries: groupTotals,
      });
      return;
    }

    exportLaunchedReportsToExcel({
      filename: `relatorios_ministerio_${selectedMonth}.xlsx`,
      rows: filteredReports.map((r) => ({
        month: r.month,
        publisherName: r.publisherName,
        participated: r.participated,
        hours: r.hours,
        bibleStudies: r.bibleStudies,
        isAuxiliaryPioneer: r.isAuxiliaryPioneer,
        observations: r.observations || '',
        statusLabel: isReportDuplicate(r) ? 'Duplicado' : 'Único',
        secretaryReceived: Boolean(r.secretaryReceived),
      })),
    });
  };

  // Filtered roster for Group Editor Modal
  const groupEditorDraftLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of groupDrafts) {
      for (const k of g.memberKeys) {
        map.set(k, g.groupNumber);
      }
    }
    return map;
  }, [groupDrafts]);

  const filteredEditorRoster = useMemo(() => {
    const q = groupEditorSearch.trim().toLowerCase();
    return canonicalRoster.filter((entry) => {
      const assigned = groupEditorDraftLookup.get(entry.key) ?? null;
      if (groupEditorFilter === 'sem_grupo' && assigned !== null) return false;
      if (typeof groupEditorFilter === 'number' && assigned !== groupEditorFilter) return false;
      if (q && !entry.name.toLowerCase().includes(q) && !entry.privilege.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [canonicalRoster, groupEditorDraftLookup, groupEditorFilter, groupEditorSearch]);

  const renderReportFormBody = () => (
    <>
      {formError && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{formError}</span>
        </div>
      )}

      {successMsg && !simpleMode && (
        <div className="mb-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmitReport} className="space-y-4">
        <div>
          <label
            htmlFor="form-month-select"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Mês de Referência
          </label>
          <select
            id="form-month-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {MONTHS_LIST.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <label
            htmlFor="form-publisher-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Nome · Selecionar Publicador *
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="form-publisher-input"
              type="text"
              value={publisherName}
              onFocus={() => setPublisherMenuOpen(true)}
              onChange={(e) => {
                setPublisherName(e.target.value);
                setPublisherMenuOpen(true);
                setFormError(null);
              }}
              placeholder="Selecionar Publicador (digite seu nome)..."
              autoComplete="off"
              minLength={2}
              maxLength={120}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-16 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
              {publisherName && (
                <button
                  type="button"
                  aria-label="Limpar nome selecionado"
                  onClick={() => {
                    setPublisherName('');
                    setPublisherMenuOpen(true);
                    setFormError(null);
                  }}
                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Abrir lista de publicadores"
                onClick={() => setPublisherMenuOpen((prev) => !prev)}
                className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    publisherMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {matchedRosterEntry ? (
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                Cadastro identificado no sistema
                {publisherGroupMap.get(matchedRosterEntry.key)
                  ? ` · ${resolveFieldGroupName(publisherGroupMap.get(matchedRosterEntry.key)!)}`
                  : ''}
              </span>
            </p>
          ) : (
            isElder &&
            onSaveParticipant &&
            publisherName.trim().length >= 2 && (
              <div className="mt-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-sky-900 dark:text-sky-100 leading-snug">
                  <strong>&ldquo;{publisherName.trim()}&rdquo;</strong> ainda não está na lista.
                </span>
                <button
                  type="button"
                  onClick={() => openAddPersonModal(publisherName)}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 shrink-0" />
                  <span>Salvar nome na lista</span>
                </button>
              </div>
            )
          )}

          {publisherMenuOpen && (
            <div className="mt-1.5 max-h-72 sm:max-h-80 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800 z-20">
              <div className="sticky top-0 bg-slate-50 dark:bg-slate-800/95 backdrop-blur px-3.5 py-2 border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center justify-between">
                <span>{filteredRosterChoices.length} publicadores na congregação</span>
                <span className="text-[10px] text-slate-400">Role para achar seu nome</span>
              </div>
              {filteredRosterChoices.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum publicador encontrado com esse nome.
                </div>
              ) : (
                filteredRosterChoices.map((entry) => {
                  const gNum = publisherGroupMap.get(entry.key);
                  const isSelected = matchedRosterEntry?.key === entry.key;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => {
                        setPublisherName(entry.name);
                        setPublisherMenuOpen(false);
                        setFormError(null);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-semibold'
                          : 'text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{entry.name}</span>
                      {gNum && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {resolveFieldGroupName(gNum)}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {existingDuplicate && !simpleMode && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Aviso de Duplicidade:</span> Este publicador já possui
              um relatório registrado para {selectedMonth}. O envio será marcado como{' '}
              <span className="underline font-semibold">Duplicado</span> para conferência do
              secretário.
            </div>
          </div>
        )}

        <div>
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Participou da pregação neste mês? <span className="text-rose-600">*</span>
          </span>
          <div className="flex gap-4">
            <label className="min-h-[44px] flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="radio"
                name="participated"
                checked={participated === true}
                onChange={() => {
                  setParticipated(true);
                  setFormError(null);
                }}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
              />
              Sim
            </label>
            <label className="min-h-[44px] flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="radio"
                name="participated"
                checked={participated === false}
                onChange={() => {
                  setParticipated(false);
                  setFormError(null);
                }}
                className="w-4 h-4 text-emerald-600 focus:ring-emerald-500"
              />
              Não
            </label>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="form-hours-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 leading-snug"
            >
              Horas (se for pioneiro auxiliar, pioneiro regular, pioneiro especial ou missionário em campo)
            </label>
            <input
              ref={hoursInputRef}
              id="form-hours-input"
              type="number"
              min="0"
              max="250"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="form-studies-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Estudos Bíblicos
            </label>
            <input
              id="form-studies-input"
              type="number"
              min="0"
              max="50"
              value={bibleStudies}
              onChange={(e) => setBibleStudies(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 py-1">
          <input
            type="checkbox"
            id="aux-pioneer"
            checked={isAuxiliaryPioneer}
            onChange={(e) => setIsAuxiliaryPioneer(e.target.checked)}
            className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
          />
          <label
            htmlFor="aux-pioneer"
            className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Pioneiro Auxiliar (Sim)
          </label>
        </div>

        <div>
          <label
            htmlFor="form-obs-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Observações
          </label>
          <textarea
            id="form-obs-input"
            rows={3}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Informações adicionais..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 transition-colors cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Enviando...' : '✅ Enviar Relatório'}
        </button>
      </form>
    </>
  );

  if (simpleMode) {
    return (
      <div className="space-y-4">
        <div
          ref={formCardRef}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl"
        >
          <div className="mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              📱 Relatório Mensal
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Congregação José dos Reis (Nº 32078) · Escolha seu nome e preencha seu relatório (não precisa de senha ou conta).
            </p>
          </div>

          {simpleSubmittedDone ? (
            <div className="py-8 text-center space-y-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  ✅ Relatório enviado com sucesso.
                </h2>
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  Obrigado por colaborar.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto pt-1">
                  Seu relatório já foi gravado direto para o secretário confirmar e conferir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSimpleSubmittedDone(false);
                  setSuccessMsg(null);
                  setFormError(null);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Enviar outro relatório
              </button>
            </div>
          ) : (
            renderReportFormBody()
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-700 to-cyan-800 p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-100/95 mb-1.5 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
              <span>Relatório Congregação · Acompanhamento Mensal</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Relatório de Atividade de Campo
            </h1>
            <p className="text-emerald-100 text-sm mt-1 max-w-2xl">
              Envie relatórios mensais e acompanhe entregas, 5 grupos de serviço, horas, estudos e duplicidades.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isElder && duplicateCount > 0 && (
              <div className="flex items-center gap-2 bg-amber-500/30 border border-amber-300/50 px-4 py-2.5 rounded-xl">
                <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0" />
                <div className="text-xs leading-tight">
                  <p className="font-bold text-amber-100">Atenção do Secretário</p>
                  <p className="text-amber-50 tabular-nums">
                    {duplicateCount} duplicidade(s) detectada(s)
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sub-navigation inside unified Reports Tab (Elders / Secretary) */}
        {isElder && (
          <div className="mt-5 pt-4 border-t border-white/20 flex flex-wrap gap-2">
            {(
              [
                { id: 'relatorios', label: 'Relatórios & 5 Grupos' },
                { id: 'visitas', label: 'Visitas aos Grupos' },
                { id: 'cartoes_s21', label: 'Cartões S-21' },
                { id: 'assistencia', label: 'Assistência (S-88)' },
                { id: 'enviar_relatorio', label: 'Enviar Relatório' },
              ] as { id: ElderReportsSection; label: string }[]
            ).map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-emerald-800 shadow-sm'
                      : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isElder && activeSection === 'cartoes_s21' ? (
        <CartoesS21Panel
          roster={canonicalRoster.map((entry) => {
            const gNum = publisherGroupMap.get(entry.key);
            const gName = gNum
              ? resolvedGroups.find((g) => g.groupNumber === gNum)?.name ||
                resolveFieldGroupName(gNum)
              : 'Sem grupo definido';
            const meta = entry.participantId
              ? participantS21Meta[entry.participantId]
              : undefined;
            return {
              key: entry.key,
              name: entry.name,
              privilege: entry.privilege,
              isRegularPioneer: entry.isRegularPioneer,
              isElderRole: entry.privilege === 'Ancião' || Boolean(entry.isElder),
              isServantRole: entry.privilege === 'Servo Ministerial',
              groupName: gName,
              participantId: entry.participantId,
              ...(meta ?? {}),
            };
          })}
          groups={resolvedGroups.map((g) => ({ groupNumber: g.groupNumber, name: g.name }))}
          reports={reports}
          participantS21Meta={participantS21Meta}
          onLoadS21Meta={onLoadParticipantS21Meta}
          onLoadBatchS21Meta={onLoadBatchParticipantS21Meta}
          onSaveS21Meta={onSaveParticipantS21Meta}
          onSaveReport={onSaveReport}
          onUpdateReport={onUpdateReport}
          onDeleteReport={onDeleteReport}
          onRenamePublisher={onRenameRosterPerson}
        />
      ) : isElder && activeSection === 'visitas' ? (
        <VisitasGruposPanel
          visits={groupVisits}
          groups={resolvedGroups.map((g) => ({
            groupNumber: g.groupNumber,
            name: g.name,
            overseerName: g.overseerName,
          }))}
          onSaveVisit={onSaveGroupVisit ?? (async () => {})}
          onDeleteVisit={onDeleteGroupVisit ?? (async () => {})}
        />
      ) : isElder && activeSection === 'assistencia' ? (
        <AssistenciaPanel
          records={meetingAttendance}
          initialMonthKey={trackingMonth}
          onSaveAttendance={onSaveAttendance ?? (async () => {})}
          onDeleteAttendance={onDeleteAttendance ?? (async () => {})}
        />
      ) : isElder && activeSection === 'enviar_relatorio' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Direct Link + 5 Groups Share Column */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-500/70 dark:border-emerald-600/60 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Link2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Link Oficial para Enviar aos Irmãos</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Este é o link único da congregação. Basta copiar e enviar nos grupos do WhatsApp.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label
                    htmlFor="enviar-month-select"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Mês:
                  </label>
                  <select
                    id="enviar-month-select"
                    value={trackingMonth}
                    onChange={(e) => {
                      setTrackingMonth(e.target.value);
                      setSelectedMonth(e.target.value);
                    }}
                    className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {MONTHS_LIST.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                  Link direto para os publicadores
                </p>
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-100 break-all select-all">
                  {buildReportLink()}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyGroupMessage('link')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedGroupNum === 'link' ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Link Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 shrink-0" />
                        <span>Copiar Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenGroupWhatsApp('all')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b5687] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Enviar Aviso no WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyGroupMessage('all')}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copiedGroupNum === 'all' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Aviso Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 shrink-0" />
                        <span>Copiar Aviso Geral</span>
                      </>
                    )}
                  </button>

                  <a
                    href={buildReportLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Abrir Página de Envio</span>
                  </a>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Enviar link por Grupo de Serviço ({trackingMonthLabel})
                  </h3>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePendingNamesInMsg}
                      onChange={(e) => setIncludePendingNamesInMsg(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Incluir quem ainda falta</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {groupSummaries.map((g) => (
                    <div
                      key={g.groupNumber}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {g.name}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                          {g.total > 0
                            ? `${g.receivedCount}/${g.total} recebidos · ${g.pendingCount} faltam`
                            : 'Sem irmãos vinculados'}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyGroupMessage(g.groupNumber)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {copiedGroupNum === g.groupNumber ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 shrink-0" />
                              <span>Copiar Msg</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenGroupWhatsApp(g.groupNumber)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Direct Report Submission Form */}
          <div
            ref={formCardRef}
            className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Plus className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Enviar / Lançar Relatório</span>
            </h2>
            {renderReportFormBody()}
          </div>
        </div>
      ) : (
        <>
          {/* Congregation KPI Strip + Sync Info (Elders / Secretary) */}
          {isElder && (
            <div className="space-y-3">
              {/* Sync Guidance + Cross-Month Quick Switch */}
              <div className="rounded-2xl bg-sky-50/95 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/80 p-4 text-xs sm:text-sm text-sky-950 dark:text-sky-100 space-y-2">
                <div className="flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec] shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0 flex-1 leading-relaxed">
                    <p>
                      <strong>Sistema 100% unificado e sincronizado:</strong> tudo o que os publicadores enviarem pelo link único aparece na hora aqui nos <strong>Relatórios</strong>, nos <strong>Cartões S-21</strong>, em <strong>Visitas aos Grupos</strong> e na <strong>Assistência (S-88)</strong> para o Coordenador e o Secretário.
                    </p>
                  </div>
                </div>

            {activeMonthsSummary.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 pl-6">
                <span className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                  Meses com relatórios salvos aqui:
                </span>
                {activeMonthsSummary.map((item) => (
                  <button
                    key={item.month}
                    type="button"
                    onClick={() => {
                      setTrackingMonth(item.month);
                      setSelectedMonth(item.month);
                    }}
                    className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      trackingMonth === item.month
                        ? 'bg-[#0e6ba8] text-white'
                        : 'bg-white dark:bg-slate-900 text-[#0e6ba8] dark:text-[#58b4ec] border border-sky-300 dark:border-sky-700 hover:bg-sky-100 dark:hover:bg-sky-900/50'
                    }`}
                  >
                    {item.label} ({item.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-white">
                Resumo de {trackingMonthLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {stats.receivedCount}/{stats.totalRegistered} recebidas
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{stats.pendingCount} faltam</span>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="tracking-month-select"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                Mês de referência:
              </label>
              <select
                id="tracking-month-select"
                value={trackingMonth}
                onChange={(e) => {
                  setTrackingMonth(e.target.value);
                  setSelectedMonth(e.target.value);
                }}
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {MONTHS_LIST.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Recebidas</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {stats.receivedCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {stats.participatedCount} participaram
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pendentes</p>
              <p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {stats.pendingCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                aguardando envio
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Cadastrados
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {stats.totalRegistered}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                publicadores ativos
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Percentual Entregue
              </p>
              <p className="mt-1 text-2xl font-bold text-[#0e6ba8] dark:text-[#58b4ec] tabular-nums">
                {stats.pctFormatted}%
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                {trackingMonthLabel}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
            <span>
              <strong className="text-slate-900 dark:text-white">Publicadores:</strong>{' '}
              {stats.nonRegularRosterCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">Pioneiros auxiliares:</strong>{' '}
              {stats.auxPioneerCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">Pioneiros regulares:</strong>{' '}
              {stats.regularPioneerRosterCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">Horas:</strong> {stats.totalHours}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">Estudos:</strong>{' '}
              {stats.totalStudies}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              {stats.monthEntriesCount} registro(s) lançado(s) no mês
            </span>
          </div>

          {/* 5 Field Service Groups & WhatsApp Reminder Panel */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Cobrança pelos 5 Grupos de Serviço (WhatsApp + Link)</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Envie o link pronto para cada um dos 5 grupos no WhatsApp com a lista de quem ainda falta relatar.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openGroupEditorModal}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FolderCog className="w-4 h-4 text-[#0e6ba8] dark:text-[#58b4ec] shrink-0" />
                  <span>Organizar 5 Grupos</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyGroupMessage('all')}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedGroupNum === 'all' ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Aviso Geral Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>Copiar Aviso Geral</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Link target + message options */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Link único enviado aos 5 grupos:
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-semibold">
                    {buildReportLink()}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyGroupMessage('link')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  {copiedGroupNum === 'link' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Link Único Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copiar Link Único</span>
                    </>
                  )}
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePendingNamesInMsg}
                  onChange={(e) => setIncludePendingNamesInMsg(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>Incluir nomes pendentes do grupo na cobrança</span>
              </label>
            </div>

            {/* 5 Group Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              {groupSummaries.map((g) => {
                const isSelectedGroup = groupFilter === g.groupNumber;
                return (
                  <div
                    key={g.groupNumber}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isSelectedGroup
                        ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/25'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {g.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            setGroupFilter(isSelectedGroup ? 'todos' : g.groupNumber)
                          }
                          className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            isSelectedGroup
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isSelectedGroup ? 'Filtrando' : 'Filtrar'}
                        </button>
                      </div>

                      {g.overseerName && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                          Dirigente: {g.overseerName}
                        </p>
                      )}

                      <p className="mt-2 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
                        {g.total > 0 ? (
                          <>
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                              {g.receivedCount}/{g.total}
                            </span>{' '}
                            entregaram ·{' '}
                            <span className="text-amber-700 dark:text-amber-400 font-bold">
                              {g.pendingCount}
                            </span>{' '}
                            faltam
                          </>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Sem irmãos vinculados ainda
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyGroupMessage(g.groupNumber)}
                        className="min-h-[38px] px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        {copiedGroupNum === g.groupNumber ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenGroupWhatsApp(g.groupNumber)}
                        className="min-h-[38px] px-2 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Form Column */}
        <div
          ref={formCardRef}
          className="lg:col-span-1 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Registrar Atividade</span>
          </h2>

          {renderReportFormBody()}
        </div>

        {/* Review / Roster Tracking Column */}
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                {isElder ? 'Acompanhamento da Congregação' : 'Meus Relatórios Enviados'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isElder && (
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setReviewTab('acompanhamento')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      reviewTab === 'acompanhamento'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Lista ({stats.totalRegistered})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewTab('fila')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      reviewTab === 'fila'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Lançados ({reports.length})
                  </button>
                </div>
              )}

              {isElder && onSaveParticipant && (
                <button
                  type="button"
                  onClick={() => openAddPersonModal('')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>+ Adicionar Nome</span>
                </button>
              )}

              {isElder && onRestoreParticipant && (
                <button
                  type="button"
                  onClick={() => setShowTrashModal(true)}
                  title="Abrir Lixeira de Publicadores"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-xs font-semibold text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Lixeira{trashedParticipants.length > 0 ? ` (${trashedParticipants.length})` : ''}
                  </span>
                </button>
              )}

              {isElder && (
                <>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                    onChange={(e) => void handleImportCsvFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    title="Importar ou atualizar relatórios a partir de uma planilha Excel (.xlsx, .xls) ou CSV"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0e6ba8]/10 hover:bg-[#0e6ba8]/20 dark:bg-[#3898d4]/15 dark:hover:bg-[#3898d4]/25 text-xs font-semibold text-[#0e6ba8] dark:text-[#58b4ec] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>Importar Excel / CSV</span>
                  </button>
                </>
              )}

              {isElder && onConfirmReports && effectiveReviewTab === 'acompanhamento' && unconfirmedMonthReports.length > 0 && (
                <button
                  type="button"
                  disabled={confirmingReports}
                  onClick={() => void handleConfirmReportList(unconfirmedMonthReports, trackingMonthLabel)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {confirmingReports
                      ? 'Confirmando...'
                      : `Confirmar Todos Recebidos (${unconfirmedMonthReports.length})`}
                  </span>
                </button>
              )}

              {isElder && onConfirmReports && effectiveReviewTab === 'fila' && unconfirmedFilteredReports.length > 0 && (
                <button
                  type="button"
                  disabled={confirmingReports}
                  onClick={() =>
                    void handleConfirmReportList(
                      unconfirmedFilteredReports,
                      filterMonth === 'todos'
                        ? trackingMonthLabel
                        : MONTHS_LIST.find((m) => m.value === filterMonth)?.label ?? filterMonth
                    )
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {confirmingReports
                      ? 'Confirmando...'
                      : `Confirmar Recebidos (${unconfirmedFilteredReports.length})`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={exportCsv}
                title="Baixar planilha real do Microsoft Excel (.xlsx) com abas de Relatórios, Resumo S-1 e Grupos"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Baixar Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {importingCsvMsg && (
            <div className="mb-4 p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-100 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0e6ba8] dark:text-[#58b4ec]" />
              <span>{importingCsvMsg}</span>
            </div>
          )}

          {!isElder && (
            <div className="mb-4 space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Por privacidade, esta conta exibe apenas os relatórios enviados por você. Os anciãos e o secretário acompanham o painel completo dos {canonicalRoster.length} publicadores.
              </p>
              {myConfirmedReportsCount > 0 && (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    <strong>Recebimento confirmado:</strong> {myConfirmedReportsCount} relatório(s) seu(s) já foi(foram) confirmado(s) pelo secretário.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            {isElder && effectiveReviewTab === 'acompanhamento' ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('todos')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === 'todos'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Todos ({stats.totalRegistered})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('recebidas')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === 'recebidas'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Recebidas ({stats.receivedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('pendentes')}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === 'pendentes'
                        ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Pendentes ({stats.pendingCount})
                  </button>
                </div>

                <select
                  aria-label="Filtrar por grupo de serviço"
                  value={String(groupFilter)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'todos' || val === 'sem_grupo') {
                      setGroupFilter(val);
                    } else {
                      setGroupFilter(Number(val));
                    }
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="todos">Todos os 5 grupos</option>
                  {resolvedGroups.map((g) => (
                    <option key={g.groupNumber} value={String(g.groupNumber)}>
                      {g.name}
                    </option>
                  ))}
                  <option value="sem_grupo">Sem grupo definido</option>
                </select>

                <select
                  aria-label="Filtrar por privilégio"
                  value={privilegeFilter}
                  onChange={(e) =>
                    setPrivilegeFilter(e.target.value as RosterPrivilegeFilter)
                  }
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="todos">Todos os privilégios</option>
                  <option value="Publicador">Publicador</option>
                  <option value="Pioneiro Regular">Pioneiro Regular</option>
                  <option value="Ancião">Ancião</option>
                  <option value="Ancião e Pioneiro Regular">Ancião e Pioneiro Regular</option>
                  <option value="Servo Ministerial">Servo Ministerial</option>
                </select>

                {onBulkUpdatePrivileges && (
                  <button
                    type="button"
                    onClick={openPrivilegesModal}
                    title="Adicionar ou retirar Anciãos e Pioneiros Regulares"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Privilégios (Anciãos / Pioneiros)</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filtrar mês dos relatórios"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="todos">Todos os Meses</option>
                  {MONTHS_LIST.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar publicador..."
                className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Unmatched / Misspelled Reports Banner in Lista */}
          {isElder && effectiveReviewTab === 'acompanhamento' && unmatchedMonthReports.length > 0 && (
            <div className="mb-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 p-3.5 space-y-2">
              <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {unmatchedMonthReports.length} relatório(s) de {trackingMonthLabel} com nome diferente da lista oficial:
                  </p>
                  <p className="text-amber-900/90 dark:text-amber-200/90">
                    Corrija o nome para vincular ao publicador certo na lista e no Cartão S-21.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-6">
                {unmatchedMonthReports.map((ur) => (
                  <div
                    key={ur.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-xs"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {ur.publisherName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      ({ur.participated ? `${ur.hours}h` : 'Não pregou'})
                    </span>
                    {onUpdateReport && (
                      <button
                        type="button"
                        onClick={() => openReportEditor(ur)}
                        className="px-2 py-0.5 rounded-lg bg-[#0e6ba8] hover:bg-[#0b588c] text-white font-semibold cursor-pointer"
                      >
                        Corrigir nome
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDeleteReport(ur.id)}
                      title={`Excluir relatório de ${ur.publisherName}`}
                      className="text-rose-600 hover:underline font-semibold cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Table */}
          <div className="flex-1 overflow-x-auto">
            {isElder && effectiveReviewTab === 'acompanhamento' ? (
              filteredRosterRows.length === 0 ? (
                <div className="text-center py-12 text-slate-500 dark:text-slate-400 text-xs">
                  Nenhum publicador encontrado para os filtros selecionados.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-2.5 font-semibold">#</th>
                      <th className="py-2.5 px-2.5 font-semibold">Grupo</th>
                      <th className="py-2.5 px-2.5 font-semibold">Nome</th>
                      <th className="py-2.5 px-2.5 font-semibold">Privilégio</th>
                      <th className="py-2.5 px-2.5 font-semibold">Status</th>
                      <th className="py-2.5 px-2.5 font-semibold">Participou</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Horas</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Estudos</th>
                      <th className="py-2.5 px-2.5 font-semibold">Pion. Aux.</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRosterRows.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-2.5 px-2.5 text-slate-500 dark:text-slate-400">
                          {row.index}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          {isElder ? (
                            <select
                              aria-label={`Grupo de ${row.name}`}
                              value={row.groupNumber ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                void handleQuickChangeGroup(row.key, val ? Number(val) : null);
                              }}
                              className="text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-slate-800 dark:text-slate-100 hover:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer font-medium max-w-[150px] truncate"
                            >
                              <option value="">Sem grupo</option>
                              {resolvedGroups.map((g) => (
                                <option key={g.groupNumber} value={g.groupNumber}>
                                  {g.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">
                              {row.groupNumber
                                ? resolvedGroups.find((g) => g.groupNumber === row.groupNumber)?.name ||
                                  resolveFieldGroupName(row.groupNumber)
                                : '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 font-semibold text-slate-900 dark:text-white">
                          {row.name}
                        </td>
                        <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.isElder && row.isRegularPioneer ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-sky-800 dark:text-sky-300">
                              <span>Ancião</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400">Pion. Regular</span>
                            </span>
                          ) : row.privilege === 'Servo Ministerial' && row.isRegularPioneer ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                              <span>Servo Ministerial</span>
                              <span className="text-slate-400">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400">Pion. Regular</span>
                            </span>
                          ) : (
                            row.privilege
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          {row.received ? (
                            <div className="flex flex-col gap-0.5">
                              {row.hasDuplicate ? (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  SIM · Duplicado
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  SIM
                                </span>
                              )}
                              {row.latestReport?.secretaryReceived ? (
                                <span
                                  title={
                                    row.latestReport.receivedByName
                                      ? `Confirmado por ${row.latestReport.receivedByName}`
                                      : 'Confirmado pelo secretário'
                                  }
                                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                                >
                                  Recebido ✓
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Aguardando recibo
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              NÃO
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-slate-700 dark:text-slate-300">
                          {row.latestReport
                            ? row.latestReport.participated
                              ? 'Sim'
                              : 'Não'
                            : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-700 dark:text-slate-300">
                          {row.latestReport && row.latestReport.hours > 0
                            ? row.latestReport.hours
                            : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-700 dark:text-slate-300">
                          {row.latestReport && row.latestReport.bibleStudies > 0
                            ? row.latestReport.bibleStudies
                            : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-slate-700 dark:text-slate-300">
                          {row.latestReport?.isAuxiliaryPioneer ? 'Sim' : '—'}
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {!row.received ? (
                              <button
                                type="button"
                                onClick={() => void handleRemindIndividual(row)}
                                title={`Lembrar ${row.name} de enviar relatório pelo WhatsApp`}
                                aria-label={`Lembrar ${row.name} de enviar relatório pelo WhatsApp`}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Lembrar no WhatsApp</span>
                              </button>
                            ) : (
                              <>
                                {row.latestReport &&
                                  !row.latestReport.secretaryReceived &&
                                  onConfirmReports && (
                                    <button
                                      type="button"
                                      disabled={confirmingReports}
                                      onClick={() =>
                                        void handleConfirmReportList(
                                          [row.latestReport!],
                                          trackingMonthLabel
                                        )
                                      }
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                                    >
                                      Confirmar
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSendReceiptWhatsApp(
                                      row.name,
                                      trackingMonth,
                                      row.participantId
                                    )
                                  }
                                  title={`Enviar recibo de confirmação no WhatsApp para ${row.name}`}
                                  aria-label={`Enviar recibo de confirmação no WhatsApp para ${row.name}`}
                                  className="min-h-[34px] px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>Recibo</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleQuickRegister(row.name)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                row.received
                                  ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {row.received ? 'Novo envio' : 'Registrar'}
                            </button>

                            {onRenameRosterPerson && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingRosterPerson({
                                    participantId: row.participantId,
                                    oldName: row.name,
                                    newName: row.name,
                                    newCategory:
                                      row.privilege === 'Ancião' || Boolean(row.isElder)
                                        ? 'anciao'
                                        : row.privilege === 'Servo Ministerial'
                                        ? 'servo_ministerial'
                                        : 'estudante',
                                    isRegularPioneer: Boolean(row.isRegularPioneer),
                                  })
                                }
                                title={`Corrigir nome de ${row.name}`}
                                aria-label={`Corrigir nome de ${row.name}`}
                                className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                <span>Editar</span>
                              </button>
                            )}

                            {row.received && row.latestReport ? (
                              confirmRosterDeleteKey === row.key ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (row.latestReport) {
                                        await onDeleteReport(row.latestReport.id);
                                      }
                                      setConfirmRosterDeleteKey(null);
                                    }}
                                    className="min-h-[34px] px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Excluir rel.
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRosterDeleteKey(null)}
                                    className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRosterDeleteKey(row.key)}
                                  title={`Excluir relatório de ${row.name}`}
                                  aria-label={`Excluir relatório de ${row.name}`}
                                  className="min-h-[34px] px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Excluir</span>
                                </button>
                              )
                            ) : row.participantId && onDeleteParticipant ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const grp = row.groupNumber
                                    ? resolvedGroups.find((g) => g.groupNumber === row.groupNumber)?.name
                                    : undefined;
                                  const privParts = [row.privilege];
                                  if (row.isRegularPioneer && row.privilege !== 'Pioneiro Regular') {
                                    privParts.push('Pioneiro Regular');
                                  }
                                  setTrashPublisherTarget({
                                    participantId: row.participantId!,
                                    name: row.name,
                                    privilegeText: privParts.join(' · '),
                                    groupName: grp,
                                  });
                                }}
                                title={`Mover ${row.name} para a lixeira`}
                                aria-label={`Mover ${row.name} para a lixeira`}
                                className="min-h-[34px] px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Excluir</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : filteredReports.length === 0 ? (
              <div className="text-center py-12 text-slate-500 dark:text-slate-400 text-xs">
                Nenhum relatório encontrado para os filtros selecionados.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3 font-semibold">Mês</th>
                    <th className="py-3 px-3 font-semibold">Publicador</th>
                    <th className="py-3 px-3 font-semibold">Ministério</th>
                    <th className="py-3 px-3 font-semibold text-right">Horas</th>
                    <th className="py-3 px-3 font-semibold text-right">Estudos</th>
                    <th className="py-3 px-3 font-semibold">Pioneiro Aux.</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-3 font-semibold">Recebimento</th>
                    {isElder && <th className="py-3 px-3 text-right font-semibold">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReports.map((r) => {
                    const isDuplicated = isReportDuplicate(r);
                    const rowMonthLabel =
                      MONTHS_LIST.find((m) => m.value === r.month)?.label ?? r.month;
                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3 px-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {r.month}
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                          {r.publisherName}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                          {r.participated ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Sim
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">Não</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                          {r.hours > 0 ? r.hours : '—'}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                          {r.bibleStudies > 0 ? r.bibleStudies : '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                          {r.isAuxiliaryPioneer ? 'Sim' : '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isDuplicated ? (
                            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Duplicado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Único
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {r.secretaryReceived ? (
                            <div className="flex flex-col">
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Recebido pelo Secretário ✓
                              </span>
                              {r.receivedByName && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Por: {r.receivedByName}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400 font-medium">
                              Aguardando confirmação
                            </span>
                          )}
                        </td>
                        {isElder && (
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!r.secretaryReceived && onConfirmReports && (
                                <button
                                  type="button"
                                  disabled={confirmingReports}
                                  onClick={() =>
                                    void handleConfirmReportList([r], rowMonthLabel)
                                  }
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  Confirmar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSendReceiptWhatsApp(r.publisherName, r.month)
                                }
                                title={`Enviar recibo no WhatsApp para ${r.publisherName}`}
                                aria-label={`Enviar recibo no WhatsApp para ${r.publisherName}`}
                                className="min-h-[36px] px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Recibo</span>
                              </button>
                              {onUpdateReport && (
                                <button
                                  type="button"
                                  onClick={() => openReportEditor(r)}
                                  title={`Editar nome ou dados de ${r.publisherName}`}
                                  aria-label={`Editar relatório de ${r.publisherName}`}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Editar</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void onDeleteReport(r.id)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                                title="Excluir relatório"
                                aria-label={`Excluir relatório de ${r.publisherName}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Organizar os 5 Grupos de Serviço */}
      {isElder && showGroupEditor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="group-editor-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-4xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2
                  id="group-editor-title"
                  className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
                >
                  Organizar os 5 Grupos de Serviço
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Defina dirigentes e distribua os {canonicalRoster.length} publicadores. Tudo fica sincronizado entre os anciãos e o secretário.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGroupEditor(false)}
                aria-label="Fechar organizador de grupos"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {/* Group Names & Overseers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {groupDrafts.map((g, idx) => (
                  <div
                    key={g.groupNumber}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0e6ba8] dark:text-[#58b4ec]">
                        Grupo {g.groupNumber}
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        {g.memberKeys.length} irmãos
                      </span>
                    </div>
                    <input
                      type="text"
                      value={g.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGroupDrafts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                        );
                      }}
                      placeholder={DEFAULT_FIELD_GROUP_NAMES[g.groupNumber] || `Grupo ${g.groupNumber}`}
                      className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={g.overseerName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGroupDrafts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, overseerName: val } : item))
                        );
                      }}
                      placeholder="Dirigente do grupo..."
                      className="w-full min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>

              {/* Search & Auto-split */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={groupEditorSearch}
                      onChange={(e) => setGroupEditorSearch(e.target.value)}
                      placeholder="Buscar irmão..."
                      className="min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <select
                    aria-label="Filtrar publicadores no editor de grupos"
                    value={String(groupEditorFilter)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'todos' || val === 'sem_grupo') {
                        setGroupEditorFilter(val);
                      } else {
                        setGroupEditorFilter(Number(val));
                      }
                    }}
                    className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="todos">Todos ({canonicalRoster.length})</option>
                    <option value="sem_grupo">Sem grupo</option>
                    {groupDrafts.map((g) => (
                      <option key={g.groupNumber} value={String(g.groupNumber)}>
                        {g.name} ({g.memberKeys.length})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleAutoSplitGroups}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                >
                  Dividir Lista (1 a 5) Automaticamente
                </button>
              </div>

              {/* Publisher assignment list */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {filteredEditorRoster.map((entry) => {
                  const currentGroup = groupEditorDraftLookup.get(entry.key) ?? null;
                  return (
                    <div
                      key={entry.key}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {entry.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.privilege}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => assignMemberToGroupDraft(entry.key, num)}
                            title={
                              groupDrafts.find((g) => g.groupNumber === num)?.name ||
                              DEFAULT_FIELD_GROUP_NAMES[num]
                            }
                            className={`min-h-[34px] min-w-[34px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              currentGroup === num
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            G{num}
                          </button>
                        ))}
                        {currentGroup !== null && (
                          <button
                            type="button"
                            onClick={() => assignMemberToGroupDraft(entry.key, null)}
                            title="Remover do grupo"
                            className="min-h-[34px] px-2 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50 dark:bg-slate-900/90">
              <button
                type="button"
                onClick={() => setShowGroupEditor(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingGroups}
                onClick={() => void handleSaveGroupEditor()}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingGroups ? 'Salvando...' : 'Salvar 5 Grupos'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Corrigir Nome / Cadastro na Lista */}
      {isElder && editingRosterPerson && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-roster-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveRosterRename}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="rename-roster-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Corrigir Nome na Lista
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Atualiza o nome na Lista de Publicadores, nos 5 Grupos, nos Cartões S-21 e nos relatórios já enviados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRosterPerson(null)}
                aria-label="Fechar correção de nome"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="rename-roster-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nome completo corrigido
              </label>
              <input
                id="rename-roster-input"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={editingRosterPerson.newName}
                onChange={(e) =>
                  setEditingRosterPerson((prev) =>
                    prev ? { ...prev, newName: e.target.value } : null
                  )
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
              />
            </div>

            <div>
              <label
                htmlFor="rename-roster-cat"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Designação / Categoria
              </label>
              <select
                id="rename-roster-cat"
                value={editingRosterPerson.newCategory}
                onChange={(e) =>
                  setEditingRosterPerson((prev) =>
                    prev
                      ? { ...prev, newCategory: e.target.value as ParticipantCategory }
                      : null
                  )
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="estudante">Publicador</option>
                <option value="servo_ministerial">Servo Ministerial</option>
                <option value="anciao">Ancião</option>
              </select>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-1">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editingRosterPerson.isRegularPioneer}
                  onChange={(e) =>
                    setEditingRosterPerson((prev) =>
                      prev ? { ...prev, isRegularPioneer: e.target.checked } : null
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Pioneiro Regular
                </span>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                Marque se o irmão é pioneiro regular (pode ser cumulativo com Ancião, Servo ou Publicador).
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {editingRosterPerson.participantId && onDeleteParticipant ? (
                <button
                  type="button"
                  onClick={() => {
                    const person = editingRosterPerson;
                    const groupNum = publisherGroupMap.get(canonicalPublisherKey(person.oldName));
                    const grp = groupNum
                      ? resolvedGroups.find((g) => g.groupNumber === groupNum)?.name
                      : undefined;
                    const baseLabel =
                      person.newCategory === 'anciao'
                        ? 'Ancião'
                        : person.newCategory === 'servo_ministerial'
                        ? 'Servo Ministerial'
                        : 'Publicador';
                    setEditingRosterPerson(null);
                    setTrashPublisherTarget({
                      participantId: person.participantId!,
                      name: person.oldName,
                      privilegeText: person.isRegularPioneer
                        ? `${baseLabel} · Pioneiro Regular`
                        : baseLabel,
                      groupName: grp,
                    });
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Mover para Lixeira</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRosterPerson(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRosterRename || editingRosterPerson.newName.trim().length < 2}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingRosterRename ? 'Salvando...' : 'Salvar Alteração'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Editar Relatório Enviado (Lançados / Nome Errado) */}
      {isElder && editingReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-report-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveReportEdit}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="edit-report-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Editar Relatório Enviado
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Corrija o nome do publicador, o mês ou os números lançados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                aria-label="Fechar edição do relatório"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <label
                htmlFor="edit-report-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nome do Publicador *
              </label>
              <input
                id="edit-report-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={editingReport.publisherName}
                onFocus={() => setEditReportMenuOpen(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditingReport((prev) => (prev ? { ...prev, publisherName: val } : null));
                  setEditReportMenuOpen(true);
                }}
                placeholder="Digite ou escolha o nome da lista oficial..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0e6ba8]"
              />
              {editReportMenuOpen && editReportRosterChoices.length > 0 && (
                <div className="mt-1.5 max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {editReportRosterChoices.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => {
                        setEditingReport((prev) =>
                          prev ? { ...prev, publisherName: entry.name } : null
                        );
                        setEditReportMenuOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-medium truncate">{entry.name}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">{entry.privilege}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-report-month"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Mês de Referência
                </label>
                <select
                  id="edit-report-month"
                  value={editingReport.month}
                  onChange={(e) =>
                    setEditingReport((prev) => (prev ? { ...prev, month: e.target.value } : null))
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  {MONTHS_LIST.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-report-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Status
                </label>
                <select
                  id="edit-report-status"
                  value={editingReport.status}
                  onChange={(e) =>
                    setEditingReport((prev) =>
                      prev
                        ? { ...prev, status: e.target.value === 'duplicado' ? 'duplicado' : 'unico' }
                        : null
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  <option value="unico">Único</option>
                  <option value="duplicado">Duplicado</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Participou da pregação neste mês?
              </span>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    checked={editingReport.participated === true}
                    onChange={() =>
                      setEditingReport((prev) => (prev ? { ...prev, participated: true } : null))
                    }
                    className="w-4 h-4 text-emerald-600"
                  />
                  Sim
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    checked={editingReport.participated === false}
                    onChange={() =>
                      setEditingReport((prev) => (prev ? { ...prev, participated: false } : null))
                    }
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
                  value={editingReport.hours}
                  onChange={(e) =>
                    setEditingReport((prev) =>
                      prev ? { ...prev, hours: Number(e.target.value) } : null
                    )
                  }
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
                  value={editingReport.creditHours}
                  onChange={(e) =>
                    setEditingReport((prev) =>
                      prev ? { ...prev, creditHours: Number(e.target.value) } : null
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Estudos Bíblicos
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={editingReport.bibleStudies}
                  onChange={(e) =>
                    setEditingReport((prev) =>
                      prev ? { ...prev, bibleStudies: Number(e.target.value) } : null
                    )
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={editingReport.isAuxiliaryPioneer}
                onChange={(e) =>
                  setEditingReport((prev) =>
                    prev ? { ...prev, isAuxiliaryPioneer: e.target.checked } : null
                  )
                }
                className="w-4 h-4 rounded text-emerald-600"
              />
              Pioneiro Auxiliar (Sim)
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                value={editingReport.observations}
                onChange={(e) =>
                  setEditingReport((prev) =>
                    prev ? { ...prev, observations: e.target.value } : null
                  )
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingReportEdit || editingReport.publisherName.trim().length < 2}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingReportEdit ? 'Salvando...' : 'Salvar Relatório'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal: Adicionar e Salvar Novo Nome na Lista */}
      {isElder && addingPerson && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-roster-person-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveAddedPerson}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="add-roster-person-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Adicionar e Salvar Nome na Lista
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  O nome ficará salvo no diretório oficial da congregação, relatórios e Cartões S-21.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingPerson(null)}
                aria-label="Fechar janela de adicionar nome"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="add-person-name-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nome Completo *
              </label>
              <input
                id="add-person-name-input"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={addingPerson.name}
                onChange={(e) =>
                  setAddingPerson((prev) => (prev ? { ...prev, name: e.target.value } : null))
                }
                placeholder="Digite o nome completo..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="add-person-cat-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Privilégio / Designação
                </label>
                <select
                  id="add-person-cat-select"
                  value={addingPerson.category}
                  onChange={(e) =>
                    setAddingPerson((prev) =>
                      prev
                        ? { ...prev, category: e.target.value as ParticipantCategory }
                        : null
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="estudante">Publicador</option>
                  <option value="servo_ministerial">Servo Ministerial</option>
                  <option value="anciao">Ancião</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-person-group-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Grupo de Serviço
                </label>
                <select
                  id="add-person-group-select"
                  value={addingPerson.groupNumber ?? ''}
                  onChange={(e) =>
                    setAddingPerson((prev) =>
                      prev
                        ? {
                            ...prev,
                            groupNumber: e.target.value ? Number(e.target.value) : null,
                          }
                        : null
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">Sem grupo</option>
                  {resolvedGroups.map((g) => (
                    <option key={g.groupNumber} value={g.groupNumber}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-1">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={addingPerson.isRegularPioneer}
                  onChange={(e) =>
                    setAddingPerson((prev) =>
                      prev ? { ...prev, isRegularPioneer: e.target.checked } : null
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Pioneiro Regular
                </span>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                Cumulativo com Ancião, Servo Ministerial ou Publicador.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingPerson(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingAddedPerson || addingPerson.name.trim().length < 2}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{savingAddedPerson ? 'Salvando...' : 'Salvar Nome na Lista'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Gerenciar Privilégios (Adicionar / Retirar Anciãos e Pioneiros Regulares) */}
      {isElder && showPrivilegesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privileges-manager-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-4xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="privileges-manager-title"
                  className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2"
                >
                  <Award className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Gerenciar Privilégios — Anciãos e Pioneiros Regulares</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Adicione ou retire quem é <strong>Ancião</strong>, <strong>Servo Ministerial</strong> ou <strong>Pioneiro Regular</strong> (inclusive acumulando <strong>Ancião + Pioneiro Regular</strong>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivilegesModal(false)}
                aria-label="Fechar gerenciador de privilégios"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {/* Live Summary + Quick Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'todos', label: `Todos (${canonicalRoster.length})` },
                      {
                        id: 'pioneiro',
                        label: `Pioneiros Regulares (${privilegeModalSummary.pioneers})`,
                      },
                      { id: 'anciao', label: `Anciãos (${privilegeModalSummary.elders})` },
                      {
                        id: 'anciao_pioneiro',
                        label: `Ancião + Pion. Reg. (${privilegeModalSummary.elderPioneers})`,
                      },
                      {
                        id: 'servo_ministerial',
                        label: `Servos (${privilegeModalSummary.servants})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPrivModalFilter(f.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        privModalFilter === f.id
                          ? 'bg-[#0e6ba8] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={privModalSearch}
                    onChange={(e) => setPrivModalSearch(e.target.value)}
                    placeholder="Buscar irmão(ã)..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Interactive Privileges List */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {filteredPrivilegeModalRoster.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Nenhum nome encontrado com este filtro.
                  </div>
                ) : (
                  filteredPrivilegeModalRoster.map((entry) => {
                    const draft = privilegeDrafts[entry.key] || {
                      category: entry.isElder
                        ? 'anciao'
                        : entry.privilege === 'Servo Ministerial'
                        ? 'servo_ministerial'
                        : 'estudante',
                      isRegularPioneer: entry.isRegularPioneer,
                    };
                    const setEntryDraft = (
                      patch: Partial<{ category: ParticipantCategory; isRegularPioneer: boolean }>
                    ) => {
                      setPrivilegeDrafts((prev) => ({
                        ...prev,
                        [entry.key]: {
                          ...(prev[entry.key] || draft),
                          ...patch,
                        },
                      }));
                    };

                    return (
                      <div
                        key={entry.key}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {entry.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {draft.category === 'anciao'
                              ? 'Ancião'
                              : draft.category === 'servo_ministerial'
                              ? 'Servo Ministerial'
                              : 'Publicador'}
                            {draft.isRegularPioneer ? ' · Pioneiro Regular' : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {(
                            [
                              { id: 'estudante', label: 'Publicador' },
                              { id: 'servo_ministerial', label: 'Servo' },
                              { id: 'anciao', label: 'Ancião' },
                            ] as { id: ParticipantCategory; label: string }[]
                          ).map((roleOpt) => {
                            const selected = draft.category === roleOpt.id;
                            return (
                              <button
                                key={roleOpt.id}
                                type="button"
                                onClick={() => setEntryDraft({ category: roleOpt.id })}
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                  selected
                                    ? roleOpt.id === 'anciao'
                                      ? 'bg-[#0e6ba8] text-white'
                                      : 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                {roleOpt.label}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() =>
                              setEntryDraft({ isRegularPioneer: !draft.isRegularPioneer })
                            }
                            aria-pressed={draft.isRegularPioneer}
                            className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer border ${
                              draft.isRegularPioneer
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
                            }`}
                          >
                            {draft.isRegularPioneer ? (
                              <Check className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Pioneiro Regular</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 dark:bg-slate-900/90">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {privilegeModalSummary.changedCount > 0
                  ? `${privilegeModalSummary.changedCount} alteração(ões) pronta(s) para salvar`
                  : 'Nenhuma alteração pendente'}
              </span>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrivilegesModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingPrivileges || privilegeModalSummary.changedCount === 0}
                  onClick={() => void handleSavePrivilegesModal()}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>
                    {savingPrivileges
                      ? 'Salvando...'
                      : `Salvar Privilégios${
                          privilegeModalSummary.changedCount > 0
                            ? ` (${privilegeModalSummary.changedCount})`
                            : ''
                        }`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {isElder && onRestoreParticipant && onPermanentDeleteParticipant && (
        <PublisherTrashModal
          isOpen={showTrashModal}
          onClose={() => setShowTrashModal(false)}
          trashedParticipants={trashedParticipants}
          isAdmin={isAdmin}
          onRestoreParticipant={onRestoreParticipant}
          onPermanentDeleteParticipant={onPermanentDeleteParticipant}
        />
      )}

      {isElder && onDeleteParticipant && (
        <MoveToTrashConfirmModal
          isOpen={Boolean(trashPublisherTarget)}
          publisherName={trashPublisherTarget?.name ?? ''}
          privilegeText={trashPublisherTarget?.privilegeText}
          groupName={trashPublisherTarget?.groupName}
          submitting={movingToTrash}
          onCancel={() => {
            if (!movingToTrash) setTrashPublisherTarget(null);
          }}
          onConfirm={async (reason) => {
            if (!trashPublisherTarget) return;
            setMovingToTrash(true);
            try {
              await onDeleteParticipant(trashPublisherTarget.participantId, reason);
              setTrashPublisherTarget(null);
            } finally {
              setMovingToTrash(false);
            }
          }}
        />
      )}
    </div>
  );
};

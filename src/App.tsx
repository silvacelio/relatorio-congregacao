import { Calendar, FileSpreadsheet, FileText, FileUp, Moon, Plus, Printer, Settings, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccessGate } from './components/AccessGate';
import { AssistenciaTab } from './components/AssistenciaTab';
import { CadastroTab } from './components/CadastroTab';
import { CartoesTab } from './components/CartoesTab';
import { GruposTab } from './components/GruposTab';
import { ImportModal } from './components/ImportModal';
import { QuemFaltaTab } from './components/QuemFaltaTab';
import { ReportModal } from './components/ReportModal';
import { RespostaTab } from './components/RespostaTab';
import { RespostasFormTab } from './components/RespostasFormTab';
import { EnviarRelatorioPayload, EnviarRelatorioTab } from './components/SendReportTab';
import { SettingsModal } from './components/SettingsModal';
import { VisitasTab } from './components/VisitasTab';
import {
  DEFAULT_MONTH_KEY,
  INITIAL_PUBLISHERS,
  INITIAL_REPORTS,
} from './data/initialData';
import {
  authFetchCurrentProfile,
  authSignInPortal,
  authSignOutPortal,
  dbClearPublishers,
  dbDeleteGroupVisit,
  dbDeleteMeetingAttendance,
  dbDeletePendingSelfReport,
  dbDeletePublisher,
  dbDeleteReport,
  dbDeleteServiceGroup,
  dbExportFullBackup,
  dbFetchAll,
  dbFetchGroupVisits,
  dbFetchMeetingAttendance,
  dbFetchPendingSelfReports,
  dbFetchPortalSettings,
  dbFetchPublicPublishers,
  dbFetchServiceGroups,
  dbFetchServiceOverseer,
  dbRestoreFullBackup,
  dbSavePortalSettings,
  dbSaveServiceOverseer,
  dbUpsertGroupVisit,
  dbUpsertMeetingAttendance,
  dbUpsertPendingSelfReport,
  dbUpsertPublishers,
  dbUpsertReports,
  dbUpsertServiceGroup,
  DEFAULT_PORTAL_SETTINGS,
  DEFAULT_SERVICE_GROUPS,
  DEFAULT_SERVICE_OVERSEER,
  isSupabaseConfigured,
  supabase,
} from './lib/supabase';
import {
  ActivityReport,
  AuxiliaryPioneerOption,
  GroupVisit,
  MeetingAttendance,
  PendingSelfReport,
  PortalSettings,
  PrivilegeType,
  Publisher,
  ServiceGroup,
  ServiceOverseerSettings,
  TabKey,
  ToastMessage,
  UserProfile,
} from './types';
import { exportFullWorkbookXlsx, exportReportToWord } from './utils/exportData';
import {
  cleanDisplayName,
  formatMonthLabel,
  generateId,
  getMonthOptions,
  normalizeText,
} from './utils/formatters';
import { ParsedRow } from './utils/importParsers';

const STORAGE_PUBLISHERS_KEY = 'relatorio_congregacao_publishers_v1';
const STORAGE_REPORTS_KEY = 'relatorio_congregacao_reports_v1';
const STORAGE_PENDING_SELF_REPORTS_KEY = 'relatorio_pending_self_reports_v1';
const STORAGE_MONTH_KEY = 'relatorio_congregacao_month_v1';
const STORAGE_THEME_KEY = 'relatorio_congregacao_theme_v1';
const STORAGE_PORTAL_SETTINGS_KEY = 'relatorio_portal_settings_v1';
const STORAGE_GROUPS_KEY = 'relatorio_service_groups_v1';
const STORAGE_OVERSEER_KEY = 'relatorio_service_overseer_v1';
const STORAGE_VISITS_KEY = 'relatorio_group_visits_v1';
const STORAGE_ATTENDANCE_KEY = 'relatorio_meeting_attendance_v1';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadStoredPublishers(): Publisher[] {
  try {
    const raw = localStorage.getItem(STORAGE_PUBLISHERS_KEY);
    if (!raw) return INITIAL_PUBLISHERS;
    const parsed = JSON.parse(raw) as Publisher[];
    if (
      Array.isArray(parsed) &&
      parsed.length === 20 &&
      parsed.every((p, idx) => p.id === `pub-${idx + 1}`)
    ) {
      return INITIAL_PUBLISHERS;
    }
    return parsed;
  } catch {
    return INITIAL_PUBLISHERS;
  }
}

export default function App() {
  const isPublicSelfReportMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const modo = (params.get('modo') || '').toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      path.includes('enviar-relatorio') ||
      modo === 'publico' ||
      params.has('publicador') ||
      hash.includes('enviar-relatorio')
    );
  }, []);

  const [publishers, setPublishers] = useState<Publisher[]>(loadStoredPublishers);
  const [reports, setReports] = useState<ActivityReport[]>(() =>
    loadStored<ActivityReport[]>(STORAGE_REPORTS_KEY, INITIAL_REPORTS),
  );
  const [pendingSelfReports, setPendingSelfReports] = useState<PendingSelfReport[]>(() =>
    loadStored<PendingSelfReport[]>(STORAGE_PENDING_SELF_REPORTS_KEY, []),
  );
  const [serviceGroups, setServiceGroups] = useState<ServiceGroup[]>(() =>
    loadStored<ServiceGroup[]>(STORAGE_GROUPS_KEY, DEFAULT_SERVICE_GROUPS),
  );
  const [overseerSettings, setOverseerSettings] = useState<ServiceOverseerSettings>(() =>
    loadStored<ServiceOverseerSettings>(STORAGE_OVERSEER_KEY, DEFAULT_SERVICE_OVERSEER),
  );
  const [groupVisits, setGroupVisits] = useState<GroupVisit[]>(() =>
    loadStored<GroupVisit[]>(STORAGE_VISITS_KEY, []),
  );
  const [attendanceRecords, setAttendanceRecords] = useState<MeetingAttendance[]>(() =>
    loadStored<MeetingAttendance[]>(STORAGE_ATTENDANCE_KEY, []),
  );

  const [activeMonth, setActiveMonth] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const mesParam = new URLSearchParams(window.location.search).get('mes');
      if (mesParam && /^\d{4}-\d{2}$/.test(mesParam)) {
        return mesParam;
      }
    }
    return loadStored<string>(STORAGE_MONTH_KEY, DEFAULT_MONTH_KEY);
  });

  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    isPublicSelfReportMode ? 'enviar_relatorio' : 'resposta',
  );

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [modalInitialPublisher, setModalInitialPublisher] = useState<Publisher | null>(null);
  const [editingReport, setEditingReport] = useState<ActivityReport | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(isSupabaseConfigured);

  // Autenticação Real do Usuário
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(Boolean(isSupabaseConfigured));

  const [portalSettings, setPortalSettings] = useState<PortalSettings>(() =>
    loadStored<PortalSettings>(STORAGE_PORTAL_SETTINGS_KEY, DEFAULT_PORTAL_SETTINGS),
  );

  const isUnlocked = useMemo(() => {
    if (!isSupabaseConfigured) return true;
    return Boolean(currentUserProfile && currentUserProfile.active);
  }, [currentUserProfile]);

  // Persistências Locais (Cache Offline Seguro)
  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', isDark);
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {}
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PUBLISHERS_KEY, JSON.stringify(publishers));
    } catch {}
  }, [publishers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REPORTS_KEY, JSON.stringify(reports));
    } catch {}
  }, [reports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PENDING_SELF_REPORTS_KEY, JSON.stringify(pendingSelfReports));
    } catch {}
  }, [pendingSelfReports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GROUPS_KEY, JSON.stringify(serviceGroups));
    } catch {}
  }, [serviceGroups]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OVERSEER_KEY, JSON.stringify(overseerSettings));
    } catch {}
  }, [overseerSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VISITS_KEY, JSON.stringify(groupVisits));
    } catch {}
  }, [groupVisits]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ATTENDANCE_KEY, JSON.stringify(attendanceRecords));
    } catch {}
  }, [attendanceRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MONTH_KEY, JSON.stringify(activeMonth));
    } catch {}
  }, [activeMonth]);

  // Checa Sessão Supabase Auth no carregamento inicial
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setCheckingAuth(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session?.user) {
        authFetchCurrentProfile(session.user.id)
          .then((profile) => {
            if (active && profile && profile.active) {
              setCurrentUserProfile(profile);
            } else if (active) {
              authSignOutPortal();
              setCurrentUserProfile(null);
            }
          })
          .catch(() => {
            if (active) setCurrentUserProfile(null);
          })
          .finally(() => {
            if (active) setCheckingAuth(false);
          });
      } else {
        setCheckingAuth(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setCurrentUserProfile(null);
      } else if (session?.user) {
        const profile = await authFetchCurrentProfile(session.user.id);
        if (active && profile && profile.active) {
          setCurrentUserProfile(profile);
        }
      }
    });

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Carregamento de dados (Protegido ou Modo Público)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let active = true;

    // Modo Público: busca APENAS lista básica de nomes via RPC (sem telefones/WhatsApp)
    if (isPublicSelfReportMode) {
      setLoadingCloud(true);
      dbFetchPublicPublishers()
        .then((publicList) => {
          if (!active) return;
          const mapped: Publisher[] = publicList.map((p) => ({
            id: p.id,
            name: p.name,
            group: 'Congregação',
            privilege: p.privilege,
            active: true,
          }));
          setPublishers(mapped);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingCloud(false);
        });
      return;
    }

    // Modo Administrativo: carrega tudo SOMENTE se autenticado
    if (!isUnlocked) {
      setLoadingCloud(false);
      return;
    }

    setLoadingCloud(true);

    const loadAllProtectedData = async () => {
      try {
        const [cloudData, pending, groups, overseer, visits, attendance, settings] =
          await Promise.all([
            dbFetchAll(),
            dbFetchPendingSelfReports().catch(() => []),
            dbFetchServiceGroups().catch(() => DEFAULT_SERVICE_GROUPS),
            dbFetchServiceOverseer().catch(() => DEFAULT_SERVICE_OVERSEER),
            dbFetchGroupVisits().catch(() => []),
            dbFetchMeetingAttendance().catch(() => []),
            dbFetchPortalSettings().catch(() => DEFAULT_PORTAL_SETTINGS),
          ]);

        if (!active) return;

        setPublishers(cloudData.publishers);
        setReports(cloudData.reports);
        setPendingSelfReports(pending);
        setServiceGroups(groups);
        setOverseerSettings(overseer);
        setGroupVisits(visits);
        setAttendanceRecords(attendance);
        setPortalSettings(settings);
      } catch (err) {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Falha ao sincronizar dados.';
          notify(`Erro ao carregar dados: ${msg}`, 'error');
        }
      } finally {
        if (active) setLoadingCloud(false);
      }
    };

    loadAllProtectedData();

    // Inscrição em Tempo Real (Realtime)
    const channel = supabase
      .channel('congregacao-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'publishers' },
        () => {
          dbFetchAll()
            .then((d) => {
              if (active) setPublishers(d.publishers);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_reports' },
        () => {
          dbFetchAll()
            .then((d) => {
              if (active) setReports(d.reports);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pending_self_reports' },
        () => {
          dbFetchPendingSelfReports()
            .then((pending) => {
              if (active) setPendingSelfReports(pending);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'portal_settings' },
        () => {
          dbFetchPortalSettings()
            .then((s) => {
              if (active) setPortalSettings(s);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'service_groups' },
        () => {
          dbFetchServiceGroups()
            .then((g) => {
              if (active) setServiceGroups(g);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_visits' },
        () => {
          dbFetchGroupVisits()
            .then((v) => {
              if (active) setGroupVisits(v);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meeting_attendance' },
        () => {
          dbFetchMeetingAttendance()
            .then((a) => {
              if (active) setAttendanceRecords(a);
            })
            .catch(() => {});
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase?.removeChannel(channel);
    };
  }, [isPublicSelfReportMode, isUnlocked]);

  const notify = (text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId();
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const handleSignIn = async (
    email: string,
    pass: string,
    accessCode: string,
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const { profile } = await authSignInPortal(email, pass, accessCode);
      setCurrentUserProfile(profile);
      notify(`Bem-vindo, ${profile.fullName}!`, 'success');
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar.';
      return { success: false, error: msg };
    }
  };

  const handleLockPortal = async () => {
    await authSignOutPortal();
    setCurrentUserProfile(null);
    setSettingsModalOpen(false);
    notify('Sessão encerrada com segurança.', 'info');
  };

  const handleSavePortalSettings = async (next: PortalSettings): Promise<boolean> => {
    if (currentUserProfile?.role !== 'administrador') {
      notify('Apenas o Administrador pode alterar os códigos do portal.', 'error');
      return false;
    }
    try {
      if (isSupabaseConfigured) {
        await dbSavePortalSettings(next);
      }
      setPortalSettings(next);
      notify('Códigos de acesso atualizados no banco.');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar configurações.';
      notify(`Erro: ${msg}`, 'error');
      return false;
    }
  };

  const handleExportBackup = async (): Promise<void> => {
    const userEmail = currentUserProfile?.email || 'admin@congregacao';
    const data = await dbExportFullBackup(userEmail);
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_relatorio_congregacao_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Backup completo baixado com sucesso!');
  };

  const handleRestoreBackup = async (file: File): Promise<boolean> => {
    if (currentUserProfile?.role !== 'administrador') {
      notify('Apenas o Administrador pode restaurar arquivos de backup.', 'error');
      return false;
    }
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !parsed.publishers || !parsed.reports) {
      throw new Error('Arquivo de backup inválido ou em formato incompatível.');
    }
    await dbRestoreFullBackup(parsed);
    const data = await dbFetchAll();
    setPublishers(data.publishers);
    setReports(data.reports);
    notify('Backup restaurado e sincronizado com o banco de dados!');
    return true;
  };

  const registeredNamesNorm = useMemo(() => {
    const set = new Set<string>();
    publishers.forEach((p) => {
      const n = normalizeText(p.name);
      if (n) set.add(n);
    });
    return set;
  }, [publishers]);

  const submittedNormNames = useMemo(() => {
    const set = new Set<string>();
    reports
      .filter((r) => r.monthKey === activeMonth)
      .forEach((r) => {
        const n = normalizeText(r.publisherName);
        if (n) set.add(n);
      });
    return set;
  }, [reports, activeMonth]);

  const monthOptions = useMemo(() => getMonthOptions(6), []);

  const openNewReportModal = (publisher: Publisher | null, existingReport: ActivityReport | null) => {
    setModalInitialPublisher(publisher);
    setEditingReport(existingReport);
    setReportModalOpen(true);
  };

  const handleSaveReport = (
    data: {
      publisherName: string;
      publisherId?: string;
      privilegeSnapshot: PrivilegeType;
      participated: boolean;
      hours: number | null;
      bibleStudies: number | null;
      auxiliaryPioneer: AuxiliaryPioneerOption;
      notes: string;
    },
    addToCadastroIfMissing: boolean,
    newPublisherPrivilege: PrivilegeType,
  ) => {
    let resolvedPubId = data.publisherId;
    if (addToCadastroIfMissing && !registeredNamesNorm.has(normalizeText(data.publisherName))) {
      const newPub: Publisher = {
        id: generateId(),
        name: cleanDisplayName(data.publisherName),
        group: 'Sem Grupo',
        privilege: newPublisherPrivilege,
        active: true,
      };
      setPublishers((prev) => [...prev, newPub]);
      resolvedPubId = newPub.id;
      dbUpsertPublishers([newPub]).catch((err) =>
        notify(`Erro ao salvar publicador: ${err.message}`, 'error'),
      );
    }

    if (editingReport) {
      const updatedReport: ActivityReport = {
        ...editingReport,
        privilegeSnapshot: data.privilegeSnapshot,
        participated: data.participated,
        hours: data.hours,
        bibleStudies: data.bibleStudies,
        auxiliaryPioneer: data.auxiliaryPioneer,
        notes: data.notes,
      };
      setReports((prev) => prev.map((r) => (r.id === editingReport.id ? updatedReport : r)));
      dbUpsertReports([updatedReport]).catch((err) =>
        notify(`Erro ao atualizar relatório: ${err.message}`, 'error'),
      );
      notify(`Relatório de ${data.publisherName} atualizado.`);
    } else {
      const existingSameMonth = reports.find(
        (r) =>
          r.monthKey === activeMonth &&
          normalizeText(r.publisherName) === normalizeText(data.publisherName),
      );

      if (existingSameMonth) {
        const updatedReport: ActivityReport = {
          ...existingSameMonth,
          timestamp: new Date().toISOString(),
          publisherId: resolvedPubId ?? existingSameMonth.publisherId,
          privilegeSnapshot: data.privilegeSnapshot,
          participated: data.participated,
          hours: data.hours,
          bibleStudies: data.bibleStudies,
          auxiliaryPioneer: data.auxiliaryPioneer,
          notes: data.notes,
        };
        setReports((prev) =>
          prev.map((r) => (r.id === existingSameMonth.id ? updatedReport : r)),
        );
        dbUpsertReports([updatedReport]).catch((err) =>
          notify(`Erro ao atualizar relatório: ${err.message}`, 'error'),
        );
        notify(`Relatório de ${data.publisherName} atualizado para ${formatMonthLabel(activeMonth)}.`);
      } else {
        const newReport: ActivityReport = {
          id: generateId(),
          monthKey: activeMonth,
          timestamp: new Date().toISOString(),
          publisherName: cleanDisplayName(data.publisherName),
          publisherId: resolvedPubId,
          privilegeSnapshot: data.privilegeSnapshot,
          participated: data.participated,
          hours: data.hours,
          bibleStudies: data.bibleStudies,
          auxiliaryPioneer: data.auxiliaryPioneer,
          notes: data.notes,
        };
        setReports((prev) => [newReport, ...prev]);
        dbUpsertReports([newReport]).catch((err) =>
          notify(`Erro ao salvar relatório: ${err.message}`, 'error'),
        );
        notify(`Atividade de ${data.publisherName} registrada.`);
      }
    }

    setReportModalOpen(false);
    setEditingReport(null);
    setModalInitialPublisher(null);
  };

  const handleSubmitSelfReport = (payload: EnviarRelatorioPayload) => {
    const normPubName = normalizeText(payload.publisher.name);
    const targetMonth = payload.monthKey || activeMonth;
    const existingSameMonth = reports.find(
      (r) =>
        r.monthKey === targetMonth &&
        (r.publisherId === payload.publisher.id ||
          normalizeText(r.publisherName) === normPubName),
    );

    if (existingSameMonth) {
      const updatedReport: ActivityReport = {
        ...existingSameMonth,
        timestamp: new Date().toISOString(),
        publisherId: payload.publisher.id,
        privilegeSnapshot: payload.publisher.privilege,
        participated: payload.participated,
        hours: payload.hours,
        bibleStudies: payload.bibleStudies,
        auxiliaryPioneer: payload.auxiliaryPioneer,
        notes: payload.notes,
      };
      setReports((prev) =>
        prev.map((r) => (r.id === existingSameMonth.id ? updatedReport : r)),
      );
      dbUpsertReports([updatedReport]).catch((err) =>
        notify(`Erro ao atualizar relatório: ${err.message}`, 'error'),
      );
      notify(
        `Relatório de ${payload.publisher.name} atualizado para ${formatMonthLabel(targetMonth)}.`,
      );
      return;
    }

    const newReport: ActivityReport = {
      id: generateId(),
      monthKey: targetMonth,
      timestamp: new Date().toISOString(),
      publisherName: cleanDisplayName(payload.publisher.name),
      publisherId: payload.publisher.id,
      privilegeSnapshot: payload.publisher.privilege,
      participated: payload.participated,
      hours: payload.hours,
      bibleStudies: payload.bibleStudies,
      auxiliaryPioneer: payload.auxiliaryPioneer,
      notes: payload.notes,
    };

    setReports((prev) => [newReport, ...prev]);
    dbUpsertReports([newReport]).catch((err) =>
      notify(`Erro ao salvar relatório: ${err.message}`, 'error'),
    );
    notify(`Relatório de ${payload.publisher.name} enviado com sucesso!`);
  };

  const handleSubmitPublicReport = async (
    payload: EnviarRelatorioPayload,
  ): Promise<boolean> => {
    const targetMonth = payload.monthKey || activeMonth;
    const entry: PendingSelfReport = {
      id: generateId(),
      monthKey: targetMonth,
      submittedAt: new Date().toISOString(),
      publisherId: payload.publisher.id,
      publisherName: cleanDisplayName(payload.publisher.name),
      privilegeSnapshot: payload.publisher.privilege,
      participated: payload.participated,
      hours: payload.hours,
      bibleStudies: payload.bibleStudies,
      auxiliaryPioneer: payload.auxiliaryPioneer,
      notes: payload.notes,
      status: 'pendente',
    };

    try {
      if (isSupabaseConfigured) {
        await dbUpsertPendingSelfReport(entry);
      }
      setPendingSelfReports((prev) => [entry, ...prev]);
      return true;
    } catch {
      return false;
    }
  };

  const handleConfirmPendingReport = (item: PendingSelfReport) => {
    const normPubName = normalizeText(item.publisherName);
    const existingSameMonth = reports.find(
      (r) =>
        r.monthKey === item.monthKey &&
        (r.publisherId === item.publisherId || normalizeText(r.publisherName) === normPubName),
    );

    const officialReport: ActivityReport = {
      id: existingSameMonth ? existingSameMonth.id : generateId(),
      monthKey: item.monthKey,
      timestamp: new Date().toISOString(),
      publisherName: item.publisherName,
      publisherId: item.publisherId,
      privilegeSnapshot: item.privilegeSnapshot,
      participated: item.participated,
      hours: item.hours,
      bibleStudies: item.bibleStudies,
      auxiliaryPioneer: item.auxiliaryPioneer,
      notes: item.notes,
    };

    setReports((prev) => {
      const idx = prev.findIndex((r) => r.id === officialReport.id);
      return idx >= 0 ? prev.map((r, i) => (i === idx ? officialReport : r)) : [officialReport, ...prev];
    });

    setPendingSelfReports((prev) => prev.filter((p) => p.id !== item.id));

    dbUpsertReports([officialReport]).catch((err) =>
      notify(`Erro ao confirmar relatório: ${err.message}`, 'error'),
    );
    dbDeletePendingSelfReport(item.id).catch((err) =>
      notify(`Erro ao limpar fila de pendentes: ${err.message}`, 'error'),
    );
    notify(`Relatório de ${item.publisherName} confirmado para a planilha oficial.`);
  };

  const handleRejectPendingReport = (id: string) => {
    setPendingSelfReports((prev) => prev.filter((p) => p.id !== id));
    dbDeletePendingSelfReport(id).catch((err) =>
      notify(`Erro ao descartar envio: ${err.message}`, 'error'),
    );
    notify('Envio descartado.', 'info');
  };

  const handleDeleteReport = (id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id));
    dbDeleteReport(id).catch((err) =>
      notify(`Erro ao excluir relatório: ${err.message}`, 'error'),
    );
    notify('Registro removido.', 'info');
  };

  const handleAddPublisher = (pub: Omit<Publisher, 'id'>) => {
    const newPub: Publisher = { ...pub, id: generateId() };
    setPublishers((prev) => [...prev, newPub]);
    dbUpsertPublishers([newPub]).catch((err) =>
      notify(`Erro ao adicionar publicador: ${err.message}`, 'error'),
    );
    notify(`${pub.name} adicionado ao cadastro.`);
  };

  const handleUpdatePublisher = (updated: Publisher) => {
    setPublishers((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    dbUpsertPublishers([updated]).catch((err) =>
      notify(`Erro ao atualizar publicador: ${err.message}`, 'error'),
    );
    notify(`${updated.name} atualizado.`);
  };

  const handleSavePublisherPhone = async (
    publisher: Publisher,
    rawPhone: string,
  ): Promise<boolean> => {
    try {
      const cleanedPhone = rawPhone.replace(/\D/g, '');
      const updated: Publisher = {
        ...publisher,
        phone: cleanedPhone || undefined,
      };
      setPublishers((prev) => prev.map((p) => (p.id === publisher.id ? updated : p)));
      await dbUpsertPublishers([updated]);
      notify(
        cleanedPhone
          ? `WhatsApp de ${publisher.name} salvo.`
          : `WhatsApp de ${publisher.name} removido.`,
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar WhatsApp.';
      notify(msg, 'error');
      return false;
    }
  };

  const handleDeletePublisher = (id: string) => {
    setPublishers((prev) => prev.filter((p) => p.id !== id));
    dbDeletePublisher(id).catch((err) =>
      notify(`Erro ao remover publicador: ${err.message}`, 'error'),
    );
    notify('Publicador removido do cadastro.', 'info');
  };

  const handleClearAllPublishers = () => {
    if (currentUserProfile?.role !== 'administrador') {
      notify('Apenas o Administrador pode limpar o cadastro.', 'error');
      return;
    }
    setPublishers([]);
    dbClearPublishers().catch((err) =>
      notify(`Erro ao limpar lista no Supabase: ${err.message}`, 'error'),
    );
    notify('Todos os publicadores foram removidos.', 'info');
  };

  const handleRestoreInitialPublishers = () => {
    setPublishers(INITIAL_PUBLISHERS);
    dbUpsertPublishers(INITIAL_PUBLISHERS).catch((err) =>
      notify(`Erro ao restaurar lista: ${err.message}`, 'error'),
    );
    notify('Lista padrão restaurada.');
  };

  const handleSaveServiceGroup = (group: ServiceGroup) => {
    const exists = serviceGroups.some((g) => g.id === group.id);
    setServiceGroups((prev) =>
      exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group],
    );
    dbUpsertServiceGroup(group).catch((err) =>
      notify(`Erro ao salvar grupo: ${err.message}`, 'error'),
    );
    notify(`Grupo "${group.name}" salvo.`);
  };

  const handleDeleteServiceGroup = (groupId: string) => {
    setServiceGroups((prev) => prev.filter((g) => g.id !== groupId));
    dbDeleteServiceGroup(groupId).catch((err) =>
      notify(`Erro ao remover grupo: ${err.message}`, 'error'),
    );
    notify('Grupo removido.', 'info');
  };

  const handleAssignPublisherGroup = (publisher: Publisher, group: ServiceGroup) => {
    const updated: Publisher = {
      ...publisher,
      group: group.name,
      groupId: group.id,
    };
    setPublishers((prev) => prev.map((p) => (p.id === publisher.id ? updated : p)));
    dbUpsertPublishers([updated]).catch((err) =>
      notify(`Erro ao vincular publicador: ${err.message}`, 'error'),
    );
    notify(`${publisher.name} vinculado ao grupo ${group.name}.`);
  };

  const handleSaveOverseerSettings = (next: ServiceOverseerSettings) => {
    setOverseerSettings(next);
    dbSaveServiceOverseer(next).catch((err) =>
      notify(`Erro ao salvar supervisor: ${err.message}`, 'error'),
    );
    notify('Configurações do Supervisor e Ciclo atualizadas.');
  };

  const handleSaveGroupVisit = (visit: GroupVisit) => {
    const exists = groupVisits.some((v) => v.id === visit.id);
    setGroupVisits((prev) =>
      exists ? prev.map((v) => (v.id === visit.id ? visit : v)) : [visit, ...prev],
    );
    dbUpsertGroupVisit(visit).catch((err) =>
      notify(`Erro ao salvar visita: ${err.message}`, 'error'),
    );
    notify(`Visita ao ${visit.groupNameSnapshot} salva.`);
  };

  const handleDeleteGroupVisit = (visitId: string) => {
    setGroupVisits((prev) => prev.filter((v) => v.id !== visitId));
    dbDeleteGroupVisit(visitId).catch((err) =>
      notify(`Erro ao remover visita: ${err.message}`, 'error'),
    );
    notify('Registro de visita removido.', 'info');
  };

  const handleSaveAttendance = (record: MeetingAttendance) => {
    setAttendanceRecords((prev) => {
      const exists = prev.some((r) => r.monthKey === record.monthKey);
      return exists ? prev.map((r) => (r.monthKey === record.monthKey ? record : r)) : [...prev, record];
    });
    dbUpsertMeetingAttendance(record).catch((err) =>
      notify(`Erro ao salvar assistência: ${err.message}`, 'error'),
    );
    notify('Assistência salva com sucesso.');
  };

  const handleBulkImportAttendance = (records: MeetingAttendance[]) => {
    setAttendanceRecords((prev) => {
      const map = new Map<string, MeetingAttendance>();
      prev.forEach((r) => map.set(r.monthKey, r));
      records.forEach((r) => map.set(r.monthKey, r));
      return Array.from(map.values());
    });
    Promise.all(records.map((r) => dbUpsertMeetingAttendance(r))).catch((err) =>
      notify(`Erro ao salvar assistência: ${err.message}`, 'error'),
    );
  };

  const handleDeleteAttendance = (id: string) => {
    setAttendanceRecords((prev) => prev.filter((r) => r.id !== id && r.monthKey !== id));
    dbDeleteMeetingAttendance(id).catch((err) =>
      notify(`Erro ao remover assistência: ${err.message}`, 'error'),
    );
    notify('Registro de assistência removido.', 'info');
  };

  const handleBulkImportCartoes = (
    updatedPublishers: Publisher[],
    upsertedReports: ActivityReport[],
  ) => {
    if (updatedPublishers.length > 0) {
      setPublishers((prev) => {
        const map = new Map<string, Publisher>();
        prev.forEach((p) => map.set(p.id, p));
        updatedPublishers.forEach((p) => map.set(p.id, p));
        return Array.from(map.values());
      });
      dbUpsertPublishers(updatedPublishers).catch((err) =>
        notify(`Erro ao salvar dados: ${err.message}`, 'error'),
      );
    }

    if (upsertedReports.length > 0) {
      setReports((prev) => {
        const map = new Map<string, ActivityReport>();
        prev.forEach((r) => map.set(r.id, r));
        upsertedReports.forEach((r) => map.set(r.id, r));
        return Array.from(map.values());
      });
      dbUpsertReports(upsertedReports).catch((err) =>
        notify(`Erro ao salvar relatórios: ${err.message}`, 'error'),
      );
    }

    notify('Cartões S-21 sincronizados com sucesso.');
  };

  const handleEditMonthReport = (report: ActivityReport) => {
    const matchedPub = publishers.find((p) => p.id === report.publisherId) || null;
    openNewReportModal(matchedPub, report);
  };

  const handleImportToCadastro = (importedPublishers: Publisher[], replaceAll: boolean) => {
    if (replaceAll) {
      setPublishers(importedPublishers);
      dbClearPublishers()
        .then(() => dbUpsertPublishers(importedPublishers))
        .catch((err) => notify(`Erro ao importar: ${err.message}`, 'error'));
      notify(`Cadastro substituído com ${importedPublishers.length} publicadores.`);
    } else {
      setPublishers((prev) => [...prev, ...importedPublishers]);
      dbUpsertPublishers(importedPublishers).catch((err) =>
        notify(`Erro ao importar: ${err.message}`, 'error'),
      );
      notify(`${importedPublishers.length} publicadores importados.`);
    }
    setImportModalOpen(false);
  };

  const handleImportToReports = (rows: ParsedRow[]) => {
    const upserted: ActivityReport[] = [];
    setReports((prev) => {
      const next = [...prev];
      rows.forEach((row) => {
        const cleaned = cleanDisplayName(row.name);
        const norm = normalizeText(cleaned);
        if (!cleaned) return;
        const idx = next.findIndex(
          (r) => r.monthKey === activeMonth && normalizeText(r.publisherName) === norm,
        );
        const reportPayload: ActivityReport = {
          id: idx >= 0 ? next[idx].id : generateId(),
          monthKey: activeMonth,
          timestamp: new Date().toISOString(),
          publisherName: cleaned,
          publisherId: undefined,
          privilegeSnapshot: row.privilege || 'Publicador',
          participated: row.participated ?? true,
          hours: row.hours ?? null,
          bibleStudies: row.bibleStudies ?? null,
          auxiliaryPioneer: row.auxiliaryPioneer ?? 'Não',
          notes: row.notes ?? '',
        };
        upserted.push(reportPayload);
        if (idx >= 0) {
          next[idx] = reportPayload;
        } else {
          next.unshift(reportPayload);
        }
      });
      return next;
    });

    if (upserted.length > 0) {
      dbUpsertReports(upserted).catch((err) =>
        notify(`Erro ao salvar no banco: ${err.message}`, 'error'),
      );
    }
    notify(`${rows.length} relatórios importados para ${formatMonthLabel(activeMonth)}.`);
    setImportModalOpen(false);
    setActiveTab('resposta');
  };

  const pendingConfirmationCount = pendingSelfReports.filter(
    (p) => p.status === 'pendente',
  ).length;

  const navItems: { key: TabKey; label: string }[] = [
    { key: 'resposta', label: 'Resposta' },
    {
      key: 'respostas',
      label:
        pendingConfirmationCount > 0
          ? `Relatório Salvo (${pendingConfirmationCount})`
          : 'Relatório Salvo',
    },
    { key: 'cadastro', label: 'Cadastro' },
    { key: 'quem_falta', label: 'Quem Falta' },
    { key: 'grupos', label: 'Por Grupo' },
    { key: 'visitas', label: 'Visitas' },
    { key: 'assistencia', label: 'Assistência' },
    { key: 'cartoes', label: 'Cartões S-21' },
    {
      key: 'enviar_relatorio',
      label:
        pendingConfirmationCount > 0
          ? `📱 Enviar Relatório (${pendingConfirmationCount})`
          : '📱 Enviar Relatório',
    },
  ];

  const activePublishersCount = publishers.filter((p) => p.active).length;
  const receivedCount = publishers.filter(
    (p) => p.active && submittedNormNames.has(normalizeText(p.name)),
  ).length;
  const pendingCount = activePublishersCount - receivedCount;

  // Tela de Carregamento de Sessão Inicial
  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-sm w-full text-center space-y-3 shadow-lg">
          <div className="w-8 h-8 border-3 border-blue-600/30 border-t-blue-600 rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Verificando credenciais seguras...
          </p>
        </div>
      </div>
    );
  }

  // 1. Modo Público (Link WhatsApp para o Publicador)
  if (isPublicSelfReportMode) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors">
        <div className="max-w-xl w-full mx-auto px-4 pt-4 flex justify-end">
          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
            className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            {isDark ? 'Modo Claro' : 'Modo Escuro'}
          </button>
        </div>
        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-4">
          {loadingCloud ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400 animate-pulse">
              Carregando formulário seguro...
            </div>
          ) : (
            <EnviarRelatorioTab
              monthKey={activeMonth}
              publishers={publishers}
              reports={reports}
              pendingReports={pendingSelfReports}
              isPublicMode={true}
              onSubmitReport={handleSubmitSelfReport}
              onSubmitPublicReport={handleSubmitPublicReport}
              onConfirmPendingReport={handleConfirmPendingReport}
              onRejectPendingReport={handleRejectPendingReport}
            />
          )}
        </main>
      </div>
    );
  }

  // 2. Tela de Bloqueio Real (AccessGate com E-mail + Senha + PortalJDR26)
  if (!isUnlocked) {
    return (
      <AccessGate
        isDark={isDark}
        onToggleDark={() => setIsDark((prev) => !prev)}
        onSignIn={handleSignIn}
      />
    );
  }

  // 3. Sistema Desbloqueado e Protegido
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors">
      <header className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('resposta');
              }}
              className="font-display text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Relatório Congregação
            </a>
            {currentUserProfile && (
              <span className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300">
                {currentUserProfile.role === 'administrador'
                  ? 'Admin'
                  : currentUserProfile.role === 'secretario'
                  ? 'Secretário'
                  : 'Coordenador'}
              </span>
            )}
          </div>

          <nav
            aria-label="Abas da planilha"
            className="hidden md:flex items-center gap-2.5 lg:gap-3.5 text-xs lg:text-sm font-medium overflow-x-auto"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-blue-700 text-blue-800 dark:border-blue-400 dark:text-blue-400 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => openNewReportModal(null, null)}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 rounded-lg hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Atividade</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <label
                htmlFor="month-select"
                className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
              >
                Mês de referência:
              </label>
              <select
                id="month-select"
                value={activeMonth}
                onChange={(e) => setActiveMonth(e.target.value)}
                className="h-8 px-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
                {receivedCount}/{activePublishersCount}
              </span>
              <span>recebidas</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-red-700 dark:text-red-400 font-medium">
                {pendingCount}
              </span>
              <span>faltam</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="h-8 px-3 text-xs font-medium text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Importar Word / Planilha
            </button>
            <button
              type="button"
              onClick={() => exportFullWorkbookXlsx(activeMonth, publishers, reports)}
              className="h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Exportar Excel
            </button>
            <button
              type="button"
              onClick={() => exportReportToWord(activeMonth, publishers, reports, 'completo')}
              className="h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
              Exportar Word
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              {isDark ? 'Modo Claro' : 'Modo Escuro'}
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Abrir configurações de acesso e backup"
              className="h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Settings className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              Configurações & Backup
            </button>
          </div>
        </div>

        <div className="print-container">
          {loadingCloud ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'resposta' && (
                <RespostaTab
                  monthKey={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  onOpenReportModal={(pub) => openNewReportModal(pub, null)}
                  onEditReport={(rep) => {
                    const pub = publishers.find((p) => p.id === rep.publisherId) || null;
                    openNewReportModal(pub, rep);
                  }}
                  onDeleteReport={handleDeleteReport}
                  onNotify={notify}
                />
              )}

              {activeTab === 'respostas' && (
                <RespostasFormTab
                  monthKey={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  pendingReports={pendingSelfReports}
                  onEditReport={(rep) => {
                    const pub = publishers.find((p) => p.id === rep.publisherId) || null;
                    openNewReportModal(pub, rep);
                  }}
                  onDeleteReport={handleDeleteReport}
                  onConfirmPendingReport={handleConfirmPendingReport}
                  onRejectPendingReport={handleRejectPendingReport}
                  onOpenReportModal={(pub) => openNewReportModal(pub, null)}
                />
              )}

              {activeTab === 'cadastro' && (
                <CadastroTab
                  publishers={publishers}
                  onAddPublisher={handleAddPublisher}
                  onUpdatePublisher={handleUpdatePublisher}
                  onDeletePublisher={handleDeletePublisher}
                  onClearAll={handleClearAllPublishers}
                  onRestoreInitial={handleRestoreInitialPublishers}
                  onNotify={notify}
                />
              )}

              {activeTab === 'quem_falta' && (
                <QuemFaltaTab
                  monthKey={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  onOpenReportModal={(pub) => openNewReportModal(pub, null)}
                  onSavePhone={handleSavePublisherPhone}
                  onNotify={notify}
                />
              )}

              {activeTab === 'grupos' && (
                <GruposTab
                  monthKey={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  serviceGroups={serviceGroups}
                  onSaveGroup={handleSaveServiceGroup}
                  onDeleteGroup={handleDeleteServiceGroup}
                  onAssignPublisherGroup={handleAssignPublisherGroup}
                  onQuickRegister={(pub) => openNewReportModal(pub, null)}
                  onSavePhone={handleSavePublisherPhone}
                  onNotify={notify}
                />
              )}

              {activeTab === 'visitas' && (
                <VisitasTab
                  serviceGroups={serviceGroups}
                  overseerSettings={overseerSettings}
                  groupVisits={groupVisits}
                  onSaveOverseerSettings={handleSaveOverseerSettings}
                  onSaveVisit={handleSaveGroupVisit}
                  onDeleteVisit={handleDeleteGroupVisit}
                  onNotify={notify}
                />
              )}

              {activeTab === 'assistencia' && (
                <AssistenciaTab
                  activeMonth={activeMonth}
                  attendanceRecords={attendanceRecords}
                  onSaveAttendance={handleSaveAttendance}
                  onBulkImportAttendance={handleBulkImportAttendance}
                  onDeleteAttendance={handleDeleteAttendance}
                  onNotify={notify}
                />
              )}

              {activeTab === 'cartoes' && (
                <CartoesTab
                  activeMonth={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  serviceGroups={serviceGroups}
                  onUpdatePublisher={handleUpdatePublisher}
                  onBulkImportCartoes={handleBulkImportCartoes}
                  onEditMonthReport={handleEditMonthReport}
                  onNotify={notify}
                />
              )}

              {activeTab === 'enviar_relatorio' && (
                <EnviarRelatorioTab
                  monthKey={activeMonth}
                  publishers={publishers}
                  reports={reports}
                  pendingReports={pendingSelfReports}
                  isPublicMode={false}
                  onSubmitReport={handleSubmitSelfReport}
                  onSubmitPublicReport={handleSubmitPublicReport}
                  onConfirmPendingReport={handleConfirmPendingReport}
                  onRejectPendingReport={handleRejectPendingReport}
                />
              )}
            </>
          )}
        </div>
      </main>

      {/* Modais */}
      {reportModalOpen && (
        <ReportModal
          monthKey={activeMonth}
          publishers={publishers}
          submittedNormNames={submittedNormNames}
          initialPublisher={modalInitialPublisher}
          editingReport={editingReport}
          onClose={() => {
            setReportModalOpen(false);
            setEditingReport(null);
            setModalInitialPublisher(null);
          }}
          onSave={handleSaveReport}
        />
      )}

      {importModalOpen && (
        <ImportModal
          monthKey={activeMonth}
          existingPublishers={publishers}
          onClose={() => setImportModalOpen(false)}
          onImportToCadastro={handleImportToCadastro}
          onImportToReports={handleImportToReports}
        />
      )}

      {settingsModalOpen && (
        <SettingsModal
          portalSettings={portalSettings}
          currentUserProfile={currentUserProfile}
          onClose={() => setSettingsModalOpen(false)}
          onSaveSettings={handleSavePortalSettings}
          onLockPortal={handleLockPortal}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
        />
      )}

      {/* Notificações Toast */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-2.5 rounded-lg border text-xs font-semibold shadow-lg ${
                toast.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950 dark:border-red-800 dark:text-red-200'
                  : toast.tone === 'info'
                  ? 'bg-slate-900 border-slate-800 text-white dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-200'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

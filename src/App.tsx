import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
  Home,
  Menu,
  Moon,
  Sun,
  Type,
  Users,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import {
  AllowedPartKey,
  AppTab,
  AssignmentHistoryItem,
  CircuitVisitReport,
  FieldServiceGroup,
  FontScale,
  GroupVisit,
  MeetingAttendance,
  Participant,
  ParticipantCategory,
  ParticipantS21Metadata,
  PermanentDeleteCheckResult,
  RegistrationRequest,
  ServiceReport,
  SpeakerAssignment,
  ThemeMode,
  TrashedParticipant,
  UserNote,
  UserNotification,
  UserProfile,
  UserRole,
  WeekSchedule,
  WeekWorkbook,
} from './types';
import {
  canonicalPublisherKey,
  createBlankScheduleFromWorkbook,
  createBlankUpcomingWeeks,
  DEFAULT_FIELD_GROUP_NAMES,
  duplicateWeekForNextWeek,
  findCurrentWeekIndex,
  getInitialParticipantsSeed,
  getInitialWorkbookSeed,
  LEGACY_REPLACED_SEED_NAMES,
  OFFICIAL_ELDERS,
  OFFICIAL_MINISTERIAL_SERVANTS,
  OFFICIAL_PUBLISHERS,
  PLACEHOLDER_SEED_NAMES,
  REGULAR_PIONEER_KEYS,
  REMOVED_OFFICIAL_NAMES,
  resolveFieldGroupName,
} from './utils/workbookTemplates';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RiverBackground } from './components/RiverBackground';
import { WelcomeScreen } from './components/WelcomeScreen';
import { HomeView } from './components/HomeView';
import { WorkbookView } from './components/WorkbookView';
import { ScheduleView } from './components/ScheduleView';
import { ParticipantsAndMoreView } from './components/ParticipantsAndMoreView';
import { ServiceReportsTab } from './components/ServiceReportsTab';
import { OradoresTab } from './components/OradoresTab';
import { CircuitVisitSavePayload } from './components/CircuitVisitReportTab';
import { PortalSelectorModal } from './components/PortalSelectorModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const BOOTSTRAPPED_ELDER_EMAILS = new Set([
  'silvaevangcelio@gmail.com',
  'afnapoleao@hotmail.com',
  'marcoscatharinalemos@gmail.com',
]);

const ADMIN_EMAILS = new Set(['silvaevangcelio@gmail.com']);

function getInitialUrlContext(): {
  tab: AppTab | null;
  reportMonth?: string;
  groupNumber?: number;
  simpleReportMode: boolean;
} {
  if (typeof window === 'undefined') return { tab: null, simpleReportMode: false };
  try {
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    const isReportPath = path === '/enviar-relatorio' || path === '/relatorio';
    const params = new URLSearchParams(window.location.search);
    const rawTab = (params.get('tab') || '').toLowerCase();
    const validTabs: AppTab[] = [
      'inicio',
      'apostila',
      'escala',
      'relatorios',
      'oradores',
      'mais',
    ];
    const simpleReportMode = isReportPath || params.get('modo') === 'enviar';
    const tab = simpleReportPathTab(isReportPath, rawTab, validTabs);
    const rawMonth = params.get('mes') || '';
    const reportMonth = /^[0-9]{4}-[0-9]{2}$/.test(rawMonth) ? rawMonth : undefined;
    const rawGroup = Number(params.get('grupo') || '');
    const groupNumber =
      Number.isInteger(rawGroup) && rawGroup >= 1 && rawGroup <= 5 ? rawGroup : undefined;
    return { tab, reportMonth, groupNumber, simpleReportMode };
  } catch {
    return { tab: null, simpleReportMode: false };
  }
}

function simpleReportPathTab(
  isReportPath: boolean,
  rawTab: string,
  validTabs: AppTab[]
): AppTab | null {
  if (isReportPath) return 'relatorios';
  return validTabs.includes(rawTab as AppTab) ? (rawTab as AppTab) : null;
}

function AppContent() {
  const initialUrlContext = useMemo(() => getInitialUrlContext(), []);
  const [simpleReportMode, setSimpleReportMode] = useState<boolean>(
    initialUrlContext.simpleReportMode
  );
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [elderDocExists, setElderDocExists] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('jvm_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [fontScale, setFontScale] = useState<FontScale>(() => {
    const saved = localStorage.getItem('jvm_font_scale');
    if (saved === 'large' || saved === 'xlarge') return saved;
    return 'normal';
  });

  const [activeTab, setActiveTab] = useState<AppTab>(initialUrlContext.tab ?? 'inicio');
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [weeks, setWeeks] = useState<WeekWorkbook[]>([]);
  const [schedules, setSchedules] = useState<WeekSchedule[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [trashedParticipants, setTrashedParticipants] = useState<TrashedParticipant[]>([]);
  const [historyItems, setHistoryItems] = useState<AssignmentHistoryItem[]>([]);
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>([]);
  const [participantPhones, setParticipantPhones] = useState<Record<string, string>>({});
  const [participantS21Meta, setParticipantS21Meta] = useState<
    Record<string, ParticipantS21Metadata>
  >({});
  const [circuitVisits, setCircuitVisits] = useState<CircuitVisitReport[]>([]);
  const [serviceReports, setServiceReports] = useState<ServiceReport[]>([]);
  const [fieldGroups, setFieldGroups] = useState<FieldServiceGroup[]>([]);
  const [groupVisits, setGroupVisits] = useState<GroupVisit[]>([]);
  const [meetingAttendance, setMeetingAttendance] = useState<MeetingAttendance[]>([]);
  const [speakerAssignments, setSpeakerAssignments] = useState<SpeakerAssignment[]>([]);

  const [activeNoteTarget, setActiveNoteTarget] = useState<{
    partId: string;
    partTitle: string;
  } | null>(null);
  const [triggerCreateBlank, setTriggerCreateBlank] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);
  const [trashLoaded, setTrashLoaded] = useState(false);
  const autoSyncedRef = useRef(false);
  const cleanedBibleReadingTitleRef = useRef(false);
  const migratedFieldGroupNamesRef = useRef(false);
  const knownServiceReportIdsRef = useRef<Set<string>>(new Set());
  const serviceReportsLoadedRef = useRef(false);

  const pendingRegRef = useRef<{
    displayName: string;
    requestedCategory: UserRole;
  } | null>(null);
  const pendingTabAfterSignInRef = useRef<AppTab | null>(
    initialUrlContext.tab === 'relatorios' || initialUrlContext.simpleReportMode
      ? 'relatorios'
      : null
  );

  const [showPortalSelector, setShowPortalSelector] = useState<boolean>(() => {
    if (initialUrlContext.tab === 'relatorios' || initialUrlContext.simpleReportMode) return false;
    try {
      return sessionStorage.getItem('jvm_portal_selector_seen') !== '1';
    } catch {
      return true;
    }
  });

  const dismissPortalSelector = () => {
    try {
      sessionStorage.setItem('jvm_portal_selector_seen', '1');
    } catch {
      // Ignore storage errors
    }
    setShowPortalSelector(false);
  };

  const isElder = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    if (BOOTSTRAPPED_ELDER_EMAILS.has((firebaseUser.email || '').toLowerCase())) return true;
    return elderDocExists || profile?.role === 'anciao';
  }, [firebaseUser, elderDocExists, profile]);

  const isAdmin = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    return ADMIN_EMAILS.has((firebaseUser.email || '').toLowerCase());
  }, [firebaseUser]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Sync HTML theme class & font scale
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('jvm_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
    localStorage.setItem('jvm_font_scale', fontScale);
  }, [fontScale]);

  // Startup connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Auth listener & initial profile creation
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setElderDocExists(false);
        setWeeks([]);
        setSchedules([]);
        setParticipants([]);
        setTrashedParticipants([]);
        setTrashLoaded(false);
        setHistoryItems([]);
        setNotes([]);
        setNotifications([]);
        setRegistrationRequests([]);
        setParticipantPhones({});
        setParticipantS21Meta({});
        setCircuitVisits([]);
        setServiceReports([]);
        setFieldGroups([]);
        setGroupVisits([]);
        setMeetingAttendance([]);
        setSpeakerAssignments([]);
        setAuthReady(true);
        return;
      }

      try {
        const isBootstrap =
          user.emailVerified &&
          BOOTSTRAPPED_ELDER_EMAILS.has((user.email || '').toLowerCase());
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        const pendingReg = pendingRegRef.current;
        pendingRegRef.current = null;

        if (!snap.exists()) {
          const rawChosen =
            pendingReg?.displayName || user.displayName || 'Irmão da Congregação';
          const chosenName =
            rawChosen.trim().length >= 2 ? rawChosen.trim() : 'Irmão da Congregação';
          const initialRole: UserRole = isBootstrap ? 'anciao' : 'publicador';

          await setDoc(userRef, {
            uid: user.uid,
            displayName: chosenName.slice(0, 120),
            role: initialRole,
            fontScale,
            theme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
            uid: user.uid,
            email: (user.email || '').slice(0, 200),
            updatedAt: serverTimestamp(),
          });

            if (pendingReg && !isBootstrap) {
              await setDoc(doc(db, 'registrationRequests', user.uid), {
                uid: user.uid,
                displayName: chosenName.slice(0, 120),
                requestedCategory: pendingReg.requestedCategory,
                status: 'pendente',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else if (isBootstrap) {
            const existingData = snap.data() as UserProfile;
            if (existingData.role !== 'anciao') {
              await updateDoc(userRef, {
                role: 'anciao',
                updatedAt: serverTimestamp(),
              });
            }
          }

        if (isBootstrap) {
          const elderRef = doc(db, 'elders', user.uid);
          const elderSnap = await getDoc(elderRef);
          if (!elderSnap.exists()) {
            const rawElderName = user.displayName || 'Ancião Administrador';
            const safeElderName =
              rawElderName.trim().length >= 2
                ? rawElderName.trim().slice(0, 120)
                : 'Ancião Administrador';
            await setDoc(elderRef, {
              uid: user.uid,
              email: (user.email || '').slice(0, 200),
              displayName: safeElderName,
              grantedBy: user.uid,
              createdAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        console.error('Erro ao inicializar perfil do usuário:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Real-time listeners (strictly gated on authReady && firebaseUser)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.theme === 'dark' || data.theme === 'light') {
            setTheme(data.theme);
          }
          if (
            data.fontScale === 'normal' ||
            data.fontScale === 'large' ||
            data.fontScale === 'xlarge'
          ) {
            setFontScale(data.fontScale);
          }
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`)
    );

    const unsubElder = onSnapshot(
      doc(db, 'elders', firebaseUser.uid),
      (snap) => {
        setElderDocExists(snap.exists());
      },
      (error) => handleFirestoreError(error, OperationType.GET, `elders/${firebaseUser.uid}`)
    );

    const unsubParticipants = onSnapshot(
      query(
        collection(db, 'participants'),
        where('category', 'in', ['anciao', 'servo_ministerial', 'estudante'])
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Participant, 'id'>),
        }));
        setParticipants(list);
        setParticipantsLoaded(true);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'participants')
    );

    const unsubHistory = onSnapshot(
      query(
        collection(db, 'assignmentHistory'),
        where('section', 'in', ['presidencia', 'tesouros', 'ministerio', 'vida_crista'])
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AssignmentHistoryItem, 'id'>),
          }))
          .sort((a, b) => (b.meetingDate || '').localeCompare(a.meetingDate || ''));
        setHistoryItems(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'assignmentHistory')
    );

    const unsubNotes = onSnapshot(
      query(
        collection(db, 'users', firebaseUser.uid, 'notes'),
        where('uid', '==', firebaseUser.uid)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserNote, 'id'>),
        }));
        setNotes(list);
      },
      (error) =>
        handleFirestoreError(error, OperationType.LIST, `users/${firebaseUser.uid}/notes`)
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'users', firebaseUser.uid, 'notifications'),
        where('uid', '==', firebaseUser.uid)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserNotification, 'id'>),
          }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/notifications`
        )
    );

    const unsubSpeakers = onSnapshot(
      query(
        collection(db, 'speakerAssignments'),
        where('themeNumber', '>=', 0),
        limit(200)
      ),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SpeakerAssignment, 'id'>),
        }));
        setSpeakerAssignments(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'speakerAssignments')
    );

    return () => {
      unsubProfile();
      unsubElder();
      unsubParticipants();
      unsubHistory();
      unsubNotes();
      unsubNotifs();
      unsubSpeakers();
    };
  }, [authReady, firebaseUser]);

  // Separate listener for weeks, schedules, and registrationRequests depending on isElder
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const weeksQuery = isElder
      ? collection(db, 'weeks')
      : query(collection(db, 'weeks'), where('status', '==', 'publicada'));

    const unsubWeeks = onSnapshot(
      weeksQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as WeekWorkbook)
          .sort((a, b) => b.startDate.localeCompare(a.startDate));
        setWeeks(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'weeks')
    );

    const schedulesQuery = isElder
      ? collection(db, 'schedules')
      : query(collection(db, 'schedules'), where('status', '==', 'publicada'));

    const unsubSchedules = onSnapshot(
      schedulesQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WeekSchedule);
        setSchedules(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'schedules')
    );

    const reportsQuery = isElder
      ? query(collection(db, 'serviceReports'), orderBy('createdAt', 'desc'), limit(500))
      : query(
          collection(db, 'serviceReports'),
          where('uid', '==', firebaseUser.uid),
          limit(50)
        );

    serviceReportsLoadedRef.current = false;
    knownServiceReportIdsRef.current = new Set();

    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ServiceReport, 'id'>),
          }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return tb - ta;
          });

        if (isElder) {
          if (!serviceReportsLoadedRef.current) {
            serviceReportsLoadedRef.current = true;
            knownServiceReportIdsRef.current = new Set(list.map((r) => r.id));
          } else {
            const newlyArrived = list.filter(
              (r) => !knownServiceReportIdsRef.current.has(r.id) && !r.secretaryReceived
            );
            list.forEach((r) => knownServiceReportIdsRef.current.add(r.id));
            if (newlyArrived.length === 1) {
              showToast(`Novo relatório recebido de ${newlyArrived[0].publisherName}!`);
            } else if (newlyArrived.length > 1) {
              showToast(`${newlyArrived.length} novos relatórios de serviço recebidos!`);
            }
          }
        }

        setServiceReports(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'serviceReports')
    );

    let unsubReqs = () => {};
    let unsubVisits = () => {};
    let unsubFieldGroups = () => {};
    let unsubGroupVisits = () => {};
    let unsubAttendance = () => {};
    let unsubTrash = () => {};
    if (isElder) {
      unsubTrash = onSnapshot(
        query(
          collection(db, 'participantTrash'),
          where('category', 'in', ['anciao', 'servo_ministerial', 'estudante']),
          limit(500)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TrashedParticipant, 'id'>),
            }))
            .sort((a, b) => (b.deletedAtIso || '').localeCompare(a.deletedAtIso || ''));
          setTrashedParticipants(list);
          setTrashLoaded(true);
        },
        (error) => {
          setTrashLoaded(true);
          handleFirestoreError(error, OperationType.LIST, 'participantTrash');
        }
      );

      unsubReqs = onSnapshot(
        query(
          collection(db, 'registrationRequests'),
          where('status', 'in', ['pendente', 'aprovado'])
        ),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as RegistrationRequest);
          setRegistrationRequests(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'registrationRequests')
      );

      unsubVisits = onSnapshot(
        collection(db, 'circuitVisits'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CircuitVisitReport)
            .sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
          setCircuitVisits(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'circuitVisits')
      );

      unsubFieldGroups = onSnapshot(
        query(
          collection(db, 'fieldGroups'),
          where('groupNumber', '>=', 1),
          where('groupNumber', '<=', 5)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as FieldServiceGroup)
            .sort((a, b) => a.groupNumber - b.groupNumber);
          setFieldGroups(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'fieldGroups')
      );

      unsubGroupVisits = onSnapshot(
        query(
          collection(db, 'groupVisits'),
          where('groupNumber', '>=', 1),
          where('groupNumber', '<=', 5),
          limit(200)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as GroupVisit)
            .sort((a, b) => (b.visitDate || '').localeCompare(a.visitDate || ''));
          setGroupVisits(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'groupVisits')
      );

      unsubAttendance = onSnapshot(
        query(
          collection(db, 'meetingAttendance'),
          where('midweekMeetings', '>=', 0),
          limit(100)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as MeetingAttendance)
            .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
          setMeetingAttendance(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'meetingAttendance')
      );
    } else {
      setTrashedParticipants([]);
      setTrashLoaded(true);
      setFieldGroups([]);
      setGroupVisits([]);
      setMeetingAttendance([]);
    }

    return () => {
      unsubWeeks();
      unsubSchedules();
      unsubReports();
      unsubTrash();
      unsubReqs();
      unsubVisits();
      unsubFieldGroups();
      unsubGroupVisits();
      unsubAttendance();
    };
  }, [authReady, firebaseUser, isElder]);

  const selectedWeekIndex = useMemo(() => {
    if (weeks.length === 0) return 0;
    if (!selectedWeekId) return findCurrentWeekIndex(weeks);
    const idx = weeks.findIndex((w) => w.weekId === selectedWeekId);
    return idx >= 0 ? idx : findCurrentWeekIndex(weeks);
  }, [weeks, selectedWeekId]);

  const handleSelectWeekIndex = (idx: number) => {
    const target = weeks[idx];
    setSelectedWeekId(target ? target.weekId : null);
  };

  const currentWorkbook = weeks[selectedWeekIndex];
  const currentSchedule = useMemo(() => {
    if (!currentWorkbook) return undefined;
    return schedules.find((s) => s.weekId === currentWorkbook.weekId);
  }, [currentWorkbook, schedules]);

  const notesMap = useMemo(() => {
    const map: Record<string, UserNote> = {};
    notes.forEach((n) => {
      map[`${n.weekId}__${n.partKey}`] = n;
    });
    return map;
  }, [notes]);

  const handleToggleTheme = async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (firebaseUser && profile) {
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          theme: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    }
  };

  const handleChangeFontScale = async (scale: FontScale) => {
    setFontScale(scale);
    if (firebaseUser && profile) {
      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          fontScale: scale,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (pendingTabAfterSignInRef.current) {
        setActiveTab(pendingTabAfterSignInRef.current);
        pendingTabAfterSignInRef.current = null;
      }
    } catch (err) {
      pendingTabAfterSignInRef.current = null;
      const firebaseErr = err as { code?: string; message?: string };
      const code = firebaseErr?.code || '';
      const message = firebaseErr?.message || (err instanceof Error ? err.message : '');
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (code === 'auth/popup-closed-by-user' || message.includes('popup-closed-by-user')) {
        return;
      }
      if (code === 'auth/cancelled-popup-request') {
        return;
      }

      console.error('Erro no login Google:', code, message);

      if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
        setAuthError(
          `Domínio não autorizado no Firebase (${host}). Adicione "${host}" em Firebase Console → Authentication → Configurações → Domínios autorizados.`
        );
      } else if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
        setAuthError(
          'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site (ou abra no Chrome/Safari) e tente novamente.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Falha de rede ao conectar com o Google. Verifique sua internet e tente novamente.');
      } else {
        setAuthError(
          `Não foi possível conectar com sua conta Google (${code || 'erro desconhecido'}). Tente novamente.`
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignInForReports = async () => {
    pendingTabAfterSignInRef.current = 'relatorios';
    await handleSignIn();
  };

  const handleCreateAccount = async (payload: {
    displayName: string;
    requestedCategory: UserRole;
  }) => {
    pendingRegRef.current = payload;
    await handleSignIn();
  };

  const handleRequestElderAccess = async () => {
    if (!firebaseUser) return;
    try {
      const reqRef = doc(db, 'registrationRequests', firebaseUser.uid);
      const existingReq = await getDoc(reqRef);
      if (existingReq.exists()) {
        const status = existingReq.data()?.status;
        if (status === 'aprovado') {
          showToast('Seu vínculo já foi aprovado; recarregue o aplicativo se o perfil não atualizar.');
          return;
        }
        showToast('Solicitação já enviada! Aguarde a aprovação de um ancião em Diretório de Irmãos.');
        return;
      }
      const rawName = profile?.displayName || firebaseUser.displayName || 'Irmão da Congregação';
      const safeName = rawName.trim().length >= 2 ? rawName.trim().slice(0, 120) : 'Irmão da Congregação';
      await setDoc(reqRef, {
        uid: firebaseUser.uid,
        displayName: safeName,
        requestedCategory: 'anciao',
        status: 'pendente',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Solicitação de acesso de Ancião enviada para aprovação.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `registrationRequests/${firebaseUser.uid}`);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('inicio');
  };

  const handleSeedInitialData = async () => {
    if (!firebaseUser || !isElder) return;
    setIsSeeding(true);
    try {
      const wb = getInitialWorkbookSeed(firebaseUser.uid);
      await setDoc(doc(db, 'weeks', wb.weekId), {
        ...wb,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const seedPeople = getInitialParticipantsSeed();
      const createdParticipants: Participant[] = [];
      const seedBatch = writeBatch(db);
      for (const person of seedPeople) {
        const ref = doc(collection(db, 'participants'));
        seedBatch.set(ref, {
          ...person,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        createdParticipants.push({ id: ref.id, ...person });
      }
      await seedBatch.commit();

      const blankSched = createBlankScheduleFromWorkbook(
        { ...wb, createdAt: null, updatedAt: null },
        firebaseUser.uid
      );
      const eldersList = createdParticipants.filter((p) => p.category === 'anciao');
      const servosList = createdParticipants.filter((p) => p.category === 'servo_ministerial');
      const studentsList = createdParticipants.filter((p) => p.category === 'estudante');

      blankSched.status = 'publicada';
      if (eldersList[0]) {
        blankSched.chairmanId = eldersList[0].id;
        blankSched.chairmanName = eldersList[0].name;
        blankSched.cbsConductorId = eldersList[0].id;
        blankSched.cbsConductorName = eldersList[0].name;
      }
      if (eldersList[1]) {
        blankSched.openingPrayerId = eldersList[1].id;
        blankSched.openingPrayerName = eldersList[1].name;
      }
      if (eldersList[2]) {
        blankSched.closingPrayerId = eldersList[2].id;
        blankSched.closingPrayerName = eldersList[2].name;
      }
      if (servosList[0]) {
        blankSched.cbsReaderId = servosList[0].id;
        blankSched.cbsReaderName = servosList[0].name;
      }
      if (blankSched.treasuresAssignments[0] && eldersList[1]) {
        blankSched.treasuresAssignments[0].participantId = eldersList[1].id;
        blankSched.treasuresAssignments[0].participantName = eldersList[1].name;
      }
      if (blankSched.treasuresAssignments[1] && servosList[1]) {
        blankSched.treasuresAssignments[1].participantId = servosList[1].id;
        blankSched.treasuresAssignments[1].participantName = servosList[1].name;
      }
      if (blankSched.treasuresAssignments[2] && studentsList[0]) {
        blankSched.treasuresAssignments[2].participantId = studentsList[0].id;
        blankSched.treasuresAssignments[2].participantName = studentsList[0].name;
      }
      if (blankSched.ministryAssignments[0] && studentsList[1] && studentsList[2]) {
        blankSched.ministryAssignments[0].studentId = studentsList[1].id;
        blankSched.ministryAssignments[0].studentName = studentsList[1].name;
        blankSched.ministryAssignments[0].assistantId = studentsList[2].id;
        blankSched.ministryAssignments[0].assistantName = studentsList[2].name;
      }
      if (blankSched.christianLifeAssignments[0] && eldersList[2]) {
        blankSched.christianLifeAssignments[0].participantId = eldersList[2].id;
        blankSched.christianLifeAssignments[0].participantName = eldersList[2].name;
      }

      await setDoc(doc(db, 'schedules', wb.weekId), {
        ...blankSched,
        publishedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      showToast('Modelo inicial da Congregação José dos Reis carregado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'weeks');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSaveWorkbook = async (
    wb: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    if (!firebaseUser || !isElder) return;
    const safeWeekId = wb.weekId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32);
    const safeLabel = (wb.weekLabel.trim().length >= 3 ? wb.weekLabel.trim() : safeWeekId).slice(0, 100);
    const sanitizedWb: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> = {
      weekId: safeWeekId,
      weekLabel: safeLabel,
      startDate: wb.startDate.slice(0, 20),
      bibleReading: (wb.bibleReading || '').slice(0, 120),
      openingSong: (wb.openingSong || '').slice(0, 20),
      transitionSong: (wb.transitionSong || '').slice(0, 20),
      closingSong: (wb.closingSong || '').slice(0, 20),
      status: wb.status,
      treasuresParts: (wb.treasuresParts || []).slice(0, 10),
      ministryParts: (wb.ministryParts || []).slice(0, 10),
      christianLifeParts: (wb.christianLifeParts || []).slice(0, 10),
      cbsPublication: (wb.cbsPublication || '').slice(0, 160),
      cbsLesson: (wb.cbsLesson || '').slice(0, 160),
      cbsParagraphs: (wb.cbsParagraphs || '').slice(0, 80),
      updatedBy: firebaseUser.uid,
    };
    const ref = doc(db, 'weeks', safeWeekId);
    try {
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists() || isNew) {
        await setDoc(ref, {
          ...sanitizedWb,
          createdAt: existingSnap.exists()
            ? existingSnap.data().createdAt
            : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelectedWeekId(safeWeekId);
      } else {
        await updateDoc(ref, {
          ...sanitizedWb,
          createdAt: existingSnap.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        sanitizedWb.status === 'publicada'
          ? 'Apostila semanal salva e publicada.'
          : 'Rascunho da Apostila salvo.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `weeks/${safeWeekId}`);
    }
  };

  const handleSaveSchedule = async (
    sched: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>,
    publishNow: boolean,
    isNew: boolean
  ) => {
    if (!firebaseUser || !isElder) return;
    const safeWeekId = sched.weekId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32);
    const safeLabel = (sched.weekLabel.trim().length >= 3 ? sched.weekLabel.trim() : safeWeekId).slice(0, 100);
    const schedRef = doc(db, 'schedules', safeWeekId);
    try {
      const existingSnap = await getDoc(schedRef);
      const batch = writeBatch(db);
      const finalStatus = publishNow ? 'publicada' : sched.status;

      const payload: Record<string, unknown> = {
        weekId: safeWeekId,
        weekLabel: safeLabel,
        status: finalStatus,
        chairmanId: (sched.chairmanId || '').slice(0, 128),
        chairmanName: (sched.chairmanName || '').slice(0, 120),
        openingPrayerId: (sched.openingPrayerId || '').slice(0, 128),
        openingPrayerName: (sched.openingPrayerName || '').slice(0, 120),
        closingPrayerId: (sched.closingPrayerId || '').slice(0, 128),
        closingPrayerName: (sched.closingPrayerName || '').slice(0, 120),
        treasuresAssignments: (sched.treasuresAssignments || []).slice(0, 10),
        ministryAssignments: (sched.ministryAssignments || []).slice(0, 10),
        christianLifeAssignments: (sched.christianLifeAssignments || []).slice(0, 10),
        cbsConductorId: (sched.cbsConductorId || '').slice(0, 128),
        cbsConductorName: (sched.cbsConductorName || '').slice(0, 120),
        cbsReaderId: (sched.cbsReaderId || '').slice(0, 128),
        cbsReaderName: (sched.cbsReaderName || '').slice(0, 120),
        thursdayDate: (sched.thursdayDate || '').slice(0, 20),
        salaBNote: (sched.salaBNote ?? '').slice(0, 120),
        sundayMeeting: {
          date: (sched.sundayMeeting?.date || '').slice(0, 20),
          chairman: (sched.sundayMeeting?.chairman || '').slice(0, 120),
          openingPrayer: (sched.sundayMeeting?.openingPrayer || '').slice(0, 120),
          speaker: (sched.sundayMeeting?.speaker || '').slice(0, 120),
          talkTheme: (sched.sundayMeeting?.talkTheme || '').slice(0, 160),
          watchtowerConductor: (sched.sundayMeeting?.watchtowerConductor || '').slice(0, 120),
          watchtowerReader: (sched.sundayMeeting?.watchtowerReader || '').slice(0, 120),
          attendants: (sched.sundayMeeting?.attendants || '').slice(0, 120),
          micHandlers: (sched.sundayMeeting?.micHandlers || '').slice(0, 120),
          videoOperator: (sched.sundayMeeting?.videoOperator || '').slice(0, 120),
          audioOperator: (sched.sundayMeeting?.audioOperator || '').slice(0, 120),
          zoomAttendant: (sched.sundayMeeting?.zoomAttendant || '').slice(0, 120),
          closingPrayer: (sched.sundayMeeting?.closingPrayer || '').slice(0, 120),
        },
        updatedBy: firebaseUser.uid,
        createdAt: existingSnap.exists()
          ? existingSnap.data().createdAt
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (publishNow) {
        payload.publishedAt = serverTimestamp();
      }

      if (!existingSnap.exists() || isNew) {
        batch.set(schedRef, payload);
      } else {
        batch.update(schedRef, payload);
      }

      if (publishNow) {
        const weekRef = doc(db, 'weeks', safeWeekId);
        const weekSnap = await getDoc(weekRef);
        if (weekSnap.exists() && weekSnap.data().status !== 'publicada') {
          batch.update(weekRef, {
            status: 'publicada',
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (publishNow) {
        const meetingDate = currentWorkbook?.startDate || sched.weekId;
        const assignmentsToLog: {
          pid: string;
          pname: string;
          section: AssignmentHistoryItem['section'];
          partTitle: string;
          roleInPart: AssignmentHistoryItem['roleInPart'];
          room: 'Principal' | 'Sala B';
        }[] = [];

        if (sched.chairmanId) {
          assignmentsToLog.push({
            pid: sched.chairmanId,
            pname: sched.chairmanName,
            section: 'presidencia',
            partTitle: 'Presidente da Reunião',
            roleInPart: 'presidente',
            room: 'Principal',
          });
        }
        if (sched.openingPrayerId) {
          assignmentsToLog.push({
            pid: sched.openingPrayerId,
            pname: sched.openingPrayerName,
            section: 'presidencia',
            partTitle: 'Oração Inicial',
            roleInPart: 'oracao',
            room: 'Principal',
          });
        }
        if (sched.closingPrayerId) {
          assignmentsToLog.push({
            pid: sched.closingPrayerId,
            pname: sched.closingPrayerName,
            section: 'presidencia',
            partTitle: 'Oração Final',
            roleInPart: 'oracao',
            room: 'Principal',
          });
        }
        sched.treasuresAssignments.forEach((a) => {
          if (a.participantId) {
            assignmentsToLog.push({
              pid: a.participantId,
              pname: a.participantName,
              section: 'tesouros',
              partTitle: a.partTitle,
              roleInPart: 'titular',
              room: 'Principal',
            });
          }
        });
        sched.ministryAssignments.forEach((a) => {
          if (a.studentId) {
            assignmentsToLog.push({
              pid: a.studentId,
              pname: a.studentName,
              section: 'ministerio',
              partTitle: a.partTitle,
              roleInPart: 'titular',
              room: a.room,
            });
          }
          if (a.assistantId) {
            assignmentsToLog.push({
              pid: a.assistantId,
              pname: a.assistantName,
              section: 'ministerio',
              partTitle: a.partTitle,
              roleInPart: 'ajudante',
              room: a.room,
            });
          }
        });
        sched.christianLifeAssignments.forEach((a) => {
          if (a.participantId) {
            assignmentsToLog.push({
              pid: a.participantId,
              pname: a.participantName,
              section: 'vida_crista',
              partTitle: a.partTitle,
              roleInPart: 'titular',
              room: 'Principal',
            });
          }
        });
        if (sched.cbsConductorId) {
          assignmentsToLog.push({
            pid: sched.cbsConductorId,
            pname: sched.cbsConductorName,
            section: 'vida_crista',
            partTitle: 'Estudo Bíblico de Congregação',
            roleInPart: 'dirigente',
            room: 'Principal',
          });
        }
        if (sched.cbsReaderId) {
          assignmentsToLog.push({
            pid: sched.cbsReaderId,
            pname: sched.cbsReaderName,
            section: 'vida_crista',
            partTitle: 'Estudo Bíblico de Congregação',
            roleInPart: 'leitor',
            room: 'Principal',
          });
        }

        const updatedParticipantIds = new Set<string>();
        const notifNonce = Date.now();
        assignmentsToLog.forEach((entry, idx) => {
          const person = participants.find((p) => p.id === entry.pid);
          if (!person) return;

          const safePartTitle = (entry.partTitle?.trim() || 'Designação').slice(0, 180);
          const histId = `${safeWeekId}_${entry.pid}_${idx}`;
          batch.set(doc(db, 'assignmentHistory', histId), {
            participantId: person.id,
            participantName: person.name.slice(0, 120),
            participantCategory: person.category,
            weekId: safeWeekId,
            weekLabel: safeLabel,
            meetingDate: (meetingDate || safeWeekId).slice(0, 20),
            section: entry.section,
            partTitle: safePartTitle,
            roleInPart: entry.roleInPart,
            room: entry.room,
            createdAt: serverTimestamp(),
          });

          if (!updatedParticipantIds.has(person.id)) {
            updatedParticipantIds.add(person.id);
            batch.update(doc(db, 'participants', person.id), {
              lastAssignedAt: (meetingDate || safeWeekId).slice(0, 40),
              lastAssignedPart: safePartTitle.slice(0, 140),
              updatedAt: serverTimestamp(),
            });
          }

          if (person.linkedUserId) {
            const notifId = `${safeWeekId}_${notifNonce}_${idx}`;
            batch.set(
              doc(db, 'users', person.linkedUserId, 'notifications', notifId),
              {
                uid: person.linkedUserId,
                title: `Nova designação: ${safePartTitle}`.slice(0, 160),
                message: `Você foi designado(a) para "${safePartTitle}" na semana ${safeLabel} (Sala ${entry.room}).`.slice(0, 600),
                weekId: safeWeekId,
                partTitle: safePartTitle.slice(0, 160),
                read: false,
                createdAt: serverTimestamp(),
              }
            );
          }
        });
      }

      await batch.commit();
      showToast(
        publishNow
          ? 'Escala publicada, histórico atualizado e irmãos notificados.'
          : sched.status === 'publicada'
          ? 'Escala atualizada.'
          : 'Rascunho da escala salvo.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `schedules/${sched.weekId}`);
    }
  };

  const handleDeleteSchedule = async (weekId: string) => {
    if (!firebaseUser || !isElder) return;
    try {
      await deleteDoc(doc(db, 'schedules', weekId));
      showToast('Escala removida.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `schedules/${weekId}`);
    }
  };

  const handleSaveNote = async (payload: {
    weekId: string;
    partKey: string;
    partTitle: string;
    content: string;
    scriptures: string;
  }) => {
    if (!firebaseUser) return;
    const noteId = `${payload.weekId}__${payload.partKey}`;
    const ref = doc(db, 'users', firebaseUser.uid, 'notes', noteId);
    try {
      await setDoc(ref, {
        uid: firebaseUser.uid,
        weekId: payload.weekId,
        partKey: payload.partKey,
        partTitle: payload.partTitle.slice(0, 180),
        content: payload.content.slice(0, 8000),
        scriptures: payload.scriptures.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      showToast('Anotações pessoais salvas com privacidade.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${firebaseUser.uid}/notes/${noteId}`
      );
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid, 'notifications', id), {
        read: true,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${firebaseUser.uid}/notifications/${id}`
      );
    }
  };

  const extractS21MetaFromData = (
    data?: Record<string, unknown>
  ): ParticipantS21Metadata => {
    const rawGender = data?.gender;
    const rawHope = data?.hope;
    return {
      birthDate: typeof data?.birthDate === 'string' ? data.birthDate.slice(0, 20) : '',
      baptismDate: typeof data?.baptismDate === 'string' ? data.baptismDate.slice(0, 20) : '',
      gender: rawGender === 'M' || rawGender === 'F' ? rawGender : '',
      hope: rawHope === 'outras_ovelhas' || rawHope === 'ungido' ? rawHope : '',
      isSpecialPioneer: Boolean(data?.isSpecialPioneer),
      isFieldMissionary: Boolean(data?.isFieldMissionary),
    };
  };

  const loadParticipantPhone = async (participantId: string): Promise<string> => {
    if (!firebaseUser || !isElder || !participantId) return '';
    if (Object.prototype.hasOwnProperty.call(participantPhones, participantId)) {
      return participantPhones[participantId];
    }
    try {
      const ref = doc(db, 'participants', participantId, 'private', 'info');
      const snap = await getDoc(ref);
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
      const phone = data ? String(data.phone || '') : '';
      const meta = extractS21MetaFromData(data);
      setParticipantPhones((prev) => ({ ...prev, [participantId]: phone }));
      setParticipantS21Meta((prev) => ({ ...prev, [participantId]: meta }));
      return phone;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `participants/${participantId}/private/info`);
      return '';
    }
  };

  const loadParticipantS21Meta = async (
    participantId: string
  ): Promise<ParticipantS21Metadata> => {
    if (!firebaseUser || !isElder || !participantId) return {};
    if (Object.prototype.hasOwnProperty.call(participantS21Meta, participantId)) {
      return participantS21Meta[participantId];
    }
    try {
      const ref = doc(db, 'participants', participantId, 'private', 'info');
      const snap = await getDoc(ref);
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
      const phone = data ? String(data.phone || '') : '';
      const meta = extractS21MetaFromData(data);
      setParticipantPhones((prev) =>
        Object.prototype.hasOwnProperty.call(prev, participantId)
          ? prev
          : { ...prev, [participantId]: phone }
      );
      setParticipantS21Meta((prev) => ({ ...prev, [participantId]: meta }));
      return meta;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `participants/${participantId}/private/info`);
      return {};
    }
  };

  const loadBatchParticipantS21Meta = async (
    participantIds: string[]
  ): Promise<Record<string, ParticipantS21Metadata>> => {
    if (!firebaseUser || !isElder) return participantS21Meta;
    const uniqueIds = Array.from(new Set(participantIds.filter(Boolean)));
    const uncached = uniqueIds.filter(
      (id) => !Object.prototype.hasOwnProperty.call(participantS21Meta, id)
    );
    const merged: Record<string, ParticipantS21Metadata> = { ...participantS21Meta };
    if (uncached.length === 0) return merged;

    const fetchedPhones: Record<string, string> = {};
    const fetchedMeta: Record<string, ParticipantS21Metadata> = {};

    for (let i = 0; i < uncached.length; i += 20) {
      const chunk = uncached.slice(i, i + 20);
      await Promise.all(
        chunk.map(async (pid) => {
          try {
            const snap = await getDoc(doc(db, 'participants', pid, 'private', 'info'));
            const data = snap.exists() ? (snap.data() as Record<string, unknown>) : undefined;
            fetchedPhones[pid] = data ? String(data.phone || '') : '';
            fetchedMeta[pid] = extractS21MetaFromData(data);
          } catch {
            fetchedMeta[pid] = {};
          }
        })
      );
    }

    setParticipantPhones((prev) => ({ ...fetchedPhones, ...prev }));
    setParticipantS21Meta((prev) => ({ ...prev, ...fetchedMeta }));
    return { ...merged, ...fetchedMeta };
  };

  const saveParticipantPhone = async (
    participantId: string,
    phone: string,
    silent = false
  ): Promise<void> => {
    if (!firebaseUser || !isElder || !participantId) return;
    const safePhone = phone.trim().slice(0, 40);
    const ref = doc(db, 'participants', participantId, 'private', 'info');
    try {
      const existingSnap = await getDoc(ref);
      const existingData = existingSnap.exists()
        ? (existingSnap.data() as Record<string, unknown>)
        : undefined;
      const existingMeta = extractS21MetaFromData(existingData);
      const privatePayload: Record<string, unknown> = {
        phone: safePhone,
        updatedAt: serverTimestamp(),
      };
      if (typeof existingData?.notes === 'string') {
        privatePayload.notes = existingData.notes.slice(0, 1000);
      }
      if (existingMeta.birthDate) privatePayload.birthDate = existingMeta.birthDate;
      if (existingMeta.baptismDate) privatePayload.baptismDate = existingMeta.baptismDate;
      if (existingMeta.gender) privatePayload.gender = existingMeta.gender;
      if (existingMeta.hope) privatePayload.hope = existingMeta.hope;
      if (typeof existingData?.isSpecialPioneer === 'boolean') {
        privatePayload.isSpecialPioneer = existingData.isSpecialPioneer;
      }
      if (typeof existingData?.isFieldMissionary === 'boolean') {
        privatePayload.isFieldMissionary = existingData.isFieldMissionary;
      }
      await setDoc(ref, privatePayload);
      setParticipantPhones((prev) => ({ ...prev, [participantId]: safePhone }));
      if (!silent) {
        showToast('WhatsApp do participante salvo com segurança.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `participants/${participantId}/private/info`);
    }
  };

  const saveParticipantS21Meta = async (
    participantId: string,
    meta: ParticipantS21Metadata
  ): Promise<void> => {
    if (!firebaseUser || !isElder || !participantId) return;
    const ref = doc(db, 'participants', participantId, 'private', 'info');
    const cleanMeta: ParticipantS21Metadata = {
      birthDate: (meta.birthDate || '').trim().slice(0, 20),
      baptismDate: (meta.baptismDate || '').trim().slice(0, 20),
      gender: meta.gender === 'M' || meta.gender === 'F' ? meta.gender : '',
      hope: meta.hope === 'outras_ovelhas' || meta.hope === 'ungido' ? meta.hope : '',
      isSpecialPioneer: Boolean(meta.isSpecialPioneer),
      isFieldMissionary: Boolean(meta.isFieldMissionary),
    };
    try {
      const existingSnap = await getDoc(ref);
      const existingData = existingSnap.exists()
        ? (existingSnap.data() as Record<string, unknown>)
        : undefined;
      const privatePayload: Record<string, unknown> = {
        birthDate: cleanMeta.birthDate,
        baptismDate: cleanMeta.baptismDate,
        gender: cleanMeta.gender,
        hope: cleanMeta.hope,
        isSpecialPioneer: cleanMeta.isSpecialPioneer,
        isFieldMissionary: cleanMeta.isFieldMissionary,
        updatedAt: serverTimestamp(),
      };
      if (typeof existingData?.phone === 'string') {
        privatePayload.phone = existingData.phone.slice(0, 40);
      }
      if (typeof existingData?.notes === 'string') {
        privatePayload.notes = existingData.notes.slice(0, 1000);
      }
      await setDoc(ref, privatePayload);
      setParticipantS21Meta((prev) => ({ ...prev, [participantId]: cleanMeta }));
      showToast('Dados do Cartão S-21 salvos com segurança.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `participants/${participantId}/private/info`);
    }
  };

  const handleSaveParticipant = async (payload: {
    id?: string;
    name: string;
    category: ParticipantCategory;
    active: boolean;
    allowedParts: AllowedPartKey[];
    isRegularPioneer?: boolean;
    linkedUserId?: string;
    phone?: string;
  }) => {
    if (!firebaseUser || !isElder) return;
    try {
      let targetId = payload.id;
      if (payload.id) {
        const ref = doc(db, 'participants', payload.id);
        const snap = await getDoc(ref);
        const existingData = snap.data();
        const updatePayload: Record<string, unknown> = {
          name: payload.name,
          category: payload.category,
          active: payload.active,
          allowedParts: payload.allowedParts,
          isRegularPioneer: Boolean(payload.isRegularPioneer),
          createdAt: existingData?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (payload.linkedUserId) {
          updatePayload.linkedUserId = payload.linkedUserId;
        }
        await updateDoc(ref, updatePayload);
        const oldName = typeof existingData?.name === 'string' ? existingData.name.trim() : '';
        const newName = payload.name.trim();
        if (oldName && newName && oldName !== newName) {
          const oldKey = canonicalPublisherKey(oldName);
          const newKey = canonicalPublisherKey(newName);
          const syncBatch = writeBatch(db);
          let hasSyncOps = false;
          if (oldKey && newKey && oldKey !== newKey) {
            for (const g of fieldGroups) {
              if (g.memberKeys.includes(oldKey)) {
                syncBatch.update(doc(db, 'fieldGroups', g.groupId), {
                  memberKeys: Array.from(
                    new Set(g.memberKeys.map((k) => (k === oldKey ? newKey : k)))
                  ).slice(0, 60),
                  updatedBy: firebaseUser.uid,
                  updatedAt: serverTimestamp(),
                });
                hasSyncOps = true;
              }
            }
          }
          for (const r of serviceReports) {
            if (
              (oldKey && canonicalPublisherKey(r.publisherName) === oldKey) ||
              r.publisherName.trim().toLowerCase() === oldName.toLowerCase()
            ) {
              if (r.publisherName.trim() !== newName) {
                syncBatch.update(doc(db, 'serviceReports', r.id), { publisherName: newName });
                hasSyncOps = true;
              }
            }
          }
          if (hasSyncOps) {
            await syncBatch.commit();
          }
        }
        showToast('Dados do participante atualizados.');
      } else {
        const createdRef = await addDoc(collection(db, 'participants'), {
          name: payload.name,
          category: payload.category,
          active: payload.active,
          allowedParts: payload.allowedParts,
          isRegularPioneer: Boolean(payload.isRegularPioneer),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetId = createdRef.id;
        showToast('Novo participante cadastrado.');
      }
      if (targetId && payload.phone !== undefined) {
        const trimmedPhone = payload.phone.trim();
        if (trimmedPhone || Object.prototype.hasOwnProperty.call(participantPhones, targetId)) {
          await saveParticipantPhone(targetId, trimmedPhone, true);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants');
    }
  };

  const handleMoveParticipantToTrash = async (participantId: string, reason = '') => {
    if (!firebaseUser || !isElder || !participantId) return;
    try {
      let target = participants.find((p) => p.id === participantId);
      if (!target) {
        const snap = await getDoc(doc(db, 'participants', participantId));
        if (!snap.exists()) {
          showToast('Cadastro não encontrado.');
          return;
        }
        target = { id: snap.id, ...(snap.data() as Omit<Participant, 'id'>) };
      }

      const canonKey = canonicalPublisherKey(target.name);
      let phoneSnapshot = participantPhones[participantId] || '';
      if (!Object.prototype.hasOwnProperty.call(participantPhones, participantId)) {
        try {
          const privSnap = await getDoc(doc(db, 'participants', participantId, 'private', 'info'));
          if (privSnap.exists()) {
            phoneSnapshot = String(privSnap.data()?.phone || '');
          }
        } catch {
          // Ignore optional phone read error
        }
      }

      const matchedGroup = fieldGroups.find((g) =>
        (g.memberKeys || []).some((k) => canonicalPublisherKey(k) === canonKey)
      );

      const deleterName = (
        profile?.displayName ||
        firebaseUser.displayName ||
        firebaseUser.email ||
        'Ancião'
      )
        .trim()
        .slice(0, 120);

      const trashPayload: Record<string, unknown> = {
        originalParticipantId: target.id,
        name: target.name.trim().slice(0, 120),
        category: target.category,
        active: Boolean(target.active),
        allowedParts: Array.isArray(target.allowedParts)
          ? target.allowedParts.slice(0, 12)
          : [],
        deleteReason: reason.trim().slice(0, 300),
        deletedBy: firebaseUser.uid,
        deletedByName: deleterName || 'Ancião',
        deletedAtIso: new Date().toISOString(),
        deletedAt: serverTimestamp(),
      };

      if (typeof target.isRegularPioneer === 'boolean') {
        trashPayload.isRegularPioneer = target.isRegularPioneer;
      }
      if (typeof target.linkedUserId === 'string' && target.linkedUserId.trim()) {
        trashPayload.linkedUserId = target.linkedUserId.trim().slice(0, 128);
      }
      if (typeof target.lastAssignedAt === 'string' && target.lastAssignedAt.trim()) {
        trashPayload.lastAssignedAt = target.lastAssignedAt.trim().slice(0, 40);
      }
      if (typeof target.lastAssignedPart === 'string' && target.lastAssignedPart.trim()) {
        trashPayload.lastAssignedPart = target.lastAssignedPart.trim().slice(0, 140);
      }
      if (matchedGroup && matchedGroup.groupNumber >= 1 && matchedGroup.groupNumber <= 5) {
        trashPayload.previousGroupNumber = matchedGroup.groupNumber;
        trashPayload.previousGroupName = resolveFieldGroupName(
          matchedGroup.groupNumber,
          matchedGroup.name
        ).slice(0, 80);
      }
      if (phoneSnapshot.trim()) {
        trashPayload.phoneSnapshot = phoneSnapshot.trim().slice(0, 40);
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'participantTrash', target.id), trashPayload);
      batch.delete(doc(db, 'participants', target.id));

      if (matchedGroup) {
        batch.update(doc(db, 'fieldGroups', matchedGroup.groupId), {
          memberKeys: (matchedGroup.memberKeys || [])
            .filter((k) => canonicalPublisherKey(k) !== canonKey)
            .slice(0, 60),
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      showToast(`${target.name} foi movido(a) para a lixeira.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `participantTrash/${participantId}`);
    }
  };

  const handleRestoreParticipant = async (trashId: string) => {
    if (!firebaseUser || !isElder || !trashId) return;
    try {
      let item = trashedParticipants.find((t) => t.id === trashId);
      if (!item) {
        const snap = await getDoc(doc(db, 'participantTrash', trashId));
        if (!snap.exists()) {
          showToast('Registro não encontrado na lixeira.');
          return;
        }
        item = { id: snap.id, ...(snap.data() as Omit<TrashedParticipant, 'id'>) };
      }

      const targetId = item.originalParticipantId || item.id;
      const restoredPayload: Record<string, unknown> = {
        name: item.name.trim().slice(0, 120),
        category: item.category,
        active: item.active !== false,
        allowedParts: Array.isArray(item.allowedParts) ? item.allowedParts.slice(0, 12) : [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof item.isRegularPioneer === 'boolean') {
        restoredPayload.isRegularPioneer = item.isRegularPioneer;
      }
      if (typeof item.linkedUserId === 'string' && item.linkedUserId.trim()) {
        restoredPayload.linkedUserId = item.linkedUserId.trim().slice(0, 128);
      }
      if (typeof item.lastAssignedAt === 'string' && item.lastAssignedAt.trim()) {
        restoredPayload.lastAssignedAt = item.lastAssignedAt.trim().slice(0, 40);
      }
      if (typeof item.lastAssignedPart === 'string' && item.lastAssignedPart.trim()) {
        restoredPayload.lastAssignedPart = item.lastAssignedPart.trim().slice(0, 140);
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'participants', targetId), restoredPayload);
      batch.delete(doc(db, 'participantTrash', trashId));

      const canonKey = canonicalPublisherKey(item.name);
      if (
        canonKey &&
        typeof item.previousGroupNumber === 'number' &&
        item.previousGroupNumber >= 1 &&
        item.previousGroupNumber <= 5
      ) {
        const targetGroup = fieldGroups.find(
          (g) => g.groupNumber === item.previousGroupNumber
        );
        if (targetGroup) {
          const alreadyMember = (targetGroup.memberKeys || []).some(
            (k) => canonicalPublisherKey(k) === canonKey
          );
          if (!alreadyMember && (targetGroup.memberKeys || []).length < 60) {
            batch.update(doc(db, 'fieldGroups', targetGroup.groupId), {
              memberKeys: [...(targetGroup.memberKeys || []), canonKey].slice(0, 60),
              updatedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      if (typeof item.phoneSnapshot === 'string' && item.phoneSnapshot.trim()) {
        batch.set(
          doc(db, 'participants', targetId, 'private', 'info'),
          {
            phone: item.phoneSnapshot.trim().slice(0, 40),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      await batch.commit();
      showToast(`${item.name} restaurado(a) para a lista ativa.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `participants/${trashId}`);
    }
  };

  const handlePermanentDeleteTrashedParticipant = async (
    item: TrashedParticipant
  ): Promise<PermanentDeleteCheckResult> => {
    if (!firebaseUser || !isAdmin) {
      return {
        blocked: true,
        deleted: false,
        reasons: [
          {
            label: 'Acesso Restrito',
            detail: 'Apenas o Administrador pode excluir cadastros permanentemente.',
          },
        ],
      };
    }

    try {
      const targetId = item.originalParticipantId || item.id;
      const targetKey = canonicalPublisherKey(item.name);
      const reasons: Array<{ label: string; detail: string }> = [];

      // 1. Check Service Reports (in-memory + live server query for exact name)
      const matchedReportIds = new Set<string>();
      const matchedMonths = new Set<string>();
      for (const r of serviceReports) {
        if (
          (targetKey && canonicalPublisherKey(r.publisherName) === targetKey) ||
          r.publisherName.trim().toLowerCase() === item.name.trim().toLowerCase()
        ) {
          matchedReportIds.add(r.id);
          if (r.month) matchedMonths.add(r.month);
        }
      }
      if (serviceReports.length >= 490) {
        const extraSnap = await getDocs(
          query(
            collection(db, 'serviceReports'),
            where('publisherName', '==', item.name.trim()),
            limit(20)
          )
        );
        extraSnap.docs.forEach((d) => {
          matchedReportIds.add(d.id);
          const m = d.data()?.month;
          if (typeof m === 'string' && m) matchedMonths.add(m);
        });
      }
      if (matchedReportIds.size > 0) {
        const monthsPreview = Array.from(matchedMonths).sort().slice(-4).join(', ');
        reasons.push({
          label: 'Relatórios Mensais de Serviço',
          detail: `${matchedReportIds.size} relatório(s) registrado(s)${
            monthsPreview ? ` (meses: ${monthsPreview})` : ''
          }.`,
        });
      }

      // 2. Check Assignment History (by ID and name)
      const matchedHistoryIds = new Set<string>();
      for (const h of historyItems) {
        if (
          h.participantId === targetId ||
          (targetKey && canonicalPublisherKey(h.participantName) === targetKey)
        ) {
          matchedHistoryIds.add(h.id);
        }
      }
      if (matchedHistoryIds.size === 0 && historyItems.length === 0) {
        const histSnap = await getDocs(
          query(
            collection(db, 'assignmentHistory'),
            where('participantId', '==', targetId),
            limit(10)
          )
        );
        histSnap.docs.forEach((d) => matchedHistoryIds.add(d.id));
      }
      if (matchedHistoryIds.size > 0) {
        reasons.push({
          label: 'Histórico de Designações',
          detail: `${matchedHistoryIds.size} designação(ões) registrada(s) no histórico da apostila.`,
        });
      }

      // 3. Check Weekly Schedules referencing this ID or name
      const matchedWeeks: string[] = [];
      for (const s of schedules) {
        const hasIdRef =
          s.chairmanId === targetId ||
          s.openingPrayerId === targetId ||
          s.closingPrayerId === targetId ||
          s.cbsConductorId === targetId ||
          s.cbsReaderId === targetId ||
          s.treasuresAssignments?.some((a) => a.participantId === targetId) ||
          s.ministryAssignments?.some(
            (a) => a.studentId === targetId || a.assistantId === targetId
          ) ||
          s.christianLifeAssignments?.some((a) => a.participantId === targetId);
        if (hasIdRef) {
          matchedWeeks.push(s.weekLabel || s.weekId);
        }
      }
      if (matchedWeeks.length > 0) {
        reasons.push({
          label: 'Escalas Semanais',
          detail: `Vinculado em ${matchedWeeks.length} escala(s): ${matchedWeeks
            .slice(0, 3)
            .join(', ')}.`,
        });
      }

      // 4. Check linked user account
      if (item.linkedUserId) {
        reasons.push({
          label: 'Conta de Usuário Vinculada',
          detail: `Cadastro associado a uma conta autenticada (UID: ${item.linkedUserId.slice(
            0,
            10
          )}...).`,
        });
      }

      if (reasons.length > 0) {
        return { blocked: true, deleted: false, reasons };
      }

      await deleteDoc(doc(db, 'participants', targetId, 'private', 'info')).catch(() => {});
      await deleteDoc(doc(db, 'participants', targetId, 'private', 'contact')).catch(() => {});
      await deleteDoc(doc(db, 'participantTrash', item.id));
      showToast(`${item.name} excluído(a) permanentemente.`);
      return { blocked: false, deleted: true, reasons: [] };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `participantTrash/${item.id}`);
      return { blocked: false, deleted: false, reasons: [] };
    }
  };

  const handleDeduplicateParticipants = async () => {
    if (!firebaseUser || !isElder) return;
    try {
      const score = (p: Participant) =>
        (p.linkedUserId ? 10000 : 0) +
        (p.lastAssignedPart ? 100 : 0) +
        (p.lastAssignedAt ? 10 : 0) +
        (p.active ? 1 : 0);

      const sorted = [...participants].sort((a, b) => score(b) - score(a));
      const keptByKey = new Map<string, Participant>();
      const toDelete: Participant[] = [];

      for (const p of sorted) {
        const key = canonicalPublisherKey(p.name);
        if (!key) continue;
        if (!keptByKey.has(key)) {
          keptByKey.set(key, p);
        } else {
          toDelete.push(p);
        }
      }

      if (toDelete.length === 0) {
        showToast('Nenhum nome duplicado encontrado no diretório.');
        return;
      }

      let currentBatch = writeBatch(db);
      let opCount = 0;
      const batches = [currentBatch];
      for (const dup of toDelete) {
        if (opCount >= 400) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          opCount = 0;
        }
        currentBatch.delete(doc(db, 'participants', dup.id));
        opCount += 1;
      }
      for (const b of batches) {
        await b.commit();
      }
      showToast(`${toDelete.length} cadastro(s) duplicado(s) removido(s) com sucesso.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'participants');
    }
  };

  const handleRenameRosterPerson = async (payload: {
    participantId?: string;
    oldName: string;
    newName: string;
    newCategory?: ParticipantCategory;
    isRegularPioneer?: boolean;
  }) => {
    if (!firebaseUser || !isElder) return;
    const safeNewName = payload.newName.trim().slice(0, 120);
    const safeOldName = payload.oldName.trim();
    if (safeNewName.length < 2) {
      showToast('Informe um nome válido (mínimo 2 caracteres).');
      return;
    }

    const oldKey = canonicalPublisherKey(safeOldName);
    const newKey = canonicalPublisherKey(safeNewName);

    try {
      let currentBatch = writeBatch(db);
      let opCount = 0;
      const batches = [currentBatch];
      const pushOp = (fn: (b: ReturnType<typeof writeBatch>) => void) => {
        if (opCount >= 400) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          opCount = 0;
        }
        fn(currentBatch);
        opCount += 1;
      };

      const matchedParticipants = participants.filter(
        (p) =>
          (payload.participantId && p.id === payload.participantId) ||
          (oldKey && canonicalPublisherKey(p.name) === oldKey) ||
          p.name.trim().toLowerCase() === safeOldName.toLowerCase()
      );

      if (matchedParticipants.length > 0) {
        for (const p of matchedParticipants) {
          const nextCat = payload.newCategory ?? p.category;
          const isRegPion =
            payload.isRegularPioneer !== undefined
              ? payload.isRegularPioneer
              : Boolean(p.isRegularPioneer);
          pushOp((b) =>
            b.update(doc(db, 'participants', p.id), {
              name: safeNewName,
              category: nextCat,
              isRegularPioneer: isRegPion,
              updatedAt: serverTimestamp(),
            })
          );
        }
      } else {
        const nextCat: ParticipantCategory = payload.newCategory ?? 'estudante';
        const allowedParts: AllowedPartKey[] =
          nextCat === 'anciao'
            ? ['presidente', 'oracao', 'tesouros', 'joias', 'vida_crista', 'estudo_dirigente', 'estudo_leitor']
            : nextCat === 'servo_ministerial'
            ? ['oracao', 'tesouros', 'joias', 'vida_crista', 'estudo_leitor']
            : ['leitura', 'ministerio'];
        const newRef = doc(collection(db, 'participants'));
        pushOp((b) =>
          b.set(newRef, {
            name: safeNewName,
            category: nextCat,
            isRegularPioneer: Boolean(payload.isRegularPioneer),
            active: true,
            allowedParts,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (oldKey && newKey && oldKey !== newKey) {
        for (const g of fieldGroups) {
          if (g.memberKeys.includes(oldKey)) {
            const updatedKeys = Array.from(
              new Set(g.memberKeys.map((k) => (k === oldKey ? newKey : k)))
            ).slice(0, 60);
            pushOp((b) =>
              b.update(doc(db, 'fieldGroups', g.groupId), {
                memberKeys: updatedKeys,
                updatedBy: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      const matchingReports = serviceReports.filter(
        (r) =>
          (oldKey && canonicalPublisherKey(r.publisherName) === oldKey) ||
          r.publisherName.trim().toLowerCase() === safeOldName.toLowerCase()
      );
      for (const r of matchingReports) {
        if (r.publisherName.trim() !== safeNewName) {
          pushOp((b) =>
            b.update(doc(db, 'serviceReports', r.id), {
              publisherName: safeNewName,
            })
          );
        }
      }

      for (const b of batches) {
        await b.commit();
      }

      showToast(
        matchingReports.length > 0
          ? `Nome alterado para "${safeNewName}" (${matchingReports.length} relatório(s) atualizado(s)).`
          : `Nome alterado para "${safeNewName}" com sucesso.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants');
    }
  };

  const handleBulkUpdatePrivileges = async (
    updates: Array<{
      participantId?: string;
      name: string;
      category: ParticipantCategory;
      isRegularPioneer: boolean;
    }>
  ) => {
    if (!firebaseUser || !isElder || updates.length === 0) return;
    try {
      const elderAllowed: AllowedPartKey[] = [
        'presidente',
        'oracao',
        'tesouros',
        'joias',
        'vida_crista',
        'estudo_dirigente',
        'estudo_leitor',
      ];
      const servantAllowed: AllowedPartKey[] = [
        'oracao',
        'tesouros',
        'joias',
        'vida_crista',
        'estudo_leitor',
      ];
      const publisherAllowed: AllowedPartKey[] = ['leitura', 'ministerio'];

      const getAllowedForCat = (cat: ParticipantCategory) =>
        cat === 'anciao'
          ? elderAllowed
          : cat === 'servo_ministerial'
          ? servantAllowed
          : publisherAllowed;

      let currentBatch = writeBatch(db);
      let opCount = 0;
      const batches = [currentBatch];
      const pushOp = (fn: (b: ReturnType<typeof writeBatch>) => void) => {
        if (opCount >= 400) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          opCount = 0;
        }
        fn(currentBatch);
        opCount += 1;
      };

      for (const item of updates) {
        const key = canonicalPublisherKey(item.name);
        const existing = participants.find(
          (p) =>
            (item.participantId && p.id === item.participantId) ||
            (key && canonicalPublisherKey(p.name) === key)
        );
        if (existing) {
          const nextAllowed =
            existing.category !== item.category
              ? getAllowedForCat(item.category)
              : existing.allowedParts?.length
              ? existing.allowedParts
              : getAllowedForCat(item.category);
          pushOp((b) =>
            b.update(doc(db, 'participants', existing.id), {
              category: item.category,
              allowedParts: nextAllowed,
              isRegularPioneer: item.isRegularPioneer,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          const newRef = doc(collection(db, 'participants'));
          pushOp((b) =>
            b.set(newRef, {
              name: item.name.trim().slice(0, 120),
              category: item.category,
              active: true,
              allowedParts: getAllowedForCat(item.category),
              isRegularPioneer: item.isRegularPioneer,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      for (const b of batches) {
        await b.commit();
      }
      showToast(`Privilégios atualizados para ${updates.length} irmão(s).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants');
    }
  };

  const handleSyncOfficialRoster = async (silent = false) => {
    if (!firebaseUser || !isElder) return;
    try {
      const normalize = (s: string) => canonicalPublisherKey(s);
      const rawNorm = (s: string) =>
        s
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
      const score = (p: Participant) =>
        (p.linkedUserId ? 10000 : 0) +
        (p.lastAssignedPart ? 100 : 0) +
        (p.lastAssignedAt ? 10 : 0) +
        (p.active ? 1 : 0);
      const prioritizedParticipants = [...participants].sort((a, b) => score(b) - score(a));

      const elderAllowed: AllowedPartKey[] = [
        'presidente',
        'oracao',
        'tesouros',
        'joias',
        'vida_crista',
        'estudo_dirigente',
        'estudo_leitor',
      ];
      const servantAllowed: AllowedPartKey[] = [
        'oracao',
        'tesouros',
        'joias',
        'vida_crista',
        'estudo_leitor',
      ];
      const publisherAllowed: AllowedPartKey[] = ['leitura', 'ministerio'];

      const officialEntries: {
        name: string;
        category: ParticipantCategory;
        allowedParts: AllowedPartKey[];
        isRegularPioneer: boolean;
      }[] = [
        ...OFFICIAL_ELDERS.map((name) => ({
          name,
          category: 'anciao' as const,
          allowedParts: elderAllowed,
          isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
        })),
        ...OFFICIAL_MINISTERIAL_SERVANTS.map((name) => ({
          name,
          category: 'servo_ministerial' as const,
          allowedParts: servantAllowed,
          isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
        })),
        ...OFFICIAL_PUBLISHERS.map((name) => ({
          name,
          category: 'estudante' as const,
          allowedParts: publisherAllowed,
          isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
        })),
      ];

      let currentBatch = writeBatch(db);
      let opCount = 0;
      const batches = [currentBatch];

      const pushOp = (fn: (b: ReturnType<typeof writeBatch>) => void) => {
        if (opCount >= 400) {
          currentBatch = writeBatch(db);
          batches.push(currentBatch);
          opCount = 0;
        }
        fn(currentBatch);
        opCount += 1;
      };

      const trashedKeySet = new Set<string>(
        trashedParticipants.map((t) => normalize(t.name)).filter(Boolean)
      );
      if (!trashLoaded) {
        try {
          const trashSnap = await getDocs(query(collection(db, 'participantTrash'), limit(500)));
          trashSnap.docs.forEach((d) => {
            const n = d.data()?.name;
            if (typeof n === 'string' && n.trim()) {
              trashedKeySet.add(normalize(n));
            }
          });
        } catch {
          // Proceed with loaded trashed set if query fails
        }
      }

      const keptIds = new Set<string>();
      for (const entry of officialEntries) {
        if (trashedKeySet.has(normalize(entry.name))) {
          continue;
        }
        const existing = prioritizedParticipants.find(
          (p) => normalize(p.name) === normalize(entry.name)
        );
        if (!existing) {
          const ref = doc(collection(db, 'participants'));
          pushOp((b) =>
            b.set(ref, {
              name: entry.name,
              category: entry.category,
              active: true,
              allowedParts: entry.allowedParts,
              isRegularPioneer: entry.isRegularPioneer,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          keptIds.add(existing.id);
          const nextIsPioneer =
            typeof existing.isRegularPioneer === 'boolean'
              ? existing.isRegularPioneer
              : entry.isRegularPioneer;
          if (
            existing.category !== entry.category ||
            !existing.active ||
            existing.name !== entry.name ||
            Boolean(existing.isRegularPioneer) !== nextIsPioneer
          ) {
            const ref = doc(db, 'participants', existing.id);
            pushOp((b) =>
              b.update(ref, {
                name: entry.name,
                category: entry.category,
                active: true,
                allowedParts: entry.allowedParts,
                isRegularPioneer: nextIsPioneer,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
      }

      const officialNameSet = new Set(officialEntries.map((e) => normalize(e.name)));
      const placeholderSet = new Set(PLACEHOLDER_SEED_NAMES.map(normalize));
      const seenNormalized = new Set<string>();
      for (const p of prioritizedParticipants) {
        const norm = normalize(p.name);
        const raw = rawNorm(p.name);
        const isPlaceholder = placeholderSet.has(norm) && !officialNameSet.has(norm);
        const isRemoved = REMOVED_OFFICIAL_NAMES.has(norm) || REMOVED_OFFICIAL_NAMES.has(raw);
        const isLegacyReplaced =
          (LEGACY_REPLACED_SEED_NAMES.has(norm) || LEGACY_REPLACED_SEED_NAMES.has(raw)) &&
          !officialNameSet.has(norm);
        const isDuplicateOfficial =
          officialNameSet.has(norm) && !keptIds.has(p.id);
        const isDuplicateCustom =
          !officialNameSet.has(norm) && seenNormalized.has(norm);
        seenNormalized.add(norm);
        if (
          isPlaceholder ||
          isRemoved ||
          isLegacyReplaced ||
          isDuplicateOfficial ||
          isDuplicateCustom
        ) {
          const ref = doc(db, 'participants', p.id);
          pushOp((b) => b.delete(ref));
        }
      }

      for (const b of batches) {
        await b.commit();
      }

      if (!silent) {
        showToast('Lista oficial do secretário sincronizada com sucesso.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'participants');
    }
  };

  // Auto-populate and keep official congregation roster synced for Elders
  useEffect(() => {
    if (!authReady || !firebaseUser || !isElder || !participantsLoaded || !trashLoaded) return;
    if (autoSyncedRef.current) return;
    const ROSTER_SYNC_KEY = 'jr_official_roster_v6';
    const normalize = (s: string) => s.trim().toLowerCase();
    const placeholderSet = new Set(PLACEHOLDER_SEED_NAMES.map(normalize));
    const hasPlaceholders = participants.some((p) => placeholderSet.has(normalize(p.name)));
    const hasRemoved = participants.some((p) =>
      REMOVED_OFFICIAL_NAMES.has(canonicalPublisherKey(p.name))
    );
    let alreadySyncedV6 = false;
    try {
      alreadySyncedV6 = window.localStorage.getItem(ROSTER_SYNC_KEY) === '1';
    } catch {
      alreadySyncedV6 = false;
    }
    if (participants.length === 0 || hasPlaceholders || hasRemoved || !alreadySyncedV6) {
      autoSyncedRef.current = true;
      try {
        window.localStorage.setItem(ROSTER_SYNC_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      void handleSyncOfficialRoster(true);
    }
  }, [authReady, firebaseUser, isElder, participantsLoaded, trashLoaded, participants]);

  // Auto-upgrade legacy generic "Grupo 1..5" names to official congregation group names
  useEffect(() => {
    if (!authReady || !firebaseUser || !isElder || fieldGroups.length === 0) return;
    if (migratedFieldGroupNamesRef.current) return;
    const toUpgrade = fieldGroups.filter(
      (g) =>
        g.groupNumber >= 1 &&
        g.groupNumber <= 5 &&
        (g.name.trim() === `Grupo ${g.groupNumber}` ||
          (g.groupNumber === 5 && g.name.trim().toLowerCase() === 'mario carpemther')) &&
        Boolean(DEFAULT_FIELD_GROUP_NAMES[g.groupNumber])
    );
    if (toUpgrade.length === 0) return;

    migratedFieldGroupNamesRef.current = true;
    void (async () => {
      try {
        const batch = writeBatch(db);
        for (const g of toUpgrade) {
          batch.update(doc(db, 'fieldGroups', g.groupId), {
            name: DEFAULT_FIELD_GROUP_NAMES[g.groupNumber],
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        console.error('Erro ao atualizar nomes padrão dos 5 grupos:', err);
      }
    })();
  }, [authReady, firebaseUser, isElder, fieldGroups]);

  // Clean accidental text from part titles/references if present in Firestore
  useEffect(() => {
    if (!authReady || !firebaseUser || !isElder || weeks.length === 0) return;
    if (cleanedBibleReadingTitleRef.current) return;
    const isDirtyBibleTitle = (t?: string) =>
      typeof t === 'string' && /leitura da b[ií]blia.*pedro\s*lucas/i.test(t);
    const isDirtyElderlyText = (t?: string) =>
      typeof t === 'string' && /apoio amoroso aos irm[ãa]os idosos/i.test(t);

    const hasDirtyParts = (parts?: { title: string; reference: string }[]) =>
      Boolean(
        parts?.some(
          (p) =>
            isDirtyBibleTitle(p.title) ||
            isDirtyElderlyText(p.title) ||
            isDirtyElderlyText(p.reference)
        )
      );

    const dirtyWeeks = weeks.filter(
      (w) =>
        hasDirtyParts(w.treasuresParts) ||
        hasDirtyParts(w.ministryParts) ||
        hasDirtyParts(w.christianLifeParts)
    );
    const dirtySchedules = schedules.filter(
      (s) =>
        s.treasuresAssignments?.some(
          (a) => isDirtyBibleTitle(a.partTitle) || isDirtyElderlyText(a.partTitle)
        ) ||
        s.ministryAssignments?.some((a) => isDirtyElderlyText(a.partTitle)) ||
        s.christianLifeAssignments?.some((a) => isDirtyElderlyText(a.partTitle))
    );
    if (dirtyWeeks.length === 0 && dirtySchedules.length === 0) return;

    cleanedBibleReadingTitleRef.current = true;
    const cleanPart = (p: WeekWorkbook['treasuresParts'][number]) => ({
      ...p,
      title: isDirtyBibleTitle(p.title)
        ? 'Leitura da Bíblia'
        : isDirtyElderlyText(p.title)
        ? ''
        : p.title,
      reference: isDirtyElderlyText(p.reference) ? '' : p.reference,
    });

    void (async () => {
      for (const wb of dirtyWeeks) {
        await handleSaveWorkbook(
          {
            ...wb,
            treasuresParts: (wb.treasuresParts || []).map(cleanPart),
            ministryParts: (wb.ministryParts || []).map(cleanPart),
            christianLifeParts: (wb.christianLifeParts || []).map(cleanPart),
          },
          false
        );
      }
      for (const sched of dirtySchedules) {
        await handleSaveSchedule(
          {
            ...sched,
            treasuresAssignments: (sched.treasuresAssignments || []).map((a, idx) => ({
              ...a,
              partTitle: isDirtyBibleTitle(a.partTitle)
                ? 'Leitura da Bíblia'
                : isDirtyElderlyText(a.partTitle)
                ? `Parte ${idx + 1}`
                : a.partTitle,
            })),
            ministryAssignments: (sched.ministryAssignments || []).map((a, idx) => ({
              ...a,
              partTitle: isDirtyElderlyText(a.partTitle) ? `Parte ${idx + 4}` : a.partTitle,
            })),
            christianLifeAssignments: (sched.christianLifeAssignments || []).map((a, idx) => ({
              ...a,
              partTitle: isDirtyElderlyText(a.partTitle) ? `Parte ${idx + 7}` : a.partTitle,
            })),
          },
          false,
          false
        );
      }
    })();
  }, [authReady, firebaseUser, isElder, weeks, schedules]);

  const handleDuplicateNextWeek = async (sourceWorkbook: WeekWorkbook) => {
    if (!firebaseUser || !isElder) return;
    try {
      const sourceSchedule = schedules.find((s) => s.weekId === sourceWorkbook.weekId);
      const { workbook: nextWb, schedule: nextSched } = duplicateWeekForNextWeek(
        sourceWorkbook,
        sourceSchedule,
        weeks.map((w) => w.weekId),
        weeks.map((w) => w.startDate),
        firebaseUser.uid
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'weeks', nextWb.weekId), {
        ...nextWb,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'schedules', nextSched.weekId), {
        ...nextSched,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSelectedWeekId(nextWb.weekId);
      showToast(`Semana ${nextWb.weekLabel} duplicada com conteúdo e designações.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'weeks');
    }
  };

  const handleCreateUpcomingWeeks = async (count: 1 | 4) => {
    if (!firebaseUser || !isElder) return;
    try {
      const created = createBlankUpcomingWeeks(
        count,
        weeks.map((w) => w.weekId),
        weeks.map((w) => w.startDate),
        firebaseUser.uid
      );
      if (created.length === 0) return;
      const batch = writeBatch(db);
      for (const item of created) {
        batch.set(doc(db, 'weeks', item.workbook.weekId), {
          ...item.workbook,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'schedules', item.schedule.weekId), {
          ...item.schedule,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setSelectedWeekId(created[0].workbook.weekId);
      showToast(
        created.length === 1
          ? `Semana ${created[0].workbook.weekLabel} criada com designações em branco.`
          : `${created.length} semanas seguintes criadas prontas para designações.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'weeks');
    }
  };

  const handleDeleteWeek = async (weekId: string) => {
    if (!firebaseUser || !isElder) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'weeks', weekId));
      batch.delete(doc(db, 'schedules', weekId));
      await batch.commit();
      if (selectedWeekId === weekId) {
        setSelectedWeekId(null);
      }
      showToast('Semana removida do histórico.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `weeks/${weekId}`);
    }
  };

  const handleApproveRegistration = async (
    req: RegistrationRequest,
    participantId: string,
    grantElder: boolean
  ) => {
    if (!firebaseUser || !isElder) return;
    try {
      const batch = writeBatch(db);
      const userRef = doc(db, 'users', req.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        const uData = userSnap.data() as UserProfile;
        const nextRole: UserRole = grantElder
          ? 'anciao'
          : participantId
          ? participants.find((p) => p.id === participantId)?.category || req.requestedCategory
          : req.requestedCategory;

        const userUpdate: Record<string, unknown> = {
          uid: uData.uid,
          displayName: uData.displayName,
          role: nextRole,
          fontScale: uData.fontScale,
          theme: uData.theme,
          createdAt: uData.createdAt,
          updatedAt: serverTimestamp(),
        };
        if (participantId) {
          userUpdate.participantId = participantId;
        }
        batch.update(userRef, userUpdate);
      }

      if (participantId) {
        batch.update(doc(db, 'participants', participantId), {
          linkedUserId: req.uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (grantElder) {
        batch.set(doc(db, 'elders', req.uid), {
          uid: req.uid,
          displayName: req.displayName,
          grantedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'registrationRequests', req.uid), {
        status: 'aprovado',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast(`${req.displayName} vinculado(a) com sucesso.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `registrationRequests/${req.uid}`);
    }
  };

  const handleSaveCircuitVisit = async (
    payload: CircuitVisitSavePayload
  ): Promise<CircuitVisitReport | void> => {
    if (!firebaseUser || !isElder) return;
    const safeVisitId = payload.visitId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
    const safeVisitDate = (payload.visitDate || '').trim().slice(0, 20);
    const safePeriod = (payload.periodLabel.trim().length >= 3
      ? payload.periodLabel.trim()
      : 'Visita Registrada'
    ).slice(0, 60);
    const safeCongregation = (payload.congregationName.trim().length >= 2
      ? payload.congregationName.trim()
      : 'Congregação José dos Reis'
    ).slice(0, 140);

    const clampStat = (val?: number): number | undefined => {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return undefined;
      return Math.min(50000, Math.round(val * 100) / 100);
    };

    const ref = doc(db, 'circuitVisits', safeVisitId);
    try {
      const existingSnap = await getDoc(ref);
      const docBody: Record<string, unknown> = {
        visitId: safeVisitId,
        visitDate: safeVisitDate,
        periodLabel: safePeriod,
        circuitOverseerName: (payload.circuitOverseerName || '').trim().slice(0, 120),
        congregationName: safeCongregation,
        generalNotes: (payload.generalNotes || '').trim().slice(0, 4000),
        positivePoints: (payload.positivePoints || '').trim().slice(0, 4000),
        suggestionsReceived: (payload.suggestionsReceived || '').trim().slice(0, 4000),
        followUpsNeeded: (payload.followUpsNeeded || '').trim().slice(0, 4000),
        createdBy: existingSnap.exists()
          ? String(existingSnap.data().createdBy || firebaseUser.uid)
          : firebaseUser.uid,
        updatedBy: firebaseUser.uid,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const optStats: [string, number | undefined][] = [
        ['midweekAttendance', clampStat(payload.midweekAttendance)],
        ['weekendAttendance', clampStat(payload.weekendAttendance)],
        ['avgPublishers', clampStat(payload.avgPublishers)],
        ['avgRegularPioneers', clampStat(payload.avgRegularPioneers)],
        ['avgAuxiliaryPioneers', clampStat(payload.avgAuxiliaryPioneers)],
        ['totalPublishers', clampStat(payload.totalPublishers)],
        ['totalRegularPioneers', clampStat(payload.totalRegularPioneers)],
        ['totalAuxiliaryPioneers', clampStat(payload.totalAuxiliaryPioneers)],
      ];
      for (const [key, val] of optStats) {
        if (val !== undefined) {
          docBody[key] = val;
        }
      }

      await setDoc(ref, docBody);
      showToast(
        existingSnap.exists()
          ? `Visita "${safePeriod}" atualizada no histórico.`
          : `Visita "${safePeriod}" salva no histórico.`
      );

      return {
        visitId: safeVisitId,
        visitDate: safeVisitDate,
        periodLabel: safePeriod,
        circuitOverseerName: String(docBody.circuitOverseerName),
        congregationName: safeCongregation,
        generalNotes: String(docBody.generalNotes),
        midweekAttendance: docBody.midweekAttendance as number | undefined,
        weekendAttendance: docBody.weekendAttendance as number | undefined,
        avgPublishers: docBody.avgPublishers as number | undefined,
        avgRegularPioneers: docBody.avgRegularPioneers as number | undefined,
        avgAuxiliaryPioneers: docBody.avgAuxiliaryPioneers as number | undefined,
        totalPublishers: docBody.totalPublishers as number | undefined,
        totalRegularPioneers: docBody.totalRegularPioneers as number | undefined,
        totalAuxiliaryPioneers: docBody.totalAuxiliaryPioneers as number | undefined,
        positivePoints: String(docBody.positivePoints),
        suggestionsReceived: String(docBody.suggestionsReceived),
        followUpsNeeded: String(docBody.followUpsNeeded),
        createdBy: String(docBody.createdBy),
        updatedBy: firebaseUser.uid,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `circuitVisits/${safeVisitId}`);
    }
  };

  const handleDeleteCircuitVisit = async (visitId: string) => {
    if (!firebaseUser || !isElder || !visitId) return;
    try {
      await deleteDoc(doc(db, 'circuitVisits', visitId));
      showToast('Registro de visita removido do histórico.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `circuitVisits/${visitId}`);
    }
  };

  const handleSaveServiceReport = async (payload: Omit<ServiceReport, 'id'>) => {
    const safeName = payload.publisherName.trim().slice(0, 120);
    if (safeName.length < 2) {
      showToast('Informe o nome completo do publicador (mínimo 2 caracteres).');
      return;
    }
    try {
      const reportBody: Record<string, unknown> = {
        uid: firebaseUser ? firebaseUser.uid : 'link-direto',
        publisherName: safeName,
        month: payload.month.trim().slice(0, 20),
        participated: Boolean(payload.participated),
        hours: Math.max(0, Math.min(500, Number(payload.hours) || 0)),
        bibleStudies: Math.max(0, Math.min(200, Number(payload.bibleStudies) || 0)),
        isAuxiliaryPioneer: Boolean(payload.isAuxiliaryPioneer),
        observations: (payload.observations || '').trim().slice(0, 1000),
        status: payload.status === 'duplicado' ? 'duplicado' : 'unico',
        createdAt: serverTimestamp(),
      };
      if (payload.creditHours !== undefined && Number(payload.creditHours) > 0) {
        reportBody.creditHours = Math.max(0, Math.min(500, Number(payload.creditHours) || 0));
      }
      await addDoc(collection(db, 'serviceReports'), reportBody);
      showToast('Relatório de serviço salvo.');
    } catch (err) {
      console.error('Erro ao salvar relatório:', err);
      handleFirestoreError(err, OperationType.CREATE, 'serviceReports');
    }
  };

  const handleUpdateServiceReport = async (
    id: string,
    patch: Partial<Omit<ServiceReport, 'id' | 'uid' | 'createdAt'>>
  ) => {
    if (!firebaseUser || !isElder || !id) return;
    try {
      const cleanPatch: Record<string, unknown> = {};
      if (patch.publisherName !== undefined) {
        const safeName = patch.publisherName.trim().slice(0, 120);
        if (safeName.length >= 2) {
          cleanPatch.publisherName = safeName;
        }
      }
      if (patch.month !== undefined) {
        const safeMonth = patch.month.trim();
        if (/^[0-9]{4}-[0-9]{2}$/.test(safeMonth)) {
          cleanPatch.month = safeMonth;
        }
      }
      if (patch.participated !== undefined) cleanPatch.participated = Boolean(patch.participated);
      if (patch.hours !== undefined) {
        cleanPatch.hours = Math.max(0, Math.min(500, Number(patch.hours) || 0));
      }
      if (patch.creditHours !== undefined) {
        cleanPatch.creditHours = Math.max(0, Math.min(500, Number(patch.creditHours) || 0));
      }
      if (patch.bibleStudies !== undefined) {
        cleanPatch.bibleStudies = Math.max(0, Math.min(200, Number(patch.bibleStudies) || 0));
      }
      if (patch.isAuxiliaryPioneer !== undefined) {
        cleanPatch.isAuxiliaryPioneer = Boolean(patch.isAuxiliaryPioneer);
      }
      if (patch.observations !== undefined) {
        cleanPatch.observations = patch.observations.trim().slice(0, 1000);
      }
      if (patch.status !== undefined) {
        cleanPatch.status = patch.status === 'duplicado' ? 'duplicado' : 'unico';
      }
      await updateDoc(doc(db, 'serviceReports', id), cleanPatch);
      showToast('Relatório atualizado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `serviceReports/${id}`);
    }
  };

  const handleDeleteServiceReport = async (id: string) => {
    if (!firebaseUser || !id) return;
    try {
      await deleteDoc(doc(db, 'serviceReports', id));
      showToast('Relatório excluído.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `serviceReports/${id}`);
    }
  };

  const handleSaveMeetingAttendance = async (
    payload: Omit<MeetingAttendance, 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!firebaseUser || !isElder) return;
    const safeMonth = /^[0-9]{4}-[0-9]{2}$/.test(payload.monthKey) ? payload.monthKey : '';
    if (!safeMonth) return;

    const sanitizeWeeks = (arr: number[]) =>
      Array.from({ length: 5 }, (_, i) =>
        Math.max(0, Math.min(2000, Math.round(Number(arr[i]) || 0)))
      );

    const ref = doc(db, 'meetingAttendance', safeMonth);
    try {
      const existingSnap = await getDoc(ref);
      await setDoc(ref, {
        monthKey: safeMonth,
        midweekWeeks: sanitizeWeeks(payload.midweekWeeks),
        midweekMeetings: Math.max(0, Math.min(10, Math.round(payload.midweekMeetings) || 0)),
        midweekTotal: Math.max(0, Math.min(10000, Math.round(payload.midweekTotal) || 0)),
        weekendWeeks: sanitizeWeeks(payload.weekendWeeks),
        weekendMeetings: Math.max(0, Math.min(10, Math.round(payload.weekendMeetings) || 0)),
        weekendTotal: Math.max(0, Math.min(10000, Math.round(payload.weekendTotal) || 0)),
        notes: (payload.notes || '').trim().slice(0, 500),
        updatedBy: firebaseUser.uid,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Assistência salva e sincronizada.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `meetingAttendance/${safeMonth}`);
    }
  };

  const handleDeleteMeetingAttendance = async (monthKey: string) => {
    if (!firebaseUser || !isElder || !monthKey) return;
    try {
      await deleteDoc(doc(db, 'meetingAttendance', monthKey));
      showToast('Registro de assistência removido.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `meetingAttendance/${monthKey}`);
    }
  };

  const handleSaveGroupVisit = async (
    payload: Omit<GroupVisit, 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!firebaseUser || !isElder) return;
    const rawId = (payload.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const safeId = rawId.length >= 4 ? rawId : `vg-${Date.now()}`;
    const safeGroupNumber = Math.max(1, Math.min(5, Math.round(Number(payload.groupNumber) || 1)));
    const safeDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(payload.visitDate)
      ? payload.visitDate
      : new Date().toISOString().slice(0, 10);
    const safeGroupName = (payload.groupName || resolveFieldGroupName(safeGroupNumber))
      .trim()
      .slice(0, 80);

    const ref = doc(db, 'groupVisits', safeId);
    try {
      const existingSnap = await getDoc(ref);
      await setDoc(ref, {
        id: safeId,
        groupNumber: safeGroupNumber,
        groupName: safeGroupName.length >= 2 ? safeGroupName : `Grupo ${safeGroupNumber}`,
        visitDate: safeDate,
        status: payload.status === 'realizada' ? 'realizada' : 'agendada',
        overseerName: (payload.overseerName || '').trim().slice(0, 120),
        notes: (payload.notes || '').trim().slice(0, 1000),
        updatedBy: firebaseUser.uid,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Visita ao grupo salva e sincronizada.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `groupVisits/${safeId}`);
    }
  };

  const handleDeleteGroupVisit = async (visitId: string) => {
    if (!firebaseUser || !isElder || !visitId) return;
    try {
      await deleteDoc(doc(db, 'groupVisits', visitId));
      showToast('Visita ao grupo removida.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `groupVisits/${visitId}`);
    }
  };

  const handleConfirmServiceReports = async (
    targetReports: ServiceReport[],
    monthLabel: string
  ) => {
    if (!firebaseUser || !isElder || targetReports.length === 0) return;
    const unconfirmed = targetReports.filter((r) => !r.secretaryReceived);
    if (unconfirmed.length === 0) return;

    const confirmerName = (
      profile?.displayName ||
      firebaseUser.displayName ||
      'Secretário'
    )
      .trim()
      .slice(0, 120);

    try {
      const batch = writeBatch(db);
      let notifiedCount = 0;

      for (const report of unconfirmed.slice(0, 150)) {
        batch.update(doc(db, 'serviceReports', report.id), {
          secretaryReceived: true,
          receivedByName: confirmerName,
          receivedAt: serverTimestamp(),
        });

        const pubKey = canonicalPublisherKey(report.publisherName);
        const linkedPerson = participants.find(
          (p) => canonicalPublisherKey(p.name) === pubKey && Boolean(p.linkedUserId)
        );
        const recipients = new Set<string>();
        if (linkedPerson?.linkedUserId) {
          recipients.add(linkedPerson.linkedUserId);
        }
        if (report.uid && report.uid !== firebaseUser.uid && report.uid !== 'link-direto') {
          recipients.add(report.uid);
        }

        const safeMonthId = /^[a-zA-Z0-9_\-]+$/.test(report.month)
          ? report.month.slice(0, 32)
          : 'relatorio';

        recipients.forEach((targetUid) => {
          notifiedCount += 1;
          const notifId = `rec_${report.id}`.slice(0, 128);
          batch.set(doc(db, 'users', targetUid, 'notifications', notifId), {
            uid: targetUid,
            title: 'Relatório recebido pelo Secretário',
            message: `Seu relatório de serviço de ${monthLabel} (${report.publisherName}) foi conferido e confirmado como recebido por ${confirmerName}.`.slice(
              0,
              600
            ),
            weekId: safeMonthId,
            partTitle: 'Relatório de Serviço',
            read: false,
            createdAt: serverTimestamp(),
          });
        });
      }

      await batch.commit();
      showToast(
        unconfirmed.length === 1
          ? `Recebimento confirmado${notifiedCount > 0 ? ' e irmão notificado!' : '!'}`
          : `${unconfirmed.length} relatório(s) confirmado(s)${
              notifiedCount > 0 ? ` e ${notifiedCount} aviso(s) enviado(s)!` : '!'
            }`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'serviceReports');
    }
  };

  const handleSaveFieldGroups = async (
    groupsPayload: Array<{
      groupNumber: number;
      name: string;
      overseerName: string;
      assistantName: string;
      memberKeys: string[];
    }>
  ) => {
    if (!firebaseUser || !isElder) return;
    try {
      const existingById = new Map(fieldGroups.map((g) => [g.groupId, g]));
      const batch = writeBatch(db);
      for (const item of groupsPayload) {
        if (item.groupNumber < 1 || item.groupNumber > 5) continue;
        const groupId = `grupo-${item.groupNumber}`;
        const existing = existingById.get(groupId);
        const ref = doc(db, 'fieldGroups', groupId);
        const resolved = resolveFieldGroupName(item.groupNumber, item.name);
        const cleanName = resolved.length >= 2 ? resolved.slice(0, 80) : `Grupo ${item.groupNumber}`;
        batch.set(ref, {
          groupId,
          groupNumber: item.groupNumber,
          name: cleanName,
          overseerName: item.overseerName.trim().slice(0, 120),
          assistantName: item.assistantName.trim().slice(0, 120),
          memberKeys: Array.from(new Set(item.memberKeys.map((k) => k.trim()).filter(Boolean))).slice(
            0,
            60
          ),
          updatedBy: firebaseUser.uid,
          createdAt: existing?.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Os 5 grupos foram salvos e sincronizados com todos os anciãos.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'fieldGroups');
    }
  };

  const handleSaveSpeakerAssignment = async (payload: Omit<SpeakerAssignment, 'id'>) => {
    if (!firebaseUser || !isElder) return;
    try {
      await addDoc(collection(db, 'speakerAssignments'), {
        date: payload.date.trim().slice(0, 20),
        month: payload.month.trim().slice(0, 40),
        congregation: payload.congregation.trim().slice(0, 120),
        speakerName: payload.speakerName.trim().slice(0, 120),
        themeNumber: Math.max(0, Math.min(500, Number(payload.themeNumber) || 1)),
        themeText: payload.themeText.trim().slice(0, 200),
        invitedCongregation: payload.invitedCongregation.trim().slice(0, 120),
        updatedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast('Designação de orador salva.');
    } catch (err) {
      console.error('Erro ao salvar orador:', err);
      handleFirestoreError(err, OperationType.CREATE, 'speakerAssignments');
    }
  };

  const handleDeleteSpeakerAssignment = async (id: string) => {
    if (!firebaseUser || !isElder || !id) return;
    try {
      await deleteDoc(doc(db, 'speakerAssignments', id));
      showToast('Designação de orador excluída.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `speakerAssignments/${id}`);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const unconfirmedServiceReports = useMemo(
    () => (isElder ? serviceReports.filter((r) => !r.secretaryReceived) : []),
    [isElder, serviceReports]
  );

  const nextFontScale = (): FontScale => {
    if (fontScale === 'normal') return 'large';
    if (fontScale === 'large') return 'xlarge';
    return 'normal';
  };

  if (!authReady) {
    return (
      <div className="relative min-h-screen flex items-center justify-center">
        <RiverBackground intense />
        <div className="relative z-10 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-6 py-5 border border-slate-200 dark:border-slate-800 shadow-lg text-center">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Congregação José dos Reis
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Carregando Apostila Vida e Ministério...
          </p>
        </div>
      </div>
    );
  }

  if (simpleReportMode) {
    return (
      <div className="relative min-h-screen flex flex-col">
        <RiverBackground />
        <header className="sticky top-0 z-30 h-[56px] bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
          <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Congregação José dos Reis · Relatório Mensal
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleChangeFontScale(nextFontScale())}
                aria-label="Aumentar ou diminuir letra"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Type className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label="Alternar tema claro ou escuro"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-[#0e6ba8]" />
                )}
              </button>
              {isElder ? (
                <button
                  type="button"
                  onClick={() => {
                    setSimpleReportMode(false);
                    try {
                      window.history.replaceState({}, '', '/');
                    } catch {
                      // Ignore history errors
                    }
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Painel Completo
                </button>
              ) : !firebaseUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setSimpleReportMode(false);
                    void handleSignInForReports();
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Entrar (Anciãos)
                </button>
              ) : null}
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-12">
          <ServiceReportsTab
            simpleMode
            isElder={isElder}
            participants={participants}
            participantPhones={participantPhones}
            onLoadParticipantPhone={loadParticipantPhone}
            reports={serviceReports}
            fieldGroups={fieldGroups}
            initialMonth={initialUrlContext.reportMonth}
            initialGroupNumber={initialUrlContext.groupNumber}
            onSaveReport={handleSaveServiceReport}
            onDeleteReport={handleDeleteServiceReport}
            onConfirmReports={handleConfirmServiceReports}
            onSaveFieldGroups={handleSaveFieldGroups}
          />
        </main>

        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium shadow-xl whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}
        <OfflineIndicator />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="relative min-h-screen">
        <RiverBackground intense />
        <WelcomeScreen
          theme={theme}
          fontScale={fontScale}
          isSigningIn={isSigningIn}
          authError={authError}
          openedViaReportsLink={
            initialUrlContext.tab === 'relatorios' || initialUrlContext.simpleReportMode
          }
          onToggleTheme={handleToggleTheme}
          onChangeFontScale={handleChangeFontScale}
          onSignIn={handleSignIn}
          onSignInForReports={handleSignInForReports}
          onOpenDirectReports={() => setSimpleReportMode(true)}
          onCreateAccount={handleCreateAccount}
        />
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      <RiverBackground />

      {/* Desktop 3-Zone Top Bar (lg+) / Compact Mobile Top Bar (< lg) */}
      <header className="sticky top-0 z-30 h-[52px] lg:h-[64px] bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title (single line) */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className="text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Congregação José dos Reis
          </button>

          {/* Zone 2 (Desktop): Clean Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'inicio', label: 'Início' },
                { id: 'apostila', label: 'Apostila' },
                { id: 'escala', label: 'Escala' },
                {
                  id: 'relatorios',
                  label:
                    isElder && unconfirmedServiceReports.length > 0
                      ? `Relatórios (${unconfirmedServiceReports.length})`
                      : 'Relatórios',
                },
                { id: 'oradores', label: 'Oradores' },
                {
                  id: 'mais',
                  label: unreadCount > 0 ? `Mais (${unreadCount})` : 'Mais',
                },
              ] as { id: AppTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#0e6ba8] text-[#0e6ba8] dark:border-[#3898d4] dark:text-[#58b4ec] font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action on Desktop / Quick Accessibility Pair on Mobile */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => handleChangeFontScale(nextFontScale())}
              aria-label="Aumentar ou diminuir letra"
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Type className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Alternar tema claro ou escuro"
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5 text-amber-400" />
              ) : (
                <Moon className="w-5 h-5 text-[#0e6ba8]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isElder) {
                  setTriggerCreateBlank(true);
                  setActiveTab('apostila');
                } else {
                  handleToggleTheme();
                }
              }}
              className="hidden lg:flex min-h-[40px] px-4 py-2 rounded-xl bg-[#0e6ba8] hover:bg-[#0b588c] text-white text-xs font-semibold items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isElder ? 'Nova Semana' : theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-10">
        {activeTab === 'inicio' && (
          <HomeView
            profile={profile}
            isElder={isElder}
            weeks={weeks}
            selectedWeekIndex={selectedWeekIndex}
            onSelectWeekIndex={handleSelectWeekIndex}
            workbook={currentWorkbook}
            schedule={currentSchedule}
            notifications={notifications}
            unconfirmedServiceReports={unconfirmedServiceReports}
            onNavigateTab={setActiveTab}
            onOpenNoteForPart={(partId, partTitle) => {
              setActiveNoteTarget({ partId, partTitle });
              setActiveTab('apostila');
            }}
            onSeedInitialData={handleSeedInitialData}
            onCreateBlankWeek={() => {
              setTriggerCreateBlank(true);
              setActiveTab('apostila');
            }}
            onDuplicateNextWeek={handleDuplicateNextWeek}
            onOpenPortalSelector={() => setShowPortalSelector(true)}
            participantsCount={participants.filter((p) => p.active).length}
            isSeeding={isSeeding}
          />
        )}

        {activeTab === 'apostila' && (
          <WorkbookView
            isElder={isElder}
            uid={firebaseUser.uid}
            weeks={weeks}
            selectedWeekIndex={selectedWeekIndex}
            onSelectWeekIndex={handleSelectWeekIndex}
            workbook={currentWorkbook}
            schedule={currentSchedule}
            participants={participants}
            notesMap={notesMap}
            activeNoteTarget={activeNoteTarget}
            onSetActiveNoteTarget={setActiveNoteTarget}
            onSaveNote={handleSaveNote}
            onSaveWorkbook={handleSaveWorkbook}
            onSaveSchedule={handleSaveSchedule}
            onDuplicateNextWeek={handleDuplicateNextWeek}
            onDeleteWeek={handleDeleteWeek}
            onSyncOfficialRoster={() => handleSyncOfficialRoster(false)}
            triggerCreateBlank={triggerCreateBlank}
            onConsumeCreateBlank={() => setTriggerCreateBlank(false)}
          />
        )}

        {activeTab === 'escala' && (
          <ScheduleView
            isElder={isElder}
            uid={firebaseUser.uid}
            weeks={weeks}
            selectedWeekIndex={selectedWeekIndex}
            onSelectWeekIndex={handleSelectWeekIndex}
            workbook={currentWorkbook}
            schedule={currentSchedule}
            schedules={schedules}
            participants={participants}
            participantPhones={participantPhones}
            onLoadParticipantPhone={loadParticipantPhone}
            onSaveParticipantPhone={(pid, phone) => saveParticipantPhone(pid, phone)}
            onSaveSchedule={handleSaveSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onDuplicateNextWeek={handleDuplicateNextWeek}
            onCreateUpcomingWeeks={handleCreateUpcomingWeeks}
            onSyncOfficialRoster={() => handleSyncOfficialRoster(false)}
          />
        )}

        {activeTab === 'relatorios' && (
          <ServiceReportsTab
            isElder={isElder}
            isAdmin={isAdmin}
            participants={participants}
            trashedParticipants={trashedParticipants}
            participantPhones={participantPhones}
            participantS21Meta={participantS21Meta}
            onLoadParticipantPhone={loadParticipantPhone}
            onLoadParticipantS21Meta={loadParticipantS21Meta}
            onLoadBatchParticipantS21Meta={loadBatchParticipantS21Meta}
            onSaveParticipantS21Meta={saveParticipantS21Meta}
            reports={serviceReports}
            fieldGroups={fieldGroups}
            groupVisits={groupVisits}
            meetingAttendance={meetingAttendance}
            initialMonth={initialUrlContext.reportMonth}
            initialGroupNumber={initialUrlContext.groupNumber}
            onSaveReport={handleSaveServiceReport}
            onUpdateReport={handleUpdateServiceReport}
            onDeleteReport={handleDeleteServiceReport}
            onSaveParticipant={handleSaveParticipant}
            onDeleteParticipant={handleMoveParticipantToTrash}
            onRestoreParticipant={handleRestoreParticipant}
            onPermanentDeleteParticipant={handlePermanentDeleteTrashedParticipant}
            onRenameRosterPerson={handleRenameRosterPerson}
            onBulkUpdatePrivileges={handleBulkUpdatePrivileges}
            onConfirmReports={handleConfirmServiceReports}
            onSaveFieldGroups={handleSaveFieldGroups}
            onSaveGroupVisit={handleSaveGroupVisit}
            onDeleteGroupVisit={handleDeleteGroupVisit}
            onSaveAttendance={handleSaveMeetingAttendance}
            onDeleteAttendance={handleDeleteMeetingAttendance}
          />
        )}

        {activeTab === 'oradores' && (
          <OradoresTab
            isElder={isElder}
            assignments={speakerAssignments}
            onSaveAssignment={handleSaveSpeakerAssignment}
            onDeleteAssignment={handleDeleteSpeakerAssignment}
          />
        )}

        {activeTab === 'mais' && (
          <ParticipantsAndMoreView
            profile={profile}
            isElder={isElder}
            isAdmin={isAdmin}
            theme={theme}
            fontScale={fontScale}
            onToggleTheme={handleToggleTheme}
            onChangeFontScale={handleChangeFontScale}
            participants={participants}
            trashedParticipants={trashedParticipants}
            participantPhones={participantPhones}
            onLoadParticipantPhone={loadParticipantPhone}
            historyItems={historyItems}
            notifications={notifications}
            weeks={weeks}
            registrationRequests={registrationRequests}
            onMarkNotificationRead={handleMarkNotificationRead}
            onSaveParticipant={handleSaveParticipant}
            onDeleteParticipant={handleMoveParticipantToTrash}
            onRestoreParticipant={handleRestoreParticipant}
            onPermanentDeleteParticipant={handlePermanentDeleteTrashedParticipant}
            onDeduplicateParticipants={handleDeduplicateParticipants}
            onApproveRegistration={handleApproveRegistration}
            onSelectWeekAndOpenWorkbook={(idx) => {
              handleSelectWeekIndex(idx);
              setActiveTab('apostila');
            }}
            onSyncOfficialRoster={() => handleSyncOfficialRoster(false)}
            circuitVisits={circuitVisits}
            onSaveCircuitVisit={handleSaveCircuitVisit}
            onDeleteCircuitVisit={handleDeleteCircuitVisit}
            onOpenPortalSelector={() => setShowPortalSelector(true)}
            onRequestElderAccess={handleRequestElderAccess}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation (< lg, 64px height) */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 items-center"
      >
        {(
          [
            { id: 'inicio', label: 'Início', icon: Home },
            { id: 'apostila', label: 'Apostila', icon: BookOpen },
            { id: 'escala', label: 'Escala', icon: ClipboardList },
            {
              id: 'relatorios',
              label:
                isElder && unconfirmedServiceReports.length > 0
                  ? `Relatórios (${unconfirmedServiceReports.length})`
                  : 'Relatórios',
              icon: FileSpreadsheet,
            },
            { id: 'oradores', label: 'Oradores', icon: Users },
            {
              id: 'mais',
              label: unreadCount > 0 ? `Mais (${unreadCount})` : 'Mais',
              icon: Menu,
            },
          ] as { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-[#0e6ba8] dark:text-[#58b4ec]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium shadow-xl whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      <PortalSelectorModal
        isOpen={showPortalSelector}
        mode="authenticated"
        onClose={dismissPortalSelector}
        onSelectApostila={() => {
          dismissPortalSelector();
          setActiveTab('inicio');
        }}
        onSelectRelatoriosApp={() => {
          dismissPortalSelector();
          setActiveTab('relatorios');
        }}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

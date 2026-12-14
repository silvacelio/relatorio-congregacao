export type UserRole = 'anciao' | 'servo_ministerial' | 'estudante' | 'publicador';
export type ParticipantCategory = 'anciao' | 'servo_ministerial' | 'estudante';
export type FontScale = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';
export type PublishStatus = 'rascunho' | 'publicada';
export type AppTab = 'inicio' | 'apostila' | 'escala' | 'relatorios' | 'oradores' | 'mais';

export interface ServiceReport {
  id: string;
  uid?: string;
  publisherName: string;
  month: string; // e.g. "2026-11"
  participated: boolean;
  hours: number;
  creditHours?: number;
  bibleStudies: number;
  isAuxiliaryPioneer: boolean;
  observations: string;
  status: 'unico' | 'duplicado';
  secretaryReceived?: boolean;
  receivedByName?: string;
  receivedAt?: unknown;
  createdAt?: unknown;
}

export interface MeetingAttendance {
  monthKey: string; // e.g. "2026-12"
  midweekWeeks: number[];
  midweekMeetings: number;
  midweekTotal: number;
  weekendWeeks: number[];
  weekendMeetings: number;
  weekendTotal: number;
  notes: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupVisit {
  id: string;
  groupNumber: number; // 1..5
  groupName: string;
  visitDate: string; // YYYY-MM-DD
  status: 'agendada' | 'realizada';
  overseerName: string;
  notes: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FieldServiceGroup {
  groupId: string; // e.g. "grupo-1".."grupo-5"
  groupNumber: number; // 1..5
  name: string;
  overseerName: string;
  assistantName: string;
  memberKeys: string[];
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpeakerAssignment {
  id: string;
  date: string;
  month: string;
  congregation: string;
  speakerName: string;
  themeNumber: number;
  themeText: string;
  invitedCongregation: string;
  updatedBy: string;
  createdAt?: unknown;
}

export interface PublicTalkTheme {
  number: number;
  title: string;
}


export type AllowedPartKey =
  | 'presidente'
  | 'oracao'
  | 'tesouros'
  | 'joias'
  | 'leitura'
  | 'ministerio'
  | 'vida_crista'
  | 'estudo_dirigente'
  | 'estudo_leitor';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  participantId?: string;
  fontScale: FontScale;
  theme: ThemeMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserNote {
  id: string;
  uid: string;
  weekId: string;
  partKey: string;
  partTitle: string;
  content: string;
  scriptures?: string;
  updatedAt?: unknown;
}

export interface UserNotification {
  id: string;
  uid: string;
  title: string;
  message: string;
  weekId: string;
  partTitle?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Participant {
  id: string;
  name: string;
  category: ParticipantCategory;
  active: boolean;
  allowedParts: AllowedPartKey[];
  isRegularPioneer?: boolean;
  linkedUserId?: string;
  lastAssignedAt?: string;
  lastAssignedPart?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParticipantS21Metadata {
  birthDate?: string;
  baptismDate?: string;
  gender?: '' | 'M' | 'F';
  hope?: '' | 'outras_ovelhas' | 'ungido';
  isSpecialPioneer?: boolean;
  isFieldMissionary?: boolean;
}

export interface ParticipantPrivateInfo extends ParticipantS21Metadata {
  phone?: string;
  notes?: string;
  updatedAt?: unknown;
}

export interface TrashedParticipant {
  id: string;
  originalParticipantId: string;
  name: string;
  category: ParticipantCategory;
  active: boolean;
  allowedParts: AllowedPartKey[];
  isRegularPioneer?: boolean;
  linkedUserId?: string;
  lastAssignedAt?: string;
  lastAssignedPart?: string;
  previousGroupNumber?: number;
  previousGroupName?: string;
  phoneSnapshot?: string;
  deleteReason: string;
  deletedBy: string;
  deletedByName: string;
  deletedAtIso: string;
  deletedAt?: unknown;
}

export interface PermanentDeleteCheckResult {
  blocked: boolean;
  deleted: boolean;
  reasons: Array<{
    label: string;
    detail: string;
  }>;
}

export interface WorkbookPart {
  id: string;
  number: string;
  title: string;
  minutes: number;
  reference: string;
  notesPrompt?: string;
}

export interface WeekWorkbook {
  weekId: string;
  weekLabel: string;
  startDate: string;
  bibleReading: string;
  openingSong: string;
  transitionSong: string;
  closingSong: string;
  status: PublishStatus;
  treasuresParts: WorkbookPart[];
  ministryParts: WorkbookPart[];
  christianLifeParts: WorkbookPart[];
  cbsPublication: string;
  cbsLesson: string;
  cbsParagraphs: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SimplePartAssignment {
  partId: string;
  partTitle: string;
  participantId: string;
  participantName: string;
}

export interface MinistryPartAssignment {
  partId: string;
  partTitle: string;
  studentId: string;
  studentName: string;
  assistantId: string;
  assistantName: string;
  room: 'Principal' | 'Sala B';
}

export interface SundayMeetingSchedule {
  date: string;
  chairman: string;
  openingPrayer: string;
  speaker: string;
  talkTheme: string;
  watchtowerConductor: string;
  watchtowerReader: string;
  attendants: string;
  micHandlers: string;
  videoOperator: string;
  audioOperator: string;
  zoomAttendant: string;
  closingPrayer: string;
}

export interface WeekSchedule {
  weekId: string;
  weekLabel: string;
  status: PublishStatus;
  chairmanId: string;
  chairmanName: string;
  openingPrayerId: string;
  openingPrayerName: string;
  closingPrayerId: string;
  closingPrayerName: string;
  treasuresAssignments: SimplePartAssignment[];
  ministryAssignments: MinistryPartAssignment[];
  christianLifeAssignments: SimplePartAssignment[];
  cbsConductorId: string;
  cbsConductorName: string;
  cbsReaderId: string;
  cbsReaderName: string;
  thursdayDate?: string;
  salaBNote?: string;
  sundayMeeting?: SundayMeetingSchedule;
  publishedAt?: unknown;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssignmentHistoryItem {
  id: string;
  participantId: string;
  participantName: string;
  participantCategory: ParticipantCategory;
  weekId: string;
  weekLabel: string;
  meetingDate: string;
  section: 'presidencia' | 'tesouros' | 'ministerio' | 'vida_crista';
  partTitle: string;
  roleInPart: 'titular' | 'ajudante' | 'presidente' | 'oracao' | 'dirigente' | 'leitor';
  room: 'Principal' | 'Sala B';
  createdAt?: unknown;
}

export interface RegistrationRequest {
  uid: string;
  displayName: string;
  requestedParticipantId?: string;
  requestedCategory: UserRole;
  status: 'pendente' | 'aprovado';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CircuitVisitReport {
  visitId: string;
  visitDate: string;
  periodLabel: string;
  circuitOverseerName: string;
  congregationName: string;
  generalNotes: string;
  midweekAttendance?: number;
  weekendAttendance?: number;
  avgPublishers?: number;
  avgRegularPioneers?: number;
  avgAuxiliaryPioneers?: number;
  totalPublishers?: number;
  totalRegularPioneers?: number;
  totalAuxiliaryPioneers?: number;
  positivePoints: string;
  suggestionsReceived: string;
  followUpsNeeded: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}


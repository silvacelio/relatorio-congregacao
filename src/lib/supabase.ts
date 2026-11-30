import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import {
  ActivityReport,
  AuxiliaryPioneerOption,
  BackupDataPayload,
  GroupVisit,
  GroupVisitStatus,
  MeetingAttendance,
  PendingSelfReport,
  PendingSelfReportStatus,
  PortalSettings,
  PrivilegeType,
  PublicPublisherSummary,
  Publisher,
  PublisherGender,
  PublisherHope,
  ServiceGroup,
  ServiceOverseerSettings,
  SpecialRoleType,
  UserProfile,
  UserRole,
} from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseUrl.trim() && supabaseAnonKey && supabaseAnonKey.trim(),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!.trim(), supabaseAnonKey!.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export const DEFAULT_PORTAL_SETTINGS: PortalSettings = {
  id: 'default',
  accessCode: 'PortalJDR26',
  recoveryCode: 'CelioJDR2026',
};

export const DEFAULT_SERVICE_GROUPS: ServiceGroup[] = [
  { id: 'grp-salao-1', name: 'Salão do Reino 1', overseerName: '', overseerWhatsapp: '', notes: '', sortOrder: 1 },
  { id: 'grp-salao-2', name: 'Salão do Reino 2', overseerName: '', overseerWhatsapp: '', notes: '', sortOrder: 2 },
  { id: 'grp-jose-dos-reis', name: 'José dos Reis', overseerName: '', overseerWhatsapp: '', notes: '', sortOrder: 3 },
  { id: 'grp-fernao-cardim', name: 'Fernão Cardim', overseerName: '', overseerWhatsapp: '', notes: '', sortOrder: 4 },
  { id: 'grp-mario-carpenter', name: 'Mário Carpenter', overseerName: '', overseerWhatsapp: '', notes: '', sortOrder: 5 },
];

export const DEFAULT_SERVICE_OVERSEER: ServiceOverseerSettings = {
  id: 'default',
  supervisorName: 'Aílton Brandão',
  supervisorWhatsapp: '',
  cycleLabel: 'Ciclo Atual',
  cycleStartDate: `${new Date().toISOString().slice(0, 7)}-01`,
};

// ==========================================
// AUTENTICAÇÃO E PERFIS DE ACESSO
// ==========================================

export async function authSignInPortal(
  email: string,
  pass: string,
  accessCode: string,
): Promise<{ user: User; profile: UserProfile }> {
  if (!supabase) {
    throw new Error('Supabase não configurado neste ambiente.');
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanPass = pass.trim();
  const cleanCode = accessCode.trim();

  // 1. Autentica no Supabase Auth
  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: cleanPass,
  });

  if (authErr || !authData.user) {
    const msg = authErr?.message?.toLowerCase() || '';
    if (msg.includes('invalid login credentials') || msg.includes('invalid_grant')) {
      throw new Error('E-mail ou senha incorretos.');
    }
    throw new Error(authErr?.message || 'Falha ao autenticar.');
  }

  const user = authData.user;

  // 2. Valida o Código de Acesso Congregacional no Servidor (RPC)
  const { data: codeValid, error: codeErr } = await supabase.rpc('verify_portal_access_code', {
    input_code: cleanCode,
  });

  if (codeErr) {
    await supabase.auth.signOut();
    throw new Error(`Erro ao verificar código congregacional: ${codeErr.message}`);
  }

  if (!codeValid) {
    await supabase.auth.signOut();
    throw new Error('Código de Acesso Congregacional incorreto.');
  }

  // 3. Obtém o perfil do usuário em app_users
  const { data: profileRow, error: profileErr } = await supabase
    .from('app_users')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (profileErr) {
    await supabase.auth.signOut();
    throw new Error(`Erro ao carregar permissões: ${profileErr.message}`);
  }

  if (!profileRow || !profileRow.active) {
    await supabase.auth.signOut();
    throw new Error('Usuário sem perfil ativo configurado na congregação.');
  }

  const profile: UserProfile = {
    id: profileRow.id,
    email: profileRow.email,
    fullName: profileRow.full_name || user.email || 'Usuário',
    role: (profileRow.role as UserRole) || 'publicador',
    active: profileRow.active,
  };

  return { user, profile };
}

export async function authFetchCurrentProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('app_users')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name,
    role: data.role as UserRole,
    active: Boolean(data.active),
  };
}

export async function authSignOutPortal(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

// ==========================================
// DIRETÓRIO PÚBLICO (LINK DE AUTO-ENVIO)
// ==========================================

export async function dbFetchPublicPublishers(): Promise<PublicPublisherSummary[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('get_public_publisher_directory');
  if (error) {
    // Fallback temporário durante transição
    const fallback = await supabase
      .from('publishers')
      .select('id, name, privilege')
      .eq('active', true)
      .order('name');
    if (fallback.error) return [];
    return (fallback.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      privilege: (p.privilege as PrivilegeType) || 'Publicador',
    }));
  }
  return ((data ?? []) as { id: string; name: string; privilege: string }[]).map((r) => ({
    id: r.id,
    name: r.name,
    privilege: (r.privilege as PrivilegeType) || 'Publicador',
  }));
}

// ==========================================
// INTERFACES INTERNAS DB
// ==========================================

interface DbPublisherRow {
  id: string;
  name: string;
  group_name: string;
  group_id?: string | null;
  privilege: string;
  active: boolean;
  phone: string | null;
  birth_date?: string | null;
  baptism_date?: string | null;
  gender?: string | null;
  hope?: string | null;
  is_regular_pioneer?: boolean | null;
  special_role?: string | null;
  publisher_code?: string | null;
  status_flags?: string | null;
}

interface DbReportRow {
  id: string;
  month_key: string;
  timestamp: string;
  publisher_name: string;
  publisher_id: string | null;
  privilege_snapshot?: string | null;
  participated: boolean;
  hours: number | null;
  bible_studies: number | null;
  auxiliary_pioneer: string;
  notes: string;
}

interface DbPendingSelfReportRow {
  id: string;
  month_key: string;
  submitted_at: string;
  publisher_id: string | null;
  publisher_name: string;
  privilege_snapshot: string;
  participated: boolean;
  hours: number | null;
  bible_studies: number | null;
  auxiliary_pioneer: string;
  notes: string;
  status: string;
}

interface DbPortalSettingsRow {
  id: string;
  access_code: string;
  recovery_code: string;
  updated_at?: string;
}

interface DbServiceGroupRow {
  id: string;
  name: string;
  overseer_name: string;
  overseer_whatsapp: string;
  notes: string;
  sort_order: number;
}

interface DbServiceOverseerRow {
  id: string;
  supervisor_name: string;
  supervisor_whatsapp: string;
  cycle_label: string;
  cycle_start_date: string | null;
}

interface DbGroupVisitRow {
  id: string;
  group_id: string;
  group_name_snapshot: string;
  visit_date: string;
  visitor_name: string;
  notes: string;
  status: string;
}

interface DbMeetingAttendanceRow {
  id: string;
  month_key: string;
  midweek_weeks: unknown;
  weekend_weeks: unknown;
  notes: string;
}

function normalizeWeeks(raw: unknown): (number | null)[] {
  const arr = Array.isArray(raw) ? raw : [];
  return [0, 1, 2, 3, 4].map((idx) => {
    const val = arr[idx];
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
  });
}

function mapPublisherFromDb(row: DbPublisherRow): Publisher {
  const gender =
    row.gender === 'Masculino' || row.gender === 'Feminino'
      ? (row.gender as PublisherGender)
      : undefined;
  const hope =
    row.hope === 'Outras Ovelhas' || row.hope === 'Ungido'
      ? (row.hope as PublisherHope)
      : undefined;
  const specialRole =
    row.special_role === 'Pioneiro especial' || row.special_role === 'Missionário em campo'
      ? (row.special_role as SpecialRoleType)
      : undefined;

  return {
    id: row.id,
    name: row.name,
    group: row.group_name || 'Congregação',
    groupId: row.group_id ?? undefined,
    privilege: (row.privilege as PrivilegeType) || 'Publicador',
    active: row.active,
    phone: row.phone ?? undefined,
    birthDate: row.birth_date ?? undefined,
    baptismDate: row.baptism_date ?? undefined,
    gender,
    hope,
    isRegularPioneer: Boolean(row.is_regular_pioneer),
    specialRole,
    publisherCode: row.publisher_code ?? undefined,
    statusFlags: row.status_flags ?? undefined,
  };
}

function mapPublisherToDb(pub: Publisher, includeExtended = true): DbPublisherRow {
  const row: DbPublisherRow = {
    id: pub.id,
    name: pub.name,
    group_name: pub.group || 'Congregação',
    privilege: pub.privilege || 'Publicador',
    active: pub.active,
    phone: pub.phone ?? null,
  };

  if (includeExtended) {
    row.group_id = pub.groupId ?? null;
    row.birth_date = pub.birthDate ?? null;
    row.baptism_date = pub.baptismDate ?? null;
    row.gender = pub.gender ?? null;
    row.hope = pub.hope ?? null;
    row.is_regular_pioneer = Boolean(pub.isRegularPioneer || pub.privilege === 'Pioneiro Regular');
    row.special_role = pub.specialRole ?? 'Nenhum';
    row.publisher_code = pub.publisherCode ?? null;
    row.status_flags = pub.statusFlags ?? null;
  }

  return row;
}

function mapReportFromDb(row: DbReportRow): ActivityReport {
  return {
    id: row.id,
    monthKey: row.month_key,
    timestamp: row.timestamp,
    publisherName: row.publisher_name,
    publisherId: row.publisher_id ?? undefined,
    privilegeSnapshot: (row.privilege_snapshot as PrivilegeType | undefined) || undefined,
    participated: row.participated,
    hours: row.hours,
    bibleStudies: row.bible_studies,
    auxiliaryPioneer: (row.auxiliary_pioneer as AuxiliaryPioneerOption) || 'Não',
    notes: row.notes || '',
  };
}

function mapReportToDb(report: ActivityReport, includeSnapshot = true): DbReportRow {
  const base: DbReportRow = {
    id: report.id,
    month_key: report.monthKey,
    timestamp: report.timestamp,
    publisher_name: report.publisherName,
    publisher_id: report.publisherId ?? null,
    participated: report.participated,
    hours: report.hours,
    bible_studies: report.bibleStudies,
    auxiliary_pioneer: report.auxiliaryPioneer || 'Não',
    notes: report.notes || '',
  };

  if (includeSnapshot) {
    base.privilege_snapshot = report.privilegeSnapshot ?? null;
  }

  return base;
}

function mapPendingSelfReportFromDb(row: DbPendingSelfReportRow): PendingSelfReport {
  const status: PendingSelfReportStatus =
    row.status === 'confirmado' || row.status === 'recusado' ? row.status : 'pendente';

  return {
    id: row.id,
    monthKey: row.month_key,
    submittedAt: row.submitted_at,
    publisherId: row.publisher_id ?? undefined,
    publisherName: row.publisher_name,
    privilegeSnapshot: (row.privilege_snapshot as PrivilegeType) || 'Publicador',
    participated: row.participated,
    hours: row.hours,
    bibleStudies: row.bible_studies,
    auxiliaryPioneer: (row.auxiliary_pioneer as AuxiliaryPioneerOption) || 'Não',
    notes: row.notes || '',
    status,
  };
}

function mapPendingSelfReportToDb(item: PendingSelfReport): DbPendingSelfReportRow {
  return {
    id: item.id,
    month_key: item.monthKey,
    submitted_at: item.submittedAt,
    publisher_id: item.publisherId ?? null,
    publisher_name: item.publisherName,
    privilege_snapshot: item.privilegeSnapshot,
    participated: item.participated,
    hours: item.hours,
    bible_studies: item.bibleStudies,
    auxiliary_pioneer: item.auxiliaryPioneer,
    notes: item.notes || '',
    status: item.status,
  };
}

function mapServiceGroupFromDb(row: DbServiceGroupRow): ServiceGroup {
  return {
    id: row.id,
    name: row.name,
    overseerName: row.overseer_name || '',
    overseerWhatsapp: row.overseer_whatsapp || '',
    notes: row.notes || '',
    sortOrder: Number(row.sort_order) || 0,
  };
}

function mapServiceGroupToDb(group: ServiceGroup): DbServiceGroupRow {
  return {
    id: group.id,
    name: group.name,
    overseer_name: group.overseerName || '',
    overseer_whatsapp: group.overseerWhatsapp || '',
    notes: group.notes || '',
    sort_order: group.sortOrder,
  };
}

function mapGroupVisitFromDb(row: DbGroupVisitRow): GroupVisit {
  return {
    id: row.id,
    groupId: row.group_id,
    groupNameSnapshot: row.group_name_snapshot || '',
    visitDate: row.visit_date,
    visitorName: row.visitor_name || '',
    notes: row.notes || '',
    status: row.status === 'realizada' ? 'realizada' : 'agendada',
  };
}

function mapGroupVisitToDb(visit: GroupVisit): DbGroupVisitRow {
  return {
    id: visit.id,
    group_id: visit.groupId,
    group_name_snapshot: visit.groupNameSnapshot || '',
    visit_date: visit.visitDate,
    visitor_name: visit.visitorName || '',
    notes: visit.notes || '',
    status: visit.status,
  };
}

function mapAttendanceFromDb(row: DbMeetingAttendanceRow): MeetingAttendance {
  return {
    id: row.id,
    monthKey: row.month_key,
    midweekWeeks: normalizeWeeks(row.midweek_weeks),
    weekendWeeks: normalizeWeeks(row.weekend_weeks),
    notes: row.notes || '',
  };
}

function mapAttendanceToDb(item: MeetingAttendance): Record<string, unknown> {
  return {
    id: item.monthKey,
    month_key: item.monthKey,
    midweek_weeks: item.midweekWeeks,
    weekend_weeks: item.weekendWeeks,
    notes: item.notes || '',
  };
}

// ==========================================
// CONSULTAS PRINCIPAIS
// ==========================================

export async function dbFetchAll(): Promise<{
  publishers: Publisher[];
  reports: ActivityReport[];
}> {
  if (!supabase) {
    return { publishers: [], reports: [] };
  }

  const [pubRes, repRes] = await Promise.all([
    supabase.from('publishers').select('*').order('name', { ascending: true }),
    supabase.from('activity_reports').select('*').order('timestamp', { ascending: false }),
  ]);

  if (pubRes.error) throw pubRes.error;
  if (repRes.error) throw repRes.error;

  return {
    publishers: ((pubRes.data ?? []) as DbPublisherRow[]).map(mapPublisherFromDb),
    reports: ((repRes.data ?? []) as DbReportRow[]).map(mapReportFromDb),
  };
}

export async function dbFetchPortalSettings(): Promise<PortalSettings> {
  if (!supabase) {
    return DEFAULT_PORTAL_SETTINGS;
  }

  const { data, error } = await supabase
    .from('portal_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_PORTAL_SETTINGS;
  }

  const row = data as DbPortalSettingsRow;
  return {
    id: row.id,
    accessCode: row.access_code || DEFAULT_PORTAL_SETTINGS.accessCode,
    recoveryCode: row.recovery_code || DEFAULT_PORTAL_SETTINGS.recoveryCode,
    updatedAt: row.updated_at,
  };
}

export async function dbSavePortalSettings(settings: PortalSettings): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('portal_settings').upsert(
    {
      id: settings.id || 'default',
      access_code: settings.accessCode,
      recovery_code: settings.recoveryCode,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );

  if (error) throw error;
}

export async function dbUpsertPublishers(items: Publisher[]): Promise<void> {
  if (!supabase || items.length === 0) return;
  const { error } = await supabase
    .from('publishers')
    .upsert(items.map((p) => mapPublisherToDb(p, true)), { onConflict: 'id' });

  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (
      msg.includes('group_id') ||
      msg.includes('birth_date') ||
      error.code === '42703' ||
      error.code === 'PGRST204'
    ) {
      const retry = await supabase
        .from('publishers')
        .upsert(items.map((p) => mapPublisherToDb(p, false)), { onConflict: 'id' });
      if (retry.error) throw retry.error;
      return;
    }
    throw error;
  }
}

export async function dbDeletePublisher(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('publishers').delete().eq('id', id);
  if (error) throw error;
}

export async function dbClearPublishers(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('publishers').delete().neq('id', '');
  if (error) throw error;
}

export async function dbUpsertReports(items: ActivityReport[]): Promise<void> {
  if (!supabase || items.length === 0) return;
  const { error } = await supabase
    .from('activity_reports')
    .upsert(items.map((r) => mapReportToDb(r, true)), { onConflict: 'id' });

  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (msg.includes('privilege_snapshot') || error.code === '42703' || error.code === 'PGRST204') {
      const retry = await supabase
        .from('activity_reports')
        .upsert(items.map((r) => mapReportToDb(r, false)), { onConflict: 'id' });
      if (retry.error) throw retry.error;
      return;
    }
    throw error;
  }
}

export async function dbDeleteReport(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('activity_reports').delete().eq('id', id);
  if (error) throw error;
}

export async function dbFetchPendingSelfReports(): Promise<PendingSelfReport[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('pending_self_reports')
    .select('*')
    .order('submitted_at', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as DbPendingSelfReportRow[]).map(mapPendingSelfReportFromDb);
}

export async function dbUpsertPendingSelfReport(item: PendingSelfReport): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('pending_self_reports')
    .upsert(mapPendingSelfReportToDb(item), { onConflict: 'id' });

  if (error) throw error;
}

export async function dbDeletePendingSelfReport(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('pending_self_reports').delete().eq('id', id);
  if (error) throw error;
}

export async function dbFetchServiceGroups(): Promise<ServiceGroup[]> {
  if (!supabase) return DEFAULT_SERVICE_GROUPS;
  const { data, error } = await supabase
    .from('service_groups')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as DbServiceGroupRow[]).map(mapServiceGroupFromDb);
}

export async function dbUpsertServiceGroup(group: ServiceGroup): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('service_groups')
    .upsert(
      { ...mapServiceGroupToDb(group), updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
  if (error) throw error;
}

export async function dbDeleteServiceGroup(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('service_groups').delete().eq('id', id);
  if (error) throw error;
}

export async function dbFetchServiceOverseer(): Promise<ServiceOverseerSettings> {
  if (!supabase) return DEFAULT_SERVICE_OVERSEER;
  const { data, error } = await supabase
    .from('service_overseer_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (error) throw error;
  if (!data) return DEFAULT_SERVICE_OVERSEER;

  const row = data as DbServiceOverseerRow;
  return {
    id: row.id,
    supervisorName: row.supervisor_name ?? '',
    supervisorWhatsapp: row.supervisor_whatsapp ?? '',
    cycleLabel: row.cycle_label || 'Ciclo Atual',
    cycleStartDate: row.cycle_start_date || DEFAULT_SERVICE_OVERSEER.cycleStartDate,
  };
}

export async function dbSaveServiceOverseer(settings: ServiceOverseerSettings): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('service_overseer_settings').upsert(
    {
      id: settings.id || 'default',
      supervisor_name: settings.supervisorName || '',
      supervisor_whatsapp: settings.supervisorWhatsapp || '',
      cycle_label: settings.cycleLabel || 'Ciclo Atual',
      cycle_start_date: settings.cycleStartDate || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );

  if (error) throw error;
}

export async function dbFetchGroupVisits(): Promise<GroupVisit[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('group_visits')
    .select('*')
    .order('visit_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as DbGroupVisitRow[]).map(mapGroupVisitFromDb);
}

export async function dbUpsertGroupVisit(visit: GroupVisit): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('group_visits')
    .upsert(mapGroupVisitToDb(visit), { onConflict: 'id' });

  if (error) throw error;
}

export async function dbDeleteGroupVisit(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('group_visits').delete().eq('id', id);
  if (error) throw error;
}

export async function dbFetchMeetingAttendance(): Promise<MeetingAttendance[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('meeting_attendance')
    .select('*')
    .order('month_key', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as DbMeetingAttendanceRow[]).map(mapAttendanceFromDb);
}

export async function dbUpsertMeetingAttendance(item: MeetingAttendance): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('meeting_attendance')
    .upsert(
      { ...mapAttendanceToDb(item), updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    );
  if (error) throw error;
}

export async function dbDeleteMeetingAttendance(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('meeting_attendance').delete().eq('id', id);
  if (error) throw error;
}

// ==========================================
// BACKUP COMPLETO E RESTAURAÇÃO (JSON)
// ==========================================

export async function dbExportFullBackup(userEmail: string): Promise<BackupDataPayload> {
  const [publishers, reports, pendingReports, serviceGroups, overseerSettings, groupVisits, attendanceRecords] =
    await Promise.all([
      dbFetchAll().then((d) => d.publishers),
      dbFetchAll().then((d) => d.reports),
      dbFetchPendingSelfReports(),
      dbFetchServiceGroups(),
      dbFetchServiceOverseer(),
      dbFetchGroupVisits(),
      dbFetchMeetingAttendance(),
    ]);

  return {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    exportedBy: userEmail,
    publishers,
    reports,
    pendingReports,
    serviceGroups,
    overseerSettings,
    groupVisits,
    attendanceRecords,
  };
}

export async function dbRestoreFullBackup(payload: BackupDataPayload): Promise<void> {
  if (!supabase) return;
  if (payload.publishers && payload.publishers.length > 0) {
    await dbUpsertPublishers(payload.publishers);
  }
  if (payload.reports && payload.reports.length > 0) {
    await dbUpsertReports(payload.reports);
  }
  if (payload.serviceGroups && payload.serviceGroups.length > 0) {
    await Promise.all(payload.serviceGroups.map((g) => dbUpsertServiceGroup(g)));
  }
  if (payload.overseerSettings) {
    await dbSaveServiceOverseer(payload.overseerSettings);
  }
  if (payload.groupVisits && payload.groupVisits.length > 0) {
    await Promise.all(payload.groupVisits.map((v) => dbUpsertGroupVisit(v)));
  }
  if (payload.attendanceRecords && payload.attendanceRecords.length > 0) {
    await Promise.all(payload.attendanceRecords.map((a) => dbUpsertMeetingAttendance(a)));
  }
}

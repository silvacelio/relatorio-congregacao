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
    fullName: data.full_name || 'Usuário',
    role: (data.role as UserRole) || 'secretario',
    active: data.active ?? true,
  };
}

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

  return {
    user,
    profile: {
      id: profileRow.id,
      email: profileRow.email,
      fullName: profileRow.full_name || 'Usuário',
      role: (profileRow.role as UserRole) || 'secretario',
      active: profileRow.active ?? true,
    },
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
      .select('id, name, privilege, special_role')
      .eq('active', true)
      .order('name');
    if (fallback.error) return [];
    return (fallback.data ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      privilege: (p.privilege as PrivilegeType) || 'Publicador',
      specialRole: (p.special_role as SpecialRoleType) || 'Nenhum',
    }));
  }
  return ((data ?? []) as { id: string; name: string; privilege: string; special_role?: string }[]).map((r) => ({
    id: r.id,
    name: r.name,
    privilege: (r.privilege as PrivilegeType) || 'Publicador',
    specialRole: (r.special_role as SpecialRoleType) || 'Nenhum',
  }));
}

// ==========================================
// INTERFACES INTERNAS DB
// ==========================================

interface DbPublisherRow {
  id: string;
  name: string;
  group_name: string;
  group_id?: string;
  privilege: string;
  active: boolean;
  phone?: string;
  birth_date?: string;
  baptism_date?: string;
  gender?: string;
  hope?: string;
  is_regular_pioneer?: boolean;
  special_role?: string;
  publisher_code?: string;
  status_flags?: string;
}

interface DbActivityReportRow {
  id: string;
  month_key: string;
  timestamp: string;
  publisher_name: string;
  publisher_id?: string;
  privilege_snapshot?: string;
  participated: boolean;
  hours?: number;
  bible_studies?: number;
  auxiliary_pioneer?: string;
  notes?: string;
}

interface DbPendingSelfReportRow {
  id: string;
  month_key: string;
  submitted_at: string;
  publisher_id?: string;
  publisher_name: string;
  privilege_snapshot: string;
  participated: boolean;
  hours?: number;
  bible_studies?: number;
  auxiliary_pioneer?: string;
  notes?: string;
  status: string;
}

interface DbServiceGroupRow {
  id: string;
  name: string;
  overseer_name?: string;
  overseer_whatsapp?: string;
  notes?: string;
  sort_order?: number;
}

interface DbServiceOverseerRow {
  id: string;
  supervisor_name?: string;
  supervisor_whatsapp?: string;
  cycle_label?: string;
  cycle_start_date?: string;
}

interface DbGroupVisitRow {
  id: string;
  group_id: string;
  group_name_snapshot: string;
  visit_date: string;
  visitor_name: string;
  notes?: string;
  status: string;
}

interface DbMeetingAttendanceRow {
  id: string;
  month_key: string;
  midweek_weeks: (number | null)[];
  weekend_weeks: (number | null)[];
  notes?: string;
}

function mapPublisherFromDb(row: DbPublisherRow): Publisher {
  return {
    id: row.id,
    name: row.name,
    group: row.group_name || 'Sem Grupo',
    groupId: row.group_id,
    privilege: (row.privilege as PrivilegeType) || 'Publicador',
    active: row.active ?? true,
    phone: row.phone,
    birthDate: row.birth_date,
    baptismDate: row.baptism_date,
    gender: (row.gender as PublisherGender) || 'Masculino',
    hope: (row.hope as PublisherHope) || 'Outras Ovelhas',
    isRegularPioneer: row.is_regular_pioneer ?? false,
    specialRole: (row.special_role as SpecialRoleType) || 'Nenhum',
    publisherCode: row.publisher_code,
    statusFlags: row.status_flags,
  };
}

function mapPublisherToDb(pub: Publisher, includeExtended = true): any {
  const base: any = {
    id: pub.id,
    name: pub.name,
    group_name: pub.group || 'Sem Grupo',
    group_id: pub.groupId || null,
    privilege: pub.privilege || 'Publicador',
    active: pub.active ?? true,
    phone: pub.phone || null,
  };
  if (includeExtended) {
    base.birth_date = pub.birthDate || null;
    base.baptism_date = pub.baptismDate || null;
    base.gender = pub.gender || 'Masculino';
    base.hope = pub.hope || 'Outras Ovelhas';
    base.is_regular_pioneer = pub.isRegularPioneer ?? false;
    base.special_role = pub.specialRole || 'Nenhum';
    base.publisher_code = pub.publisherCode || null;
    base.status_flags = pub.statusFlags || null;
  }
  return base;
}

function mapReportFromDb(row: DbActivityReportRow): ActivityReport {
  return {
    id: row.id,
    monthKey: row.month_key,
    timestamp: row.timestamp || new Date().toISOString(),
    publisherName: row.publisher_name,
    publisherId: row.publisher_id,
    privilegeSnapshot: (row.privilege_snapshot as PrivilegeType) || 'Publicador',
    participated: row.participated ?? true,
    hours: row.hours !== null && row.hours !== undefined ? Number(row.hours) : null,
    bibleStudies:
      row.bible_studies !== null && row.bible_studies !== undefined
        ? Number(row.bible_studies)
        : null,
    auxiliaryPioneer: (row.auxiliary_pioneer as AuxiliaryPioneerOption) || 'Não',
    notes: row.notes || '',
  };
}

function mapReportToDb(r: ActivityReport, includeSnapshot = true): any {
  const base: any = {
    id: r.id,
    month_key: r.monthKey,
    timestamp: r.timestamp,
    publisher_name: r.publisherName,
    publisher_id: r.publisherId || null,
    participated: r.participated ?? true,
    hours: r.hours !== null && r.hours !== undefined ? r.hours : null,
    bible_studies: r.bible_studies !== null && r.bible_studies !== undefined ? r.bible_studies : null,
    auxiliary_pioneer: r.auxiliaryPioneer || 'Não',
    notes: r.notes || null,
  };
  if (includeSnapshot) {
    base.privilege_snapshot = r.privilegeSnapshot || 'Publicador';
  }
  return base;
}

function mapPendingSelfReportFromDb(row: DbPendingSelfReportRow): PendingSelfReport {
  return {
    id: row.id,
    monthKey: row.month_key,
    submittedAt: row.submitted_at || new Date().toISOString(),
    publisherId: row.publisher_id,
    publisherName: row.publisher_name,
    privilegeSnapshot: (row.privilege_snapshot as PrivilegeType) || 'Publicador',
    participated: row.participated ?? true,
    hours: row.hours !== null && row.hours !== undefined ? Number(row.hours) : null,
    bibleStudies:
      row.bible_studies !== null && row.bible_studies !== undefined
        ? Number(row.bible_studies)
        : null,
    auxiliaryPioneer: (row.auxiliary_pioneer as AuxiliaryPioneerOption) || 'Não',
    notes: row.notes || '',
    status: (row.status as PendingSelfReportStatus) || 'pendente',
  };
}

function mapPendingSelfReportToDb(item: PendingSelfReport): any {
  return {
    id: item.id,
    month_key: item.monthKey,
    submitted_at: item.submittedAt,
    publisher_id: item.publisherId || null,
    publisher_name: item.publisherName,
    privilege_snapshot: item.privilegeSnapshot || 'Publicador',
    participated: item.participated ?? true,
    hours: item.hours !== null && item.hours !== undefined ? item.hours : null,
    bible_studies: item.bibleStudies !== null && item.bibleStudies !== undefined ? item.bibleStudies : null,
    auxiliary_pioneer: item.auxiliaryPioneer || 'Não',
    notes: item.notes || null,
    status: item.status || 'pendente',
  };
}

function mapServiceGroupFromDb(row: DbServiceGroupRow): ServiceGroup {
  return {
    id: row.id,
    name: row.name,
    overseerName: row.overseer_name || '',
    overseerWhatsapp: row.overseer_whatsapp || '',
    notes: row.notes || '',
    sortOrder: row.sort_order ?? 0,
  };
}

function mapServiceGroupToDb(group: ServiceGroup): any {
  return {
    id: group.id,
    name: group.name,
    overseer_name: group.overseerName || null,
    overseer_whatsapp: group.overseerWhatsapp || null,
    notes: group.notes || null,
    sort_order: group.sortOrder ?? 0,
  };
}

function mapGroupVisitFromDb(row: DbGroupVisitRow): GroupVisit {
  return {
    id: row.id,
    groupId: row.group_id,
    groupNameSnapshot: row.group_name_snapshot,
    visitDate: row.visit_date,
    visitorName: row.visitor_name,
    notes: row.notes || '',
    status: (row.status as GroupVisitStatus) || 'realizada',
  };
}

function mapGroupVisitToDb(visit: GroupVisit): any {
  return {
    id: visit.id,
    group_id: visit.groupId,
    group_name_snapshot: visit.groupNameSnapshot,
    visit_date: visit.visitDate,
    visitor_name: visit.visitorName,
    notes: visit.notes || null,
    status: visit.status || 'realizada',
    updated_at: new Date().toISOString(),
  };
}

function mapAttendanceFromDb(row: DbMeetingAttendanceRow): MeetingAttendance {
  return {
    id: row.id,
    monthKey: row.month_key,
    midweekWeeks: row.midweek_weeks || [null, null, null, null, null],
    weekendWeeks: row.weekend_weeks || [null, null, null, null, null],
    notes: row.notes || '',
  };
}

function mapAttendanceToDb(item: MeetingAttendance): any {
  return {
    id: item.id,
    month_key: item.monthKey,
    midweek_weeks: item.midweekWeeks || [null, null, null, null, null],
    weekend_weeks: item.weekendWeeks || [null, null, null, null, null],
    notes: item.notes || null,
  };
}

export async function dbFetchPortalSettings(): Promise<PortalSettings> {
  if (!supabase) return DEFAULT_PORTAL_SETTINGS;
  const { data, error } = await supabase
    .from('portal_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();
  if (error || !data) return DEFAULT_PORTAL_SETTINGS;
  return {
    id: data.id,
    accessCode: data.access_code || DEFAULT_PORTAL_SETTINGS.accessCode,
    recoveryCode: data.recovery_code || DEFAULT_PORTAL_SETTINGS.recoveryCode,
    updatedAt: data.updated_at,
  };
}

export async function dbSavePortalSettings(settings: PortalSettings): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('portal_settings').upsert(
    {
      id: 'default',
      access_code: settings.accessCode,
      recovery_code: settings.recoveryCode,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

export async function dbFetchAll(): Promise<{
  publishers: Publisher[];
  reports: ActivityReport[];
}> {
  if (!supabase) return { publishers: [], reports: [] };
  const [pubRes, repRes] = await Promise.all([
    supabase.from('publishers').select('*').order('name', { ascending: true }),
    supabase.from('activity_reports').select('*').order('timestamp', { ascending: false }),
  ]);
  if (pubRes.error) throw pubRes.error;
  if (repRes.error) throw repRes.error;

  const publishers = ((pubRes.data ?? []) as DbPublisherRow[]).map(mapPublisherFromDb);
  const reports = ((repRes.data ?? []) as DbActivityReportRow[]).map(mapReportFromDb);

  return { publishers, reports };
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
// BACKUP COMPLETO E RESTAURAÇÃO (JSON)// ==========================================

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

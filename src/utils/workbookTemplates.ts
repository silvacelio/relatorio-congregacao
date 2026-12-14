import {
  AllowedPartKey,
  MinistryPartAssignment,
  Participant,
  ParticipantCategory,
  SimplePartAssignment,
  SundayMeetingSchedule,
  UserRole,
  WeekSchedule,
  WeekWorkbook,
} from '../types';

function formatLocalIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMondayIso(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatLocalIsoDate(d);
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + days);
  return formatLocalIsoDate(d);
}

export function getNextAvailableWeekStartDate(
  existingWeekIds: string[],
  existingStartDates: string[],
  anchorStartDate?: string
): string {
  const existingSet = new Set([...existingWeekIds, ...existingStartDates]);
  const todayMonday = getMondayIso(new Date());
  const validDates = [...existingStartDates, ...(anchorStartDate ? [anchorStartDate] : [])]
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort((a, b) => b.localeCompare(a));

  if (validDates.length === 0) {
    return todayMonday;
  }

  let candidate = validDates[0];
  if (todayMonday > candidate && !existingSet.has(todayMonday)) {
    return todayMonday;
  }

  for (let attempt = 0; attempt < 104; attempt++) {
    candidate = addDaysIso(candidate, 7);
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  return candidate;
}

export function findCurrentWeekIndex(weeks: WeekWorkbook[]): number {
  if (weeks.length === 0) return 0;
  const todayMonday = getMondayIso(new Date());
  const exactIdx = weeks.findIndex(
    (w) => w.startDate === todayMonday || w.weekId === todayMonday
  );
  if (exactIdx >= 0) return exactIdx;

  // weeks is sorted newest-first (descending startDate).
  // Pick the earliest upcoming week >= todayMonday if any exist.
  let earliestUpcomingIdx = -1;
  for (let i = 0; i < weeks.length; i++) {
    if (weeks[i].startDate >= todayMonday) {
      earliestUpcomingIdx = i;
    }
  }
  if (earliestUpcomingIdx >= 0) return earliestUpcomingIdx;

  return 0;
}

export function getThursdayAndSundayIso(startDate: string): {
  thursday: string;
  sunday: string;
} {
  const parts = startDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) {
    return { thursday: startDate, sunday: startDate };
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = d.getDay(); // 0=Sun..6=Sat
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const thursday = addDaysIso(startDate, mondayOffset + 3);
  const sunday = addDaysIso(startDate, mondayOffset + 6);
  return { thursday, sunday };
}

export function formatDayMonthShort(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const shortMonths = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];
  const dd = String(parts[2]).padStart(2, '0');
  const m = shortMonths[parts[1] - 1] || String(parts[1]).padStart(2, '0');
  return `${dd}/${m}`;
}

export function formatMonthYearUpper(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '';
  const monthsUpper = [
    'JANEIRO',
    'FEVEREIRO',
    'MARÇO',
    'ABRIL',
    'MAIO',
    'JUNHO',
    'JULHO',
    'AGOSTO',
    'SETEMBRO',
    'OUTUBRO',
    'NOVEMBRO',
    'DEZEMBRO',
  ];
  return `${monthsUpper[parts[1] - 1] || ''} DE ${parts[0]}`;
}

export function createBlankSundayMeeting(startDate: string): SundayMeetingSchedule {
  const { sunday } = getThursdayAndSundayIso(startDate);
  return {
    date: sunday,
    chairman: '',
    openingPrayer: '',
    speaker: '',
    talkTheme: '',
    watchtowerConductor: '',
    watchtowerReader: '',
    attendants: '',
    micHandlers: '',
    videoOperator: '',
    audioOperator: '',
    zoomAttendant: '',
    closingPrayer: '',
  };
}

export const CATEGORY_LABELS: Record<ParticipantCategory, string> = {
  anciao: 'Ancião',
  servo_ministerial: 'Servo Ministerial',
  estudante: 'Publicador',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  anciao: 'Ancião',
  servo_ministerial: 'Servo Ministerial',
  estudante: 'Publicador',
  publicador: 'Publicador',
};

export const DEFAULT_FIELD_GROUP_NAMES: Record<number, string> = {
  1: 'Salão do Reino 1',
  2: 'Salão do Reino 2',
  3: 'José dos Reis',
  4: 'Fernão Cardim',
  5: 'Mário Carpenter',
};

export function resolveFieldGroupName(groupNumber: number, savedName?: string): string {
  const trimmed = savedName?.trim() || '';
  if (
    !trimmed ||
    trimmed === `Grupo ${groupNumber}` ||
    (groupNumber === 5 && trimmed.toLowerCase() === 'mario carpemther')
  ) {
    return DEFAULT_FIELD_GROUP_NAMES[groupNumber] || `Grupo ${groupNumber}`;
  }
  return trimmed;
}

export const ALLOWED_PART_LABELS: Record<AllowedPartKey, string> = {
  presidente: 'Presidente',
  oracao: 'Oração',
  tesouros: 'Tesouros (10 min)',
  joias: 'Joias Espirituais',
  leitura: 'Leitura da Bíblia',
  ministerio: 'Partes do Ministério',
  vida_crista: 'Nossa Vida Cristã',
  estudo_dirigente: 'Dirigente do Estudo',
  estudo_leitor: 'Leitor do Estudo',
};

export function createBlankWorkbook(
  startDate: string,
  weekLabel: string,
  updatedBy: string
): Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> {
  return {
    weekId: startDate,
    weekLabel: weekLabel.trim() || formatWeekLabelFromDate(startDate),
    startDate,
    bibleReading: '',
    openingSong: '',
    transitionSong: '',
    closingSong: '',
    status: 'rascunho',
    treasuresParts: [
      { id: 'tes-1', number: '1', title: 'Tesouros da Palavra de Deus', minutes: 10, reference: '' },
      { id: 'tes-2', number: '2', title: 'Joias Espirituais', minutes: 10, reference: '' },
      { id: 'tes-3', number: '3', title: 'Leitura da Bíblia', minutes: 4, reference: '' },
    ],
    ministryParts: [
      { id: 'min-4', number: '4', title: 'Primeira Conversa', minutes: 3, reference: '' },
      { id: 'min-5', number: '5', title: 'Revisita', minutes: 4, reference: '' },
      { id: 'min-6', number: '6', title: 'Curso Bíblico', minutes: 5, reference: '' },
    ],
    christianLifeParts: [
      { id: 'vid-7', number: '7', title: 'Nossa Vida Cristã', minutes: 15, reference: '' },
    ],
    cbsPublication: '',
    cbsLesson: '',
    cbsParagraphs: '',
    updatedBy,
  };
}

export function createBlankScheduleFromWorkbook(
  workbook: WeekWorkbook,
  updatedBy: string
): Omit<WeekSchedule, 'createdAt' | 'updatedAt'> {
  const treasuresAssignments: SimplePartAssignment[] = workbook.treasuresParts.map((part) => ({
    partId: part.id,
    partTitle: part.title || `Parte ${part.number}`,
    participantId: '',
    participantName: '',
  }));

  const ministryAssignments: MinistryPartAssignment[] = workbook.ministryParts.map((part) => ({
    partId: part.id,
    partTitle: part.title || `Parte ${part.number}`,
    studentId: '',
    studentName: '',
    assistantId: '',
    assistantName: '',
    room: 'Principal',
  }));

  const christianLifeAssignments: SimplePartAssignment[] = workbook.christianLifeParts.map((part) => ({
    partId: part.id,
    partTitle: part.title || `Parte ${part.number}`,
    participantId: '',
    participantName: '',
  }));

  const { thursday } = getThursdayAndSundayIso(workbook.startDate);

  return {
    weekId: workbook.weekId,
    weekLabel: workbook.weekLabel,
    status: 'rascunho',
    chairmanId: '',
    chairmanName: '',
    openingPrayerId: '',
    openingPrayerName: '',
    closingPrayerId: '',
    closingPrayerName: '',
    treasuresAssignments,
    ministryAssignments,
    christianLifeAssignments,
    cbsConductorId: '',
    cbsConductorName: '',
    cbsReaderId: '',
    cbsReaderName: '',
    thursdayDate: thursday,
    salaBNote: 'SEM SALA B',
    sundayMeeting: createBlankSundayMeeting(workbook.startDate),
    updatedBy,
  };
}

export function syncScheduleWithWorkbook(
  existingSchedule: WeekSchedule | undefined,
  workbook: WeekWorkbook,
  updatedBy: string
): Omit<WeekSchedule, 'createdAt' | 'updatedAt'> {
  if (!existingSchedule) {
    return createBlankScheduleFromWorkbook(workbook, updatedBy);
  }

  const treasuresAssignments: SimplePartAssignment[] = workbook.treasuresParts.map((part) => {
    const prev = existingSchedule.treasuresAssignments.find((a) => a.partId === part.id);
    return {
      partId: part.id,
      partTitle: part.title || `Parte ${part.number}`,
      participantId: prev?.participantId || '',
      participantName: prev?.participantName || '',
    };
  });

  const ministryAssignments: MinistryPartAssignment[] = workbook.ministryParts.map((part) => {
    const prev = existingSchedule.ministryAssignments.find((a) => a.partId === part.id);
    return {
      partId: part.id,
      partTitle: part.title || `Parte ${part.number}`,
      studentId: prev?.studentId || '',
      studentName: prev?.studentName || '',
      assistantId: prev?.assistantId || '',
      assistantName: prev?.assistantName || '',
      room: prev?.room || 'Principal',
    };
  });

  const christianLifeAssignments: SimplePartAssignment[] = workbook.christianLifeParts.map((part) => {
    const prev = existingSchedule.christianLifeAssignments.find((a) => a.partId === part.id);
    return {
      partId: part.id,
      partTitle: part.title || `Parte ${part.number}`,
      participantId: prev?.participantId || '',
      participantName: prev?.participantName || '',
    };
  });

  const { thursday } = getThursdayAndSundayIso(workbook.startDate);
  const blankSunday = createBlankSundayMeeting(workbook.startDate);

  return {
    weekId: workbook.weekId,
    weekLabel: workbook.weekLabel,
    status: existingSchedule.status,
    chairmanId: existingSchedule.chairmanId,
    chairmanName: existingSchedule.chairmanName,
    openingPrayerId: existingSchedule.openingPrayerId,
    openingPrayerName: existingSchedule.openingPrayerName,
    closingPrayerId: existingSchedule.closingPrayerId,
    closingPrayerName: existingSchedule.closingPrayerName,
    treasuresAssignments,
    ministryAssignments,
    christianLifeAssignments,
    cbsConductorId: existingSchedule.cbsConductorId,
    cbsConductorName: existingSchedule.cbsConductorName,
    cbsReaderId: existingSchedule.cbsReaderId,
    cbsReaderName: existingSchedule.cbsReaderName,
    thursdayDate: existingSchedule.thursdayDate || thursday,
    salaBNote: existingSchedule.salaBNote ?? 'SEM SALA B',
    sundayMeeting: {
      ...blankSunday,
      ...(existingSchedule.sundayMeeting || {}),
      date: existingSchedule.sundayMeeting?.date || blankSunday.date,
    },
    updatedBy,
  };
}

export function duplicateWeekForNextWeek(
  sourceWorkbook: WeekWorkbook,
  sourceSchedule: WeekSchedule | undefined,
  existingWeekIds: string[],
  existingStartDates: string[],
  updatedBy: string
): {
  workbook: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'>;
  schedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>;
} {
  const iso = getNextAvailableWeekStartDate(
    existingWeekIds,
    existingStartDates,
    sourceWorkbook.startDate
  );
  const nextLabel = formatWeekLabelFromDate(iso);
  const { thursday, sunday } = getThursdayAndSundayIso(iso);

  const nextWorkbook: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> = {
    weekId: iso,
    weekLabel: nextLabel,
    startDate: iso,
    bibleReading: sourceWorkbook.bibleReading || '',
    openingSong: sourceWorkbook.openingSong || '',
    transitionSong: sourceWorkbook.transitionSong || '',
    closingSong: sourceWorkbook.closingSong || '',
    status: 'rascunho',
    treasuresParts: sourceWorkbook.treasuresParts.map((p) => ({ ...p })),
    ministryParts: sourceWorkbook.ministryParts.map((p) => ({ ...p })),
    christianLifeParts: sourceWorkbook.christianLifeParts.map((p) => ({ ...p })),
    cbsPublication: sourceWorkbook.cbsPublication || '',
    cbsLesson: sourceWorkbook.cbsLesson || '',
    cbsParagraphs: sourceWorkbook.cbsParagraphs || '',
    updatedBy,
  };

  const syncedSchedule = syncScheduleWithWorkbook(
    sourceSchedule,
    { ...nextWorkbook, createdAt: null, updatedAt: null },
    updatedBy
  );

  const nextSchedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'> = {
    ...syncedSchedule,
    weekId: iso,
    weekLabel: nextLabel,
    status: 'rascunho',
    thursdayDate: thursday,
    sundayMeeting: {
      ...(syncedSchedule.sundayMeeting || createBlankSundayMeeting(iso)),
      date: sunday,
    },
    updatedBy,
  };

  return { workbook: nextWorkbook, schedule: nextSchedule };
}

export function createBlankUpcomingWeeks(
  count: number,
  existingWeekIds: string[],
  existingStartDates: string[],
  updatedBy: string
): {
  workbook: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'>;
  schedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>;
}[] {
  const ids = [...existingWeekIds];
  const starts = [...existingStartDates];
  const results: {
    workbook: Omit<WeekWorkbook, 'createdAt' | 'updatedAt'>;
    schedule: Omit<WeekSchedule, 'createdAt' | 'updatedAt'>;
  }[] = [];

  for (let i = 0; i < count; i++) {
    const iso = getNextAvailableWeekStartDate(ids, starts);
    const label = formatWeekLabelFromDate(iso);
    const wb = createBlankWorkbook(iso, label, updatedBy);
    const sched = createBlankScheduleFromWorkbook(
      { ...wb, createdAt: null, updatedAt: null },
      updatedBy
    );
    results.push({ workbook: wb, schedule: sched });
    ids.push(wb.weekId);
    starts.push(wb.startDate);
  }

  return results;
}

export function countScheduleFilled(
  schedule?: WeekSchedule,
  workbook?: WeekWorkbook
): { filled: number; total: number } {
  const treasuresCount =
    schedule?.treasuresAssignments.length ?? workbook?.treasuresParts.length ?? 3;
  const ministryCount =
    schedule?.ministryAssignments.length ?? workbook?.ministryParts.length ?? 3;
  const christianCount =
    schedule?.christianLifeAssignments.length ?? workbook?.christianLifeParts.length ?? 1;
  // Presidente + Oração Inicial + Oração Final + Dirigente EBC + Leitor EBC = 5
  const total = 5 + treasuresCount + ministryCount + christianCount;
  if (!schedule) return { filled: 0, total };

  let filled = 0;
  if (schedule.chairmanName?.trim()) filled += 1;
  if (schedule.openingPrayerName?.trim()) filled += 1;
  if (schedule.closingPrayerName?.trim()) filled += 1;
  if (schedule.cbsConductorName?.trim()) filled += 1;
  if (schedule.cbsReaderName?.trim()) filled += 1;
  schedule.treasuresAssignments.forEach((a) => {
    if (a.participantName?.trim()) filled += 1;
  });
  schedule.ministryAssignments.forEach((a) => {
    if (a.studentName?.trim()) filled += 1;
  });
  schedule.christianLifeAssignments.forEach((a) => {
    if (a.participantName?.trim()) filled += 1;
  });
  return { filled, total };
}

export function formatWeekLabelFromDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const start = new Date(parts[0], parts[1] - 1, parts[2]);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];

  const startDay = start.getDate();
  const endDay = end.getDate();
  const startMonth = months[start.getMonth()];
  const endMonth = months[end.getMonth()];

  if (start.getMonth() === end.getMonth()) {
    return `${startDay}–${endDay} de ${startMonth}`;
  }
  return `${startDay} de ${startMonth} – ${endDay} de ${endMonth}`;
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return 'Sem registro';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatScheduleForWhatsApp(
  workbook: WeekWorkbook,
  schedule: WeekSchedule
): string {
  const lines: string[] = [];
  lines.push(`*CONGREGAÇÃO JOSÉ DOS REIS — Nº 32078*`);
  lines.push(`*Designações da semana — ${workbook.weekLabel}*`);
  if (workbook.bibleReading) {
    lines.push(`Leitura da Bíblia: ${workbook.bibleReading}`);
  }
  lines.push('');
  lines.push(`*REUNIÃO VIDA E MINISTÉRIO CRISTÃO (MEIO DE SEMANA)*`);
  lines.push(`• Presidente: ${schedule.chairmanName || 'A definir'}`);
  lines.push(
    `• Cântico ${workbook.openingSong || '—'} e oração | Comentários iniciais: ${
      schedule.openingPrayerName || 'A definir'
    }`
  );
  lines.push('');
  lines.push(`*TESOUROS DA PALAVRA DE DEUS*`);
  schedule.treasuresAssignments.forEach((a, idx) => {
    const part = workbook.treasuresParts[idx];
    const mins = part?.minutes ? ` (${part.minutes} min)` : '';
    lines.push(
      `• ${part?.number || idx + 1}. ${part?.title || a.partTitle}${mins}: ${
        a.participantName || 'A definir'
      }`
    );
  });
  lines.push('');
  lines.push(`*FAÇA SEU MELHOR NO MINISTÉRIO*`);
  schedule.ministryAssignments.forEach((a, idx) => {
    const part = workbook.ministryParts[idx];
    const mins = part?.minutes ? ` (${part.minutes} min)` : '';
    const duo = a.assistantName
      ? `${a.studentName || 'A definir'} / Ajudante: ${a.assistantName}`
      : a.studentName || 'A definir';
    const roomSuffix = a.room === 'Sala B' ? ' [Sala B]' : '';
    lines.push(
      `• ${part?.number || idx + 4}. ${part?.title || a.partTitle}${mins}${roomSuffix}: ${duo}`
    );
  });
  lines.push('');
  lines.push(`*VIDA CRISTÃ*`);
  lines.push(`• Cântico ${workbook.transitionSong || '—'}`);
  schedule.christianLifeAssignments.forEach((a, idx) => {
    const part = workbook.christianLifeParts[idx];
    const mins = part?.minutes ? ` (${part.minutes} min)` : '';
    lines.push(
      `• ${part?.number || idx + 7}. ${part?.title || a.partTitle}${mins}: ${
        a.participantName || 'A definir'
      }`
    );
  });
  lines.push(
    `• Estudo bíblico de congregação (30 min) — Dirigente${
      workbook.cbsLesson ? ` (${workbook.cbsLesson})` : ''
    }: ${schedule.cbsConductorName || 'A definir'}`
  );
  lines.push(
    `• Estudo bíblico de congregação — Leitor: ${schedule.cbsReaderName || 'A definir'}`
  );
  lines.push(
    `• Cântico ${workbook.closingSong || '—'} e oração final: ${
      schedule.closingPrayerName || 'A definir'
    }`
  );

  const sun = schedule.sundayMeeting;
  if (
    sun &&
    (sun.chairman ||
      sun.openingPrayer ||
      sun.watchtowerConductor ||
      sun.watchtowerReader ||
      sun.attendants ||
      sun.micHandlers ||
      sun.videoOperator ||
      sun.audioOperator ||
      sun.zoomAttendant ||
      sun.closingPrayer ||
      sun.speaker)
  ) {
    lines.push('');
    lines.push(`*REUNIÃO DE FIM DE SEMANA (${formatShortDate(sun.date)})*`);
    lines.push(`• Presidente: ${sun.chairman || 'A definir'}`);
    lines.push(`• Oração inicial: ${sun.openingPrayer || 'A definir'}`);
    lines.push(`• Discurso público (30 min): ${sun.speaker || 'A definir'}`);
    if (sun.talkTheme) {
      lines.push(`  _Tema do discurso: ${sun.talkTheme}_`);
    }
    lines.push(`• Estudo de A Sentinela — Dirigente: ${sun.watchtowerConductor || 'A definir'}`);
    lines.push(`• Estudo de A Sentinela — Leitor: ${sun.watchtowerReader || 'A definir'}`);
    if (sun.attendants || sun.micHandlers || sun.videoOperator || sun.audioOperator || sun.zoomAttendant) {
      lines.push(`*Equipe de Apoio*`);
      if (sun.attendants) lines.push(`• Indicadores Aud/Ent: ${sun.attendants}`);
      if (sun.micHandlers) lines.push(`• Microfone Volante: ${sun.micHandlers}`);
      if (sun.videoOperator) lines.push(`• Operador Vídeo: ${sun.videoOperator}`);
      if (sun.audioOperator) lines.push(`• Operador Áudio: ${sun.audioOperator}`);
      if (sun.zoomAttendant) lines.push(`• Indicador Zoom: ${sun.zoomAttendant}`);
    }
    lines.push(`• Oração final: ${sun.closingPrayer || 'A definir'}`);
  }
  return lines.join('\n');
}

export function normalizeWhatsAppDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `55${digits}`;
  }
  return digits.slice(0, 15);
}

export function formatPhoneForInput(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return trimmed;
}

export interface AssignmentWhatsAppPayload {
  participantName: string;
  partTitle: string;
  weekLabel: string;
  meetingDateIso?: string;
  room?: string;
  assistantName?: string;
  roleHint?: string;
}

export function buildAssignmentWhatsAppMessage(payload: AssignmentWhatsAppPayload): string {
  const firstName = payload.participantName.trim().split(/\s+/)[0] || payload.participantName.trim();
  const dateText = payload.meetingDateIso ? ` (${formatShortDate(payload.meetingDateIso)})` : '';
  const lines: string[] = [
    `Olá, ${firstName}! Tudo bem?`,
    `Lembrando com carinho da sua designação na reunião *Vida e Ministério* (Congregação José dos Reis):`,
    '',
    `• *Parte:* ${payload.partTitle}`,
    `• *Semana:* ${payload.weekLabel}${dateText}`,
  ];
  if (payload.roleHint) {
    lines.push(`• *Função:* ${payload.roleHint}`);
  }
  if (payload.room) {
    lines.push(`• *Local:* ${payload.room === 'Sala B' ? 'Sala B' : 'Salão Principal'}`);
  }
  if (payload.assistantName) {
    lines.push(`• *Ajudante / Par:* ${payload.assistantName}`);
  }
  lines.push('');
  lines.push('Caso tenha algum imprevisto, por favor nos avise com antecedência. Muito obrigado!');
  return lines.join('\n');
}

export function buildAssignmentWhatsAppUrl(phoneRaw: string, message: string): string | null {
  const digits = normalizeWhatsAppDigits(phoneRaw);
  if (digits.length < 10) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getDaysSinceIso(isoDate?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - target.getTime()) / 86400000);
}

export function formatRotationMeta(p: Participant): string {
  if (!p.lastAssignedAt) return 'Sem histórico';
  const short = formatShortDate(p.lastAssignedAt);
  const days = getDaysSinceIso(p.lastAssignedAt);
  if (days === null) return `Última: ${short}`;
  if (days === 0) return `Última: ${short} (hoje)`;
  if (days > 0) return `Última: ${short} (há ${days}d)`;
  return `Agendada: ${short}`;
}

export function sortParticipantsForRotation(list: Participant[]): Participant[] {
  return [...list].sort((a, b) => {
    const aDate = a.lastAssignedAt || '';
    const bDate = b.lastAssignedAt || '';
    if (!aDate && bDate) return -1;
    if (aDate && !bDate) return 1;
    if (aDate && bDate && aDate !== bDate) {
      return aDate.localeCompare(bDate);
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function getAssignedIdsInSchedule(schedule?: Partial<WeekSchedule>): Set<string> {
  const ids = new Set<string>();
  if (!schedule) return ids;
  if (schedule.chairmanId) ids.add(schedule.chairmanId);
  if (schedule.openingPrayerId) ids.add(schedule.openingPrayerId);
  if (schedule.closingPrayerId) ids.add(schedule.closingPrayerId);
  if (schedule.cbsConductorId) ids.add(schedule.cbsConductorId);
  if (schedule.cbsReaderId) ids.add(schedule.cbsReaderId);
  (schedule.treasuresAssignments || []).forEach((a) => {
    if (a.participantId) ids.add(a.participantId);
  });
  (schedule.ministryAssignments || []).forEach((a) => {
    if (a.studentId) ids.add(a.studentId);
    if (a.assistantId) ids.add(a.assistantId);
  });
  (schedule.christianLifeAssignments || []).forEach((a) => {
    if (a.participantId) ids.add(a.participantId);
  });
  return ids;
}

export function getAssignedNamesInSchedule(schedule?: Partial<WeekSchedule>): Set<string> {
  const names = new Set<string>();
  if (!schedule) return names;
  const add = (n?: string) => {
    const norm = (n || '').trim().toLowerCase();
    if (norm) names.add(norm);
  };
  add(schedule.chairmanName);
  add(schedule.openingPrayerName);
  add(schedule.closingPrayerName);
  add(schedule.cbsConductorName);
  add(schedule.cbsReaderName);
  (schedule.treasuresAssignments || []).forEach((a) => add(a.participantName));
  (schedule.ministryAssignments || []).forEach((a) => {
    add(a.studentName);
    add(a.assistantName);
  });
  (schedule.christianLifeAssignments || []).forEach((a) => add(a.participantName));
  return names;
}

export const OFFICIAL_ELDERS: string[] = [
  'Ailton de Oliveira Brandão',
  'Anderson Ferreira Napoleão',
  'Carlos Roberto Alves dos Santos',
  'Celio Evangelista da Silva',
  'Jorge Figueiredo Pantoja',
  'Marcos Catharina Lemos',
  'Valter Ramos',
];

export const OFFICIAL_MINISTERIAL_SERVANTS: string[] = [
  'Alex Santana Santos',
  'Laert Silva de Oliveira',
  'Márcio Costa Braga',
  'Roberto Moreira da Fonseca',
  'Rubens Fortes Filho',
  'Sérgio Roberto Lopes',
];

export const OFFICIAL_PUBLISHERS: string[] = [
  'Alessandra Nascimento',
  'Alexandre de Carvalho Esteves',
  'Aline Maia Guimarães',
  'Ana Maria Inácio',
  'Ana Paula Lopes Ribeiro',
  'Angela Maria Lopes',
  'Anita da Silva Salles',
  'Antonia Fernanda de Assis Ferreira',
  'Arlete da Silva Salles',
  'Aurea Ramos',
  'Célia Maria Costa Braga',
  'Cenyles Santos Junior',
  'Cristiane Machado Silva',
  'Daniele Henriques Debossan',
  'Daysi Lucid Silva dos Santos',
  'Edgard Vieira Gomes',
  'Elaine Juliano Lopes Lemos',
  'Eufigenia Alves dos Santos',
  'Fátima Maria da Silva Juliano',
  'Fernanda Lopes Vieira Gomes',
  'Fernanda Marques Pantoja Mineiro',
  'Girany Soares de Almeida',
  'Gisele Meneses Nascimento',
  'Gladys Mirian Amaral Coelho',
  'Irene Pacheco Anaquim',
  'Jaildes Marques do Nascimento',
  'Jorge Luiz Gonzaga Ribeiro',
  'Josefa Neuza Souza Silva',
  'Josenilda de Oliveira Nery Silva',
  'Jupira Andrea Rosa Souza',
  'Jurema Jussara Batista Alves',
  'Leonice Ferreira do Nascimento',
  'Letice Barbosa de Assis',
  'Lorena dos Santos Salsa',
  'Luana Gomes da Silva',
  'Lucia Mara Silva Inocencio de Freitas',
  'Luciana Braga',
  'Luciana de Oliveira Noblat',
  'Maibi Elifa de Souza Hypolito',
  'Marcia Cristina da Silva Soares',
  'Margareth Rodrigues Stancato',
  'Maria da Conceição Barbosa de Assis',
  'Maria da Conceição de Souza Esteves',
  'Maria da Gloria do Valle Dantas',
  'Maria Daniele Pereira Matos Ribeiro',
  'Maria Josineide de Oliveira Michel',
  'Maria Luisa Gonçalves Maia Guimarães',
  'Maria Valdelice Santana Santos',
  'Monica de Almeida Faria Ramos Lemos',
  'Nadir Emília Silva Ramos',
  'Nereuza Góes de Gois',
  'Pedro Lucas Ribeiro da Fonseca',
  'Pedrolina Pereira',
  'Raquel Cuba',
  'Raquel Rosa Souza',
  'Rivaldo Campos Ribeiro',
  'Rodrigo de Oliveira Mineiro',
  'Rosane Moreira Gulinelli',
  'Rosimar Juliano Lopes',
  'Sandra Passos de Barros Barão',
  'Simone Fernandes da Silva',
  'Solange Lopes Ribeiro',
  'Sônia Passos',
  'Sophia Pantoja Mineiro',
  'Tauan Pereira Almeida',
  'Thais Ribeiro da Fonseca',
  'Thiago Pereira Almeida',
  'Valdelice de Souza Ferreira Barbosa',
  'Valmir Antunes Noblat',
  'Viviane dos Santos Salsa Alves',
  'Viviane Figueredo Bezerra Napoleão',
  'Zilda Souza Silva',
];

export const PLACEHOLDER_SEED_NAMES: string[] = [
  'Carlos Henrique Silva',
  'Antônio Marcos Souza',
  'José Pereira Almeida',
  'Rafael Costa Santos',
  'Pedro Augusto Lima',
  'Lucas Mendes Ferreira',
  'Maria Clara Oliveira',
  'Ana Beatriz Rodrigues',
  'Caildes Marques do Nascimento',
  'Edilson Vieira Góes',
  'Nereusa Góes',
];

export const REMOVED_OFFICIAL_NAMES = new Set<string>([
  'edison vieira goes',
  'edison vieira goes (removido)',
  'edlson vieira goes',
  'matheus gabriel de carvalho de abuquerque',
  'matheus gabriel de carvalho de abuquerque (removido)',
  'matheus gabriel de carvalho de albuquerque',
  'silvia sodre',
  'silvia sodre (removida)',
]);

// Nomes de versões anteriores da lista que foram substituídos pela lista oficial do Secretário
export const LEGACY_REPLACED_SEED_NAMES = new Set<string>([
  'cenira maria gomes',
  'elaine costa brga gomes',
  'elaine costa braga gomes',
  'eliane costa braga paulino',
  'helena marques pantoja',
  'jose rogerio vieira',
  'raimundo barbosa de assis',
  'silvana barbosa assis',
  'silvana barbosa assi',
  'wania maria gomes',
]);

export function normalizePersonKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const OFFICIAL_REPORT_ALIASES: Record<string, string> = {
  // Anciãos (mapeiam versões abreviadas anteriores para o nome oficial completo do Secretário)
  'ailton brandao': 'ailton de oliveira brandao',
  'anderson napoleao': 'anderson ferreira napoleao',
  'andersonferreira napoleao': 'anderson ferreira napoleao',
  'carlos santos': 'carlos roberto alves dos santos',
  'celio evangelista': 'celio evangelista da silva',
  'celio evanglista da slva': 'celio evangelista da silva',
  'jorge pantoja': 'jorge figueiredo pantoja',
  'jorge figuiredo pantoja': 'jorge figueiredo pantoja',
  'marcos catharina': 'marcos catharina lemos',
  // Servos Ministeriais
  'alex santana': 'alex santana santos',
  'marcio braga': 'marcio costa braga',
  'roberto fonseca': 'roberto moreira da fonseca',
  'rubem forte': 'rubens fortes filho',
  'rubem fortes filho': 'rubens fortes filho',
  'rubens forte': 'rubens fortes filho',
  'sergio lopes': 'sergio roberto lopes',
  // Publicadores - correções de grafia e versões anteriores para a lista atual do Secretário
  'celio maria costa braga': 'celia maria costa braga',
  'alexandre de carvalho estesves': 'alexandre de carvalho esteves',
  'antonia fernada de assis ferreira': 'antonia fernanda de assis ferreira',
  'cenyles santa junior': 'cenyles santos junior',
  'daniele henrriques debossan': 'daniele henriques debossan',
  'daysi lucido silva dos santos': 'daysi lucid silva dos santos',
  'edigard vieira gomes': 'edgard vieira gomes',
  'fernanda figuredo bezerra correia': 'fernanda figueiredo bezerra correia',
  'josenida de oliveira nery silva': 'josenilda de oliveira nery silva',
  'lourena dos santos salles': 'lorena dos santos salsa',
  'lourena dos santos salsa': 'lorena dos santos salsa',
  'lorena dos santos salles': 'lorena dos santos salsa',
  'maria da conceicao de souza estevs': 'maria da conceicao de souza esteves',
  'maria luisa gonsalveis maia guimaraes': 'maria luisa goncalves maia guimaraes',
  'maria luisa gonsalves maia guimaraes': 'maria luisa goncalves maia guimaraes',
  'nereusa goes de gos': 'nereuza goes de gois',
  'nereusa goes de goes': 'nereuza goes de gois',
  'nereuza goes de goes': 'nereuza goes de gois',
  'nereusa goes': 'nereuza goes de gois',
  'silvana barbosa assi': 'silvana barbosa assis',
  'simone fernandes a silva': 'simone fernandes da silva',
  'sophia pantoja ribeiro': 'sophia pantoja mineiro',
  'valmir antune noblat': 'valmir antunes noblat',
  'viviane figueiredo bezerra napoleao': 'viviane figueredo bezerra napoleao',
  'jurema': 'jurema jussara batista alves',
  'jussara batista alves': 'jurema jussara batista alves',
};

export const REGULAR_PIONEER_KEYS = new Set<string>([
  'ailton de oliveira brandao',
  'ailton brandao',
  'valter ramos',
]);

export function canonicalPublisherKey(name: string): string {
  const norm = normalizePersonKey(name);
  return OFFICIAL_REPORT_ALIASES[norm] ?? norm;
}

export function getInitialParticipantsSeed(): Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>[] {
  const elders: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>[] = OFFICIAL_ELDERS.map(
    (name) => ({
      name,
      category: 'anciao',
      active: true,
      isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
      allowedParts: [
        'presidente',
        'oracao',
        'tesouros',
        'joias',
        'vida_crista',
        'estudo_dirigente',
        'estudo_leitor',
      ],
    })
  );

  const servants: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>[] =
    OFFICIAL_MINISTERIAL_SERVANTS.map((name) => ({
      name,
      category: 'servo_ministerial',
      active: true,
      isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
      allowedParts: ['oracao', 'tesouros', 'joias', 'vida_crista', 'estudo_leitor'],
    }));

  const publishers: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>[] =
    OFFICIAL_PUBLISHERS.map((name) => ({
      name,
      category: 'estudante',
      active: true,
      isRegularPioneer: REGULAR_PIONEER_KEYS.has(canonicalPublisherKey(name)),
      allowedParts: ['leitura', 'ministerio'],
    }));

  return [...elders, ...servants, ...publishers];
}

export function getInitialWorkbookSeed(updatedBy: string): Omit<WeekWorkbook, 'createdAt' | 'updatedAt'> {
  const mondayIso = getMondayIso(new Date());
  return {
    weekId: mondayIso,
    weekLabel: formatWeekLabelFromDate(mondayIso),
    startDate: mondayIso,
    bibleReading: 'Isaías 1–2',
    openingSong: '28',
    transitionSong: '28',
    closingSong: '28',
    status: 'publicada',
    treasuresParts: [
      {
        id: 'tes-1',
        number: '1',
        title: 'Não desista quando passar por provações',
        minutes: 10,
        reference: 'Isaías 1:18; Sentinela 07/22 p. 26',
      },
      {
        id: 'tes-2',
        number: '2',
        title: 'Joias Espirituais',
        minutes: 8,
        reference: 'Isaías 1:8; Que ponto você gostou na leitura desta semana?',
      },
      {
        id: 'tes-3',
        number: '3',
        title: 'Leitura da Bíblia',
        minutes: 4,
        reference: 'Isaías 1:10-20 (Lição 10)',
      },
    ],
    ministryParts: [
      {
        id: 'min-4',
        number: '4',
        title: 'Primeira Conversa',
        minutes: 3,
        reference: 'De casa em casa · Tema: Esperança no futuro',
      },
      {
        id: 'min-5',
        number: '5',
        title: 'Revisita',
        minutes: 4,
        reference: 'Revisita · Mostrar um texto bíblico encorajador',
      },
      {
        id: 'min-6',
        number: '6',
        title: 'Curso Bíblico',
        minutes: 5,
        reference: 'Conversa informal · Por que confiamos na Bíblia',
      },
    ],
    christianLifeParts: [
      {
        id: 'vid-7',
        number: '7',
        title: 'Necessidades Locais',
        minutes: 15,
        reference: 'Necessidades da congregação',
      },
    ],
    cbsPublication: 'Dê Testemunho Cabal Sobre o Reino de Deus',
    cbsLesson: 'Cap. 18 — “Estejam atentos a si mesmos”',
    cbsParagraphs: 'Parágrafos 1–8',
    updatedBy,
  };
}

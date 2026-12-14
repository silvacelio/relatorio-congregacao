import { jsPDF } from 'jspdf';
import { WeekSchedule, WeekWorkbook } from '../types';
import {
  createBlankSundayMeeting,
  formatDayMonthShort,
  formatMonthYearUpper,
  formatShortDate,
  getThursdayAndSundayIso,
  syncScheduleWithWorkbook,
} from './workbookTemplates';

export type BulletinRowKind = 'white' | 'green' | 'amber' | 'song' | 'red' | 'bluegray';

export interface BulletinRow {
  kind: BulletinRowKind;
  label: string;
  value: string;
  merged?: boolean;
}

export interface BulletinEntry {
  workbook: WeekWorkbook;
  schedule?: WeekSchedule;
}

export type BulletinPdfMode =
  | 'official_board'
  | 'thursday_sunday'
  | 'ministry_sheet'
  | 'thursday_full';

export interface BulletinPdfOptions {
  mode: BulletinPdfMode;
  uid?: string;
}

export interface OfficialBoardRow {
  part: string;
  assignee: string;
  helper: string;
  italic?: boolean;
}

export interface OfficialBoardSection {
  title: string;
  rows: OfficialBoardRow[];
}

export interface OfficialBoardData {
  weekId: string;
  congregationHeader: string;
  subtitle: string;
  footerRange: string;
  midweekSections: OfficialBoardSection[];
  weekendSections: OfficialBoardSection[];
}

export interface MinistrySheetRow {
  dateShort: string;
  designation: string;
  isAssistant?: boolean;
  mainHall: string;
  salaB: string;
}

export interface MinistrySheetWeekBlock {
  weekId: string;
  dateShort: string;
  mergedSalaBNote: string | null;
  rows: MinistrySheetRow[];
}

function toUpperValue(val?: string): string {
  const trimmed = (val || '').trim();
  return trimmed ? trimmed.toUpperCase() : 'A DEFINIR';
}

function formatWeekRangeLowerWithYear(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const start = new Date(parts[0], parts[1] - 1, parts[2]);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const monthsLower = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ];
  const sDay = start.getDate();
  const eDay = end.getDate();
  const sMonth = monthsLower[start.getMonth()] || '';
  const eMonth = monthsLower[end.getMonth()] || '';
  const eYear = end.getFullYear();
  if (start.getMonth() === end.getMonth()) {
    return `${sDay} a ${eDay} de ${sMonth} de ${eYear}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${sDay} de ${sMonth} a ${eDay} de ${eMonth} de ${eYear}`;
  }
  return `${sDay} de ${sMonth} de ${start.getFullYear()} a ${eDay} de ${eMonth} de ${eYear}`;
}

export function buildOfficialBoardData(
  workbook: WeekWorkbook,
  schedule: WeekSchedule | undefined,
  uid = 'pdf'
): OfficialBoardData {
  const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
  const blankSun = createBlankSundayMeeting(workbook.startDate);
  const sun = { ...blankSun, ...(synced.sundayMeeting || {}) };

  const thursIso = getEffectiveThursdayIso(workbook, synced);
  const sunIso = getEffectiveSundayIso(workbook, synced);
  const thursShort = formatShortDate(thursIso).slice(0, 5);
  const sunShort = formatShortDate(sunIso);

  const openSong = (workbook.openingSong || '').trim();
  const transSong = (workbook.transitionSong || '').trim();
  const closeSong = (workbook.closingSong || '').trim();

  const treasuresRows: OfficialBoardRow[] = synced.treasuresAssignments.map((item, idx) => {
    const wbPart = workbook.treasuresParts[idx];
    const num = wbPart?.number || String(idx + 1);
    const title = (wbPart?.title || item.partTitle || `Parte ${num}`).trim();
    const mins = wbPart?.minutes ? ` (${wbPart.minutes} min)` : '';
    const ref = (wbPart?.reference || '').trim();
    const isReading =
      item.partId === 'tes-3' || title.toLowerCase().includes('leitura da bíblia');
    let partLabel = `${num}. ${title}${mins}`;
    if (isReading && workbook.bibleReading?.trim() && !title.includes(workbook.bibleReading.trim())) {
      partLabel = `${num}. Leitura da Bíblia: ${workbook.bibleReading.trim()}${mins}`;
    } else if (ref) {
      partLabel += ` — ${ref}`;
    }
    return {
      part: partLabel,
      assignee: (item.participantName || '').trim() || 'A definir',
      helper: '',
    };
  });

  const ministryRows: OfficialBoardRow[] = synced.ministryAssignments.map((item, idx) => {
    const wbPart = workbook.ministryParts[idx];
    const num = wbPart?.number || String(idx + 4);
    const title = (wbPart?.title || item.partTitle || `Parte ${num}`).trim();
    const mins = wbPart?.minutes ? ` (${wbPart.minutes} min)` : '';
    const ref = (wbPart?.reference || '').trim();
    const roomNote = item.room === 'Sala B' ? ' [Sala B]' : '';
    return {
      part: `${num}. ${title}${mins}${ref ? ` — ${ref}` : ''}${roomNote}`,
      assignee: (item.studentName || '').trim() || 'A definir',
      helper: (item.assistantName || '').trim(),
    };
  });

  const lifeRows: OfficialBoardRow[] = [
    {
      part: transSong ? `Cântico ${transSong}` : 'Cântico',
      assignee: '',
      helper: '',
    },
  ];

  synced.christianLifeAssignments.forEach((item, idx) => {
    const wbPart = workbook.christianLifeParts[idx];
    const num = wbPart?.number || String(idx + 7);
    const title = (wbPart?.title || item.partTitle || `Parte ${num}`).trim();
    const mins = wbPart?.minutes ? ` (${wbPart.minutes} min)` : '';
    lifeRows.push({
      part: `${num}. ${title}${mins}`,
      assignee: (item.participantName || '').trim() || 'A definir',
      helper: '',
    });
    if (wbPart?.reference?.trim()) {
      lifeRows.push({
        part: wbPart.reference.trim(),
        assignee: '',
        helper: '',
        italic: true,
      });
    }
  });

  const cbsNum = String(7 + synced.christianLifeAssignments.length);
  const cbsRef = (workbook.cbsLesson || workbook.cbsPublication || '').trim();
  lifeRows.push({
    part: `${cbsNum}. Estudo bíblico de congregação (30 min) — Dirigente${cbsRef ? ` — ${cbsRef}` : ''}`,
    assignee: (synced.cbsConductorName || '').trim() || 'A definir',
    helper: '',
  });
  lifeRows.push({
    part: `${cbsNum}. Estudo bíblico de congregação — Leitor`,
    assignee: (synced.cbsReaderName || '').trim() || 'A definir',
    helper: '',
  });

  const midweekSections: OfficialBoardSection[] = [
    {
      title: 'ABERTURA',
      rows: [
        {
          part: 'Presidente',
          assignee: (synced.chairmanName || '').trim() || 'A definir',
          helper: '',
        },
        {
          part: `${openSong ? `Cântico ${openSong} e oração` : 'Cântico e oração'} | Comentários iniciais (1 min)`,
          assignee: (synced.openingPrayerName || '').trim() || 'A definir',
          helper: '',
        },
      ],
    },
    {
      title: 'TESOUROS DA PALAVRA DE DEUS',
      rows: treasuresRows,
    },
    {
      title: 'FAÇA SEU MELHOR NO MINISTÉRIO',
      rows: ministryRows,
    },
    {
      title: 'VIDA CRISTÃ',
      rows: lifeRows,
    },
    {
      title: 'ENCERRAMENTO',
      rows: [
        {
          part: closeSong ? `Cântico ${closeSong} e oração final` : 'Oração final',
          assignee: (synced.closingPrayerName || '').trim() || 'A definir',
          helper: '',
        },
      ],
    },
  ];

  const weekendSections: OfficialBoardSection[] = [
    {
      title: 'ABERTURA',
      rows: [
        {
          part: 'Presidente',
          assignee: sun.chairman.trim() || 'A definir',
          helper: '',
        },
        {
          part: 'Oração inicial',
          assignee: sun.openingPrayer.trim() || 'A definir',
          helper: '',
        },
      ],
    },
    {
      title: 'DISCURSO PÚBLICO',
      rows: [
        {
          part: 'Discurso público (30 min)',
          assignee: sun.speaker.trim() || 'A definir',
          helper: '',
        },
        {
          part: `Tema do discurso: ${sun.talkTheme.trim() || 'A definir'}`,
          assignee: '',
          helper: '',
          italic: true,
        },
      ],
    },
    {
      title: 'ESTUDO DE A SENTINELA',
      rows: [
        {
          part: 'Estudo de A Sentinela (60 min) — Dirigente',
          assignee: sun.watchtowerConductor.trim() || 'A definir',
          helper: '',
        },
        {
          part: 'Estudo de A Sentinela — Leitor',
          assignee: sun.watchtowerReader.trim() || 'A definir',
          helper: '',
        },
      ],
    },
  ];

  const supportRows: OfficialBoardRow[] = [];
  if (sun.attendants.trim()) {
    supportRows.push({ part: 'Indicadores Aud/Ent', assignee: sun.attendants.trim(), helper: '' });
  }
  if (sun.micHandlers.trim()) {
    supportRows.push({ part: 'Microfone Volante', assignee: sun.micHandlers.trim(), helper: '' });
  }
  if (sun.videoOperator.trim()) {
    supportRows.push({ part: 'Operador Vídeo', assignee: sun.videoOperator.trim(), helper: '' });
  }
  if (sun.audioOperator.trim()) {
    supportRows.push({ part: 'Operador Áudio', assignee: sun.audioOperator.trim(), helper: '' });
  }
  if (sun.zoomAttendant.trim()) {
    supportRows.push({ part: 'Indicador Zoom', assignee: sun.zoomAttendant.trim(), helper: '' });
  }
  if (supportRows.length > 0) {
    weekendSections.push({
      title: 'EQUIPE DE APOIO (SOM, VÍDEO E INDICADORES)',
      rows: supportRows,
    });
  }

  weekendSections.push({
    title: 'ENCERRAMENTO',
    rows: [
      {
        part: 'Oração final',
        assignee: sun.closingPrayer.trim() || 'A definir',
        helper: '',
      },
    ],
  });

  return {
    weekId: workbook.weekId,
    congregationHeader: 'CONGREGAÇÃO JOSÉ DOS REIS — CONGREGAÇÃO Nº 32078',
    subtitle: `Designações da semana — ${formatWeekRangeLowerWithYear(workbook.startDate)}`,
    footerRange: `${thursShort} a ${sunShort}`,
    midweekSections,
    weekendSections,
  };
}

export function getEffectiveThursdayIso(
  workbook: WeekWorkbook,
  schedule?: WeekSchedule
): string {
  if (schedule?.thursdayDate?.trim()) return schedule.thursdayDate.trim();
  return getThursdayAndSundayIso(workbook.startDate).thursday;
}

export function getEffectiveSundayIso(
  workbook: WeekWorkbook,
  schedule?: WeekSchedule
): string {
  if (schedule?.sundayMeeting?.date?.trim()) return schedule.sundayMeeting.date.trim();
  return getThursdayAndSundayIso(workbook.startDate).sunday;
}

export function buildThursdayRows(
  workbook: WeekWorkbook,
  schedule: WeekSchedule | undefined,
  includeReadingAndMinistry: boolean,
  uid = 'pdf'
): BulletinRow[] {
  const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
  const rows: BulletinRow[] = [];

  rows.push({
    kind: 'white',
    label: 'Oração Inicial',
    value: toUpperValue(synced.openingPrayerName),
  });

  rows.push({
    kind: 'green',
    label: 'Presidente',
    value: toUpperValue(synced.chairmanName),
  });

  const treasures0 = synced.treasuresAssignments[0];
  const treasures1 = synced.treasuresAssignments[1];

  rows.push({
    kind: 'green',
    label: 'Tesouros',
    value: toUpperValue(treasures0?.participantName),
  });

  rows.push({
    kind: 'green',
    label: 'Jóias Espirituais',
    value: toUpperValue(treasures1?.participantName),
  });

  if (includeReadingAndMinistry) {
    synced.treasuresAssignments.slice(2).forEach((item, extraIdx) => {
      const wbPart = workbook.treasuresParts[extraIdx + 2];
      const title = wbPart?.title || item.partTitle || 'Leitura da Bíblia';
      rows.push({
        kind: 'green',
        label: title,
        value: toUpperValue(item.participantName),
      });
    });

    synced.ministryAssignments.forEach((item, idx) => {
      const wbPart = workbook.ministryParts[idx];
      const num = wbPart?.number || String(idx + 4);
      const shortTitle = wbPart?.title || item.partTitle || `Parte ${num}`;
      const duo = item.assistantName
        ? `${item.studentName || 'A definir'} / ${item.assistantName}`
        : item.studentName || '';
      const roomSuffix = item.room === 'Sala B' ? ' (Sala B)' : '';
      rows.push({
        kind: 'amber',
        label: `${num}. ${shortTitle}${roomSuffix}`,
        value: toUpperValue(duo),
      });
    });
  }

  const songNum = (workbook.transitionSong || '').trim();
  rows.push({
    kind: 'song',
    label: songNum ? `CÂNTICO ${songNum}` : 'CÂNTICO',
    value: '',
    merged: true,
  });

  synced.christianLifeAssignments.forEach((item, idx) => {
    const wbPart = workbook.christianLifeParts[idx];
    const mins = wbPart?.minutes ? `${wbPart.minutes}min` : `Parte ${idx + 7}`;
    const label =
      includeReadingAndMinistry && wbPart?.title
        ? `${mins} - ${wbPart.title}`
        : mins;
    rows.push({
      kind: 'red',
      label,
      value: toUpperValue(item.participantName),
    });
  });

  rows.push({
    kind: 'red',
    label: 'Estudo Bíblico',
    value: toUpperValue(synced.cbsConductorName),
  });

  rows.push({
    kind: 'red',
    label: 'Leitor',
    value: toUpperValue(synced.cbsReaderName),
  });

  rows.push({
    kind: 'white',
    label: 'Oração Final',
    value: toUpperValue(synced.closingPrayerName),
  });

  return rows;
}

export function buildSundayRows(
  workbook: WeekWorkbook,
  schedule: WeekSchedule | undefined
): BulletinRow[] {
  const blank = createBlankSundayMeeting(workbook.startDate);
  const sun = { ...blank, ...(schedule?.sundayMeeting || {}) };
  const rows: BulletinRow[] = [];

  rows.push({
    kind: 'white',
    label: 'Presidente',
    value: toUpperValue(sun.chairman),
  });
  rows.push({
    kind: 'white',
    label: 'Oração Inicial',
    value: toUpperValue(sun.openingPrayer),
  });
  if (sun.speaker.trim()) {
    rows.push({
      kind: 'white',
      label: 'Orador',
      value: toUpperValue(sun.speaker),
    });
  }
  if (sun.talkTheme.trim()) {
    rows.push({
      kind: 'white',
      label: 'Tema do Discurso',
      value: sun.talkTheme.trim(),
    });
  }
  rows.push({
    kind: 'white',
    label: 'Dir. A Sentinela',
    value: toUpperValue(sun.watchtowerConductor),
  });
  rows.push({
    kind: 'white',
    label: 'Leitor A Sentinela',
    value: toUpperValue(sun.watchtowerReader),
  });
  rows.push({
    kind: 'bluegray',
    label: 'Indicadores Aud/Ent',
    value: toUpperValue(sun.attendants),
  });
  rows.push({
    kind: 'bluegray',
    label: 'Microfone Volante',
    value: toUpperValue(sun.micHandlers),
  });
  rows.push({
    kind: 'bluegray',
    label: 'Operador Vídeo',
    value: toUpperValue(sun.videoOperator),
  });
  rows.push({
    kind: 'bluegray',
    label: 'Operador Áudio',
    value: toUpperValue(sun.audioOperator),
  });
  rows.push({
    kind: 'bluegray',
    label: 'Indicador Zoom',
    value: toUpperValue(sun.zoomAttendant),
  });
  rows.push({
    kind: 'white',
    label: 'Oração Final',
    value: toUpperValue(sun.closingPrayer),
  });

  return rows;
}

export function buildMinistrySheetBlock(
  workbook: WeekWorkbook,
  schedule: WeekSchedule | undefined,
  uid = 'pdf'
): MinistrySheetWeekBlock {
  const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
  const thursdayIso = getEffectiveThursdayIso(workbook, schedule);
  const dateShort = formatDayMonthShort(thursdayIso);

  const hasSalaBParts = synced.ministryAssignments.some((m) => m.room === 'Sala B');
  const noteTrimmed = (synced.salaBNote || '').trim();
  const mergedSalaBNote = !hasSalaBParts
    ? (noteTrimmed || 'SEM SALA B').toUpperCase()
    : null;

  const rows: MinistrySheetRow[] = [];

  // Leitura da Bíblia (item index 2 or id tes-3)
  const readingIdx = synced.treasuresAssignments.findIndex(
    (a, i) =>
      a.partId === 'tes-3' ||
      (workbook.treasuresParts[i]?.title || a.partTitle).toLowerCase().includes('leitura da bíblia')
  );
  const readingAssignment =
    readingIdx >= 0 ? synced.treasuresAssignments[readingIdx] : synced.treasuresAssignments[2];

  rows.push({
    dateShort,
    designation: 'Leitura da Bíblia',
    mainHall: (readingAssignment?.participantName || '').trim() || 'A definir',
    salaB: '',
  });

  synced.ministryAssignments.forEach((item, idx) => {
    const wbPart = workbook.ministryParts[idx];
    const num = wbPart?.number || String(idx + 4);
    const title = (wbPart?.title || item.partTitle || `Parte ${num}`).trim();
    const isDiscourse = title.toLowerCase().includes('discurso');
    const studentText = (item.studentName || '').trim() || 'A definir';
    const assistantText = (item.assistantName || '').trim();
    const isSalaB = item.room === 'Sala B';

    rows.push({
      dateShort,
      designation: `${title} (${num})`,
      mainHall: isSalaB ? '' : studentText,
      salaB: isSalaB ? studentText : '',
    });

    if (!isDiscourse || assistantText) {
      rows.push({
        dateShort,
        designation: 'Ajudante',
        isAssistant: true,
        mainHall: isSalaB ? '' : assistantText || (isDiscourse ? '' : 'A definir'),
        salaB: isSalaB ? assistantText || 'A definir' : '',
      });
    }
  });

  return {
    weekId: workbook.weekId,
    dateShort,
    mergedSalaBNote,
    rows,
  };
}

const PDF_COLORS: Record<BulletinRowKind, [number, number, number]> = {
  white: [255, 255, 255],
  green: [111, 163, 60],
  amber: [254, 243, 199],
  song: [253, 232, 221],
  red: [242, 78, 78],
  bluegray: [229, 234, 242],
};

function drawTwoColumnTable(
  doc: jsPDF,
  headerText: string,
  rows: BulletinRow[],
  x: number,
  y: number,
  width: number,
  compactMode: boolean,
  labelColRatio = 0.38
): number {
  const labelWidth = width * labelColRatio;
  const valueWidth = width - labelWidth;
  const headerH = compactMode ? 9.5 : 11.5;
  const baseRowH = compactMode ? 7.2 : 9.0;

  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.4);

  // Header
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, width, headerH, 'FD');
  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compactMode ? 12 : 13.5);
  doc.text(headerText, x + width / 2, y + headerH / 2 + 1.5, { align: 'center' });

  let cursorY = y + headerH;

  rows.forEach((row) => {
    const fill = PDF_COLORS[row.kind];

    if (row.merged) {
      const h = compactMode ? 6.8 : 8.2;
      doc.setFillColor(...fill);
      doc.rect(x, cursorY, width, h, 'FD');
      doc.setTextColor(17, 24, 39);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(compactMode ? 9.5 : 10.8);
      doc.text(row.label, x + width / 2, cursorY + h / 2 + 1.1, { align: 'center' });
      cursorY += h;
      return;
    }

    const labelFontSize = compactMode ? 8.6 : 10;
    const valueFontSize = compactMode ? 9.0 : 10.4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(labelFontSize);
    const labelLines = doc.splitTextToSize(row.label, labelWidth - 4) as string[];

    doc.setFontSize(valueFontSize);
    const valueLines = doc.splitTextToSize(row.value, valueWidth - 4) as string[];

    const maxLines = Math.max(labelLines.length, valueLines.length, 1);
    const rowH = Math.max(baseRowH, maxLines * (compactMode ? 4.1 : 4.8) + 3.0);

    doc.setFillColor(...fill);
    doc.rect(x, cursorY, labelWidth, rowH, 'FD');
    doc.rect(x + labelWidth, cursorY, valueWidth, rowH, 'FD');
    doc.setTextColor(17, 24, 39);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(labelFontSize);
    const labelLineH = compactMode ? 3.8 : 4.5;
    const labelBlockH = labelLines.length * labelLineH;
    const labelStartY = cursorY + (rowH - labelBlockH) / 2 + labelLineH * 0.78;
    labelLines.forEach((line, i) => {
      doc.text(line, x + 2.2, labelStartY + i * labelLineH);
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(valueFontSize);
    const valueLineH = compactMode ? 3.9 : 4.7;
    const valueBlockH = valueLines.length * valueLineH;
    const valueStartY = cursorY + (rowH - valueBlockH) / 2 + valueLineH * 0.78;
    valueLines.forEach((line, i) => {
      doc.text(line, x + labelWidth + valueWidth / 2, valueStartY + i * valueLineH, {
        align: 'center',
      });
    });

    cursorY += rowH;
  });

  return cursorY;
}

function drawMinistrySheetPdf(
  doc: jsPDF,
  entries: BulletinEntry[],
  uid: string
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const tableW = pageW - marginX * 2;
  const colDate = 16;
  const colDesig = 54;
  const colMain = 58;
  const colSalaB = tableW - colDate - colDesig - colMain;

  const drawTopHeader = () => {
    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.45);
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, 11, tableW, 8, 'FD');
    doc.setTextColor(17, 24, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('DESIGNAÇÕES - FAÇA SEU MELHOR NO MINISTÉRIO', pageW / 2, 16.3, {
      align: 'center',
    });

    const monthTitle =
      formatMonthYearUpper(entries[0]?.workbook.startDate) || 'CONGREGAÇÃO JOSÉ DOS REIS';
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, 19, tableW, 7.5, 'FD');
    doc.setFontSize(10.5);
    doc.text(monthTitle, pageW / 2, 24, { align: 'center' });
  };

  drawTopHeader();
  let cursorY = 26.5;

  entries.forEach((entry) => {
    const block = buildMinistrySheetBlock(entry.workbook, entry.schedule, uid);
    const rowH = 5.4;
    const blockHeight = 7 + 6.5 + block.rows.length * rowH + 3;

    if (cursorY + blockHeight > pageH - 12) {
      doc.addPage();
      drawTopHeader();
      cursorY = 26.5;
    }

    // Date bar
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(17, 24, 39);
    doc.setLineWidth(0.4);
    doc.rect(marginX, cursorY, tableW, 7, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(block.dateShort, pageW / 2, cursorY + 4.8, { align: 'center' });
    cursorY += 7;

    // Blue-slate column header
    doc.setFillColor(164, 189, 217);
    doc.rect(marginX, cursorY, colDate, 6.5, 'FD');
    doc.rect(marginX + colDate, cursorY, colDesig, 6.5, 'FD');
    doc.rect(marginX + colDate + colDesig, cursorY, colMain, 6.5, 'FD');
    doc.rect(marginX + colDate + colDesig + colMain, cursorY, colSalaB, 6.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.text('Data', marginX + colDate / 2, cursorY + 4.4, { align: 'center' });
    doc.text('Designação', marginX + colDate + colDesig / 2, cursorY + 4.4, {
      align: 'center',
    });
    doc.text('Salão Principal', marginX + colDate + colDesig + colMain / 2, cursorY + 4.4, {
      align: 'center',
    });
    doc.text(
      'Sala B',
      marginX + colDate + colDesig + colMain + colSalaB / 2,
      cursorY + 4.4,
      { align: 'center' }
    );
    cursorY += 6.5;

    const rowsStartY = cursorY;
    const totalRowsH = block.rows.length * rowH;

    block.rows.forEach((r) => {
      doc.setFillColor(255, 255, 255);
      doc.rect(marginX, cursorY, colDate, rowH, 'FD');
      doc.rect(marginX + colDate, cursorY, colDesig, rowH, 'FD');
      doc.rect(marginX + colDate + colDesig, cursorY, colMain, rowH, 'FD');
      if (!block.mergedSalaBNote) {
        doc.rect(marginX + colDate + colDesig + colMain, cursorY, colSalaB, rowH, 'FD');
      }

      doc.setTextColor(17, 24, 39);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(r.dateShort, marginX + colDate / 2, cursorY + 3.8, { align: 'center' });

      doc.setFont('helvetica', r.isAssistant ? 'bold' : 'normal');
      doc.setFontSize(8.2);
      const desigText = doc.splitTextToSize(r.designation, colDesig - 3) as string[];
      doc.text(desigText[0] || '', marginX + colDate + 1.8, cursorY + 3.8);

      doc.setFont('helvetica', 'normal');
      const mainText = doc.splitTextToSize(r.mainHall, colMain - 3) as string[];
      doc.text(mainText[0] || '', marginX + colDate + colDesig + 1.8, cursorY + 3.8);

      if (!block.mergedSalaBNote && r.salaB) {
        const salaBText = doc.splitTextToSize(r.salaB, colSalaB - 3) as string[];
        doc.text(
          salaBText[0] || '',
          marginX + colDate + colDesig + colMain + 1.8,
          cursorY + 3.8
        );
      }

      cursorY += rowH;
    });

    if (block.mergedSalaBNote) {
      const sbX = marginX + colDate + colDesig + colMain;
      doc.setFillColor(255, 255, 255);
      doc.rect(sbX, rowsStartY, colSalaB, totalRowsH, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(17, 24, 39);
      const lines = doc.splitTextToSize(block.mergedSalaBNote, colSalaB - 6) as string[];
      const lineH = 4.0;
      const blockH = lines.length * lineH;
      const startY = rowsStartY + (totalRowsH - blockH) / 2 + 2.8;
      lines.forEach((line, idx) => {
        doc.text(line, sbX + colSalaB / 2, startY + idx * lineH, { align: 'center' });
      });
    }

    cursorY += 3.5;
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Congregação José dos Reis', pageW / 2, pageH - 7, { align: 'center' });
}

function drawOfficialBoardTable(
  doc: jsPDF,
  title: string,
  sections: OfficialBoardSection[],
  x: number,
  startY: number,
  tableW: number,
  compact: boolean
): number {
  const colPartW = tableW * 0.52;
  const colAssigneeW = tableW * 0.25;
  const colHelperW = tableW - colPartW - colAssigneeW;

  let y = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 9.6 : 10.4);
  doc.setTextColor(15, 23, 42);
  doc.text(title, x, y);
  y += compact ? 2.2 : 2.8;

  // Teal Header Bar (#0f766e)
  const headerH = compact ? 5.8 : 6.6;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.setFillColor(15, 118, 110);
  doc.rect(x, y, colPartW, headerH, 'FD');
  doc.rect(x + colPartW, y, colAssigneeW, headerH, 'FD');
  doc.rect(x + colPartW + colAssigneeW, y, colHelperW, headerH, 'FD');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(compact ? 7.8 : 8.4);
  const headerTextY = y + headerH / 2 + 1.1;
  doc.text('Parte', x + 2, headerTextY);
  doc.text('Designado', x + colPartW + 2, headerTextY);
  doc.text('Ajudante', x + colPartW + colAssigneeW + 2, headerTextY);
  y += headerH;

  const fontSize = compact ? 7.5 : 8.1;
  const lineH = compact ? 3.2 : 3.55;
  const minRowH = compact ? 5.1 : 5.8;
  const bandH = compact ? 4.8 : 5.4;

  sections.forEach((sec) => {
    doc.setFillColor(204, 235, 230);
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, tableW, bandH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact ? 7.3 : 7.8);
    doc.setTextColor(17, 94, 89);
    doc.text(sec.title, x + 2, y + bandH / 2 + 1.0);
    y += bandH;

    sec.rows.forEach((row) => {
      doc.setFont('helvetica', row.italic ? 'italic' : 'normal');
      doc.setFontSize(fontSize);
      const partLines = doc.splitTextToSize(row.part, colPartW - 4) as string[];
      const assigneeLines = row.assignee
        ? (doc.splitTextToSize(row.assignee, colAssigneeW - 4) as string[])
        : [];
      const helperLines = row.helper
        ? (doc.splitTextToSize(row.helper, colHelperW - 4) as string[])
        : [];

      const maxLines = Math.max(partLines.length, assigneeLines.length, helperLines.length, 1);
      const rowH = Math.max(minRowH, maxLines * lineH + 2.2);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      if (row.italic) {
        doc.rect(x, y, tableW, rowH, 'FD');
      } else {
        doc.rect(x, y, colPartW, rowH, 'FD');
        doc.rect(x + colPartW, y, colAssigneeW, rowH, 'FD');
        doc.rect(x + colPartW + colAssigneeW, y, colHelperW, rowH, 'FD');
      }

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', row.italic ? 'italic' : 'normal');
      doc.setFontSize(fontSize);
      const pBlockH = partLines.length * lineH;
      const pStartY = y + (rowH - pBlockH) / 2 + lineH * 0.8;
      partLines.forEach((line, idx) => {
        doc.text(line, x + 2, pStartY + idx * lineH);
      });

      if (!row.italic && assigneeLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        const aBlockH = assigneeLines.length * lineH;
        const aStartY = y + (rowH - aBlockH) / 2 + lineH * 0.8;
        assigneeLines.forEach((line, idx) => {
          doc.text(line, x + colPartW + 2, aStartY + idx * lineH);
        });
      }

      if (!row.italic && helperLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        const hBlockH = helperLines.length * lineH;
        const hStartY = y + (rowH - hBlockH) / 2 + lineH * 0.8;
        helperLines.forEach((line, idx) => {
          doc.text(line, x + colPartW + colAssigneeW + 2, hStartY + idx * lineH);
        });
      }

      y += rowH;
    });
  });

  return y;
}

function drawOfficialBoardPdf(
  doc: jsPDF,
  entries: BulletinEntry[],
  uid: string
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const tableW = pageW - marginX * 2;

  entries.forEach((entry, idx) => {
    if (idx > 0) doc.addPage();
    const data = buildOfficialBoardData(entry.workbook, entry.schedule, uid);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(data.congregationHeader, pageW / 2, 13.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(15, 118, 110);
    doc.text(data.subtitle, pageW / 2, 19.2, { align: 'center' });

    const totalRowsCount =
      data.midweekSections.reduce((acc, s) => acc + s.rows.length, 0) +
      data.weekendSections.reduce((acc, s) => acc + s.rows.length, 0);
    const compact = totalRowsCount > 21;

    let cursorY = drawOfficialBoardTable(
      doc,
      'REUNIÃO VIDA E MINISTÉRIO CRISTÃO (MEIO DE SEMANA)',
      data.midweekSections,
      marginX,
      26.5,
      tableW,
      compact
    );

    cursorY += compact ? 6.5 : 8.5;

    if (cursorY > pageH - 85) {
      doc.addPage();
      cursorY = 16;
    }

    drawOfficialBoardTable(
      doc,
      'REUNIÃO DE FIM DE SEMANA (DISCURSO PÚBLICO E ESTUDO DE A SENTINELA)',
      data.weekendSections,
      marginX,
      cursorY,
      tableW,
      compact
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Congregação José dos Reis — Designações ${data.footerRange} — pág. ${idx + 1} de ${entries.length}`,
      pageW / 2,
      pageH - 7,
      { align: 'center' }
    );
  });
}

export function createBulletinPdfDocument(
  entries: BulletinEntry[],
  options: BulletinPdfOptions
): { doc: jsPDF; fileName: string } | null {
  const validEntries = entries.filter((e) => Boolean(e.workbook));
  if (validEntries.length === 0) return null;

  const uid = options.uid || 'pdf';

  if (options.mode === 'official_board') {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    drawOfficialBoardPdf(doc, validEntries, uid);
    const suffix =
      validEntries.length === 1
        ? `${validEntries[0].workbook.weekId}_JR32078`
        : `${validEntries.length}_Semanas_JR32078`;
    return { doc, fileName: `Designacoes_${suffix}.pdf` };
  }

  if (options.mode === 'ministry_sheet') {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    drawMinistrySheetPdf(doc, validEntries, uid);
    const suffix =
      validEntries.length === 1
        ? validEntries[0].workbook.weekId
        : `${validEntries.length}_Semanas`;
    return { doc, fileName: `Designacoes_Ministerio_${suffix}.pdf` };
  }

  if (options.mode === 'thursday_sunday') {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 11;
    const gap = 8;
    const colW = (pageW - marginX * 2 - gap) / 2;

    validEntries.forEach((entry, idx) => {
      if (idx > 0) doc.addPage();
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('CONGREGAÇÃO JOSÉ DOS REIS', pageW / 2, 13, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `QUADRO DE ANÚNCIOS - QUINTA E DOMINGO (${entry.workbook.weekLabel})`,
        pageW / 2,
        18.5,
        { align: 'center' }
      );

      const thursDate = formatShortDate(getEffectiveThursdayIso(entry.workbook, entry.schedule));
      const sunDate = formatShortDate(getEffectiveSundayIso(entry.workbook, entry.schedule));

      const thursRows = buildThursdayRows(entry.workbook, entry.schedule, false, uid);
      const sunRows = buildSundayRows(entry.workbook, entry.schedule);

      drawTwoColumnTable(doc, thursDate, thursRows, marginX, 24, colW, true, 0.36);
      drawTwoColumnTable(doc, sunDate, sunRows, marginX + colW + gap, 24, colW, true, 0.40);

      if (validEntries.length > 1) {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`Folha ${idx + 1}/${validEntries.length}`, pageW - marginX, pageH - 7, {
          align: 'right',
        });
      }
    });

    const suffix =
      validEntries.length === 1
        ? validEntries[0].workbook.weekId
        : `${validEntries.length}_Semanas`;
    return { doc, fileName: `Quadro_Quinta_Domingo_${suffix}.pdf` };
  }

  // thursday_full
  const isMulti = validEntries.length > 1;
  const doc = new jsPDF({
    orientation: isMulti ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = isMulti ? 11 : 16;

  const drawHeader = (pageNum: number, totalPages: number) => {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.text('CONGREGAÇÃO JOSÉ DOS REIS', pageW / 2, 13, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text('QUADRO DE ANÚNCIOS - REUNIÃO VIDA E MINISTÉRIO', pageW / 2, 18.5, {
      align: 'center',
    });
    if (totalPages > 1) {
      doc.setFontSize(8);
      doc.text(`Folha ${pageNum}/${totalPages}`, pageW - marginX, pageH - 7, {
        align: 'right',
      });
    }
  };

  if (!isMulti) {
    drawHeader(1, 1);
    const thursDate = formatShortDate(
      getEffectiveThursdayIso(validEntries[0].workbook, validEntries[0].schedule)
    );
    const rows = buildThursdayRows(validEntries[0].workbook, validEntries[0].schedule, true, uid);
    drawTwoColumnTable(
      doc,
      `${thursDate} (${validEntries[0].workbook.weekLabel})`,
      rows,
      marginX,
      25,
      pageW - marginX * 2,
      false,
      0.44
    );
    return { doc, fileName: `Quadro_Completo_${validEntries[0].workbook.weekId}.pdf` };
  }

  const totalPages = Math.ceil(validEntries.length / 2);
  const gap = 8;
  const colW = (pageW - marginX * 2 - gap) / 2;

  for (let p = 0; p < totalPages; p++) {
    if (p > 0) doc.addPage();
    drawHeader(p + 1, totalPages);
    const left = validEntries[p * 2];
    const right = validEntries[p * 2 + 1];
    if (left) {
      const d = formatShortDate(getEffectiveThursdayIso(left.workbook, left.schedule));
      drawTwoColumnTable(
        doc,
        d,
        buildThursdayRows(left.workbook, left.schedule, true, uid),
        marginX,
        24,
        colW,
        true,
        0.44
      );
    }
    if (right) {
      const d = formatShortDate(getEffectiveThursdayIso(right.workbook, right.schedule));
      drawTwoColumnTable(
        doc,
        d,
        buildThursdayRows(right.workbook, right.schedule, true, uid),
        marginX + colW + gap,
        24,
        colW,
        true,
        0.44
      );
    }
  }

  return { doc, fileName: `Quadro_Completo_${validEntries.length}_Semanas.pdf` };
}

export function generateBulletinBoardPdf(
  entries: BulletinEntry[],
  options: BulletinPdfOptions
): string {
  const built = createBulletinPdfDocument(entries, options);
  if (!built) return '';
  built.doc.save(built.fileName);
  return built.fileName;
}

export async function shareBulletinBoardPdf(
  entries: BulletinEntry[],
  options: BulletinPdfOptions
): Promise<{ status: 'shared' | 'downloaded' | 'cancelled' | 'error'; fileName: string }> {
  const built = createBulletinPdfDocument(entries, options);
  if (!built) return { status: 'error', fileName: '' };

  const blob = built.doc.output('blob');
  const file = new File([blob], built.fileName, { type: 'application/pdf' });

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: 'Quadro de Designações — Congregação José dos Reis',
        text: 'Segue o PDF atualizado das designações da semana.',
        files: [file],
      });
      return { status: 'shared', fileName: built.fileName };
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return { status: 'cancelled', fileName: built.fileName };
      }
    }
  }

  built.doc.save(built.fileName);
  return { status: 'downloaded', fileName: built.fileName };
}

export function printBulletinBoardPdf(
  entries: BulletinEntry[],
  options: BulletinPdfOptions
): string {
  const built = createBulletinPdfDocument(entries, options);
  if (!built) return '';

  try {
    const blobUrl = built.doc.output('bloburl');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = String(blobUrl);
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        built.doc.save(built.fileName);
      }
      setTimeout(() => {
        iframe.remove();
      }, 60000);
    };
  } catch {
    built.doc.save(built.fileName);
  }
  return built.fileName;
}

export interface AssignmentSlipData {
  id: string;
  weekId: string;
  name: string;
  assistant?: string;
  dateFormatted: string;
  partNumberAndTitle: string;
  room: 'Salão Principal' | 'Sala B';
  notes?: string;
  isStudentPart?: boolean;
}

export function extractWeekAssignmentSlips(
  workbook: WeekWorkbook,
  schedule: WeekSchedule | undefined,
  uid = 'pdf',
  onlyAssigned = true
): AssignmentSlipData[] {
  const synced = syncScheduleWithWorkbook(schedule, workbook, uid);
  const thursdayIso = getEffectiveThursdayIso(workbook, schedule);
  const dateFormatted = formatShortDate(thursdayIso);
  const slips: AssignmentSlipData[] = [];

  // 1. Leitura da Bíblia (Tesouros part #3 or matching title)
  synced.treasuresAssignments.forEach((item, idx) => {
    const wbPart = workbook.treasuresParts[idx];
    const title = (wbPart?.title || item.partTitle || `Parte ${idx + 1}`).trim();
    const num = wbPart?.number || String(idx + 1);
    const isReading =
      item.partId === 'tes-3' || title.toLowerCase().includes('leitura da bíblia');
    if (!isReading) return;
    const name = (item.participantName || '').trim();
    if (onlyAssigned && !name) return;
    slips.push({
      id: `${workbook.weekId}_treasures_${item.partId}`,
      weekId: workbook.weekId,
      name: name || 'A definir',
      dateFormatted,
      partNumberAndTitle: `${num}. ${title}`,
      room: 'Salão Principal',
      notes: (wbPart?.reference || workbook.bibleReading || '').trim(),
      isStudentPart: true,
    });
  });

  // 2. Faça Seu Melhor no Ministério
  synced.ministryAssignments.forEach((item, idx) => {
    const wbPart = workbook.ministryParts[idx];
    const num = wbPart?.number || String(idx + 4);
    const title = (wbPart?.title || item.partTitle || `Parte ${num}`).trim();
    const studentName = (item.studentName || '').trim();
    if (onlyAssigned && !studentName) return;
    slips.push({
      id: `${workbook.weekId}_ministry_${item.partId}`,
      weekId: workbook.weekId,
      name: studentName || 'A definir',
      assistant: (item.assistantName || '').trim() || undefined,
      dateFormatted,
      partNumberAndTitle: `${num}. ${title}`,
      room: item.room === 'Sala B' ? 'Sala B' : 'Salão Principal',
      notes: (wbPart?.reference || '').trim(),
      isStudentPart: true,
    });
  });

  return slips;
}

function drawSingleSlipCard(
  doc: jsPDF,
  slip: AssignmentSlipData,
  x: number,
  y: number,
  w: number,
  h: number
) {
  // Outer card frame
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.45);
  doc.rect(x, y, w, h, 'FD');

  // Header band
  doc.setFillColor(241, 245, 249);
  doc.rect(x, y, w, 17.5, 'FD');

  doc.setTextColor(14, 107, 168);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('CONGREGAÇÃO JOSÉ DOS REIS', x + w / 2, y + 5.2, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('DESIGNAÇÃO PARA A REUNIÃO', x + w / 2, y + 10.6, { align: 'center' });
  doc.setFontSize(8.4);
  doc.text('NOSSA VIDA E MINISTÉRIO CRISTÃO', x + w / 2, y + 15.0, { align: 'center' });

  const padX = 5.5;
  const fieldX = x + padX;
  const fieldW = w - padX * 2;
  let cy = y + 25;

  const drawLabeledLine = (label: string, value: string, maxLines = 1) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(51, 65, 85);
    doc.text(label, fieldX, cy);

    const labelW = doc.getTextWidth(label) + 2;
    const valX = fieldX + labelW;
    const availW = fieldW - labelW;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(15, 23, 42);
    const wrapped = (doc.splitTextToSize(value || '—', availW) as string[]).slice(0, maxLines);

    wrapped.forEach((line, idx) => {
      const ly = cy + idx * 4.8;
      doc.text(line, valX, ly);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.line(idx === 0 ? valX : fieldX, ly + 1.3, fieldX + fieldW, ly + 1.3);
    });

    cy += wrapped.length * 4.8 + 4.2;
  };

  drawLabeledLine('Nome:', slip.name, 1);
  drawLabeledLine('Ajudante:', slip.assistant || '—', 1);
  drawLabeledLine('Data:', slip.dateFormatted, 1);
  drawLabeledLine('Designação:', slip.partNumberAndTitle, 2);

  // Room checkboxes
  cy += 1.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(51, 65, 85);
  doc.text('Local:', fieldX, cy);

  const box1X = fieldX + 14;
  const box2X = fieldX + 51;
  const drawCheck = (bx: number, by: number, checked: boolean, text: string) => {
    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.35);
    doc.rect(bx, by - 3.3, 3.8, 3.8);
    if (checked) {
      doc.setLineWidth(0.55);
      doc.line(bx + 0.6, by - 1.4, bx + 1.6, by - 0.3);
      doc.line(bx + 1.6, by - 0.3, bx + 3.3, by - 2.7);
    }
    doc.setFont('helvetica', checked ? 'bold' : 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(15, 23, 42);
    doc.text(text, bx + 5.3, by);
  };

  drawCheck(box1X, cy, slip.room === 'Salão Principal', 'Salão Principal');
  drawCheck(box2X, cy, slip.room === 'Sala B', 'Sala B');

  // Optional reference & student observation
  cy += 7.5;
  if (slip.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    const refLines = (doc.splitTextToSize(`Referência: ${slip.notes}`, fieldW) as string[]).slice(0, 2);
    refLines.forEach((line, i) => {
      doc.text(line, fieldX, cy + i * 3.8);
    });
    cy += refLines.length * 3.8 + 2.5;
  }

  // Bottom reminder inside card
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(fieldX, y + h - 13.5, fieldX + fieldW, y + h - 13.5);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.9);
  doc.setTextColor(71, 85, 105);
  const obsLines = doc.splitTextToSize(
    'Observação ao participante: Confira o tempo e o ponto de conselho indicados na Apostila Vida e Ministério. Em caso de imprevisto, avise o quanto antes.',
    fieldW
  ) as string[];
  obsLines.slice(0, 2).forEach((line, idx) => {
    doc.text(line, fieldX, y + h - 9.2 + idx * 3.4);
  });
}

export function generateAssignmentSlipsPdf(
  slips: AssignmentSlipData[],
  customFileName?: string
): string {
  if (slips.length === 0) return '';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const marginX = 12;
  const marginY = 14;
  const gapX = 10;
  const gapY = 12;
  const cardW = (pageW - marginX * 2 - gapX) / 2; // 88mm
  const cardH = (pageH - marginY * 2 - gapY) / 2; // 128.5mm

  slips.forEach((slip, idx) => {
    const posInPage = idx % 4;
    if (idx > 0 && posInPage === 0) {
      doc.addPage();
    }

    const col = posInPage % 2;
    const row = Math.floor(posInPage / 2);
    const x = slips.length === 1 ? (pageW - cardW) / 2 : marginX + col * (cardW + gapX);
    const y = slips.length === 1 ? 26 : marginY + row * (cardH + gapY);

    drawSingleSlipCard(doc, slip, x, y, cardW, cardH);

    // Subtle cut guides when printing 2-4 per sheet
    if (slips.length > 1 && posInPage === 0) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      const midX = pageW / 2;
      const midY = pageH / 2;
      for (let d = marginY; d < pageH - marginY; d += 4) {
        doc.line(midX, d, midX, Math.min(d + 2, pageH - marginY));
      }
      for (let d = marginX; d < pageW - marginX; d += 4) {
        doc.line(d, midY, Math.min(d + 2, pageW - marginX), midY);
      }
    }
  });

  const safeSlug = (customFileName || '').trim();
  const fileName =
    safeSlug ||
    (slips.length === 1
      ? `Bilhete_S89_${slips[0].name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 30)}_${slips[0].weekId}.pdf`
      : `Bilhetes_S89_${slips[0].weekId}.pdf`);
  doc.save(fileName);
  return fileName;
}


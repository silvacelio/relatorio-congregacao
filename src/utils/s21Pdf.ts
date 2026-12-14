import { jsPDF } from 'jspdf';
import { MeetingAttendance, ParticipantS21Metadata, ServiceReport } from '../types';
import { canonicalPublisherKey } from './workbookTemplates';

export interface S21ServiceYearOption {
  id: string; // e.g. "2026-2027"
  slashLabel: string; // e.g. "2026/2027"
  label: string; // e.g. "Ano de Serviço 2026–2027"
  startYear: number;
  endYear: number;
  months: { value: string; nameOnly: string; label: string; shortLabel: string }[];
}

const PT_MONTH_NAMES = [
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

export function buildServiceYearOption(startYear: number): S21ServiceYearOption {
  const endYear = startYear + 1;
  const months: { value: string; nameOnly: string; label: string; shortLabel: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const m = ((8 + i) % 12) + 1; // 9..12, then 1..8
    const y = m >= 9 ? startYear : endYear;
    const value = `${y}-${String(m).padStart(2, '0')}`;
    const name = PT_MONTH_NAMES[m - 1];
    months.push({
      value,
      nameOnly: name,
      label: `${name} de ${y}`,
      shortLabel: `${name}/${String(y).slice(-2)}`,
    });
  }
  return {
    id: `${startYear}-${endYear}`,
    slashLabel: `${startYear}/${endYear}`,
    label: `Ano de Serviço ${startYear}–${endYear}`,
    startYear,
    endYear,
    months,
  };
}

export function getServiceYearOptions(): S21ServiceYearOption[] {
  const years = [2024, 2025, 2026, 2027];
  return years.map((startYear) => buildServiceYearOption(startYear));
}

export function getPreviousServiceYearOption(
  serviceYear: S21ServiceYearOption
): S21ServiceYearOption {
  return buildServiceYearOption(serviceYear.startYear - 1);
}

export function getDefaultServiceYearId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const startYear = m >= 9 ? y : y - 1;
  if (startYear <= 2024) return '2024-2025';
  if (startYear === 2025) return '2025-2026';
  if (startYear === 2026) return '2026-2027';
  return '2027-2028';
}

export function formatS21Date(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}

export interface S21CardPublisherInfo extends ParticipantS21Metadata {
  key: string;
  name: string;
  privilege: 'Ancião' | 'Servo Ministerial' | 'Pioneiro Regular' | 'Publicador';
  isRegularPioneer: boolean;
  isElderRole: boolean;
  isServantRole: boolean;
  groupName: string;
}

export interface S21MonthSummaryRow {
  monthKey: string;
  monthName: string;
  monthLabel: string;
  participated: boolean | null;
  bibleStudies: number;
  isAuxiliaryPioneer: boolean;
  hours: number;
  creditHours: number;
  observations: string;
  reportCount: number;
  latestReport: ServiceReport | null;
}

export function getPioneerCodeForRow(
  publisher: Pick<S21CardPublisherInfo, 'isRegularPioneer' | 'isSpecialPioneer'>,
  row: Pick<S21MonthSummaryRow, 'latestReport' | 'isAuxiliaryPioneer'>
): string {
  if (!row.latestReport) return '';
  if (publisher.isSpecialPioneer) return 'PE';
  if (publisher.isRegularPioneer && row.isAuxiliaryPioneer) return 'PA/PR';
  if (publisher.isRegularPioneer) return 'PR';
  if (row.isAuxiliaryPioneer) return 'PA';
  return '';
}

export function buildS21CardRows(
  publisherKey: string,
  reports: ServiceReport[],
  serviceYear: S21ServiceYearOption
): {
  rows: S21MonthSummaryRow[];
  activeMonths: number;
  auxPioneerMonths: number;
  totalHours: number;
  totalCreditHours: number;
  totalStudies: number;
} {
  const byMonth = new Map<string, ServiceReport[]>();
  for (const r of reports) {
    if (canonicalPublisherKey(r.publisherName) !== publisherKey) continue;
    const arr = byMonth.get(r.month) ?? [];
    arr.push(r);
    byMonth.set(r.month, arr);
  }

  let activeMonths = 0;
  let auxPioneerMonths = 0;
  let totalHours = 0;
  let totalCreditHours = 0;
  let totalStudies = 0;

  const rows: S21MonthSummaryRow[] = serviceYear.months.map((m) => {
    const matched = byMonth.get(m.value) ?? [];
    const latest = matched[0] ?? null;
    if (!latest) {
      return {
        monthKey: m.value,
        monthName: m.nameOnly,
        monthLabel: m.label,
        participated: null,
        bibleStudies: 0,
        isAuxiliaryPioneer: false,
        hours: 0,
        creditHours: 0,
        observations: '',
        reportCount: 0,
        latestReport: null,
      };
    }

    if (latest.participated) activeMonths += 1;
    if (latest.isAuxiliaryPioneer) auxPioneerMonths += 1;
    const hrs = Number(latest.hours) || 0;
    const crd = Number(latest.creditHours) || 0;
    const std = Number(latest.bibleStudies) || 0;
    totalHours += hrs;
    totalCreditHours += crd;
    totalStudies += std;

    return {
      monthKey: m.value,
      monthName: m.nameOnly,
      monthLabel: m.label,
      participated: latest.participated,
      bibleStudies: std,
      isAuxiliaryPioneer: latest.isAuxiliaryPioneer,
      hours: hrs,
      creditHours: crd,
      observations: latest.observations || '',
      reportCount: matched.length,
      latestReport: latest,
    };
  });

  return {
    rows,
    activeMonths,
    auxPioneerMonths,
    totalHours,
    totalCreditHours,
    totalStudies,
  };
}

function drawCheckbox(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  checked: boolean
) {
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.28);
  doc.rect(x, y, size, size);
  if (checked) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size * 2.25);
    doc.setTextColor(15, 23, 42);
    doc.text('X', x + size / 2, y + size - 0.55, { align: 'center' });
  }
}

function drawS21HalfCard(
  doc: jsPDF,
  topY: number,
  isVerso: boolean,
  publisher: S21CardPublisherInfo,
  reports: ServiceReport[],
  serviceYear: S21ServiceYearOption
) {
  const pageW = doc.internal.pageSize.getWidth(); // 210mm A4
  const margin = 12;
  const contentW = pageW - margin * 2; // 186mm

  let cursorY = topY;

  if (isVerso) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text('(verso do registro)', margin + 1, cursorY);
    cursorY += 2.2;
  }

  const cardTop = cursorY;
  // Dimensions inside card:
  // Title (6.5) + Info rows (15.5) + Privileges row (7.5) + Table header (14) + 12 rows (12 * 5.6 = 67.2) + Total row (6.5) + bottom pad (2.5)
  const titleH = 6.5;
  const infoH = 15.5;
  const privH = 7.5;
  const theadH = 14.5;
  const rowH = 5.4;
  const totalH = 6.5;
  const tableTotalH = theadH + rowH * 12 + totalH;
  const cardH = titleH + infoH + privH + tableTotalH + 2.5;

  // Outer frame border
  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(0.35);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, cardTop, contentW, cardH, 'FD');

  // Card Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('REGISTRO DE PUBLICADOR DE CONGREGAÇÃO', margin + contentW / 2, cardTop + 4.8, {
    align: 'center',
  });

  // Publisher Header Metadata
  const infoTop = cardTop + titleH;
  const leftX = margin + 2.5;
  const rightX = margin + 108;

  // Line 1: Name + Grupo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  const clippedName = doc.splitTextToSize(publisher.name, 98)[0] || publisher.name;
  doc.text(clippedName, leftX, infoTop + 3.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.text('Grupo:', rightX, infoTop + 3.8);
  doc.setFont('helvetica', 'normal');
  const clippedGroup =
    doc.splitTextToSize(publisher.groupName || 'Sem grupo definido', 60)[0] || '';
  doc.text(clippedGroup, rightX + 12, infoTop + 3.8);

  // Line 2: Data de nascimento + Masculino / Feminino
  const birthFmt = formatS21Date(publisher.birthDate);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Data de nascimento:', leftX, infoTop + 9);
  doc.setFont('helvetica', 'bold');
  doc.text(birthFmt || '—', leftX + 29, infoTop + 9);

  const cbSize = 3.6;
  drawCheckbox(doc, rightX, infoTop + 6, cbSize, publisher.gender === 'M');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Masculino', rightX + cbSize + 1.6, infoTop + 8.9);

  drawCheckbox(doc, rightX + 35, infoTop + 6, cbSize, publisher.gender === 'F');
  doc.text('Feminino', rightX + 35 + cbSize + 1.6, infoTop + 8.9);

  // Line 3: Data de batismo + Outras ovelhas / Ungido
  const bapFmt = formatS21Date(publisher.baptismDate);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Data de batismo:', leftX, infoTop + 14.1);
  doc.setFont('helvetica', 'bold');
  doc.text(bapFmt || '—', leftX + 29, infoTop + 14.1);

  drawCheckbox(doc, rightX, infoTop + 11.1, cbSize, publisher.hope === 'outras_ovelhas');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Outras ovelhas', rightX + cbSize + 1.6, infoTop + 14);

  drawCheckbox(doc, rightX + 35, infoTop + 11.1, cbSize, publisher.hope === 'ungido');
  doc.text('Ungido', rightX + 35 + cbSize + 1.6, infoTop + 14);

  // Privileges row (5 checkboxes across full width)
  const privTop = infoTop + infoH + 1.2;
  const privItems: { x: number; label: string; checked: boolean; twoLines?: [string, string] }[] = [
    { x: leftX, label: 'Ancião', checked: publisher.isElderRole },
    { x: leftX + 26, label: 'Servo ministerial', checked: publisher.isServantRole },
    { x: leftX + 64, label: 'Pioneiro Regular', checked: publisher.isRegularPioneer },
    { x: leftX + 104, label: 'Pioneiro Especial', checked: Boolean(publisher.isSpecialPioneer) },
    {
      x: leftX + 143,
      label: 'Missionário em campo',
      checked: Boolean(publisher.isFieldMissionary),
      twoLines: ['Missionário em', 'campo'],
    },
  ];

  privItems.forEach((item) => {
    drawCheckbox(doc, item.x, privTop + 0.5, cbSize, item.checked);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(15, 23, 42);
    if (item.twoLines) {
      doc.text(item.twoLines[0], item.x + cbSize + 1.5, privTop + 2.2);
      doc.text(item.twoLines[1], item.x + cbSize + 1.5, privTop + 4.9);
    } else {
      doc.text(item.label, item.x + cbSize + 1.5, privTop + 3.4);
    }
  });

  // Table geometry (inside margin + 2 to margin + contentW - 2)
  const tLeft = margin + 2;
  const tW = contentW - 4; // 182mm
  // Cols: Month(30) | Partic(22) | Estudos(16) | PA/PR(16) | Horas(22) | CredHs(13) | Obs(63) = 182mm
  const colWidths = [30, 22, 16, 16, 22, 13, tW - 119];
  const colX: number[] = [];
  let accX = tLeft;
  for (let i = 0; i < colWidths.length; i += 1) {
    colX.push(accX);
    accX += colWidths[i];
  }

  const tTop = cardTop + titleH + infoH + privH;
  const summary = buildS21CardRows(publisher.key, reports, serviceYear);

  // Draw Table Header
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.28);
  doc.rect(tLeft, tTop, tW, theadH);

  // Header vertical dividers
  for (let i = 1; i < colX.length; i += 1) {
    doc.line(colX[i], tTop, colX[i], tTop + theadH);
  }

  // Col 0: Ano de Serviço + Red year
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('Ano de Serviço', colX[0] + 2, tTop + 5.2);
  doc.setFontSize(9.2);
  doc.setTextColor(185, 28, 28); // official red year
  doc.text(serviceYear.slashLabel, colX[0] + 2, tTop + 11.4);

  // Col 1: Participou no ministério?
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text('Participou', colX[1] + colWidths[1] / 2, tTop + 4.8, { align: 'center' });
  doc.text('no', colX[1] + colWidths[1] / 2, tTop + 8.0, { align: 'center' });
  doc.text('ministério?', colX[1] + colWidths[1] / 2, tTop + 11.2, { align: 'center' });

  // Col 2: Estudos bíblicos
  doc.text('Estudos', colX[2] + colWidths[2] / 2, tTop + 7.2, { align: 'center' });
  doc.text('bíblicos', colX[2] + colWidths[2] / 2, tTop + 10.6, { align: 'center' });

  // Col 3: Pioneiro Auxiliar ou PR
  doc.text('Pioneiro', colX[3] + colWidths[3] / 2, tTop + 5.2, { align: 'center' });
  doc.text('Auxiliar', colX[3] + colWidths[3] / 2, tTop + 8.3, { align: 'center' });
  doc.text('ou PR', colX[3] + colWidths[3] / 2, tTop + 11.4, { align: 'center' });

  // Col 4: HORAS (se for pioneiro ou missionário em campo)
  doc.setFontSize(7.2);
  doc.text('HORAS', colX[4] + colWidths[4] / 2, tTop + 3.6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.4);
  doc.text('(se for', colX[4] + colWidths[4] / 2, tTop + 6.2, { align: 'center' });
  doc.text('pioneiro ou', colX[4] + colWidths[4] / 2, tTop + 8.5, { align: 'center' });
  doc.text('missionário', colX[4] + colWidths[4] / 2, tTop + 10.8, { align: 'center' });
  doc.text('em campo)', colX[4] + colWidths[4] / 2, tTop + 13.1, { align: 'center' });

  // Col 5: Créd hs
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('Créd hs', colX[5] + colWidths[5] / 2, tTop + 12.2, { align: 'center' });

  // Col 6: Observações
  doc.setFontSize(7.8);
  doc.text('Observações', colX[6] + colWidths[6] / 2, tTop + 11.4, { align: 'center' });

  // 12 Monthly Rows
  let ry = tTop + theadH;
  summary.rows.forEach((row) => {
    doc.setDrawColor(60, 60, 60);
    doc.setLineWidth(0.2);
    doc.rect(tLeft, ry, tW, rowH);

    for (let i = 1; i < colX.length; i += 1) {
      doc.line(colX[i], ry, colX[i], ry + rowH);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);

    // Month name
    doc.text(row.monthName, colX[0] + 1.5, ry + 3.9);

    // Participated checkbox centered
    const rowCbSize = 3.2;
    drawCheckbox(
      doc,
      colX[1] + (colWidths[1] - rowCbSize) / 2,
      ry + (rowH - rowCbSize) / 2,
      rowCbSize,
      row.participated === true
    );

    // Bible Studies
    if (row.latestReport && row.bibleStudies > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(String(row.bibleStudies), colX[2] + colWidths[2] / 2, ry + 3.9, {
        align: 'center',
      });
    }

    // PA / PR / PE badge
    const pCode = getPioneerCodeForRow(publisher, row);
    if (pCode) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.text(pCode, colX[3] + colWidths[3] / 2, ry + 3.9, { align: 'center' });
    }

    // Hours
    if (row.latestReport && row.hours > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(String(row.hours), colX[4] + colWidths[4] / 2, ry + 3.9, { align: 'center' });
    }

    // Credit Hours
    if (row.latestReport && row.creditHours > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.text(String(row.creditHours), colX[5] + colWidths[5] / 2, ry + 3.9, {
        align: 'center',
      });
    }

    // Observations
    if (row.observations) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.0);
      const clippedObs = doc.splitTextToSize(row.observations, colWidths[6] - 3)[0] || '';
      doc.text(clippedObs, colX[6] + 1.5, ry + 3.8);
    }

    ry += rowH;
  });

  // Total Row (matching S-21 11/23: "Total" label before boxed HORAS and Créd hs totals)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Total', colX[4] - 2.5, ry + 4.3, { align: 'right' });

  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.28);
  // Boxed total for HORAS
  doc.rect(colX[4], ry, colWidths[4], totalH - 0.6);
  if (summary.totalHours > 0) {
    doc.text(String(summary.totalHours), colX[4] + colWidths[4] / 2, ry + 4.3, {
      align: 'center',
    });
  }

  // Boxed total for Créd hs
  doc.rect(colX[5], ry, colWidths[5], totalH - 0.6);
  if (summary.totalCreditHours > 0) {
    doc.text(String(summary.totalCreditHours), colX[5] + colWidths[5] / 2, ry + 4.3, {
      align: 'center',
    });
  }

  // Subtle summary inside Observações footer space
  if (summary.activeMonths > 0 || summary.totalStudies > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Participou: ${summary.activeMonths}/12 meses  ·  Estudos: ${summary.totalStudies}`,
      colX[6] + 2,
      ry + 4.2
    );
  }

  // Official Form Code below box
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text('S-21 11/23', margin + 1, cardTop + cardH + 3.6);
}

function drawS21CardPage(
  doc: jsPDF,
  publisher: S21CardPublisherInfo,
  reports: ServiceReport[],
  serviceYear: S21ServiceYearOption,
  includeBackSide = true
) {
  drawS21HalfCard(doc, 10, false, publisher, reports, serviceYear);

  if (includeBackSide) {
    const prevYear = getPreviousServiceYearOption(serviceYear);
    drawS21HalfCard(doc, 144, true, publisher, reports, prevYear);
  }
}

export function exportSingleS21Pdf(
  publisher: S21CardPublisherInfo,
  reports: ServiceReport[],
  serviceYear: S21ServiceYearOption,
  includeBackSide = true
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawS21CardPage(doc, publisher, reports, serviceYear, includeBackSide);
  const safeSlug = publisher.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`cartao-s21-${safeSlug || 'publicador'}-${serviceYear.id}.pdf`);
}

export function exportBatchS21Pdf(
  publishers: S21CardPublisherInfo[],
  reports: ServiceReport[],
  serviceYear: S21ServiceYearOption,
  labelSlug = 'congregacao',
  includeBackSide = true
): void {
  if (publishers.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  publishers.forEach((pub, idx) => {
    if (idx > 0) doc.addPage();
    drawS21CardPage(doc, pub, reports, serviceYear, includeBackSide);
  });
  doc.save(`cartoes-s21-${labelSlug}-${serviceYear.id}.pdf`);
}

export function exportAttendancePdf(
  records: MeetingAttendance[],
  serviceYear: S21ServiceYearOption
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 16;

  doc.setFillColor(14, 107, 168);
  doc.roundedRect(margin, y, contentW, 18, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('ASSISTÊNCIA ÀS REUNIÕES DA CONGREGAÇÃO', margin + 4, y + 7.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Congregação José dos Reis  ·  ${serviceYear.label}`, margin + 4, y + 13.5);
  y += 24;

  const byMonth = new Map(records.map((r) => [r.monthKey, r]));
  const colWidths = [46, 22, 22, 24, 22, 22, 24];

  doc.setFillColor(226, 232, 240);
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, y, contentW, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  const headers = [
    'Mês',
    'Reun. Meio',
    'Total Meio',
    'Média Meio',
    'Reun. Fim',
    'Total Fim',
    'Média Fim',
  ];
  let cx = margin;
  headers.forEach((h, idx) => {
    doc.text(h, cx + 2, y + 6);
    if (idx > 0) doc.line(cx, y, cx, y + 9);
    cx += colWidths[idx];
  });
  y += 9;

  let sumMidMeet = 0;
  let sumMidTot = 0;
  let sumWkMeet = 0;
  let sumWkTot = 0;

  serviceYear.months.forEach((m, idx) => {
    const rec = byMonth.get(m.value);
    const rowH = 10;
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, contentW, rowH, 'FD');

    cx = margin;
    colWidths.forEach((w, cIdx) => {
      if (cIdx > 0) doc.line(cx, y, cx, y + rowH);
      cx += w;
    });

    const midM = rec?.midweekMeetings || 0;
    const midT = rec?.midweekTotal || 0;
    const wkM = rec?.weekendMeetings || 0;
    const wkT = rec?.weekendTotal || 0;
    sumMidMeet += midM;
    sumMidTot += midT;
    sumWkMeet += wkM;
    sumWkTot += wkT;

    const midAvg = midM > 0 ? Math.round(midT / midM) : 0;
    const wkAvg = wkM > 0 ? Math.round(wkT / wkM) : 0;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    const vals = [
      m.label,
      rec ? String(midM) : '—',
      rec ? String(midT) : '—',
      rec && midM > 0 ? String(midAvg) : '—',
      rec ? String(wkM) : '—',
      rec ? String(wkT) : '—',
      rec && wkM > 0 ? String(wkAvg) : '—',
    ];
    cx = margin;
    vals.forEach((v, cIdx) => {
      if (cIdx === 0) {
        doc.text(v, cx + 2, y + 6.5);
      } else {
        doc.text(v, cx + colWidths[cIdx] - 3, y + 6.5, { align: 'right' });
      }
      cx += colWidths[cIdx];
    });
    y += rowH;
  });

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.rect(margin, y, contentW, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  const yearMidAvg = sumMidMeet > 0 ? Math.round(sumMidTot / sumMidMeet) : 0;
  const yearWkAvg = sumWkMeet > 0 ? Math.round(sumWkTot / sumWkMeet) : 0;
  const totVals = [
    'TOTAIS / MÉDIA ANUAL',
    String(sumMidMeet),
    String(sumMidTot),
    String(yearMidAvg),
    String(sumWkMeet),
    String(sumWkTot),
    String(yearWkAvg),
  ];
  cx = margin;
  totVals.forEach((v, cIdx) => {
    if (cIdx === 0) {
      doc.text(v, cx + 2, y + 7.2);
    } else {
      doc.text(v, cx + colWidths[cIdx] - 3, y + 7.2, { align: 'right' });
    }
    cx += colWidths[cIdx];
  });
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Congregação José dos Reis · Relatório S-88 gerado em ${new Date().toLocaleDateString('pt-BR')}.`,
    margin,
    y
  );

  doc.save(`assistencia-reunioes-${serviceYear.id}.pdf`);
}

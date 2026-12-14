import { jsPDF } from 'jspdf';
import { CircuitVisitReport } from '../types';

const PT_MONTHS = [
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

export function formatVisitPeriodLabel(visitDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((visitDate || '').trim());
  if (!match) return 'Visita Registrada';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = PT_MONTHS[monthIdx];
  if (!monthName) return year;
  return `${monthName} ${year}`;
}

export function formatVisitDateBr(visitDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((visitDate || '').trim());
  if (!match) return visitDate || '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatStatDisplay(val?: number): string {
  if (val === undefined || val === null || Number.isNaN(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export function generateCircuitVisitPdf(visit: CircuitVisitReport): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 18;
    }
  };

  // Header band
  doc.setFillColor(14, 107, 168);
  doc.rect(marginX, y, contentW, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('RELATÓRIO DA VISITA DO SUPERINTENDENTE DE CIRCUITO', pageW / 2, y + 8, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${visit.congregationName || 'Congregação José dos Reis'}  •  ${visit.periodLabel || formatVisitPeriodLabel(visit.visitDate)}`,
    pageW / 2,
    y + 14,
    { align: 'center' }
  );
  y += 24;

  const drawSectionTitle = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentW, 7.5, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(title, marginX + 3, y + 5.1);
    y += 10.5;
  };

  const drawKeyValue = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const labelText = `${label}: `;
    const labelW = doc.getTextWidth(labelText);
    const lines = doc.splitTextToSize(value || '—', contentW - labelW - 2) as string[];
    ensureSpace(lines.length * 4.8 + 3);
    doc.text(labelText, marginX, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    lines.forEach((line, idx) => {
      doc.text(line, idx === 0 ? marginX + labelW : marginX, y + idx * 4.8);
    });
    y += lines.length * 4.8 + 2.2;
  };

  const drawTextBlock = (label: string, text: string) => {
    const clean = (text || '').trim() || 'Nenhum registro informado.';
    const lines = doc.splitTextToSize(clean, contentW - 4) as string[];
    ensureSpace(10 + lines.length * 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(14, 107, 168);
    doc.text(label, marginX, y);
    y += 4.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    lines.forEach((line) => {
      ensureSpace(5);
      doc.text(line, marginX + 1, y);
      y += 4.6;
    });
    y += 3.5;
  };

  // Section 1: Dados da Visita
  drawSectionTitle('1. DADOS DA VISITA');
  drawKeyValue('Data da Visita', formatVisitDateBr(visit.visitDate));
  drawKeyValue('Período de Referência', visit.periodLabel || formatVisitPeriodLabel(visit.visitDate));
  drawKeyValue('Superintendente de Circuito', visit.circuitOverseerName || 'Não informado');
  drawKeyValue('Congregação', visit.congregationName || 'Congregação José dos Reis');
  if (visit.generalNotes.trim()) {
    drawTextBlock('Observações Gerais', visit.generalNotes);
  } else {
    y += 2;
  }

  // Section 2: Estatísticas da Visita
  drawSectionTitle('2. ESTATÍSTICAS DA VISITA');
  const statsRows: [string, string][] = [
    ['Assistência — Reunião do Meio de Semana', formatStatDisplay(visit.midweekAttendance)],
    [
      'Assistência — Reunião Pública e Estudo de A Sentinela',
      formatStatDisplay(visit.weekendAttendance),
    ],
    ['Média de Publicadores', formatStatDisplay(visit.avgPublishers)],
    ['Média de Pioneiros Regulares', formatStatDisplay(visit.avgRegularPioneers)],
    ['Média de Pioneiros Auxiliares', formatStatDisplay(visit.avgAuxiliaryPioneers)],
    ['Número Total de Publicadores', formatStatDisplay(visit.totalPublishers)],
    ['Número Total de Pioneiros Regulares', formatStatDisplay(visit.totalRegularPioneers)],
    ['Número Total de Pioneiros Auxiliares', formatStatDisplay(visit.totalAuxiliaryPioneers)],
  ];

  const col1W = contentW * 0.74;
  const col2W = contentW - col1W;
  statsRows.forEach(([label, val], idx) => {
    ensureSpace(7.5);
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, col1W, 7.2, 'FD');
    doc.rect(marginX + col1W, y, col2W, 7.2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(30, 41, 59);
    doc.text(label, marginX + 3, y + 4.9);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, marginX + col1W + col2W - 3, y + 4.9, { align: 'right' });
    y += 7.2;
  });
  y += 6;

  // Section 3: Comentários e Observações
  drawSectionTitle('3. COMENTÁRIOS E OBSERVAÇÕES');
  drawTextBlock('Pontos Positivos', visit.positivePoints);
  drawTextBlock('Sugestões Recebidas', visit.suggestionsReceived);
  drawTextBlock('Acompanhamentos Necessários', visit.followUpsNeeded);

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${visit.congregationName || 'Congregação José dos Reis'} — Histórico da Visita do Superintendente de Circuito`,
    pageW / 2,
    pageH - 8,
    { align: 'center' }
  );

  const safePeriod = (visit.periodLabel || visit.visitDate || 'Visita')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 40);
  const fileName = `Relatorio_Visita_Superintendente_${safePeriod}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function buildCircuitVisitPlainText(visit: CircuitVisitReport): string {
  const period = visit.periodLabel || formatVisitPeriodLabel(visit.visitDate);
  const congregation = visit.congregationName || 'Congregação José dos Reis';
  const overseer = visit.circuitOverseerName || 'Não informado';
  const line = '====================================================';
  const sub = '----------------------------------------------------';

  return [
    line,
    'RELATÓRIO DA VISITA DO SUPERINTENDENTE DE CIRCUITO',
    `${congregation} — ${period}`,
    line,
    '',
    '1. DADOS DA VISITA',
    sub,
    `Data da Visita: ${formatVisitDateBr(visit.visitDate)}`,
    `Período no Histórico: ${period}`,
    `Superintendente de Circuito: ${overseer}`,
    `Congregação: ${congregation}`,
    `Observações Gerais:\n${(visit.generalNotes || '').trim() || 'Nenhum registro informado.'}`,
    '',
    '2. ESTATÍSTICAS DA VISITA',
    sub,
    `Assistência — Reunião do Meio de Semana: ${formatStatDisplay(visit.midweekAttendance)}`,
    `Assistência — Reunião Pública e Estudo de A Sentinela: ${formatStatDisplay(visit.weekendAttendance)}`,
    `Média de Publicadores: ${formatStatDisplay(visit.avgPublishers)}`,
    `Média de Pioneiros Regulares: ${formatStatDisplay(visit.avgRegularPioneers)}`,
    `Média de Pioneiros Auxiliares: ${formatStatDisplay(visit.avgAuxiliaryPioneers)}`,
    `Número Total de Publicadores: ${formatStatDisplay(visit.totalPublishers)}`,
    `Número Total de Pioneiros Regulares: ${formatStatDisplay(visit.totalRegularPioneers)}`,
    `Número Total de Pioneiros Auxiliares: ${formatStatDisplay(visit.totalAuxiliaryPioneers)}`,
    '',
    '3. COMENTÁRIOS E OBSERVAÇÕES',
    sub,
    `Pontos Positivos:\n${(visit.positivePoints || '').trim() || 'Nenhum registro informado.'}`,
    '',
    `Sugestões Recebidas:\n${(visit.suggestionsReceived || '').trim() || 'Nenhum registro informado.'}`,
    '',
    `Acompanhamentos Necessários:\n${(visit.followUpsNeeded || '').trim() || 'Nenhum registro informado.'}`,
    '',
    line,
  ].join('\n');
}

export function downloadCircuitVisitTxt(visit: CircuitVisitReport): string {
  const content = buildCircuitVisitPlainText(visit);
  const safePeriod = (visit.periodLabel || visit.visitDate || 'Visita')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 40);
  const fileName = `Relatorio_Visita_Superintendente_${safePeriod}.txt`;

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}


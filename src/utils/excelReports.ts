// Zero-dependency Excel (.xlsx) & CSV reader/writer for browser (ECMA-376 OOXML + ZIP)
// Works standalone inside `src/` without any external npm packages.

export interface MonthlyExcelRow {
  index: number;
  groupName: string;
  name: string;
  privilegeLabel: string;
  isRegularPioneer: boolean;
  received: boolean;
  hasDuplicate: boolean;
  secretaryReceived: boolean;
  participated: boolean | null;
  hours: number;
  bibleStudies: number;
  isAuxiliaryPioneer: boolean;
  observations: string;
}

export interface MonthlyExcelGroupSummary {
  groupNumber: number;
  name: string;
  overseerName: string;
  total: number;
  receivedCount: number;
  pendingCount: number;
  hours: number;
  studies: number;
}

export interface ParsedSpreadsheetReportRow {
  publisherName: string;
  month: string;
  participated: boolean;
  hours: number;
  bibleStudies: number;
  isAuxiliaryPioneer: boolean;
  observations: string;
}

const PT_MONTH_LOOKUP: Record<string, string> = {
  jan: '01',
  janeiro: '01',
  fev: '02',
  fevereiro: '02',
  mar: '03',
  marco: '03',
  abr: '04',
  abril: '04',
  mai: '05',
  maio: '05',
  jun: '06',
  junho: '06',
  jul: '07',
  julho: '07',
  ago: '08',
  agosto: '08',
  set: '09',
  setembro: '09',
  out: '10',
  outubro: '10',
  nov: '11',
  novembro: '11',
  dez: '12',
  dezembro: '12',
};

function normText(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function colIndexToLetters(colZeroBased: number): string {
  let n = colZeroBased + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function lettersToColIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

// CRC-32 lookup table for ZIP generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBytes(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local File Header (30 bytes + name)
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method 0 (STORED)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, dataBytes);

    // Central Directory Header (46 bytes + name)
    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    centralParts.push(cdh);
    offset += lfh.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

interface SheetSpec {
  name: string;
  colWidths: number[];
  rows: (string | number)[][];
  boldRows?: number[]; // 0-indexed row indices to style bold
  autoFilterRef?: string;
}

function buildSheetXml(spec: SheetSpec): string {
  const colsXml = spec.colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join('');

  const boldSet = new Set(spec.boldRows ?? [0]);
  const rowsXml = spec.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const isBold = boldSet.has(rIdx);
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetters(cIdx)}${rNum}`;
          const styleAttr = isBold ? ' s="1"' : '';
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
          }
          const strVal = String(val ?? '');
          if (!strVal) return '';
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(strVal)}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  const autoFilterXml = spec.autoFilterRef
    ? `<autoFilter ref="${spec.autoFilterRef}"/>`
    : '';

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetFormatPr defaultRowHeight="20"/>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    `${autoFilterXml}` +
    `</worksheet>`
  );
}

export function buildXlsxBytes(sheets: SheetSpec[]): Uint8Array {
  const contentTypesSheets = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `${contentTypesSheets}` +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const wbSheetsXml = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${wbSheetsXml}</sheets>` +
    `</workbook>`;

  const wbRelsEntries = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const wbRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `${wbRelsEntries}` +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="11"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FF064E3B"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="2">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `</cellXfs>` +
    `</styleSheet>`;

  const zipFiles: Array<{ name: string; content: string }> = [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildSheetXml(s),
    })),
  ];

  return buildZipBytes(zipFiles);
}

function triggerXlsxDownload(filename: string, bytes: Uint8Array): void {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportMonthlyReportsToExcel(params: {
  monthCode: string;
  monthLabel: string;
  rows: MonthlyExcelRow[];
  groupSummaries: MonthlyExcelGroupSummary[];
}): void {
  const { monthCode, monthLabel, rows, groupSummaries } = params;

  const mainHeaders = [
    '#',
    'Grupo',
    'Nome',
    'Privilégio',
    'Mês',
    'Status',
    'Participou',
    'Horas',
    'Estudos',
    'Pioneiro Auxiliar',
    'Observações',
    'Recebido Secretário',
  ];

  const mainData: (string | number)[][] = rows.map((r) => [
    r.index,
    r.groupName || 'Sem grupo',
    r.name,
    r.privilegeLabel,
    monthCode,
    r.received ? (r.hasDuplicate ? 'SIM (Duplicado)' : 'SIM') : 'NÃO',
    r.participated === null ? '—' : r.participated ? 'Sim' : 'Não',
    r.received ? r.hours : 0,
    r.received ? r.bibleStudies : 0,
    r.isAuxiliaryPioneer ? 'Sim' : 'Não',
    r.observations || '',
    r.secretaryReceived ? 'Sim' : 'Não',
  ]);

  const receivedRows = rows.filter((r) => r.received);
  const regularPioneerRows = receivedRows.filter((r) => r.isRegularPioneer);
  const auxPioneerRows = receivedRows.filter(
    (r) => !r.isRegularPioneer && r.isAuxiliaryPioneer
  );
  const publisherRows = receivedRows.filter(
    (r) => !r.isRegularPioneer && !r.isAuxiliaryPioneer
  );

  const sumHours = (arr: MonthlyExcelRow[]) =>
    arr.reduce((acc, item) => acc + (Number(item.hours) || 0), 0);
  const sumStudies = (arr: MonthlyExcelRow[]) =>
    arr.reduce((acc, item) => acc + (Number(item.bibleStudies) || 0), 0);
  const countParticipated = (arr: MonthlyExcelRow[]) =>
    arr.filter((item) => item.participated === true).length;

  const summaryRows: (string | number)[][] = [
    ['CONGREGAÇÃO JOSÉ DOS REIS — Nº 32078'],
    [`Resumo Mensal de Serviço de Campo (S-1) — ${monthLabel} (${monthCode})`],
    [],
    ['Total de Publicadores na Lista', rows.length],
    ['Relatórios Recebidos', receivedRows.length],
    ['Relatórios Pendentes', Math.max(0, rows.length - receivedRows.length)],
    [],
    ['Categoria (S-1)', 'Relatórios Recebidos', 'Participaram', 'Horas Totais', 'Estudos Bíblicos'],
    [
      'Publicadores',
      publisherRows.length,
      countParticipated(publisherRows),
      sumHours(publisherRows),
      sumStudies(publisherRows),
    ],
    [
      'Pioneiros Auxiliares',
      auxPioneerRows.length,
      countParticipated(auxPioneerRows),
      sumHours(auxPioneerRows),
      sumStudies(auxPioneerRows),
    ],
    [
      'Pioneiros Regulares',
      regularPioneerRows.length,
      countParticipated(regularPioneerRows),
      sumHours(regularPioneerRows),
      sumStudies(regularPioneerRows),
    ],
    [
      'TOTAL GERAL RECEBIDO',
      receivedRows.length,
      countParticipated(receivedRows),
      sumHours(receivedRows),
      sumStudies(receivedRows),
    ],
  ];

  const groupHeaders = [
    'Grupo',
    'Dirigente',
    'Total no Grupo',
    'Recebidos',
    'Faltam',
    'Horas Totais',
    'Estudos Bíblicos',
  ];
  const groupData: (string | number)[][] = groupSummaries.map((g) => [
    g.name,
    g.overseerName || '—',
    g.total,
    g.receivedCount,
    g.pendingCount,
    g.hours,
    g.studies,
  ]);

  const bytes = buildXlsxBytes([
    {
      name: 'Relatórios do Mês',
      colWidths: [6, 22, 36, 28, 12, 17, 12, 10, 10, 19, 32, 20],
      rows: [mainHeaders, ...mainData],
      boldRows: [0],
      autoFilterRef: `A1:L${Math.max(2, mainData.length + 1)}`,
    },
    {
      name: 'Resumo S-1',
      colWidths: [34, 22, 14, 15, 18],
      rows: summaryRows,
      boldRows: [0, 7, 11],
    },
    {
      name: 'Por Grupo',
      colWidths: [24, 26, 15, 12, 10, 14, 17],
      rows: [groupHeaders, ...groupData],
      boldRows: [0],
    },
  ]);

  triggerXlsxDownload(`relatorios_jose_dos_reis_${monthCode}.xlsx`, bytes);
}

export function exportLaunchedReportsToExcel(params: {
  filename: string;
  rows: Array<{
    month: string;
    publisherName: string;
    participated: boolean;
    hours: number;
    bibleStudies: number;
    isAuxiliaryPioneer: boolean;
    observations: string;
    statusLabel: string;
    secretaryReceived: boolean;
  }>;
}): void {
  const headers = [
    'Mês',
    'Publicador',
    'Participou',
    'Horas',
    'Estudos',
    'Pioneiro Auxiliar',
    'Observações',
    'Status',
    'Recebido pelo Secretário',
  ];
  const data: (string | number)[][] = params.rows.map((r) => [
    r.month,
    r.publisherName,
    r.participated ? 'Sim' : 'Não',
    r.hours,
    r.bibleStudies,
    r.isAuxiliaryPioneer ? 'Sim' : 'Não',
    r.observations || '',
    r.statusLabel,
    r.secretaryReceived ? 'Sim' : 'Não',
  ]);
  const bytes = buildXlsxBytes([
    {
      name: 'Relatórios Lançados',
      colWidths: [12, 36, 12, 10, 10, 19, 32, 14, 22],
      rows: [headers, ...data],
      boldRows: [0],
      autoFilterRef: `A1:I${Math.max(2, data.length + 1)}`,
    },
  ]);
  triggerXlsxDownload(params.filename, bytes);
}

export function exportS21SummaryToExcel(params: {
  yearId: string;
  yearLabel: string;
  rows: Array<{
    groupName: string;
    name: string;
    privilege: string;
    activeMonths: number;
    auxPioneerMonths: number;
    totalHours: number;
    totalStudies: number;
  }>;
}): void {
  const headers = [
    'Ano de Serviço',
    'Grupo',
    'Publicador',
    'Privilégio',
    'Meses Ativos',
    'Meses Pion. Aux.',
    'Total Horas',
    'Total Estudos',
  ];
  const data: (string | number)[][] = params.rows.map((r) => [
    params.yearLabel,
    r.groupName,
    r.name,
    r.privilege,
    r.activeMonths,
    r.auxPioneerMonths,
    r.totalHours,
    r.totalStudies,
  ]);
  const bytes = buildXlsxBytes([
    {
      name: 'Resumo Cartões S-21',
      colWidths: [20, 22, 36, 28, 14, 17, 13, 14],
      rows: [headers, ...data],
      boldRows: [0],
      autoFilterRef: `A1:H${Math.max(2, data.length + 1)}`,
    },
  ]);
  triggerXlsxDownload(`resumo-cartoes-s21-${params.yearId}.xlsx`, bytes);
}

// ---------- Spreadsheet Reader (.xlsx ZIP + CSV) ----------

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Navegador sem suporte a DecompressionStream para ler arquivos .xlsx.');
  }
  const safeCopy = new Uint8Array(data.byteLength);
  safeCopy.set(data);
  const stream = new Blob([safeCopy.buffer])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function readZipEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (signature 0x06054b50)
  let eocdPos = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('Arquivo .xlsx inválido ou formato antigo (.xls binário).');
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  let cdOffset = view.getUint32(eocdPos + 16, true);
  const out = new Map<string, string>();

  for (let n = 0; n < totalEntries; n += 1) {
    if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const lfhOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (!fileName.endsWith('.xml') && !fileName.endsWith('.rels')) continue;
    if (lfhOffset + 30 > bytes.length || view.getUint32(lfhOffset, true) !== 0x04034b50) {
      continue;
    }
    const lfhNameLen = view.getUint16(lfhOffset + 26, true);
    const lfhExtraLen = view.getUint16(lfhOffset + 28, true);
    const dataStart = lfhOffset + 30 + lfhNameLen + lfhExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    let fileBytes: Uint8Array;
    if (method === 0) {
      fileBytes = slice;
    } else if (method === 8) {
      fileBytes = await decompressDeflateRaw(slice);
    } else {
      continue;
    }
    out.set(fileName.replace(/^\/+/, ''), decoder.decode(fileBytes));
  }

  return out;
}

function getXmlAttr(attrs: string, name: string): string {
  const re = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i');
  const m = attrs.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function extractSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const result: string[] = [];
  const siRe = /<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/g;
  let match: RegExpExecArray | null;
  while ((match = siRe.exec(xml)) !== null) {
    const inner = match[1];
    let text = '';
    const tRe = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRe.exec(inner)) !== null) {
      text += decodeXmlEntities(tMatch[1]);
    }
    result.push(text);
  }
  return result;
}

function parseWorksheetMatrix(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g;
  let rMatch: RegExpExecArray | null;

  while ((rMatch = rowRe.exec(xml)) !== null) {
    const rowInner = rMatch[1];
    const rowCells: string[] = [];
    const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let cMatch: RegExpExecArray | null;

    while ((cMatch = cellRe.exec(rowInner)) !== null) {
      const attrs = cMatch[1] || '';
      const body = cMatch[2] || '';
      const ref = getXmlAttr(attrs, 'r');
      const colMatch = ref.match(/^([A-Z]+)/i);
      const colIdx = colMatch
        ? lettersToColIndex(colMatch[1].toUpperCase())
        : rowCells.length;
      const cellType = getXmlAttr(attrs, 't');

      let val = '';
      if (cellType === 'inlineStr') {
        const tRe = /<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g;
        let tM: RegExpExecArray | null;
        while ((tM = tRe.exec(body)) !== null) {
          val += decodeXmlEntities(tM[1]);
        }
      } else {
        const vMatch = body.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = Number(rawV);
          val = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else if (cellType === 'b') {
          val = rawV === '1' ? 'Sim' : 'Não';
        } else {
          val = rawV;
        }
      }

      rowCells[colIdx] = val;
    }

    if (rowCells.some((v) => String(v ?? '').trim().length > 0)) {
      rows.push(rowCells);
    }
  }
  return rows;
}

function parseCsvMatrix(buffer: ArrayBuffer): string[][] {
  let rawText = new TextDecoder('utf-8').decode(buffer);
  if (rawText.includes('\uFFFD')) {
    rawText = new TextDecoder('windows-1252').decode(buffer);
  }
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const delimiter: ',' | ';' =
    (firstLine.match(/;/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? ';' : ',';

  return lines.map((line) => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  });
}

function parseBoolCell(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  const n = normText(String(raw ?? ''));
  if (!n || n === '-' || n === '—') return null;
  if (['sim', 's', 'yes', 'y', 'true', '1', 'x'].includes(n)) return true;
  if (['nao', 'n', 'no', 'false', '0'].includes(n)) return false;
  return null;
}

function parseNumCell(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  const clean = String(raw ?? '')
    .replace(',', '.')
    .replace(/[^0-9.]/g, '');
  const n = Number(clean);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseMonthCell(raw: unknown, fallbackMonth: string): string {
  const clean = String(raw ?? '').trim();
  if (/^[0-9]{4}-[0-9]{2}$/.test(clean)) return clean;
  // Handle Excel numeric date serial (e.g. 46327 -> 2026-11)
  if (/^[0-9]{5}(\.[0-9]+)?$/.test(clean)) {
    const serial = Number(clean);
    if (serial > 25000 && serial < 80000) {
      const utcMs = (serial - 25569) * 86400 * 1000;
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      }
    }
  }
  const brMatch = clean.match(/^([0-9]{1,2})\/([0-9]{4})$/);
  if (brMatch) return `${brMatch[2]}-${brMatch[1].padStart(2, '0')}`;
  const ptNorm = normText(clean);
  const ptMatch = ptNorm.match(/^([a-z]{3,10})\s*(?:de|\/|-)\s*([0-9]{2,4})$/);
  if (ptMatch && PT_MONTH_LOOKUP[ptMatch[1]]) {
    const yr = ptMatch[2].length === 2 ? `20${ptMatch[2]}` : ptMatch[2];
    return `${yr}-${PT_MONTH_LOOKUP[ptMatch[1]]}`;
  }
  return fallbackMonth;
}

export async function parseSpreadsheetReports(params: {
  buffer: ArrayBuffer;
  fileName: string;
  fallbackMonth: string;
}): Promise<{
  rows: ParsedSpreadsheetReportRow[];
  skippedPending: number;
  error?: string;
}> {
  const { buffer, fileName, fallbackMonth } = params;
  const lowerName = fileName.toLowerCase();

  let matrices: Array<{ sheetName: string; matrix: string[][] }> = [];

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    matrices = [{ sheetName: 'CSV', matrix: parseCsvMatrix(buffer) }];
  } else {
    const bytes = new Uint8Array(buffer);
    const isZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!isZip) {
      return {
        rows: [],
        skippedPending: 0,
        error:
          'Este arquivo parece estar no formato antigo (.xls 97-2003). No Excel, clique em "Salvar como -> Pasta de Trabalho do Excel (.xlsx)" ou CSV e importe novamente.',
      };
    }

    const files = await readZipEntries(buffer);
    const sharedStrings = extractSharedStrings(files.get('xl/sharedStrings.xml'));
    const wbXml = files.get('xl/workbook.xml') || '';
    const relsXml = files.get('xl/_rels/workbook.xml.rels') || '';

    const relTargetById = new Map<string, string>();
    const relRe = /<(?:\w+:)?Relationship\b([^>]*?)\/?>(?:<\/(?:\w+:)?Relationship>)?/g;
    let relM: RegExpExecArray | null;
    while ((relM = relRe.exec(relsXml)) !== null) {
      const id = getXmlAttr(relM[1], 'Id');
      const target = getXmlAttr(relM[1], 'Target');
      if (id && target) {
        const normalizedTarget = target.startsWith('xl/')
          ? target
          : target.startsWith('/')
          ? target.slice(1)
          : `xl/${target}`;
        relTargetById.set(id, normalizedTarget);
      }
    }

    const sheetsMeta: Array<{ name: string; path: string }> = [];
    const shRe = /<(?:\w+:)?sheet\b([^>]*?)\/?>(?:<\/(?:\w+:)?sheet>)?/g;
    let shM: RegExpExecArray | null;
    while ((shM = shRe.exec(wbXml)) !== null) {
      const sName = getXmlAttr(shM[1], 'name');
      const rId = getXmlAttr(shM[1], 'r:id') || getXmlAttr(shM[1], 'id');
      const path = relTargetById.get(rId);
      if (path && files.has(path)) {
        sheetsMeta.push({ name: sName, path });
      }
    }

    if (sheetsMeta.length === 0) {
      for (const path of Array.from(files.keys()).sort()) {
        if (path.startsWith('xl/worksheets/sheet') && path.endsWith('.xml')) {
          sheetsMeta.push({ name: path, path });
        }
      }
    }

    // Prefer report sheet first
    sheetsMeta.sort((a, b) => {
      const na = normText(a.name);
      const nb = normText(b.name);
      const scoreA = na.includes('relatorio') ? 0 : na.includes('resumo') ? 2 : 1;
      const scoreB = nb.includes('relatorio') ? 0 : nb.includes('resumo') ? 2 : 1;
      return scoreA - scoreB;
    });

    for (const s of sheetsMeta) {
      const xml = files.get(s.path);
      if (!xml) continue;
      matrices.push({
        sheetName: s.name,
        matrix: parseWorksheetMatrix(xml, sharedStrings),
      });
    }
  }

  let selectedMatrix: string[][] | null = null;
  let headerRowIdx = -1;
  let colIdx = {
    name: -1,
    month: -1,
    status: -1,
    participated: -1,
    hours: -1,
    studies: -1,
    aux: -1,
    obs: -1,
  };

  for (const item of matrices) {
    const { matrix } = item;
    for (let r = 0; r < Math.min(10, matrix.length); r += 1) {
      const rowCells = (matrix[r] || []).map((c) => normText(c));
      const idxName = rowCells.findIndex((h) =>
        ['nome', 'publicador', 'publisher', 'irmao', 'name'].some((k) => h.includes(k))
      );
      if (idxName >= 0) {
        selectedMatrix = matrix;
        headerRowIdx = r;
        colIdx = {
          name: idxName,
          month: rowCells.findIndex((h) => ['mes', 'month', 'periodo'].some((k) => h.includes(k))),
          status: rowCells.findIndex((h) => h.includes('status')),
          participated: rowCells.findIndex((h) =>
            ['participou', 'ministerio', 'pregou', 'ativo'].some((k) => h.includes(k))
          ),
          hours: rowCells.findIndex((h) => ['hora', 'hour'].some((k) => h.includes(k))),
          studies: rowCells.findIndex((h) => ['estudo', 'stud'].some((k) => h.includes(k))),
          aux: rowCells.findIndex((h) => ['aux', 'pioneiro aux'].some((k) => h.includes(k))),
          obs: rowCells.findIndex((h) => ['obs', 'nota', 'coment'].some((k) => h.includes(k))),
        };
        break;
      }
    }
    if (selectedMatrix) break;
  }

  if (!selectedMatrix || headerRowIdx < 0 || colIdx.name < 0) {
    return {
      rows: [],
      skippedPending: 0,
      error:
        'Não encontrei a coluna "Nome" ou "Publicador" na planilha. Exporte pelo botão "Baixar Excel (.xlsx)" e tente novamente.',
    };
  }

  const parsedRows: ParsedSpreadsheetReportRow[] = [];
  let skippedPending = 0;

  for (let i = headerRowIdx + 1; i < selectedMatrix.length; i += 1) {
    const row = selectedMatrix[i] || [];
    const name = String(row[colIdx.name] ?? '')
      .replace(/^"|"$/g, '')
      .trim();
    if (name.length < 2) continue;
    const nameNorm = normText(name);
    if (nameNorm.startsWith('total') || nameNorm.includes('congregacao')) continue;

    const hoursVal = Math.min(500, colIdx.hours >= 0 ? parseNumCell(row[colIdx.hours]) : 0);
    const studiesVal = Math.min(200, colIdx.studies >= 0 ? parseNumCell(row[colIdx.studies]) : 0);
    const auxVal = colIdx.aux >= 0 ? Boolean(parseBoolCell(row[colIdx.aux])) : false;
    const participatedCell =
      colIdx.participated >= 0 ? parseBoolCell(row[colIdx.participated]) : null;
    const obsVal =
      colIdx.obs >= 0
        ? String(row[colIdx.obs] ?? '')
            .replace(/^"|"$/g, '')
            .trim()
            .slice(0, 1000)
        : '';

    const hasActivityFilled =
      hoursVal > 0 ||
      studiesVal > 0 ||
      auxVal ||
      participatedCell !== null ||
      obsVal.length > 0;

    if (colIdx.status >= 0) {
      const stNorm = normText(String(row[colIdx.status] ?? ''));
      const explicitlyPending = stNorm === 'nao' || stNorm === 'pendente';
      if (explicitlyPending && !hasActivityFilled) {
        skippedPending += 1;
        continue;
      }
    }

    const monthVal =
      colIdx.month >= 0 ? parseMonthCell(row[colIdx.month], fallbackMonth) : fallbackMonth;
    const participatedVal = participatedCell !== null ? participatedCell : true;

    parsedRows.push({
      publisherName: name.slice(0, 120),
      month: monthVal,
      participated: participatedVal,
      hours: hoursVal,
      bibleStudies: studiesVal,
      isAuxiliaryPioneer: auxVal,
      observations: obsVal,
    });
  }

  return { rows: parsedRows, skippedPending };
}

// Pure-Node OOXML XLSX Renderer
// Renders structured JSON ({ title, sheets: [{ name, headers, rows }] }) into .xlsx bytes.

import { buildZip } from './zipBuilder.mjs';

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function xmlEscape(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cellStr(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

function colLetter(colIdx) {
  let n = colIdx;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sanitizeSheetName(rawName, usedNames, index) {
  let cleaned = String(rawName || `Sheet${index}`).replace(/[\[\]:*?/\\]/g, '_').trim();
  if (!cleaned) cleaned = `Sheet${index}`;
  cleaned = cleaned.slice(0, 31);
  let candidate = cleaned;
  let suffix = 1;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = `_${suffix}`;
    candidate = cleaned.slice(0, 31 - tag.length) + tag;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function xlsxCellXml(ref, value, styleIdx = 0) {
  const sAttr = styleIdx ? ` s="${styleIdx}"` : '';
  if (value === null || value === undefined) {
    return `<c r="${ref}"${sAttr}/>`;
  }
  if (typeof value === 'boolean') {
    return `<c r="${ref}"${sAttr} t="b"><v>${value ? 1 : 0}</v></c>`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}"${sAttr} t="n"><v>${value}</v></c>`;
  }
  return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function buildWorksheetXml(headers, rows) {
  const rowsXml = [];
  let rowNum = 1;
  if (headers.length > 0) {
    const cells = headers.map((h, i) => xlsxCellXml(`${colLetter(i + 1)}${rowNum}`, cellStr(h), 1));
    rowsXml.push(`<row r="${rowNum}">${cells.join('')}</row>`);
    rowNum += 1;
  }
  for (const row of rows) {
    const r = Array.isArray(row) ? row : [];
    const cells = r.map((val, i) => xlsxCellXml(`${colLetter(i + 1)}${rowNum}`, val));
    rowsXml.push(`<row r="${rowNum}">${cells.join('')}</row>`);
    rowNum += 1;
  }
  return (
    `${XML_DECL}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${rowsXml.join('')}</sheetData></worksheet>`
  );
}

/**
 * Render a structured workbook spec into an OOXML .xlsx Buffer.
 * @param {object} spec
 * @returns {Buffer}
 */
export function renderXlsxBuffer(spec) {
  const rawSheets = spec?.sheets?.length ? spec.sheets : [{ name: 'Sheet1', headers: [], rows: [] }];
  const usedNames = new Set();
  const sheetEntries = rawSheets.map((s, i) => {
    const idx = i + 1;
    const name = sanitizeSheetName(s?.name, usedNames, idx);
    const wsXml = buildWorksheetXml(s?.headers || [], s?.rows || []);
    return { idx, name, wsXml };
  });

  const overrides = sheetEntries
    .map(
      ({ idx }) =>
        `<Override PartName="/xl/worksheets/sheet${idx}.xml" ` +
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    )
    .join('');

  const contentTypes =
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    `${overrides}</Types>`;

  const rootRels =
    `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const sheetsDecl = sheetEntries
    .map(({ idx, name }) => `<sheet name="${xmlEscape(name)}" sheetId="${idx}" r:id="rId${idx}"/>`)
    .join('');

  const workbookXml =
    `${XML_DECL}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets>${sheetsDecl}</sheets></workbook>`;

  const wbRelsItems = sheetEntries
    .map(
      ({ idx }) =>
        `<Relationship Id="rId${idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx}.xml"/>`
    )
    .join('');

  const stylesRid = sheetEntries.length + 1;
  const wbRelsXml =
    `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `${wbRelsItems}<Relationship Id="rId${stylesRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    `${XML_DECL}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
    '<borders count="1"><border/></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>';

  const entries = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    ...sheetEntries.map(({ idx, wsXml }) => ({ name: `xl/worksheets/sheet${idx}.xml`, data: wsXml })),
  ];

  return buildZip(entries);
}

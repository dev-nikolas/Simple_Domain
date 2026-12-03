// Pure-Node OOXML DOCX Renderer
// Renders structured JSON ({ title, subtitle, sections, tables }) into .docx bytes.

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

function wPara(text, styleId = null, bold = false) {
  const pPr = styleId ? `<w:pPr><w:pStyle w:val="${xmlEscape(styleId)}"/></w:pPr>` : '';
  const rPr = bold ? '<w:rPr><w:b/></w:rPr>' : '';
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
}

function wTable(headers = [], rows = []) {
  const maxRowCols = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0);
  const cols = Math.max(headers.length, maxRowCols);
  if (cols === 0) return '';

  const trList = [];
  if (headers.length > 0) {
    const cells = Array.from({ length: cols }, (_, idx) => {
      const txt = idx < headers.length ? cellStr(headers[idx]) : '';
      return `<w:tc>${wPara(txt, null, true)}</w:tc>`;
    });
    trList.push(`<w:tr>${cells.join('')}</w:tr>`);
  }

  for (const row of rows) {
    const r = Array.isArray(row) ? row : [];
    const cells = Array.from({ length: cols }, (_, idx) => {
      const txt = idx < r.length ? cellStr(r[idx]) : '';
      return `<w:tc>${wPara(txt)}</w:tc>`;
    });
    trList.push(`<w:tr>${cells.join('')}</w:tr>`);
  }

  const border = (tag) => `<w:${tag} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
  const tblPr =
    '<w:tblPr><w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('') +
    '</w:tblBorders></w:tblPr>';

  return `<w:tbl>${tblPr}${trList.join('')}</w:tbl>`;
}

/**
 * Render a structured document spec into an OOXML .docx Buffer.
 * @param {object} spec
 * @returns {Buffer}
 */
export function renderDocxBuffer(spec) {
  const bodyParts = [wPara(spec?.title ?? 'Documento', 'Title', true)];
  if (spec?.subtitle) {
    bodyParts.push(wPara(spec.subtitle, 'Subtitle'));
  }

  for (const section of spec?.sections || []) {
    if (section.heading) {
      bodyParts.push(wPara(section.heading, 'Heading1', true));
    }
    for (const para of section.paragraphs || []) {
      bodyParts.push(wPara(para, 'Normal'));
    }
    for (const bullet of section.bullets || []) {
      bodyParts.push(wPara(`\u2022 ${bullet}`, 'Normal'));
    }
  }

  for (const tbl of spec?.tables || []) {
    const tableXml = wTable(tbl.headers || [], tbl.rows || []);
    if (tableXml) bodyParts.push(tableXml);
  }

  const documentXml =
    `${XML_DECL}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${bodyParts.join('')}<w:sectPr/></w:body></w:document>`;

  const contentTypes =
    `${XML_DECL}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>';

  const rootRels =
    `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  const docRels =
    `${XML_DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const stylesXml =
    `${XML_DECL}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:rPr><w:sz w:val="24"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
    '</w:styles>';

  return buildZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: stylesXml },
  ]);
}

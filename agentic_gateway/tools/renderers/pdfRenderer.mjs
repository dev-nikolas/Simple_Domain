// Pure-Node minimal multi-page PDF 1.4 Renderer
// Renders structured JSON ({ title, subtitle, author, pageSize, sections, tables }) into PDF bytes.

function cellStr(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

function toLatin1(text) {
  let out = '';
  for (const ch of String(text)) {
    out += ch.charCodeAt(0) <= 255 ? ch : '?';
  }
  return out;
}

function pdfEscape(text) {
  return toLatin1(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, width) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= width) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += width) {
          const chunk = word.slice(i, i + width);
          if (i + width < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      if (word.length <= width) {
        current = word;
      } else {
        current = '';
        for (let i = 0; i < word.length; i += width) {
          const chunk = word.slice(i, i + width);
          if (i + width < word.length) lines.push(chunk);
          else current = chunk;
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function buildLayoutLines(spec) {
  const lines = [];
  lines.push(['F2', 18, 24, String(spec?.title ?? 'Documento')]);
  if (spec?.subtitle) {
    for (const w of wrapText(spec.subtitle, 72)) lines.push(['F1', 12, 16, w]);
  }
  lines.push(['F1', 10, 10, '']);

  for (const section of spec?.sections || []) {
    if (section.heading) {
      lines.push(['F2', 14, 18, String(section.heading)]);
    }
    for (const para of section.paragraphs || []) {
      for (const w of wrapText(para, 82)) lines.push(['F1', 10.5, 14, w]);
      lines.push(['F1', 10, 6, '']);
    }
    for (const bullet of section.bullets || []) {
      const wrapped = wrapText(bullet, 78);
      wrapped.forEach((w, idx) => {
        lines.push(['F1', 10.5, 14, `${idx === 0 ? '- ' : '  '}${w}`]);
      });
    }
    lines.push(['F1', 10, 8, '']);
  }

  for (const tbl of spec?.tables || []) {
    const headers = tbl.headers || [];
    const rows = tbl.rows || [];
    if (headers.length > 0) {
      const headerLine = headers.map(cellStr).join(' | ');
      for (const w of wrapText(headerLine, 82)) lines.push(['F2', 10, 14, w]);
      lines.push(['F1', 10, 12, '-'.repeat(Math.min(70, Math.max(20, headerLine.length)))]);
    }
    for (const row of rows) {
      const rowLine = (Array.isArray(row) ? row : []).map(cellStr).join(' | ');
      for (const w of wrapText(rowLine, 82)) lines.push(['F1', 10, 14, w]);
    }
    lines.push(['F1', 10, 8, '']);
  }

  return lines;
}

function paginateLines(lines, pageH, marginX, marginTop, marginBottom) {
  const pagesCmds = [];
  let currentCmds = [];
  let y = pageH - marginTop;

  for (const [font, size, leading, text] of lines) {
    if (y - leading < marginBottom && currentCmds.length > 0) {
      pagesCmds.push(currentCmds.join('\n'));
      currentCmds = [];
      y = pageH - marginTop;
    }
    if (text) {
      currentCmds.push(`BT /${font} ${size} Tf ${marginX} ${y} Td (${pdfEscape(text)}) Tj ET`);
    }
    y -= leading;
  }

  if (currentCmds.length > 0 || pagesCmds.length === 0) {
    pagesCmds.push(currentCmds.join('\n'));
  }
  return pagesCmds;
}

/**
 * Render a structured document spec into a PDF 1.4 Buffer.
 * @param {object} spec
 * @returns {Buffer}
 */
export function renderPdfBuffer(spec) {
  const isLetter = String(spec?.pageSize || 'A4').toUpperCase() === 'LETTER';
  const [pageW, pageH] = isLetter ? [612, 792] : [595, 842];
  const lines = buildLayoutLines(spec);
  const pagesCmds = paginateLines(lines, pageH, 50, 56, 50);

  const pageObjNums = [];
  const extraObjs = [];
  let nextId = 6;

  for (const cmds of pagesCmds) {
    const pageId = nextId;
    const contentId = nextId + 1;
    nextId += 2;
    pageObjNums.push(pageId);

    const streamBuf = Buffer.from(toLatin1(cmds), 'latin1');
    const pageObj = Buffer.from(
      `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
      'latin1'
    );
    const contentHeader = Buffer.from(`${contentId} 0 obj\n<< /Length ${streamBuf.length} >>\nstream\n`, 'latin1');
    const contentFooter = Buffer.from('\nendstream\nendobj\n', 'latin1');
    extraObjs.push(pageObj, Buffer.concat([contentHeader, streamBuf, contentFooter]));
  }

  const kidsRef = pageObjNums.map((pid) => `${pid} 0 R`).join(' ');
  const titleEsc = pdfEscape(spec?.title ?? 'Documento');
  const authorEsc = pdfEscape(spec?.author ?? 'RELIC Gateway');

  const objects = [
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRef} ] /Count ${pageObjNums.length} >>\nendobj\n`, 'latin1'),
    Buffer.from('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n', 'latin1'),
    Buffer.from('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n', 'latin1'),
    Buffer.from(`5 0 obj\n<< /Title (${titleEsc}) /Author (${authorEsc}) >>\nendobj\n`, 'latin1'),
    ...extraObjs,
  ];

  const chunks = [Buffer.from('%PDF-1.4\n', 'latin1')];
  let bytePos = chunks[0].length;
  const offsets = [0];

  for (const objBuf of objects) {
    offsets.push(bytePos);
    chunks.push(objBuf);
    bytePos += objBuf.length;
  }

  const xrefPos = bytePos;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`
  );
  chunks.push(Buffer.from(xrefLines.join(''), 'latin1'));

  return Buffer.concat(chunks);
}

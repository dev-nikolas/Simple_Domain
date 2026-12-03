import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { LOCAL_TOOLS, executeTool } from '../tools/index.mjs';
import {
  cleanupExpiredDocuments,
  signDocumentToken,
  verifyAndResolveDocument,
} from '../tools/documentSandbox.mjs';
import { createRouter } from '../routes/router.mjs';
import { SessionModel } from '../models/SessionModel.mjs';
import { MemoryModel } from '../models/MemoryModel.mjs';

const TEST_DOCS_DIR = `/tmp/relic_docs_test_${process.pid}_${Date.now()}`;

function createBinaryMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: Buffer.alloc(0),
    setHeader(key, val) {
      this.headers[key.toLowerCase()] = val;
    },
    writeHead(code, hdrs) {
      this.statusCode = code;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) {
          this.headers[k.toLowerCase()] = v;
        }
      }
    },
    end(chunk) {
      if (chunk === undefined || chunk === null) {
        this.body = Buffer.alloc(0);
      } else if (Buffer.isBuffer(chunk)) {
        this.body = chunk;
      } else {
        this.body = Buffer.from(String(chunk), 'utf8');
      }
    },
  };
}

function setupTestRouter() {
  const sessionStore = new SessionModel('./data/test_doc_sessions.json', '');
  const relicMemoryStore = new MemoryModel('./data/test_doc_memory.json');
  const mcpClient = { isAvailable: () => false, isInitialized: false, getTools: () => [] };
  return createRouter({
    sessionStore,
    relicMemoryStore,
    slotPersistence: null,
    mcpClient,
    allTools: LOCAL_TOOLS,
    executeTool,
    quarantineDir: './data/test_doc_quarantine',
    defaultSystemPrompt: '',
    relicEngineUrl: 'http://127.0.0.1:59998',
  });
}

test.before(async () => {
  process.env.RELIC_DOCS_DIR = TEST_DOCS_DIR;
  process.env.DOC_SIGNING_SECRET = 'test-doc-secret-key';
  await fs.rm(TEST_DOCS_DIR, { recursive: true, force: true });
});

test.after(async () => {
  await fs.rm(TEST_DOCS_DIR, { recursive: true, force: true });
  delete process.env.RELIC_DOCS_DIR;
  delete process.env.DOC_SIGNING_SECRET;
});

test('Catalog - incluye read_document_skill y create_document habilitados por defecto', () => {
  const names = LOCAL_TOOLS.map((t) => t.function.name);
  assert.ok(names.includes('read_document_skill'));
  assert.ok(names.includes('create_document'));
});

test('Executors - read_document_skill devuelve esquemas de word, pdf y excel y rechaza formatos inválidos', async () => {
  for (const fmt of ['word', 'pdf', 'excel']) {
    const res = await executeTool('read_document_skill', { format: fmt });
    assert.equal(res.isError, false);
    assert.ok(res.output.includes('Esquema JSON'));
  }
  const bad = await executeTool('read_document_skill', { format: 'exe' });
  assert.equal(bad.isError, true);
});

test('Executors & Router - create_document genera DOCX válido y permite descarga firmada 200', async () => {
  const res = await executeTool('create_document', {
    format: 'docx',
    spec: {
      title: 'Informe Técnico RELIC',
      subtitle: 'Resumen de Arquitectura',
      sections: [
        {
          heading: 'Introducción',
          paragraphs: ['El sistema opera de forma modular y segura.'],
          bullets: ['Aislamiento en sandbox', 'Enlaces con TTL de 15 min'],
        },
      ],
      tables: [
        {
          headers: ['Módulo', 'Estado'],
          rows: [['Gateway', 'Activo'], ['Sandbox', 'Verificado']],
        },
      ],
    },
  });

  assert.equal(res.isError, false, res.output);
  assert.equal(res.format, 'docx');
  assert.match(res.downloadUrl, /^\/v1\/documents\/download\/[a-f0-9-]+\?exp=\d+&sig=[a-f0-9]{64}$/);

  const router = setupTestRouter();
  const req = { method: 'GET', url: res.downloadUrl, headers: {} };
  const mockRes = createBinaryMockResponse();
  await router(req, mockRes);

  assert.equal(mockRes.statusCode, 200);
  assert.equal(
    mockRes.headers['content-type'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  assert.ok(mockRes.headers['content-disposition'].includes('.docx'));
  assert.equal(mockRes.body.subarray(0, 2).toString('utf8'), 'PK');

  const tmpZip = path.join(TEST_DOCS_DIR, 'check.docx');
  await fs.writeFile(tmpZip, mockRes.body);
  const xmlText = execFileSync(
    'python3',
    ['-c', 'import zipfile, sys; z=zipfile.ZipFile(sys.argv[1]); print(z.read("word/document.xml").decode())', tmpZip],
    { encoding: 'utf8' }
  );
  assert.ok(xmlText.includes('Informe'));
  assert.ok(xmlText.includes('Gateway'));
});

test('Executors & Router - create_document genera XLSX válido con hojas tipadas', async () => {
  const res = await executeTool('create_document', {
    format: 'xlsx',
    spec: {
      title: 'Métricas Mensuales',
      sheets: [
        {
          name: 'Consumo',
          headers: ['Servicio', 'Tokens', 'Activo'],
          rows: [
            ['RELIC Core', 12500, true],
            ['Gateway', 4200.5, false],
          ],
        },
      ],
    },
  });

  assert.equal(res.isError, false, res.output);
  assert.equal(res.format, 'xlsx');

  const router = setupTestRouter();
  const mockRes = createBinaryMockResponse();
  await router({ method: 'GET', url: res.downloadUrl, headers: {} }, mockRes);

  assert.equal(mockRes.statusCode, 200);
  assert.equal(
    mockRes.headers['content-type'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  assert.equal(mockRes.body.subarray(0, 2).toString('utf8'), 'PK');

  const tmpXlsx = path.join(TEST_DOCS_DIR, 'check.xlsx');
  await fs.writeFile(tmpXlsx, mockRes.body);
  const sheetXml = execFileSync(
    'python3',
    ['-c', 'import zipfile, sys; z=zipfile.ZipFile(sys.argv[1]); print(z.read("xl/worksheets/sheet1.xml").decode())', tmpXlsx],
    { encoding: 'utf8' }
  );
  assert.ok(sheetXml.includes('RELIC Core'));
  assert.ok(sheetXml.includes('12500'));
});

test('Executors & Router - create_document genera PDF válido y descarga con application/pdf', async () => {
  const res = await executeTool('create_document', {
    format: 'pdf',
    spec: {
      title: 'Reporte Ejecutivo PDF',
      subtitle: 'Validación Fase 6',
      pageSize: 'A4',
      sections: [
        {
          heading: 'Conclusiones',
          paragraphs: ['Renderizado PDF limpio y paginado correctamente.'],
          bullets: ['Sin ejecución arbitraria de código'],
        },
      ],
      tables: [
        {
          headers: ['Prueba', 'Resultado'],
          rows: [['PDF Sandbox', 'OK']],
        },
      ],
    },
  });

  assert.equal(res.isError, false, res.output);
  assert.equal(res.format, 'pdf');

  const router = setupTestRouter();
  const mockRes = createBinaryMockResponse();
  await router({ method: 'GET', url: res.downloadUrl, headers: {} }, mockRes);

  assert.equal(mockRes.statusCode, 200);
  assert.equal(mockRes.headers['content-type'], 'application/pdf');
  const pdfStr = mockRes.body.toString('latin1');
  assert.ok(pdfStr.startsWith('%PDF-1.'));
  assert.ok(pdfStr.includes('%%EOF'));
});

test('DocumentSandbox - valida esquema estricto y rechaza specs inválidos', async () => {
  const badFormat = await executeTool('create_document', { format: 'py', spec: { title: 'x' } });
  assert.equal(badFormat.isError, true);

  const missingTitle = await executeTool('create_document', { format: 'pdf', spec: { sections: [] } });
  assert.equal(missingTitle.isError, true);

  const badXlsx = await executeTool('create_document', { format: 'xlsx', spec: { title: 'Sin hojas', sheets: [] } });
  assert.equal(badXlsx.isError, true);
});

test('Router & Sandbox - verificación HMAC devuelve 403 en firma/exp manipulada, 410 en expirado y 404 si no existe', async () => {
  const created = await executeTool('create_document', {
    format: 'pdf',
    spec: { title: 'Documento Firmado', sections: [{ heading: 'H1', paragraphs: ['Contenido'] }] },
  });
  assert.equal(created.isError, false);

  const urlObj = new URL(`http://localhost${created.downloadUrl}`);
  const exp = urlObj.searchParams.get('exp');
  const sig = urlObj.searchParams.get('sig');
  const router = setupTestRouter();

  // 1. Tampered signature -> 403
  const badSig = `${sig.slice(0, -4)}0000`;
  const res403Sig = createBinaryMockResponse();
  await router({ method: 'GET', url: `/v1/documents/download/${created.docId}?exp=${exp}&sig=${badSig}`, headers: {} }, res403Sig);
  assert.equal(res403Sig.statusCode, 403);

  // 2. Tampered exp with original sig -> 403
  const res403Exp = createBinaryMockResponse();
  await router({ method: 'GET', url: `/v1/documents/download/${created.docId}?exp=${Number(exp) + 1000}&sig=${sig}`, headers: {} }, res403Exp);
  assert.equal(res403Exp.statusCode, 403);

  // 3. Valid HMAC for expired timestamp -> 410 and deletes dir
  const pastExp = Date.now() - 5000;
  const pastSig = signDocumentToken(created.docId, pastExp);
  const res410 = createBinaryMockResponse();
  await router({ method: 'GET', url: `/v1/documents/download/${created.docId}?exp=${pastExp}&sig=${pastSig}`, headers: {} }, res410);
  assert.equal(res410.statusCode, 410);

  // 4. Non-existent docId with valid future signature -> 404
  const missingId = '11111111-2222-4333-8444-555555555555';
  const futureExp = Date.now() + 60000;
  const missingSig = signDocumentToken(missingId, futureExp);
  await assert.rejects(
    () => verifyAndResolveDocument(missingId, futureExp, missingSig),
    (err) => err.httpStatus === 404
  );
});

test('DocumentSandbox - limpieza TTL elimina carpetas expiradas y conserva las vigentes', async () => {
  const activeRes = await executeTool('create_document', {
    format: 'pdf',
    spec: { title: 'Vigente', sections: [{ heading: 'S1', paragraphs: ['OK'] }] },
  });
  assert.equal(activeRes.isError, false);

  const expiredId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const expiredDir = path.join(TEST_DOCS_DIR, expiredId);
  await fs.mkdir(expiredDir, { recursive: true });
  await fs.writeFile(
    path.join(expiredDir, 'meta.json'),
    JSON.stringify({ docId: expiredId, format: 'pdf', expiresAt: Date.now() - 1000 }),
    'utf8'
  );

  const removed = await cleanupExpiredDocuments(TEST_DOCS_DIR, Date.now());
  assert.ok(removed >= 1);

  await assert.rejects(() => fs.stat(expiredDir), { code: 'ENOENT' });
  const activeStat = await fs.stat(path.join(TEST_DOCS_DIR, activeRes.docId));
  assert.ok(activeStat.isDirectory());
});

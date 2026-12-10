import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { lsTool } from '../tools/namedTools.mjs';
import { runCodeTool, editFileTool, resolveCodeApproval, listActiveProcesses } from '../tools/codeTools.mjs';
import { writeFileTool, createFolderTool } from '../tools/fileTools.mjs';
import { ModelRegistryStore } from '../services/models/modelRegistryStore.mjs';
import { generateChatTitle } from '../services/chatTitleService.mjs';
import { discoverModelsForHardware } from '../services/models/modelDiscoverer.mjs';
import { McpRegistryStore } from '../services/mcpRegistry.mjs';
import { ChatOrchestratorService } from '../services/ChatOrchestratorService.mjs';
import { SessionModel } from '../models/SessionModel.mjs';

test('lsTool con requireAllowedPaths devuelve NO_ALLOWED_PATHS si no hay carpeta configurada', async () => {
  const res = await lsTool({ path: '.' }, { allowedPaths: [], requireAllowedPaths: true });
  assert.equal(res.status, 'error');
  assert.equal(res.code, 'NO_ALLOWED_PATHS');
  assert.ok(res.output.includes('No se ha establecido ninguna carpeta'));
});

test('codeTools - run_code multi-lenguaje exige aprobación y edit_file genera diff con aprobación', async () => {
  const badLang = await runCodeTool({ language: 'brainfuck', code: '+++' });
  assert.equal(badLang.status, 'error');

  const pyReq = await runCodeTool({ language: 'python', code: 'print(2 + 2)' });
  assert.equal(pyReq.status, 'approval_required');
  assert.ok(pyReq.approvalId);
  const rej = await resolveCodeApproval(pyReq.approvalId, false);
  assert.equal(rej.status, 'rejected');

  const noPaths = await editFileTool({ path: 'a.txt', search: 'x', replace: 'y' }, { allowedPaths: [] });
  assert.equal(noPaths.code, 'NO_ALLOWED_PATHS');

  const tmpDir = path.join(process.cwd(), 'data', `test_edit_${Date.now()}`);
  await fs.mkdir(tmpDir, { recursive: true });
  const filePath = path.join(tmpDir, 'demo.js');
  await fs.writeFile(filePath, 'const x = 1;\n', 'utf8');
  const editReq = await editFileTool({ path: filePath, search: 'const x = 1;', replace: 'const x = 42;' }, { allowedPaths: [tmpDir] });
  assert.equal(editReq.status, 'approval_required');
  assert.ok(editReq.output.includes('- const x = 1;'));
  assert.ok(editReq.output.includes('+ const x = 42;'));

  const applied = await resolveCodeApproval(editReq.approvalId, true);
  assert.equal(applied.status, 'completed');
  const after = await fs.readFile(filePath, 'utf8');
  assert.ok(after.includes('const x = 42;'));
  assert.ok(Array.isArray(listActiveProcesses()));

  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('chatTitleService - genera título por LLM y cae a fallback limpio si falla', async () => {
  const mockFetch = async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: '"Análisis de carpeta Desktop."' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const title = await generateChatTitle({
    prompt: 'Hola realiza ls en Desktop',
    assistantReply: 'Aquí están los archivos',
    targetUrl: 'http://mock/v1/chat/completions',
    fetchClient: mockFetch,
  });
  assert.equal(title, 'Análisis de carpeta Desktop');

  const fb = await generateChatTitle({
    prompt: 'Hola revisa mi servidor ssh local',
    targetUrl: null,
  });
  assert.ok(fb.toLowerCase().includes('revisa'));
});

test('modelDiscoverer - filtra por tarea y devuelve copy humano + resultados HF', async () => {
  const mockHf = async () =>
    new Response(JSON.stringify([{ id: 'org/Legal-1.5B-Instruct', downloads: 12000 }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  const res = await discoverModelsForHardware({
    task: 'legal',
    fetchImpl: mockHf,
    hardwareOverrides: {
      cpuModel: 'Intel(R) Core(TM) i5-9400F CPU',
      logicalCores: 6,
      totalMemBytes: 8 * 1024 ** 3,
      freeMemBytes: 4 * 1024 ** 3,
      avx2: true,
    },
  });
  assert.ok(res.hardware.headline.includes('Intel Core'));
  assert.ok(res.models.some((m) => m.repoId === 'org/Legal-1.5B-Instruct'));
  assert.ok(res.models.every((m) => !m.description.includes('HumanEval')));
});

test('McpRegistryStore - CRUD de servidores MCP externos + plantillas conocidas', async () => {
  const tmpFile = path.join(process.cwd(), 'data', `test_mcp_${Date.now()}.json`);
  const store = new McpRegistryStore(tmpFile);
  await store.init();
  assert.ok(store.list().templates.length >= 4);

  const created = await store.add({ name: 'Mi MCP', transport: 'stdio', command: 'npx', args: ['-y', 'demo'] });
  assert.equal(store.list().servers.length, 1);

  const removed = await store.remove(created.id);
  assert.equal(removed, true);
  assert.equal(store.list().servers.length, 0);

  await fs.rm(tmpFile, { force: true }).catch(() => {});
});

test('lsTool formatea tabla Markdown limpia sin [file] ni [dir] y writeFileTool crea archivos en allowedPaths', async () => {
  const noPath = await writeFileTool({ path: 'demo.txt', content: 'hola' }, { allowedPaths: [] });
  assert.equal(noPath.status, 'error');
  assert.equal(noPath.code, 'NO_ALLOWED_PATHS');

  const tmpDir = path.join(process.cwd(), 'data', `test_write_ls_${Date.now()}`);
  await fs.mkdir(path.join(tmpDir, 'subcarpeta'), { recursive: true });
  const created = await writeFileTool({ path: 'pares.py', content: 'print("par")\n' }, { allowedPaths: [tmpDir] });
  assert.equal(created.status, 'done');

  const listed = await lsTool({ path: '.' }, { allowedPaths: [tmpDir], requireAllowedPaths: true });
  assert.equal(listed.status, 'done');
  assert.ok(listed.output.includes('| Nombre | Tipo |'));
  assert.ok(listed.output.includes('| pares.py | Archivo |'));
  assert.ok(listed.output.includes('| subcarpeta | Carpeta |'));
  assert.ok(!listed.output.includes('[file]'));
  assert.ok(!listed.output.includes('[dir]'));

  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('ChatOrchestratorService - inyecta tools cuando hasSystem=true y emite event: session_title en el primer turno', async () => {
  const tmpSessions = path.join(process.cwd(), 'data', `test_sys_title_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Nueva Conversación' });

  const capturedBodies = [];
  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    capturedBodies.push(body);
    if (body.stream === false) {
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Script de pares Python' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Listo."}}]}\n\n'));
        c.enqueue(enc.encode('data: [DONE]\n\n'));
        c.close();
      },
    });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };

  let out = '';
  const res = {
    writableEnded: false,
    setHeader() {},
    writeHead() {},
    write(chunk) { out += chunk; },
    end() { this.writableEnded = true; },
    on() {},
    off() {},
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  await orchestrator.dispatch({
    res,
    payload: {
      sessionId: session.id,
      messages: [
        { role: 'system', content: 'Eres un asistente.' },
        { role: 'user', content: 'Crea un script de pares en python' },
      ],
    },
  });

  const sentSys = capturedBodies[0].messages[0].content;
  // Herramientas se envían por schema nativo (no lista textual duplicada en system).
  assert.ok(Array.isArray(capturedBodies[0].tools));
  assert.ok(capturedBodies[0].tools.some(t => (t.function?.name || t.name) === 'write_file'));
  assert.ok(out.includes('data: [DONE]'));

  // Título se asigna async post-done (no bloquea cierre SSE). Puede ser LLM o fallback.
  const waitForTitle = async () => {
    for (let i = 0; i < 80; i++) {
      const t = sessionStore.get(session.id)?.title;
      if (t && t !== 'Nueva Conversación') return t;
      await new Promise(r => setTimeout(r, 25));
    }
    return sessionStore.get(session.id)?.title;
  };
  const title = await waitForTitle();
  assert.ok(title && title !== 'Nueva Conversación', 'title should be assigned async');
  assert.ok(String(title).length >= 3, 'title should be non-empty');

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('createFolderTool crea carpetas en allowedPaths y ModelRegistryStore persiste configuración global', async () => {
  const noPaths = await createFolderTool({ path: 'nueva' }, { allowedPaths: [] });
  assert.equal(noPaths.code, 'NO_ALLOWED_PATHS');

  const tmpDir = path.join(process.cwd(), 'data', `test_folder_global_${Date.now()}`);
  await fs.mkdir(tmpDir, { recursive: true });
  const created = await createFolderTool({ path: 'proyecto/sub' }, { allowedPaths: [tmpDir] });
  assert.equal(created.status, 'done');
  const st = await fs.stat(path.join(tmpDir, 'proyecto', 'sub'));
  assert.equal(st.isDirectory(), true);

  const store = new ModelRegistryStore(tmpDir);
  const savedGlobal = await store.updateModelSettings('global', { allowedPaths: [tmpDir], temperature: 0.4 });
  assert.equal(savedGlobal.slug, 'global');
  assert.equal(savedGlobal.allowedPaths[0], path.resolve(tmpDir));
  const reloaded = await store.getModelSettings('global');
  assert.equal(reloaded.temperature, 0.4);

  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('ChatOrchestratorService - recupera automáticamente si el 1.5B responde negativa RLHF al crear un archivo', async () => {
  const tmpSessions = path.join(process.cwd(), 'data', `test_rlhf_recover_${Date.now()}.json`);
  const sessionStore = new SessionModel(tmpSessions, '');
  await sessionStore.init();
  const session = sessionStore.create({ title: 'Test Recovery' });

  let calls = 0;
  const mockFetch = async (_url, opts) => {
    calls++;
    const body = JSON.parse(opts.body);
    if (calls === 1) {
      const enc = new TextEncoder();
      const stream = new ReadableStream({
        start(c) {
          c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Lo siento, pero no puedo ayudarte a crear un archivo en Python."}}]}\n\n'));
          c.enqueue(enc.encode('data: [DONE]\n\n'));
          c.close();
        },
      });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    if (body.stream === false) {
      return new Response(JSON.stringify({ choices: [{ message: { content: '```python\nprint("par")\n```' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Archivo creado."}}]}\n\n'));
        c.enqueue(enc.encode('data: [DONE]\n\n'));
        c.close();
      },
    });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };

  let out = '';
  const res = {
    writableEnded: false,
    setHeader() {},
    writeHead() {},
    write(chunk) { out += chunk; },
    end() { this.writableEnded = true; },
    on() {},
    off() {},
  };

  const orchestrator = new ChatOrchestratorService(sessionStore, null, { fetchClient: mockFetch });
  await orchestrator.dispatch({
    res,
    payload: {
      sessionId: session.id,
      messages: [
        { role: 'system', content: 'Eres un asistente.' },
        { role: 'user', content: 'Crea un archivo en python pares.py' },
      ],
    },
  });

  assert.ok(out.includes('event: tool_start'));
  assert.ok(out.includes('"name":"write_file"'));
  assert.ok(!out.includes('Lo siento, pero no puedo ayudarte a crear un archivo'));

  sessionStore.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

test('SessionModel - aísla conversaciones por ownerId sin mezclar admin y usuario', async () => {
  const tmpSessions = path.join(process.cwd(), 'data', `test_owner_isolation_${Date.now()}.json`);
  const store = new SessionModel(tmpSessions, '');
  await store.init();

  store.create({ title: 'Chat Admin', ownerId: 'usr_admin_001' });
  store.create({ title: 'Chat Usuario', ownerId: 'usr_usuario_001' });

  const adminList = store.list('usr_admin_001');
  const userList = store.list('usr_usuario_001');

  assert.ok(adminList.some((s) => s.title === 'Chat Admin'));
  assert.ok(!adminList.some((s) => s.title === 'Chat Usuario'));
  assert.equal(userList.length, 1);
  assert.equal(userList[0].title, 'Chat Usuario');

  store.close();
  await fs.rm(tmpSessions, { force: true }).catch(() => {});
});

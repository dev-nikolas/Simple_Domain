// Simple Domain — Ejecutores de Herramientas Locales
// Despacho seguro de herramientas con validación, timeout, truncado y fallback MCP.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  pingTool,
  lsTool,
  readFileTool,
  findPathTool,
  portScanTool,
  sshTool,
  truncateOutput,
} from './namedTools.mjs';
import { docSearchTool, docReadSectionTool, docStatsTool } from './docTools.mjs';
import { runCodeTool, editFileTool } from './codeTools.mjs';
import { writeFileTool, createFolderTool } from './fileTools.mjs';
import { executeShellTool } from './shellExecutor.mjs';
import { githubCloneRepoTool, githubDownloadFileTool } from './githubTools.mjs';
import { createDocumentInSandbox } from './documentSandbox.mjs';
import { ADMIN_ONLY_TOOLS } from './catalog.mjs';

const SKILLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../skills/documents');
const SKILL_FORMAT_MAP = {
  word: 'word',
  docx: 'word',
  pdf: 'pdf',
  excel: 'excel',
  xlsx: 'excel',
};

export async function executeTool(
  name,
  args = {},
  {
    mcpClient,
    relicMemoryStore,
    quarantineDir,
    workspaceRoot,
    allowedPaths,
    requireAllowedPaths = false,
    abortSignal,
    requestedBy,
    userRole = 'user',
  } = {}
) {
  const isAdmin = String(userRole || 'user').toLowerCase() === 'admin';
  if (ADMIN_ONLY_TOOLS.has(name) && !isAdmin) {
    return {
      content: [{ type: 'text', text: `Acceso denegado (403): la herramienta '${name}' está restringida a administradores.` }],
      isError: true,
      status: 'error',
      code: 'ERR_FORBIDDEN_TOOL',
      statusCode: 403,
    };
  }

  if (name === 'github_clone_repo') {
    const res = await githubCloneRepoTool(args);
    return { content: [{ type: 'text', text: res.output }], isError: res.status === 'error', ...res };
  }

  if (name === 'github_download_file') {
    const res = await githubDownloadFileTool(args);
    return { content: [{ type: 'text', text: res.output }], isError: res.status === 'error', ...res };
  }

  if (name === 'read_document_skill') {
    return handleReadDocumentSkill(args);
  }

  if (name === 'create_document') {
    return handleCreateDocument(args);
  }

  if (name === 'ping') {
    const res = await pingTool(args, { abortSignal, isAdmin });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      statusCode: res.statusCode,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
      command: res.command,
    };
  }

  if (name === 'ls') {
    const res = await lsTool(args, { workspaceRoot, allowedPaths, requireAllowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'read_file') {
    const res = await readFileTool(args, { workspaceRoot, allowedPaths, requireAllowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'find_path') {
    const res = await findPathTool(args, { workspaceRoot, allowedPaths, requireAllowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'run_code') {
    const res = await runCodeTool(args);
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      approvalId: res.approvalId,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'write_file') {
    const res = await writeFileTool(args, { allowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'create_folder') {
    const res = await createFolderTool(args, { allowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'edit_file') {
    const res = await editFileTool(args, { allowedPaths });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      code: res.code,
      approvalId: res.approvalId,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'port_scan') {
    const res = await portScanTool(args, { requestedBy: requestedBy || 'chat' });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      approvalId: res.approvalId,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'ssh') {
    const res = await sshTool(args, { requestedBy: requestedBy || 'chat' });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      approvalId: res.approvalId,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'doc_search') {
    const res = await docSearchTool(args, { workspaceRoot });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'doc_read_section') {
    const res = await docReadSectionTool(args, { workspaceRoot });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'doc_stats') {
    const res = await docStatsTool(args, { workspaceRoot });
    return {
      content: [{ type: 'text', text: res.output }],
      isError: res.status === 'error',
      status: res.status,
      output: res.output,
      truncated: res.truncated,
      ms: res.ms,
    };
  }

  if (name === 'relic_shell_exec') {
    const res = await executeShellTool(args.command || '', { cwd: workspaceRoot, abortSignal });
    const raw = res.status === 'completed' || res.status === 'error'
      ? (res.stdout || res.stderr || '(sin salida)')
      : (res.reason || res.error || '');
    const { text, truncated } = truncateOutput(raw);
    return {
      content: [{ type: 'text', text }],
      isError: res.status === 'error' || res.status === 'blocked',
      status: res.status === 'completed' ? 'done' : res.status,
      approvalId: res.approvalId,
      output: text,
      truncated,
      ms: res.durationMs || 0,
    };
  }

  if (mcpClient && mcpClient.isInitialized) {
    try {
      const mcpResult = await mcpClient.callTool(name, args);
      if (mcpResult) {
        if (name === 'relic_memorize' && relicMemoryStore && args.topic && args.conclusion) {
          await relicMemoryStore.add(args.topic, args.conclusion);
        }
        return mcpResult;
      }
    } catch (mcpErr) {
      console.warn(`[MCP Tool Dispatch] Servidor RELIC Rust falló para '${name}', usando fallback:`, mcpErr.message);
    }
  }

  if (name === 'read_code_file') {
    return handleReadFile(args);
  }

  if (name === 'relic_fs_modify') {
    return handleFsModify(args, quarantineDir);
  }

  if (name === 'relic_web_search') {
    return handleWebSearch(args);
  }

  if (name === 'relic_memorize') {
    return handleMemorize(args, relicMemoryStore);
  }

  return { content: [{ type: 'text', text: `Herramienta desconocida: '${name}'` }], isError: true, status: 'error' };
}

async function handleReadFile(args) {
  try {
    const filePath = path.resolve(args.path);
    const content = await fs.readFile(filePath, 'utf-8');
    const { text, truncated } = truncateOutput(content);
    return { content: [{ type: 'text', text }], isError: false, output: text, truncated };
  } catch (e) {
    return { content: [{ type: 'text', text: `Error leyendo archivo: ${e.message}` }], isError: true };
  }
}

async function handleMemorize(args, relicMemoryStore) {
  try {
    const entry = await relicMemoryStore.add(args.topic, args.conclusion);
    return {
      content: [{
        type: 'text',
        text: `[MEMORIZADO] Conclusión guardada en memoria persistente:\n- Tema: ${entry.topic}\n- Conclusión: ${entry.conclusion}\n- ID: ${entry.id}`,
      }],
      isError: false,
      entry,
    };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error en relic_memorize: ${err.message}` }], isError: true };
  }
}

async function handleFsModify(args, quarantineDir) {
  try {
    const action = (args.action || 'read').toLowerCase();
    let targetPath = args.path || '';

    if (!path.isAbsolute(targetPath)) {
      if (!targetPath.startsWith('quarantine') && !targetPath.startsWith('./quarantine')) {
        targetPath = path.join(quarantineDir || './quarantine', targetPath);
      } else {
        targetPath = path.resolve(process.cwd(), targetPath);
      }
    }

    if (action === 'read') {
      const text = await fs.readFile(targetPath, 'utf-8');
      return { content: [{ type: 'text', text }], isError: false, action, path: targetPath };
    }

    if (action === 'create' || action === 'write') {
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      const content = args.content !== undefined ? args.content : '';
      await fs.writeFile(targetPath, content, 'utf-8');
      return {
        content: [{ type: 'text', text: `[OK] Archivo guardado: ${targetPath}` }],
        isError: false,
        action,
        path: targetPath,
      };
    }

    if (action === 'mkdir') {
      await fs.mkdir(targetPath, { recursive: true });
      return { content: [{ type: 'text', text: `[OK] Directorio creado: ${targetPath}` }], isError: false, action, path: targetPath };
    }

    if (action === 'delete') {
      await fs.rm(targetPath, { recursive: true, force: true });
      return { content: [{ type: 'text', text: `[OK] Eliminado: ${targetPath}` }], isError: false, action, path: targetPath };
    }

    if (action === 'list') {
      const entries = await fs.readdir(targetPath, { withFileTypes: true });
      const summary = entries.map((e) => ({ name: e.name, type: e.isDirectory() ? 'directory' : 'file' }));
      return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }], isError: false, action, path: targetPath, entries: summary };
    }

    return { content: [{ type: 'text', text: `Acción no soportada: '${action}'.` }], isError: true };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error en relic_fs_modify: ${err.message}` }], isError: true };
  }
}

async function handleWebSearch(args) {
  try {
    const q = encodeURIComponent(args.query || '');
    const resp = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });

    if (!resp.ok) return { content: [{ type: 'text', text: `Error en búsqueda web (HTTP ${resp.status})` }], isError: true };

    const html = await resp.text();
    const results = [];
    const blocks = html.split(/class=["']result results_links/);

    for (let i = 1; i < blocks.length && results.length < 5; i++) {
      const b = blocks[i];
      const titleM = b.match(/<a[^>]*class=["']result__a["'][^>]*>([\s\S]*?)<\/a>/i);
      const snippetM = b.match(/<a[^>]*class=["']result__snippet["'][^>]*>([\s\S]*?)<\/a>/i);
      const urlM = b.match(/<a[^>]*class=["']result__url["'][^>]*href=["']([^"']+)["']/i);

      const title = titleM ? titleM[1].replace(/<[^>]+>/g, '').trim() : '';
      const snippet = snippetM ? snippetM[1].replace(/<[^>]+>/g, '').trim() : '';
      const url = urlM ? urlM[1].trim() : '';

      if (title || snippet) results.push({ title, snippet, url });
    }

    let formatted = `Resultados de búsqueda para "${args.query}":\n\n`;
    formatted += results.length === 0 ? 'Sin resultados inmediatos.' : results.map((r, i) => `### ${i + 1}. ${r.title}\n- **URL:** ${r.url}\n- **Resumen:** ${r.snippet}`).join('\n\n');
    const { text, truncated } = truncateOutput(formatted);
    return { content: [{ type: 'text', text }], isError: false, results, output: text, truncated };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error en búsqueda web: ${err.message}` }], isError: true };
  }
}

async function handleReadDocumentSkill(args) {
  const key = String(args?.format || '').trim().toLowerCase();
  const folder = SKILL_FORMAT_MAP[key];
  if (!folder) {
    return {
      content: [{ type: 'text', text: `Formato de skill inválido '${args?.format}'. Usa: word, pdf o excel.` }],
      isError: true,
      status: 'error',
    };
  }
  try {
    const skillPath = path.join(SKILLS_DIR, folder, 'SKILL.md');
    const content = await fs.readFile(skillPath, 'utf8');
    const { text, truncated } = truncateOutput(content);
    return { content: [{ type: 'text', text }], isError: false, status: 'done', format: folder, output: text, truncated };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error leyendo skill '${folder}': ${err.message}` }], isError: true, status: 'error' };
  }
}

async function handleCreateDocument(args) {
  try {
    let spec = args?.spec;
    if (typeof spec === 'string') {
      spec = JSON.parse(spec);
    }
    const res = await createDocumentInSandbox({ format: args?.format, spec });
    const text = `Documento ${res.format.toUpperCase()} generado: ${res.filename} (${res.bytes} bytes)\nEnlace de descarga (TTL 15 min): ${res.downloadUrl}`;
    return {
      content: [{ type: 'text', text }],
      isError: false,
      status: 'done',
      output: text,
      ...res,
    };
  } catch (err) {
    return {
      content: [{ type: 'text', text: `Error creando documento: ${err.message}` }],
      isError: true,
      status: 'error',
    };
  }
}

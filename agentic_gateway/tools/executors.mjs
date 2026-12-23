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
import { writeFileTool, createFolderTool, resolveAllowedPath } from './fileTools.mjs';
import { executeShellTool } from './shellExecutor.mjs';
import { githubCloneRepoTool, githubDownloadFileTool } from './githubTools.mjs';
import { createDocumentInSandbox } from './documentSandbox.mjs';
import { ADMIN_ONLY_TOOLS } from './catalog.mjs';
import { isInsideRoot } from '../services/fs/RelicFileExplorerService.mjs';

const MAX_READ_WRITE_BYTES = 5 * 1024 * 1024;
const SENSITIVE_PATH_SEGMENTS = new Set(['.env', '.ssh', '.git']);
const SENSITIVE_FILE_RE = /^(?:\.env(?:\..+)?|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$|\.(?:pem|key|p12|pfx)$/i;

function isSensitiveRelativeOrResolved(rawPath, resolvedPath) {
  for (const p of [rawPath, resolvedPath]) {
    const parts = String(p || '').replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.some((seg) => SENSITIVE_PATH_SEGMENTS.has(seg.toLowerCase()))) return true;
    const base = parts[parts.length - 1] || '';
    if (SENSITIVE_FILE_RE.test(base)) return true;
  }
  return false;
}

async function resolveWithExistingAncestor(absTarget) {
  let current = path.resolve(absTarget);
  const suffix = [];
  while (true) {
    try {
      const realExisting = await fs.realpath(current);
      return suffix.length > 0 ? path.join(realExisting, ...suffix) : realExisting;
    } catch (err) {
      if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') {
        const parent = path.dirname(current);
        if (parent === current) {
          throw new Error('Acceso denegado: no se pudo resolver la ruta dentro del sandbox.');
        }
        const seg = path.basename(current);
        if (seg === '..') {
          throw new Error('Acceso denegado: traversal no permitido.');
        }
        suffix.unshift(seg);
        current = parent;
        continue;
      }
      throw err;
    }
  }
}

async function resolveSandboxTarget(rawPath, roots, { mustExist = true, forDelete = false } = {}) {
  const input = String(rawPath ?? '').trim();
  if (!input || input.includes('\0')) {
    throw new Error('Acceso denegado: parámetro "path" vacío o inválido.');
  }
  const realRoots = [];
  for (const r of roots) {
    const clean = String(r || '').trim();
    if (!clean) continue;
    try {
      const real = mustExist ? await fs.realpath(path.resolve(clean)) : await resolveWithExistingAncestor(path.resolve(clean));
      if (!realRoots.includes(real)) realRoots.push(real);
    } catch {
      // Ignorar raíz inexistente cuando mustExist=true
    }
  }
  if (realRoots.length === 0) {
    throw new Error('Acceso denegado: no hay carpetas permitidas válidas.');
  }
  const candidate = path.isAbsolute(input) ? path.resolve(input) : path.resolve(realRoots[0], input);
  let resolved;
  if (forDelete) {
    const st = await fs.lstat(candidate).catch((err) => {
      if (err?.code === 'ENOENT') return null;
      throw err;
    });
    if (st?.isSymbolicLink()) {
      const parentReal = await fs.realpath(path.dirname(candidate));
      resolved = path.join(parentReal, path.basename(candidate));
    } else if (st) {
      resolved = await fs.realpath(candidate);
    } else {
      resolved = await resolveWithExistingAncestor(candidate);
    }
  } else if (mustExist) {
    resolved = await fs.realpath(candidate);
  } else {
    resolved = await resolveWithExistingAncestor(candidate);
  }

  if (!realRoots.some((root) => isInsideRoot(resolved, root))) {
    throw new Error('Acceso denegado: ruta fuera del sandbox permitido.');
  }
  if (isSensitiveRelativeOrResolved(input, resolved)) {
    throw new Error('Acceso denegado: ruta o archivo sensible bloqueado.');
  }
  return { resolved, roots: realRoots };
}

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
    specialistRunner = null,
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
    const rawPath = String(args?.path ?? args?.name ?? '').trim();
    let existedBefore = null; // null = unknown, true/false = known
    let resolvedHint = '';
    if (rawPath) {
      try {
        const check = await resolveAllowedPath(rawPath, allowedPaths);
        if (check?.resolved) {
          resolvedHint = check.resolved;
          const st = await fs.lstat(check.resolved).catch(() => null);
          existedBefore = st ? st.isDirectory() : false;
        }
      } catch (_err) {
        // Best-effort hint only; createFolderTool performs the real validation.
      }
    }
    const res = await createFolderTool(args, { allowedPaths });
    if (res.status === 'done') {
      const resolvedPath = resolvedHint || String(res.output || '').replace(/^Carpeta creada:\s*/i, '').trim() || rawPath;
      if (existedBefore === true) {
        res.output = `Directory already existed: ${resolvedPath}`;
      } else if (existedBefore === false) {
        res.output = `Created directory: ${resolvedPath}`;
      } else {
        // Fallback: normalize legacy Spanish message without guessing existence.
        res.output = String(res.output || '').replace(/^Carpeta creada:\s*/i, 'Created/ensured directory: ');
      }
    }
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

  if (name === 'delegate_specialist_task') {
    if (!specialistRunner || typeof specialistRunner.run !== 'function') {
      return {
        content: [{ type: 'text', text: JSON.stringify({ task_id: args?.task_id || null, status: 'failed', summary: 'SpecialistRunner no disponible.', deliverables: [], evidence: [], metrics: {}, error: 'SPECIALIST_RUNNER_UNAVAILABLE' }) }],
        isError: true,
        status: 'error',
        code: 'SPECIALIST_RUNNER_UNAVAILABLE',
        output: 'SpecialistRunner no disponible.',
      };
    }
    const receipt = await specialistRunner.run(args || {}, {
      userRole,
      activeWorkspaceRoot: workspaceRoot,
      allowedPaths,
      abortSignal,
      requestedBy,
    });
    const text = JSON.stringify(receipt);
    return {
      content: [{ type: 'text', text }],
      isError: receipt?.status === 'failed',
      status: receipt?.status === 'failed' ? 'error' : 'done',
      output: text,
      truncated: Boolean(receipt?.truncated),
      ms: Number(receipt?.metrics?.duration_ms || 0),
      receipt,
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
    return handleReadFile(args, { allowedPaths });
  }

  if (name === 'relic_fs_modify') {
    return handleFsModify(args, { quarantineDir, allowedPaths });
  }

  if (name === 'relic_web_search') {
    return handleWebSearch(args);
  }

  if (name === 'relic_memorize') {
    return handleMemorize(args, relicMemoryStore);
  }

  return { content: [{ type: 'text', text: `Herramienta desconocida: '${name}'` }], isError: true, status: 'error' };
}

async function handleReadFile(args, { allowedPaths } = {}) {
  if (!Array.isArray(allowedPaths) || allowedPaths.length === 0) {
    return {
      content: [{ type: 'text', text: 'Acceso denegado: read_code_file requiere allowedPaths configurado.' }],
      isError: true,
      status: 'error',
      code: 'NO_ALLOWED_PATHS',
    };
  }
  try {
    const { resolved } = await resolveSandboxTarget(args?.path, allowedPaths, { mustExist: true });
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      return { content: [{ type: 'text', text: 'Error leyendo archivo: la ruta no es un archivo regular.' }], isError: true, status: 'error' };
    }
    if (stat.size > MAX_READ_WRITE_BYTES) {
      return {
        content: [{ type: 'text', text: `Error leyendo archivo: tamaño excede el límite (${MAX_READ_WRITE_BYTES} bytes).` }],
        isError: true,
        status: 'error',
        code: 'ERR_FILE_TOO_LARGE',
      };
    }
    const content = await fs.readFile(resolved, 'utf-8');
    const { text, truncated } = truncateOutput(content);
    return { content: [{ type: 'text', text }], isError: false, output: text, truncated };
  } catch (e) {
    return { content: [{ type: 'text', text: `Error leyendo archivo: ${e.message}` }], isError: true, status: 'error' };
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

async function handleFsModify(args, { quarantineDir, allowedPaths } = {}) {
  try {
    const action = (args.action || 'read').toLowerCase();
    const roots = Array.isArray(allowedPaths) && allowedPaths.length > 0
      ? allowedPaths
      : [quarantineDir || path.resolve(process.cwd(), 'data', 'quarantine')];

    const mustExist = action === 'read' || action === 'list';
    const forDelete = action === 'delete' || action === 'rmdir' || action === 'rm';
    const { resolved: targetPath, roots: realRoots } = await resolveSandboxTarget(args.path, roots, { mustExist, forDelete });

    if (action === 'read') {
      const stat = await fs.stat(targetPath);
      if (!stat.isFile()) {
        return { content: [{ type: 'text', text: 'Error: la ruta no es un archivo regular.' }], isError: true, status: 'error' };
      }
      if (stat.size > MAX_READ_WRITE_BYTES) {
        return {
          content: [{ type: 'text', text: `Error: archivo excede tamaño máximo (${MAX_READ_WRITE_BYTES} bytes).` }],
          isError: true,
          status: 'error',
          code: 'ERR_FILE_TOO_LARGE',
        };
      }
      const text = await fs.readFile(targetPath, 'utf-8');
      return { content: [{ type: 'text', text }], isError: false, action, path: targetPath };
    }

    if (action === 'create' || action === 'write') {
      const content = args.content !== undefined ? String(args.content) : '';
      if (Buffer.byteLength(content, 'utf8') > MAX_READ_WRITE_BYTES) {
        return {
          content: [{ type: 'text', text: `Error: contenido excede tamaño máximo (${MAX_READ_WRITE_BYTES} bytes).` }],
          isError: true,
          status: 'error',
          code: 'ERR_FILE_TOO_LARGE',
        };
      }
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, content, 'utf-8');
      return {
        content: [{ type: 'text', text: `[OK] Archivo guardado: ${targetPath}` }],
        isError: false,
        action,
        path: targetPath,
      };
    }

    if (action === 'mkdir') {
      let existedAsDir = false;
      try {
        const st = await fs.lstat(targetPath);
        if (st.isDirectory()) {
          existedAsDir = true;
        } else {
          return {
            content: [{ type: 'text', text: `Error: path exists but is not a directory: ${targetPath}` }],
            isError: true,
            status: 'error',
            action,
            path: targetPath,
          };
        }
      } catch (err) {
        if (err?.code !== 'ENOENT') throw err;
      }
      await fs.mkdir(targetPath, { recursive: true });
      const msg = existedAsDir
        ? `Directory already existed: ${targetPath}`
        : `Created directory: ${targetPath}`;
      return { content: [{ type: 'text', text: msg }], isError: false, status: 'done', action, path: targetPath, existed: existedAsDir };
    }

    if (forDelete) {
      if (realRoots.includes(targetPath)) {
        return {
          content: [{ type: 'text', text: 'Acceso denegado: no se puede eliminar la raíz del sandbox.' }],
          isError: true,
          status: 'error',
          code: 'ERR_PATH_FORBIDDEN',
        };
      }
      let st;
      try {
        st = await fs.lstat(targetPath);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          return {
            content: [{ type: 'text', text: `Path does not exist, nothing to delete: ${targetPath}` }],
            isError: false,
            status: 'done',
            action,
            path: targetPath,
            existed: false,
            deleted: false,
          };
        }
        throw err;
      }
      const kind = st.isDirectory() ? 'directory' : (st.isSymbolicLink() ? 'symlink' : 'file');
      await fs.rm(targetPath, { recursive: st.isDirectory() && !st.isSymbolicLink(), force: false });
      return {
        content: [{ type: 'text', text: `Deleted ${kind}: ${targetPath}` }],
        isError: false,
        status: 'done',
        action,
        path: targetPath,
        existed: true,
        deleted: kind,
      };
    }

    if (action === 'list') {
      const entries = await fs.readdir(targetPath, { withFileTypes: true });
      const summary = entries.map((e) => ({ name: e.name, type: e.isDirectory() ? 'directory' : 'file' }));
      return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }], isError: false, action, path: targetPath, entries: summary };
    }

    return { content: [{ type: 'text', text: `Unsupported action: '${action}'. Supported: read, create, write, mkdir, delete, list.` }], isError: true, status: 'error' };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error in relic_fs_modify: ${err.message}` }], isError: true, status: 'error' };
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

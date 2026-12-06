// Simple Domain — Catálogo de Esquemas de Herramientas Locales y MCP
// Definición concisa de esquemas (optimizada para modelos pequeños 1.5B) + estado activo/inactivo.

import { NETWORK_WEB_TOOLS } from './schemas/networkWebTools.mjs';
import { CONSOLE_TOOLS } from './schemas/consoleTools.mjs';
import { DOCUMENT_TOOLS } from './schemas/documentTools.mjs';
import { config } from '../config.mjs';

export const DELEGATION_TOOLS = [
  {
    type: 'function',
    category: 'orchestration',
    defaultEnabled: true,
    function: {
      name: 'delegate_specialist_task',
      description: 'Delega una subtarea acotada a un especialista aislado (sesión efímera). Devuelve recibo compacto (summary<=1200, payload<=8KB). No hereda historial ni memoria del chat principal.',
      parameters: {
        type: 'object',
        properties: {
          task_id: { type: 'string', description: 'ID opcional de tarea (si se omite se genera)' },
          goal: { type: 'string', description: 'Objetivo concreto y verificable de la subtarea' },
          domain: { type: 'string', description: 'Dominio/área (ej. docs, code, research, math)' },
          inputs: {
            type: 'object',
            description: 'Insumos acotados para el especialista',
            properties: {
              doc_refs: { type: 'array', items: { type: 'string' }, description: 'Referencias de documentos/rutas' },
              snippets: { type: 'array', items: { type: 'string' }, description: 'Snippets de contexto' },
              context_notes: { type: 'string', description: 'Notas de contexto breves' },
            },
          },
          constraints: {
            type: 'object',
            properties: {
              read_only: { type: 'boolean', description: 'Por defecto true. Restringe herramientas mutantes.' },
              allowed_tools: { type: 'array', items: { type: 'string' }, description: 'Allowlist solicitada (se intersecta con política/rol).' },
              max_output_chars: { type: 'number', description: 'Límite de chars de salida (tope 1200 en summary).' },
              language: { type: 'string', description: 'Idioma de salida (ej. es).' },
            },
          },
          max_steps: { type: 'number', description: 'Máx pasos de herramienta (hard cap 8).' },
          budget: {
            type: 'object',
            properties: {
              max_tokens: { type: 'number', description: 'Tokens máx por respuesta del especialista.' },
              timeout_ms: { type: 'number', description: 'Timeout total en ms.' },
            },
          },
          output_schema: { type: 'object', description: 'Esquema JSON esperado (guía) para el resultado.' },
        },
        required: ['goal', 'domain'],
      },
    },
  },
];

export const LOCAL_TOOLS = [...NETWORK_WEB_TOOLS, ...CONSOLE_TOOLS, ...DOCUMENT_TOOLS, ...DELEGATION_TOOLS];

export const RELIC_MCP_CORE_TOOLS = new Set([
  'relic_interpret',
  'relic_verify',
  'relic_retrieve',
]);

export const RELIC_MCP_DESTRUCTIVE_TOOLS = new Set([
  'relic_rollback',
]);

export const ADMIN_ONLY_TOOLS = new Set([
  'relic_shell_exec',
  'run_code',
  'ssh',
  'port_scan',
  'relic_fs_modify',
]);

const toolEnabledOverrides = new Map();

export function getToolCategory(toolName) {
  if (RELIC_MCP_CORE_TOOLS.has(toolName) || RELIC_MCP_DESTRUCTIVE_TOOLS.has(toolName)) {
    return 'relic_mcp';
  }
  const local = LOCAL_TOOLS.find((t) => t.function.name === toolName);
  if (local?.category) return local.category;
  if (String(toolName || '').startsWith('relic_')) return 'relic_mcp';
  return 'internal';
}

export function isToolEnabled(toolName) {
  if (toolEnabledOverrides.has(toolName)) {
    return toolEnabledOverrides.get(toolName);
  }
  if (RELIC_MCP_CORE_TOOLS.has(toolName)) {
    return false; // opt-in: evitar tool-calls automáticas en chat general
  }
  if (RELIC_MCP_DESTRUCTIVE_TOOLS.has(toolName)) {
    return false;
  }
  const local = LOCAL_TOOLS.find((t) => t.function.name === toolName);
  return local ? local.defaultEnabled !== false : false;
}

export function setToolEnabled(toolName, enabled) {
  toolEnabledOverrides.set(String(toolName), Boolean(enabled));
  return isToolEnabled(toolName);
}

export async function syncConnectorStateToControlPlane(name, enabled, authHeader, fetchClient = globalThis.fetch) {
  if (!authHeader || typeof authHeader !== 'string') return false;
  const cpUrl = String(process.env.CONTROL_PLANE_URL || config.CONTROL_PLANE_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');
  try {
    const resp = await fetchClient(`${cpUrl}/api/connectors/state/${encodeURIComponent(String(name))}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({ enabled: Boolean(enabled) }),
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) {
      console.warn(`[Connectors] Control Plane PUT /api/connectors/state/${name} respondió HTTP ${resp.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[Connectors] Error sincronizando estado de ${name} con Control Plane:`, err?.message || err);
    return false;
  }
}

export function getEnabledChatTools(allTools = LOCAL_TOOLS, { userRole = 'user' } = {}) {
  const source = Array.isArray(allTools) && allTools.length > 0 ? allTools : LOCAL_TOOLS;
  const isAdmin = String(userRole || 'user').toLowerCase() === 'admin';
  const seen = new Set();
  const enabled = [];
  for (const t of source) {
    const fn = t?.function || t;
    const name = fn?.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (!isAdmin && ADMIN_ONLY_TOOLS.has(name)) continue;
    if (isToolEnabled(name)) {
      enabled.push({ type: 'function', function: fn });
    }
  }
  return enabled;
}

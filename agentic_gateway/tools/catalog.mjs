// Simple Domain — Catálogo de Esquemas de Herramientas Locales y MCP
// Definición concisa de esquemas (optimizada para modelos pequeños 1.5B) + estado activo/inactivo.

import { NETWORK_WEB_TOOLS } from './schemas/networkWebTools.mjs';
import { CONSOLE_TOOLS } from './schemas/consoleTools.mjs';

export const LOCAL_TOOLS = [...NETWORK_WEB_TOOLS, ...CONSOLE_TOOLS];

export const RELIC_MCP_CORE_TOOLS = new Set([
  'relic_interpret',
  'relic_verify',
  'relic_retrieve',
]);

export const RELIC_MCP_DESTRUCTIVE_TOOLS = new Set([
  'relic_rollback',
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
    return true;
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

export function getEnabledChatTools(allTools = LOCAL_TOOLS) {
  const source = Array.isArray(allTools) && allTools.length > 0 ? allTools : LOCAL_TOOLS;
  const seen = new Set();
  const enabled = [];
  for (const t of source) {
    const fn = t?.function || t;
    const name = fn?.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (isToolEnabled(name)) {
      enabled.push({ type: 'function', function: fn });
    }
  }
  return enabled;
}

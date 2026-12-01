// Simple Domain — Registro de Servidores MCP y Plugins Externos (SRP)
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const KNOWN_MCP_TEMPLATES = [
  {
    id: 'github',
    name: 'GitHub MCP',
    description: 'Gestiona repositorios, issues y pull requests desde el chat.',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    requiredEnv: ['GITHUB_PERSONAL_ACCESS_TOKEN'],
  },
  {
    id: 'filesystem',
    name: 'Filesystem MCP',
    description: 'Acceso avanzado a directorios locales autorizados.',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', 'C:\\Proyectos'],
    requiredEnv: [],
  },
  {
    id: 'sqlite',
    name: 'SQLite / Datos MCP',
    description: 'Consulta bases de datos SQLite locales para reportes y análisis.',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sqlite', '--db-path', 'datos.db'],
    requiredEnv: [],
  },
  {
    id: 'fetch',
    name: 'Fetch Web MCP',
    description: 'Descarga y resume páginas web y documentación externa.',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-fetch'],
    requiredEnv: [],
  },
];

export class McpRegistryStore {
  constructor(filePath = path.resolve(process.cwd(), 'data', 'mcp_servers.json')) {
    this.filePath = filePath;
    this.servers = [];
  }

  async init() {
    try {
      const raw = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      if (Array.isArray(raw)) this.servers = raw;
    } catch {
      this.servers = [];
    }
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.servers, null, 2), 'utf8');
  }

  list() {
    return { servers: this.servers, templates: KNOWN_MCP_TEMPLATES };
  }

  async add(payload = {}) {
    const name = String(payload.name || '').trim();
    const transport = payload.transport === 'http' ? 'http' : 'stdio';
    if (!name) throw new Error('El nombre del plugin/MCP es requerido.');
    if (transport === 'stdio' && !String(payload.command || '').trim()) {
      throw new Error('El campo "command" es requerido para servidores STDIO.');
    }
    if (transport === 'http' && !/^https?:\/\//i.test(String(payload.url || '').trim())) {
      throw new Error('URL HTTP/HTTPS válida requerida.');
    }
    const entry = {
      id: `mcp_${crypto.randomUUID().slice(0, 8)}`,
      name,
      transport,
      command: transport === 'stdio' ? String(payload.command).trim() : undefined,
      args: transport === 'stdio' && Array.isArray(payload.args) ? payload.args.map(String) : [],
      url: transport === 'http' ? String(payload.url).trim() : undefined,
      env: payload.env && typeof payload.env === 'object' ? payload.env : {},
      enabled: false,
      createdAt: new Date().toISOString(),
    };
    this.servers.push(entry);
    await this.persist();
    return entry;
  }

  async remove(id) {
    const before = this.servers.length;
    this.servers = this.servers.filter((s) => s.id !== id);
    if (this.servers.length === before) return false;
    await this.persist();
    return true;
  }
}

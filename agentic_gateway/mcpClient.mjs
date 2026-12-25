// agentic_gateway/mcpClient.mjs
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_PENDING_REQUESTS = 128;

export class RelicMcpClient {
  constructor(binaryPath) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const candidates = [
      binaryPath,
      process.env.RELIC_MCP_BIN,
      path.resolve(__dirname, `../relic_mcp/target/release/relic_mcp${ext}`),
      path.resolve(__dirname, `../relic_mcp/target/debug/relic_mcp${ext}`),
      path.resolve(__dirname, `../../relic_mcp/target/release/relic_mcp${ext}`),
      path.resolve(__dirname, `../../relic_mcp/target/debug/relic_mcp${ext}`),
    ].filter(Boolean);
    this.binaryPath = candidates.find(p => fs.existsSync(p)) || candidates[0];
    this.process = null;
    this.rl = null;
    this.requestId = 0;
    this.pendingRequests = new Map();
    this.tools = [];
    this.isInitialized = false;
  }

  async start() {
    return new Promise((resolve, reject) => {
      if (!fs.existsSync(this.binaryPath)) {
        this.isInitialized = false;
        return reject(new Error(`Binario no encontrado en "${this.binaryPath}". Se usarán las herramientas locales en JS.`));
      }

      try {
        this.process = spawn(this.binaryPath, [], {
          stdio: ['pipe', 'pipe', 'inherit'],
          windowsHide: true,
        });

        this.process.on('error', (err) => {
          this.isInitialized = false;
          this._rejectAllPending(err);
          reject(err);
        });

        this.process.stdin?.on('error', (err) => {
          this.isInitialized = false;
          this._rejectAllPending(err);
        });

        this.process.on('exit', (code, signal) => {
          this.isInitialized = false;
          this._closeReadline();
          this._rejectAllPending(new Error(`Proceso MCP finalizó (code=${code}, signal=${signal})`));
        });

        this.process.on('close', (code, signal) => {
          this.isInitialized = false;
          this._closeReadline();
          this._rejectAllPending(new Error(`Proceso MCP cerrado (code=${code}, signal=${signal})`));
        });

        this.rl = readline.createInterface({
          input: this.process.stdout,
          crlfDelay: Infinity,
        });

        this.rl.on('line', (line) => {
          this._handleLine(line);
        });

        // Inicializar MCP
        this.sendRequest('initialize', {})
          .then(async (initResp) => {
            console.log('[RelicMcpClient] Inicializado con éxito:', initResp.serverInfo);
            this.isInitialized = true;
            // Listar herramientas
            const toolsResp = await this.sendRequest('tools/list', {});
            this.tools = toolsResp.tools || [];
            console.log(`[RelicMcpClient] ${this.tools.length} herramientas cargadas desde RELIC.`);
            resolve(this.tools);
          })
          .catch(reject);
      } catch (e) {
        reject(e);
      }
    });
  }

  _closeReadline() {
    if (this.rl) {
      try {
        this.rl.close();
      } catch {
        // ignore
      }
      this.rl = null;
    }
  }

  _rejectAllPending(err) {
    for (const [id, entry] of this.pendingRequests.entries()) {
      if (entry.timer) clearTimeout(entry.timer);
      this.pendingRequests.delete(id);
      entry.reject(err);
    }
  }

  _handleLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      if (msg.id !== undefined && this.pendingRequests.has(msg.id)) {
        const { resolve, reject, timer } = this.pendingRequests.get(msg.id);
        if (timer) clearTimeout(timer);
        this.pendingRequests.delete(msg.id);
        if (msg.error) {
          reject(new Error(`MCP Error ${msg.error.code}: ${msg.error.message}`));
        } else {
          resolve(msg.result);
        }
      }
    } catch (e) {
      console.warn(`[RelicMcpClient] Error parseando línea JSON-RPC (len=${trimmed.length}):`, e?.message || e);
    }
  }

  sendRequest(method, params = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      if (!this.process || !this.process.stdin || this.process.stdin.destroyed) {
        return reject(new Error('Proceso MCP no está activo'));
      }

      if (this.pendingRequests.size >= MAX_PENDING_REQUESTS) {
        return reject(new Error(`MCP saturado: demasiadas peticiones pendientes (máximo ${MAX_PENDING_REQUESTS})`));
      }

      const id = ++this.requestId;
      let timer = null;
      if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
        timer = setTimeout(() => {
          if (this.pendingRequests.has(id)) {
            this.pendingRequests.delete(id);
            reject(new Error(`MCP request "${method}" excedió el timeout de ${timeoutMs}ms`));
          }
        }, timeoutMs);
        if (typeof timer.unref === 'function') timer.unref();
      }

      this.pendingRequests.set(id, { resolve, reject, timer });

      const payload = JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params,
      }) + '\n';

      this.process.stdin.write(payload, 'utf-8', (err) => {
        if (err) {
          if (timer) clearTimeout(timer);
          this.pendingRequests.delete(id);
          reject(err);
        }
      });
    });
  }

  async ping(timeoutMs = 3000) {
    if (!this.isInitialized || !this.process) {
      return {
        online: false,
        transport: 'stdio',
        latencyMs: null,
        toolsCount: this.tools.length,
      };
    }
    const t0 = Date.now();
    try {
      const resp = await this.sendRequest('tools/list', {}, timeoutMs);
      const latencyMs = Date.now() - t0;
      if (Array.isArray(resp?.tools)) {
        this.tools = resp.tools;
      }
      return {
        online: true,
        transport: 'stdio',
        latencyMs,
        toolsCount: this.tools.length,
      };
    } catch (err) {
      return {
        online: false,
        transport: 'stdio',
        latencyMs: null,
        toolsCount: this.tools.length,
        error: err.message,
      };
    }
  }

  async callTool(name, args = {}) {
    return this.sendRequest('tools/call', {
      name,
      arguments: args,
    });
  }

  getOpenAiToolsSchema() {
    return this.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema || { type: 'object', properties: {} },
      },
    }));
  }

  stop() {
    this.isInitialized = false;
    this._closeReadline();
    this._rejectAllPending(new Error('RelicMcpClient detenido'));
    if (this.process) {
      this.process.kill();
      this.process = null;
    }
  }
}


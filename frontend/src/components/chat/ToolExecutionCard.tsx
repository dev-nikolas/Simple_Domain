/**
 * Simple Domain — Tarjeta Minimalista de Ejecución de Herramientas (Estilo Referencia)
 * Cabecera colapsable limpia, bloque de comando + Salida con scroll, resultados web y expiración de aprobación (60s).
 */

import React, { useEffect, useState } from 'react';
import { ChevronRight, Globe, Loader2, AlertCircle, ShieldAlert, Terminal } from 'lucide-react';
import { useUiMode } from '../../context/UiModeContext';

interface ToolExecutionProps {
  toolName: string;
  args?: Record<string, any>;
  result?: any;
  status?: 'preparing' | 'running' | 'completed' | 'done' | 'error' | 'approval_required';
  durationMs?: number;
  truncated?: boolean;
  approvalId?: string;
  onApprove?: (approvalId: string, approved: boolean) => void;
}

function formatInputCommand(toolName: string, args?: Record<string, any>): { lang: string; cmd: string } {
  if (!args || typeof args !== 'object') return { lang: 'cmd', cmd: toolName };
  if (typeof args.command === 'string') return { lang: 'bash', cmd: args.command };
  if (toolName === 'ping' && args.host) return { lang: 'cmd', cmd: `ping ${args.count ? `-n ${args.count} ` : ''}${args.host}` };
  if (toolName === 'port_scan' && args.host) return { lang: 'tcp', cmd: `port_scan ${args.host}${args.ports ? ` --ports ${args.ports}` : ''}` };
  if (toolName === 'ssh' && args.host) return { lang: 'ssh', cmd: `ssh${args.port ? ` -p ${args.port}` : ''} ${args.user || 'user'}@${args.host} "${args.command || ''}"` };
  if (toolName === 'ls') return { lang: 'fs', cmd: `ls ${args.path || '.'}` };
  if (toolName === 'read_file' && args.path) return { lang: 'fs', cmd: `read_file ${args.path}` };
  if (toolName === 'find_path') return { lang: 'fs', cmd: `find_path "${args.name || args.query || ''}"` };
  if (toolName === 'run_code') return { lang: String(args.language || 'code'), cmd: String(args.code || '') };
  if (toolName === 'edit_file') return { lang: 'diff', cmd: `edit_file ${args.path || ''}` };
  if (toolName === 'write_file') return { lang: 'fs', cmd: `write_file ${args.path || ''}` };
  if (toolName === 'create_folder') return { lang: 'fs', cmd: `mkdir ${args.path || args.name || ''}` };
  if (toolName === 'doc_search') return { lang: 'bm25', cmd: `doc_search "${args.query || ''}" en ${args.path || ''}` };
  if (toolName === 'doc_read_section') return { lang: 'doc', cmd: `doc_read_section ${args.path || ''} [${args.start_line ?? 1}-${args.end_line ?? ''}]` };
  if (toolName === 'doc_stats') return { lang: 'doc', cmd: `doc_stats ${args.path || ''}` };
  if (toolName === 'relic_web_search') return { lang: 'web', cmd: String(args.query || '') };
  return { lang: 'json', cmd: JSON.stringify(args, null, 2) };
}

function getNaturalTitle(toolName: string, status: string, args?: Record<string, any>): string {
  const isRun = status === 'running' || status === 'preparing';
  if (toolName === 'relic_web_search') {
    const query = args?.query ? String(args.query) : '';
    return isRun ? `Buscando en la web${query ? ` ${query}` : ''}…` : `Ha buscado en la web${query ? ` · ${query}` : ''}`;
  }
  if (toolName === 'doc_search' || toolName === 'doc_read_section' || toolName === 'doc_stats') {
    return isRun ? 'Analizando documento…' : 'Analizó documento';
  }
  if (toolName === 'port_scan') return isRun ? `Escaneando puertos de ${args?.host || 'host'}…` : `Escaneó puertos de ${args?.host || 'host'}`;
  if (toolName === 'write_file') return isRun ? `Creando ${args?.path || 'archivo'}…` : `Creó archivo ${args?.path || 'archivo'}`;
  if (toolName === 'create_folder') {
    const p = String(args?.path || args?.name || 'carpeta');
    return isRun ? `Creando carpeta ${p}…` : `Creó carpeta ${p}`;
  }
  if (status === 'approval_required') return `Requiere aprobación · ${toolName}`;
  if (status === 'error') return `Falló ${toolName}`;
  return isRun ? `Ejecutando ${toolName}…` : 'Ejecutó un comando';
}

function getStatusBadge(status: NonNullable<ToolExecutionProps['status']>) {
  if (status === 'preparing' || status === 'running') {
    return { label: 'Ejecutando...', badgeClass: 'border-cyan-400/40 bg-cyan-950/40 text-cyan-400', dotClass: 'bg-cyan-400 animate-pulse' };
  }
  if (status === 'error') {
    return { label: 'Error', badgeClass: 'border-red-500/40 bg-red-950/40 text-red-400', dotClass: 'bg-red-400' };
  }
  if (status === 'approval_required') {
    return { label: 'Aprobación', badgeClass: 'border-amber-400/40 bg-amber-950/40 text-amber-300', dotClass: 'bg-amber-400 animate-pulse' };
  }
  return { label: 'Completado', badgeClass: 'border-emerald-400/40 bg-emerald-950/40 text-emerald-400', dotClass: 'bg-emerald-400' };
}

function parseWebResults(outputStr: string): Array<{ title: string; domain: string; url: string }> {
  const items: Array<{ title: string; domain: string; url: string }> = [];
  const blocks = outputStr.split(/###\s+\d+\.\s+/);
  for (let i = 1; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim());
    const title = lines[0] || '';
    const urlLine = lines.find((l) => l.startsWith('- **URL:**')) || '';
    const url = urlLine.replace('- **URL:**', '').trim();
    let domain = url;
    try {
      domain = new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
    } catch {
      domain = url.split('/')[0] || '';
    }
    if (title) items.push({ title, domain, url });
  }
  return items;
}

export const ToolExecutionCard: React.FC<ToolExecutionProps> = ({
  toolName,
  args,
  result,
  status = 'done',
  durationMs = 0,
  truncated = false,
  approvalId,
  onApprove,
}) => {
  const { isSimple } = useUiMode();
  const isPreparing = status === 'preparing';
  const isRunning = status === 'running';
  const isError = status === 'error';
  const isApproval = status === 'approval_required';
  const shouldAutoOpen = isPreparing || isRunning || isApproval || isError;

  const [isOpen, setIsOpen] = useState<boolean>(shouldAutoOpen);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);

  useEffect(() => {
    if (isPreparing || isRunning || isApproval || isError) {
      setIsOpen(true);
    } else if (status === 'done' || status === 'completed') {
      setIsOpen(false);
    }
  }, [status, isPreparing, isRunning, isApproval, isError]);

  useEffect(() => {
    if (!isApproval) return;
    setSecondsLeft(60);
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [isApproval, approvalId]);

  const { lang, cmd } = formatInputCommand(toolName, args);
  const title = getNaturalTitle(toolName, status, args);
  const statusBadge = getStatusBadge(status);

  const outputStr =
    result === undefined || result === null
      ? ''
      : typeof result === 'string'
      ? result
      : JSON.stringify(result, null, 2);

  const webItems = toolName === 'relic_web_search' && !isError ? parseWebResults(outputStr) : [];

  return (
    <details
      open={isOpen}
      onToggle={(e) => setIsOpen(e.currentTarget.open)}
      className={`my-1.5 rounded-lg text-xs font-sans transition-colors ${
        isError
          ? 'border border-red-500/60 bg-[#120b0e]'
          : isApproval
          ? 'border border-amber-500/50 bg-[#12100a]'
          : 'border border-[#232736] bg-[#0B0D14]'
      }`}
    >
      <summary className="list-none flex items-center justify-between gap-2 px-3 py-2 cursor-pointer select-none text-gray-300 hover:text-white transition-colors">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {isPreparing || isRunning ? (
            <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
          ) : isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          ) : isApproval ? (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          ) : toolName === 'relic_web_search' ? (
            <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}

          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0B0D14] border border-[#232736] font-mono text-[11px] shrink-0">
            <span className="text-gray-400">Conector usado:</span>
            <span className={isRunning || isPreparing ? 'text-cyan-400 font-semibold' : isError ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {toolName}
            </span>
          </span>

          <span className={`truncate font-medium ${isError ? 'text-red-300' : 'text-gray-200'}`}>
            {title}
          </span>
          <ChevronRight
            className={`w-3.5 h-3.5 text-gray-500 shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-2">
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-mono text-[10px] uppercase tracking-wider ${statusBadge.badgeClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`} />
            {statusBadge.label}
          </span>
          {!isSimple && (
            <span className="text-[11px] font-mono text-gray-500">
              {isRunning || isPreparing ? 'en curso' : isApproval ? `${secondsLeft}s` : `${durationMs} ms`}
            </span>
          )}
        </div>
      </summary>

      {(!isSimple || webItems.length > 0 || isError || isApproval) && (
      <div className="px-3 pb-3 pt-1 space-y-2 border-t border-[#1e2232]/80">
        {webItems.length > 0 ? (
          <div className="divide-y divide-[#1b1f2e] rounded-md border border-[#1f2435] bg-[#090b11]">
            {webItems.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                <span className="text-gray-200 truncate">{item.title}</span>
                <span className="text-[11px] font-mono text-gray-500 shrink-0">{item.domain}</span>
              </div>
            ))}
          </div>
        ) : isSimple ? (
          <>
            {isError && (
              <div role="alert" className="text-[12px] text-red-200/90">
                Ocurrió un problema al usar este conector.
              </div>
            )}
            {isError && outputStr.includes('No se ha establecido ninguna carpeta') && (
              <button
                type="button"
                onClick={() => {
                  const target = window.location.pathname.startsWith('/user')
                    ? '/user/models?configure=global'
                    : '/admin/models?configure=global';
                  window.history.pushState({}, '', target);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer"
              >
                Configurar ruta →
              </button>
            )}
          </>
        ) : (
          <>
            <div className="rounded-md bg-[#07080d] border border-[#1d2130] overflow-hidden">
              <div className="px-2.5 py-1 text-[10px] font-mono text-gray-500 border-b border-[#171a26]">
                {lang}
              </div>
              <pre className="p-2.5 text-[11px] font-mono text-emerald-300/90 overflow-x-auto whitespace-pre-wrap">
                {cmd}
              </pre>
            </div>

            {(outputStr || isRunning) && (
              <div role={isError ? 'alert' : undefined} className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-gray-500">
                  <span>Salida</span>
                  {truncated && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/30">
                      salida recortada
                    </span>
                  )}
                </div>
                <pre
                  className={`p-2.5 rounded-md border text-[11px] font-mono overflow-x-auto whitespace-pre-wrap max-h-52 overflow-y-auto ${
                    isError
                      ? 'bg-red-950/30 border-red-500/40 text-red-200'
                      : 'bg-[#07080d] border-[#1d2130] text-gray-300'
                  }`}
                >
                  {outputStr
                    ? outputStr.split('\n').map((line, i) => {
                        const isAdd = line.startsWith('+ ');
                        const isDel = line.startsWith('- ');
                        return (
                          <span
                            key={i}
                            className={`block ${isAdd ? 'bg-emerald-950/50 text-emerald-300' : isDel ? 'bg-red-950/50 text-red-300' : ''}`}
                          >
                            {line}
                          </span>
                        );
                      })
                    : 'Esperando salida…'}
                </pre>
                {isError && outputStr.includes('No se ha establecido ninguna carpeta') && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = window.location.pathname.startsWith('/user')
                        ? '/user/models?configure=global'
                        : '/admin/models?configure=global';
                      window.history.pushState({}, '', target);
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }}
                    className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer"
                  >
                    Configurar ruta →
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {isApproval && approvalId && onApprove && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#232736]">
            <span className="text-[11px] text-amber-300/90 font-mono">
              {secondsLeft > 0
                ? `Se rechazará automáticamente en ${secondsLeft}s`
                : 'Solicitud expirada (rechazada por defecto)'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={secondsLeft === 0}
                onClick={() => onApprove(approvalId, false)}
                className="px-3 py-1 rounded bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                Rechazar
              </button>
              <button
                type="button"
                disabled={secondsLeft === 0}
                onClick={() => onApprove(approvalId, true)}
                className="px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Aprobar
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </details>
  );
};

export default ToolExecutionCard;

/**
 * Simple Domain — Tarjeta de Ejecución de Herramientas MCP / RELIC
 * Renderizado desacoplado de llamadas a herramientas con acordeón de inspección JSON.
 */

import React, { useState } from 'react';
import { Wrench, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';

interface ToolExecutionProps {
  toolName: string;
  args?: Record<string, any>;
  result?: any;
  status?: 'preparing' | 'running' | 'completed' | 'error' | 'approval_required';
  durationMs?: number;
  approvalId?: string;
  onApprove?: (approvalId: string, approved: boolean) => void;
}

export const ToolExecutionCard: React.FC<ToolExecutionProps> = ({
  toolName,
  args,
  result,
  status = 'completed',
  durationMs = 24,
  approvalId,
  onApprove,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(
    status === 'preparing' || status === 'running' || status === 'approval_required'
  );
  const isPreparing = status === 'preparing';
  const isRunning = status === 'running';
  const isError = status === 'error';
  const isApproval = status === 'approval_required';
  const isDone = status === 'completed' || isError;
  const shellCommand = typeof args?.command === 'string' ? args.command : null;

  const phaseIndex = isPreparing ? 1 : isRunning || isApproval ? 2 : 3;

  const headerTitle = isPreparing
    ? `Preparando comando${shellCommand ? `: ${shellCommand}` : '...'}`
    : isApproval
    ? `Esperando aprobación${shellCommand ? `: ${shellCommand}` : ` · ${toolName}`}`
    : shellCommand
    ? isRunning
      ? `Ejecutando: ${shellCommand}`
      : isError
      ? `Error: ${shellCommand}`
      : `Ejecutó un comando · ${shellCommand}`
    : toolName;

  return (
    <div className="my-2 rounded-lg border border-[#232736] bg-[#090a0f] text-xs font-mono overflow-hidden shadow-md">
      <div
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center justify-between px-3.5 py-2 bg-[#0e1017] hover:bg-[#141620] cursor-pointer select-none transition-colors border-b border-[#232736]/60"
      >
        <div className="flex items-center space-x-2.5 min-w-0">
          {isPreparing || isRunning ? (
            <Loader2 className="w-3.5 h-3.5 text-cyber-red animate-spin shrink-0" />
          ) : isApproval ? (
            <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
          ) : isError ? (
            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-cyber-red shrink-0" />
          )}

          <div className="flex items-center space-x-1.5 min-w-0">
            <Wrench className="w-3 h-3 text-cyber-red shrink-0" />
            <span className="font-bold text-gray-200 truncate">{headerTitle}</span>
          </div>

          <span className="text-[10px] text-gray-500 shrink-0">
            {isPreparing ? 'Preparando...' : isRunning ? 'En vivo...' : isApproval ? 'Pendiente' : `// ${durationMs}ms`}
          </span>
        </div>

        <div className="flex items-center space-x-2 text-gray-400 shrink-0">
          <span className="text-[10px] uppercase font-sans">
            {isOpen ? 'Ocultar' : 'Inspeccionar'}
          </span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </div>

      {/* Indicador de 3 fases */}
      <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#0b0d13] border-b border-[#232736]/50 text-[10px] text-gray-400">
        <span className={phaseIndex === 1 ? 'text-cyber-red font-bold' : 'text-gray-300'}>
          1. Preparando comando
        </span>
        <span className="text-gray-600">→</span>
        <span
          className={
            phaseIndex === 2
              ? isApproval
                ? 'text-amber-400 font-bold'
                : 'text-cyber-red font-bold'
              : phaseIndex > 2
              ? 'text-gray-300'
              : 'text-gray-600'
          }
        >
          2. {isApproval ? 'Esperando aprobación' : 'Ejecutando'}
        </span>
        <span className="text-gray-600">→</span>
        <span
          className={
            isDone
              ? isError
                ? 'text-red-400 font-bold'
                : 'text-green-400 font-bold'
              : 'text-gray-600'
          }
        >
          3. {isError ? 'Error' : 'Completado'}
        </span>
      </div>

      {isOpen && (
        <div className="p-3 bg-black/60 space-y-2 text-[11px] border-t border-[#232736]/60">
          {args && (
            <div>
              <span className="text-gray-400 text-[10px] uppercase block mb-1">
                Argumentos:
              </span>
              <pre className="p-2 rounded bg-white/5 border border-white/10 text-red-300 overflow-x-auto whitespace-pre-wrap">
                {typeof args === 'string' ? args : JSON.stringify(args, null, 2)}
              </pre>
            </div>
          )}

          {result && (
            <div>
              <span className="text-gray-400 text-[10px] uppercase block mb-1">
                Resultado MCP:
              </span>
              <pre className="p-2 rounded bg-black/50 border border-[#232736] text-gray-300 overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
                {typeof result === 'string' ? result : JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}

          {isApproval && approvalId && onApprove && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#232736]">
              <button
                type="button"
                onClick={() => onApprove(approvalId, false)}
                className="px-3 py-1 rounded bg-white/5 hover:bg-white/10 text-gray-300 font-bold cursor-pointer"
              >
                Rechazar
              </button>
              <button
                type="button"
                onClick={() => onApprove(approvalId, true)}
                className="px-3 py-1 rounded bg-cyber-red hover:bg-cyber-red-bright text-white font-bold cursor-pointer"
              >
                Aprobar y Ejecutar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ToolExecutionCard;

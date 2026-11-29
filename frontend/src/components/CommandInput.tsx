/**
 * Simple Domain — CommandInput (RELIC Cyberpunk HUD Command Console)
 * Principio de Responsabilidad Única (SRP): Entrada táctica de usuario, selector de modo [CHAT] // [TASK] y despacho de instrucciones.
 */

import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Square, Terminal } from 'lucide-react';
import { OperationsMenu } from './OperationsMenu';
import { ModelSelector } from './ModelSelector';
import { InstalledRelicModel } from '../types/models';

export type CommandMode = 'chat' | 'task';

interface CommandInputProps {
  onSubmitCommand?: (text: string) => void;
  onStopGeneration?: () => void;
  onFileSelected?: (file: File) => void;
  isProcessing?: boolean;
  isGatewayOffline?: boolean;
  models?: InstalledRelicModel[];
  activeModel?: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  isSwitchingModel?: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  mode?: CommandMode;
  onModeChange?: (mode: CommandMode) => void;
}

export const CommandInput: React.FC<CommandInputProps> = ({
  onSubmitCommand,
  onStopGeneration,
  onFileSelected,
  isProcessing = false,
  isGatewayOffline = false,
  models = [],
  activeModel = null,
  activeDraftModelId = null,
  isSwitchingModel = false,
  onSelectModel,
  onOpenModelsHub,
  mode: controlledMode,
  onModeChange,
}) => {
  const [inputVal, setInputVal] = useState<string>('');
  const [internalMode, setInternalMode] = useState<CommandMode>('chat');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeMode = controlledMode ?? internalMode;
  const setMode = (next: CommandMode) => {
    if (onModeChange) {
      onModeChange(next);
    } else {
      setInternalMode(next);
    }
  };

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 180)}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [inputVal]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed || isProcessing) return;

    if (onSubmitCommand) {
      onSubmitCommand(trimmed);
      setInputVal('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.focus();
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSubmit = inputVal.trim().length > 0 && !isProcessing;

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 py-2 relative z-30 font-sans">
      <form
        onSubmit={handleSubmit}
        className="group relative flex flex-col bg-[#0b0d14] border border-[#232736] focus-within:border-cyber-red focus-within:shadow-cyber-red-sm transition-all duration-150 px-3.5 py-2.5 rounded-none overflow-visible shadow-xl shadow-black/70"
      >
        {/* Top-left & Bottom-right angular Cyberpunk HUD corner brackets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-cyber-red"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-cyber-red/60"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyber-red/60"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-cyber-red"
        />

        {/* Top technical HUD header strip */}
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-gray-500 pb-1.5 mb-1 border-b border-[#232736]/70 select-none">
          <span className="flex items-center gap-1.5 text-cyber-red font-bold">
            <Terminal className="w-3 h-3 text-cyber-red shrink-0" />
            <span>/// RELIC_CMD_CONSOLE // {activeMode === 'task' ? 'MODO_TAREA_AUTONOMA' : 'MODO_INFERENCIA_CHAT'}</span>
          </span>
          <span className="hidden sm:inline text-[9px] text-gray-500">
            {isGatewayOffline ? '[LINK: OFFLINE :3000]' : '[SHIFT+ENTER // NUEVA LÍNEA]'}
          </span>
        </div>

        <label htmlFor="command-input" className="sr-only">
          Instrucción para RELIC
        </label>
        <textarea
          id="command-input"
          ref={textareaRef}
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder={
            isGatewayOffline
              ? '>>> GATEWAY DESCONECTADO (:3000) — ESPERANDO ENLACE...'
              : activeMode === 'task'
              ? '>>> INGRESA DIRECTIVA DE TAREA AUTÓNOMA PARA RELIC...'
              : '>>> INGRESA CONSULTA O COMANDO PARA RELIC...'
          }
          className="w-full bg-transparent px-1.5 py-1.5 font-mono text-xs sm:text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none resize-none leading-relaxed select-text cursor-text min-h-[44px] max-h-[180px] overflow-y-auto"
        />

        {/* Barra de herramientas inferior: + / [CHAT] // [TASK] / ModelSelector / Send */}
        <div className="flex items-center justify-between pt-2 mt-1 gap-2 border-t border-[#232736]/60">
          {/* Lado izquierdo: Botón (+) y selector técnico [CHAT] // [TASK] */}
          <div className="flex items-center gap-2 min-w-0">
            <OperationsMenu onFileSelected={onFileSelected} isProcessing={isProcessing} />

            <div
              role="group"
              aria-label="Modo de interacción"
              className="inline-flex items-center bg-[#050508] border border-[#232736] rounded-none text-[11px] font-mono uppercase tracking-wider"
            >
              <button
                type="button"
                onClick={() => setMode('chat')}
                className={`px-2.5 py-1 rounded-none transition-all cursor-pointer font-bold ${
                  activeMode === 'chat'
                    ? 'bg-cyber-red text-white shadow-cyber-red-sm'
                    : 'text-gray-400 hover:text-white hover:bg-[#141724]'
                }`}
              >
                [CHAT]
              </button>
              <span className="px-1 text-[10px] text-gray-600 select-none">//</span>
              <button
                type="button"
                onClick={() => setMode('task')}
                className={`px-2.5 py-1 rounded-none transition-all cursor-pointer font-bold ${
                  activeMode === 'task'
                    ? 'bg-cyber-red text-white shadow-cyber-red-sm'
                    : 'text-gray-400 hover:text-white hover:bg-[#141724]'
                }`}
              >
                [TASK]
              </button>
            </div>
          </div>

          {/* Lado derecho: ModelSelector + Botón Enviar/Detener */}
          <div className="shrink-0 flex items-center gap-2">
            {onSelectModel && onOpenModelsHub && (
              <div className="min-w-0 max-w-[140px] xs:max-w-[170px] sm:max-w-[230px]">
                <ModelSelector
                  models={models}
                  activeModel={activeModel}
                  activeDraftModelId={activeDraftModelId}
                  isSwitching={isSwitchingModel}
                  onSelectModel={onSelectModel}
                  onOpenModelsHub={onOpenModelsHub}
                />
              </div>
            )}

            {isProcessing ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Detener respuesta"
                title="Detener respuesta"
                className="h-9 px-3 rounded-none cut-corner-xs flex items-center justify-center gap-1.5 bg-[#15080c] border border-cyber-red text-cyber-red hover:bg-cyber-red hover:text-white transition-all shrink-0 cursor-pointer font-mono text-[11px] font-bold uppercase tracking-wider"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">ABORT</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit}
                aria-label="Enviar instrucción"
                className={`h-9 px-3 rounded-none cut-corner-xs flex items-center justify-center gap-1.5 transition-all shrink-0 font-mono text-[11px] font-bold uppercase tracking-wider ${
                  canSubmit
                    ? 'bg-cyber-red text-white border border-cyber-red hover:bg-cyber-red-bright shadow-cyber-red-sm cursor-pointer'
                    : 'bg-[#10121b] border border-[#232736] text-gray-600 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">EXEC</span>
                <ArrowUp className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

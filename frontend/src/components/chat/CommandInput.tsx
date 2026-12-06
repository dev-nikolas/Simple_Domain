/**
 * Simple Domain — CommandInput (RELIC Cyberpunk HUD Command Console)
 * Principio de Responsabilidad Única (SRP): Entrada táctica de usuario, estado de calentamiento y despacho de instrucciones.
 */

import React, { useState, useRef, useEffect } from 'react';
import { AlertTriangle, ArrowUp, Flame, Loader2, Square, Terminal } from 'lucide-react';
import { OperationsMenu } from '../settings/OperationsMenu';
import { ModelSelector } from './ModelSelector';
import { InstalledRelicModel } from '../../types/models';
import { useUiMode } from '../../context/UiModeContext';

interface CommandInputProps {
  onSubmitCommand?: (text: string) => void;
  onStopGeneration?: () => void;
  onFileSelected?: (file: File) => void;
  isProcessing?: boolean;
  isGatewayOffline?: boolean;
  engineOnline?: boolean;
  engineWarmedUp?: boolean;
  isWarmingUp?: boolean;
  onWarmupModel?: () => void;
  isAdminMode?: boolean;
  models?: InstalledRelicModel[];
  activeModel?: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  isSwitchingModel?: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  chatDisabledReason?: string | null;
}

export const CommandInput: React.FC<CommandInputProps> = ({
  onSubmitCommand,
  onStopGeneration,
  onFileSelected,
  isProcessing = false,
  isGatewayOffline = false,
  engineOnline = true,
  engineWarmedUp = true,
  isWarmingUp = false,
  onWarmupModel,
  isAdminMode = false,
  models = [],
  activeModel = null,
  activeDraftModelId = null,
  isSwitchingModel = false,
  onSelectModel,
  onOpenModelsHub,
  chatDisabledReason = null,
}) => {
  const [inputVal, setInputVal] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { isSimple } = useUiMode();

  const isWarmupBlocking = Boolean(onWarmupModel) && (isWarmingUp || (isAdminMode && engineOnline && !engineWarmedUp));
  const isGateBlocked = Boolean(chatDisabledReason);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 44), 180)}px`;
  }, [inputVal]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed || isProcessing || isWarmupBlocking || isGateBlocked || !onSubmitCommand) return;
    onSubmitCommand(trimmed);
    setInputVal('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSubmit = inputVal.trim().length > 0 && !isProcessing && !isWarmupBlocking && !isGateBlocked;

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] relative z-30 font-sans min-w-0">
      {chatDisabledReason && (
        <div
          role="alert"
          className="mb-2.5 px-3.5 py-2.5 bg-amber-950/40 border border-amber-500/50 text-amber-200 text-xs font-mono flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{chatDisabledReason}</span>
        </div>
      )}
      <form
        onSubmit={handleSubmit}
        className="group relative flex flex-col bg-[#0b0d14] border border-[#232736] focus-within:border-cyber-red focus-within:shadow-cyber-red-sm transition-all duration-150 px-3.5 py-2.5 rounded-none overflow-visible shadow-xl shadow-black/70 min-w-0"
      >
        <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-cyber-red" />
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-cyber-red/60" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyber-red/60" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-cyber-red" />

        <div className="flex items-center justify-between text-[10px] font-mono text-gray-500 pb-1.5 mb-1 border-b border-[#232736]/70 select-none">
          <span className="flex items-center gap-1.5 text-gray-400">
            <Terminal className="w-3 h-3 text-cyber-red shrink-0" />
            <span>Mensaje</span>
          </span>
          <span className="hidden sm:inline text-[9px] text-gray-500">
            {isGatewayOffline ? 'Sin conexión con el gateway' : 'Shift+Enter para nueva línea'}
          </span>
        </div>

        <label htmlFor="command-input" className="sr-only">Mensaje</label>
        <textarea
          id="command-input"
          ref={textareaRef}
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isWarmupBlocking || isGateBlocked}
          rows={1}
          placeholder={
            chatDisabledReason
              ? 'Chat deshabilitado: no hay modelos activos o habilitados.'
              : isGatewayOffline
              ? 'Gateway desconectado. Esperando conexión...'
              : isWarmupBlocking
              ? 'Calentando modelo, espera un momento...'
              : 'Escribe un mensaje…'
          }
          className="w-full bg-transparent px-1.5 py-1.5 font-mono text-[16px] md:text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none resize-none leading-relaxed select-text cursor-text min-h-[44px] max-h-[180px] overflow-y-auto disabled:opacity-60 disabled:cursor-not-allowed"
        />

        <div className="flex items-center justify-between pt-2 mt-1 gap-2 border-t border-[#232736]/60 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <OperationsMenu onFileSelected={onFileSelected} isProcessing={isProcessing} />
            {isWarmupBlocking ? (
              <button
                type="button"
                onClick={onWarmupModel}
                disabled={isWarmingUp || !onWarmupModel}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[44px] min-w-[44px] bg-amber-950/30 border border-amber-500/40 text-amber-300 text-[11px] font-mono font-semibold cursor-wait disabled:opacity-90"
              >
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                <span>Calentando modelo…</span>
              </button>
            ) : engineOnline && onWarmupModel ? (
              <button
                type="button"
                onClick={onWarmupModel}
                title="Recalentar el modelo en memoria"
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[44px] min-w-[44px] bg-[#050508] border border-[#232736] hover:border-emerald-500/50 text-emerald-400 text-[11px] font-mono transition-colors cursor-pointer"
              >
                <Flame className="w-3 h-3 shrink-0" />
                <span>Listo</span>
              </button>
            ) : null}
          </div>

          <div className="shrink-0 flex items-center gap-2 min-w-0">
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
                className="min-h-[44px] min-w-[44px] px-3 rounded-none cut-corner-xs flex items-center justify-center gap-1.5 bg-[#15080c] border border-cyber-red text-cyber-red hover:bg-cyber-red hover:text-white transition-all shrink-0 cursor-pointer font-mono text-[11px] font-bold uppercase tracking-wider"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="hidden sm:inline">{isSimple ? 'Detener' : 'ABORT'}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit}
                aria-label={isSimple ? 'Enviar mensaje' : 'Enviar instrucción'}
                className={`min-h-[44px] min-w-[44px] px-3 rounded-none cut-corner-xs flex items-center justify-center gap-1.5 transition-all shrink-0 font-mono text-[11px] font-bold uppercase tracking-wider ${
                  canSubmit
                    ? 'bg-cyber-red text-white border border-cyber-red hover:bg-cyber-red-bright shadow-cyber-red-sm cursor-pointer'
                    : 'bg-[#10121b] border border-[#232736] text-gray-600 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">{isSimple ? 'Enviar' : 'EXEC'}</span>
                <ArrowUp className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

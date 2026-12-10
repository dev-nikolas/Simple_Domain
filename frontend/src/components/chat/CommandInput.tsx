/**
 * Simple Domain — CommandInput (Material 3 Dark Pill Composer)
 * Entrada de usuario estilo Google Gemini, estado de calentamiento y despacho de instrucciones.
 */

import React, { useState, useRef, useEffect } from 'react';
import { AlertTriangle, ArrowUp, Flame, Loader2, Square } from 'lucide-react';
import { OperationsMenu } from '../settings/OperationsMenu';
import { ModelSelector } from './ModelSelector';
import { InstalledRelicModel } from '../../types/models';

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
  dropdownDirection?: 'up' | 'down';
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
  dropdownDirection = 'up',
}) => {
  const [inputVal, setInputVal] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] relative z-30 font-sans min-w-0">
      {chatDisabledReason && (
        <div
          role="alert"
          className="mb-2.5 px-4 py-2.5 rounded-2xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{chatDisabledReason}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="group relative flex flex-col bg-surface-alt2 border border-white/10 focus-within:border-accent/50 transition-all duration-200 px-4 pt-3 pb-2.5 rounded-3xl overflow-visible shadow-cyber-panel min-w-0"
      >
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
              ? 'Gateway desconectado. Esperando conexión…'
              : isWarmupBlocking
              ? 'Calentando modelo, espera un momento…'
              : 'Escribe un mensaje…'
          }
          className="w-full bg-transparent px-1 py-1 font-sans text-[15px] md:text-sm text-ink-primary placeholder:text-gray-400 focus:outline-none resize-none leading-relaxed select-text cursor-text min-h-[44px] max-h-[180px] overflow-y-auto disabled:opacity-60 disabled:cursor-not-allowed"
        />

        <div className="flex items-center justify-between pt-2 mt-1 gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <OperationsMenu onFileSelected={onFileSelected} isProcessing={isProcessing} />
            {isWarmupBlocking ? (
              <button
                type="button"
                onClick={onWarmupModel}
                disabled={isWarmingUp || !onWarmupModel}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium cursor-wait disabled:opacity-90"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Calentando modelo…</span>
              </button>
            ) : engineOnline && onWarmupModel ? (
              <button
                type="button"
                onClick={onWarmupModel}
                title="Recalentar el modelo en memoria"
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-full bg-white/[0.04] border border-white/10 hover:border-emerald-500/40 text-emerald-300 text-xs font-medium transition-colors cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 shrink-0" />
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
                  dropdownDirection={dropdownDirection}
                />
              </div>
            )}

            {isProcessing ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Detener respuesta"
                title="Detener respuesta"
                className="h-9 px-3.5 rounded-full flex items-center justify-center gap-1.5 bg-accent-muted hover:bg-accent text-white transition-colors shrink-0 cursor-pointer text-xs font-medium shadow-sm"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Detener</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSubmit}
                aria-label="Enviar mensaje"
                title="Enviar mensaje"
                className={`h-9 w-9 sm:w-auto sm:px-3.5 rounded-full flex items-center justify-center gap-1.5 transition-colors shrink-0 text-xs font-medium ${
                  canSubmit
                    ? 'bg-accent-muted hover:bg-accent text-white shadow-sm cursor-pointer'
                    : 'bg-white/[0.06] text-gray-500 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">Enviar</span>
                <ArrowUp className="h-4 w-4 stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

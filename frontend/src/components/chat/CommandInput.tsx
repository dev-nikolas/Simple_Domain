/**
 * Simple Domain — CommandInput (Material 3 Dark Pill Composer)
 * Entrada de usuario estilo Google Gemini, estado de calentamiento y despacho de instrucciones.
 */

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUp, Square } from 'lucide-react';
import { OperationsMenu } from '../settings/OperationsMenu';
import { ModelSelector } from './ModelSelector';
import { CommandInputWarmupPill } from './CommandInputWarmupPill';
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
  onSubmitCommand, onStopGeneration, onFileSelected, isProcessing = false, isGatewayOffline = false,
  engineOnline = true, engineWarmedUp = true, isWarmingUp = false, onWarmupModel, isAdminMode = false,
  models = [], activeModel = null, activeDraftModelId = null, isSwitchingModel = false,
  onSelectModel, onOpenModelsHub, chatDisabledReason = null, dropdownDirection = 'up',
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
    if (textareaRef.current) { textareaRef.current.style.height = 'auto'; textareaRef.current.focus(); }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  };

  const canSubmit = inputVal.trim().length > 0 && !isProcessing && !isWarmupBlocking && !isGateBlocked;

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] relative z-30 font-sans min-w-0">
      {chatDisabledReason && (
        <div role="alert" className="mb-2.5 px-4 py-2.5 rounded-card bg-relic-warn-subtle border border-transparent text-relic-warn text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-relic-warn shrink-0" />
          <span>{chatDisabledReason}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="group relative flex flex-col glass-surface-1 border border-relic-border focus-within:border-relic-accent transition-all duration-200 px-4 pt-3 pb-2.5 rounded-card overflow-visible shadow-cyber-panel min-w-0">
        <label htmlFor="command-input" className="sr-only">Mensaje</label>
        <textarea
          id="command-input"
          data-testid="chat-input"
          ref={textareaRef}
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isWarmupBlocking || isGateBlocked}
          rows={1}
          placeholder={chatDisabledReason ? 'Chat deshabilitado: no hay modelos activos o habilitados.' : isGatewayOffline ? 'Servidor desconectado. Esperando conexión…' : isWarmupBlocking ? 'Precargando modelo, espera un momento…' : 'Escribe un mensaje…'}
          className="w-full bg-transparent px-1 py-1 font-sans text-sm md:text-sm text-relic-text placeholder:text-relic-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg rounded-control resize-none leading-relaxed select-text cursor-text min-h-[44px] max-h-[180px] overflow-y-auto disabled:opacity-60 disabled:cursor-not-allowed"
        />

        <div className="flex items-center justify-between pt-2 mt-1 gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <OperationsMenu onFileSelected={onFileSelected} isProcessing={isProcessing} />
            <CommandInputWarmupPill isWarmupBlocking={isWarmupBlocking} isWarmingUp={isWarmingUp} engineOnline={engineOnline} onWarmupModel={onWarmupModel} />
          </div>

          <div className="shrink-0 flex items-center gap-2 min-w-0">
            {onSelectModel && onOpenModelsHub && (
              <div className="min-w-0 max-w-[140px] xs:max-w-[170px] sm:max-w-[230px]">
                <ModelSelector models={models} activeModel={activeModel} activeDraftModelId={activeDraftModelId} isSwitching={isSwitchingModel} onSelectModel={onSelectModel} onOpenModelsHub={onOpenModelsHub} dropdownDirection={dropdownDirection} />
              </div>
            )}

            {isProcessing ? (
              <button type="button" data-testid="chat-stop-btn" onClick={onStopGeneration} aria-label="Detener respuesta" title="Detener respuesta" className="h-9 px-4 rounded-control flex items-center justify-center gap-1.5 bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text border border-relic-border transition-colors shrink-0 cursor-pointer text-xs font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg">
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Detener</span>
              </button>
            ) : (
              <button type="submit" data-testid="chat-send-btn" disabled={!canSubmit} aria-label="Enviar mensaje" title="Enviar mensaje" className={`h-9 w-9 sm:w-auto sm:px-4 rounded-control flex items-center justify-center gap-1.5 transition-colors shrink-0 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${canSubmit ? 'bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg shadow-sm cursor-pointer' : 'bg-relic-surface-2 text-relic-muted opacity-60 cursor-not-allowed'}`}>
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

import React from 'react';
import { ArrowRight, Code2, Cpu, FileSearch, Sparkles } from 'lucide-react';
import { CommandInput, CommandMode } from '../../components/chat/CommandInput';
import { InstalledRelicModel } from '../../../types/models';

const QUICK_SUGGESTIONS = [
  {
    code: 'DIR_01 // ARCH_AUDIT',
    icon: Code2,
    label: 'Analiza este código y sugiere mejoras de arquitectura',
    prompt: 'Analiza este código y sugiere mejoras de arquitectura y rendimiento.',
  },
  {
    code: 'DIR_02 // DOC_SYNTH',
    icon: FileSearch,
    label: 'Resume los puntos clave de un documento técnico',
    prompt: 'Ayúdame a resumir y estructurar los puntos clave de un documento técnico.',
  },
  {
    code: 'DIR_03 // AUTO_PIPE',
    icon: Sparkles,
    label: 'Diseña un plan paso a paso para automatizar una tarea',
    prompt: 'Diseña un plan paso a paso para automatizar mi flujo de trabajo.',
  },
];

interface HomeEmptyHeroSectionProps {
  commandMode: CommandMode;
  onModeChange: (mode: CommandMode) => void;
  isGenerating: boolean;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  isGatewayOffline: boolean;
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId: string | null;
  engineOnline: boolean;
  isSwitchingModel: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
}

export const HomeEmptyHeroSection: React.FC<HomeEmptyHeroSectionProps> = ({
  commandMode,
  onModeChange,
  isGenerating,
  onSendMessage,
  onStopGeneration,
  isGatewayOffline,
  models,
  activeModel,
  activeDraftModelId,
  engineOnline,
  isSwitchingModel,
  onSelectModel,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
}) => (
  <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 relative z-10 overflow-y-auto">
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
      <div className="w-full mb-5 bg-[#0b0d14] border border-[#232736] border-l-2 border-l-cyber-red p-4 sm:p-5 rounded-none relative shadow-xl shadow-black/70">
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-cyber-red" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyber-red/60" />

        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-[#232736]/80">
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red">
            /// RELIC_NEURAL_INTERFACE // SYS.READY
          </span>

          <div role="group" aria-label="Selector de modo táctico" className="inline-flex items-center bg-[#050508] border border-[#232736] px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider">
            <button
              type="button"
              onClick={() => onModeChange('chat')}
              className={`px-2 py-0.5 rounded-none transition-colors cursor-pointer font-bold ${commandMode === 'chat' ? 'bg-cyber-red text-white' : 'text-gray-400 hover:text-white'}`}
            >
              [CHAT]
            </button>
            <span className="px-1 text-gray-600 select-none">//</span>
            <button
              type="button"
              onClick={() => onModeChange('task')}
              className={`px-2 py-0.5 rounded-none transition-colors cursor-pointer font-bold ${commandMode === 'task' ? 'bg-cyber-red text-white' : 'text-gray-400 hover:text-white'}`}
            >
              [TASK]
            </button>
          </div>
        </div>

        <h1 className="text-xl sm:text-3xl font-tech font-bold uppercase tracking-wider text-white">¿POR DÓNDE EMPEZAMOS?</h1>
        {commandMode === 'task' && (
          <p className="text-xs font-mono text-gray-400 mt-1">
            {'>>> MODO TAREA AUTÓNOMA ACTIVO // EJECUCIÓN CON HERRAMIENTAS Y VERIFICACIÓN SANDBOX'}
          </p>
        )}
      </div>

      {(!engineOnline || models.length === 0) && (
        <div className="w-full mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          {!engineOnline && onRetryEngine && (
            <button
              type="button"
              onClick={onRetryEngine}
              className="px-3 py-1.5 rounded-none cut-corner-xs bg-amber-950/30 border border-amber-500/50 border-l-2 border-l-amber-400 text-amber-300 hover:bg-amber-900/40 transition-colors cursor-pointer uppercase tracking-wider text-[11px] font-bold"
            >
              /// [WARN] MOTOR LOCAL DESCONECTADO // [REINTENTAR]
            </button>
          )}
          {models.length === 0 && (onQuickDownloadRecommended || onOpenModelsHub) && (
            <button
              type="button"
              onClick={onQuickDownloadRecommended || onOpenModelsHub}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-none cut-corner-xs bg-[#0b0d14] border border-[#232736] hover:border-cyber-red border-l-2 border-l-cyber-red text-gray-200 hover:text-white transition-colors cursor-pointer uppercase tracking-wider text-[11px] font-bold"
            >
              <Cpu className="w-3.5 h-3.5 text-cyber-red" />
              <span>/// INSTALAR MODELO .RELIC RECOMENDADO</span>
            </button>
          )}
        </div>
      )}

      <div className="w-full mb-5">
        <CommandInput
          onSubmitCommand={onSendMessage}
          onStopGeneration={onStopGeneration}
          isProcessing={isGenerating}
          isGatewayOffline={isGatewayOffline}
          models={models}
          activeModel={activeModel}
          activeDraftModelId={activeDraftModelId}
          isSwitchingModel={isSwitchingModel}
          onSelectModel={onSelectModel}
          onOpenModelsHub={onOpenModelsHub}
          mode={commandMode}
          onModeChange={onModeChange}
        />
      </div>

      <div className="w-full space-y-2">
        {QUICK_SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onSendMessage(item.prompt)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-none cut-corner-sm bg-[#0b0d14]/95 hover:bg-[#121521] border border-[#232736] hover:border-cyber-red border-l-2 border-l-cyber-red text-left text-xs sm:text-sm text-gray-300 hover:text-white transition-all cursor-pointer group shadow-md shadow-black/50"
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 text-cyber-red shrink-0 transition-transform group-hover:scale-110" />
                <span className="min-w-0 flex flex-col">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red/90">/// {item.code}</span>
                  <span className="truncate font-sans text-gray-200 group-hover:text-white">{item.label}</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-gray-500 group-hover:text-cyber-red shrink-0">
                <span className="hidden sm:inline">[EXEC]</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  </div>
);

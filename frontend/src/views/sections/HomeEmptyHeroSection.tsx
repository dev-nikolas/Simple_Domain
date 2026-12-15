import React from 'react';
import { Code2, Cpu, FileSearch, FolderGit2, ShieldCheck, Sparkles } from 'lucide-react';
import { CommandInput } from '../../components/chat/CommandInput';
import { QuickStartOnboarding } from '../../components/onboarding/QuickStartOnboarding';
import { InstalledRelicModel } from '../../types/models';

const STARTER_PROMPTS = [
  { label: 'Crea un script en Python', prompt: 'Crea un script en Python limpio y bien documentado para procesar un archivo CSV.', Icon: Code2 },
  { label: 'Resume un documento', prompt: 'Ayúdame a resumir los puntos clave de un documento técnico.', Icon: FileSearch },
  { label: 'Explora una carpeta', prompt: 'Analiza la estructura de archivos de mi carpeta de trabajo.', Icon: FolderGit2 },
  { label: 'Revisa errores de código', prompt: 'Revisa este fragmento de código y detecta posibles fallos o mejoras.', Icon: Sparkles },
];

interface HomeEmptyHeroSectionProps {
  isGenerating: boolean;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  isGatewayOffline: boolean;
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId: string | null;
  engineOnline: boolean;
  engineWarmedUp?: boolean;
  isWarmingUp?: boolean;
  onWarmupModel?: () => void;
  isAdminMode?: boolean;
  isSwitchingModel: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
  chatDisabledReason?: string | null;
}

export const HomeEmptyHeroSection: React.FC<HomeEmptyHeroSectionProps> = ({
  isGenerating,
  onSendMessage,
  onStopGeneration,
  isGatewayOffline,
  models,
  activeModel,
  activeDraftModelId,
  isSwitchingModel,
  engineOnline,
  engineWarmedUp = true,
  isWarmingUp = false,
  onWarmupModel,
  isAdminMode = false,
  onSelectModel,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
  chatDisabledReason = null,
}) => {
  const showOnboarding = !activeModel || !engineWarmedUp || models.length === 0 || !engineOnline;

  return (
    <div className={`flex-1 flex flex-col items-center px-4 py-8 relative z-10 overflow-y-auto font-sans ${showOnboarding ? 'justify-start' : 'justify-center pb-24'}`}>
      <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
        <div className="w-full pt-2 sm:pt-4 flex flex-col items-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-control bg-relic-ok-subtle border border-transparent text-xs font-medium text-relic-ok mb-4 animate-m3-enter">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Privacidad total · Sin telemetría externa</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-relic-text tracking-tight mb-6 text-center animate-m3-enter">
            ¿En qué puedo ayudarte?
          </h1>
        </div>

        {(!engineOnline || models.length === 0) && !showOnboarding && (
          <div className="w-full mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            {!engineOnline && onRetryEngine && (
              <button
                type="button"
                onClick={onRetryEngine}
                className="px-4 py-2 rounded-control bg-relic-warn-subtle border border-transparent text-relic-warn hover:bg-relic-warn-subtle transition-all duration-200 cursor-pointer text-xs font-medium"
              >
                Motor local desconectado — reintentar
              </button>
            )}
            {models.length === 0 && (onQuickDownloadRecommended || onOpenModelsHub) && (
              <button
                type="button"
                onClick={onQuickDownloadRecommended || onOpenModelsHub}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text hover:text-relic-text transition-all duration-200 cursor-pointer text-xs font-medium"
              >
                <Cpu className="w-3.5 h-3.5 text-relic-muted" />
                <span>Instalar modelo recomendado</span>
              </button>
            )}
          </div>
        )}

        <div className="w-full">
          <CommandInput
            onSubmitCommand={onSendMessage}
            onStopGeneration={onStopGeneration}
            isProcessing={isGenerating}
            isGatewayOffline={isGatewayOffline}
            engineOnline={engineOnline}
            engineWarmedUp={engineWarmedUp}
            isWarmingUp={isWarmingUp}
            onWarmupModel={onWarmupModel}
            isAdminMode={isAdminMode}
            models={models}
            activeModel={activeModel}
            activeDraftModelId={activeDraftModelId}
            isSwitchingModel={isSwitchingModel}
            onSelectModel={onSelectModel}
            onOpenModelsHub={onOpenModelsHub}
            chatDisabledReason={chatDisabledReason}
            dropdownDirection="down"
          />
        </div>

        {showOnboarding && (
          <QuickStartOnboarding
            models={models}
            activeModel={activeModel}
            activeDraftModelId={activeDraftModelId}
            engineOnline={engineOnline}
            engineWarmedUp={engineWarmedUp}
            isWarmingUp={isWarmingUp}
            isSwitchingModel={isSwitchingModel}
            chatDisabledReason={chatDisabledReason}
            onSelectModel={onSelectModel}
            onOpenModelsHub={onOpenModelsHub}
            onQuickDownloadRecommended={onQuickDownloadRecommended}
            onRetryEngine={onRetryEngine}
            onWarmupModel={onWarmupModel}
            onSendMessage={onSendMessage}
          />
        )}

        {!showOnboarding && (
          <div className="w-full mt-6 flex flex-wrap items-center justify-center gap-2 animate-m3-fade-up">
            {STARTER_PROMPTS.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled={Boolean(chatDisabledReason) || isGenerating}
                  onClick={() => onSendMessage(item.prompt)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-control bg-relic-surface-1 hover:bg-relic-surface-2 border border-relic-border hover:border-relic-border-strong text-xs font-medium text-relic-muted hover:text-relic-text transition-all duration-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Icon className="w-3.5 h-3.5 text-relic-muted shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

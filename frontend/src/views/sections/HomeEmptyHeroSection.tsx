import React from 'react';
import { Cpu } from 'lucide-react';
import { CommandInput } from '../../components/chat/CommandInput';
import { QuickStartOnboarding } from '../../components/onboarding/QuickStartOnboarding';
import { InstalledRelicModel } from '../../types/models';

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
        <div className="w-full pt-2 sm:pt-4">
          <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mb-2 text-center">
            ¿En qué puedo ayudarte?
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 text-center mb-6">
            Asistente técnico local y verificable. Sin telemetría externa.
          </p>
        </div>

        {(!engineOnline || models.length === 0) && !showOnboarding && (
          <div className="w-full mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            {!engineOnline && onRetryEngine && (
              <button
                type="button"
                onClick={onRetryEngine}
                className="px-4 py-2 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-200 hover:bg-amber-500/25 transition-all duration-200 cursor-pointer text-xs font-medium"
              >
                Motor local desconectado — reintentar
              </button>
            )}
            {models.length === 0 && (onQuickDownloadRecommended || onOpenModelsHub) && (
              <button
                type="button"
                onClick={onQuickDownloadRecommended || onOpenModelsHub}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-gray-200 hover:text-white transition-all duration-200 cursor-pointer text-xs font-medium"
              >
                <Cpu className="w-3.5 h-3.5 text-accent-soft" />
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
          <p className="text-xs text-gray-500 mt-4">Modelo listo. Escribe tu consulta en el chat.</p>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { Cpu } from 'lucide-react';
import { CommandInput } from '../../components/chat/CommandInput';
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
}) => (
  <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 relative z-10 overflow-y-auto">
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
      <h1 className="text-xl sm:text-2xl font-semibold text-white mb-6">¿En qué puedo ayudarte?</h1>

      {(!engineOnline || models.length === 0) && (
        <div className="w-full mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          {!engineOnline && onRetryEngine && (
            <button
              type="button"
              onClick={onRetryEngine}
              className="px-3 py-1.5 bg-amber-950/30 border border-amber-500/50 text-amber-300 hover:bg-amber-900/40 transition-colors cursor-pointer text-[11px] font-bold"
            >
              Motor local desconectado — reintentar
            </button>
          )}
          {models.length === 0 && (onQuickDownloadRecommended || onOpenModelsHub) && (
            <button
              type="button"
              onClick={onQuickDownloadRecommended || onOpenModelsHub}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#0b0d14] border border-[#232736] hover:border-cyber-red text-gray-200 hover:text-white transition-colors cursor-pointer text-[11px] font-bold"
            >
              <Cpu className="w-3.5 h-3.5 text-cyber-red" />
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
        />
      </div>
    </div>
  </div>
);

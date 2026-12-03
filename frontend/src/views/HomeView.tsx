/**
 * Simple Domain — Vista Principal del Chat (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición (SOLID).
 * Orquesta el hero táctico HUD, selector de modo [CHAT] // [TASK], directivas rápidas, ChatFeed y CommandInput.
 */

import React from 'react';
import { Terminal } from 'lucide-react';
import { CommandInput } from '../components/chat/CommandInput';
import { Conversation, ChatMessage } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { InstalledRelicModel } from '../types/models';
import { ChatFeed } from './ChatFeed';
import { HomeEmptyHeroSection } from './sections/HomeEmptyHeroSection';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';

interface HomeViewProps {
  activeConversation: Conversation | null;
  streamMessages: Message[];
  isGenerating: boolean;
  streamState?: ChatStreamStateInfo;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRegenerate?: () => void;
  isGatewayOffline?: boolean;
  models?: InstalledRelicModel[];
  activeModel?: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  engineOnline?: boolean;
  engineWarmedUp?: boolean;
  isWarmingUp?: boolean;
  onWarmupModel?: () => void;
  isAdminMode?: boolean;
  isSwitchingModel?: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
  chatDisabledReason?: string | null;
  errorMessage?: string | null;
  onDismissError?: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  activeConversation,
  streamMessages,
  isGenerating,
  streamState,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  isGatewayOffline = false,
  models = [],
  activeModel = null,
  activeDraftModelId = null,
  engineOnline = true,
  engineWarmedUp = true,
  isWarmingUp = false,
  onWarmupModel,
  isAdminMode = false,
  isSwitchingModel = false,
  onSelectModel,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
  chatDisabledReason = null,
  errorMessage = null,
  onDismissError,
}) => {
  const displayMessages: ChatMessage[] = streamMessages.map((m, idx) => ({
    id: `msg-${idx}`,
    conversation_id: activeConversation?.id || 'relic-stream',
    role: (m.role === 'tool' ? 'assistant' : m.role) as 'user' | 'assistant' | 'system',
    content: m.content,
    parts: m.parts,
    toolEvents: m.toolEvents,
    created_at: new Date().toISOString(),
  }));

  const hasMessages = displayMessages.length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#050508] cyber-grid-bg relative font-sans">
      {errorMessage && onDismissError && (
        <DismissibleErrorBanner message={errorMessage} onDismiss={onDismissError} />
      )}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <div
          className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[360px] blur-3xl opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(255,31,61,0.18) 0%, rgba(138,15,34,0.06) 50%, transparent 75%)',
          }}
        />
      </div>

      {hasMessages ? (
        <>
          <div className="px-3 sm:px-6 pt-2.5 relative z-10 shrink-0">
            <div className="max-w-4xl mx-auto flex items-center justify-between bg-[#0b0d14] border border-[#232736] border-l-2 border-l-cyber-red px-3 py-1.5 text-xs text-gray-400 rounded-none">
              <div className="flex items-center space-x-2 truncate mr-2 font-mono">
                <Terminal className="w-3.5 h-3.5 text-cyber-red shrink-0" />
                <span className="text-[10px] text-cyber-red font-bold uppercase tracking-widest">
                  /// SESIÓN_ACTIVA //
                </span>
                <span className="text-gray-200 font-semibold truncate">
                  {activeConversation?.title || 'STREAM_ACTIVO'}
                </span>
              </div>

              {isGenerating && (
                <span className="text-[10px] text-cyber-red font-mono font-bold uppercase tracking-widest animate-pulse">
                  [/// PROCESANDO_INFERENCIA...]
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 flex flex-col min-h-0 relative z-10">
            <ChatFeed
              messages={displayMessages}
              isGenerating={isGenerating}
              streamState={streamState}
              onRegenerate={onRegenerate}
            />
          </div>

          <section className="w-full relative z-20 shrink-0 pb-3">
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
          </section>
        </>
      ) : (
        <HomeEmptyHeroSection
          isGenerating={isGenerating}
          onSendMessage={onSendMessage}
          onStopGeneration={onStopGeneration}
          isGatewayOffline={isGatewayOffline}
          models={models}
          activeModel={activeModel}
          activeDraftModelId={activeDraftModelId}
          engineOnline={engineOnline}
          engineWarmedUp={engineWarmedUp}
          isWarmingUp={isWarmingUp}
          onWarmupModel={onWarmupModel}
          isAdminMode={isAdminMode}
          isSwitchingModel={isSwitchingModel}
          onSelectModel={onSelectModel}
          onOpenModelsHub={onOpenModelsHub}
          onQuickDownloadRecommended={onQuickDownloadRecommended}
          onRetryEngine={onRetryEngine}
          chatDisabledReason={chatDisabledReason}
        />
      )}
    </div>
  );
};

export default HomeView;

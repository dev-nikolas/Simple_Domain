/**
 * Simple Domain — Vista Principal del Chat (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición (SOLID).
 * Orquesta el hero táctico HUD, selector de modo [CHAT] // [TASK], directivas rápidas, ChatFeed y CommandInput.
 */

import React from 'react';
import { CommandInput } from '../components/chat/CommandInput';
import { Conversation, ChatMessage } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { InstalledRelicModel } from '../types/models';
import { ChatFeed } from './ChatFeed';
import { ArtifactProvider } from '../components/artifacts/ArtifactContext';
import { ArtifactSplitPanel } from '../components/artifacts/ArtifactSplitPanel';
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
    <ArtifactProvider key={activeConversation?.id || 'new'}>
      <div className="flex-1 flex flex-row min-w-0 h-full min-h-0 overflow-hidden bg-[#0d0e11] cyber-grid-bg relative font-sans">
        <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden relative">
          {errorMessage && onDismissError && (
            <DismissibleErrorBanner message={errorMessage} onDismiss={onDismissError} />
          )}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
            <div
              className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[340px] blur-3xl opacity-20"
              style={{
                background:
                  'radial-gradient(circle, rgba(158,42,59,0.28) 0%, rgba(94,23,34,0.08) 55%, transparent 78%)',
              }}
            />
          </div>

          {hasMessages ? (
            <>
              <div className="flex-1 flex flex-col min-h-0 relative z-10">
                <ChatFeed
                  messages={displayMessages}
                  isGenerating={isGenerating}
                  streamState={streamState}
                  onRegenerate={onRegenerate}
                />
              </div>

              <section className="w-full relative z-20 shrink-0 min-w-0">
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
        <ArtifactSplitPanel />
      </div>
    </ArtifactProvider>
  );
};

export default HomeView;

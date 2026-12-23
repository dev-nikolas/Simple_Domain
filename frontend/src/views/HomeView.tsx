/**
 * Simple Domain — Vista Principal del Chat
 * Orquesta el estado vacío, ChatFeed, CommandInput y panel lateral de artefactos.
 */

import React, { Suspense, lazy, useMemo } from 'react';
import { CommandInput } from '../components/chat/CommandInput';
import { Conversation, ChatMessage } from '../types/conversations';
import { ChatStreamStateInfo, Message } from '../types/relic';
import { InstalledRelicModel } from '../types/models';
import { ChatFeed } from './ChatFeed';
import { ArtifactProvider } from '../components/artifacts/ArtifactContext';
import { ArtifactSplitPanel } from '../components/artifacts/ArtifactSplitPanel';
import { HomeEmptyHeroSection } from './sections/HomeEmptyHeroSection';
import { DismissibleErrorBanner } from '../components/layout/DismissibleErrorBanner';

const ChatThreeBackground = lazy(() =>
  import('../components/chat/ChatThreeBackground').then((m) => ({ default: m.ChatThreeBackground })),
);

const STATIC_EPOCH_ISO = '';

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
  const convId = activeConversation?.id || 'relic-stream';
  const displayMessages: ChatMessage[] = useMemo(
    () =>
      streamMessages.map((m, idx) => ({
        id: m.id || `${convId}-msg-${idx}`,
        role: (m.role === 'tool' ? 'assistant' : m.role) as 'user' | 'assistant' | 'system',
        content: m.content,
        parts: m.parts,
        toolEvents: m.toolEvents,
        errorInfo: m.errorInfo,
        created_at: m.created_at || STATIC_EPOCH_ISO,
      })),
    [streamMessages, convId],
  );

  const hasMessages = displayMessages.length > 0;

  return (
    <ArtifactProvider key={activeConversation?.id || 'new'}>
      <div className="flex-1 flex flex-row min-w-0 h-full min-h-0 overflow-hidden bg-relic-bg cyber-grid-bg relative font-sans">
        <Suspense fallback={null}>
          <ChatThreeBackground
            isGenerating={isGenerating}
            className={hasMessages ? 'opacity-60 transition-opacity duration-500' : 'transition-opacity duration-500'}
          />
        </Suspense>
        <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden relative">
          {errorMessage && onDismissError && (
            <DismissibleErrorBanner message={errorMessage} onDismiss={onDismissError} />
          )}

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

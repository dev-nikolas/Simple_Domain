/**
 * Simple Domain — Vista Principal del Chat (RELIC Cyberpunk HUD)
 * Principio de Responsabilidad Única y Composición (SOLID).
 * Orquesta el hero táctico HUD, selector de modo [CHAT] // [TASK], directivas rápidas, ChatFeed y CommandInput.
 */

import React, { useState } from 'react';
import { CommandInput, CommandMode } from '../components/CommandInput';
import { Conversation, ChatMessage } from '../types/conversations';
import { Message } from '../types/relic';
import { InstalledRelicModel } from '../types/models';
import { ChatFeed } from './ChatFeed';
import { ArrowRight, Code2, Cpu, FileSearch, Sparkles, Terminal } from 'lucide-react';

interface HomeViewProps {
  activeConversation: Conversation | null;
  streamMessages: Message[];
  isGenerating: boolean;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRegenerate?: () => void;
  isGatewayOffline?: boolean;
  models?: InstalledRelicModel[];
  activeModel?: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  engineOnline?: boolean;
  isSwitchingModel?: boolean;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
}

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

export const HomeView: React.FC<HomeViewProps> = ({
  activeConversation,
  streamMessages,
  isGenerating,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  isGatewayOffline = false,
  models = [],
  activeModel = null,
  activeDraftModelId = null,
  engineOnline = true,
  isSwitchingModel = false,
  onSelectModel,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
}) => {
  const [commandMode, setCommandMode] = useState<CommandMode>('chat');

  const displayMessages: ChatMessage[] = streamMessages.map((m, idx) => ({
    id: `msg-${idx}`,
    conversation_id: activeConversation?.id || 'relic-stream',
    role: (m.role === 'tool' ? 'assistant' : m.role) as 'user' | 'assistant' | 'system',
    content: m.content,
    created_at: new Date().toISOString(),
  }));

  const hasMessages = displayMessages.length > 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#050508] cyber-grid-bg relative font-sans">
      {/* Angular Cyberpunk HUD ambient glow */}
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
          {/* Barra de sesión activa HUD */}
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

          {/* ChatFeed */}
          <div className="flex-1 flex flex-col min-h-0 relative z-10">
            <ChatFeed
              messages={displayMessages}
              isGenerating={isGenerating}
              onRegenerate={onRegenerate}
            />
          </div>

          {/* CommandInput inferior */}
          <section className="w-full relative z-20 shrink-0 pb-3">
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
              onModeChange={setCommandMode}
            />
          </section>
        </>
      ) : (
        /* Centered Cyberpunk HUD Hero + Technical Mode Switch + CommandInput + 3 Angular Quick-Action Cards */
        <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 relative z-10 overflow-y-auto">
          <div className="w-full max-w-3xl mx-auto flex flex-col items-center">
            {/* Angular HUD Hero Header */}
            <div className="w-full mb-5 bg-[#0b0d14] border border-[#232736] border-l-2 border-l-cyber-red p-4 sm:p-5 rounded-none relative shadow-xl shadow-black/70">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-cyber-red"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyber-red/60"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-[#232736]/80">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red">
                  /// RELIC_NEURAL_INTERFACE // SYS.READY
                </span>

                {/* Technical mode switch [CHAT] // [TASK] */}
                <div
                  role="group"
                  aria-label="Selector de modo táctico"
                  className="inline-flex items-center bg-[#050508] border border-[#232736] px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider"
                >
                  <button
                    type="button"
                    onClick={() => setCommandMode('chat')}
                    className={`px-2 py-0.5 rounded-none transition-colors cursor-pointer font-bold ${
                      commandMode === 'chat'
                        ? 'bg-cyber-red text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    [CHAT]
                  </button>
                  <span className="px-1 text-gray-600 select-none">//</span>
                  <button
                    type="button"
                    onClick={() => setCommandMode('task')}
                    className={`px-2 py-0.5 rounded-none transition-colors cursor-pointer font-bold ${
                      commandMode === 'task'
                        ? 'bg-cyber-red text-white'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    [TASK]
                  </button>
                </div>
              </div>

              <h1 className="text-xl sm:text-3xl font-tech font-bold uppercase tracking-wider text-white">
                ¿POR DÓNDE EMPEZAMOS?
              </h1>
              <p className="text-xs font-mono text-gray-400 mt-1">
                {commandMode === 'task'
                  ? '>>> MODO TAREA AUTÓNOMA ACTIVO // EJECUCIÓN CON HERRAMIENTAS Y VERIFICACIÓN SANDBOX'
                  : '>>> TERMINAL DE INFERENCIA DIRECTA // MOTOR NATIVO C99 & NUBE HÍBRIDA RELIC'}
              </p>
            </div>

            {/* Engine / Models status HUD bars if offline or no models */}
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

            {/* Angular Cyberpunk CommandInput Console */}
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
                onModeChange={setCommandMode}
              />
            </div>

            {/* 3 Sharp-Edged Quick-Action HUD Cards with Cyber-Red Hover Borders */}
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-gray-500 px-1 mb-1">
                <span>/// DIRECTIVAS_RÁPIDAS // PROTOCOLOS_SUGERIDOS</span>
                <span>[03]</span>
              </div>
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
                        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyber-red/90">
                          /// {item.code}
                        </span>
                        <span className="truncate font-sans text-gray-200 group-hover:text-white">
                          {item.label}
                        </span>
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
      )}
    </div>
  );
};

export default HomeView;

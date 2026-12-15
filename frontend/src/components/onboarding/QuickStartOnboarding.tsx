import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Download, Loader2, Play } from 'lucide-react';
import { ModelMetaCard, isRecommendedModel } from '../models/ModelMetaCard';
import { QuickStartStatusBanners } from './QuickStartStatusBanners';
import { QuickStartOnboardingProps, getStep2Label, looksLikeMemoryIssue, pickRecommendedModel } from './quickStartHelpers';

export const QuickStartOnboarding: React.FC<QuickStartOnboardingProps> = ({
  models, activeModel, activeDraftModelId = null, engineOnline, engineWarmedUp, isWarmingUp, isSwitchingModel,
  chatDisabledReason = null, onSelectModel, onOpenModelsHub, onQuickDownloadRecommended, onRetryEngine, onWarmupModel, onSendMessage: _onSendMessage,
}) => {
  const recommended = useMemo(() => pickRecommendedModel(models, activeModel), [models, activeModel]);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(recommended?.id || null);

  useEffect(() => {
    if (recommended && (!selectedModelId || !models.some((m) => m.id === selectedModelId))) setSelectedModelId(recommended.id);
  }, [recommended, selectedModelId, models]);

  const selectedModel = models.find((m) => m.id === selectedModelId) || recommended;
  const hasModels = models.length > 0;
  const selectedIsActive = Boolean(activeModel && selectedModel && activeModel.id === selectedModel.id);
  const modelReady = Boolean(activeModel) && engineOnline && engineWarmedUp;
  const memoryIssue = looksLikeMemoryIssue(chatDisabledReason);
  const step1Done = Boolean(selectedModel) || !hasModels;
  const step2Done = modelReady;
  const canChat = modelReady && !chatDisabledReason;

  const handleLoadSelected = () => {
    if (!selectedModel) { if (onQuickDownloadRecommended) onQuickDownloadRecommended(); else onOpenModelsHub?.(); return; }
    if (selectedIsActive) { if (!engineWarmedUp) { if (onWarmupModel) onWarmupModel(); else onOpenModelsHub?.(); } return; }
    if (onSelectModel) onSelectModel(selectedModel.id, activeDraftModelId); else onOpenModelsHub?.();
  };

  const step2Label = getStep2Label(hasModels, selectedModel, selectedIsActive, engineWarmedUp, isWarmingUp, isSwitchingModel);
  const step2Disabled = (!hasModels && !onQuickDownloadRecommended && !onOpenModelsHub) || (hasModels && !selectedModel) || (selectedIsActive && engineWarmedUp) || isWarmingUp || isSwitchingModel || (selectedIsActive && !engineWarmedUp && !onWarmupModel && !onOpenModelsHub) || (hasModels && !selectedIsActive && !onSelectModel && !onOpenModelsHub);

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-hidden mt-6 space-y-4 text-left font-sans">
      <div className="rounded-2xl bg-surface border border-white/10 p-4 sm:p-5 space-y-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-relic-danger-subtle border border-relic-danger/40 text-danger-soft text-xs font-medium mb-2.5">Inicio rápido · &lt; 10 min</div>
          <h2 className="text-base sm:text-lg font-semibold text-white">Empieza en 3 pasos</h2>
          <p className="text-xs text-gray-400 mt-1 leading-relaxed">Elige un modelo recomendado y cárgalo. Todo local y verificable.</p>
        </div>

        <QuickStartStatusBanners engineOnline={engineOnline} hasModels={hasModels} activeModelPresent={Boolean(activeModel)} memoryIssue={memoryIssue} chatDisabledReason={chatDisabledReason} onRetryEngine={onRetryEngine} onQuickDownloadRecommended={onQuickDownloadRecommended} />

        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold border ${step1Done ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-canvas border-white/15 text-gray-300'}`}>1</span>
            <span className={step1Done ? 'text-emerald-300' : 'text-white'}>Elegir modelo recomendado</span>
            {step1Done && hasModels && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          </div>
          <div className="rounded-2xl border border-white/10 bg-canvas/70 p-3.5 text-xs text-gray-300 space-y-1.5">
            <div className="font-semibold text-white">Qué modelo elegir (guía rápida)</div>
            <div><span className="text-emerald-300 font-mono text-xs">1.5B – 3B</span> <span className="text-gray-400">→ recomendado para <span className="text-gray-200">herramientas/agente</span> (leer archivos, ejecutar código, pasos múltiples).</span></div>
            <div><span className="text-amber-300 font-mono text-xs">0.5B</span> <span className="text-gray-400">→ <span className="text-gray-200">chat ligero</span> y respuestas rápidas; puede fallar en tareas multi-paso.</span></div>
            <div className="text-xs text-gray-500">Tip: si usas herramientas, empieza con Qwen 2.5 Coder/Instruct 1.5B.</div>
          </div>
          {hasModels ? (
            <div className="grid grid-cols-1 gap-2">
              {models.slice(0, 3).map((m) => (
                <button key={m.id} type="button" onClick={() => setSelectedModelId(m.id)} aria-pressed={selectedModel?.id === m.id} aria-label={`Seleccionar modelo ${m.displayName || m.id}`} className={`w-full text-left rounded-2xl border p-2.5 transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${selectedModel?.id === m.id ? 'border-relic-border bg-relic-surface-2' : 'border-white/10 bg-canvas/40 hover:bg-surface-elevated hover:border-white/20'}`}>
                  <ModelMetaCard model={m} isActive={activeModel?.id === m.id} isRecommended={isRecommendedModel(m)} compact />
                </button>
              ))}
              {models.length > 3 && onOpenModelsHub && <button type="button" onClick={onOpenModelsHub} className="text-xs text-gray-300 hover:text-white underline underline-offset-2 cursor-pointer self-start min-h-[44px] sm:min-h-0 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas rounded-sm">Ver todos los modelos ({models.length})</button>}
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-canvas/70 border border-white/10 text-xs text-gray-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0"><span className="font-semibold text-white">Modelo recomendado:</span> Qwen 2.5 1.5B Instruct <span className="text-gray-400">(buen equilibrio: chat + herramientas)</span></div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                {onQuickDownloadRecommended && <button type="button" onClick={onQuickDownloadRecommended} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"><Download className="w-3.5 h-3.5 shrink-0" /><span>Descargar</span></button>}
                {onOpenModelsHub && <button type="button" onClick={onOpenModelsHub} className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 hover:border-white/20 text-gray-200 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas">Abrir Modelos</button>}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold border ${step2Done ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-canvas border-white/15 text-gray-300'}`}>2</span>
            <span className={step2Done ? 'text-emerald-300' : 'text-white'}>Cargar modelo</span>
            {step2Done && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <button type="button" onClick={handleLoadSelected} disabled={step2Disabled} aria-label={step2Label} className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] rounded-full text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${step2Done ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-200' : 'bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg'}`}>
              {isWarmingUp || isSwitchingModel ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : step2Done ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
              <span>{step2Label}</span>
            </button>
            <span className="text-xs text-gray-400">{step2Done ? `Activo: ${activeModel?.displayName || activeModel?.id}` : !engineOnline ? 'Requiere motor local conectado.' : !hasModels ? 'Descarga primero el modelo recomendado.' : 'Carga el modelo para habilitar el chat.'}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold border ${canChat ? 'bg-relic-danger-subtle border-relic-danger/40 text-danger-soft' : 'bg-canvas border-white/15 text-gray-500'}`}>3</span>
            <span className={canChat ? 'text-white' : 'text-gray-400'}>Escribe tu consulta</span>
          </div>
          <p className="text-xs text-gray-400 pl-8">{canChat ? 'El modelo está listo. Escribe tu consulta en el chat.' : (chatDisabledReason || (!engineOnline ? 'Conecta el motor local para empezar.' : !activeModel ? 'Carga un modelo para empezar.' : 'Calienta el modelo para empezar.'))}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 px-1 text-xs text-gray-400">
        <div className="flex items-center gap-2"><Cpu className="w-3.5 h-3.5 text-gray-500 shrink-0" /><span>Sin telemetría externa. Ejecución local verificable.</span></div>
        {onOpenModelsHub && <button type="button" onClick={onOpenModelsHub} className="sm:ml-auto text-gray-300 hover:text-white underline underline-offset-2 cursor-pointer text-left min-h-[44px] sm:min-h-0 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas rounded-sm">Abrir hub de modelos</button>}
      </div>
    </div>
  );
};

export default QuickStartOnboarding;

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Loader2,
  Play,
} from 'lucide-react';
import { InstalledRelicModel } from '../../types/models';
import { ModelMetaCard, isRecommendedModel } from '../models/ModelMetaCard';

interface QuickStartOnboardingProps {
  models: InstalledRelicModel[];
  activeModel: InstalledRelicModel | null;
  activeDraftModelId?: string | null;
  engineOnline: boolean;
  engineWarmedUp: boolean;
  isWarmingUp: boolean;
  isSwitchingModel: boolean;
  chatDisabledReason?: string | null;
  onSelectModel?: (modelId: string, draftModelId?: string | null) => void;
  onOpenModelsHub?: () => void;
  onQuickDownloadRecommended?: () => void;
  onRetryEngine?: () => void;
  onWarmupModel?: () => void;
  onSendMessage: (text: string) => void;
}

// Sugerencias de código/prompts guiados eliminadas por política de producto.

function pickRecommendedModel(models: InstalledRelicModel[], activeModel: InstalledRelicModel | null): InstalledRelicModel | null {
  if (activeModel) return activeModel;
  const recommended = models.find(isRecommendedModel);
  if (recommended) return recommended;
  return models[0] || null;
}

function looksLikeMemoryIssue(reason: string | null | undefined): boolean {
  if (!reason) return false;
  const r = reason.toLowerCase();
  return r.includes('memoria') || r.includes('ram') || r.includes('oom') || r.includes('out of memory') || r.includes('insufficient memory');
}

export const QuickStartOnboarding: React.FC<QuickStartOnboardingProps> = ({
  models,
  activeModel,
  activeDraftModelId = null,
  engineOnline,
  engineWarmedUp,
  isWarmingUp,
  isSwitchingModel,
  chatDisabledReason = null,
  onSelectModel,
  onOpenModelsHub,
  onQuickDownloadRecommended,
  onRetryEngine,
  onWarmupModel,
  onSendMessage: _onSendMessage,
}) => {
  const recommended = useMemo(() => pickRecommendedModel(models, activeModel), [models, activeModel]);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(recommended?.id || null);

  useEffect(() => {
    // Mantener selección alineada con el modelo recomendado/activo disponible.
    if (recommended && (!selectedModelId || !models.some((m) => m.id === selectedModelId))) {
      setSelectedModelId(recommended.id);
    }
  }, [recommended, selectedModelId, models]);

  const selectedModel = models.find((m) => m.id === selectedModelId) || recommended;
  const hasModels = models.length > 0;
  const selectedIsActive = Boolean(activeModel && selectedModel && activeModel.id === selectedModel.id);
  const modelReady = Boolean(activeModel) && engineOnline && engineWarmedUp;
  const memoryIssue = looksLikeMemoryIssue(chatDisabledReason);

  const step1Done = Boolean(selectedModel) || !hasModels; // elección hecha (o se muestra acción de descarga)
  const step2Done = modelReady;
  const canChat = modelReady && !chatDisabledReason;

  const handleLoadSelected = () => {
    if (!selectedModel) {
      if (onQuickDownloadRecommended) onQuickDownloadRecommended();
      else onOpenModelsHub?.();
      return;
    }
    if (selectedIsActive) {
      if (!engineWarmedUp) {
        if (onWarmupModel) onWarmupModel();
        else onOpenModelsHub?.();
      }
      return;
    }
    if (onSelectModel) onSelectModel(selectedModel.id, activeDraftModelId);
    else onOpenModelsHub?.();
  };

  const step2Label = (() => {
    if (!hasModels) return 'Descargar modelo recomendado';
    if (!selectedModel) return 'Elegir modelo';
    if (selectedIsActive && engineWarmedUp) return 'Modelo listo';
    if (selectedIsActive && isWarmingUp) return 'Calentando modelo...';
    if (selectedIsActive && !engineWarmedUp) return 'Calentar modelo';
    if (isSwitchingModel) return 'Cargando modelo...';
    return 'Cargar modelo seleccionado';
  })();

  const step2Disabled = (() => {
    if (!hasModels) return !onQuickDownloadRecommended && !onOpenModelsHub;
    if (!selectedModel) return true;
    if (selectedIsActive && engineWarmedUp) return true;
    if (isWarmingUp || isSwitchingModel) return true;
    if (selectedIsActive && !engineWarmedUp) return !onWarmupModel && !onOpenModelsHub;
    return !onSelectModel && !onOpenModelsHub;
  })();

  return (
    <div className="w-full mt-6 space-y-4 text-left">
      <div className="bg-[#0b0d14] border border-[#232736] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyber-red/10 border border-cyber-red/30 text-cyber-red text-[10px] font-mono font-bold uppercase tracking-wider mb-2">
              Inicio rápido · &lt; 10 min
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-white">Empieza en 3 pasos</h2>
            <p className="text-xs text-gray-400 font-sans mt-1">
              Elige un modelo recomendado y cárgalo. Todo local y verificable.
            </p>
          </div>
        </div>

        {/* Errores accionables */}
        <div className="space-y-2">
          {!engineOnline && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-amber-950/30 border border-amber-500/40 text-amber-200">
              <div className="flex items-start gap-2 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Motor local desconectado</div>
                  <div className="text-amber-200/80 font-sans">Inicia/reintenta el motor local para poder cargar modelos y chatear.</div>
                </div>
              </div>
              {onRetryEngine && (
                <button type="button" onClick={onRetryEngine} className="px-3 py-1.5 bg-amber-900/40 hover:bg-amber-900/60 border border-amber-500/50 text-amber-100 text-[11px] font-bold font-mono cursor-pointer shrink-0">
                  Reintentar conexión
                </button>
              )}
            </div>
          )}

          {engineOnline && !hasModels && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-red-950/20 border border-cyber-red/40 text-red-100">
              <div className="flex items-start gap-2 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-cyber-red" />
                <div>
                  <div className="font-semibold">No hay modelo cargado/instalado</div>
                  <div className="text-red-100/80 font-sans">Descarga el modelo recomendado para empezar (ligero, ideal para 8-16 GB de RAM).</div>
                </div>
              </div>
              {onQuickDownloadRecommended && (
                <button type="button" onClick={onQuickDownloadRecommended} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-cyber-red hover:bg-cyber-red-bright text-white text-[11px] font-bold font-mono cursor-pointer shrink-0">
                  <Download className="w-3.5 h-3.5" />
                  Descargar recomendado
                </button>
              )}
            </div>
          )}

          {engineOnline && hasModels && !activeModel && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-950/30 border border-amber-500/40 text-amber-200 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">No hay modelo activo</div>
                <div className="text-amber-200/80 font-sans">Selecciona un modelo y pulsa “Cargar modelo” para habilitar el chat.</div>
              </div>
            </div>
          )}

          {memoryIssue && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-950/30 border border-red-500/40 text-red-100 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Memoria insuficiente</div>
                <div className="text-red-100/80 font-sans">
                  El modelo puede no caber en la RAM disponible. Prueba un modelo más pequeño (recomendado: Qwen 2.5 1.5B) o cierra otras aplicaciones.
                </div>
                {chatDisabledReason && <div className="mt-1 text-[10px] font-mono text-red-200/70">Detalle: {chatDisabledReason}</div>}
              </div>
            </div>
          )}
        </div>

        {/* Paso 1 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border ${step1Done ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300' : 'bg-[#10131f] border-[#2a3045] text-gray-300'}`}>1</span>
            <span className={step1Done ? 'text-emerald-300' : 'text-white'}>Elegir modelo recomendado</span>
            {step1Done && hasModels && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
          </div>

          <div className="rounded-lg border border-[#2a3045] bg-[#090b12] p-3 text-[11px] font-sans text-gray-300 space-y-1.5">
            <div className="font-semibold text-white">Qué modelo elegir (guía rápida)</div>
            <div><span className="text-emerald-300 font-mono">1.5B – 3B</span> <span className="text-gray-400">→ recomendado para <span className="text-gray-200">herramientas/agente</span> (leer archivos, ejecutar código, pasos múltiples) con mejor seguimiento de instrucciones.</span></div>
            <div><span className="text-amber-300 font-mono">0.5B</span> <span className="text-gray-400">→ <span className="text-gray-200">chat ligero</span> y respuestas rápidas; puede fallar en tareas con herramientas o planes multi-paso.</span></div>
            <div className="text-[10px] text-gray-500 font-mono">Tip: si usas herramientas, empieza con Qwen 2.5 Coder/Instruct 1.5B.</div>
          </div>

          {hasModels ? (
            <div className="grid grid-cols-1 gap-2">
              {models.slice(0, 3).map((m) => {
                const selected = selectedModel?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedModelId(m.id)}
                    className={`text-left rounded-xl border p-2 transition-colors cursor-pointer ${selected ? 'border-cyber-red/60 bg-[#120d12]' : 'border-[#232736] bg-transparent hover:border-[#3a3f55]'}`}
                  >
                    <ModelMetaCard
                      model={m}
                      isActive={activeModel?.id === m.id}
                      isRecommended={isRecommendedModel(m)}
                      compact
                    />
                  </button>
                );
              })}
              {models.length > 3 && onOpenModelsHub && (
                <button type="button" onClick={onOpenModelsHub} className="text-[11px] text-gray-400 hover:text-white font-mono underline underline-offset-2 cursor-pointer self-start">
                  Ver todos los modelos ({models.length})
                </button>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#050508] border border-[#1a1e2e] text-xs text-gray-300 font-sans flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-white">Modelo recomendado:</span> Qwen 2.5 1.5B Instruct <span className="text-gray-500">(buen equilibrio: chat + herramientas)</span>
              </div>
              <div className="flex items-center gap-2">
                {onQuickDownloadRecommended && (
                  <button type="button" onClick={onQuickDownloadRecommended} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyber-red hover:bg-cyber-red-bright text-white text-[11px] font-bold cursor-pointer">
                    <Download className="w-3.5 h-3.5" />
                    Descargar
                  </button>
                )}
                {onOpenModelsHub && (
                  <button type="button" onClick={onOpenModelsHub} className="px-3 py-1.5 rounded-lg bg-[#141724] border border-[#2b3044] text-gray-200 text-[11px] font-bold cursor-pointer">
                    Abrir Modelos
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Paso 2 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border ${step2Done ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300' : 'bg-[#10131f] border-[#2a3045] text-gray-300'}`}>2</span>
            <span className={step2Done ? 'text-emerald-300' : 'text-white'}>Cargar modelo</span>
            {step2Done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSelected}
              disabled={step2Disabled}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                step2Done
                  ? 'bg-emerald-950/40 border border-emerald-500/40 text-emerald-200'
                  : 'bg-cyber-red hover:bg-cyber-red-bright text-white'
              }`}
            >
              {isWarmingUp || isSwitchingModel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : step2Done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{step2Label}</span>
            </button>
            <span className="text-[11px] text-gray-500 font-sans">
              {step2Done
                ? `Activo: ${activeModel?.displayName || activeModel?.id}`
                : !engineOnline
                  ? 'Requiere motor local conectado.'
                  : !hasModels
                    ? 'Descarga primero el modelo recomendado.'
                    : 'Carga el modelo para habilitar el chat.'}
            </span>
          </div>
        </div>

        {/* Paso 3 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border ${canChat ? 'bg-[#10131f] border-cyber-red/40 text-cyber-red' : 'bg-[#10131f] border-[#2a3045] text-gray-500'}`}>3</span>
            <span className={canChat ? 'text-white' : 'text-gray-400'}>Escribe tu consulta</span>
          </div>
          <p className="text-[11px] text-gray-500 font-sans">
            {canChat
              ? 'El modelo está listo. Escribe tu consulta en el chat.'
              : (chatDisabledReason || (!engineOnline ? 'Conecta el motor local para empezar.' : !activeModel ? 'Carga un modelo para empezar.' : 'Calienta el modelo para empezar.'))}
          </p>
        </div>
      </div>

      {/* Ayuda contextual mínima */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-gray-500">
        <Cpu className="w-3.5 h-3.5" />
        <span>Sin telemetría externa. Ejecución local verificable.</span>
        {onOpenModelsHub && (
          <button type="button" onClick={onOpenModelsHub} className="ml-auto text-gray-400 hover:text-white underline underline-offset-2 cursor-pointer">
            Abrir hub de modelos
          </button>
        )}
      </div>
    </div>
  );
};

export default QuickStartOnboarding;

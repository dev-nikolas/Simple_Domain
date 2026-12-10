import React from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Circle,
  Eye,
  EyeOff,
  Flame,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Star,
  Trash2,
} from 'lucide-react';
import { InstalledRelicModel, ModelSettings } from '../../../types/models';
import { ModelFamilyLogo } from '../../../components/models/ModelFamilyLogo';
import { ModelSettingsEditor } from './ModelSettingsEditor';

const PolicySwitch: React.FC<{
  checked: boolean;
  disabled: boolean;
  label: string;
  title: string;
  activeClass: string;
  trackClass: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ checked, disabled, label, title, activeClass, trackClass, icon, onClick }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onClick}
    title={title}
    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-sans transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
      checked ? activeClass : 'bg-surface-elevated border-white/10 text-gray-300 hover:text-white hover:bg-surface-hover'
    }`}
  >
    {icon}
    <span>{label}</span>
    <span className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${checked ? `${trackClass} justify-end` : 'bg-gray-700 justify-start'}`}>
      <span className="w-3 h-3 rounded-full bg-white" />
    </span>
  </button>
);

export interface InstalledModelCardProps {
  model: InstalledRelicModel;
  isActive: boolean;
  isDraft: boolean;
  isMenuOpen: boolean;
  isEditorOpen: boolean;
  isPublished: boolean;
  isRecommended: boolean;
  isTogglingPublish: boolean;
  isTogglingRecommend: boolean;
  isSwitching: boolean;
  isWarmingUp: boolean;
  hasPublishToggle: boolean;
  hasRecommendToggle: boolean;
  hasWarmup: boolean;
  hasDelete: boolean;
  draftSettings: ModelSettings | null;
  setDraftSettings: React.Dispatch<React.SetStateAction<ModelSettings | null>>;
  availableCartridges: Array<{ id: string; name: string; chunkCount: number }>;
  savingSettings: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenCustomEditor: () => void;
  onResetToGlobal: () => void;
  onWarmup?: () => void;
  onActivate: () => void;
  onRequestDelete: () => void;
  onTogglePublish?: () => void;
  onToggleRecommend?: () => void;
  onSaveSettings: () => void;
  onAutoSavePaths: (nextPaths: string[]) => Promise<void>;
}

export const InstalledModelCard: React.FC<InstalledModelCardProps> = ({
  model: m,
  isActive,
  isDraft,
  isMenuOpen,
  isEditorOpen,
  isPublished,
  isRecommended,
  isTogglingPublish,
  isTogglingRecommend,
  isSwitching,
  isWarmingUp,
  hasPublishToggle,
  hasRecommendToggle,
  hasWarmup,
  hasDelete,
  draftSettings,
  setDraftSettings,
  availableCartridges,
  savingSettings,
  onToggleMenu,
  onCloseMenu,
  onOpenCustomEditor,
  onResetToGlobal,
  onWarmup,
  onActivate,
  onRequestDelete,
  onTogglePublish,
  onToggleRecommend,
  onSaveSettings,
  onAutoSavePaths,
}) => (
  <div>
    <div
      className={`rounded-2xl p-4 sm:p-5 border transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isActive
          ? 'bg-surface-raised border-accent/50'
          : 'bg-surface border-white/10 hover:border-white/20 hover:bg-surface-raised'
      }`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <ModelFamilyLogo modelIdOrName={`${m.id} ${m.displayName}`} size={44} />
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm sm:text-base font-sans font-semibold text-white">{m.displayName}</span>
            <span className="text-[11px] font-mono text-gray-400">{(m.sizeMB / 1024).toFixed(2)} GB</span>
            {isActive ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/45 text-emerald-300 text-[10px] font-medium flex items-center gap-1">
                <Circle className="w-2 h-2 fill-emerald-400 text-emerald-400" />
                Activo
              </span>
            ) : (
            <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 text-[10px] font-mono">
              INACTIVO
            </span>
          )}
          {isDraft && (
            <span className="px-2 py-0.5 rounded-full bg-amber-950/50 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-bold">
              ACELERADOR
            </span>
          )}
          {hasPublishToggle && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                isPublished ? 'bg-cyan-950/60 border-cyan-500/45 text-cyan-300' : 'bg-zinc-900/80 border-zinc-700 text-gray-400'
              }`}
            >
              {isPublished ? 'Publicado' : 'Solo Admin'}
            </span>
          )}
        </div>
          <div className="text-[11px] font-mono text-gray-500 truncate select-text">{m.relativePath}</div>
        </div>
      </div>

      <div className="shrink-0 flex flex-wrap items-center gap-2">
        {hasPublishToggle && onTogglePublish && (
          <PolicySwitch
            checked={isPublished}
            disabled={isTogglingPublish}
            label="Visible para usuarios"
            title={isPublished ? 'Ocultar modelo para usuarios finales' : 'Publicar modelo para usuarios finales'}
            activeClass="bg-cyan-950/40 border-cyan-500/50 text-cyan-200 hover:bg-cyan-950/70"
            trackClass="bg-cyan-500"
            icon={isPublished ? <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 text-gray-500 shrink-0" />}
            onClick={onTogglePublish}
          />
        )}

        {hasRecommendToggle && onToggleRecommend && (
          <PolicySwitch
            checked={isRecommended}
            disabled={isTogglingRecommend || !isPublished}
            label="Recomendado global"
            title={
              !isPublished
                ? 'Publica el modelo primero para marcarlo como recomendado global'
                : isRecommended
                  ? 'Quitar de recomendados globales'
                  : 'Marcar como recomendado global'
            }
            activeClass="bg-amber-950/40 border-amber-500/50 text-amber-200 hover:bg-amber-950/70"
            trackClass="bg-amber-500"
            icon={<Star className={`w-3.5 h-3.5 shrink-0 ${isRecommended ? 'text-amber-400 fill-amber-400' : 'text-gray-500'}`} />}
            onClick={onToggleRecommend}
          />
        )}

        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onToggleMenu}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-sans transition-all duration-200 cursor-pointer ${
              isMenuOpen || isEditorOpen
                ? 'bg-surface-hover border-accent/60 text-white'
                : 'bg-surface-elevated hover:bg-surface-hover border-white/10 text-gray-300 hover:text-white'
            }`}
            title="Opciones de este modelo"
          >
            <Settings className="w-3.5 h-3.5" />
            <ChevronDown className={`w-3 h-3 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {isMenuOpen && (
            <div role="menu" className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-surface border border-white/10 shadow-2xl shadow-black/80 py-1.5 z-40 font-sans text-xs">
              <button type="button" role="menuitem" onClick={onOpenCustomEditor} className="w-full px-3.5 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer">
                <Sliders className="w-3.5 h-3.5 text-accent-soft shrink-0" />
                <span>{isEditorOpen ? 'Cerrar personalización' : 'Personalizar este modelo'}</span>
              </button>
              <button type="button" role="menuitem" onClick={onResetToGlobal} className="w-full px-3 py-2 text-left text-gray-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer">
                <RotateCcw className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span>Usar configuración global</span>
              </button>
              {isActive && hasWarmup && onWarmup && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isWarmingUp}
                  onClick={() => {
                    onCloseMenu();
                    onWarmup();
                  }}
                  className="w-full px-3 py-2 text-left text-emerald-300 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>{isWarmingUp ? 'Calentando…' : 'Recalentar en memoria'}</span>
                </button>
              )}
              {!isActive && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isSwitching}
                  onClick={() => {
                    onCloseMenu();
                    onActivate();
                  }}
                  className="w-full px-3 py-2 text-left text-gray-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Activar en chat</span>
                </button>
              )}
              {!isActive && hasDelete && (
                <div className="my-1 border-t border-white/10">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isSwitching}
                    onClick={() => {
                      onCloseMenu();
                      onRequestDelete();
                    }}
                    className="w-full px-3.5 py-2 text-left text-danger-soft hover:bg-accent-muted/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Eliminar modelo</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {isActive ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Activo · En memoria</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={isSwitching}
            onClick={onActivate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs font-medium transition-all duration-200 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Activar</span>
          </button>
        )}
      </div>
    </div>

    {isEditorOpen && draftSettings && (
      <ModelSettingsEditor
        draftSettings={draftSettings}
        setDraftSettings={setDraftSettings}
        availableCartridges={availableCartridges}
        savingSettings={savingSettings}
        onSave={onSaveSettings}
        onAutoSavePaths={onAutoSavePaths}
      />
    )}
  </div>
);

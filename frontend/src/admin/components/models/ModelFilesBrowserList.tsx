/**
 * Simple Domain — Listado de entradas del explorador de modelos locales.
 */

import React from 'react';
import { FileCode2, Folder } from 'lucide-react';

export interface BrowseItem {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  isRelic?: boolean;
  isActive?: boolean;
  sizeBytes: number;
  sizeMB: number;
}

interface ModelFilesBrowserListProps {
  items: BrowseItem[];
  isBusy: boolean;
  onNavigate: (relativePath: string) => void;
  onAnalyze: (relativePath: string) => void;
  onActivateModel?: (modelId: string) => void;
}

export const ModelFilesBrowserList: React.FC<ModelFilesBrowserListProps> = ({
  items,
  isBusy,
  onNavigate,
  onAnalyze,
  onActivateModel,
}) => (
  <div className="border border-white/10 rounded-xl divide-y divide-white/5 max-h-60 overflow-y-auto bg-canvas">
    {items.length === 0 ? (
      <div className="p-4 text-center text-xs text-gray-400">Carpeta vacía.</div>
    ) : (
      items.map((item) => (
        <div key={item.relativePath} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 hover:bg-surface-raised text-xs transition-colors">
          <button
            type="button"
            onClick={() => (item.isDirectory ? onNavigate(item.relativePath) : onAnalyze(item.relativePath))}
            className="flex items-center gap-2 min-w-0 text-left text-gray-200 hover:text-white cursor-pointer flex-1 font-mono"
          >
            {item.isDirectory ? <Folder className="w-4 h-4 text-accent-soft shrink-0" /> : <FileCode2 className="w-4 h-4 text-gray-400 shrink-0" />}
            <span className="truncate">{item.name}</span>
          </button>
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 pl-6 sm:pl-0">
            {item.isActive && <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-medium">Activo</span>}
            {item.isRelic && !item.isActive && onActivateModel && (
              <button type="button" disabled={isBusy} onClick={() => onActivateModel(item.relativePath)} className="px-3 py-1 rounded-full bg-accent-muted hover:bg-accent text-[11px] text-white font-medium transition-all duration-200 cursor-pointer active:scale-95">Montar</button>
            )}
            {!item.isDirectory && <span className="text-[11px] font-mono text-gray-400">{item.sizeMB} MB</span>}
            {(item.isDirectory || /\.(gguf|safetensors|relic)$/i.test(item.name)) && (
              <button type="button" onClick={() => onAnalyze(item.relativePath)} className="px-3 py-1 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-[11px] text-gray-200 hover:text-white font-medium transition-all duration-200 cursor-pointer active:scale-95">Analizar</button>
            )}
          </div>
        </div>
      ))
    )}
  </div>
);

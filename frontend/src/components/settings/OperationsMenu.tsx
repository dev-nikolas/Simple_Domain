/**
 * Simple Domain — Menú Desplegable de Adjuntar Archivos (+) (Material 3 Dark)
 * Acceso directo a ingesta de archivos CSV/JSON para la conversación activa.
 */

import React, { useState, useRef, useEffect } from 'react';
import { Plus, Upload, AlertCircle, Loader2 } from 'lucide-react';

interface OperationsMenuProps {
  onFileSelected?: (file: File) => void;
  isProcessing?: boolean;
}

export const OperationsMenu: React.FC<OperationsMenuProps> = ({
  onFileSelected,
  isProcessing = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuId = 'operations-menu-popover';

  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
        (menuRef.current?.querySelector('button') as HTMLButtonElement | null)?.focus();
      }
    };
    document.addEventListener('mousedown', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => { document.removeEventListener('mousedown', handleDocumentClick); document.removeEventListener('keydown', handleKeyDown); };
  }, [isOpen]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'csv' && ext !== 'json') {
      setErrorMsg('Formato no admitido. Usa .csv o .json');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('El archivo excede el límite de 4 MB.');
      return;
    }

    setIsOpen(false);
    if (onFileSelected) {
      onFileSelected(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="relative font-sans text-xs select-none" ref={menuRef}>
      <input
        id="chat-file-upload-input"
        ref={fileInputRef}
        type="file"
        accept=".csv, .json, text/csv, application/json"
        onChange={handleFileSelect}
        className="hidden"
      />

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        disabled={isProcessing}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        className="flex items-center justify-center w-9 h-9 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-relic-text hover:text-relic-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg cursor-pointer disabled:opacity-50"
        title="Adjuntar archivo CSV o JSON al chat"
        aria-label="Adjuntar archivo CSV o JSON al chat"
      >
        {isProcessing ? (
          <Loader2 className="w-4 h-4 animate-spin text-relic-muted" />
        ) : (
          <Plus className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-45 text-relic-text' : ''}`} />
        )}
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label="Adjuntar archivo"
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-full left-0 mb-2 w-72 bg-relic-surface-1 border border-relic-border rounded-card p-3 space-y-2.5 z-50 shadow-cyber-panel animate-m3-enter"
        >
          <div className="flex items-center justify-between border-b border-relic-border pb-2 text-xs text-relic-muted">
            <span className="font-medium text-relic-text">Adjuntar archivo</span>
            <span className="text-xs text-relic-muted">CSV / JSON</span>
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 p-2.5 bg-relic-danger-subtle border border-relic-danger/40 text-relic-danger text-xs rounded-control">
              <AlertCircle className="w-4 h-4 text-relic-muted shrink-0" />
              <span className="truncate">{errorMsg}</span>
            </div>
          )}

          <label
            htmlFor="chat-file-upload-input"
            tabIndex={0}
            role="button"
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
            className="w-full flex items-center gap-3 p-2.5 bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-left transition-colors group cursor-pointer rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg"
          >
            <div className="p-2 bg-relic-surface-2 text-relic-muted rounded-control shrink-0">
              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-relic-text truncate">
                {isProcessing ? 'Procesando archivo…' : 'Seleccionar archivo'}
              </div>
              <div className="text-xs text-relic-muted truncate">
                Datos estructurados (máx. 4 MB)
              </div>
            </div>
          </label>
        </div>
      )}
    </div>
  );
};

export default OperationsMenu;

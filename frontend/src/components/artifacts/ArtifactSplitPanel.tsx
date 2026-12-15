import React, { Suspense, lazy, useEffect, useState } from 'react';
import { relicPrismTheme } from '../chat/relicPrismTheme';
import { Check, Code2, Copy, Download, X } from 'lucide-react';
import { useArtifacts } from './ArtifactContext';

const SyntaxHighlighter = lazy(() =>
  import('react-syntax-highlighter').then((m) => ({ default: m.Prism as unknown as React.ComponentType<any> })),
);

export const ArtifactSplitPanel: React.FC = () => {
  const ctx = useArtifacts();
  const [copied, setCopied] = useState(false);
  const [highlightedCode, setHighlightedCode] = useState('');

  const activeCode = ctx?.activeArtifact?.code ?? '';
  useEffect(() => {
    const timer = setTimeout(() => setHighlightedCode(activeCode), 220);
    return () => clearTimeout(timer);
  }, [activeCode]);

  if (!ctx || !ctx.isOpen || !ctx.activeArtifact) return null;

  const isStreamingCode = highlightedCode !== activeCode;

  const { artifacts, activeArtifact, selectArtifact, closePanel } = ctx;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeArtifact.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([activeArtifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeArtifact.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const rawCode = (
    <pre className="m-0 p-4 text-xs leading-[1.65] font-mono text-relic-text whitespace-pre overflow-x-auto">
      {activeArtifact.code}
    </pre>
  );

  return (
    <aside
      aria-label="Panel de artefactos"
      className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[48%] xl:w-[50%] max-w-full h-full flex flex-col bg-relic-surface-1 border-l border-relic-border animate-m3-enter"
    >
      {/* Tabs + Actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-relic-surface-1 border-b border-relic-border shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
          {artifacts.map((art) => {
            const active = art.id === activeArtifact.id;
            return (
              <button
                key={art.id}
                type="button"
                onClick={() => selectArtifact(art.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-relic-bg text-relic-text border border-relic-border'
                    : 'text-relic-muted hover:text-relic-text hover:bg-relic-surface-hover border border-transparent'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-relic-muted shrink-0" />
                <span className="truncate max-w-[150px]">{art.filename}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover border border-relic-border text-xs text-relic-text transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-relic-ok" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-xs font-medium text-relic-accent-fg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar</span>
          </button>
          <button
            type="button"
            onClick={closePanel}
            aria-label="Cerrar panel de artefactos"
            className="p-1.5 rounded-control text-relic-muted hover:text-relic-text hover:bg-relic-surface-hover transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subheader */}
      <div className="flex items-center justify-between px-4 py-2 text-xs text-relic-muted border-b border-relic-border shrink-0">
        <span className="font-mono">{activeArtifact.language || 'text'}</span>
        <span>{activeArtifact.lineCount} líneas</span>
      </div>

      {/* Code Canvas */}
      <div className="flex-1 overflow-auto bg-relic-bg p-2">
        {isStreamingCode ? (
          rawCode
        ) : (
          <Suspense fallback={rawCode}>
            <SyntaxHighlighter
              style={relicPrismTheme}
              language={activeArtifact.language || 'text'}
              PreTag="div"
              showLineNumbers
              lineNumberStyle={{
                color: 'var(--text-muted)',
                fontSize: '11px',
                minWidth: '2.75em',
                paddingRight: '1em',
                userSelect: 'none',
              }}
              customStyle={{
                margin: 0,
                padding: '12px 14px',
                background: 'transparent',
                fontSize: '12.5px',
                lineHeight: '1.65',
              }}
            >
              {activeArtifact.code}
            </SyntaxHighlighter>
          </Suspense>
        )}
      </div>
    </aside>
  );
};

/**
 * Simple Domain — Componente Modular CodeBlock
 * Bloques >= 6 líneas se muestran como tarjeta de Artefacto (abre Split-View estilo Claude).
 * Bloques cortos (< 6 líneas) se renderizan inline con Copiar y Descargar.
 */

import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Copy, Check, Download, Terminal } from 'lucide-react';
import { relicPrismTheme } from './relicPrismTheme';
import { useArtifacts } from '../artifacts/ArtifactContext';
import { ArtifactCard } from '../artifacts/ArtifactCard';
import { computeArtifactId, getExtensionForLanguage, inferArtifactMeta } from '../artifacts/artifactTypes';

const SyntaxHighlighter = lazy(() =>
  import('react-syntax-highlighter').then((m) => ({ default: m.Prism as unknown as React.ComponentType<any> })),
);

interface CodeBlockProps {
  language: string;
  codeString: string;
  blockId?: string;
  props?: any;
}

const ARTIFACT_LINE_THRESHOLD = 6;

export const CodeBlock: React.FC<CodeBlockProps> = React.memo(({ language, codeString, blockId, props }) => {
  const [copied, setCopied] = useState<boolean>(false);
  const artifactsCtx = useArtifacts();

  const cleanLang = (language || 'text').toLowerCase();
  const lineCount = codeString.split('\n').length;
  const isArtifact = Boolean(artifactsCtx) && lineCount >= ARTIFACT_LINE_THRESHOLD;

  const artifact = useMemo(() => {
    const meta = inferArtifactMeta(cleanLang, codeString);
    return {
      id: blockId || computeArtifactId(cleanLang, codeString),
      title: meta.title,
      filename: meta.filename,
      language: cleanLang,
      code: codeString,
      lineCount,
    };
  }, [blockId, cleanLang, codeString, lineCount]);

  useEffect(() => {
    if (!isArtifact || !artifactsCtx) return;
    // Debounce: evita registrar en cada delta de streaming; registra al estabilizar el bloque.
    const timer = window.setTimeout(() => {
      artifactsCtx.registerArtifact(artifact);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isArtifact, artifactsCtx, artifact]);

  if (isArtifact && artifactsCtx) {
    return (
      <ArtifactCard
        artifact={artifact}
        isActive={artifactsCtx.isOpen && artifactsCtx.activeArtifactId === artifact.id}
        onOpen={artifactsCtx.openArtifact}
      />
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback silencioso
    }
  };

  const handleDownload = () => {
    const ext = getExtensionForLanguage(cleanLang);
    const blob = new Blob([codeString], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codigo.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const rawFallback = (
    <pre className="m-0 p-3 text-xs leading-relaxed font-mono text-relic-text whitespace-pre overflow-x-auto">
      {codeString}
    </pre>
  );

  return (
    <div className="my-3 rounded-card overflow-hidden border border-relic-border bg-relic-bg shadow-cyber-panel group relative font-mono max-w-full min-w-0">
      <div className="flex items-center justify-between gap-2 bg-relic-surface-1 px-4 py-2 text-xs border-b border-relic-border select-none min-w-0">
        <div className="flex items-center space-x-2 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-relic-muted shrink-0" />
          <span className="font-semibold uppercase tracking-wider text-relic-text px-2 py-0.5 bg-relic-surface-2 rounded-badge text-xs shrink-0">
            {cleanLang}
          </span>
          <span className="text-relic-muted text-xs hidden sm:inline truncate">
            {lineCount} {lineCount === 1 ? 'línea' : 'líneas'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            aria-label={`Descargar código ${cleanLang}`}
            className="flex items-center gap-1 px-2.5 py-1 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text hover:text-relic-text transition-colors cursor-pointer font-sans text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="text-xs">Descargar</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={`Copiar código ${cleanLang}`}
            className="flex items-center gap-1 px-2.5 py-1 rounded-control bg-relic-surface-2 hover:bg-relic-surface-hover text-relic-text hover:text-relic-text transition-colors cursor-pointer font-sans text-xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-relic-ok" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="text-xs">{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-w-full min-w-0 text-xs leading-relaxed select-text cursor-text">
        <Suspense fallback={rawFallback}>
          <SyntaxHighlighter
            style={relicPrismTheme}
            language={cleanLang}
            PreTag="div"
            showLineNumbers={lineCount > 3}
            lineNumberStyle={{
              color: 'var(--text-muted)',
              fontSize: '10px',
              minWidth: '2.5em',
              paddingRight: '1em',
              userSelect: 'none',
            }}
            customStyle={{
              margin: 0,
              padding: '12px 14px',
              background: 'transparent',
              fontSize: '12px',
              lineHeight: '1.6',
            }}
            {...props}
          >
            {codeString}
          </SyntaxHighlighter>
        </Suspense>
      </div>
    </div>
  );
});

CodeBlock.displayName = 'CodeBlock';

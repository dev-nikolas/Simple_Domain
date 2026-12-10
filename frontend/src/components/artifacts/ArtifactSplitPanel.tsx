import React, { useState } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Code2, Copy, Download, X } from 'lucide-react';
import { useArtifacts } from './ArtifactContext';

export const ArtifactSplitPanel: React.FC = () => {
  const ctx = useArtifacts();
  const [copied, setCopied] = useState(false);

  if (!ctx || !ctx.isOpen || !ctx.activeArtifact) return null;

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

  return (
    <aside
      aria-label="Panel de artefactos"
      className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[48%] xl:w-[50%] max-w-full h-full flex flex-col bg-[#12141a] border-l border-white/10 animate-m3-enter"
    >
      {/* Tabs + Actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#16181f] border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
          {artifacts.map((art) => {
            const active = art.id === activeArtifact.id;
            return (
              <button
                key={art.id}
                type="button"
                onClick={() => selectArtifact(art.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0d0e11] text-gray-100 border border-[#b83244]/45'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/5 border border-transparent'
                }`}
              >
                <Code2 className="w-3.5 h-3.5 text-[#e07080] shrink-0" />
                <span className="truncate max-w-[150px]">{art.filename}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-gray-200 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#9e2a3b] hover:bg-[#b83244] text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar</span>
          </button>
          <button
            type="button"
            onClick={closePanel}
            aria-label="Cerrar panel de artefactos"
            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subheader */}
      <div className="flex items-center justify-between px-4 py-2 text-[11px] text-gray-400 border-b border-white/5 shrink-0">
        <span className="font-mono">{activeArtifact.language || 'text'}</span>
        <span>{activeArtifact.lineCount} líneas</span>
      </div>

      {/* Code Canvas */}
      <div className="flex-1 overflow-auto bg-[#0d0e11] p-2">
        <SyntaxHighlighter
          style={vscDarkPlus as any}
          language={activeArtifact.language || 'text'}
          PreTag="div"
          showLineNumbers
          lineNumberStyle={{
            color: '#525866',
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
      </div>
    </aside>
  );
};

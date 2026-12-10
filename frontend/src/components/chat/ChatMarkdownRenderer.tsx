/**
 * Simple Domain — Renderizador Markdown Modular para ChatMessageBubble
 * Soporta GFM, matemáticas LaTeX/KaTeX (inline/bloque) y bloques de código (incl. diff).
 * Render seguro: ReactMarkdown escapa HTML; estilos evitan desborde con símbolos raros.
 */

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { CodeBlock } from './CodeBlock';

export const ChatMarkdownRenderer: React.FC<{ content: string }> = ({ content }) => {
  const normalizedContent = (content || '').replace(/^\._\.\s*/g, '');
  return (
    <div className="markdown-renderer min-w-0 max-w-full break-words [overflow-wrap:anywhere] [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:max-w-full [&_.katex-display]:py-1 [&_.katex-display>.katex]:whitespace-normal [&_.katex]:text-inherit [&_.katex]:max-w-full">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
      components={{
        code({ node, inline, className, children, ...props }: any) {
          const match = /language-([\w-]+)/.exec(className || '');
          const codeString = String(children ?? '').replace(/\n$/, '');
          const isBlock = !inline && (match || String(children ?? '').includes('\n'));

          if (isBlock) {
            const lang = (match?.[1] || 'text').toLowerCase();
            const offset = node?.position?.start?.offset ?? node?.position?.start?.line ?? 0;
            return <CodeBlock language={lang} codeString={codeString} blockId={`blk_${offset}_${lang}`} props={props} />;
          }

          return (
            <code
              className="bg-white/[0.06] text-danger-soft px-1.5 py-0.5 rounded-md text-[12px] font-mono border border-white/10 break-words [overflow-wrap:anywhere]"
              {...props}
            >
              {children}
            </code>
          );
        },
        pre({ children }) {
          // CodeBlock ya renderiza su propio contenedor; evitamos <pre> doble.
          return <>{children}</>;
        },
        a({ href, children, ...props }) {
          return (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-400 underline hover:text-red-300 font-medium break-all"
              {...props}
            >
              {children}
            </a>
          );
        },
        table({ children }) {
          return (
            <div className="overflow-x-auto max-w-full min-w-0 my-4">
              <table className="w-full min-w-[320px] border-collapse text-left font-sans text-[13px] tabular-nums">{children}</table>
            </div>
          );
        },
        th({ children }) {
          return <th className="py-2.5 pr-6 pl-1 font-semibold text-white border-b border-white/20">{children}</th>;
        },
        td({ children }) {
          return <td className="py-2.5 pr-6 pl-1 border-b border-white/10 text-gray-200 break-words [overflow-wrap:anywhere]">{children}</td>;
        },
        blockquote({ children }) {
          return (
            <blockquote className="border-l-2 border-accent/70 pl-3 my-2 text-gray-300 italic text-[13px] bg-accent-muted/10 py-1.5 rounded-r-lg min-w-0">
              {children}
            </blockquote>
          );
        },
        p({ children }) {
          return <p className="mb-2.5 last:mb-0 break-words [overflow-wrap:anywhere]">{children}</p>;
        },
        ul({ children }) {
          return <ul className="list-disc pl-5 mb-2.5 space-y-1 min-w-0">{children}</ul>;
        },
        ol({ children }) {
          return <ol className="list-decimal pl-5 mb-2.5 space-y-1 min-w-0">{children}</ol>;
        },
        li({ children }) {
          return <li className="break-words [overflow-wrap:anywhere] min-w-0">{children}</li>;
        },
        img({ src, alt, ...props }) {
          return <img src={src} alt={alt || ''} className="max-w-full h-auto rounded-xl border border-white/10" loading="lazy" {...props} />;
        },
        hr() {
          return <hr className="my-3 border-white/10" />;
        },
      }}
    >
      {normalizedContent}
    </ReactMarkdown>
  </div>
  );
};

/**
 * Simple Domain — Renderizador Markdown Modular para ChatMessageBubble
 */

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { CodeBlock } from './CodeBlock';

export const ChatMarkdownRenderer: React.FC<{ content: string }> = ({ content }) => (
  <ReactMarkdown
    remarkPlugins={[remarkGfm, remarkMath]}
    rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
    components={{
      code({ node, inline, className, children, ...props }: any) {
        const match = /language-(\w+)/.exec(className || '');
        const codeString = String(children ?? '').replace(/\n$/, '');

        return !inline && match ? (
          <CodeBlock language={match[1]} codeString={codeString} props={props} />
        ) : (
          <code className="bg-white/10 text-red-300 px-1.5 py-0.5 rounded-none text-[11px] font-mono border border-white/10" {...props}>
            {children}
          </code>
        );
      },
      a({ href, children, ...props }) {
        return (
          <a href={href} target="_blank" rel="noopener noreferrer" className="text-red-400 underline hover:text-red-300 font-medium break-all" {...props}>
            {children}
          </a>
        );
      },
      table({ children }) {
        return (
          <div className="overflow-x-auto my-4">
            <table className="w-full border-collapse text-left font-sans text-[13px] tabular-nums">{children}</table>
          </div>
        );
      },
      th({ children }) {
        return <th className="py-2.5 pr-6 pl-1 font-semibold text-white border-b border-white/20">{children}</th>;
      },
      td({ children }) {
        return <td className="py-2.5 pr-6 pl-1 border-b border-white/10 text-gray-200">{children}</td>;
      },
      blockquote({ children }) {
        return <blockquote className="border-l-2 border-cyber-red/70 pl-3 my-2 text-gray-400 italic text-[12px] bg-red-950/20 py-1 rounded-none">{children}</blockquote>;
      },
      p({ children }) {
        return <p className="mb-2.5 last:mb-0">{children}</p>;
      },
    }}
  >
    {content}
  </ReactMarkdown>
);

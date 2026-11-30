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
        const codeString = String(children).replace(/\n$/, '');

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
          <div className="overflow-x-auto my-3 border border-[#232736] rounded-none">
            <table className="min-w-full divide-y divide-[#232736] text-left text-xs font-mono">{children}</table>
          </div>
        );
      },
      th({ children }) {
        return <th className="bg-[#12131d] px-3 py-2 font-bold text-cyber-red uppercase tracking-wider text-[10px] border-b border-[#232736]">{children}</th>;
      },
      td({ children }) {
        return <td className="px-3 py-2 border-b border-[#232736]/40 text-gray-300 text-[11px]">{children}</td>;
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

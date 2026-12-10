export interface ChatArtifact {
  id: string;
  title: string;
  filename: string;
  language: string;
  code: string;
  lineCount: number;
}

const EXT_MAP: Record<string, string> = {
  python: 'py', py: 'py',
  javascript: 'js', js: 'js',
  typescript: 'ts', ts: 'ts',
  tsx: 'tsx', jsx: 'jsx',
  c: 'c', cpp: 'cpp', 'c++': 'cpp', h: 'h',
  rust: 'rs', rs: 'rs',
  go: 'go', java: 'java', cs: 'cs', csharp: 'cs',
  bash: 'sh', sh: 'sh', shell: 'sh',
  json: 'json', yaml: 'yml', yml: 'yml', toml: 'toml',
  html: 'html', css: 'css', sql: 'sql', markdown: 'md', md: 'md',
};

export function getExtensionForLanguage(lang: string): string {
  const key = (lang || '').trim().toLowerCase();
  return EXT_MAP[key] || 'txt';
}

export function inferArtifactMeta(language: string, code: string): { title: string; filename: string; ext: string } {
  const cleanLang = (language || 'text').trim().toLowerCase();
  const ext = getExtensionForLanguage(cleanLang);

  // Detect explicit filename comment on first line (e.g. "# neurona.py" or "// server.ts")
  const firstLine = (code.split('\n')[0] || '').trim();
  const fileMatch = firstLine.match(/(?:^|\s)([a-zA-Z0-9_.-]+\.(?:py|js|ts|tsx|jsx|c|cpp|h|rs|go|sh|json|html|css|sql|md|yml|yaml|cs|java))\b/);
  if (fileMatch) {
    const filename = fileMatch[1];
    const base = filename.replace(/\.[^.]+$/, '');
    const title = base.charAt(0).toUpperCase() + base.slice(1);
    return { title, filename, ext };
  }

  // Detect primary class or function name
  const symMatch = code.match(/(?:class|def|function|struct|interface|export\s+(?:default\s+)?(?:function|class|const))\s+([A-Za-z_][A-Za-z0-9_]*)/);
  if (symMatch && symMatch[1]) {
    const sym = symMatch[1];
    return {
      title: sym.charAt(0).toUpperCase() + sym.slice(1),
      filename: `${sym.toLowerCase()}.${ext}`,
      ext,
    };
  }

  const label = cleanLang === 'text' ? 'Archivo' : cleanLang.toUpperCase();
  return { title: `Código ${label}`, filename: `codigo.${ext}`, ext };
}

export function computeArtifactId(language: string, code: string): string {
  // Deterministic lightweight hash so streaming updates reuse the same artifact slot
  const head = `${language}:${code.slice(0, 120)}`;
  let hash = 2166136261;
  for (let i = 0; i < head.length; i++) {
    hash ^= head.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `art_${(hash >>> 0).toString(36)}`;
}

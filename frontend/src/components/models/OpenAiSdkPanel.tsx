import React, { useMemo, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { buildApiUrl } from '../../config/endpoints';

type SnippetId = 'python' | 'curl' | 'node' | 'models';

function buildSnippets(baseUrl: string): Record<SnippetId, { label: string; language: string; code: string }> {
  return {
    python: {
      label: 'Python',
      language: 'python',
      code: `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="relic-local",  # token local / no requerido en modo local
)

# 1) Listar modelos disponibles
for m in client.models.list().data:
    print(m.id)

# 2) Chat (usa el id del modelo activo)
resp = client.chat.completions.create(
    model="tu-modelo-activo",
    messages=[{"role": "user", "content": "Hola, dame un resumen de este proyecto."}],
)

print(resp.choices[0].message.content)`,
    },
    curl: {
      label: 'cURL',
      language: 'bash',
      code: `# Listar modelos
curl ${baseUrl}/models \\
  -H "Authorization: Bearer relic-local"

# Chat completion (reemplaza el model por uno listado arriba)
curl ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer relic-local" \\
  -d '{
    "model": "tu-modelo-activo",
    "messages": [
      {"role": "user", "content": "Hola, dame un resumen de este proyecto."}
    ]
  }'`,
    },
    node: {
      label: 'Node.js',
      language: 'js',
      code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}",
  apiKey: "relic-local", // token local / no requerido en modo local
});

// Listar modelos
const models = await client.models.list();
for (const m of models.data) console.log(m.id);

// Chat
const resp = await client.chat.completions.create({
  model: "tu-modelo-activo",
  messages: [{ role: "user", content: "Hola, dame un resumen de este proyecto." }],
});

console.log(resp.choices[0].message.content);`,
    },
    models: {
      label: 'Modelos (curl)',
      language: 'bash',
      code: `# Ver modelos y cuál está activo
curl ${baseUrl}/models -H "Authorization: Bearer relic-local"`,
    },
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const OpenAiSdkPanel: React.FC = () => {
  const baseUrl = useMemo(() => {
    // Gateway expone API OpenAI-compatible bajo /v1
    const url = buildApiUrl('/v1');
    return url.replace(/\/$/, '');
  }, []);
  const snippets = useMemo(() => buildSnippets(baseUrl), [baseUrl]);
  const [active, setActive] = useState<SnippetId>('python');
  const [copied, setCopied] = useState<SnippetId | null>(null);

  const handleCopy = async () => {
    const ok = await copyText(snippets[active].code);
    if (ok) {
      setCopied(active);
      window.setTimeout(() => setCopied((c) => (c === active ? null : c)), 1600);
    }
  };

  const current = snippets[active];

  return (
    <section className="border border-line-muted bg-canvas rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyber-red" />
            <h2 className="text-sm font-bold text-white tracking-tight">Conectar vía OpenAI SDK</h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono uppercase">
              Compatible
            </span>
          </div>
          <p className="text-xs text-gray-400 font-sans">
            Usa el endpoint local compatible con OpenAI. Cambia <code className="text-gray-200">model</code> por tu modelo activo.
          </p>
        </div>
        <div className="text-[11px] font-mono text-gray-400 bg-canvas-deep border border-line-muted rounded px-2.5 py-1.5 break-all">
          <span className="text-gray-500">Base URL: </span>
          <span className="text-cyber-red">{baseUrl}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(snippets) as SnippetId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setActive(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              active === id
                ? 'bg-cyber-red text-white'
                : 'bg-surface-alt border border-line-muted text-gray-400 hover:text-white hover:border-line-muted'
            }`}
          >
            {snippets[id].label}
          </button>
        ))}
        <div className="flex-1" />
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-alt border border-line-muted text-gray-200 hover:text-white hover:border-line-muted text-xs font-medium cursor-pointer"
          aria-label="Copiar snippet"
        >
          {copied === active ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied === active ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>

      <div className="relative">
        <div className="absolute top-2 right-2 text-[10px] font-mono text-gray-500 uppercase">{current.language}</div>
        <pre className="bg-canvas-deep border border-line-muted rounded-lg p-4 overflow-x-auto text-[11px] leading-relaxed font-mono text-gray-200">
          <code>{current.code}</code>
        </pre>
      </div>

      <p className="text-[11px] text-gray-500 font-sans">
        Respuesta en formato OpenAI <code className="text-gray-400">chat.completions</code>. Si ejecutas con autenticación, usa tu token como <code className="text-gray-400">api_key</code>.
      </p>
    </section>
  );
};

export default OpenAiSdkPanel;

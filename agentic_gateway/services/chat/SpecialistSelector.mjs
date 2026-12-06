// Simple Domain — SpecialistSelector
// Política C-Policy: decide Nivel A (MoC in-model) vs Nivel B (delegate_specialist_task).
// Heurística simple, determinista y explicable.

export const LEVEL_A = 'A'; // MoC in-model
export const LEVEL_B = 'B'; // delegate_specialist_task

const DEFAULT_THRESHOLDS = {
  // above this, prefer delegation (large context / doc)
  largeInputChars: 6000,
  largeDocRefs: 2,
  largeSnippets: 3,
  // below this, prefer in-model
  smallInputChars: 1200,
};

const DOMAIN_CAPABILITY_HINTS = {
  legal: ['legal', 'contracts', 'compliance'],
  medical: ['medical', 'health'],
  finance: ['finance', 'accounting'],
  vision: ['vision', 'image', 'ocr', 'multimodal'],
  code: ['code', 'programming', 'debug'],
  docs: ['summarization', 'long_context', 'retrieval'],
  data: ['data', 'sql', 'analysis'],
};

const B_INTENT_KEYWORDS = [
  'analiza este documento', 'analizar documento', 'resume este pdf', 'resumir documento',
  'contrato', 'legal', 'audita', 'auditoría', 'compliance', 'normativa',
  'revisa este repo', 'analiza este repo', 'código completo', 'codebase',
  'imagen', 'ocr', 'captura', 'screenshot',
  'traduce este documento largo', 'extrae datos de', 'dataset grande',
];

const A_INTENT_KEYWORDS = [
  'formatea', 'formatear', 'reescribe', 'reformular', 'corrige ortografía',
  'corrige redacción', 'traduce esta frase', 'resume en una línea',
  'título', 'headline', 'bullet', 'bullets', 'json', 'extrae el nombre',
  'clasifica', 'tono', 'corto', 'breve',
];

function normText(v) {
  return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function estimateInputChars(input = {}) {
  const parts = [];
  if (typeof input.text === 'string') parts.push(input.text);
  if (typeof input.prompt === 'string') parts.push(input.prompt);
  if (typeof input.goal === 'string') parts.push(input.goal);
  if (typeof input.context_notes === 'string') parts.push(input.context_notes);
  if (Array.isArray(input.snippets)) parts.push(input.snippets.map((s) => String(s || '')).join('\n'));
  if (Array.isArray(input.doc_refs)) parts.push(input.doc_refs.map((s) => String(s || '')).join('\n'));
  if (Array.isArray(input.messages)) {
    for (const m of input.messages) {
      if (m && typeof m.content === 'string') parts.push(m.content);
    }
  }
  return parts.join('\n').length;
}

function countArray(input = {}, key) {
  return Array.isArray(input[key]) ? input[key].filter(Boolean).length : 0;
}

function detectDomainHint(input = {}, intent = '') {
  const hay = normText([
    intent,
    input.domain,
    input.goal,
    input.prompt,
    input.text,
    ...(Array.isArray(input.tags) ? input.tags : []),
  ].filter(Boolean).join(' '));

  const hits = [];
  for (const [domain, caps] of Object.entries(DOMAIN_CAPABILITY_HINTS)) {
    for (const cap of caps) {
      if (hay.includes(normText(cap))) { hits.push({ domain, capability: cap }); break; }
    }
  }
  // direct domain label
  const explicit = normText(input.domain || '');
  if (explicit && DOMAIN_CAPABILITY_HINTS[explicit]) {
    hits.unshift({ domain: explicit, capability: DOMAIN_CAPABILITY_HINTS[explicit][0], explicit: true });
  }
  return hits;
}

function scoreIntent(text) {
  const t = normText(text);
  let a = 0;
  let b = 0;
  const aHits = [];
  const bHits = [];
  for (const kw of A_INTENT_KEYWORDS) { if (t.includes(normText(kw))) { a += 1; aHits.push(kw); } }
  for (const kw of B_INTENT_KEYWORDS) { if (t.includes(normText(kw))) { b += 1; bHits.push(kw); } }
  return { a, b, aHits, bHits };
}

function pickSpecialistModel(modelMetas = [], requiredCapabilities = [], { localOnly = false } = {}) {
  if (!Array.isArray(modelMetas) || modelMetas.length === 0) return null;
  const req = [...new Set((requiredCapabilities || []).map((c) => normText(c)).filter(Boolean))];
  let best = null;
  let bestScore = -1;
  for (const meta of modelMetas) {
    if (!meta || typeof meta !== 'object') continue;
    const policy = meta.policy && typeof meta.policy === 'object' ? meta.policy : {};
    if (localOnly && policy.local_only !== true) {
      // if localOnly required by caller, prefer local_only models
    }
    const caps = Array.isArray(meta.capabilities) ? meta.capabilities.map(normText) : [];
    const tags = Array.isArray(meta.tags) ? meta.tags.map(normText) : [];
    let score = 0;
    for (const r of req) {
      if (caps.includes(r)) score += 3;
      else if (tags.includes(r)) score += 2;
      else if (caps.some((c) => c.includes(r) || r.includes(c))) score += 1;
    }
    // small bonus for explicit specialist tagging
    if (tags.includes('specialist')) score += 0.5;
    if (localOnly && policy.local_only === true) score += 0.5;
    if (score > bestScore) { bestScore = score; best = meta; }
  }
  if (!best) return null;
  return { id: best.slug || best.id || null, score: bestScore, meta: best };
}

export class SpecialistSelector {
  constructor({ thresholds = {}, modelMetas = [] } = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...(thresholds || {}) };
    this.modelMetas = Array.isArray(modelMetas) ? modelMetas : [];
  }

  /**
   * Decide Nivel A (MoC in-model) vs Nivel B (delegate_specialist_task).
   * @param {object} input - { text/prompt/goal, context_notes, doc_refs, snippets, messages, domain, intent, capabilities, localOnly }
   * @param {object} ctx - { modelMetas, cachePolicy, confidence }
   * @returns {{level:'A'|'B', reason:string, specialist_model_id?:string|null, required_capabilities?:string[], constraints:object, signals:object}}
   */
  decide(input = {}, ctx = {}) {
    const thresholds = { ...this.thresholds, ...(ctx.thresholds || {}) };
    const modelMetas = Array.isArray(ctx.modelMetas) ? ctx.modelMetas : this.modelMetas;
    const intent = String(input.intent || input.domain || '');
    const textForIntent = [input.goal, input.prompt, input.text, input.context_notes].filter(Boolean).join('\n');
    const inputChars = estimateInputChars(input);
    const docRefs = countArray(input, 'doc_refs');
    const snippets = countArray(input, 'snippets');
    const domainHits = detectDomainHint(input, intent || textForIntent);
    const intentScore = scoreIntent(textForIntent || intent);
    const explicitLevel = String(input.force_level || input.level || '').toUpperCase();

    const requiredCapabilities = [...new Set([
      ...(Array.isArray(input.required_capabilities) ? input.required_capabilities : []),
      ...(Array.isArray(input.capabilities) ? input.capabilities : []),
      ...domainHits.map((h) => h.capability),
    ].map((c) => String(c || '').trim()).filter(Boolean))];

    const cachePolicy = String(input.cache_policy || ctx.cachePolicy || 'default');
    const cacheNoInsert = cachePolicy === 'no-insert';

    // Confidence heuristic (0..1): higher means "safe to handle in-model".
    let confidence = typeof ctx.confidence === 'number' ? ctx.confidence : 0.7;
    if (inputChars > thresholds.largeInputChars) confidence -= 0.25;
    if (docRefs >= thresholds.largeDocRefs) confidence -= 0.2;
    if (snippets >= thresholds.largeSnippets) confidence -= 0.15;
    if (intentScore.b > intentScore.a) confidence -= 0.15;
    if (intentScore.a > intentScore.b) confidence += 0.1;
    if (requiredCapabilities.length > 0 && domainHits.some((h) => h.explicit)) confidence -= 0.1;
    confidence = Math.max(0, Math.min(1, confidence));

    const reasons = [];
    let level = LEVEL_A;

    const largeContext = inputChars >= thresholds.largeInputChars || docRefs >= thresholds.largeDocRefs || snippets >= thresholds.largeSnippets;
    const smallContext = inputChars > 0 && inputChars <= thresholds.smallInputChars && docRefs === 0 && snippets <= 1;
    const strongBIntent = intentScore.b >= 1 && intentScore.b >= intentScore.a;
    const strongAIntent = intentScore.a >= 1 && intentScore.a > intentScore.b;

    if (explicitLevel === 'B') {
      level = LEVEL_B;
      reasons.push('explicit_level_b');
    } else if (explicitLevel === 'A') {
      level = LEVEL_A;
      reasons.push('explicit_level_a');
    } else if (largeContext) {
      level = LEVEL_B;
      reasons.push('large_context');
    } else if (strongBIntent && !smallContext) {
      level = LEVEL_B;
      reasons.push('specialist_intent');
    } else if (requiredCapabilities.length > 0 && domainHits.length > 0 && !smallContext) {
      level = LEVEL_B;
      reasons.push('domain_capability_match');
    } else if (strongAIntent || smallContext) {
      level = LEVEL_A;
      reasons.push(strongAIntent ? 'simple_intent' : 'small_context');
    } else {
      // Default: in-model unless confidence is low
      if (confidence < 0.45) {
        level = LEVEL_B;
        reasons.push('low_confidence');
      } else {
        level = LEVEL_A;
        reasons.push('default_in_model');
      }
    }

    const specialistPick = (level === LEVEL_B)
      ? pickSpecialistModel(modelMetas, requiredCapabilities, { localOnly: Boolean(input.localOnly) })
      : null;

    // Constraints: when delegating to specialist, default to no-insert to protect main chat KV/LRU.
    const constraints = {
      read_only: input.read_only !== undefined ? Boolean(input.read_only) : true,
      cache_policy: level === LEVEL_B ? (cacheNoInsert ? 'no-insert' : 'no-insert') : cachePolicy,
      max_output_chars: Math.min(1200, Number(input.max_output_chars) || 1200),
    };
    // Preserve caller-provided constraints without weakening cache isolation on B.
    if (input.constraints && typeof input.constraints === 'object') {
      Object.assign(constraints, input.constraints);
      if (level === LEVEL_B) constraints.cache_policy = 'no-insert';
    }
    if (Array.isArray(input.allowed_tools)) constraints.allowed_tools = input.allowed_tools;

    const decision = {
      level,
      reason: reasons.join('+'),
      required_capabilities: requiredCapabilities,
      constraints,
      signals: {
        input_chars: inputChars,
        doc_refs: docRefs,
        snippets: snippets,
        intent_a_score: intentScore.a,
        intent_b_score: intentScore.b,
        confidence: Number(confidence.toFixed(3)),
        domain_hits: domainHits.map((h) => h.domain),
        cache_policy_requested: cachePolicy,
      },
    };

    if (level === LEVEL_B) {
      decision.specialist_model_id = specialistPick?.id || null;
      decision.specialist_score = specialistPick?.score ?? 0;
      // Ensure B path always carries the no-insert constraint for KV isolation.
      decision.constraints.cache_policy = 'no-insert';
    }

    return decision;
  }

  shouldDelegate(input = {}, ctx = {}) {
    const d = this.decide(input, ctx);
    return d.level === LEVEL_B;
  }
}

export function decideSpecialistLevel(input = {}, ctx = {}) {
  return new SpecialistSelector(ctx).decide(input, ctx);
}

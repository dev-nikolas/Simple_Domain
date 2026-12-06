# Conversión de modelos a `.relic` — qué se puede y qué no

> Revisado el 2026-12-04 sobre el estado real del servidor (`RELIC-project` + `Simple_Domain`).
> Fuente de verdad: `RELIC-project/tools/converter/gguf_reader.py` y `agentic_gateway/services/models/*`.

---

## 1. Cómo funciona el pipeline

```
/admin/models  →  agentic_gateway (Node)
                 ├── paso 1: descarga  →  models/<slug>/source/   (HF API + Range .part)
                 └── paso 2: conversión →  python3 tools/export_base_and_golden.py
                                            --model models/<slug>/source
                                            --out-relic models/<slug>/<slug>.relic
                                            --quant q4_0_4x4 --fwht --skip-golden
                                                     ↓
                                        models/<slug>/<slug>.relic + metadata.json
                                                     ↓
                                        relic_engine_local  (binario relic_ai)
```

No existe un contenedor `relic-ai`: el motor es **`relic_engine_local`** (imagen `simple_domain-relic_engine`),
que monta `RELIC-project/models` en `/app/models`. El gateway monta la misma carpeta y es quien lanza Python
(Python 3.11 + numpy 1.24 dentro del contenedor).

La conversión **no** ocurre por "gateway mágico": es un subproceso Python con `--skip-golden`, por eso no
necesita torch/transformers.

---

## 2. Las 3 puertas que debe pasar un modelo

### Puerta 1 — Cuantización del GGUF

`SUPPORTED_GGML_TYPES = { F32, F16, BF16, Q4_0, Q8_0 }`

| Aceptado | Rechazado (`ERR_GGUF_KQUANT_UNSUPPORTED`) |
|---|---|
| F32, F16, BF16 | Q4_K / Q5_K / Q6_K (`Q4_K_M`, `Q5_K_M`, …) |
| Q4_0, Q8_0 | IQ1/IQ2/IQ3/IQ4 (`IQ4_XS`, `IQ4_NL`, …) |
| | MXFP4, TQ1_0, Q4_0_4_4/8_8 |

Motivo: el motor no re-cuantiza K-quants/I-quants; hacerlo degrada la precisión. Hay que partir de
F16/BF16/Q8_0/Q4_0 "limpios".

### Puerta 2 — Arquitectura (ops del grafo)

`ERR_ARCH_UNSUPPORTED` si el GGUF tiene cualquiera de estas:

- **MoE** (`blk.*.ffn_gate_inp.*`, `ffn_gate_exps.*`) — expertos
- **QK-norm por cabeza** (`attn_q_norm`, `attn_k_norm`)
- **QKV fusionado** (`attn_qkv.weight`)
- **LayerNorm con bias** (`attn_norm.bias`, `ffn_norm.bias`)
- **MLP sin SwiGLU** (falta `blk.0.ffn_gate.weight`)

Además rechaza `key_length != value_length` (`ERR_HEAD_DIM_MISMATCH`) y formas incoherentes
(`ERR_TENSOR_SHAPE_MISMATCH`).

El motor ejecuta **decoders densos** con: RMSNorm, RoPE, GQA y SwiGLU.

### Puerta 3 — Tokens / tamaño

- `max_seq_len` se recorta a `min(2048, context_length)` del GGUF.
- `--fwht` solo se aplica si `hidden_size % 256 == 0` (se desactiva solo).
- Espacio libre: se exige ~1.1 × tamaño de entrada + 256 MB de margen.

---

## 3. Tabla rápida por familia

| Familia | ¿Convierte? | Nota |
|---|---|---|
| **Qwen2 / Qwen2.5** densos | ✅ | incluye variantes con bias en QKV |
| **Llama 3.x** (3.1, 3.2) densos | ✅ | la mejor opción "uncensored/abliterated" |
| **Mistral / SmolLM** densos | ✅ | |
| Qwen3 (4B, 14B, 30B…) | ❌ | tienen QK-norm por cabeza |
| Gemma 2/3 | ❌ | normalización propia + softcap |
| Phi-3/4 | ❌ | LayerNorm/bias no soportados |
| gpt-oss-20b / 120b | ❌ | MoE (32 expertos) + attention sinks + MXFP4/IQ |
| Mixtral, DeepSeek, GLM, Qwen-MoE | ❌ | MoE |
| Mamba, RWKV, Jamba | ❌ | no son transformers densos |
| Cualquier cosa en Q4_K_M / IQ4_* | ❌ | cuantización pre-comprimida |

Regla mental: **denso + Qwen2.5/Llama/Mistral + Q4_0/Q8_0/F16/BF16**.

---

## 4. Caso concreto: `DavidAU/OpenAi-GPT-oss-20b-…-NEO-…-IQ4_NL`

Se inspeccionó la cabecera real del `.gguf` (160 MB iniciales) el 2026-12-04:

| Campo | Valor real |
|---|---|
| `general.architecture` | `gpt-oss` |
| `block_count` / `embedding_length` | 24 / 2880 |
| `expert_count` / `expert_used_count` | **32 / 4** (MoE) |
| Tipos de tensor | **IQ4_XS ×146**, Q5_1 ×24, F32 ×289 |
| Extras | `attn_sinks.weight` en las 24 capas |

Falla en **tres** puertas a la vez (cuantización IQ4_XS, MoE, attention sinks). Aunque se bajen los
11.8 GB, la conversión falla. Es una limitación del motor, no del frontend.

(El nombre dice IQ4_NL pero los pesos reales son IQ4_XS; el conversor rechaza ambos.)

---

## 5. Verificar un GGUF ANTES de descargarlo (2 minutos, sin bajar 12 GB)

La cabecera GGUF contiene arquitectura, nº de expertos y el tipo de cada tensor. Con un Range de los
primeros ~160 MB basta:

```bash
curl -sL -r 0-167772159 \
  "https://huggingface.co/<ORG>/<REPO>/resolve/main/<ARCHIVO>.gguf" -o /tmp/head.bin
```

Y parsear `general.architecture`, `*.expert_count` y el histograma de tipos de tensor. Si aparece
`MOE`, `IQ`, `K`, `MXFP4`, `q_norm` o `sinks` → no convertible.

También sirve el botón **Analizar** de `/admin/models` sobre un archivo ya descargado: devuelve los
mismos códigos (`ERR_GGUF_KQUANT_UNSUPPORTED`, `ERR_ARCH_UNSUPPORTED`, …).

---

## 6. Bugs de detección/descarga conocidos (estado 2026-12-04)

1. **Carpetas fantasma** — Carpetas `models/<slug>/` vacías (de intentos fallidos) no aparecen ni en
   `installed` ni en `staging`: `scanAllSourceFolders()` solo inspecciona `models/<slug>/source/` y
   devuelve `null` si está vacía. La API responde `staging: []` y la UI no puede mostrarlas.
   *Hecho:* se borraron 3 (`huihui-ai-qwen3-4b-abliterated`, `mradermacher-…qwen3-14b…`,
   `orcarouter-inkling-2-mini…`). Conviene que el backend las reporte como `orphan_folder`.
2. **Descarga todos los GGUF del repo** — `selectEssentialRepoFiles()` no permite elegir un archivo;
   si el repo tiene 20 quants (≈300 GB), intenta bajarlos todos y revienta por espacio.
3. **Ignora pesos en subcarpetas** — `if (path.includes('/') && !path.startsWith('tokenizer')) return false`.
   Repos con `Q4/…gguf` o `BF16/…gguf` dan "sin pesos compatibles".
4. **`pruneAlternateSources()`** deja un solo GGUF tras convertir (borra los demás y los `.part`).
   Es intencional, pero ojo si se suben varias quants a mano.

---

## 7. Recomendaciones prácticas

- Para "uncensored/abliterated" usar **Llama 3.2 / 3.1 abliterated** o **Qwen2.5 abliterated** en
  `Q4_0`, `Q8_0`, `F16` o `BF16`. Evitar Qwen3, gpt-oss, Gemma y todo lo MoE.
- Hardware de este servidor (i7-6600U, 15 GB RAM, sin GPU): cómodo hasta ~3B en `q4_0_4x4`;
  un 7-8B q4 entra pero lento; 14B+ no es viable en CPU.
- El `.relic` ocupa ~35-42 % de un F16 equivalente con `q4_0_4x4`.
- Nombres: `models/<slug>/<slug>.relic`; el slug debe coincidir con el de `metadata.json`.
- Tras convertir: `POST /v1/models/activate` con `models/<slug>/<slug>.relic` y luego `warmup`.

---

## 8. Pendiente / ideas

- [ ] Añadir dequant **IQ4_NL / IQ4_XS → F32 → q4_0_4x4** en `gguf_reader.py` (viable; solo para densos).
- [ ] Soportar **MoE + attention sinks** en el motor C99 (proyecto grande, kernels nuevos).
- [ ] Selector de archivo concreto en la descarga HF (evita bajar 300 GB).
- [ ] Reportar carpetas huérfanas en `/v1/models` para poder borrarlas desde la UI.
- [ ] Alternativa para modelos no soportados: servir con `llama-server` (OpenAI-compatible) y
      apuntar el gateway a ese endpoint externo.

# Harness Packs (MVP A)

Plano **offline** (harness2/lab) -> artefactos versionados -> promoción atómica -> gateway carga read-only.
**No** se ejecuta en el hot path de chat.

## Contrato `harness_pack.v1`
- `active.json` (puntero atómico, escrito por `temp+rename`; **no symlinks**)
- `vN/manifest.json`
- `vN/system_prompt.md` (base inmutable)
- `vN/tool_guidance.md` (inmutable)
- `vN/skills/*.md` (default skills del pack, determinísticas: `isDefault DESC, slug ASC`)
- `vN/guardrails.json` (solo intersección/restricción; nunca habilita tools apagadas por Control Plane)
- `vN/plugins_mcp.json` (solo intersección/restricción)
- `vN/memory_policy.json`
- `vN/eval_report.json` (resultado de gate; requerido para promover)

## Invariantes
- Prefijo KV-cache: el gateway ensambla primero el bloque inmutable del pack y después personalizaciones de usuario (`user_configs.system_prompt`, user skill overrides, memory).
- `max_pack_tokens` (default 1500, recomendado 1024–1500 para modelos locales 1.5B–3B) es gate duro.
- `guardrails.json`/`plugins_mcp.json` **nunca** escalan permisos sobre `connectors_state`/policy del Control Plane.
- Al promover skills, se siembran idempotente como `is_default=true` sin sobrescribir `user_skill_overrides`.

## Promover (atómico)
```bash
node scripts/harness_promote_pack.mjs --pack v1-manual
```

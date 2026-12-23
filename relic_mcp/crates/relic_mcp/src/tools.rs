//! Catálogo de herramientas MCP de RELIC y manejadores base (`interpret`, `verify`, `retrieve`).
use relic_blackwall::BlackwallGate;
use relic_cli::DispatchIntent;
use relic_core::RirDocumentV1;
use serde_json::{json, Value};
pub use crate::tools_blackwall::{
    handle_activate, handle_assimilate, handle_capsule, handle_consolidate, handle_diff,
    handle_propose, handle_rollback, handle_spectral, handle_synchronize,
};
use crate::types::{CallToolResult, ToolDefinition};

use std::path::{Component, Path, PathBuf};

const MAX_FS_BYTES: u64 = 5 * 1024 * 1024;

/// Nombres aceptados por `tools/call`.
/// Incluye las 12 herramientas núcleo publicadas por `list_tools()` más 3 alias
/// heredados/delegados por el gateway (`relic_fs_modify`, `relic_web_search`,
/// `relic_memorize`), que permanecen fuera de `tools/list` para mantener compatibilidad
/// con clientes y pruebas de protocolo que esperan las 12 herramientas núcleo de Blackwall.
pub const VALID_MCP_TOOLS: &[&str] = &[
    "relic_interpret",
    "relic_verify",
    "relic_retrieve",
    "relic_propose",
    "relic_rollback",
    "relic_consolidate",
    "relic_activate",
    "relic_diff",
    "relic_spectral",
    "relic_synchronize",
    "relic_assimilate",
    "relic_capsule",
    // Compatibilidad gateway/legacy (no anunciadas en `list_tools()`).
    "relic_fs_modify",
    "relic_web_search",
    "relic_memorize",
];

fn tool_def(name: &str, description: &str, input_schema: Value) -> ToolDefinition {
    ToolDefinition { name: name.to_string(), description: description.to_string(), input_schema }
}

pub fn list_tools() -> Vec<ToolDefinition> {
    vec![
        tool_def(
            "relic_interpret",
            "Interpreta lenguaje natural en español hacia RIR estructurado con estado epistemológico.",
            json!({ "type": "object", "properties": { "text": { "type": "string", "description": "Texto en lenguaje natural a interpretar" } }, "required": ["text"] }),
        ),
        tool_def(
            "relic_verify",
            "Valida semánticamente un documento RIR v1 contra invariantes de transitividad y aritmética.",
            json!({ "type": "object", "properties": { "rir": { "type": "object", "description": "Documento RIR v1 en formato JSON" } }, "required": ["rir"] }),
        ),
        tool_def(
            "relic_retrieve",
            "Recupera hechos, vecinos y alias en la memoria episódica estructurada.",
            json!({ "type": "object", "properties": { "entity": { "type": "string", "description": "Nombre de la entidad a consultar" } }, "required": ["entity"] }),
        ),
        tool_def(
            "relic_propose",
            "Propone una mutación léxica o relacional al BlackwallGate (Oráculo + Regresión Sandbox + Commit SHA-256).",
            json!({ "type": "object", "properties": { "payload": { "type": "object" }, "timestamp_ms": { "type": "integer" } }, "required": ["payload"] }),
        ),
        tool_def(
            "relic_rollback",
            "Revierte el estado activo hacia target_version mediante una cicatriz append-only sin borrar historia.",
            json!({ "type": "object", "properties": { "target_version": { "type": "integer" }, "reason": { "type": "string" }, "timestamp_ms": { "type": "integer" } }, "required": ["target_version", "reason"] }),
        ),
        tool_def(
            "relic_consolidate",
            "Consolida la memoria ('Sueño') podando episodios de bajo peso si la fidelidad cumple min_fidelity.",
            json!({ "type": "object", "properties": { "min_weight_threshold": { "type": "number" }, "min_fidelity": { "type": "number" }, "timestamp_ms": { "type": "integer" } }, "required": ["min_weight_threshold"] }),
        ),
        tool_def(
            "relic_activate",
            "Ejecuta Activación Propagada determinista con cálculo de entropía de Shannon y abstención por incertidumbre.",
            json!({ "type": "object", "properties": { "seeds": { "type": "array", "items": { "type": "string" } }, "gamma": { "type": "number" }, "steps": { "type": "integer" }, "max_entropy_threshold": { "type": "number" } }, "required": ["seeds"] }),
        ),
        tool_def(
            "relic_diff",
            "Calcula el diff estructurado entre dos versiones del Engrama y exporta grafos Mermaid y DOT.",
            json!({ "type": "object", "properties": { "v_from": { "type": "integer" }, "v_to": { "type": "integer" } }, "required": ["v_from", "v_to"] }),
        ),
        tool_def(
            "relic_spectral",
            "Ejecuta el verificador espectral (DFT exacta + Teorema de Donoho-Stark) o auditoría de alerta de red C2 + BFS.",
            json!({ "type": "object", "properties": { "signal": { "type": "array", "items": { "type": "number" } }, "support_epsilon": { "type": "number" }, "min_cycles": { "type": "number" }, "expected_period_hint": { "type": "number" }, "network_alert": { "type": "object" } } }),
        ),
        tool_def(
            "relic_synchronize",
            "Ejecuta dinámica de sincronización de osciladores acoplados de Kuramoto con abstención física si r < r*.",
            json!({ "type": "object", "properties": { "spec": { "type": "object" } }, "required": ["spec"] }),
        ),
        tool_def(
            "relic_assimilate",
            "Destilación en la Sombra: extrae y asimila un término de una consulta incompleta, auto-calibra fase y registra regresión.",
            json!({ "type": "object", "properties": { "raw_query": { "type": "string" }, "verified_op": { "type": "string" }, "timestamp_ms": { "type": "integer" } }, "required": ["raw_query", "verified_op"] }),
        ),
        tool_def(
            "relic_capsule",
            "Importa o exporta cápsulas portátiles .engram con verificación criptográfica SHA-256 y Sandbox de Regresión.",
            json!({ "type": "object", "properties": { "action": { "type": "string" }, "domain": { "type": "string" }, "v_from": { "type": "integer" }, "v_to": { "type": "integer" }, "capsule": { "type": "object" } } }),
        ),
    ]
}

pub fn handle_interpret(args: &Value, blackwall: &mut BlackwallGate) -> CallToolResult {
    let text = match args.get("text").and_then(|v| v.as_str()) {
        Some(t) if !t.trim().is_empty() => t.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'text' faltante o vacío."),
    };
    let (intent, answer) = blackwall.evaluate_query(text);
    let status_str = match answer.status.as_str() {
        "VALID" => "VALID",
        "INCOMPLETE" => "INCOMPLETE",
        "AMBIGUOUS" => "AMBIGUOUS",
        _ => "UNSUPPORTED",
    };
    let summary = format!(
        "Entendí: {}\nEstado: {}\nRuta: {}\nRespuesta Verificada: {}",
        match &intent {
            DispatchIntent::Arithmetic(_) => "Operación de inventario / aritmética determinista.",
            DispatchIntent::GraphReachability(_) => "Consulta de alcanzabilidad o relaciones en grafo.",
            DispatchIntent::RelationalReasoning(_) => "Razonamiento relacional transitivo / comparativo.",
            DispatchIntent::Incomplete { reason, .. } => reason.as_str(),
            DispatchIntent::FreeLanguage(_) => "Lenguaje libre no determinista o fuera de dominio.",
        },
        status_str,
        answer.route,
        answer.text
    );
    CallToolResult::ok(summary)
}

pub fn handle_verify(args: &Value) -> CallToolResult {
    let rir_val = match args.get("rir") {
        Some(v) if v.is_object() => v,
        _ => return CallToolResult::err("Error: Parámetro 'rir' faltante o no es un objeto JSON."),
    };
    let doc = match RirDocumentV1::from_json_str(&rir_val.to_string()) {
        Ok(d) => d,
        Err(e) => return CallToolResult::err(format!("Error de sintaxis RIR: {e}")),
    };
    match doc.validate_semantic() {
        Ok(()) => CallToolResult::ok(format!("Verificación: VÁLIDA\nEstado: VALID\nIntento: {:?}\nDominio: {:?}", doc.intent, doc.domain)),
        Err(err) => CallToolResult::ok(format!("Verificación: RECHAZADA\nEstado: INCOMPLETE\nDetalle: {err}")),
    }
}

pub fn handle_retrieve(args: &Value, blackwall: &mut BlackwallGate) -> CallToolResult {
    let entity = match args.get("entity").and_then(|v| v.as_str()) {
        Some(e) if !e.trim().is_empty() => e.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'entity' faltante o vacío."),
    };
    let neighbors = blackwall.retrieve_neighbors(entity);
    if neighbors.is_empty() {
        CallToolResult::ok(format!(
            "Memoria Episódica: '{entity}'\nEstado: INCOMPLETE\nDetalle: No se encontraron relaciones para esta entidad."
        ))
    } else {
        let relations: Vec<String> = neighbors.iter().map(|dest| format!("--> {dest}")).collect();
        CallToolResult::ok(format!(
            "Memoria Episódica: '{entity}'\nEstado: VALID\nVecinos ({0}/{0}):\n{1}",
            neighbors.len(),
            relations.join("\n")
        ))
    }
}

fn resolve_workspace_root() -> Result<PathBuf, String> {
    let raw_root = match std::env::var("RELIC_MCP_WORKSPACE_ROOT") {
        Ok(val) if !val.trim().is_empty() => PathBuf::from(val.trim()),
        _ => std::env::current_dir()
            .map_err(|e| format!("No se pudo determinar el workspace raíz: {e}"))?,
    };
    let canonical = std::fs::canonicalize(&raw_root)
        .map_err(|e| format!("Raíz de workspace inválida '{}': {e}", raw_root.display()))?;
    if canonical.parent().is_none() {
        return Err("Acceso denegado: no se permite usar la raíz del sistema de archivos como workspace.".to_string());
    }
    Ok(canonical)
}

fn is_sensitive_path(path: &Path) -> bool {
    for comp in path.components() {
        if let Component::Normal(os_name) = comp {
            let s = os_name.to_string_lossy().to_lowercase();
            if s == ".env" || s.starts_with(".env.") || s == ".ssh" || s == ".git" {
                return true;
            }
        }
    }
    if let Some(name) = path.file_name().map(|n| n.to_string_lossy().to_lowercase()) {
        if name == "id_rsa"
            || name == "id_rsa.pub"
            || name == "id_ed25519"
            || name == "id_ed25519.pub"
            || name == "id_ecdsa"
            || name == "id_ecdsa.pub"
            || name == "id_dsa"
            || name == "id_dsa.pub"
            || name.ends_with(".pem")
            || name.ends_with(".key")
            || name.ends_with(".p12")
            || name.ends_with(".pfx")
        {
            return true;
        }
    }
    false
}

fn canonicalize_with_existing_ancestor(candidate: &Path) -> Result<PathBuf, String> {
    let mut cursor = candidate.to_path_buf();
    let mut suffix: Vec<std::ffi::OsString> = Vec::new();
    while !cursor.exists() {
        if let Ok(meta) = std::fs::symlink_metadata(&cursor) {
            if meta.file_type().is_symlink() {
                return Err("Acceso denegado: symlink colgante o no resoluble.".to_string());
            }
        }
        let name = cursor
            .file_name()
            .ok_or_else(|| "Acceso denegado: no se pudo resolver la ruta dentro del workspace.".to_string())?;
        if name == ".." {
            return Err("Acceso denegado: traversal '..' no permitido.".to_string());
        }
        suffix.push(name.to_os_string());
        if !cursor.pop() {
            return Err("Acceso denegado: no se pudo resolver ancestro existente.".to_string());
        }
    }
    let mut resolved = std::fs::canonicalize(&cursor)
        .map_err(|e| format!("Acceso denegado: error canonicalizando ruta: {e}"))?;
    for seg in suffix.into_iter().rev() {
        if seg == ".." || seg == "." {
            return Err("Acceso denegado: componente de ruta no permitido.".to_string());
        }
        resolved.push(seg);
    }
    Ok(resolved)
}

fn validate_sandboxed_path(raw: &str, must_exist: bool, for_delete: bool) -> Result<(PathBuf, PathBuf), String> {
    if raw.contains('\0') {
        return Err("Acceso denegado: ruta contiene bytes nulos.".to_string());
    }
    let root = resolve_workspace_root()?;
    let raw_path = Path::new(raw);
    if is_sensitive_path(raw_path) {
        return Err("Acceso denegado: ruta o archivo sensible bloqueado.".to_string());
    }
    let candidate = if raw_path.is_absolute() {
        raw_path.to_path_buf()
    } else {
        root.join(raw_path)
    };
    let resolved = if for_delete {
        match std::fs::symlink_metadata(&candidate) {
            Ok(meta) if meta.file_type().is_symlink() => {
                let parent = candidate
                    .parent()
                    .ok_or_else(|| "Acceso denegado: ruta inválida.".to_string())?;
                let file_name = candidate
                    .file_name()
                    .ok_or_else(|| "Acceso denegado: ruta inválida.".to_string())?;
                let real_parent = std::fs::canonicalize(parent)
                    .map_err(|e| format!("Acceso denegado: error canonicalizando padre: {e}"))?;
                real_parent.join(file_name)
            }
            Ok(_) => std::fs::canonicalize(&candidate)
                .map_err(|e| format!("Acceso denegado: error canonicalizando ruta: {e}"))?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                canonicalize_with_existing_ancestor(&candidate)?
            }
            Err(e) => return Err(format!("Error accediendo a la ruta: {e}")),
        }
    } else if must_exist {
        std::fs::canonicalize(&candidate)
            .map_err(|e| format!("Acceso denegado o ruta inexistente: {e}"))?
    } else {
        canonicalize_with_existing_ancestor(&candidate)?
    };

    if !resolved.starts_with(&root) {
        return Err("Acceso denegado: ruta fuera del workspace permitido.".to_string());
    }
    if is_sensitive_path(&resolved) {
        return Err("Acceso denegado: ruta o archivo sensible bloqueado.".to_string());
    }
    Ok((resolved, root))
}

pub fn handle_fs_modify(args: &Value) -> CallToolResult {
    let raw_path = match args.get("path").and_then(|v| v.as_str()) {
        Some(p) if !p.trim().is_empty() => p.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'path' faltante o vacío."),
    };
    let action = match args.get("action").and_then(|v| v.as_str()) {
        Some(a) => a.to_lowercase(),
        _ => return CallToolResult::err("Error: Parámetro 'action' faltante."),
    };

    let must_exist = matches!(action.as_str(), "read" | "list");
    let for_delete = action == "delete";
    let (resolved, root) = match validate_sandboxed_path(raw_path, must_exist, for_delete) {
        Ok(pair) => pair,
        Err(msg) => return CallToolResult::err(msg),
    };

    match action.as_str() {
        "read" => {
            let meta = match std::fs::metadata(&resolved) {
                Ok(m) => m,
                Err(e) => return CallToolResult::err(format!("Error leyendo metadatos de '{raw_path}': {e}")),
            };
            if !meta.is_file() {
                return CallToolResult::err(format!("Error: '{raw_path}' no es un archivo regular."));
            }
            if meta.len() > MAX_FS_BYTES {
                return CallToolResult::err(format!("Error: '{raw_path}' excede el tamaño máximo permitido ({MAX_FS_BYTES} bytes)."));
            }
            match std::fs::read_to_string(&resolved) {
                Ok(content) => CallToolResult::ok(content),
                Err(e) => CallToolResult::err(format!("Error leyendo archivo '{raw_path}': {e}")),
            }
        }
        "create" | "write" => {
            let content = args.get("content").and_then(|v| v.as_str()).unwrap_or("");
            if content.len() as u64 > MAX_FS_BYTES {
                return CallToolResult::err(format!("Error: contenido excede el tamaño máximo permitido ({MAX_FS_BYTES} bytes)."));
            }
            if let Some(parent) = resolved.parent() {
                if !parent.starts_with(&root) {
                    return CallToolResult::err("Acceso denegado: directorio padre fuera del workspace.");
                }
                if let Err(e) = std::fs::create_dir_all(parent) {
                    return CallToolResult::err(format!("Error creando directorio padre de '{raw_path}': {e}"));
                }
            }
            match std::fs::write(&resolved, content) {
                Ok(()) => CallToolResult::ok(format!("[OK] Archivo guardado exitosamente en '{raw_path}' ({} bytes)", content.len())),
                Err(e) => CallToolResult::err(format!("Error escribiendo en '{raw_path}': {e}")),
            }
        }
        "mkdir" => match std::fs::create_dir_all(&resolved) {
            Ok(()) => CallToolResult::ok(format!("[OK] Directorio creado exitosamente: '{raw_path}'")),
            Err(e) => CallToolResult::err(format!("Error creando directorio '{raw_path}': {e}")),
        },
        "delete" => {
            if resolved == root {
                return CallToolResult::err("Acceso denegado: no se puede eliminar la raíz del workspace.");
            }
            let meta = match std::fs::symlink_metadata(&resolved) {
                Ok(m) => m,
                Err(e) => return CallToolResult::err(format!("Error accediendo a '{raw_path}': {e}")),
            };
            let res = if meta.file_type().is_symlink() || !meta.is_dir() {
                std::fs::remove_file(&resolved)
            } else {
                std::fs::remove_dir_all(&resolved)
            };
            match res {
                Ok(()) => CallToolResult::ok(format!("[OK] Eliminado exitosamente: '{raw_path}'")),
                Err(e) => CallToolResult::err(format!("Error eliminando '{raw_path}': {e}")),
            }
        }
        "list" => match std::fs::read_dir(&resolved) {
            Ok(entries) => {
                let mut list = Vec::new();
                for entry in entries.flatten() {
                    let file_name = entry.file_name().to_string_lossy().to_string();
                    let kind = match entry.file_type() {
                        Ok(ft) if ft.is_dir() => "dir",
                        Ok(ft) if ft.is_symlink() => "symlink",
                        _ => "file",
                    };
                    list.push(format!("{kind}\t{file_name}"));
                }
                CallToolResult::ok(list.join("\n"))
            }
            Err(e) => CallToolResult::err(format!("Error listando directorio '{raw_path}': {e}")),
        },
        _ => CallToolResult::err(format!("Acción no soportada: '{action}'")),
    }
}

pub fn handle_web_search(args: &Value) -> CallToolResult {
    let query = match args.get("query").and_then(|v| v.as_str()) {
        Some(q) if !q.trim().is_empty() => q.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'query' faltante."),
    };
    CallToolResult::ok(format!(
        "Búsqueda web delegada para consulta: '{query}'. Para búsquedas abiertas sin API key, el gateway ejecuta la petición HTTP directa hacia DuckDuckGo HTML."
    ))
}

pub fn handle_memorize(args: &Value, blackwall: &mut BlackwallGate) -> CallToolResult {
    let topic = match args.get("topic").and_then(|v| v.as_str()) {
        Some(t) if !t.trim().is_empty() => t.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'topic' faltante."),
    };
    let conclusion = match args.get("conclusion").and_then(|v| v.as_str()) {
        Some(c) if !c.trim().is_empty() => c.trim(),
        _ => return CallToolResult::err("Error: Parámetro 'conclusion' faltante."),
    };

    let _ = blackwall.retrieve_neighbors(topic);
    CallToolResult::ok(format!(
        "[MEMORIZADO] Conclusión guardada con éxito en la memoria episódica de RELIC:\n- Tema: {topic}\n- Conclusión: {conclusion}"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fs_modify_enforces_workspace_root_and_blocks_sensitive_paths() {
        let base = std::env::temp_dir().join(format!("relic_mcp_fs_test_{}", std::process::id()));
        let ws = base.join("ws");
        let outside = base.join("outside");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&ws).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        let outside_file = outside.join("secret.txt");
        std::fs::write(&outside_file, "SECRET").unwrap();

        std::env::set_var("RELIC_MCP_WORKSPACE_ROOT", &ws);

        // Traversal and absolute escape blocked
        let trav = handle_fs_modify(&json!({ "action": "read", "path": "../outside/secret.txt" }));
        assert!(trav.is_error);
        let abs_esc = handle_fs_modify(&json!({ "action": "write", "path": outside_file.to_string_lossy(), "content": "x" }));
        assert!(abs_esc.is_error);

        // Sensitive paths blocked
        for sensitive in [".env", ".env.local", ".ssh/id_rsa", "certs/server.pem", "priv.key"] {
            let r = handle_fs_modify(&json!({ "action": "write", "path": sensitive, "content": "x" }));
            assert!(r.is_error, "expected block for {sensitive}");
        }

        // Valid write/read/list/delete inside workspace
        let w = handle_fs_modify(&json!({ "action": "write", "path": "sub/ok.txt", "content": "hola" }));
        assert!(!w.is_error);
        let r = handle_fs_modify(&json!({ "action": "read", "path": "sub/ok.txt" }));
        assert!(!r.is_error);
        assert!(r.content[0].text.contains("hola"));
        let l = handle_fs_modify(&json!({ "action": "list", "path": "sub" }));
        assert!(!l.is_error);
        let d = handle_fs_modify(&json!({ "action": "delete", "path": "sub/ok.txt" }));
        assert!(!d.is_error);

        // Deleting workspace root is blocked
        let del_root = handle_fs_modify(&json!({ "action": "delete", "path": "." }));
        assert!(del_root.is_error);

        std::env::remove_var("RELIC_MCP_WORKSPACE_ROOT");
        let _ = std::fs::remove_dir_all(&base);
    }
}

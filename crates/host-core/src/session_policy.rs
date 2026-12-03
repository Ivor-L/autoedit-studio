//! Immutable Host-owned discussion restrictions. No permission or mode grants
//! can widen this capability ceiling. The existing KV extension needs no schema migration.
use crate::{
    db::Database,
    tools::{ToolsExecuteParams, ToolsExecuteResult},
};
use anyhow::{anyhow, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const NS: &str = "session-restrictions";
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SessionPurpose {
    #[serde(rename = "nexcut-work-discussion")]
    NexcutWorkDiscussion,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Restriction {
    version: u8,
    purpose: SessionPurpose,
}

pub fn read(db: &Database, id: &str) -> Result<Option<SessionPurpose>> {
    let Some(value) = db.kv_get(NS, id)? else {
        return Ok(None);
    };
    let record: Restriction = serde_json::from_value(value)
        .map_err(|_| anyhow!("invalid durable session restriction"))?;
    if record.version != 1 {
        return Err(anyhow!("unsupported durable session restriction"));
    }
    Ok(Some(record.purpose))
}
/// Monotonic: no public operation deletes or replaces an existing restriction.
pub fn restrict(db: &Database, id: &str, purpose: SessionPurpose) -> Result<()> {
    if !crate::sessions::session_exists(db, id)? {
        return Err(anyhow!("session not found"));
    }
    match read(db, id)? {
        Some(existing) if existing != purpose => Err(anyhow!("session restriction is immutable")),
        Some(_) => Ok(()),
        None => db.kv_set(NS, id, &json!({"version":1,"purpose":purpose})),
    }
}
pub fn remove_deleted(db: &Database, id: &str) -> Result<()> {
    db.kv_delete(NS, id)
}

pub fn tool_allowed(name: &str) -> bool {
    matches!(
        name,
        "Read"
            | "Glob"
            | "Grep"
            | "Skill"
            | "ToolSearch"
            | "asktool"
            | "TodoWrite"
            | "Task"
            | "TaskWait"
            | "TaskList"
            | "TaskStop"
            | "new_context"
            | "plugin_nexcut_creator_nexcut_script_check"
    )
}
pub fn refuse_cross_session(db: &Database, id: &str) -> Result<()> {
    if read(db, id)?.is_some() {
        return Err(anyhow!(
            "WORK_ACTION_REQUIRED: Work discussion cannot dispatch another session"
        ));
    }
    Ok(())
}
pub fn denial(p: &ToolsExecuteParams, started: std::time::Instant) -> ToolsExecuteResult {
    ToolsExecuteResult {
        tool_call_id: p.tool_call_id.clone(),
        ok: false,
        is_error: Some(true),
        content: json!({"code":"WORK_ACTION_REQUIRED", "error":"WORK_ACTION_REQUIRED: No action was performed. Use the Work action card and its explicit priced confirmation.", "toolName":p.tool_name}),
        duration_ms: started.elapsed().as_millis() as u64,
        denied: Some(true),
        error_code: Some("WORK_ACTION_REQUIRED".into()),
        command_shell_id: None,
    }
}
/// A corrupt policy denies even inspection; it never falls back to ordinary chat.
pub fn tool_denied(db: &Database, id: &str, name: &str) -> bool {
    match read(db, id) {
        Ok(None) => false,
        Ok(Some(_)) => !tool_allowed(name),
        Err(_) => true,
    }
}

pub fn parse_purpose(input: &Value) -> Result<Option<SessionPurpose>> {
    input
        .get("purpose")
        .filter(|v| !v.is_null())
        .map(|v| serde_json::from_value(v.clone()).map_err(|_| anyhow!("invalid session purpose")))
        .transpose()
}

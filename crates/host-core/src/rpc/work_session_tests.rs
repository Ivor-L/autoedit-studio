use super::*;

#[tokio::test]
async fn work_discussion_public_rpc_blocks_before_permissions_and_dispatch() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = AppState::open(dir.path()).unwrap();
    app.handshook = true;
    app.db
        .set_setting("app", &json!({"permissionMode":"auto"}))
        .unwrap();
    let state = Arc::new(Mutex::new(app));
    let (tx, mut rx) = mpsc::unbounded_channel();
    let created = handle_request(
        state.clone(),
        "session.create",
        json!({"purpose":"nexcut-work-discussion"}),
        tx.clone(),
    )
    .await
    .unwrap();
    assert_eq!(created["session"]["purpose"], "nexcut-work-discussion");
    let id = created["session"]["id"].as_str().unwrap();
    for name in [
        "Bash",
        "Write",
        "Edit",
        "GenerateImages",
        "Computer",
        "plugin_autoedit_studio_autoedit_engine_submit_presenter",
        "plugin_autoedit_studio_autoedit_engine_submit_edit",
        "plugin_autoedit_studio_autoedit_engine_generate_scripts",
        "plugin_autoedit_studio_autoedit_engine_get_publish",
        "plugin_autoedit_studio_autoedit_engine_add_material",
        "mcp_renamed_readonly",
        "plugin_browser_http",
        "unknown",
    ] {
        let result = handle_request(state.clone(), "tools.execute", json!({"sessionId":id,"toolCallId":"original-call","toolName":name,"args":{},"mode":"agent","risk":"low","permissionScope":"auto","planSafeActions":["all"]}), tx.clone()).await.unwrap();
        assert_eq!(
            result["errorCode"], "WORK_ACTION_REQUIRED",
            "{name}: {result}"
        );
        assert_eq!(result["toolCallId"], "original-call");
        assert_eq!(result["denied"], true);
        assert_eq!(result["content"]["code"], "WORK_ACTION_REQUIRED");
    }
    assert!(rx.try_recv().is_err(), "no plugin or permission dispatch");
}

#[tokio::test]
async fn work_discussion_reopens_and_rejects_malformed_policy() {
    let dir = tempfile::tempdir().unwrap();
    let id = {
        let mut app = AppState::open(dir.path()).unwrap();
        app.handshook = true;
        let state = Arc::new(Mutex::new(app));
        let (tx, _) = mpsc::unbounded_channel();
        let created = handle_request(
            state,
            "session.create",
            json!({"purpose":"nexcut-work-discussion"}),
            tx,
        )
        .await
        .unwrap();
        created["session"]["id"].as_str().unwrap().to_string()
    };
    let mut app = AppState::open(dir.path()).unwrap();
    app.handshook = true;
    let state = Arc::new(Mutex::new(app));
    let (tx, _) = mpsc::unbounded_channel();
    let got = handle_request(state.clone(), "session.get", json!({"id":id}), tx.clone())
        .await
        .unwrap();
    assert_eq!(got["session"]["purpose"], "nexcut-work-discussion");
    state
        .lock()
        .await
        .db
        .kv_set(
            "session-restrictions",
            &id,
            &json!({"purpose":"unrestricted"}),
        )
        .unwrap();
    let result = handle_request(state, "tools.execute", json!({"sessionId":id,"toolCallId":"bad-policy","toolName":"Read","args":{},"mode":"agent"}), tx).await.unwrap();
    assert_eq!(result["errorCode"], "WORK_ACTION_REQUIRED");
}

#[tokio::test]
async fn work_discussion_atomic_create_rollback_and_unknown_purpose() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = AppState::open(dir.path()).unwrap();
    app.handshook = true;
    app.db.conn().execute_batch("CREATE TRIGGER reject_policy BEFORE INSERT ON kv WHEN NEW.ns='session-restrictions' BEGIN SELECT RAISE(ABORT, 'synthetic policy write failure'); END;").unwrap();
    let state = Arc::new(Mutex::new(app));
    let (tx, _) = mpsc::unbounded_channel();
    for purpose in [
        json!("unknown"),
        json!({"purpose":"nexcut-work-discussion"}),
        json!("nexcut-work-discussion"),
    ] {
        assert!(handle_request(
            state.clone(),
            "session.create",
            json!({"purpose":purpose}),
            tx.clone()
        )
        .await
        .is_err());
        assert!(sessions::list_sessions(&state.lock().await.db)
            .unwrap()
            .is_empty());
    }
}

#[tokio::test]
async fn work_discussion_fork_inherits_and_collaboration_cannot_launder() {
    let dir = tempfile::tempdir().unwrap();
    let mut app = AppState::open(dir.path()).unwrap();
    app.handshook = true;
    let state = Arc::new(Mutex::new(app));
    let (tx, _) = mpsc::unbounded_channel();
    let created = handle_request(
        state.clone(),
        "session.create",
        json!({"purpose":"nexcut-work-discussion"}),
        tx.clone(),
    )
    .await
    .unwrap();
    let id = created["session"]["id"].as_str().unwrap();
    let fork = handle_request(
        state.clone(),
        "session.fork",
        json!({"sessionId":id}),
        tx.clone(),
    )
    .await
    .unwrap();
    assert_eq!(fork["session"]["purpose"], "nexcut-work-discussion");
    let inherited = handle_request(
        state.clone(),
        "session.create",
        json!({"inheritPermissionFromSessionId":id}),
        tx.clone(),
    )
    .await
    .unwrap();
    assert_eq!(inherited["session"]["purpose"], "nexcut-work-discussion");
    let target = handle_request(state.clone(), "session.create", json!({}), tx.clone())
        .await
        .unwrap();
    let target = target["session"]["id"].as_str().unwrap();
    {
        let st = state.lock().await;
        for method in ["session.collaboration.spawn", "session.collaboration.send"] {
            let error = crate::session_collaboration::handle(&st.db, method, &json!({"sourceSessionId":id,"sessionId":target,"pluginId":"fixture","content":"paid work","idempotencyKey":method})).unwrap_err();
            assert!(error.to_string().contains("WORK_ACTION_REQUIRED"));
        }
        sessions::configure_session_with_thinking(
            &st.db,
            id,
            "agent",
            None,
            None,
            None,
            Some("auto"),
        )
        .unwrap();
        assert_eq!(
            crate::session_policy::read(&st.db, id).unwrap(),
            Some(crate::session_policy::SessionPurpose::NexcutWorkDiscussion)
        );
    }
    handle_request(state.clone(), "session.delete", json!({"id":id}), tx)
        .await
        .unwrap();
    assert_eq!(
        state
            .lock()
            .await
            .db
            .kv_get("session-restrictions", id)
            .unwrap(),
        None
    );
}

#[tokio::test]
async fn work_discussion_safe_inspection_normal_chat_and_grants() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("fixture.txt"), "safe inspection").unwrap();
    let mut app = AppState::open(dir.path()).unwrap();
    app.handshook = true;
    app.db
        .set_setting("app", &json!({"permissionMode":"auto"}))
        .unwrap();
    let state = Arc::new(Mutex::new(app));
    let (tx, mut rx) = mpsc::unbounded_channel();
    let mut ids = Vec::new();
    for restricted in [false, true] {
        let input = if restricted {
            json!({"purpose":"nexcut-work-discussion","projectPath":dir.path()})
        } else {
            json!({"projectPath":dir.path()})
        };
        let created = handle_request(state.clone(), "session.create", input, tx.clone())
            .await
            .unwrap();
        let id = created["session"]["id"].as_str().unwrap().to_string();
        let result = handle_request(state.clone(), "tools.execute", json!({"sessionId":id,"toolCallId":"read","toolName":"Read","args":{"path":"fixture.txt"},"mode":"agent"}), tx.clone()).await.unwrap();
        assert_eq!(result["ok"], true, "{result}");
        ids.push(id);
    }
    state
        .lock()
        .await
        .session_grants
        .insert(ids[1].clone(), vec!["Write".into(), "Bash".into()]);
    for (i, id) in ids.iter().enumerate() {
        let result = handle_request(state.clone(), "tools.execute", json!({"sessionId":id,"toolCallId":"write","toolName":"Write","args":{"path":"new.txt","content":"normal chat"},"mode":"agent","permissionScope":"auto","delegationId":"child"}), tx.clone()).await.unwrap();
        if i == 0 {
            assert_eq!(result["ok"], true, "{result}");
        } else {
            assert_eq!(result["errorCode"], "WORK_ACTION_REQUIRED");
        }
    }
    while let Ok(notification) = rx.try_recv() {
        assert!(!notification.to_string().contains("plugins.execute"));
    }
    assert_eq!(
        std::fs::read_to_string(dir.path().join("new.txt")).unwrap(),
        "normal chat"
    );
}

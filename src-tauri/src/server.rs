use crate::config::{AppMode, HOOK_HOST};
use crate::overlay::next_video_async;
use crate::state::SharedState;
use std::collections::HashMap;
use std::io::Write;
use std::net::TcpStream;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tiny_http::{Header, Method, Request, Response, Server};

const MAX_SESSION_LEN: usize = 64;

fn parse_query(url: &str) -> (&str, HashMap<String, String>) {
    let mut parts = url.splitn(2, '?');
    let path = parts.next().unwrap_or("/");
    let mut params = HashMap::new();
    if let Some(q) = parts.next() {
        for pair in q.split('&').take(16) {
            if pair.is_empty() {
                continue;
            }
            let mut kv = pair.splitn(2, '=');
            let k = kv.next().unwrap_or("").to_string();
            let v = kv.next().unwrap_or("").to_string();
            params.insert(k, v);
        }
    }
    (path, params)
}

fn json_response(status_code: u16, body: String) -> Response<std::io::Cursor<Vec<u8>>> {
    let content_type =
        Header::from_bytes(&b"Content-Type"[..], &b"application/json; charset=utf-8"[..]).unwrap();
    Response::from_string(body)
        .with_status_code(status_code)
        .with_header(content_type)
}

/// Reject browser cross-origin requests (CSRF) and DNS-rebinding Host headers.
fn is_request_allowed(request: &Request, port: u16) -> bool {
    let expected_ip = format!("{HOOK_HOST}:{port}");
    let expected_local = format!("localhost:{port}");
    let mut saw_host = false;

    for header in request.headers() {
        let name = header.field.as_str().as_str().to_ascii_lowercase();
        let val = header.value.as_str().trim();
        if name == "origin" {
            return false;
        }
        if name == "host" {
            saw_host = true;
            let lower = val.to_ascii_lowercase();
            if lower != expected_ip
                && lower != expected_local
                && lower != HOOK_HOST
                && lower != "localhost"
            {
                return false;
            }
        }
    }
    saw_host
}

/// When a duplicate process launches, forward wake/settings intent to the running instance.
fn notify_running_instance(port: u16, open_settings: bool, initial_busy: Option<&str>) {
    let addr = format!("{HOOK_HOST}:{port}");
    if let Ok(mut stream) = TcpStream::connect_timeout(
        &addr.parse().unwrap(),
        Duration::from_millis(250),
    ) {
        let path = if open_settings {
            "/settings".to_string()
        } else if let Some(sid) = initial_busy {
            format!("/busy?session={sid}")
        } else {
            "/show?focus=1".to_string()
        };
        let req = format!(
            "POST {path} HTTP/1.1\r\nHost: {addr}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        );
        let _ = stream.write_all(req.as_bytes());
    }
}

pub fn spawn_hook_server(
    app: AppHandle,
    state: SharedState,
    port: u16,
    open_settings_arg: bool,
    initial_busy_arg: Option<String>,
) {
    thread::spawn(move || {
        let addr = format!("{HOOK_HOST}:{port}");
        let server = match Server::http(&addr) {
            Ok(s) => {
                eprintln!("[vibescroll] hook server listening on http://{addr}");
                s
            }
            Err(err) => {
                eprintln!(
                    "[vibescroll] port {addr} already in use ({err}); forwarding to running instance"
                );
                notify_running_instance(port, open_settings_arg, initial_busy_arg.as_deref());
                app.exit(0);
                return;
            }
        };

        for request in server.incoming_requests() {
            if !is_request_allowed(&request, port) {
                let _ =
                    request.respond(json_response(403, r#"{"error":"forbidden"}"#.to_string()));
                continue;
            }

            let method = request.method().clone();
            let url = request.url().to_string();
            let (path, params) = parse_query(&url);
            let session: String = params
                .get("session")
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(MAX_SESSION_LEN).collect())
                .unwrap_or_else(|| "default".to_string());

            let is_read_only = matches!(path, "/status" | "/health" | "/" | "/friends/status");
            if !is_read_only && method != Method::Post {
                let _ = request.respond(json_response(
                    405,
                    r#"{"error":"method_not_allowed"}"#.to_string(),
                ));
                continue;
            }

            let is_free = state.get_config().mode == AppMode::Free;

            let (code, body) = match path {
                "/busy" | "/working" => {
                    if is_free {
                        (
                            200,
                            r#"{"ignored":true,"mode":"free"}"#.to_string(),
                        )
                    } else {
                        let snap = state.mark_busy(&app, session);
                        (200, serde_json::to_string(&snap).unwrap_or_default())
                    }
                }
                "/idle" => {
                    if is_free {
                        (
                            200,
                            r#"{"ignored":true,"mode":"free"}"#.to_string(),
                        )
                    } else {
                        let clear_all = session == "*"
                            || params
                                .get("all")
                                .map(|v| v == "1" || v == "true")
                                .unwrap_or(false);
                        let snap = state.mark_idle(&app, Some(session), clear_all);
                        (200, serde_json::to_string(&snap).unwrap_or_default())
                    }
                }
                "/show" => {
                    let focus = params
                        .get("focus")
                        .map(|v| v == "1" || v == "true")
                        .unwrap_or(false);
                    let snap = state.manual_show(&app, focus);
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/hide" => {
                    let snap = state.manual_hide(&app);
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/toggle" => {
                    let snap = state.toggle_boss_hide(&app);
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/next" => {
                    next_video_async(&app);
                    let snap = state.snapshot();
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/settings" => {
                    let handle = app.clone();
                    thread::spawn(move || {
                        crate::show_settings_window(&handle);
                    });
                    let snap = state.snapshot();
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/friends/status" => {
                    let store = app.state::<crate::friends::FriendsStore>();
                    let snap = store.snapshot();
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/friends/check" => {
                    let handle = app.clone();
                    thread::spawn(move || crate::friends_sync::check_once(&handle, crate::config::Platform::Instagram));
                    (200, r#"{"ok":true}"#.to_string())
                }
                "/friends/refresh" => {
                    crate::friends_sync::collect_async(&app, crate::friends_sync::Collect::Latest);
                    let store = app.state::<crate::friends::FriendsStore>();
                    let snap = store.snapshot();
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                "/status" | "/health" | "/" => {
                    let snap = state.snapshot();
                    (200, serde_json::to_string(&snap).unwrap_or_default())
                }
                _ => (404, r#"{"error":"not_found"}"#.to_string()),
            };

            let _ = request.respond(json_response(code, body));
        }
    });
}

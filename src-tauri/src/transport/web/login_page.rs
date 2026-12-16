//! The password sign-in page. It is rendered by the server, not the SPA, so it
//! works before the app bundle loads and needs no script.

use super::login_target::LOGIN_TARGET_PARAM;
use base64::Engine;
use sha2::{Digest, Sha256};
use std::sync::OnceLock;

const LOGIN_PAGE_STYLE: &str = include_str!("login_page.css");

/// The ForgeDB mark from `packages/web-ui/public/logo.svg`, inlined because
/// signed-out requests cannot load app assets.
const LOGO_SVG: &str = r##"<svg class="logo" viewBox="100 100 824 824" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><linearGradient id="logo-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#242628"/><stop offset="1" stop-color="#131516"/></linearGradient></defs><rect x="108.4" y="108.4" width="807.1" height="807.1" rx="177.3" fill="url(#logo-tile)" stroke="#A68254" stroke-width="16.9"/><path fill="#FFFFFF" transform="translate(512.00 459.66) scale(0.25162 -0.25162) translate(-756.50 -745.00)" d="M664 0C1117 0 1397 280 1397 745C1397 1210 1117 1490 664 1490H116V0ZM469 302V1188H644C905 1188 1044 1068 1044 745C1044 422 905 302 649 302Z"/><rect x="376.9" y="728.1" width="270.2" height="50.7" rx="25.3" fill="#C9A46E"/></svg>"##;

const ERROR_ID: &str = "login-error";

/// Content-Security-Policy for the page: nothing loads, and only the page's own
/// stylesheet, pinned by hash, may apply.
pub(super) fn login_page_csp() -> &'static str {
    static CSP: OnceLock<String> = OnceLock::new();
    CSP.get_or_init(|| {
        let hash = base64::engine::general_purpose::STANDARD
            .encode(Sha256::digest(LOGIN_PAGE_STYLE.as_bytes()));
        format!(
            "default-src 'none'; style-src 'sha256-{hash}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        )
    })
}

/// `error` is a fixed server message and `target` must come from
/// `login_return_target`, whose character set needs no HTML escaping.
pub(super) fn render_login_page(action: &str, error: Option<&str>, target: Option<&str>) -> String {
    let (error, described) = match error {
        Some(message) => (
            format!("<p id=\"{ERROR_ID}\" class=\"error\" role=\"alert\">{message}</p>"),
            format!(" aria-invalid=\"true\" aria-describedby=\"{ERROR_ID}\""),
        ),
        None => (String::new(), String::new()),
    };
    let target = target
        .map(|target| {
            format!("<input type=\"hidden\" name=\"{LOGIN_TARGET_PARAM}\" value=\"{target}\">")
        })
        .unwrap_or_default();
    format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"color-scheme\" content=\"light dark\"><title>ForgeDB Web sign in</title><style>{LOGIN_PAGE_STYLE}</style></head><body><main>{LOGO_SVG}<h1>Sign in to ForgeDB Web</h1><p class=\"hint\">Enter the password for this server.</p>{error}<form method=\"post\" action=\"{action}\">{target}<label for=\"password\">Password</label><input id=\"password\" type=\"password\" name=\"password\" required autofocus autocomplete=\"current-password\"{described}><button type=\"submit\">Sign in</button></form></main></body></html>"
    )
}

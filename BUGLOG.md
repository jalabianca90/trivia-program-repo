# Bug Log

Track reproducible bugs, edge cases, and fixes for the **Persistent Trivia Program**.

---

## Status Legend
- **Open** — Confirmed, not yet fixed
- **Investigating** — Root cause under analysis
- **Fixed** — Resolved and verified (move to *Fixed Bugs* with version/commit)

---

## Open Bugs

*(No open bugs yet.)*

---

## Fixed Bugs

### [BUG-001] Stale CSS/JS served from browser cache after Cloud Run redeploys
- **Status:** Fixed (`v0.2.1`)
- **Severity:** Medium
- **View / Component:** `/` (Display), `/play` (Mobile), `/admin` (Admin) — Static Assets
- **Environment:** Google Cloud Run / Desktop & Mobile Browsers
- **Root Cause:** FastAPI served `/static/*` and HTML responses without `Cache-Control` headers or asset version query strings, so browsers reused cached v0.1 `styles.css` against new v0.2 HTML after redeploys (making Cloud Run look unstyled compared to local Docker).
- **Fix:** Added HTTP middleware in `app/main.py` setting `Cache-Control: no-cache` (fast ETag revalidation) for HTML views and `/static/*`, plus `?v=0.2.1` query strings on asset links across all three views.

---

## Bug Report Template

```markdown
### [BUG-001] Short descriptive title
- **Status:** Open
- **Severity:** Low | Medium | High | Critical
- **View / Component:** `/` (Display) | `/play` (Mobile) | `/admin` (Admin) | Backend / WebSocket | Docker
- **Environment:** Browser / OS / Device (e.g., iOS Safari, Chrome Desktop, Docker)
- **Steps to Reproduce:**
  1. ...
  2. ...
- **Expected Behavior:** ...
- **Actual Behavior:** ...
- **Notes / Fix Commit:** ...
```

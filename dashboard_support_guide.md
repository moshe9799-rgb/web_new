# Dashboard Support Guide / מדריך תמיכה ללוח הבקרה

Version: 1.0  
Last Updated: 2025-09-02

## 1. Purpose / מטרה
Provide a concise, operational guide for support / product teams to use (or design) a dashboard that manages:
- Create Rule (יצירת כלל)
- Modify Rule (עדכון כלל)
- Delete Rule (מחיקת כלל)
- List All Rules (רשימת כל הכללים)
- List All Events (רשימת כל האירועים)

Covers UI fields, API endpoints, validation, concurrency (ETag), filtering, error handling and best practices.

---
## 2. Authentication & Scopes / אימות והרשאות
| Feature | Required Scope(s) |
|---------|-------------------|
| List Rules | `rules:read` |
| Create Rule | `rules:write` |
| Modify / Patch Rule | `rules:write` |
| Delete Rule | `rules:delete` |
| List Events | `events:read` |
| View Event Details (with findings) | `events:read` |

Include header if security enabled: `X-API-Key: <key>`.

---
## 3. Data Model (Rule) / מודל נתונים (כלל)
Core fields (subset displayed in dashboard):
- id (UUID, read only)
- name (string, required, ≤120)
- lang (enum: `python`, `javascript`, ...)
- severity (enum: `critical|high|medium|low`)
- action (enum: `Block|Warn|Log|Quarantine|Reject`) – default `Block` if omitted at create
- type (enum: `regex|ast`)
- message (string, ≤2000)
- regex_spec / ast_spec (JSON) depending on type
- triggers (JSON object) – may include `file_extensions`, `tokens`, etc.
- status (workflow: `draft` → `active` → `archived` (immutable))
- version (string numeric, default `1`)
- etag (strong concurrency token, e.g. `W/"e438ee..."`)
- created_at / updated_at / archived_at / deleted_at

Soft delete: `deleted_at` set (record hidden from normal listings). Archiving (status=archived) makes rule immutable except clone.

SENSITIVE update fields (trigger full schema validation): triggers, ast_spec, regex_spec, constraints, type, lang, message, fix_template, severity, action.

---
## 4. Create Rule / יצירת כלל
UI Form Fields (Required): name, lang, severity, type, message, detection spec (regex_spec or ast_spec). Optional: action (default Block), triggers, cost_budget_ms.

API: `POST /api/v1/rules`
Request JSON example:
```json
{
  "name": "Generic result token",
  "lang": "javascript",
  "severity": "low",
  "type": "regex",
  "message": "Blocked: token \"result\" detected (rule: Generic result token). Rename or remove the identifier.",
  "regex_spec": {"pattern": "\\bresult\\b", "flags": ["MULTILINE","IGNORECASE"], "description": "Detect standalone word result"},
  "triggers": {},
  "action": "Block"
}
```
Success: 201 + JSON rule object (status=draft, version=1, etag present). Immediately after creation, user may Activate.

Validation Failures:
- 422 missing fields / unsupported language / missing spec
- 400 schema validation errors (enum mismatch, etc.)

Recommended UI Flow:
1. User fills form → client validates (lengths, required).  
2. Send POST → On success show rule detail panel with Activate button.  
3. Optionally highlight that rule is still `draft` (not in active packs unless dynamic pack includes drafts).

---
## 5. Modify Rule / עדכון כלל
Two methods:
- PUT (replace semantics with required If-Match header)
- PATCH (JSON Merge Patch semantics; null clears a field) – preferred for dashboard incremental edits.

API: `PATCH /api/v1/rules/{id}`
Headers: `If-Match: <etag>` (taken from last fetch). 412 returned if mismatch.

Example updating message + severity:
```http
PATCH /api/v1/rules/{id}
If-Match: W/"e438ee49b0cc6bd596fcea1dddca4f61"
Content-Type: application/json

{"message": "Refine: avoid generic result token name", "severity": "medium"}
```
Server revalidates because severity/message are sensitive.

Common Errors:
- 412 ETag mismatch → Refresh rule, reapply changes.
- 400 Validation (e.g. invalid severity)
- 403 Immutable (archived or used in published pack)

UI Pattern:
1. Load rule (GET) store etag.  
2. On Save: send PATCH with If-Match.  
3. On 412: auto-refresh & prompt user to retry diff merge.  
4. On success: update displayed etag.

Activation (status change): Include `"status": "active"` in PATCH. Valid transitions enforced (`draft -> active`, `active -> archived`).

---
## 6. Delete Rule / מחיקת כלל
Soft delete (cannot be undone via same endpoint). Archived or published-in-pack rules cannot be deleted; must clone.

API: `DELETE /api/v1/rules/{id}`
Headers: `If-Match: <etag>`
Responses:
- 200/204 (implementation returns 200 JSON or empty) – deletion success
- 412 ETag mismatch
- 403 immutable—use clone
- 404 not found

UI Safety:
1. Confirm dialog shows rule name + severity.
2. Fetch latest etag before delete (to reduce 412).  
3. After success remove row from table and toast “Rule deleted (soft)”.  
4. Offer “Show Deleted” toggle (adds `include_deleted=true` if supported—(rules list currently filters by `deleted_at IS NULL`; no explicit param yet) – so by default hide deleted.

---
## 7. List All Rules / רשימת כל הכללים
Primary Endpoint: `GET /api/v1/rules`

Scopes: `rules:read`  | Header (if key auth): `X-API-Key: <key>` (or `Authorization: Bearer <jwt>`).  
Caching / Concurrency Hint: Response returns an `ETag`. You MAY send `If-None-Match` on subsequent list calls (identical param set) to get `304 Not Modified`.

Query Params (optional):
- `lang=<python|javascript|typescript|go|...>`
- `severity=<low|medium|high|critical>` (single OR server may accept comma list)  
- `status=<draft|active|archived>`
- `name~=<substring>` (case-insensitive partial match)
- `sort=<created_at|updated_at|severity|name>` (default: `updated_at`)
- `order=<asc|desc>` (default: `desc`)
- `limit=<1..200>` (default: 50)
- `cursor=<opaque>` (returned as `next_cursor` in previous response)

Response 200:
```json
{
  "items": [
    {"id":"...","name":"...","lang":"javascript","severity":"low","status":"active","version":"1","updated_at":"2025-09-02T10:11:12Z", "action":"Block", "type":"regex"}
  ],
  "next_cursor": "eyJ2IjoxLCJ...",
  "count": 57
}
```
Headers: `ETag: W/"<hash>"`

`304 Not Modified` if `If-None-Match` matches current list state (server dependent – optional optimization).

Alternate Full List Endpoint (no cursor paging): `GET /api/v1/rules/all`
- Params:
  - `status=active|draft|archived|any` (default `active`)
  - `lang=<lang>` (filter)
  - `include_archived=true` (only meaningful with `status=any`)
Response: `{ "items":[...], "count": N }` + `ETag`.

GET Single Rule (to fetch latest ETag prior to mutation): `GET /api/v1/rules/{rule_id}`  
Returns full rule JSON + `ETag` header.

Recommended Table Columns (implemented):
| Name | Lang | Severity | Action | Type | Status | Updated | Version |

Row Actions (per guide & implemented): View / Edit / Activate (draft) / Archive / Clone / Delete.

Client Pagination: When `next_cursor` present → show “Load More” and append. Persist cumulative list in memory.

Bulk Filtering UI (implemented):
- Severity multi-select chips (clearable)
- Status tabs: Draft | Active | Archived | All
- Language dropdown
- Name substring search (debounced)

Sorting (implemented): dropdowns for `sort` and `order`.

---
## 8. List All Events / רשימת כל האירועים
API: `GET /api/v1/events`
Key Query Params:
- `limit` (1–500)
- `cursor` (pagination)
- Filtering: `rule_name`, `severity`, `phase`, `window_mode`, `session_id`, `pack`, `file_relpath_hash`, `content_hash_prefix`, time range: `from=ISO`, `to=ISO`.
- Sorting: `sort=created_at|severity|rule_name` + `order=asc|desc`.
- To view findings for a specific event: `GET /api/v1/events/{id}?include=findings`.

List Response item fields:
- id
- session_id
- pack
- window_mode
- created_at
- findings_count

Event Detail View (with findings) Fields:
- findings[] each: ruleName, severity, phase, action, stableKey, line, column, extra

UI Recommendations:
- Master table + side drawer for selected event details.
- Severity color map: low=blue, medium=orange, high=red, critical=purple (example palette—adapt to design system).
- Lazy load details only when user opens row.

Performance Tips:
- Avoid auto-refresh < 30s unless needed; provide manual refresh.
- Use incremental pagination via cursor.

---
## 9. Concurrency & ETag / ניהול תחרותיות
Every mutable rule response contains `etag`. Required for PATCH, PUT, DELETE. Always use latest value. On 412 fetch again.

Pseudo-code:
```javascript
async function safePatch(ruleId, patch){
  const r = await fetch(`/api/v1/rules/${ruleId}`);
  const etag = r.headers.get('ETag');
  const res = await fetch(`/api/v1/rules/${ruleId}`, { method:'PATCH', headers:{'If-Match': etag,'Content-Type':'application/json'}, body: JSON.stringify(patch)});
  if(res.status===412){ /* refresh + retry flow */ }
}
```

List ETag Optimization Example:
```javascript
let listEtag
async function loadRules(params){
  const url = new URL('/api/v1/rules', location.origin)
  Object.entries(params||{}).forEach(([k,v])=> v!=null && url.searchParams.set(k,v))
  const res = await fetch(url, { headers: { 'Accept':'application/json', ...(listEtag? { 'If-None-Match': listEtag }: {}) } })
  if (res.status === 304) return null // no change
  const data = await res.json()
  listEtag = res.headers.get('ETag')
  return data
}
```

Mutation Flow Cheat (PATCH / PUT / DELETE):
1. `GET /rules/{id}` → store `ETag`.
2. Mutate with `If-Match: <ETag>`.
3. On `412` → re-`GET`, show diff / ask user to retry.
4. Update local cache with new `ETag` from response.

Sensitive fields triggering full revalidation (reminder): `triggers, ast_spec, regex_spec, constraints, type, lang, message, fix_template, severity, action`.

---
## 10. Validation & Errors / ולידציה ושגיאות
| Code | Meaning | Common Cause |
|------|---------|--------------|
| 400 | Schema / semantic validation | Invalid enum / missing regex_spec for regex | 
| 401/403 | Auth / scope failure | Missing API key / wrong scope |
| 404 | Not found | Wrong id or already deleted |
| 409 | Conflict | name+lang+version duplication or bad status transition |
| 412 | ETag mismatch | Out-of-date client data |
| 422 | Input structure error | Missing required field, invalid format |
| 304 | Not Modified (list with If-None-Match) | Client cache fresh |

Mutation Error Handling Pattern:
| Scenario | UX Guidance |
|----------|-------------|
| 412 on PATCH/PUT | Refresh latest rule (auto), show toast 'Outdated – reloaded'. Keep user edits and allow retry. |
| 412 on DELETE | Re-fetch ETag silently then re-prompt confirmation. |
| 403 immutable | Offer Clone action instead of retry. |
| 409 conflict (duplicate name/version) | Prompt rename or increment version. |

Display user-friendly translation (Hebrew + English) and keep original code for support.

---
## 11. Audit Logging / לוג ביקורת
All rule mutations (create/update/patch/delete/archive/clone) and event deletions are logged server-side. Expose (future enhancement) an Audit tab.

---
## 12. Suggested UI Wireframe (Textual)
Rules Page:
```
+-------------------------------------------------------------+
| Filters: [Lang ▾] [Severity ▾] [Status Tabs] [Search Name]  |
| ----------------------------------------------------------- |
| Name            Lang  Sev  Action Type Status Updated  ⋮    |
| Generic result  js    low  Block  regex active 10:22  [...] |
| ...                                                         |
|                [ Load More ]                                |
+-------------------------------------------------------------+
|  + Create Rule                                              |
```
Side Drawer (Rule Detail): id, version, etag, JSON specs, actions (Activate / Archive / Clone / Delete).

Events Page similar; clicking row opens findings list.

---
## 13. Operational Playbook / נוהל תפעולי
| Scenario | Steps |
|----------|-------|
| Rule not activating | Ensure status patch includes `"status":"active"` and ETag current |
| Severity appears invalid in pack | Confirm PATCH validated (post-fix: severity/action now revalidated) |
| 412 errors spike | Client caching outdated; implement silent refresh flow |
| Missing findings | Use event detail endpoint with `include=findings` |

---
## 14. Future Enhancements / שיפורים עתידיים
- Bulk rule operations (multi-select activate/archive)
- Export rules as JSON
- Event severity histogram widget
- Real-time websocket stream for new events
- Inline regex tester in rule creation

---
## 15. Quick Reference (API)
```
POST   /api/v1/rules
PATCH  /api/v1/rules/{id}
DELETE /api/v1/rules/{id}
GET    /api/v1/rules?limit=50&cursor=...
GET    /api/v1/events?limit=50&cursor=...
GET    /api/v1/events/{event_id}?include=findings
```

---
## 16. Contact / יצירת קשר
Support escalation path: Tier1 (dashboard use), Tier2 (API investigation), Tier3 (backend logs & DB).

---
## 17. TL;DR Cheat Sheet
Create → POST /rules (draft) → PATCH status active.  
Edit → PATCH with If-Match.  
Delete → DELETE with If-Match (soft).  
List Rules → GET /rules (cursor).  
List Events → GET /events (cursor, filters).  
Use ETag ALWAYS for mutations.

---
End of document.

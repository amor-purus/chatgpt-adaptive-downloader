# v1.0.2 observability candidate

Baseline: v1.0.1 user log still reports passive capture; 220.95 MiB attachment reached 2-way strategy after 0.32 / 0.52 / 0.50 MiB/s samples. No final completion evidence in this log. Early hook did not establish the cause.

Changes: report early/late installation, current wrapper identity, per-arm matched Fetch/XHR and unmatched XHR sends, browser request type and document match. Passive fallback requires user to confirm native transfer is not running. No new permissions, no auto-cancellation of observed traffic, no changes to engine, no new URL/header/content logging or telemetry. Existing attachment URL remains in operation memory only. MAIN-world diagnostic is advisory, not trusted attestation. An unmatched XHR send may be unrelated. No match with current wrappers intact means unresolved path, not proof of worker origin. Browser type xmlhttprequest does not distinguish fetch from XHR.

Acceptance: reproduce once after loading candidate and refreshing page; share only lines beginning 诊断 and capture status; do not share URL or credentials. If passive, confirm original transfer stopped before choosing save. No need to complete a large download for this diagnostic. Compare diagnostics before choosing next fix. Automated tests included; execution of exact candidate and browser integration not yet recorded.

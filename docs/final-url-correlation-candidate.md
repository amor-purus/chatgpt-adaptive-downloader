# v1.0.5 — dual URL candidate correlation

## Host evidence
v1.0.4 user observation and explicit bounded download readback both returned raw=1, original category H (other ChatGPT HTTPS), final category A (matchable Estuary attachment), network=1, document=yes, all rejection counts zero. This establishes that the original-URL-only association excluded a real native download event. It does NOT establish exact equality of the final URL to the observed network URL or prove tab ownership.

## Minimal change
Fingerprint original and final URLs independently if they pass the existing strict attachment filter; no raw URL or additional endpoint details stored or exported. A matching original and final URL on the same item counts as one candidate. Report URL equality separately from document/time-qualified pairs, match source, absolute time difference. Preserve 15s threshold and verified document requirement. Multiple matching tasks or multiple observed requests or overflow remain ambiguous; a capped readback is marked overflow. No new permissions, no downloads control or engine changes. No new history access beyond explicit bounded v1.0.4 readback.

## Acceptance
Repeat single-attachment observation and explicit readback; expect urlMatches=1, via=final, pairs=1, association=exact-url-candidate, no overflow, subject to host verification. If no match or excessive time delta, investigate without relaxing constraints. Even two agreeing results do not prove ownership: both are browser API views, neither supplies download tab identity. No automatic pause/cancel/resume before stronger evidence and explicit separate authorization.

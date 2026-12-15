# v1.0.1 candidate — early hook

2026-12-15: User reported passive capture, not an engine transfer failure. Cached page Fetch/XHR references are one plausible cause, not a confirmed cause of the actual incident.

Changes: install an inactive MAIN-world dispatcher at document_start; arm only for one user-selected attachment. On passive capture, disarm and explicitly ask user to stop any original download first. No new extension permissions, no automatic cancellation of observed traffic, no changes to the download engine. Reload the extension and refresh ChatGPT before testing.

Validation: five existing hook tests and four new mock hook tests passed locally on Node 22.16.0. Browser integration and live ChatGPT reproduction remain outstanding. Worker/direct navigation and functions captured before the dispatcher can still bypass it. This is a candidate, not a verified public release.

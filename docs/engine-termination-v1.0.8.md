# v1.0.8 — engine termination receipt (research only)

Parent: v1.0.7 transaction model. No extension runtime changes, no new permissions or native control. The research copy is derived from exact extension/engine.js at parent commit; throughput strategy unchanged.

## Evidence contract
- Immediate abort signal on request failure; await allSettled for each concurrent wave before aborting the sink or returning. No subsequent wave on failure. Record late 401/403/429/503 even if another request failed first; no retry.
- Track started/settled/active requests and response cancellation rejection. applicationQuiescent means tracked JS request/reader operations have settled with no recorded cleanup error. It does NOT prove the browser's transport or server has stopped sending bytes. Fetch rejection itself is not wire-level acknowledgement.
- Distinguish closed-confirmed, aborted-confirmed, abort-outcome-unknown, close-outcome-unknown. Even successful abort after failed close does not prove file was not committed. Progress-report exceptions are isolated. Receipts contain no raw URL or file path.
- No false cleanup success when a promise hangs: the task remains pending; no bounded-liveness guarantee. Current timeout requests abort but cannot force an uncooperative fetch, reader cancellation, sink write/close/abort promise to settle. A coordinator watchdog must escalate to manual, never equate deadline with cleanup.
- Success receipt is not a verified handoff: independent destination reopen, representation binding, integrity proof, ownership and durable journal still missing. No direct mapping from applicationQuiescent to transaction quiescent before adapter acceptance.

## Validation
13 deterministic async lifecycle tests executed against the research copy using a V8 mock environment with simulated AbortController/timers and fake response/sink. Delayed sibling and late 429, delayed body cancellation, delayed sink abort, false cleanup and ambiguous close are covered. Test runner does not exercise real timer behavior, browser streams, network or filesystem. Run `node --test tests/engine-termination.test.cjs` on a checkout for Node environment tests. Existing production engine suite not rerun in this experiment; original runtime untouched. Need real stream/timeout tests, cancellation races and adapter proof before integration.

## Next gate
Resolve bounded recovery and evidence trust across page/worker; preserve fail-closed cleanup unknown. Validate native runtime against controlled local mock server and real file writer, then durable journal/reconciliation. No user install needed.

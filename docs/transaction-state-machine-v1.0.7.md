# v1.0.7 — offline transaction state-machine research (not a runnable extension release)

## Evidence and scope
Parent v1.0.6 commit 09cc19f97b363bc75c4f3b47d4349bd4379e00d5c3f44ac133f2b4fcb3e8943d. User host receipt: pause=confirmed; pausedDelta=0; recovery=running; resumeDelta=114663; pending=false. This validates one short pause/resume run, not crash recovery or wire-level silence.

Research module only: extension manifest and live code unchanged (still 1.0.6). No new privileges, real requests, pause, cancel or filesystem side effects. Do not install as v1.0.7. Model assumes trusted adapter evidence, serial durable compare-and-swap journal, and exclusive control; none implemented yet. Commands are proposed intent outputs, not authority to execute. Persist intent before external action; if write fails do not execute; if acknowledgement lost never replay automatically. Revision guards reject stale events but do not implement real atomic storage. Manual and rate-limited states intentionally block all commands; future reconciliation requires explicit design. Journal contains identity fingerprint not URL; future persistent journal privacy/retention and restart identity must be designed.

## Invariants
- Native task untouched until explicit confirmation, unique evidence, fresh identity, and distinct new authorized destination. No overwrite in first integration.
- Confirm paused and resumable before transfer. Uncertain outcome -> manual, never retry.
- Do not resume until all transfer work has settled and sink abort or never-opened is confirmed. 401/403/429/503 block automatic fallback; no bypass.
- Verification requires sink close, settled work, reopened destination, independent length, bound destination and representation, integrity evidence. Strong ETag alone is not checksum or native-version proof. Existing engine does not provide all these facts; fail closed. No cancellation without fresh separate explicit confirmation and current file recheck. Lost cancel acknowledgement -> manual.
- No automatic actions on restart. An intent may have been persisted before or after an actual effect. Manual reconciliation needed when control possibly occurred. NATIVE_RUNNING is confirmed browser state, not completion; NATIVE_COMPLETE is observed native completion, not file content proof.

## Actual integration blockers (source inspection)
engine.js lines 47,55-56: Promise.all fail-fast aborts, but other promises may still be unwinding; sink.abort() error suppressed. Must add drain/cleanup receipts and distinguish unknown sink close outcome. Lines 35,54: sizeVerified may be false, validator boolean is not independent representation proof. Need trustworthy source/destination verification (and define acceptable integrity level) before any cancel. panel.js lines 26-33: page-local writable/controller, no durable cross-context ownership or verified cleanup receipt. native-control.js session journal does not survive browser restart; browser check-to-act race remains, no atomic download identity control. Need coordinated single-owner adapter, durable journal with tested write semantics, recovery UX, fresh identity revalidation, output alias checks, proof of quiescence; no production integration or auto-cancel until these gates pass.

## Tests
Run node --test tests/handoff-model.test.cjs in checkout. Tests model transitions and simulated durable-intent crash boundaries; do not exercise Chrome, network, actual disk, or storage durability. No user install needed for this stage.

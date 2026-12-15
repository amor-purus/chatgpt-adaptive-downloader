# v1.0.9 — durable journal and exclusive coordinator (research only)

Parent v1.0.8 engine termination research. Host v1.0.6 short pause/resume succeeded; no real crash recovery, adapter or end-to-end handoff proved. Research files only, extension version remains 1.0.6; no new privileges or runtime integration.

## Design
One canonical active record in IndexedDB, readwrite transaction performs compare-and-swap, strict durability requested; resolve only on transaction complete, not request success. Strict is a browser durability hint, not a proof against storage loss. Unknown schema/corrupt record fails closed. Record contains random owner/transaction ID, revision, phase, minimal native identity fingerprint and bounded model fields; never store original signed URL, filename, path, raw events, cookies or authorization. No raw event retention. Hash may still be identifying; persisted salt/identity reconciliation and retention policy remain open. No automatic purge of unresolved record. Terminal record may be replaced by next transaction.

Web Locks exclusive lock held across journal intent, effect callback and acknowledgement. No lease, timeout takeover, steal, or retry. Only cooperative same-origin participants share lock; real extension page/content script and service worker origins must be checked. Future page adapter must route through single trusted extension owner; not arbitrary page-controlled acknowledgement. Lock does not fence a browser side effect that continues after process death. If uncertain, recover records manual state without replay; unresolved manual/rate limited records block new transactions. No manual resolution API yet. If dispatcher hangs, lock remains held; not a liveness solution.

## Evidence boundaries
The coordinator calls abstract trusted callbacks only, not Chrome download controls or live network. Write failure before acknowledgement blocks dispatch, even when write may have committed. Lost effect/ack -> no replay. Recovery is classification, not automatic resume. Browser persistence, power loss, actual IDB/Web Locks lifecycle, storage pressure, schema migrations, fingerprint binding after restart, file alias detection, representation integrity and end-to-end cleanup remain gates. No actual cancellation authorization. No user install needed.

## Validation
14 asynchronous simulated coordinator tests: failure before/after write, lost effect acknowledgement, lost result acknowledgement, concurrent duplicate events, owner mismatch, lock held through callback, no replay, canonical data. Mock journal/lock; no actual IndexedDB or browser durability claims. Run node --test tests/handoff-journal.test.cjs on checkout.

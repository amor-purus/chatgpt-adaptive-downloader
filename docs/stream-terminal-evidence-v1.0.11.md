# v1.0.11 — distinguish stream terminal evidence from cleanup acknowledgement

Parent 957fc2ff17df3858d7fde5c2cbc991ce59ce72b32209ef25ac4b958b124d8419. Research only. No change to extension manifest/runtime, native download control, permissions, concurrency policy or transaction rollback gate.

## First principles
The WHATWG Streams Standard (https://streams.spec.whatwg.org/) distinguishes stream state, stored error, and source cancellation outcome. A reader's closed promise can reject when the stream errors or the reader releases its lock. Cancellation rejection alone proves neither a live stream nor a successful underlying cleanup. Observing the same error object while retaining the reader lock is useful evidence of an errored stream under the trusted native reader assumption. It is not a browser transport acknowledgement. A successfully closed stream can still have a rejected underlying cancel hook.

## Experiment
Node v22.16.0, actual loopback HTTP, native fetch and timers, scratch file writer on actual disk. Parent engine and test sources checked against connector length and FNV transcription fingerprints. Instrumented research fork acquires reader before handling HTTP status and observes reader.closed without releasing lock. Records EOF, closed, errored, cancel acknowledgement, same-error cancellation rejection, unclassified cancellation rejection, no-body counts. Counters are aggregate, nonexclusive. Error identity is used locally only, not stored/exported. Existing cleanupUnknown and applicationQuiescent rules remain unchanged. Distinguishes injected local write failure from network failure.

Runtime suite: 8/8 passed (1198.069327 ms). Both success files 8192 bytes, SHA-256 b7857819da8fc9358221176b245baac0c3290ccb7bb15ed79bf213e05077bfd7; all six failure cases preserved original 3-byte fixture, SHA-256 06df4f7e1394f1c57cc6583fba4d8060a5a66f4f4771c14aeff6b9af8a28c9b3, scratch removed.
- HTTP 200: EOF=1 closed=1.
- HTTP 206: EOF=10 closed=10.
- Header timeout: noBody=1.
- HTTP 429, body stall, short body, user abort, injected writer failure: each errored=1, cancelRejectedSameError=1, cancelRejectedUnclassified=0, cleanupUnknown=1, applicationQuiescent=false. 429 status retained. Short body reproduced as body timeout. Writer fault correctly reported as local write failure.

Native ReadableStream control tests: 3/3 passed (145.534453 ms). Already errored stream produces same stored error; rejecting underlying cancel hook produces closed=1 plus unclassified cancellation failure; successful underlying cancellation produces acknowledgement. These are real Node stream primitives with synthetic sources, not live browser/network tests. No requests sent to example.invalid (fetcher injected).

Run node --test tests/runtime-terminal.test.cjs tests/stream-terminal-controls.test.cjs. Research source length/FNV checked against actual locally tested files (8714/4287983070, 4161/2596002201, 1507/1431253644). FNV is a transcription check only.

## Gate
The prior five ambiguous cases are now classified as observed stream error plus same-error cancellation rejection in this Node implementation. This supports the earlier hypothesis, not a proof of server-side transfer termination. No automatic rollback approval. Do not equate closed/errored with cancel acknowledgement, don't discard unclassified cancellation rejection, don't weaken 429/503/401/403 stop. Chromium local navigation blocked in v1.0.10; no browser rerun or positive browser evidence this stage. Actual browser stream, storage, locks, file handling, ownership, bounded recovery, transport-level observation and full handoff still unverified.

Next: establish whether additional transport evidence is useful and obtainable without new broad privileges. In controlled local tests compare server response close/finish and bytes sent with client terminal evidence, including delayed producer and concurrent sibling cases. Keep browser-specific gates blocked until authorized test environment available. No user action required.

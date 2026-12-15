# v1.0.10 — runtime verification and integration gate

## Baseline and method
Parent commit ec422fa72bb038c1a2d261398db3d985bf510554635234cf7292f9844afd0e30. Research only; extension runtime unchanged (manifest v1.0.6). Exact source transcription from connector because container GitHub DNS failed; lengths and FNV-1a over code points matched for model (5644/3795543368), journal (5513/2537326509), engine (7690/1815058277). FNV is transcription check, not a cryptographic provenance proof.

Node v22.16.0, Debian Linux. Actual loopback HTTP server, native Node fetch, native timers and AbortController, temporary disk files with scratch writer/rename/abort adapter. No real ChatGPT requests or credentials. Run `node --test tests/runtime-node.test.cjs`. Executed twice, both 8/8 pass (second 1257.903511 ms). Writer failure injected after real scratch write. Node sink is not browser File System Access API and no power loss guarantee.

## Second run evidence
| Scenario | Result | Request started/settled | Application quiescent | Unknown cleanup | Sink |
|---|---|---|---|---|---|
| HTTP 200 | success | 1/1 | true | 0 | closed-confirmed |
| HTTP 206 Range | success | 10/10 | true | 0 | closed-confirmed |
| HTTP 429 | failed safely | 1/1 | false | 1 | aborted-confirmed |
| Header timeout | failed safely | 1/1 | true | 0 | aborted-confirmed |
| Body stall | failed safely | 1/1 | false | 1 | aborted-confirmed |
| Short body | failed safely (body timeout) | 1/1 | false | 1 | aborted-confirmed |
| User abort | failed safely | 1/1 | false | 1 | aborted-confirmed |
| Injected writer error | failed safely | 1/1 | false | 1 | aborted-confirmed |

Both success files: 8192 bytes, network=8192, SHA-256 b7857819da8fc9358221176b245baac0c3290ccb7bb15ed79bf213e05077bfd7. All six faults: original 3-byte fixture preserved (SHA-256 06df4f7e1394f1c57cc6583fba4d8060a5a66f4f4771c14aeff6b9af8a28c9b3), scratch removed, no automatic retry for five HTTP failure endpoints. 429 evidence retained. Test pass is not rollback permission. Five of six fault paths reported cleanupUnknown=1 despite all JS requests settling. Candidate explanation: engine aborts the fetch then invokes cancel on a body/reader that may already be errored. Need inspect stream terminal semantics, not suppress cancellation errors or equate allSettled with transport silence. Node reproduction only; exact cause and browser equivalence not yet proven. Writer failure is currently classified as network/page error, another diagnostic defect.

## Real Chromium attempt
Chromium 144.0.7559.96 launched with Playwright. Navigating to local HTTP test fixture was denied: net::ERR_BLOCKED_BY_ADMINISTRATOR (before any IndexedDB, Web Locks, OPFS or browser fetch case ran). Do not circumvent policy. Browser validation count zero. Real browser journal commit/readback/CAS across contexts, lock ownership and page exit, orderly restart, OPFS and File System Access tests remain unverified. OPFS would not itself prove native save-picker destination safety.

## Integration decision: NOT APPROVED
- Node real stream and disk test gate: passed scoped cases (8/8).
- Browser engine and persistence/locks: blocked, no positive evidence.
- Automatic rollback: blocked by five unknown cleanup receipts, transport silence unproved.
- Trusted adapter/real identity and cross-context fencing, manual resolution, durable recovery, representation/file verification: outstanding.
- Native cancellation and formal release: prohibited by this gate. No production code, permissions, downloads or native control changed.

Next decision: reproduce cleanup terminal states explicitly; distinguish stream already terminal from truly uncertain cleanup, preserve conservative deny conditions; then use a separately authorized isolated browser test environment for browser-specific gates. No need to install a new downloader now. Do not treat mocked coordinator tests or Node tests as Chromium persistence evidence.

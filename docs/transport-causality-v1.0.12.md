# v1.0.12 — transport causality experiment and decision

Parent 60afcb847d21ea167b326817c096c361dfc979ad33b20d37e12449344a0823ca. Node v22.16.0, native fetch, loopback HTTP, shared monotonic clock, synthetic 32768-byte body, memory sink. Engine source unchanged; verified length/FNV against parent (8714/4287983070). Test source 3956/1402890257. FNV is transcription check only. No live ChatGPT, actual browser or disk tests this round.

Run node --test tests/transport-causality.test.cjs. Record client receipt, server response finish/close, producer end and submitted body bytes. The producer intentionally continues local work after close and checks destroyed/writableEnded before each write. Submitted bytes are application writes, not packet capture or confirmed delivered bytes. Response close is not necessarily physical TCP close. Timing is observational, not a universal bound.

Initial run 6/6; repeat 5/6, cold start hit overly tight 65 ms normal request deadline. Adjusted fixture header delay from 160 to 600 ms and timeout to 250 ms for intentional header fault, 1500 ms otherwise. Two subsequent runs 6/6 each (1742.50,1690.88 ms). No changes to engine timeouts in production. Timing-sensitive assertions may vary by environment.

## Final run
| Scenario | applicationQuiescent | Response close after receipt (ms) | Producer still active at receipt | Work iterations after close | Extra submitted body bytes after receipt |
|---|---|---:|---|---:|---:|
| Success | true | -6.97 | no | 0 | 0 |
| Header timeout | true | 1.31 | yes | 0 | 0 |
| HTTP 429 | false | 1.82 | yes | 8 | 0 |
| User abort | false | 0.35 | yes | 8 | 0 |
| Injected writer fault | false | 1.88 | yes | 8 | 0 |
| Concurrent Range fault | false | 1.73 | yes | 7 | 0 |

All client operations settled, active=0. Concurrent scenario four requests, peak two; delayed sibling received 16 bytes submitted and remained active on server at receipt. No new body write observed after receipt in any final-run case; this does NOT prove absence of queued/in-flight bytes. Header timeout receipt reports true before server response close; producer ended 364.114 ms after receipt. This counterexample disproves implication from applicationQuiescent to server-side close/producer end. Other four fault cases preserve uncertain cleanup, 429 preserved. A server can continue work even after response close; deliberately constructed producer demonstrates possibility, not real ChatGPT behavior.

## Decision
Do not seek remote producer termination guarantees using client-only signals or new broad privileges. Keep automatic handoff, rollback, and native cancellation gated. No inference of persistent network transfer from pending producer alone. Reject arbitrary fixed delay as proof. Distinguish local request settlement, stream terminal state, HTTP response lifecycle, actual wire traffic and remote work. Existing browser-specific gates unchanged.

Reassess economics before more coordination work: no matched native baseline has been established for the existing attachment workload. Prior evidence proves candidate association and one pause/resume, not net delivery benefit. Next research priority is a low-risk matched benchmark of native versus adaptive standalone delivery with explicit user choice, complete file verification, failure accounting, total elapsed time including setup, and no simultaneous transfer. First design and validate the measurement protocol with local fixtures; require actual authorized browser/attachment evidence for real-world superiority. If incremental benefit is insufficient, keep native-first and optional manual adaptive path; do not build automatic takeover merely because it is technically interesting. No runtime changes, new permissions or user install this round.


## Independent repeat of the fixed fixture
Node v22.16.0, engine and test fingerprints rechecked, same test file. 6/6 passed, 1722.324564 ms. No change to code.
| Scenario | Client receipt (ms) | Last response close (ms) | Last producer end (ms) | Open responses at receipt |
|---|---:|---:|---:|---:|
| Success | 79.328 | 68.814 | 67.567 | 0 |
| Header timeout | 256.218 | 257.773 | 616.328 | 1 |
| HTTP 429 | 10.900 | 12.705 | 176.478 | 1 |
| User cancel | 28.936 | 29.432 | 173.282 | 1 |
| Writer fault | 8.821 | 11.641 | 171.625 | 1 |
| Parallel range fault | 67.770 | 70.209 | 193.522 | 1 |

Header timeout again reports applicationQuiescent=true while response close is not yet observed and producer is pending. Other four failures report applicationQuiescent=false. Post-close work iterations 8,8,8,7 for denial, cancel, writer, delayed range sibling respectively. All five faults retained pending producer at receipt; four had unknown stream cleanup, one had none. No claim about actual wire bytes or remote ChatGPT behavior. Results confirm the existing decision, including freeze of automatic takeover integration. Preserve prior branch history: creation attempt found pre-existing branch; no force update. No extra features or permissions justified.

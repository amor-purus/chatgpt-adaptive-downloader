# v1.0.14 — utility decision gate and identifiability (offline research)

Parent 118b802e26e1978bdb40892c9718f8d8c26628d05ad273682e64cd4e4df5de25. Root objective: minimize verified delivery time and failure/user/resource costs, not maximize concurrency or takeover. Existing runtime, manifest, native controls, permissions unchanged.

## Identifiability
Two worlds have identical single-flow throughput r: independent response capacity nr versus a shared bottleneck r. With identical initial single-flow observations, choosing parallelism cannot be guaranteed beneficial across both; positive switching cost makes the shared world worse. A rate sample cannot identify marginal capacity. Server policy must independently permit the strategy; no attempts to evade rate limits or automatic retry after denial. A midstream switch introduces representation, cleanup, duplicate work, and recovery uncertainties. No new probes or midstream switching justified by this model.

## Conditional gate
For B bytes, effective rate interval [r_low,r_high] and non-body overhead interval [c_low,c_high], the conditional elapsed interval is [1000B/r_high+c_low, 1000B/r_low+c_high] ms. Rate must include all body-phase costs under the defined strategy; overhead must account for all remaining setup, request, verification and user costs without double-counting. Conservative time advantage = baseline lower minus alternative upper; require positive and configured absolute/relative margin. Request budget and explicit user choice, safety, authorization, policy, integrity and failure gates are independent requirements. No statistically validated bounds currently exist; historical extrema are descriptive, not predictive bounds. Model cannot authenticate supplied evidence or enforce privileges, is not a runtime adapter. Output alternative-candidate-only is a conditional research result, not a dispatch command. Native-first means leave normal browser behavior unchanged, not start or resume a download. No automatic switch after start.

## Historical paired data reanalysis
From exact v1.0.13 CSV, 4 successful pairs each; time savings single minus adaptive:
| Profile | Min ms | Median ms | Max ms | Wins |
|---|---:|---:|---:|---:|
|per-response|435.50|454.85|541.20|4/4|
|shared|-8.90|-8.05|15.00|1/4|
|request-cost|-68.40|-51.90|-37.80|0/4|
For per-response fixture, even the minimum observed saving (435.5 ms) is not a future guarantee; adding that much extra cost would eliminate the advantage in at least one observed pair (before any additional risk). Shared and request-cost cannot justify unconditional parallelism. Request counts 1 vs 28/10/28. No human time or real Chrome baseline. No new network experiments this stage. No extrapolation to ChatGPT or a population.

## Tests and decision
14 pure deterministic tests executed using V8 with mocked node:test/assert registration, not real Node/Chrome. Run node --test tests/utility-gate.test.cjs on checkout. No live control or request behavior tested. Tests cover nonidentifiability, unknown rates, costs, margins, unsafe inputs, request budget, denial and no midstream switch. Auto takeover remains frozen. Do not spend more on speculative adaptive algorithms until direct matched real-browser evidence demonstrates meaningful net value. Next gate: design minimal authorized native vs existing explicit standalone benchmark on the user's own noncritical attachment, sequential not concurrent; no automation of native controls, no new broad permissions, no repeated server stress, stop on denial. If direct standalone path cannot be safely obtained, benchmark is blocked; do not substitute Node proxy. Obtain user authorization for real-service experiment and verify safe route before asking for actual test. Normal runtime unchanged.

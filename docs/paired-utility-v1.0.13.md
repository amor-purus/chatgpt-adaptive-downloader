# v1.0.13 — paired utility benchmark (research only)

Parent cc486caefa54a4ecf922d58540ba2643f44e573259c71150a5317c9603a0aa49. Engine unchanged: length/FNV 8714/4287983070. New test matches local source 4359/637848852 (noncryptographic transcription checks). Run node tests/paired-utility.cjs. Node v22.16.0. One completed run, exit 0. Results CSV is a selected-field transcription of output, not raw JSONL.

## Method
1 MiB deterministic body, 32 KiB adaptive initial chunk (smaller than default), 4 KiB application write each 3 ms tick per ready response or shared across all responses. Per-request cost profile adds 65 ms to response readiness with per-response cap. This is an HTTP application pacing fixture, not link-level bandwidth shaping. Separate loopback server per run, four pairs per normal profile alternating order, one denial pair. Same payload and disk scratch/rename/read/hash path. Elapsed includes open, fetch, writes, rename, reopen/read/SHA-256; excludes server/temp dir setup, deletion, UI and human time. Single GET via Node fetch is a proxy baseline, not Chrome. No concurrency between paired runs. No live ChatGPT requests. No inference of real network or population-wide performance from four pairs. Success path all 24 verified digest 4b1e40b2a9f438e6aa04c9b4428e82424b88a1febe5ebfd3be1e0e981fe6902a; each received and server-submitted exactly 1048576 bytes. No body duplication observed; headers, transport overhead and server resource cost unmeasured. Denial pair both 429, one request each, zero body, no committed verified file reported. Not a browser rollback or cleanup test. Benchmark chooses no simulated user time.

## Results
| Profile | Single median ms | Adaptive median ms | Median paired time saving % | Median paired saving ms | Adaptive wins | Requests single/adaptive |
|---|---:|---:|---:|---:|---:|---|
| Per-response |849.85|395.0|54.42|454.85|4/4|1/28|
| Shared |819.85|817.45|-0.99|-8.05|1/4|1/10|
| Request cost |876.7|928.6|-5.92|-51.90|0/4|1/28|

Paired saving=(single-adaptive)/single. Median of paired ratios differs from ratio of marginal medians; prefer paired metric. Request cost profile selected four-way parallelism every run, but lost against single GET in every pair: within-range relative ranking does not imply total delivery benefit. Shared bottleneck returned to one lane after exploration but still split into 10 requests. Fixed profile order and small sample, local scheduling/cold-start effects, synthetic sizing, no real browser or human/setup cost. No statistical generalization. Denial handling success is a correct failure, not successful delivery.

## Architecture decision
Automatic takeover remains frozen. Do not optimize parallelism before comparing strategy classes. Single-stream default + explicit alternative only if benefit justified. Per-response fixture saves median 455 ms before UI or switch overhead, so even this benefit is bounded by extra costs. Shared and request-cost do not justify adaptive mode. Further local research: model break-even with a common initial streaming strategy and avoid repeated probes/requests; test whether a bounded decision rule can identify net benefit without speculative simultaneous transfer or increasing server load. Do not deploy or test against real service until separately authorized and supported by matched real-browser results. Runtime, manifest, native controls, permissions unchanged.

# Test results — v1.0.0

- Node automated tests: 20 passed, 0 failed (original package and repeat test before repository import).
- Local Chromium integration: blocked during loopback mock page navigation by browser management policy (ERR_BLOCKED_BY_ADMINISTRATOR); not counted as a pass.
- User Windows 11 / Chrome end-to-end result: see [benchmark](../docs/benchmark-v1.0.0.md).

Run `node --test tests/*.test.cjs` to reproduce the automated tests.

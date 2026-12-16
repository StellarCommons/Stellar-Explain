---
'@stellar-explain/analytics': patch
---

`trackError()` and `trackNetworkError()` now go through the same pipeline as `track()`, so they honour `sampleRate`, the `maxEventsPerSecond` rate limit, payload size limits, PII scrubbing and the `beforeSend` hook instead of enqueueing directly.

---
'@stellar-explain/analytics': patch
---

`resolveConfig` now always applies the defaults, so a config that sets `endpoint`, `debug`, `flushIntervalMs`, `maxQueueSize` and `sampleRate` no longer ends up without `beforeSend`, `maxEventsPerSecond`, `maxPropertyBytes` or `scrubPii` (which made `track()` drop every event). Also closes the unterminated `MultiSink` test in `analytics-extended.test.ts`.

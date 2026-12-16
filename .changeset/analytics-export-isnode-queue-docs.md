---
'@stellar-explain/analytics': patch
---

Export `isNode` from the package entry point, and correct the `maxQueueSize` documentation: a full queue drops the oldest event rather than flushing.

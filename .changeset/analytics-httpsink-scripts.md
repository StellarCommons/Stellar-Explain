---
'@stellar-explain/analytics': patch
---

Close the `FetchLikeResponse` interface in `HttpSink.ts` (a stray merge left it unterminated, so the package did not compile) and remove the duplicate `lint` and `typecheck` scripts so the test typecheck runs.

/**
 * Validates that `properties` is a plain object whose values all survive
 * JSON serialization.
 *
 * Throws a `TypeError` if `properties` is not a non-array object, if a function,
 * symbol or bigint appears at any depth, or if serialization fails (e.g.
 * circular references).
 *
 * The event *name* is validated separately in `AnalyticsClient.track()`.
 *
 * @param props - The properties object attached to an analytics event.
 * @throws {TypeError} When non-serializable values are detected.
 */
export function validateProperties(props: Record<string, unknown>): void {
  if (props === null || typeof props !== 'object' || Array.isArray(props)) {
    throw new TypeError('Event properties must be a plain object.');
  }

  // Functions and symbols serialize to nothing instead of throwing, so walk for them.
  const seen = new Set<object>();
  const pending: unknown[] = Object.values(props);
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
      throw new TypeError('Properties contain non-serializable values');
    }
    if (value !== null && typeof value === 'object' && !seen.has(value)) {
      seen.add(value);
      pending.push(...Object.values(value));
    }
  }

  // Catch circular references and any other JSON.stringify-level failure.
  try {
    JSON.stringify(props);
  } catch {
    throw new TypeError('Properties contain non-serializable values');
  }
}

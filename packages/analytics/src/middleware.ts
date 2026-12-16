import type { AnalyticsEvent } from './types.js';
import type { Plugin } from './plugins.js';

export type BeforeSendHook = (
  event: AnalyticsEvent,
) => AnalyticsEvent | null | Promise<AnalyticsEvent | null> | undefined;

/**
 * #99 — composes `beforeSend` hooks (from plugins and manual registrations)
 * into an ordered pipeline applied to every event before it is sent.
 */
export class Middleware {
  private readonly hooks: BeforeSendHook[] = [];

  /** Append a hook to the pipeline. Returns `this` for chaining. */
  use(hook: BeforeSendHook): this {
    this.hooks.push(hook);
    return this;
  }

  /** Append hooks contributed by a plugin. */
  fromPlugin(plugin: Plugin): this {
    if (typeof plugin.beforeSend === 'function') {
      // Called through the plugin so class-based plugins keep `this`.
      this.hooks.push((event) => plugin.beforeSend!(event));
    }
    return this;
  }

  /** Append the beforeSend hooks of every plugin, in order. */
  fromPlugins(plugins: Plugin[]): this {
    for (const plugin of plugins) {
      this.fromPlugin(plugin);
    }
    return this;
  }

  /**
   * Run every hook in order. Each hook may return an event (used as the
   * input to the next hook), `null` to cancel the event, or `undefined` (input passes through unchanged).
   * Async hooks are awaited; the final event is returned.
   */
  async process(event: AnalyticsEvent): Promise<AnalyticsEvent | null> {
    let current: AnalyticsEvent = event;
    for (const hook of this.hooks) {
      const result = await hook(current);
      if (result === null) return null;
      if (result !== undefined) {
        current = result;
      }
    }
    return current;
  }

  /**
   * Run hooks synchronously for `flushSync()`. An async hook cannot be awaited
   * here, so an error is raised rather than silently skipping its redaction.
   */
  processSync(event: AnalyticsEvent): AnalyticsEvent | null {
    let current: AnalyticsEvent = event;
    for (const hook of this.hooks) {
      const result = hook(current);
      if (result === null) return null;
      if (result !== undefined && typeof (result as Promise<AnalyticsEvent>).then === 'function') {
        throw new Error('async beforeSend hook cannot run in flushSync');
      }
      if (result !== undefined) {
        current = result as AnalyticsEvent;
      }
    }
    return current;
  }

  get size(): number {
    return this.hooks.length;
  }
}

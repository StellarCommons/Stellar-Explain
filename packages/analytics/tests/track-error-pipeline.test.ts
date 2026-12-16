import { describe, expect, it } from 'vitest';
import { AnalyticsClient } from '../src/client.js';
import type { Emitter } from '../src/emitter/index.js';
import type { AnalyticsConfig } from '../src/config.js';
import type { AnalyticsEvent } from '../src/types.js';

function makeEmitter(): Emitter & { events: AnalyticsEvent[] } {
  const events: AnalyticsEvent[] = [];
  return {
    events,
    send(event: AnalyticsEvent): void {
      events.push(event);
    },
  };
}

function makeClient(config: Partial<AnalyticsConfig> = {}) {
  const emitter = makeEmitter();
  const client = new AnalyticsClient(
    { endpoint: 'https://example.com/collect', flushIntervalMs: 0, ...config },
    emitter,
  );
  return { client, emitter };
}

describe('trackError and trackNetworkError use the track() pipeline (#1639)', () => {
  it('still enqueue error and network_error events by default', async () => {
    const { client, emitter } = makeClient();
    client.trackError('boom', 'Error: boom\n  at fn');
    client.trackNetworkError('https://api.example.com/tx', 502, 'Bad gateway');
    await client.flush();

    expect(emitter.events.map((event) => event.name)).toEqual(['error', 'network_error']);
    expect(emitter.events[0]?.properties).toMatchObject({ message: 'boom' });
    expect(emitter.events[1]?.properties).toMatchObject({
      url: 'https://api.example.com/tx',
      status: 502,
    });
  });

  it('drops them when sampling rejects the event', async () => {
    const { client, emitter } = makeClient({ sampleRate: 0 });
    client.trackError('boom');
    client.trackNetworkError('https://api.example.com/tx');
    await client.flush();

    expect(emitter.events).toEqual([]);
  });

  it('runs the beforeSend hook so a host filter sees them', async () => {
    const seen: string[] = [];
    const { client, emitter } = makeClient({
      beforeSend: (event) => {
        seen.push(event.name);
        return event.name === 'network_error' ? null : event;
      },
    });
    client.trackError('boom');
    client.trackNetworkError('https://api.example.com/tx');
    await client.flush();

    expect(seen).toEqual(['error', 'network_error']);
    expect(emitter.events.map((event) => event.name)).toEqual(['error']);
  });

  it('lets beforeSend rewrite the event', async () => {
    const { client, emitter } = makeClient({
      beforeSend: (event) => ({ ...event, properties: { ...event.properties, release: '1.2.3' } }),
    });
    client.trackError('boom');
    await client.flush();

    expect(emitter.events[0]?.properties).toMatchObject({ message: 'boom', release: '1.2.3' });
  });

  it('applies the rate limit, so an error loop cannot flood the queue', async () => {
    const { client, emitter } = makeClient({ maxEventsPerSecond: 2 });
    for (let i = 0; i < 10; i += 1) client.trackError(`failure ${i}`);
    await client.flush();

    expect(emitter.events).toHaveLength(2);
  });

  it('shares one rate limit with track()', async () => {
    const { client, emitter } = makeClient({ maxEventsPerSecond: 2 });
    client.track('first');
    client.trackError('second');
    client.trackNetworkError('https://api.example.com/tx');
    await client.flush();

    expect(emitter.events.map((event) => event.name)).toEqual(['first', 'error']);
  });

  it('scrubs PII from the message and bounds large values', async () => {
    const { client, emitter } = makeClient({ maxPropertyBytes: 64 });
    client.trackError('failed for ada@example.com');
    client.trackNetworkError('https://api.example.com/' + 'x'.repeat(500));
    await client.flush();

    expect(emitter.events[0]?.properties.message).toBe('failed for [email]');
    expect(JSON.stringify(emitter.events[1]?.properties.url).length).toBeLessThan(200);
  });

  it('keeps the original timestamp of the event', async () => {
    const before = Date.now();
    const { client, emitter } = makeClient();
    client.trackError('boom');
    await client.flush();

    expect(emitter.events[0]?.timestamp).toBeGreaterThanOrEqual(before);
  });
});

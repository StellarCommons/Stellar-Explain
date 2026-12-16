// #1256: this file previously concatenated three suites, each with its own
// import header, and declared `event` twice. It failed to transform:
//
//   tests/http-sink.test.ts:104:6: ERROR: The symbol "event" has already been declared
//   tests/http-sink.test.ts:157:7: ERROR: Unexpected "{"
//
// Merged into a single import block with a single `event` fixture. The third
// suite's fake-timer setup is scoped to that suite rather than left at file
// level: the transport suites above run on real timers, and hoisting
// `vi.useFakeTimers()` to the top of the file would change their behaviour.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CircuitOpenError, HttpSink } from '../src/sinks/HttpSink.js';
import { AnalyticsClient } from '../src/client.js';
import { NoopEmitter } from '../src/emitter/NoopEmitter.js';
import type { AnalyticsEvent } from '../src/types.js';

const event: AnalyticsEvent = { name: 'test', timestamp: 1, properties: {} };

const makeEvent = (name = 'test_event'): AnalyticsEvent => ({
  name,
  timestamp: 1000,
  properties: { foo: 'bar' },
});

const makeOkResponse = () => ({ ok: true, status: 200 } as Response);

const makeFailResponse = (status = 500) => ({ ok: false, status } as Response);

const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function stubNavigator(value: Record<string, unknown>): void {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
}

describe('HttpSink.send', () => {
  it('POSTs the event to the endpoint via fetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const sink = new HttpSink({ endpoint: 'https://ingest.example/x', maxRetries: 0 });

    await sink.send(event);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ingest.example/x');
    expect(init.method).toBe('POST');
    expect(init.headers['content-type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual(event);
  });

  it('sends the apiKey as an Authorization bearer header', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const sink = new HttpSink({
      endpoint: 'http://x',
      apiKey: 'secret-key',
      maxRetries: 0,
    });

    await sink.send(event);

    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe('Bearer secret-key');
  });

  it('throws when the server responds non-2xx', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    const sink = new HttpSink({ endpoint: 'http://x', maxRetries: 0 });

    await expect(sink.send(event)).rejects.toThrow('analytics HTTP 503');
  });
});

describe('HttpSink.sendBeacon (#87)', () => {
  it('is unsupported when navigator has no sendBeacon', () => {
    stubNavigator({ userAgent: 'no-beacon' });
    const sink = new HttpSink({ endpoint: 'http://x', maxRetries: 0 });
    expect(sink.beaconSupported()).toBe(false);
  });

  it('uses navigator.sendBeacon when available', () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    stubNavigator({ sendBeacon });
    const sink = new HttpSink({
      endpoint: 'https://ingest.example/x',
      maxRetries: 0,
    });

    expect(sink.beaconSupported()).toBe(true);
    expect(sink.sendBeacon(event)).toBe(true);

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0];
    expect(url).toBe('https://ingest.example/x');
    expect(blob).toBeInstanceOf(Blob);
  });

  it('falls back to a synchronous keepalive fetch when beacon is unavailable', () => {
    stubNavigator({ userAgent: 'no-beacon' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const sink = new HttpSink({
      endpoint: 'https://ingest.example/x',
      maxRetries: 0,
    });

    expect(sink.sendBeacon(event)).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true);
  });

  it('send() prefers beacon when useBeacon is enabled', async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    stubNavigator({ sendBeacon });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const sink = new HttpSink({
      endpoint: 'http://x',
      useBeacon: true,
      maxRetries: 0,
    });

    await sink.send(event);

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('HttpSink — circuit breaker (#82)', () => {
  it('POSTs the event to the configured endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const sink = new HttpSink({
      endpoint: 'https://example.com/ingest',
      maxRetries: 0,
    });
    await sink.send(event);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/ingest',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(sink.getCircuitState()).toBe('closed');
  });

  it('opens the circuit after enough consecutive failures (#82)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetchMock);

    const sink = new HttpSink({
      endpoint: 'https://example.com/ingest',
      maxRetries: 0,
      circuitBreaker: { failureThreshold: 2 },
    });

    await expect(sink.send(event)).rejects.toThrow();
    await expect(sink.send(event)).rejects.toThrow();

    expect(sink.getCircuitState()).toBe('open');
  });

  it('skips the network request while the circuit is open', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    const sink = new HttpSink({
      endpoint: 'https://example.com/ingest',
      maxRetries: 0,
      circuitBreaker: { failureThreshold: 1 },
    });

    await expect(sink.send(event)).rejects.toThrow('network down');
    expect(sink.getCircuitState()).toBe('open');

    await sink.send(event).catch(() => undefined);
    await expect(sink.send(event)).rejects.toThrow(CircuitOpenError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sink.getDeadLetters()).toHaveLength(2);
  });

  it('records a failure when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    const sink = new HttpSink({
      endpoint: 'https://example.com/ingest',
      maxRetries: 0,
      circuitBreaker: { failureThreshold: 1 },
    });
    await expect(sink.send(event)).rejects.toThrow('network down');

    expect(sink.getCircuitState()).toBe('open');
  });
});

// The suites below drive the retry/backoff path, which needs fake timers to
// advance the exponential backoff deterministically. Scoped here rather than at
// file level so the transport suites above keep real timers.
describe('HttpSink — retries, backoff and dead letters', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('successful POST', () => {
    it('POSTs the event as JSON to the configured endpoint', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
      });
      await sink.send(makeEvent());

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://example.com/ingest');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(JSON.stringify(makeEvent()));
    });

    it('sets Content-Type: application/json header', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
      });
      await sink.send(makeEvent());

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
    });

    it('sets Authorization header when apiKey is provided', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        apiKey: 'secret-key',
        maxRetries: 0,
      });
      await sink.send(makeEvent());

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['authorization']).toBe('Bearer secret-key');
    });

    it('does not set Authorization header when apiKey is not provided', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
      });
      await sink.send(makeEvent());

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['authorization']).toBeUndefined();
    });

    it('does not add to dead letters on success', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeOkResponse()));

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
      });
      await sink.send(makeEvent());

      expect(sink.getDeadLetters()).toHaveLength(0);
    });
  });

  describe('retry on failure (#1076)', () => {
    it('retries on a failed POST and succeeds on the retry', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(makeFailResponse(503))
        .mockResolvedValueOnce(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 1,
        baseDelayMs: 10,
      });
      const sendPromise = sink.send(makeEvent());
      // advance timer past first backoff delay (10ms * 2^0 = 10ms)
      await vi.runAllTimersAsync();
      await sendPromise;

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(sink.getDeadLetters()).toHaveLength(0);
    });

    it('retries up to maxRetries times before dead-lettering', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 2,
        baseDelayMs: 10,
      });
      const sendPromise = sink.send(makeEvent());
      await vi.runAllTimersAsync();
      await expect(sendPromise).rejects.toThrow('analytics HTTP 500');

      // 1 initial + 2 retries = 3 total calls
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
  });

  describe('exponential backoff (#1077)', () => {
    it('waits a jittered baseDelayMs * 2^(attempt-1) between retries', async () => {
      const delays: number[] = [];
      const realSetTimeout = globalThis.setTimeout;

      // Capture the delay passed to setTimeout (not vitest timers)
      const setTimeoutSpy = vi.fn().mockImplementation((fn: () => void, ms: number) => {
        delays.push(ms);
        return realSetTimeout(fn, 0); // execute immediately in tests
      });
      vi.stubGlobal('setTimeout', setTimeoutSpy);

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(makeFailResponse(500))
        .mockResolvedValueOnce(makeFailResponse(500))
        .mockResolvedValueOnce(makeOkResponse());
      vi.stubGlobal('fetch', fetchMock);

      const baseDelayMs = 100;
      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 3,
        baseDelayMs,
      });
      const sendPromise = sink.send(makeEvent());
      await vi.runAllTimersAsync();
      await sendPromise;

      expect(delays[0]).toBeGreaterThanOrEqual(50);
      expect(delays[0]).toBeLessThanOrEqual(100);
      expect(delays[1]).toBeGreaterThanOrEqual(100);
      expect(delays[1]).toBeLessThanOrEqual(200);
    });
  });

  describe('dead-letter list (#1078)', () => {
    it('adds event to dead letters when all retries are exhausted', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const deadEvent = makeEvent('dead_event');
      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 1,
        baseDelayMs: 10,
      });
      const sendPromise = sink.send(deadEvent);
      await vi.runAllTimersAsync();
      await expect(sendPromise).rejects.toThrow('analytics HTTP 500');

      const deadLetters = sink.getDeadLetters();
      expect(deadLetters).toHaveLength(1);
      expect(deadLetters[0]).toEqual(deadEvent);
    });

    it('getDeadLetters returns a copy, not the internal array', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
        baseDelayMs: 10,
      });
      await expect(sink.send(makeEvent())).rejects.toThrow('analytics HTTP 500');

      const letters = sink.getDeadLetters();
      letters.pop(); // mutate the copy
      expect(sink.getDeadLetters()).toHaveLength(1); // original unaffected
    });

    it('clearDeadLetters empties the dead-letter list', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
        baseDelayMs: 10,
      });
      await expect(sink.send(makeEvent())).rejects.toThrow('analytics HTTP 500');

      expect(sink.getDeadLetters()).toHaveLength(1);
      sink.clearDeadLetters();
      expect(sink.getDeadLetters()).toHaveLength(0);
    });

    it('accumulates multiple dead-letter events', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
        baseDelayMs: 10,
      });
      await expect(sink.send(makeEvent('e1'))).rejects.toThrow('analytics HTTP 500');
      await expect(sink.send(makeEvent('e2'))).rejects.toThrow('analytics HTTP 500');
      await expect(sink.send(makeEvent('e3'))).rejects.toThrow('analytics HTTP 500');

      expect(sink.getDeadLetters()).toHaveLength(3);
    });
  });

  describe('AnalyticsClient.getDeadLetters() — integration (#1078)', () => {
    it('delegates to HttpSink.getDeadLetters() when emitter is HttpSink', async () => {
      const fetchMock = vi.fn().mockResolvedValue(makeFailResponse(500));
      vi.stubGlobal('fetch', fetchMock);

      const sink = new HttpSink({
        endpoint: 'https://example.com/ingest',
        maxRetries: 0,
        baseDelayMs: 10,
      });
      const client = new AnalyticsClient(
        { flushIntervalMs: 0, debug: false },
        sink,
      );

      client.track('fail_event');
      await client.flush();

      const deadLetters = client.getDeadLetters();
      expect(deadLetters).toHaveLength(1);
      expect(deadLetters[0]?.name).toBe('fail_event');
    });

    it('returns empty array when emitter is not HttpSink', () => {
      const client = new AnalyticsClient(
        { flushIntervalMs: 0, debug: false },
        new NoopEmitter(),
      );
      expect(client.getDeadLetters()).toEqual([]);
    });
  });
});

// Restores the navigator stub and unstubs globals for the transport suites,
// which run on real timers and stub `navigator` by hand.
afterEach(() => {
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
  }
  vi.unstubAllGlobals();
});

describe('HttpSink delivery bookkeeping', () => {
  const failing = () => vi.fn().mockResolvedValue({ ok: false, status: 400 });

  it('reports only the batches that failed', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValue({ ok: false, status: 400 });
    const sink = new HttpSink({ endpoint: 'http://x', batchSize: 1, fetchImpl });
    await expect(sink.sendBatch([makeEvent('a'), makeEvent('b')])).rejects.toMatchObject({
      failed: [makeEvent('b')],
    });
  });

  it('bounds the dead-letter list', async () => {
    const sink = new HttpSink({ endpoint: 'http://x', maxDeadLetters: 1, fetchImpl: failing() });
    await sink.send(makeEvent('a')).catch(() => {});
    await sink.send(makeEvent('b')).catch(() => {});
    expect(sink.getDeadLetters()).toEqual([makeEvent('b')]);
  });
});

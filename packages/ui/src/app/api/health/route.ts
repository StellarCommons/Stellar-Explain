import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export async function GET() {
  try {
    const res = await fetch(`${API_URL}/health`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });

    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    return NextResponse.json(
      { error: { code: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR', message: timedOut ? 'Backend timed out' : 'Backend is unavailable' } },
      { status: timedOut ? 504 : 502 }
    );
  }
}
import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  const { address } = await params;

  try {
    const res = await fetch(`${API_URL}/account/${address}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    return NextResponse.json(
      { error: { code: timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR', message: timedOut ? 'Backend timed out' : 'Backend is unavailable' } },
      { status: timedOut ? 504 : 502 }
    );
  }
}
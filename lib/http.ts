import type { NextRequest } from 'next/server';
import { FormError } from './forms';
import { AppError } from './types';
import { admin } from './auth';

type RouteParams = Record<string, string>;
export const json = <T,>(data: T, status = 200) => Response.json(data, { status });

export async function readBody<T>(req: NextRequest, maxBytes = 32768): Promise<T> {
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    throw new AppError('Use a JSON request.', 415);
  const reader = req.body?.getReader();
  if (!reader) throw new AppError('Please complete the form.');
  const decoder = new TextDecoder();
  let size = 0;
  let raw = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new AppError('This submission is too large.', 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  const parsed = JSON.parse(raw + decoder.decode());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AppError('Invalid request.');
  return parsed;
}

function checkOrigin(req: NextRequest) {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const origin = req.headers.get('origin');
  if (!origin || origin === 'null' || (origin !== new URL(req.url).origin &&
      origin !== 'https://' + req.headers.get('host'))) {
    throw new AppError('Reopen the original event link and try again.', 403);
  }
}

export function route(
  handler: (req: NextRequest, params: RouteParams) => Promise<Response>,
  access: 'admin' | 'public' = 'admin',
) {
  return async (req: NextRequest, ctx: { params: Promise<RouteParams> }): Promise<Response> => {
    try {
      checkOrigin(req);
      if (access === 'admin') await admin(req);
      return await handler(req, await ctx.params);
    } catch (err) {
      if (err instanceof FormError) return json({ error: err.message }, 400);
      if (err instanceof AppError) return json({ error: err.message }, err.status);
      if (err instanceof SyntaxError) return json({ error: 'Invalid request.' }, 400);
      console.error('Request failed', err instanceof Error ? err.name : 'unknown');
      return json({ error: 'Something went wrong. Try again shortly.' }, 500);
    }
  };
}

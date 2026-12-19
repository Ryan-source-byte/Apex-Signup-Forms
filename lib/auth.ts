import { env } from 'cloudflare:workers';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getDatabase } from './db';
import { AppError, type AdminSession } from './types';

// One organiser signs in with ADMIN_PASSWORD, stored as a Cloudflare secret.
// The session cookie is an expiry time signed with that password, so changing
// the password signs out every existing session.
export const sessionKey = 'apex_admin';
const sessionLifetime = 7 * 24 * 60 * 60;
const attemptsPerMinute = 10;

function password() {
  const value = env.ADMIN_PASSWORD;
  if (!value || value.length < 12) {
    throw new AppError('Set the ADMIN_PASSWORD secret (at least 12 characters) to use the admin area.', 503);
  }
  return value;
}

const digest = (key: string, text: string) => createHmac('sha256', key).update(text).digest();
const sign = (expires: number) => digest(password(), 'admin-session:' + expires).toString('base64url');

function same(a: Buffer, b: Buffer) {
  return a.length === b.length && timingSafeEqual(a, b);
}

function session(): AdminSession {
  return { defaults: {
    timeZone: env.DEFAULT_TIME_ZONE || 'Australia/Perth',
    phoneRegion: env.DEFAULT_PHONE_REGION || 'AU',
  } };
}

export async function admin(req: NextRequest): Promise<AdminSession> {
  const [stamp, mac] = (req.cookies.get(sessionKey)?.value ?? '').split('.');
  const expires = Number(stamp);
  if (!mac || !Number.isSafeInteger(expires) || expires <= Date.now() / 1000 ||
      !same(Buffer.from(mac), Buffer.from(sign(expires)))) {
    throw new AppError('Sign in to manage events.', 401);
  }
  return session();
}

// A single shared counter across Workers: at most ten guesses a minute.
export async function login(input: unknown): Promise<string> {
  const guess = (input as { password?: unknown })?.password;
  if (typeof guess !== 'string' || !guess || guess.length > 256) throw new AppError('Enter the admin password.');
  const secret = password();
  const db = getDatabase();
  const allowed = await db.prepare(`
    INSERT INTO login_attempts (bucket, minute, attempts) VALUES ('admin', unixepoch()/60, 1)
    ON CONFLICT(bucket) DO UPDATE SET
      attempts=CASE WHEN minute=excluded.minute THEN attempts+1 ELSE 1 END,
      minute=excluded.minute
    WHERE minute<>excluded.minute OR attempts<?
    RETURNING attempts`).bind(attemptsPerMinute).first();
  if (!allowed) throw new AppError('Too many sign-in attempts. Try again in one minute.', 429);
  // Compare fixed-length digests so the check takes the same time for any guess.
  if (!same(digest(secret, 'login:' + guess), digest(secret, 'login:' + secret))) {
    throw new AppError('The password is incorrect.', 401);
  }
  await db.prepare("DELETE FROM login_attempts WHERE bucket='admin'").run();
  const expires = Math.floor(Date.now() / 1000) + sessionLifetime;
  return expires + '.' + sign(expires);
}

export function setSession(response: Response, token: string) {
  response.headers.append('Set-Cookie', sessionKey + '=' + token +
    '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + (token ? sessionLifetime : 0));
  return response;
}

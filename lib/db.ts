import { env } from 'cloudflare:workers';

/** Read the request's D1 binding. Never use a development database as a fallback. */
export function getDatabase(): D1Database {
  if (!env.DB) throw new Error('The Team C database is unavailable.');
  return env.DB;
}

import { setSession } from '@/lib/auth';
import { json, route } from '@/lib/http';

export const POST = route(async () => setSession(json({ ok: true }), ''), 'public');

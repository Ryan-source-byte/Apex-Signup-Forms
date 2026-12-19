import { login, setSession } from '@/lib/auth';
import { json, readBody, route } from '@/lib/http';

export const POST = route(async req => setSession(json({ ok: true }), await login(await readBody(req, 1024))), 'public');

import { admin } from '@/lib/auth';
import { json, route } from '@/lib/http';

export const GET = route(async req => json(await admin(req)), 'public');

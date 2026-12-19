import { json, readBody, route } from '@/lib/http';
import { createEvent, listEvents } from '@/lib/repository';

export const GET = route(async () => json({ events: await listEvents() }));
export const POST = route(async req => json({ event: await createEvent(await readBody(req, 384 * 1024)) }, 201));

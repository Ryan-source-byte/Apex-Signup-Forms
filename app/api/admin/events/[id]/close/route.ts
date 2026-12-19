import { json, route } from '@/lib/http';
import { closeEvent } from '@/lib/repository';

export const POST = route(async (_, { id }) => json({ event: await closeEvent(id) }));

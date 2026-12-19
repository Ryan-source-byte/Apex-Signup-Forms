import { json, readBody, route } from '@/lib/http';
import { exportBackup, restoreBackup } from '@/lib/repository';

export const GET = route(async () => {
  const result = json(await exportBackup());
  result.headers.set('Content-Disposition', 'attachment; filename="team-c-' + new Date().toISOString().slice(0,10) + '.json"');
  return result;
});

export const POST = route(async req => json(await restoreBackup(await readBody(req, 16 * 1024 * 1024))));

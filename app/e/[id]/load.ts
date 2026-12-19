import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getEvent } from '@/lib/repository';
import { AppError, type PublicEvent } from '@/lib/types';

export const load = cache(async (id: string): Promise<PublicEvent> => {
  try {
    const { count, closedAt, phoneRegionLocked, ...event } = await getEvent(id);
    return event;
  } catch (err) {
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }
});

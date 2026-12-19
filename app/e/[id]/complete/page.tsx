import { cookies } from 'next/headers';
import { getMyRegistration } from '@/lib/repository';
import { receiptKey } from '@/lib/receipt';
import { load } from '../load';
import Invitation from '../Invitation';
import { MissingReceipt } from './Receipt';

export const dynamic = 'force-dynamic';

export default async function CompletePage({ params }: { params: Promise<{ id: string }> }) {
  const event = await load((await params).id);
  const registration = await getMyRegistration(event.id, (await cookies()).get(receiptKey)?.value);
  if (!registration) return <MissingReceipt id={event.id} />;
  return <Invitation event={event} serverTime={Date.now()} registration={registration} />;
}

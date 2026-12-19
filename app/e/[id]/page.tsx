import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getMyRegistration } from '@/lib/repository';
import { receiptKey } from '@/lib/receipt';
import { load } from './load';
import Invitation from './Invitation';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const event = await load((await params).id);
  const label = event.form.kind === 'event' ? 'RSVP' : 'Form';
  return { title: event.title + ' · ' + label };
}

export default async function InvitationPage({ params }: Props) {
  const event = await load((await params).id);
  const mine = await getMyRegistration(event.id, (await cookies()).get(receiptKey)?.value);
  if (mine) redirect('/e/' + event.id + '/complete');
  return <Invitation event={event} serverTime={Date.now()} />;
}

import { EventForm } from "@/components/admin/EventForm";

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ copy?: string }> }) {
  const { copy } = await searchParams;
  return <EventForm id={copy} copy={!!copy} />;
}

'use client';
import { StatusPage } from '@/components/StatusPage';

export default function Failed({ reset }: { reset: () => void }) {
  return <StatusPage reset={reset} />;
}

'use client';

import { TeamMark } from './TeamMark';

export function StatusPage({ reset }: { reset?: () => void }) {
  return <main className="status-page">
    <TeamMark/>
    <h1>{reset ? 'Unable to load this page' : 'Event not found'}</h1>
    <p>{reset ? 'Check your connection and try again.' :
      'Check your invitation link or contact the organiser.'}</p>
    {reset && <button onClick={reset}>Try again</button>}
  </main>;
}

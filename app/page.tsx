import { LockKeyhole } from 'lucide-react';
import { TeamMark } from '@/components/TeamMark';
import { OpenInvitation } from './OpenInvitation';
import s from './home.module.css';

function Envelope() {
  return <svg className={s.letter} viewBox="0 0 320 275" aria-hidden>
    <defs>
      <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <path d="M1 0V4" stroke="currentColor" strokeWidth="1" />
      </pattern>
    </defs>
    <g transform="rotate(-9 160 155)" fill="#fff8e9" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M50 110L156 24Q161 20 166 24L271 110V243H50Z" fill="url(#hatch)"/>
      <path d="M69 203V60Q69 55 74 55H246Q251 55 251 60V203Z"/>
      <path d="M77 175V63H243V175" strokeWidth="1"/>
      <path d="M89 78h44M187 78h44M89 84h24M207 84h24" strokeWidth="1.4"/>
      <text x="156" y="145" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="Yellowtail, cursive" fontSize="99">C</text>
      <path d="M50 110L160 186L271 110V243H50Z"/>
      <path d="M50 243L150 169Q160 162 170 169L271 243Z" fill="#f9edd6"/>
      <path d="M56 238L148 162Q160 154 172 162L265 238" strokeWidth="1" strokeDasharray="3 4" fill="none"/>
      <circle cx="160" cy="185" r="18" fill="currentColor"/>
      <circle cx="160" cy="185" r="14" fill="none" stroke="#fff8e9" strokeWidth="1"/>
      <path d="M154 185l4 4 8-9" fill="none" stroke="#fff8e9" strokeWidth="2.4" strokeLinecap="round"/>
    </g>
    <path d="M19 67l21 11M46 41l9 22M20 103l15-2M278 48l1 25m-13-12 25-1M297 80v13m-7-6h14" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
  </svg>;
}

export default function Home() {
  return <main className={s.canvas}>
    <article className={s.sheet}>
      <header className={s.top}>
        <TeamMark />
        <a href="/admin"><LockKeyhole size={15} aria-hidden />Manage events</a>
      </header>
      <div className={s.content}>
        <div className={s.intro}>
          <h1>Team C events</h1>
          <p>Use the link from your organiser to RSVP, share your availability or check your response.</p>
          <OpenInvitation/>
        </div>
        <Envelope/>
      </div>
      <footer className={s.foot}><span>Each event has its own link.</span><a href="/privacy">Privacy</a></footer>
    </article>
  </main>;
}

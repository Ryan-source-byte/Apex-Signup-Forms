export function TeamMark({ className = '' }: { className?: string }) {
  return (
    <span className={'team-mark ' + className} role="img" aria-label="Apex Building - Team C" lang="en">
      <span>Apex Building</span>{' '}<span>- Team C</span>
      <svg viewBox="0 0 220 18" aria-hidden="true" preserveAspectRatio="none">
        <path fill="currentColor" d="M2 14C32 4 145 -5 216 8Q222 9 218 11C160 4 49 10 7 18Q0 18 2 14Z"/>
      </svg>
    </span>
  );
}

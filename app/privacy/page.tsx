import { TeamMark } from '@/components/TeamMark';
import s from '../home.module.css';

export const metadata = {title:'Privacy · Team C'};

export default function Privacy() {
  return <main className={s.canvas}><article className={s.sheet}>
    <header className={s.top}><TeamMark/><a href="/">Team C events</a></header>
    <section className={s.prose}>
      <h1>Privacy</h1>
      <p>Apex Building – Team C uses this site to organise events and collect work availability.</p>
      <h2>What we collect</h2>
      <p>We save your name, mobile number, submission time, optional note and answers. Availability forms include the dates, hours and locations you select. Your number helps prevent duplicate responses to the same event. Only provide your own details.</p>
      <h2>Who can see your response</h2>
      <p>The Team C organiser can review, correct and export submissions for planning. Anyone with the event link can see the event details. They cannot use that link alone to see your response.</p>
      <p>The site runs on Cloudflare Workers and D1. Hosting providers process data to operate the service. Data may be stored outside Australia.</p>
      <h2>Review or withdraw</h2>
      <p>A private cookie on this browser lets you reopen your response for up to one year. Avoid using a shared device. Withdrawing removes you from the active list. Your withdrawn record remains until the organiser deletes the event. Separately downloaded backups and spreadsheets may remain.</p>
      <p>For corrections, access or deletion requests, contact the Team C organiser who sent you the link.</p>
    </section>
  </article></main>;
}

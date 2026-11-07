import { Link } from 'wouter';
import { Check, X } from 'lucide-react';
import { THRESHOLD } from '@/lib/offline-data';

const SHARED = ['Whether sharing is on', 'Up to four fixed concept tags: base-case, inductive-hypothesis, inductive-step, proof-structure'];
const NEVER = ['Your messages or the assistant replies', 'Your name, email, or any identity', 'Timestamps or how long you studied', 'Anything while sharing is off'];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Data boundaries</p>
      <h1 className="font-display text-4xl font-semibold text-primary md:text-5xl">What your instructor can see.</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">CourseBound is a place to be unsure out loud. It is built so that hesitation stays private and only consented concept labels can inform teaching.</p>

      <div className="mt-10 grid gap-4 md:grid-cols-[1.1fr_1fr]">
        <div className="rounded-xl border border-card-border bg-card p-6">
          <h2 className="font-display text-xl font-semibold">Shared only if you opt in</h2>
          <ul className="mt-4 space-y-3 text-sm">{SHARED.map((s) => <li key={s} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--sage))]" />{s}</li>)}</ul>
        </div>
        <div className="rounded-xl border border-card-border bg-secondary/50 p-6">
          <h2 className="font-display text-xl font-semibold">Never included in instructor aggregates</h2>
          <ul className="mt-4 space-y-3 text-sm">{NEVER.map((s) => <li key={s} className="flex gap-2"><X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{s}</li>)}</ul>
        </div>
      </div>

      <div className="prose prose-slate mt-12 max-w-none prose-headings:font-display prose-headings:text-primary">
        <h2>Your conversation</h2>
        <p>Messages live only in this tab's memory. They are not written to local storage or the application database. Reloading or choosing "New conversation" erases the tab's copy. In online mode, each question and recent session history are sent through our server to Anthropic Claude via Replit AI Integrations so the guide can follow up, regardless of the concept-sharing setting. The application does not retain those conversations; this does not promise that infrastructure or the AI provider retains no data. Do not submit personal or sensitive information. Offline Demo uses bundled replies and sends no questions to the AI service.</p>
        <h2>Consent and withdrawal</h2>
        <p>Concept sharing is off by default. When you turn it on, only the concept tags shown in the preview enter the instructor aggregate. This browser remembers your on or off choice and the tags it last shared successfully, so the setting survives a reload. Turning sharing off while online deletes this browser's entry from the aggregate. Offline simulation cannot withdraw an existing server contribution: return online to do so. An opaque browser cookie and its stored hash allow deduplication and withdrawal; they are pseudonymous identifiers, not a guarantee of anonymity. The application stores an update time for managing contributions, but does not expose it in instructor aggregates. Clearing cookies can prevent later withdrawal of the old entry.</p>
        <h2>The {THRESHOLD}-contribution threshold</h2>
        <p>An instructor sees a theme only once at least {THRESHOLD} contributions mention it. Below that, neither the theme name nor its count is shown.</p>
        <h2>Demo limitations</h2>
        <ul>
          <li>The textbook was supplied for this demo, not approved by real faculty. Textbook extracts and teaching adaptations credit Clive Newstead and retain CC BY-SA 4.0 licensing. The original induction notes are supplementary demo material. The teaching slides for Classes 1–28 were also user-supplied; Classes 12 and 24 are exam days, not missing lectures. Slide rights remain with the instructors and no reuse licence is claimed. Online questions and retrieved excerpts are sent to the AI service ; nothing is stored server-side.</li>
          <li>Counts combine a simulated cohort baseline with browser-based contributions. They are not verified distinct students.</li>
          <li>The instructor view has no login. Switching views is a demo convenience, not authorization.</li>
          <li>Recitation plans are drafts. Nothing is published automatically.</li>
          <li>Offline Demo uses prewritten replies, not AI, and its sharing is simulated locally and never sent to a server.</li>
        </ul>
      </div>
      <Link href="/" data-testid="link-privacy-back" className="mt-10 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95">Return to the workspace</Link>
    </div>
  );
}

import { useMemo } from 'react';
import { Link } from 'wouter';
import { Check, X } from 'lucide-react';
import { THRESHOLD } from '@/lib/offline-data';
import { useAppState } from '@/lib/app-state';
import { FullChatSharingPanel } from '@/components/full-chat-sharing-panel';
import { TagConsentPanel } from '@/components/tag-consent-panel';
import { MaterialSourceNotice } from '@/components/material-source-notice';

const SHARED = ['Concept tags (this browser): up to four fixed labels, base-case, inductive-hypothesis, inductive-step, proof-structure', 'Teaching analysis (your account): future questions and AI replies are stored for AI analysis; instructors receive learning insights and reports, not the original chats'];
const NEVER = ['Your saved personal topics, unless full-chat sharing was on when a turn was sent', 'Messages sent before full-chat sharing was on, never shared retroactively', 'Your account name or email, attached automatically', 'Anything sent offline or in fallback mode'];

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  { id: 'topics', title: 'Your saved topics', body: <><p>When you are signed in and online, each Workspace topic and each "Ask about this problem" thread is saved on the server for your account, so you can reopen and continue it later. Only your account can list, open, rename or delete them. A teacher account does not grant access to anyone else's personal topics, and personal history is never posted to Class Q&amp;A.</p><p>Saving your own history is separate from full-chat sharing: nothing from a saved topic reaches instructors unless full-chat sharing is on, and then only turns sent while it is on. Deleting a topic removes it from your account and withdraws its currently shared copies; reports instructors already saved or downloaded cannot be recalled. Unsent drafts are never saved and stay in this tab only; this browser remembers just which topic you had open. The tutor follows a topic using recent turns plus a condensed summary of earlier ones, never other topics, and each reply says when earlier context was condensed.</p></> },
  { id: 'session', title: 'Session-only conversations', body: <p>Signed out, offline, or while your account cannot be verified, messages live only in this tab's memory. They are not written to local storage or the application database, and they are not imported into an account later. Reloading or clearing the session erases the tab's copy. In online mode, each question and recent session history are sent through our server to Anthropic Claude via Replit AI Integrations so the guide can follow up, regardless of any sharing setting. The application does not retain those conversations; this does not promise that infrastructure or the AI provider retains no data. Do not submit personal or sensitive information. Offline Demo uses bundled replies and sends no questions to the AI service.</p> },
  { id: 'classqa', title: 'Class Q&A is public within the course', body: <><p>Class Q&amp;A is separate from your private tutor. Nothing from a private AI conversation is ever shared there automatically. A question or reply is stored on the server only when you explicitly press Send. Once posted, the text you chose, your Andrew ID, your verified role (student or professor) and the posting time are visible to every account signed in to this CourseBound app. Editor collaborators on the project do not get a view of posts through the app. This is not a verified class roster. New student registrations must enter a six-digit code emailed to AndrewID@andrew.cmu.edu, which shows only that the person could read that mailbox at signup. It does not verify enrollment and never grants teacher privileges; public registration always creates a student account. Accounts created before this check remain valid. Passwords are never shown in posts.</p><p>The optional wording and LaTeX helper sends your draft through our server to the AI service only when you ask for it. It does not solve problems or post anything. Unsent drafts and AI suggestions are kept only in this tab's memory. Offline Demo never loads or posts Class Q&amp;A content.</p></> },
  { id: 'fullchat', title: 'Chat contributions to teaching analysis', body: <><p>This is a separate permission bound to your verified student account. Newly registered students see it preselected during onboarding, and nothing is contributed until you explicitly confirm. Existing accounts retain their choices; tag sharing never enables it. After confirmation, the complete text of future online questions and AI replies is stored in the database for AI-assisted teaching analysis. Instructors can ask the AI about learning difficulties and generate weekly reports, but cannot list, search, open or download original student chats. Analysis paraphrases mathematical difficulties, guidance already tried, unresolved questions and teaching suggestions without original-message links.</p><p>Only you can review your own contributed originals. Earlier private messages are never added, and nothing is contributed offline or in fallback mode. Your account name and email are not attached automatically, but the AI processes personal information you type. Avoid including it: paraphrasing and filtering reduce exposure, but are not a guarantee of anonymity, especially for distinctive situations. Turning this off withdraws all contributed originals from future analysis without deleting your private saved topics. Reports or files already saved or downloaded cannot be recalled.</p></> },
  { id: 'tags', title: 'Concept-tag sharing and withdrawal', body: <p>Concept labels are bound to this browser, not your account. For newly registered students the option is preselected; an existing on or off choice is never reset. Only the concept tags shown in the preview enter the instructor aggregate. You can turn sharing off at any time. This browser remembers your choice and the tags it last shared successfully. If a saved preference cannot be read, sharing stays off until you choose. Turning sharing off while online deletes this browser's entry from the aggregate. Offline simulation is separate, starts off, and cannot withdraw an existing server contribution: return online to do so. An opaque browser cookie and its stored hash allow deduplication and withdrawal; they are pseudonymous identifiers, not a guarantee of anonymity. Clearing cookies can prevent later withdrawal of the old entry. An instructor sees a theme only once at least {THRESHOLD} contributions mention it; below that, neither the theme name nor its count is shown.</p> },
  { id: 'sources', title: 'Sources, licensing, and how pages were prepared', body: <MaterialSourceNotice /> },
  { id: 'demo', title: 'Demo limitations', body: <ul>
    <li>The textbook was supplied for this demo, not approved by real faculty. Textbook extracts and teaching adaptations credit Clive Newstead and retain CC BY-SA 4.0 licensing. The original induction notes are supplementary demo material. The teaching slides for Classes 1–28 were user-supplied; Classes 12 and 24 are exam days. Slide rights remain with the instructors and no reuse licence is claimed.</li>
    <li>Counts combine a simulated cohort baseline with browser-based contributions. They are not verified distinct students.</li>
    <li>Instructor pages require a teacher account provisioned by the workspace owner. Signup always creates a student account. Provisioned teacher accounts must replace their initial password at first sign-in.</li>
    <li>Recitation and quiz requests send the teacher's topic, planning information and relevant course excerpts to the AI service. Generated materials are teacher-review drafts. The latest 30 reports, 30 recitations and 30 quizzes, plus exported files, are saved in this browser's storage only and can be lost when site data is cleared. New teaching reports provide paraphrased learning insights, not quoted student transcripts. Older files already saved or downloaded cannot be recalled.</li>
    <li>Offline Demo uses prewritten replies, not AI, and its sharing is simulated locally and never sent to a server.</li>
  </ul> },
];

export default function PrivacyPage() {
  const { messages } = useAppState();
  const sessionTags = useMemo(() => [...new Set(messages.flatMap((m) => (m.guidance && !m.guidance.safeFailure ? m.guidance.tags : [])))], [messages]);
  return (
    <div className="fade-up mx-auto max-w-5xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Privacy and sharing</p>
      <h1 className="mt-1 font-display text-4xl font-semibold md:text-5xl">What your instructor can see.</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">A place to be unsure out loud. Your choices live here, in one spot, so the workspace can stay about the mathematics.</p>

      <section aria-labelledby="h-controls" className="mt-10">
        <h2 id="h-controls" className="font-display text-2xl font-semibold">Your sharing settings</h2>
        <p className="mt-1 text-sm text-muted-foreground">Two independent switches. Changing one never changes the other.</p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div data-testid="section-full-chat-sharing" className="rounded-2xl border border-card-border bg-card p-5 shadow-sm"><FullChatSharingPanel /></div>
          <div data-testid="section-concept-tags" className="rounded-2xl border border-card-border bg-card p-5 shadow-sm"><TagConsentPanel sessionTags={sessionTags} /></div>
        </div>
      </section>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-secondary/70 p-6">
          <h2 className="font-display text-xl font-semibold">Shared while a setting is on</h2>
          <ul className="mt-4 space-y-3 text-sm">{SHARED.map((s) => <li key={s} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--sage))]" />{s}</li>)}</ul>
        </div>
        <div className="rounded-2xl border border-border p-6">
          <h2 className="font-display text-xl font-semibold">Never included</h2>
          <ul className="mt-4 space-y-3 text-sm">{NEVER.map((s) => <li key={s} className="flex gap-2"><X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{s}</li>)}</ul>
        </div>
      </div>

      <div className="mt-12 grid gap-10 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Privacy sections" className="hidden md:block md:sticky md:top-28 md:self-start">
          <ul className="space-y-1 border-l border-border text-sm">{SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`} data-testid={`link-privacy-${s.id}`} className="-ml-px block border-l-2 border-transparent py-1 pl-3 text-muted-foreground transition hover:border-primary hover:text-foreground">{s.title}</a></li>)}</ul>
        </nav>
        <div className="space-y-3">
          {SECTIONS.map((s, i) => (
            <details key={s.id} id={s.id} open={i < 2} className="group scroll-mt-28 rounded-xl border border-border bg-card/60 px-5 py-4">
              <summary className="cursor-pointer list-none font-display text-lg font-semibold marker:hidden">
                <span className="mr-2 inline-block text-primary transition-transform group-open:rotate-90">›</span>{s.title}
              </summary>
              <div className="prose prose-sm mt-3 max-w-none text-foreground/85 prose-p:leading-relaxed">{s.body}</div>
            </details>
          ))}
        </div>
      </div>
      <Link href="/" data-testid="link-privacy-back" className="mt-10 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95">Return to the workspace</Link>
    </div>
  );
}

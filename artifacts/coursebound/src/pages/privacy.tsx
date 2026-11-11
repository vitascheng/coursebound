import { Link } from 'wouter';
import { Check, X } from 'lucide-react';
import { THRESHOLD } from '@/lib/offline-data';

const SHARED = ['Concept tags (legacy, this browser): up to four fixed labels, base-case, inductive-hypothesis, inductive-step, proof-structure', 'Full-chat sharing (your account, off by default): the complete text of questions you send after opting in and the AI replies, including anything personal you type'];
const NEVER = ['Your saved personal topics, unless full-chat sharing was on when a turn was sent', 'Messages sent before you opted in to full-chat sharing', 'Your account name or email, attached automatically', 'Anything sent offline or in fallback mode'];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Data boundaries</p>
      <h1 className="font-display text-4xl font-semibold text-primary md:text-5xl">What your instructor can see.</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">CourseBound is a place to be unsure out loud. Your chat is private unless you explicitly turn on full-chat sharing for your account. Separately, fixed concept labels can inform teaching while tag sharing is enabled.</p>

      <div className="mt-10 grid gap-4 md:grid-cols-[1.1fr_1fr]">
        <div className="rounded-xl border border-card-border bg-card p-6">
          <h2 className="font-display text-xl font-semibold">Shared while sharing is enabled</h2>
          <ul className="mt-4 space-y-3 text-sm">{SHARED.map((s) => <li key={s} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--sage))]" />{s}</li>)}</ul>
        </div>
        <div className="rounded-xl border border-card-border bg-secondary/50 p-6">
          <h2 className="font-display text-xl font-semibold">Never included in instructor aggregates</h2>
          <ul className="mt-4 space-y-3 text-sm">{NEVER.map((s) => <li key={s} className="flex gap-2"><X className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{s}</li>)}</ul>
        </div>
      </div>

      <div className="prose prose-slate mt-12 max-w-none prose-headings:font-display prose-headings:text-primary">
        <h2>Your saved topics</h2>
        <p>When you are signed in and online, each Workspace topic and each "Ask about this problem" thread is saved on the server for your account, so you can reopen and continue it later. Only your account can list, open, rename or delete them. A teacher account does not grant access to anyone else's personal topics, and personal history is never posted to Class Q&amp;A. Saving your own history is separate from full-chat sharing: nothing from a saved topic reaches instructors unless full-chat sharing is on, and then only turns sent after you opted in. Deleting a topic removes it from your account and withdraws its currently shared copies; reports instructors already saved or downloaded cannot be recalled. Unsent drafts are never saved and stay in this tab only; this browser remembers just which topic you had open. The tutor follows a topic using recent turns plus a condensed summary of earlier ones, never other topics, and each reply says when earlier context was condensed.</p>
        <h2>Session-only conversations</h2>
        <p>Signed out, offline, or while your account cannot be verified, messages live only in this tab's memory. They are not written to local storage or the application database, and they are not imported into an account later. Reloading or clearing the session erases the tab's copy. In online mode, each question and recent session history are sent through our server to Anthropic Claude via Replit AI Integrations so the guide can follow up, regardless of the concept-sharing setting. The application does not retain those conversations; this does not promise that infrastructure or the AI provider retains no data. Do not submit personal or sensitive information. Offline Demo uses bundled replies and sends no questions to the AI service.</p>
        <h2>Class Q&amp;A is public within the course</h2>
        <p>Class Q&amp;A is separate from your private tutor. Nothing from a private AI conversation is ever shared there automatically. A question or reply is stored on the server only when you explicitly press Send. Once posted, the text you chose, your Andrew ID, your verified role (student or professor) and the posting time are visible to every account signed in to this CourseBound app. Editor collaborators on the project do not get a view of posts through the app. This is not a verified class roster. New student registrations must enter a six-digit code emailed to AndrewID@andrew.cmu.edu, which shows only that the person could read that mailbox at signup. It does not verify enrollment and never grants teacher privileges; public registration always creates a student account. Accounts created before this check remain valid: they are not deleted and are not forced to re-register. Passwords are never shown in posts.</p>
        <p>The optional wording and LaTeX helper sends your draft through our server to the AI service only when you ask for it. It does not solve problems or post anything. Unsent drafts and AI suggestions are kept only in this tab's memory: they are not written to browser storage, the application database or analytics. Offline Demo never loads or posts Class Q&amp;A content. The private tutor policy above is unchanged.</p>
        <h2>Full-chat sharing</h2>
        <p>Full-chat sharing is a separate permission bound to your verified student account. It is off by default, and tag sharing never turns it on. After you confirm, the server stores the complete text of each online question you send and the AI reply, so verified instructors can read it, search it, and use it in AI-assisted reports. Earlier messages are never uploaded, and nothing is uploaded offline or in fallback mode. Your account name and email are not attached automatically, but personal information you type is included. Turning it off withdraws every original conversation your account shared. Reports or files instructors already saved or downloaded cannot be recalled. You can review what you have shared from the workspace.</p>
        <h2>Concept-tag sharing and withdrawal</h2>
        <p>Online concept sharing is on by default when this browser has no saved preference. Only the concept tags shown in the preview enter the instructor aggregate; a new browser sends no tags until they are available. You can turn sharing off at any time. This browser remembers your on or off choice and the tags it last shared successfully, so the setting survives a reload. An existing off choice is not reset. If a saved preference cannot be read, sharing stays off until you choose a setting. Turning sharing off while online deletes this browser's entry from the aggregate. Offline simulation is separate, starts off, and cannot withdraw an existing server contribution: return online to do so. An opaque browser cookie and its stored hash allow deduplication and withdrawal; they are pseudonymous identifiers, not a guarantee of anonymity. The application stores an update time for managing contributions, but does not expose it in instructor aggregates. Clearing cookies can prevent later withdrawal of the old entry.</p>
        <h2>The {THRESHOLD}-contribution threshold</h2>
        <p>An instructor sees a theme only once at least {THRESHOLD} contributions mention it. Below that, neither the theme name nor its count is shown.</p>
        <h2>Demo limitations</h2>
        <ul>
          <li>The textbook was supplied for this demo, not approved by real faculty. Textbook extracts and teaching adaptations credit Clive Newstead and retain CC BY-SA 4.0 licensing. The original induction notes are supplementary demo material. The teaching slides for Classes 1–28 were also user-supplied; Classes 12 and 24 are exam days, not missing lectures. Slide rights remain with the instructors and no reuse licence is claimed. Online questions and retrieved excerpts are sent to the AI service. Signed-in tutor topics are saved for their owner; nothing reaches instructors unless you turned on full-chat sharing.</li>
          <li>Counts combine a simulated cohort baseline with browser-based contributions. They are not verified distinct students.</li>
          <li>The instructor pages require sign-in with a teacher account provisioned by the workspace owner. Signup inside the app always creates a student account; there is no in-app way to request or switch roles. Provisioned teacher accounts must replace their initial password at first sign-in.</li>
          <li>Recitation and quiz requests send the teacher's topic, optional planning information, and relevant course excerpts to the AI service. Do not include student names or private transcripts. Generated materials are teacher-review drafts, not automatically published or saved to the server database. The latest 30 generated reports, 30 recitations and 30 quizzes, plus their exported PDF/Word files, are saved in this site's browser storage. Anyone using this browser profile can open them. They are not account-synced; clearing site data, private browsing, browser storage cleanup, or changing browser/device can remove access. Keep important downloaded copies. Reports built from shared student chats can include quoted student text and are saved in this local history.</li>
          <li>Offline Demo uses prewritten replies, not AI, and its sharing is simulated locally and never sent to a server.</li>
        </ul>
      </div>
      <Link href="/" data-testid="link-privacy-back" className="mt-10 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95">Return to the workspace</Link>
    </div>
  );
}

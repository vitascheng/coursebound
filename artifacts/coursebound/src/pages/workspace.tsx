import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateTutorConversation, useGetTutorConversation, useListTutorExchanges, type TutorConversation,
} from '@workspace/api-client-react';
import { BookOpenCheck, CloudOff, FileQuestion, History, Lock, LogIn, PanelLeft, Pencil, Plus, RefreshCcw, RotateCcw, Trash2, WifiOff } from 'lucide-react';
import { ConceptTagSync } from '@/components/concept-tag-sync';
import { ClassUpdateBanner } from '@/components/class-update-banner';
import { SessionChat } from '@/components/session-chat';
import { SavedTopicChat, TranscriptSkeleton, type PromptMessage } from '@/components/saved-topic-chat';
import { TopicRail, RenameRow, ago } from '@/components/topic-rail';
import { NewTopicNameEditor } from '@/components/new-topic-name-editor';
import { DeleteTopicDialog } from '@/components/delete-topic-dialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useAppState } from '@/lib/app-state';
import { STARTERS } from '@/lib/offline-data';
import { workspacePrompts } from '@/lib/workspace-prompts';
import { useCourse } from '@/hooks/use-course';
import { isUuid, lastTopic, statusOf, titleFrom, topicDrafts, topicKeys, useTutorAccess } from '@/lib/tutor-topics';
import { workspaceConversation } from '@/lib/conversation-identity';
import { problemsHref } from '@/components/textbook-library';
import { NewProblemTopicLink } from '@/components/new-problem-topic-link';
import { isNewProblemId } from '@/lib/course-files';
import { useFullChatSharing } from '@/lib/chat-sharing';

function Prompts({ prompts, onPick, onRefresh, label }: { prompts: string[]; onPick: (p: string) => void; onRefresh?: () => void; label: string }) {
  return (
    <div data-testid="panel-prompts">
      <div className="mb-1.5 flex items-center justify-between gap-3 px-1 text-[11px] font-medium text-muted-foreground">
        <span>{label}</span>
        {onRefresh && <button type="button" data-testid="button-refresh-prompts" onClick={onRefresh} aria-label="Show different prompts"
          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-primary/10 hover:text-primary"><RefreshCcw className="h-3 w-3" />Different ideas</button>}
      </div>
      <div className="flex flex-col gap-1.5">
        {prompts.map((p, i) => (
          <button key={p} type="button" data-testid={`button-starter-${i}`} onClick={() => onPick(p)}
            className="w-full w-full rounded-xl border border-border bg-card px-4 py-2.5 text-left text-sm leading-snug shadow-[0_1px_0_hsl(var(--border))] transition hover:-translate-y-px hover:border-primary/60 hover:bg-secondary/60 active:translate-y-0">{p}</button>
        ))}
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  const { eligible, actor, access, local } = useTutorAccess();
  const { course } = useCourse();
  const { messages } = useAppState();
  const [rotation, setRotation] = useState(() => Math.floor(Math.random() * STARTERS.length));
  const [savedTags, setSavedTags] = useState<string[]>([]);
  const sectionOf = (id: string) => course.materials.find((m) => m.id === id)?.section ?? id;

  const renderPrompts = ({ messages: ms, draft, ask }: { messages: readonly PromptMessage[]; draft: string; ask: (t: string) => void }) => (
    <Prompts prompts={workspacePrompts({ starters: STARTERS, messages: ms, materials: course.materials, draft, rotation })} onPick={ask}
      label={ms.length ? 'Continue from your discussion, or write your own question' : 'Try a starting point, or write your own question'}
      onRefresh={ms.length ? undefined : () => setRotation((r) => r + 2)} />
  );

  const sessionTags = useMemo(() => [...new Set(messages.flatMap((m) => (m.guidance && !m.guidance.safeFailure ? m.guidance.tags : [])))], [messages]);
  const tags = eligible ? savedTags : sessionTags;
  const verifying = !local && access.online && !!access.userId && access.isLoading;

  const notice: ReactNode = local ? (
    <Notice icon={<WifiOff className="h-3.5 w-3.5" />} text="Offline: this session is not saved. Saved topics need Online mode." />
  ) : access.isError ? (
    <Notice icon={<CloudOff className="h-3.5 w-3.5" />} tone="warn" text="Your account could not be verified, so saved topics are hidden. This chat is session-only."
      action={<button type="button" onClick={access.retry} data-testid="button-retry-access" className="font-semibold underline">Retry</button>} />
  ) : access.mustChangePassword ? (
    <Notice icon={<Lock className="h-3.5 w-3.5" />} text="Set your password to unlock saved topics." />
  ) : (
    <Notice icon={<History className="h-3.5 w-3.5" />} text="Session-only. Sign in to keep topics you can return to."
      action={<Link href="/login?returnTo=%2F" data-testid="link-signin-topics" className="inline-flex items-center gap-1 font-semibold text-primary underline"><LogIn className="h-3 w-3" />Sign in</Link>} />
  );

  return (
    <div className="fade-up mx-auto grid max-w-6xl gap-8 lg:grid-cols-[248px_minmax(0,1fr)]">
      <ConceptTagSync tags={tags} />
      {eligible && actor ? (
        <SavedWorkspace key={actor} actor={actor} renderPrompts={renderPrompts} sectionOf={sectionOf} onTags={setSavedTags} courseLabel={`${course.code} ${course.title}`} />
      ) : (
        <>
          <aside className="hidden lg:block lg:sticky lg:top-28 lg:self-start">
            <div data-testid="panel-topics-unavailable" className="rounded-xl border border-dashed border-border bg-card/50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your topics</p>
              {verifying ? (
                <div className="mt-3 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-8 animate-pulse rounded-md bg-secondary" />)}<p className="text-[11px] text-muted-foreground">Verifying your account</p></div>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Saved, reopenable topics are available to a verified online account. Nothing from this session is saved or imported later.</p>
              )}
            </div>
          </aside>
          <section className="min-w-0">
            <Header courseLabel={`${course.code} ${course.title}`} title="Reasoning workspace" />
            <ClassUpdateBanner />
            {verifying ? <div className="mt-4"><TranscriptSkeleton /></div> : (
              <SessionChat sectionOf={sectionOf} notice={notice}
                renderPrompts={({ messages: ms, draft, ask }) => renderPrompts({ messages: ms, draft, ask })} />
            )}
          </section>
        </>
      )}

    </div>
  );
}

function Notice({ icon, text, action, tone }: { icon: ReactNode; text: string; action?: ReactNode; tone?: 'warn' }) {
  return (
    <p data-testid="status-session-only" className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs ${tone === 'warn' ? 'text-destructive' : 'text-muted-foreground'}`}>
      {icon}<span>{text}</span>{action}
    </p>
  );
}

function Header({ courseLabel, title, titleEditor, onTopics, children }: { courseLabel: string; title: ReactNode; titleEditor?: ReactNode; onTopics?: () => void; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {onTopics && <button type="button" onClick={onTopics} aria-label="Show your topics" data-testid="button-open-topics"
          className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-card lg:hidden"><PanelLeft className="h-4 w-4" /></button>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-[11px] text-muted-foreground">{courseLabel}</p>
          {titleEditor ? (
            <><h1 className="sr-only">Edit topic name</h1>{titleEditor}</>
          ) : (
            <h1 className="font-display text-2xl font-semibold leading-tight text-foreground md:text-[2rem]" data-testid="text-topic-title">{title}</h1>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

function SavedWorkspace({ actor, renderPrompts, sectionOf, onTags, courseLabel }: {
  actor: string; courseLabel: string;
  renderPrompts: (a: { messages: readonly PromptMessage[]; draft: string; ask: (t: string) => void }) => ReactNode;
  sectionOf: (id: string) => string; onTags: (t: string[]) => void;
}) {
  const qc = useQueryClient();
  const search = useSearch();
  const [, setLocation] = useLocation();
  const chatParam = new URLSearchParams(search).get('chat');
  const chatId = isUuid(chatParam) ? chatParam : null;
  const badLink = !!chatParam && !chatId;
  // Where the user is now; a late topic creation must not drag them back.
  const viewRef = useRef<string | null>(chatParam);
  viewRef.current = chatParam;
  const viewVersion = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [railOpen, setRailOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const create = useCreateTutorConversation();
  const sharingActive = useFullChatSharing().active;

  const meta = useGetTutorConversation(chatId ?? '', {
    query: { queryKey: topicKeys.topic(actor, chatId ?? ''), enabled: !!chatId, retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0), refetchOnWindowFocus: true },
  });
  const topic = chatId && !meta.isError && meta.data?.id === chatId ? meta.data : null;
  const missing = !!chatId && meta.isError && (statusOf(meta.error) === 404 || statusOf(meta.error) === 403);

  // Shares the cache entry with the transcript; used only for concept-tag preview.
  const lp = { conversationId: chatId ?? '', limit: 25 };
  const ex = useListTutorExchanges(lp, { query: { queryKey: topicKeys.exchanges(actor, lp), enabled: !!topic } });
  const tagKey = (topic && !ex.isError ? ex.data?.exchanges ?? [] : []).flatMap((x) => (x.answer && !x.answer.safeFailure ? x.answer.tags : [])).join('|');
  useEffect(() => { onTags(tagKey ? [...new Set(tagKey.split('|'))] : []); }, [tagKey, onTags]);

  useEffect(() => { if (topic) lastTopic.set(actor, 'workspace', topic.id); }, [topic, actor]);
  const remembered = !chatId ? lastTopic.get(actor, 'workspace') : null;

  useEffect(() => { setRenaming(false); }, [chatParam]);
  const open = (id: string | null) => { viewVersion.current += 1; setRailOpen(false); setRenaming(false); setLocation(id ? `/?chat=${id}` : '/'); };
  const onDeleted = (id: string) => { if (lastTopic.get(actor, 'workspace') === id) lastTopic.set(actor, 'workspace', null); if (id === chatId) open(null); };

  const createWithTitle = async (name: string): Promise<TutorConversation> => {
    const version = viewVersion.current;
    const epoch = workspaceConversation.epoch();
    const t = await create.mutateAsync({ data: { expectedAccountId: actor, kind: 'workspace', title: name } });
    if (epoch !== workspaceConversation.epoch()) return t;
    qc.setQueryData(topicKeys.topic(actor, t.id), t);
    void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] === topicKeys.listPrefix() });
    // Naming an empty topic must not discard a question already drafted on the homepage.
    // A late response must not pull the user away from a newer topic or another account.
    if (mounted.current && viewRef.current === null && version === viewVersion.current) {
      topicDrafts.set(actor, t.id, topicDrafts.get(actor, 'new:workspace:'));
      topicDrafts.set(actor, 'new:workspace:', '');
      setLocation(`/?chat=${t.id}`);
    }
    return t;
  };
  const createTopic = (question: string) => createWithTitle(titleFrom(question));

  const rail = <TopicRail actor={actor} activeId={chatId} onSelect={(id) => open(id)} onNew={() => open(null)} onDeleted={onDeleted} />;

  const title = topic ? topic.title : chatId ? (meta.isLoading ? <span className="inline-block h-7 w-56 animate-pulse rounded bg-secondary align-middle" /> : 'Topic unavailable') : 'New topic';
  const canEditTitle = !!topic || !chatParam;
  const editingVersion = viewVersion.current;
  const finishEditing = () => { if (editingVersion === viewVersion.current) setRenaming(false); };

  return (
    <>
      <aside className="hidden lg:block lg:sticky lg:top-28 lg:h-[calc(100dvh-8rem)] lg:self-start">{rail}</aside>
      <Sheet open={railOpen} onOpenChange={setRailOpen}>
        <SheetContent side="left" className="flex w-[86vw] max-w-xs flex-col bg-sidebar pt-10">
          <SheetTitle className="sr-only">Your topics</SheetTitle>
          {rail}
        </SheetContent>
      </Sheet>

      <section className="min-w-0">
        <Header courseLabel={courseLabel} onTopics={() => setRailOpen(true)}
          title={canEditTitle ? (
            <button type="button" onClick={() => setRenaming(true)} disabled={create.isPending} aria-label="Edit topic name" title="Edit topic name" data-testid="button-edit-topic-title"
              className="group inline-flex max-w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60">
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{title}</span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition group-hover:text-primary" />
            </button>
          ) : title}
          titleEditor={renaming && canEditTitle ? (
            topic ? <ul><RenameRow key={topic.id} topic={topic} actor={actor} heading onDone={finishEditing} /></ul>
              : <NewTopicNameEditor onSave={createWithTitle} onCancel={finishEditing} />
          ) : null}>
          {topic && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span data-testid="status-topic-saved" className="inline-flex items-center gap-1 font-medium text-[hsl(var(--sage))]"><Lock className="h-3 w-3" />Saved to your account</span>
              <span data-testid="text-topic-sharing-scope">{sharingActive ? 'Full-chat sharing is on: turns sent while it is on also reach teachers.' : 'Only turns you explicitly share reach teachers.'}</span>
              <span>{topic.exchangeCount} turn{topic.exchangeCount === 1 ? '' : 's'} · updated {ago(topic.updatedAt)}</span>
              {topic.kind === 'problem' && topic.problemId && (
                isNewProblemId(topic.problemId) ? <NewProblemTopicLink problemId={topic.problemId} chatId={topic.id} /> : (
                <Link href={problemsHref(undefined, undefined, topic.problemId) + `&chat=${topic.id}`} data-testid="link-topic-exercise" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                  <BookOpenCheck className="h-3 w-3" />Exercise {topic.problemId}{topic.solutionRevealed ? ' · solution opened' : ''}
                </Link>)
              )}
              <button type="button" onClick={() => setDeleting(true)} data-testid="button-delete-current" className="inline-flex items-center gap-1 hover:text-destructive"><Trash2 className="h-3 w-3" />Delete</button>
            </div>
          )}
        </Header>
        <ClassUpdateBanner />

        {badLink || missing ? (
          <Unavailable title={badLink ? 'That link is not a topic' : 'This topic is not available'}
            body={badLink ? 'The chat link is malformed.' : 'It may have been deleted, or it belongs to a different account. Topics are only visible to the account that created them.'}
            onNew={() => open(null)} />
        ) : chatId && meta.isError ? (
          <div data-testid="status-topic-error" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
            <p>Could not load this topic. Nothing from it is shown until your account confirms it.</p>
            <button type="button" onClick={() => void meta.refetch()} data-testid="button-retry-topic" className="mt-2 inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
          </div>
        ) : chatId && !topic ? (
          <div className="mt-4"><TranscriptSkeleton /></div>
        ) : (
          <fieldset disabled={!topic && create.isPending} className="mt-2 min-w-0">
            <SavedTopicChat actor={actor} topic={topic} createTopic={createTopic} variant="workspace" sectionOf={sectionOf}
              placeholder={topic ? 'Continue this topic...' : 'Describe where your reasoning stalls...'}
              renderPrompts={renderPrompts}
              problem={topic?.kind === 'problem' && topic.problemId ? { problemId: topic.problemId, solutionRevealed: topic.solutionRevealed } : undefined}
              empty={topic ? (
                <p className="py-6 text-center font-display text-xl text-muted-foreground" data-testid="status-topic-empty">This topic has no turns yet. Ask the first question below.</p>
              ) : (
                <div className="py-4" data-testid="status-new-topic">
                  <h2 className="font-display text-3xl leading-tight md:text-[2.4rem]">What questions do you have today?</h2>
                  <p className="mt-2 max-w-xl text-sm text-muted-foreground">Your first question starts a topic saved to your account. Come back to it any time and the tutor picks up from the same thread.</p>
                  {remembered && <button type="button" onClick={() => open(remembered)} data-testid="button-resume-last" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium transition hover:border-primary hover:text-primary"><History className="h-3 w-3" />Resume your last topic</button>}
                </div>
              )} />
          </fieldset>
        )}
      </section>
      <DeleteTopicDialog topic={topic} actor={actor} open={deleting && !!topic} onOpenChange={setDeleting} onDeleted={onDeleted} />
    </>
  );
}

function Unavailable({ title, body, onNew }: { title: string; body: string; onNew: () => void }) {
  return (
    <div data-testid="status-topic-unavailable" className="mt-6 rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
      <FileQuestion className="mx-auto h-7 w-7 text-muted-foreground" />
      <h2 className="mt-3 font-display text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{body}</p>
      <button type="button" onClick={onNew} data-testid="button-unavailable-new" className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground active:scale-95"><Plus className="h-4 w-4" />Start a new topic</button>
    </div>
  );
}

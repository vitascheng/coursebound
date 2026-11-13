import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, BookOpen, FileText, PlayCircle } from 'lucide-react';
import { supplementaryDocuments, supplementaryDocumentById, supplementaryTopics, supplementaryVideos, supplementaryVideoById, supplementaryNoteGroups, supplementaryNoteGroupById } from '@workspace/course-content';
import { supplementaryHref, supplementaryVideoHref, supplementaryNoteGroupHref } from '@/lib/supplementary-links';
import { Crumbs } from '@/components/textbook-library';
import { SupplementaryVideoPlayer } from '@/components/supplementary-video';
import { SupplementaryReadingPage } from '@/components/supplementary-reading';
import type { SharedMaterial } from '@/lib/course-files';
import { additionalSupplementaryFiles, visibleSupplementaryOriginals } from '@/lib/handout-directory';

export { supplementaryHref } from '@/lib/supplementary-links';

type Note = { id: string; title: string; section: string };

export function SupplementaryLibrary({ notes: allNotes, topicId, documentId, videoId, groupId, page, hidden, sharedMaterials }: { notes: Note[]; topicId?: string; documentId?: string; videoId?: string; groupId?: string; page?: number; hidden?: ReadonlySet<string>; sharedMaterials?: SharedMaterial[] }) {
  // Hidden or replaced built-ins leave the catalogue listing only; explicit document/video/note routes still open.
  const published = new Map(sharedMaterials?.map(material => [material.id, material]));
  const notes = visibleSupplementaryOriginals(allNotes, sharedMaterials, hidden).map(note => ({ ...note, section: published.get(note.id)?.title ?? note.section }));
  const listedDocuments = visibleSupplementaryOriginals(supplementaryDocuments, sharedMaterials, hidden).map(document => ({ ...document, title: published.get(document.id)?.title ?? document.title }));
  const listedVideos = visibleSupplementaryOriginals(supplementaryVideos, sharedMaterials, hidden).map(video => ({ ...video, title: published.get(video.id)?.title ?? video.title }));
  const additionalFiles = additionalSupplementaryFiles(sharedMaterials ?? [], hidden ?? new Set());
  const topic = supplementaryTopics.find(item => item.id === topicId);
  const document = documentId ? supplementaryDocumentById(documentId) : undefined;
  const video = videoId ? supplementaryVideoById(videoId) : undefined;
  const noteGroup = groupId ? supplementaryNoteGroupById(groupId) : undefined;
  if ((documentId && !document) || (topicId && !topic) || (videoId && !video) || (documentId && videoId)
    || (groupId && (!noteGroup || documentId || videoId || (topic && topic.id !== noteGroup.topicId)))) return (
    <div className="rounded-xl border border-dashed border-border bg-card p-6">
      <h1 className="font-display text-2xl text-primary">Supplementary material not found</h1>
      <Link href={supplementaryHref()} className="mt-3 inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />All supplementary materials</Link>
    </div>
  );
  if (document) return <SupplementaryReadingPage key={document.id} document={document} page={page} />;
  if (video) return <SupplementaryVideoPlayer key={video.id} video={video} />;
  if (noteGroup) return <NoteGroupContents group={noteGroup} notes={notes} />;
  const visibleTopics = supplementaryTopics.filter(group =>
    listedDocuments.some(item => item.topicId === group.id) ||
    listedVideos.some(item => item.topicId === group.id) ||
    notes.some(note => group.noteIds.includes(note.id)),
  );
  const topics = topic ? [topic] : visibleTopics;
  return (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary materials', href: topic ? supplementaryHref() : undefined }, ...(topic ? [{ label: topic.title }] : [])]} />
      <h1 className="font-display text-4xl font-semibold text-primary">{topic?.title ?? 'Supplementary materials'}</h1>
      {topic && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{topic.description}</p>}
      <p className="mt-2 font-mono text-xs text-muted-foreground">{topic ? 'Topic collection' : `${visibleTopics.length} topics · ${listedDocuments.length} PDFs · ${listedVideos.length} video · ${notes.length} short notes${additionalFiles.length ? ` · ${additionalFiles.length} instructor files` : ''}`}</p>
      <div className="mt-6 space-y-5">
        {topics.length === 0 && additionalFiles.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">Your instructor has not published any supplementary materials yet.</p>}
        {topics.map(group => {
          const documents = listedDocuments.filter(item => item.topicId === group.id);
          const videos = listedVideos.filter(item => item.topicId === group.id);
          const noteGroups = supplementaryNoteGroups.filter(item => item.topicId === group.id && item.noteIds.some(id => notes.some(note => note.id === id)));
          const groupNotes = notes.filter(note => group.noteIds.includes(note.id) && !noteGroups.some(item => item.noteIds.includes(note.id)));
          return (
            <section key={group.id} data-testid={`section-supplementary-topic-${group.id}`} className="overflow-hidden rounded-xl border border-card-border bg-card">
              <header className="border-b border-border bg-secondary/35 px-5 py-4">
                <Link href={supplementaryHref(group.id)} data-testid={`link-supplementary-topic-${group.id}`} className="inline-flex items-center gap-2 font-display text-xl font-semibold text-primary hover:underline">{group.title}<ArrowRight className="h-4 w-4" /></Link>
                {!topic && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{group.description}</p>}
              </header>
              <ul className="divide-y divide-border">
                {videos.map(item => (
                  <li key={item.id}>
                    <Link href={supplementaryVideoHref(group.id, item.id)} data-testid={`link-supplementary-video-${item.id}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/50">
                      <PlayCircle className="mt-1 h-5 w-5 shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">Video session · 1 h 50 min · Sign in to watch</span>
                        <span className="mt-1 block font-display text-lg font-semibold group-hover:text-primary">{item.title}</span>
                        {published.get(item.id)?.description && published.get(item.id)?.description !== item.description && (
                          <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{published.get(item.id)?.description}</span>
                        )}
                      </span>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
                {documents.map(item => (
                  <li key={item.id}>
                    <Link href={supplementaryHref(group.id, item.id)} data-testid={`link-supplementary-document-${item.id}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/50">
                      <FileText className="mt-1 h-4 w-4 shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">Study notes · {item.contents.length} reading pages · PDF download</span>
                        <span className="mt-1 block font-display text-lg font-semibold group-hover:text-primary">{item.title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">{item.authors} · {item.date}</span>
                        <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{item.description}</span>
                      </span>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
                {noteGroups.map(item => (
                  <li key={item.id}>
                    <Link href={supplementaryNoteGroupHref(group.id, item.id)} data-testid={`link-supplementary-group-${item.id}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/50">
                      <BookOpen className="mt-1 h-5 w-5 shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">Reading collection · {item.noteIds.filter(id => notes.some(note => note.id === id)).length} sections</span>
                        <span className="mt-1 block font-display text-lg font-semibold group-hover:text-primary">{item.title}</span>
                        <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{item.description}</span>
                      </span>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
                {groupNotes.map(note => (
                  <li key={note.id}><Link href={`/materials?s=${note.id}`} data-testid={`button-open-${note.id}`} className="group flex items-center gap-3 px-5 py-4 transition hover:bg-secondary/50">
                    <FileText className="h-4 w-4 shrink-0 text-accent" />
                    <span className="flex-1"><span className="block text-[11px] text-muted-foreground">Note · {note.title}</span><span className="font-display text-lg font-semibold group-hover:text-primary">{note.section}</span></span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </Link></li>
                ))}
              </ul>
              {group.id === 'induction-proofs' && <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">Related application: <Link href={supplementaryHref('combinatorics-games', 'supp-sprague-grundy', 6)} className="text-primary underline">Structural induction in the Sprague–Grundy proof, study page 6</Link>.</p>}
            </section>
          );
        })}
        {!topic && additionalFiles.length > 0 && (
          <section data-testid="section-supplementary-instructor-files" className="overflow-hidden rounded-xl border border-card-border bg-card">
            <header className="border-b border-border bg-secondary/35 px-5 py-4">
              <h2 className="font-display text-xl font-semibold text-primary">Instructor files</h2>
            </header>
            <ul className="divide-y divide-border">
              {additionalFiles.map(material => (
                <li key={material.id}>
                  <Link href={material.href} data-testid={`link-supplementary-file-${material.id}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/50">
                    <FileText className="mt-1 h-5 w-5 shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">{material.kind}{material.versionLabel ? ` · ${material.versionLabel}` : ''}</span>
                      <span className="mt-1 block font-display text-lg font-semibold group-hover:text-primary">{material.title}</span>
                      {material.description && <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{material.description}</span>}
                    </span>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function NoteGroupContents({ group, notes }: { group: (typeof supplementaryNoteGroups)[number]; notes: Note[] }) {
  const topic = supplementaryTopics.find(item => item.id === group.topicId)!;
  const entries = group.noteIds.flatMap(id => notes.filter(note => note.id === id));
  return (
    <section data-testid={`section-supplementary-group-${group.id}`} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary materials', href: supplementaryHref() }, { label: topic.title, href: supplementaryHref(topic.id) }, { label: group.title }]} />
      <Link href={supplementaryHref(topic.id)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />{topic.title}</Link>
      <h1 className="mt-3 font-display text-4xl font-semibold text-primary">{group.title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{group.description}</p>
      <p className="mt-2 font-mono text-xs text-muted-foreground">{entries.length} sections</p>
      <ol className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
        {entries.map(note => <li key={note.id}>
          <Link href={`/materials?s=${note.id}`} data-testid={`button-open-${note.id}`} className="group flex items-center gap-3 px-5 py-5 transition hover:bg-secondary/50">
            <FileText className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 font-display text-xl font-semibold group-hover:text-primary">{note.section}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>)}
      </ol>
    </section>
  );
}

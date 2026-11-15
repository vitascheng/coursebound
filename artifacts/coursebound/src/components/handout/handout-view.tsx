import { Link } from 'wouter';
import type { HandoutDocument, HandoutNode } from '@workspace/api-client-react';
import { ArrowRight, BookOpen, FileText, Library } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';
import { HandoutChatWidget } from '@/components/handout/handout-widget';
import { childrenOf, COLLECTION_LINKS } from '@/lib/handout-tree';
import { activeVersion, resourceCategory, useCourseManifest } from '@/lib/course-files';

/** Published, read-only Handout. Files resolve only through the class manifest's active version. */
export function HandoutView({ doc, publishedAt }: { doc: HandoutDocument; publishedAt: string | null }) {
  const sections = childrenOf(doc.nodes, null);
  return (
    <div data-testid="section-handout" className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <header className="mb-6">
        <h2 data-testid="text-handout-title" className="font-display text-3xl font-semibold text-primary">{doc.title}</h2>
        {doc.description && <p className="mt-1 text-sm text-muted-foreground">{doc.description}</p>}
        {publishedAt && <p className="mt-1 font-mono text-[11px] text-muted-foreground">Updated {new Date(publishedAt).toLocaleString()}</p>}
      </header>
      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card/60 p-8 text-center text-sm text-muted-foreground">Your instructor has not arranged the Handout yet.</p>
      ) : (
        <div className="space-y-8">
          {sections.map((s, i) => (
            <section key={s.id} data-testid={`handout-section-${s.id}`} className="rounded-2xl border border-card-border bg-card shadow-sm">
              <header className="paper-grid border-b border-border px-5 py-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Section {i + 1}</p>
                <h3 className="font-display text-2xl font-semibold text-primary">{s.title}</h3>
                {s.body && <div className="mt-1 text-sm text-muted-foreground"><MathMarkdown source={s.body} compact /></div>}
              </header>
              <div className="space-y-4 p-5"><Children doc={doc} parent={s} /></div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Children({ doc, parent }: { doc: HandoutDocument; parent: HandoutNode }) {
  const kids = childrenOf(doc.nodes, parent.id);
  if (!kids.length) return <p className="text-xs italic text-muted-foreground">Nothing here yet.</p>;
  return <>{kids.map((n) => n.type === 'chapter' ? (
    <div key={n.id} data-testid={`handout-chapter-${n.id}`} className="margin-rule rounded-lg bg-background/60 py-3 pl-5 pr-3">
      <h4 className="font-display text-xl font-semibold">{n.title}</h4>
      {n.body && <div className="text-sm text-muted-foreground"><MathMarkdown source={n.body} compact /></div>}
      <div className="mt-3 space-y-3"><Children doc={doc} parent={n} /></div>
    </div>
  ) : <Leaf key={n.id} node={n} />)}</>;
}

function Leaf({ node }: { node: HandoutNode }) {
  if (node.type === 'text') return <div data-testid={`handout-text-${node.id}`}><p className="mb-1 text-sm font-semibold">{node.title}</p><MathMarkdown source={node.body} compact /></div>;
  if (node.type === 'chatbot') return <HandoutChatWidget node={node} />;
  if (node.type === 'collection' && node.collection) {
    const c = COLLECTION_LINKS[node.collection];
    return <RowLink href={c.href} icon={node.collection === 'original-textbook' ? BookOpen : Library} title={node.title} meta={node.body || c.label} testId={`link-handout-collection-${node.id}`} />;
  }
  if (node.type === 'file') return <FileLeaf node={node} />;
  return null;
}

function FileLeaf({ node }: { node: HandoutNode }) {
  const { manifest } = useCourseManifest();
  const r = manifest?.resources.find((x) => x.id === node.resourceId && !x.deleted);
  const v = r ? activeVersion(r) : undefined;
  if (!r || !v) return <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">{node.title} · not available yet</p>;
  return <RowLink href={r.viewHref || v.viewHref} icon={FileText} title={node.title} meta={node.body || `${resourceCategory(r)}${v.builtin ? '' : ` · Version ${v.number}`}`} testId={`link-handout-file-${node.id}`} />;
}

function RowLink({ href, icon: Icon, title, meta, testId }: { href: string; icon: typeof FileText; title: string; meta: string; testId: string }) {
  return (
    <Link href={href} data-testid={testId} className="group flex items-center gap-3 rounded-xl border border-border bg-background/70 px-4 py-3 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
      <Icon className="h-4 w-4 shrink-0 text-accent" />
      <span className="min-w-0 flex-1"><span className="block truncate font-semibold group-hover:text-primary">{title}</span><span className="block truncate text-xs text-muted-foreground">{meta}</span></span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
    </Link>
  );
}

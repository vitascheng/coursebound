import { useRef, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ExternalLink, PlayCircle } from 'lucide-react';
import { supplementaryTopics, type SupplementaryVideo } from '@workspace/course-content';
import { Crumbs } from '@/components/textbook-library';
import { supplementaryHref } from '@/lib/supplementary-links';

export function SupplementaryVideoPlayer({ video }: { video: SupplementaryVideo }) {
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const topic = supplementaryTopics.find(item => item.id === video.topicId)!;
  const source = import.meta.env.DEV && video.id === 'supp-latex-proofwriting'
    ? `${import.meta.env.BASE_URL}__preview-media/latex-proofwriting.mp4` : undefined;
  return (
    <section data-testid={`section-supplementary-video-${video.id}`}>
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary materials', href: supplementaryHref() }, { label: topic.title, href: supplementaryHref(topic.id) }, { label: video.title }]} />
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent"><PlayCircle className="h-4 w-4" />Supplementary video · 1 h 50 min</p>
      <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-primary">{video.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{video.description}</p>
      <p data-testid="notice-video-preview" className="mt-4 rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">
        <strong>Preview only.</strong> This recording plays from the current workspace and is not included in a published app or offline preparation. Permanent playback requires connected file storage or a hosted video source.
      </p>
      {source ? (
        <>
          <video ref={player} data-testid="video-latex-proofwriting" src={source} controls playsInline preload="metadata"
            aria-label={video.title} onError={() => setFailed(true)} onLoadedMetadata={() => setFailed(false)}
            className="mt-5 aspect-video w-full rounded-xl border border-border bg-black">
            Your browser does not support embedded video. Use the direct video link below.
          </video>
          {failed && <div role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <p>The preview video could not be loaded. The original recording must still be available in this workspace.</p>
            <button type="button" onClick={() => { setFailed(false); player.current?.load(); }} className="mt-2 font-semibold underline">Retry video</button>
          </div>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Press play to start. Use the player controls to seek, change volume or enter fullscreen.</p>
            <a href={source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="h-3.5 w-3.5" />Open video directly</a>
          </div>
        </>
      ) : <p role="status" className="mt-5 rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">This recording is available in the development preview only. A permanent video source has not been configured for this build.</p>}
      <Link href={supplementaryHref(topic.id)} className="mt-6 inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />Back to topic</Link>
    </section>
  );
}

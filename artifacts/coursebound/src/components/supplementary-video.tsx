import { useRef, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ExternalLink, PlayCircle } from 'lucide-react';
import { supplementaryTopics, supplementaryVideoForVersion, type SupplementaryVideo } from '@workspace/course-content';
import { Crumbs } from '@/components/textbook-library';
import { supplementaryHref } from '@/lib/supplementary-links';
import { activeVersion, useCourseManifest } from '@/lib/course-files';
import { useClassroomAccess } from '@/lib/classroom-access';

export function SupplementaryVideoPlayer({ video }: { video: SupplementaryVideo }) {
  const access = useClassroomAccess();
  const shared = useCourseManifest();
  const topic = supplementaryTopics.find(item => item.id === video.topicId)!;
  const resource = shared.resource(video.id);
  const version = resource ? activeVersion(resource) : undefined;
  const available = version && !version.builtin && version.publishedAt && version.contentUrl
    && supplementaryVideoForVersion(video.id, version.contentType);
  const title = available && resource ? resource.title : video.title;
  let playback;
  if (!access.online) playback = <p role="status">Video playback needs an online connection and is not included in offline preparation.</p>;
  else if (access.isLoading) playback = <p role="status">Checking your signed-in account…</p>;
  else if (access.mustChangePassword) playback = <p role="status">Change your temporary password before watching course files. <Link href="/change-password" className="text-primary underline">Change password</Link></p>;
  else if (access.isError) playback = <p role="alert">Your account could not be verified. <button type="button" onClick={access.retry} className="text-primary underline">Retry account check</button></p>;
  else if (!shared.actor) playback = <p role="status">Sign in to watch recordings published by your instructor. <Link href="/login" className="text-primary underline">Sign in</Link></p>;
  else if (shared.isLoading) playback = <p role="status">Loading the published recording…</p>;
  else if (shared.isError) playback = <p role="alert">The published recording could not be checked. <button type="button" onClick={shared.refetch} className="text-primary underline">Retry</button></p>;
  else if (!available || !version?.contentUrl) playback = <p role="status">This recording has not been published to your account, or has been withdrawn. Your instructor must upload and publish it before you can watch.</p>;
  else playback = <VideoPlayback key={`${shared.actor}:${version.id}`} source={version.contentUrl} title={title} retryManifest={shared.refetch} />;
  return (
    <section data-testid={`section-supplementary-video-${video.id}`}>
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary materials', href: supplementaryHref() }, { label: topic.title, href: supplementaryHref(topic.id) }, { label: title }]} />
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent"><PlayCircle className="h-4 w-4" />Supplementary video · 1 h 50 min</p>
      <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-primary">{title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{available && resource ? resource.description : video.description}</p>
      <div data-testid="status-video-publication" className="mt-5 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{playback}</div>
      <Link href={supplementaryHref(topic.id)} className="mt-6 inline-flex items-center gap-1 text-sm text-primary underline"><ArrowLeft className="h-4 w-4" />Back to topic</Link>
    </section>
  );
}

function VideoPlayback({ source, title, retryManifest }: { source: string; title: string; retryManifest: () => void }) {
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  return (
    <>
      <video ref={player} data-testid="video-latex-proofwriting" src={source} controls playsInline preload="metadata"
        aria-label={title} onError={() => setFailed(true)} onLoadedMetadata={() => setFailed(false)}
        className="aspect-video w-full rounded-xl border border-border bg-black">
        Your browser does not support embedded video. Use the direct video link below.
      </video>
      {failed && <div role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
        <p>The recording could not be loaded. Your session may have ended, or the recording may have been withdrawn.</p>
        <button type="button" onClick={() => { retryManifest(); setFailed(false); player.current?.load(); }} className="mt-2 font-semibold underline">Retry video</button>
      </div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Press play to start. Use the player controls to seek, change volume or enter fullscreen.</p>
        <a href={source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="h-3.5 w-3.5" />Open video directly</a>
      </div>
    </>
  );
}

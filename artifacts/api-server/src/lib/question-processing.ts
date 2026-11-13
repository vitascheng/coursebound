import type { Guidance, QuestionInput, TutorContext } from '@workspace/api-zod';
import { fallbackGuidance, liveGuidance } from './guidance';
import { liveProblemGuidance, unavailableProblemGuidance } from './problem-guidance';
import { beginSharedExchange, finishSharedExchange, sharedGuidanceHistory, type CaptureToken } from './shared-chats';
import { claimTutorExchange, finishTutorExchange, type TutorClaim } from './tutor-exchanges';
import { emptyTutorContext, tutorExchangeDto } from './tutor-topics';
import { tutorContext } from './tutor-memory';
import { TutorError } from './tutor-errors';
import { hasCourseProblem } from './course-file-sources';
import { activeTextbook } from './course-file-data';

type Actor = { id: string; role: string; mustChangePassword: boolean } | null;
type Log = { warn(message: string): void };
export async function processTutorQuestion(input: QuestionInput, actor: Actor, log: Log): Promise<Guidance> {
  const savedFields = [input.conversationId, input.conversationAccountId, input.clientRequestId];
  const saved = savedFields.some(v => v !== undefined);
  if (saved && !savedFields.every(v => v !== undefined)) throw new TutorError(400, 'Provide the saved topic, current account and stable request ID together.');
  if (saved && !actor) throw new TutorError(401, 'Sign in to reopen or save a personal topic.');
  if (saved && actor!.mustChangePassword) throw new TutorError(403, 'Change the initial password before using saved topics.');
  if (saved && input.conversationAccountId !== actor!.id) throw new TutorError(409, 'The signed-in account changed. Reload before sending this question.');
  const wantsSharing = input.shareConsentVersion !== undefined;
  let claim: TutorClaim | null = null;
  let problemId = input.problemId, solutionRevealed = input.solutionRevealed === true;
  if (saved) {
    claim = await claimTutorExchange(actor!.id, { conversationId: input.conversationId!, requestId: input.clientRequestId!, question: input.message, problemId,
      solutionRevealed, shareVersion: wantsSharing && actor!.role === 'student' && input.sharingAccountId === actor!.id ? input.shareConsentVersion : undefined });
    if (!claim.token) {
      const [entry] = await tutorExchangeDto([claim.row]);
      if (!entry.answer) throw new TutorError(503, 'The saved reply is unavailable. Reload the topic before retrying.');
      return entry.answer; // Exact replay; no new generation and no retroactive sharing.
    }
    problemId = claim.topic.problemId ?? undefined;
    solutionRevealed = claim.topic.solutionRevealed;
  }
  let capture: CaptureToken | null = null;
  let sharing: Guidance['sharing'];
  if (wantsSharing) {
    try {
      const version = claim ? claim.row.sharedConsentVersion : input.shareConsentVersion!;
      if (actor && actor.role === 'student' && !actor.mustChangePassword && input.sharingAccountId === actor.id && version !== null && version === input.shareConsentVersion) {
        capture = await beginSharedExchange(actor.id, version, claim?.topic.id ?? input.conversationKey!, input.message, problemId,
          claim ? { conversationId: claim.topic.id, exchangeId: claim.row.id } : undefined);
      }
      if (!capture) sharing = { status: 'not_shared', message: 'Teaching-analysis permission is off, changed, or was not authorized when this question was first submitted. This reply was not contributed to teaching analysis.' };
    } catch {
      log.warn('Could not confirm full-chat question capture');
      sharing = { status: 'failed', message: 'Archiving this question could not be confirmed. Check your shared conversations before retrying.' };
    }
  }
  let history = wantsSharing ? [] : input.history;
  let context: TutorContext = emptyTutorContext(!!capture), retrievalHint = '';
  if (claim?.token) {
    const built = await tutorContext(claim.token, capture);
    history = built.history; context = built.info; retrievalHint = built.retrievalHint;
  } else if (capture) {
    try { history = await sharedGuidanceHistory(capture, problemId); }
    catch { log.warn('Shared tutoring context unavailable; no private history substituted'); }
  }
  let result: Guidance;
  try {
    const fileActor = actor && !actor.mustChangePassword ? actor : null;
    if (problemId && !await hasCourseProblem(fileActor, problemId)) {
      result = { ...unavailableProblemGuidance(), content: 'The source exercise is no longer available to this account. Your saved history remains readable. This topic keeps its original source binding and cannot silently switch to another textbook or solution.' };
    } else {
      result = problemId ? await liveProblemGuidance(input.message, history, problemId, solutionRevealed, fileActor) : await liveGuidance(input.message, history, retrievalHint, fileActor, claim?.topic.handoutContext);
    }
  } catch {
    log.warn('Live guidance unavailable; serving labeled reviewed fallback');
    const originalFallbackAllowed = !actor || (!actor.mustChangePassword && (await activeTextbook().catch(() => null))?.builtin === true);
    result = problemId ? { ...unavailableProblemGuidance(), ...(problemId.startsWith('cfex-') ? { content: 'The live tutor is temporarily unavailable. The question and original source remain available; no solution from another edition has been substituted.' } : {}) }
      : !originalFallbackAllowed
        ? { content: 'The live tutor is temporarily unavailable. Open the published source or try again shortly. No explanation from the previous textbook has been substituted.', citations: [], tags: [], safeFailure: true, mode: 'fallback' }
        : fallbackGuidance(input.message, history);
  }
  let savedConfirmed = !claim;
  let savedChat: Guidance['savedChat'];
  if (claim?.token) {
    try { savedConfirmed = await finishTutorExchange(claim.token, result, context); }
    catch { log.warn('Could not confirm personal tutor reply save'); }
    savedChat = {
      conversationId: claim.topic.id, exchangeId: claim.row.id, requestId: claim.row.requestId,
      status: savedConfirmed ? 'saved' : 'unconfirmed', context,
      message: savedConfirmed ? 'Saved in your account. Reopen this topic any time to continue.' : 'Saving this reply could not be confirmed, or this topic changed/deleted. Reload its history before retrying.',
    };
  }
  if (capture) {
    if (!savedConfirmed) sharing = { status: 'partial', conversationId: capture.conversationId, message: 'The question may be shared, but saving this reply was not confirmed. Check your personal and shared history before retrying.' };
    else {
      try {
        const stored = await finishSharedExchange(capture, result);
        sharing = stored
          ? { status: 'shared', conversationId: capture.conversationId, message: 'Saved for AI-assisted teaching analysis. Instructors cannot browse the original chat.' }
          : { status: 'not_shared', message: 'Sharing was withdrawn, or the topic was deleted while the AI was answering. This reply is not shared.' };
      } catch {
        log.warn('Could not confirm instructor-shared reply save');
        sharing = { status: 'partial', conversationId: capture.conversationId, message: 'Your question may be shared, but saving the shared reply could not be confirmed. Review your shared conversations.' };
      }
    }
  }
  // A model is never an authority for storage, identity, ownership or consent.
  const { sharing: _untrustedSharing, savedChat: _untrustedSave, ...answer } = result;
  return { ...answer, ...(sharing ? { sharing } : {}), ...(savedChat ? { savedChat } : {}) };
}

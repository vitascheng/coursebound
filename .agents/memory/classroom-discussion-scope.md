---
name: Classroom discussion and question rewriting
description: Shared student–professor discussion is separate from private AI tutoring, with optional student-controlled rewriting.
---
Students should not see the Instructor navigation entry. They need a separate entry for asking the professor, and instructors need a corresponding entry for seeing and replying to student questions. Questions and professor replies are visible to the class, rather than being private direct messages.

**Why:** The creator explicitly requested a public student–professor conversation so other students can benefit from the same questions and replies.

**How to apply:** Keep this classroom discussion separate from the existing private AI workspace and instructor analytics. Do not automatically publish private tutoring conversations.

The classroom discussion must use real login and server-shared posts, not a browser-only simulation.

**Why:** The creator explicitly chose “真实登录与全班共享” after the distinction from demo role switching and local-only previews was explained.

**How to apply:** Do not substitute fake shared messages or browser-local history when the service is unavailable. Public persistence is limited to explicitly sent classroom posts. Tutoring remains separate; the later, independently confirmed instructor-only full-chat consent does not authorize public posting. See [full-chat sharing intent](full-chat-sharing-intent.md).

Use application-local Andrew ID and password accounts rather than platform-provider sign-in. New student registration must verify a six-digit code sent to the matching Andrew mailbox, then require two matching password entries. Public signup always creates a student.

**Why:** The creator replaced platform login with custom credentials, then explicitly required mailbox verification for registrations from that point onward.

**How to apply:** Preserve existing accounts without forced re-registration. Teachers must be created only after the project owner's explicit request through the assistant, never by public registration or first-visitor promotion. Mailbox access does not prove enrollment or confer teacher privileges. Do not retain passwords or personal account identifiers in project memory.

Owner-provisioned teacher passwords are temporary and must be changed before protected course access.

**Why:** Initial credentials may be shared between accounts during setup and must not become permanent teacher credentials.

**How to apply:** If secure password setup is declined, reserve the teacher identity without a usable password. Never invent a default, revert to platform login, or overwrite an active teacher's changed password during setup. Confirm activation before asking the owner to try logging in. Explain incomplete activation separately from an incorrect password, and distinguish initial-password acceptance from first-login replacement rules.

Do not interpret a cancelled secure-input result as proof that the owner deliberately refused account setup.

**Why:** Secrets editing can be blocked by project permissions even when the person attempted to save the credential, leaving only a cancelled interaction visible to the assistant.

**How to apply:** Describe only what is known: the credential was not saved. When the owner reports a failed attempt, check project permissions and main-project access before repeating the form. CourseBound account roles do not grant Replit workspace permissions.

A failed background sign-in or role check must block access without destroying unsent text for the same account.

**Why:** Periodic checks can fail while a student is typing; treating a temporary failure as a confirmed logout silently loses the draft.

**How to apply:** Keep drafts in account-bound memory while verification is unavailable, pause reads and sends, and clear them on confirmed sign-out or an actual account change. A remembered identity is never proof of permission.

AI assistance in the classroom composer is an optional wording and mathematical-notation rewrite, not an automatic answer or submission. Students must be able to accept, reject, or edit the suggestion before explicitly sending their chosen question.

**Why:** The creator wants students to express difficult-to-type formulas and questions clearly while retaining control of what is shared.

**How to apply:** Preserve the original draft when requesting a rewrite, visibly separate the suggestion from the student's draft, and never treat an AI rewrite request or acceptance as permission to publish.

Instructors may moderate individual public classroom topics by deleting the question and all its replies, with explicit confirmation. Students do not have this moderation permission.

**Why:** The creator specifically requested teacher deletion of a Student Q&A topic. “Topic” here means the class-visible discussion, not anyone's private tutor history.

**How to apply:** Keep server-verified instructor authorization and clear irreversible-deletion confirmation. Cancelling must preserve the question and unsent reply. Moderation must not grant access to or delete another account's private learning conversations.

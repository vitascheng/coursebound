---
name: Andrew mailbox verification and recovery
description: School-mail verification for new student registration and recovery for both account roles.
---
Password recovery sends a six-digit code to the entered Andrew ID followed by `@andrew.cmu.edu`. After verification, the user enters the new password twice and both entries must match.

**Why:** The requester explicitly specified Andrew-mailbox recovery rather than a separately entered email address or platform-provider login.

**How to apply:** Keep the destination domain fixed on the server. A connected system sender sends the messages; recipients do not connect their mailbox or switch to Google login. Do not claim that a code was sent when real email delivery is unavailable.

Password recovery must not create accounts, promote students, or activate reserved teachers that have not been authorized and provisioned.

**Why:** Mailbox possession must not bypass owner-controlled teacher activation.

**How to apply:** Preserve the account's existing role, limit and expire verification attempts, make recovery credentials single-use, and revoke the affected account's old sessions when a reset succeeds.

New student registrations also require the six-digit Andrew-mailbox verification and two matching passwords. Existing accounts remain usable. Password recovery applies to both active students and active instructors.

**Why:** The requester explicitly extended email verification to registration “from now on” and specified recovery for both roles.

**How to apply:** Do not create an account before mailbox verification completes, do not accept recovery proof as registration proof, and do not treat verified mailbox access as enrollment or teacher authorization.

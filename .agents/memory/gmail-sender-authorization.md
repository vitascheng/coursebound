---
name: Gmail sender account changes
description: Changing the system sender requires an authorized account, not a different From header.
---
Changing the Gmail sender requires access to the requested Google account. Verify its Gmail profile and bind sends to that connection; never substitute a From header while continuing to use another account.

**Why:** The requester wants a dedicated system mailbox, rather than whichever personal Gmail connection happens to be selected.

**How to apply:** Preserve existing global connections unless the user explicitly wants them replaced. Add/attach the intended account and verify it before switching both registration and recovery mail together.

A connect proposal for an already-ready Gmail integration does not open an account-switch window; it can simply report that Gmail is already connected.

**Why:** This prevented changing accounts through the chat connection card even though the current credential was healthy.

The current-project **reconnect** card successfully replaced the authorized Google account when the ordinary connect card and manual settings flow did not update the mailbox visible to the app.

**Why:** The new account was confirmed through Gmail's actual profile only after that reconnection.

**How to apply:** For an explicitly requested account replacement, check the supported reauthorization context and use the reconnect card when it reports `canReconnect`. Describe it as changing accounts, not repairing an expired token. Verify the profile afterward before claiming completion; a connected status alone is insufficient.

**How to apply:** Link directly to [Settings → Integrations](https://replit.com/settings/integrations), then inspect the Gmail row's available account-management actions before promising an add-account or switch-account button. The documented personal-account replacement path is to disconnect the old connection and perform a fresh Gmail sign-in with the intended Google account. Explain the temporary registration/recovery email outage and possible effects on other apps before that action. Keep the Replit login unchanged. Do not misdiagnose a healthy but wrong account as an expired credential or claim the sender has changed before authorization is verified.

The integration table can show Gmail as Active without displaying the Google email address, while Connected apps shows a dash. Neither value proves the intended mailbox is authorized or that a project is unbound.

**Why:** A supplied screenshot showed precisely this layout, so instructions to select the mailbox directly from that table were not actionable.

**How to apply:** Use the Gmail profile for identity verification. The visible row overflow menu is beside Active; inspect its actual options rather than guessing. Explain possible effects on other apps before disconnecting a shared personal connection.

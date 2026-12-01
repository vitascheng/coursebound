---
name: Browser tester authority boundaries
description: Reusing a signed-in tester across collaborator permission boundaries is not supported.
---

An existing named browser tester may be unavailable to a different collaborator even when its conversation remains visible. A “different connector authority” response requires starting a fresh tester under the current authority.

**Why:** The platform explicitly rejected cross-authority tester reuse. A past collaborator's authenticated browser must not be treated as interchangeable with the current user's permission.

**How to apply:** Reuse a tester only when the platform permits it. Otherwise create a fresh one and, if authenticated testing is needed, request secure user takeover for normal sign-in. Do not work around the boundary by reading fixture tokens, copying cookies or changing account roles.

---
name: Post-merge setup boundaries and runtime budget
description: Keep routine setup independent of optional media and account activation; budget explicit migrations separately.
---
Routine post-merge setup must be repeatable without optional original media or teacher-activation credentials. Activating accounts and preserving, migrating or publishing media are separate, explicitly owner-authorized operations.

**Why:** A preserved recording can exist in one environment but be absent in a fresh fork or empty storage bucket. Requiring it during every setup blocks unrelated work, and repeating an earlier activation request does not authorize automatic future account activation.

**How to apply:** Keep normal installation, additive schema preparation and credential-free account reservation separate from owner operations. Give an explicit large-media migration enough time for byte transfer and integrity verification rather than sizing it like a dependency install.

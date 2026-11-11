---
name: Noninteractive schema migration safety
description: A Drizzle push can prompt for truncation and still exit successfully without applying changes.
---
Drizzle may propose truncating an existing table when adding a unique constraint to a newly nullable column, even though its existing values are null. In a noninteractive process the prompt can fail while the command still exits with code zero.

**Why:** This behavior was encountered while extending tables that already contained student conversations. Trusting the exit code or forcing the prompt could leave schema changes unapplied or destroy legitimate records.

**How to apply:** Never accept truncation solely to add nullable uniqueness. Use a data-preserving unique index or explicit additive migration, inspect the actual completion output, and confirm required schema objects rather than treating exit status alone as proof.

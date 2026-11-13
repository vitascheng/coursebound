---
name: Upload concurrency test isolation
description: Non-obvious database-lock and fake-clock isolation constraints in upload race tests.
---
Separate PostgreSQL schemas do not isolate advisory locks. Run cleanup-backed regression suites serially unless their lock namespace is explicitly isolated too.

**Why:** Simultaneous synthetic sweeps can correctly return “busy” instead of exercising the intended scenario, producing false failures or leaving a test waiting for a deletion that never started.

**How to apply:** Keep cross-file cleanup tests serial while retaining deliberately concurrent workers inside each race test.

Connection-pool eviction must not share accelerated clocks that reset between lease tests.

**Why:** An idle-connection timer handle can outlive a fake-clock reset and interfere with a later test's timers; an individual test may pass while the same test hangs after another accelerated test.

**How to apply:** Disable idle eviction in the isolated test process before opening pooled connections, and always close the pool on teardown. Leave production pool behavior unchanged.

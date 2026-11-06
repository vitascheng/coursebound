---
name: Preview JSX instrumentation
description: A dev-only JSX instrumentation limitation that TypeScript checks do not catch.
---
Avoid explicit type arguments directly on JSX opening tags when the preview instrumentation is active. Specialize a generic component in a TypeScript variable first and use the resulting plain component name in JSX.

**Why:** The dev metadata injector placed its attributes between a component's name and its type arguments, producing invalid JSX. TypeScript passed on the original source, while the preview's subsequent Babel transform failed. Simply removing type arguments also lost the required callback type inference.

**How to apply:** For generic UI controls, use typed component aliases outside JSX instead of disabling preview instrumentation or weakening types. Verify the transformed module through the running preview, not only tsc.

---
name: OpenAPI detail parameter generation
description: A path-plus-query naming collision in the workspace's Orval client and Zod generation.
---
In this workspace's Orval client/Zod setup, adding query pagination to an operation that already has an ID path parameter produced duplicate generated `<Operation>Params` symbols across query types and path validators.

**Why:** Generation appeared to succeed, but the generated package exports failed the library typecheck. This is a generator naming interaction, not an API-server implementation error.

**How to apply:** Check generated-library typechecking when mixing path and query parameters. Prefer path-only full detail responses where appropriate; if pagination is required, resolve the generated naming conflict explicitly rather than editing generated output.

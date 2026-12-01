---
name: Component render tests
description: Distinguishing Node test-runner limitations from failures in the Vite application.
---
Keep JSX and stylesheet adaptations for server-rendered component tests inside the test environment. Do not add unnecessary React imports or move production CSS merely to satisfy the Node runner.

**Why:** Browser-oriented components render correctly through Vite but can fail in Node before any assertions run: preserved JSX expects a missing React variable, and imported KaTeX styles are not JavaScript. Neither failure proves the application is broken.

**How to apply:** Use automatic JSX for component tests and a test-only stylesheet adapter when rendering components that import CSS. When combining Node preload hooks and tsx, configure tsx through its environment setting rather than allowing tsx-specific flags to reach Node.

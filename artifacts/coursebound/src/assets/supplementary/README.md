# Original supplementary PDFs

Keep the two small, owner-supplied original PDFs here, not in `attached_assets`.
The upload directory is globally Git-ignored and is not a durable build input.
Never create substitute PDFs from the AI-organized study notes.

To restore the originals from a directory containing the uploaded files:

```sh
pnpm --filter @workspace/scripts run restore:supplementary -- /path/to/uploads
```

The restoration command checks both PDFs against the SHA-256 provenance already
recorded in `lib/course-content/src/supplementary-readings.json` before copying
either file. Re-uploaded filenames may differ; matching is based on the exact
file bytes and restored files receive their original filenames. Run
`pnpm --filter @workspace/scripts run test:supplementary` to verify source
integrity, and include the restored files in the code change so future builds
and restarts retain them.

When a source is absent, the native reading remains accessible and its footer
explicitly reports that the original is unavailable. It must not offer a broken
download link or silently substitute the study notes.

/** Ordinary uploads keep their existing limits. The accepted long recording is a targeted exception. */
export function courseFileUploadLimit(contentType: string, resourceId?: string): number {
  if (resourceId === 'supp-latex-proofwriting' && contentType === 'video/mp4') return 2147483648;
  const limits: Record<string, number> = {
    'application/pdf': 52428800,
    'video/mp4': 524288000,
    'video/webm': 524288000,
    'image/png': 20971520,
    'image/jpeg': 20971520,
    'text/plain': 2097152,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 26214400,
  };
  return limits[contentType] ?? 0;
}

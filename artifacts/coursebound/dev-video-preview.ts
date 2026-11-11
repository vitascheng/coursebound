import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Dev-only, exact-file mapping. Let Vite's file server handle HEAD and byte
 * ranges without importing/copying this 1.1 GB recording into a build.
 */
export function previewVideoPlugin(basePath: string): Plugin {
  const route = `${basePath}__preview-media/latex-proofwriting.mp4`;
  const file = path.resolve(import.meta.dirname, '../../attached_assets/Latex_Proofwriting_Session_1794084969676.mp4');
  return {
    name: 'coursebound-preview-video',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== route) return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.setHeader('Allow', 'GET, HEAD');
          res.end();
          return;
        }
        req.url = `${basePath}@fs${file}`;
        next();
      });
    },
  };
}

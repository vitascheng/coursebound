import { registerHooks } from 'node:module';

// Server-rendered component tests inspect HTML, not stylesheet contents.
// Production continues to load these styles through Vite.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return nextLoad(url, context);
  },
});

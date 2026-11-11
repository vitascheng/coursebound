import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../artifacts/coursebound/public/sw.js', import.meta.url), 'utf8');
const origin = 'https://coursebound.example';
const urlOf = (request) => typeof request === 'string' ? request : request.url;

function setup(network = async () => { throw new Error('Offline'); }) {
  const handlers = new Map();
  const stores = new Map();
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async put(request, response) { entries.set(urlOf(request), response.clone()); },
        async match(request, options = {}) {
          const key = urlOf(request);
          const entry = options.ignoreSearch
            ? [...entries].find(([url]) => url.split('?')[0] === key.split('?')[0])?.[1]
            : entries.get(key);
          return entry?.clone();
        },
      };
    },
    async match(request, options) {
      for (const name of stores.keys()) {
        const result = await (await caches.open(name)).match(request, options);
        if (result) return result;
      }
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  runInNewContext(source, {
    URL, Response, caches, fetch: network,
    self: {
      registration: { scope: `${origin}/` },
      location: { origin },
      clients: { claim: async () => {} },
      skipWaiting() {},
      addEventListener: (name, callback) => handlers.set(name, callback),
    },
  });
  async function dispatch(name, props = {}) {
    let response;
    const pending = [];
    handlers.get(name)({
      ...props,
      waitUntil: (promise) => pending.push(promise),
      respondWith: (promise) => { response = promise; },
    });
    const result = await response;
    await Promise.all(pending);
    return result;
  }
  const currentCache = () => caches.open('coursebound-textbook-v3');
  const request = (path, mode = 'cors') => ({ url: `${origin}${path}`, method: 'GET', mode });
  return { caches, dispatch, currentCache, request };
}

test('offline reload serves the exact cached dependency version', async () => {
  const env = setup();
  const req = env.request('/node_modules/.vite/deps/react.js?v=current');
  await (await env.currentCache()).put(req, new Response('current React'));
  const result = await env.dispatch('fetch', { request: req });
  assert.equal(await result.text(), 'current React');
});

test('never substitutes a different dependency or hot-update version', async () => {
  const env = setup();
  const cache = await env.currentCache();
  for (const path of ['/node_modules/.vite/deps/react.js?v=', '/src/App.tsx?t=']) {
    await cache.put(env.request(`${path}old`), new Response('old runtime'));
    const result = await env.dispatch('fetch', { request: env.request(`${path}new`) });
    assert.equal(result.status, 503);
    assert.doesNotMatch(await result.text(), /old runtime/);
  }
});

test('network responses are cached with their complete versioned URL', async () => {
  const env = setup(async () => new Response('new runtime'));
  const req = env.request('/node_modules/.vite/deps/react.js?v=new');
  const result = await env.dispatch('fetch', { request: req });
  assert.equal(await result.text(), 'new runtime');
  const cache = await env.currentCache();
  assert.equal(await (await cache.match(req)).text(), 'new runtime');
  assert.equal(await cache.match(env.request('/node_modules/.vite/deps/react.js?v=old')), undefined);
});

test('offline navigation falls back to the shell in the current generation only', async () => {
  const env = setup();
  await (await env.caches.open('coursebound-textbook-v2')).put(`${origin}/`, new Response('old shell'));
  const req = env.request('/materials?s=tb-p160', 'navigate');
  assert.equal((await env.dispatch('fetch', { request: req })).status, 503);
  await (await env.currentCache()).put(`${origin}/`, new Response('current shell'));
  assert.equal(await (await env.dispatch('fetch', { request: req })).text(), 'current shell');
});

test('a failed navigation response does not replace the usable cached shell', async () => {
  const env = setup(async () => new Response('Unavailable', { status: 503 }));
  const cache = await env.currentCache();
  await cache.put(`${origin}/`, new Response('usable shell'));
  await env.dispatch('fetch', { request: env.request('/', 'navigate') });
  assert.equal(await (await cache.match(`${origin}/`)).text(), 'usable shell');
});

test('opening a supplementary PDF never overwrites the cached HTML shell', async () => {
  const env = setup(async () => new Response('%PDF-original', { headers: { 'Content-Type': 'application/pdf' } }));
  const cache = await env.currentCache();
  await cache.put(`${origin}/`, new Response('usable shell'));
  const request = env.request('/assets/supplementary-version.pdf', 'navigate');
  const response = await env.dispatch('fetch', { request });
  assert.equal(await response.text(), '%PDF-original');
  assert.equal(await (await cache.match(`${origin}/`)).text(), 'usable shell');
  assert.equal(await (await cache.match(request)).text(), '%PDF-original');
});

test('an uncached PDF never receives application HTML while offline', async () => {
  const env = setup();
  await (await env.currentCache()).put(`${origin}/`, new Response('usable shell'));
  const response = await env.dispatch('fetch', { request: env.request('/assets/missing.pdf', 'navigate') });
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /usable shell/);
});

test('partial PDF responses are not put into the full-file cache', async () => {
  const env = setup(async () => new Response('partial bytes', { status: 206 }));
  const request = env.request('/assets/document.pdf');
  assert.equal((await env.dispatch('fetch', { request })).status, 206);
  assert.equal(await (await env.currentCache()).match(request), undefined);
});

test('video playback and direct video navigation bypass offline and HTML caching', async () => {
  let networkCalls = 0;
  const env = setup(async () => { networkCalls++; return new Response('video'); });
  const cache = await env.currentCache();
  await cache.put(`${origin}/`, new Response('usable shell'));
  for (const mode of ['cors', 'navigate']) {
    assert.equal(await env.dispatch('fetch', { request: env.request('/__preview-media/latex-proofwriting.mp4', mode) }), undefined);
  }
  assert.equal(networkCalls, 0);
  assert.equal(await (await cache.match(`${origin}/`)).text(), 'usable shell');
});

test('offline preparation skips large media URLs instead of downloading the recording', async () => {
  const fetched = [];
  const env = setup(async (url) => { fetched.push(url); return new Response('shell'); });
  const messages = [];
  await env.dispatch('message', {
    data: { type: 'PRECACHE', urls: [`${origin}/`, `${origin}/__preview-media/latex-proofwriting.mp4`] },
    source: { postMessage: (message) => messages.push(message) },
  });
  assert.deepEqual(fetched, [`${origin}/`]);
  assert.equal(messages[0].ok, 1);
  assert.equal(messages[0].total, 1);
});

test('activation clears older CourseBound caches without touching other apps', async () => {
  const env = setup();
  await env.caches.open('coursebound-textbook-v2');
  await env.currentCache();
  await env.caches.open('another-app');
  await env.dispatch('activate');
  assert.deepEqual(await env.caches.keys(), ['coursebound-textbook-v3', 'another-app']);
});

test('offline preparation still caches each exact URL and reports completion', async () => {
  const env = setup(async () => new Response('prepared resource'));
  const messages = [];
  const urls = [`${origin}/`, `${origin}/node_modules/.vite/deps/react.js?v=current`];
  await env.dispatch('message', {
    data: { type: 'PRECACHE', urls },
    source: { postMessage: (message) => messages.push(message) },
  });
  assert.equal(messages[0].type, 'PRECACHE_DONE');
  assert.equal(messages[0].ok, 2);
  assert.equal(messages[0].total, 2);
  assert.ok(await (await env.currentCache()).match(urls[1]));
});

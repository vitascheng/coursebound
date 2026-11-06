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

import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './route.mjs';

const host = 'https://gomoku2d-test.byebyebryan.com';
function visit(country, path = '/', options = {}, mode = 'geo') {
  const request = new Request(host + path, options);
  Object.defineProperty(request, 'cf', { value: { country } });
  return worker.fetch(request, { MODE: mode });
}

test('region selection is internal, ignores spoofed input and supports a Pages rollback', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push([url.href, init]);
    return new Response('asset', { headers: { 'Content-Type': 'text/plain', 'Set-Cookie': 'unused=1' } });
  });
  for (const [country, mode, route] of [
    ['CN', 'geo', 'hong-kong'], ['US', 'geo', 'pages'], [undefined, 'geo', 'pages'],
    ['HK', 'geo', 'pages'], ['CN', 'pages', 'pages'], ['CN', 'other', 'pages'],
  ]) {
    const r = await visit(country, '/assets/file.js?origin=attacker.invalid', {
      headers: { cookie: 'a=b', authorization: 'redacted', 'cf-ipcountry': 'CN' },
    }, mode);
    assert.equal(await r.text(), 'asset');
    assert.equal(r.headers.get('x-preview-origin'), route);
    assert.equal(r.headers.has('set-cookie'), false);
    const [url, args] = requests.at(-1);
    assert.equal(url, 'https://gomoku2d' + (route === 'pages' ? '' : '-hk') + '.byebyebryan.com/assets/file.js');
    assert.deepEqual([...args.headers.keys()], ['dnt']);
    assert.equal(args.redirect, 'manual');
    assert.match(r.headers.get('x-robots-tag'), /noindex/);
  }
});

test('preview never forwards writes, arbitrary hosts, hidden files or an external redirect', async t => {
  const f = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://other.invalid/'));
  assert.equal((await visit('CN', '/', { method: 'POST' })).status, 405);
  for (const p of ['/CNAME', '/.git/HEAD', '//other.invalid/file', '/%2fother.invalid']) {
    assert.equal((await visit('CN', p)).status, 404);
  }
  assert.equal((await worker.fetch(new Request('https://yupu.byebyebryan.com/'), {})).status, 404);
  assert.match(await (await visit('CN', '/robots.txt')).text(), /Disallow: \//);
  assert.equal(f.mock.callCount(), 0);
  const redirect = await visit('US', '/guide?lang=zh');
  assert.equal(redirect.status, 502);
  assert.equal(redirect.headers.has('location'), false);
  assert.equal((await visit('CN')).status, 502);
  assert.equal(f.mock.callCount(), 2);
});

test('only a matching directory redirect keeps the query and the preview hostname', async t => {
  t.mock.method(globalThis, 'fetch', async url =>
    new Response(null, { status: 301, headers: {
      Location: url.hostname.includes('-hk.') ? '/guide/' : url.href + '/',
    } }));
  for (const country of ['US', 'CN']) {
    const r = await visit(country, '/guide?lang=zh');
    assert.equal(r.status, 308);
    assert.equal(r.headers.get('location'), host + '/guide/?lang=zh');
  }
  assert.equal((await visit('CN', '/another-path')).status, 502);
});

test('a request without a mode uses Pages, and a missing region never selects Hong Kong', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('ok'));
  const req = new Request(host + '/');
  Object.defineProperty(req, 'cf', { value: { country: 'CN' } });
  const response = await worker.fetch(req, {});
  assert.equal(response.headers.get('x-preview-origin'), 'pages');
  const noLocation = await worker.fetch(new Request(host + '/'), { MODE: 'geo' });
  assert.equal(noLocation.headers.get('x-preview-origin'), 'pages');
});

test('only transport failures and server errors in Hong Kong fall back to Pages', async t => {
  let failure = 'timeout';
  const f = t.mock.method(globalThis, 'fetch', async url => {
    if (!url.hostname.includes('-hk.')) return new Response('restored');
    if (failure === 'timeout') throw new Error('timeout');
    return new Response('error', { status: failure });
  });
  for (const err of ['timeout', 502, 503]) {
    failure = err;
    const res = await visit('CN');
    assert.equal(await res.text(), 'restored');
    assert.equal(res.headers.get('x-preview-route'), 'fallback');
    assert.equal(res.headers.get('x-preview-origin'), 'pages');
  }
  failure = 404;
  assert.equal((await visit('CN')).status, 404);
  assert.equal(f.mock.callCount(), 7);
});

test('streams partial downloads on the book host', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.href, 'https://yupu-hk.byebyebryan.com/yupu.pdf');
    assert.equal(init.headers.get('range'), 'bytes=1-2');
    return new Response('ab', { status: 206, headers: { 'Content-Range': 'bytes 1-2/8' } });
  });
  const r = new Request('https://yupu-test.byebyebryan.com/yupu.pdf', { headers: { Range: 'bytes=1-2' } });
  Object.defineProperty(r, 'cf', { value: { country: 'CN' } });
  const response = await worker.fetch(r, { MODE: 'geo' });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 1-2/8');
  assert.equal(await response.text(), 'ab');
});


test('an attached build serves both roots without touching either live hostname', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => { throw new Error('no origin'); });
  const routes = [];
  const ASSETS = { async fetch(req) {
    const u = new URL(req.url);
    assert.equal(u.search, '');
    assert.equal(req.headers.has('cookie'), false);
    routes.push([u.pathname, req.method]);
    if (!u.pathname.endsWith('.html')) return new Response(null, { status: 404 });
    return new Response(req.method === 'HEAD' ? null : 'asset', { status: 200 });
  } };
  const req = new Request(host + '/guide/?lang=zh', { headers: { cookie: 'session=untrusted' } });
  Object.defineProperty(req, 'cf', { value: { country: 'CN' } });
  const r = await worker.fetch(req, { ASSETS, MODE: 'edge' });
  assert.equal(await r.text(), 'asset');
  assert.equal(r.headers.get('x-preview-origin'), 'edge');
  assert.equal((await worker.fetch(req, { MODE: 'edge' })).status, 503);
  const book = new Request('https://yupu-test.byebyebryan.com/');
  await worker.fetch(book, { ASSETS, MODE: 'geo' });
  assert.deepEqual(routes, [['/gomoku2d/guide/index.html', 'GET'], ['/yupu/index.html', 'GET']]);
  const slash = await worker.fetch(new Request(host + '/guide?lang=zh'), { ASSETS, MODE: 'edge' });
  assert.equal(slash.status, 308);
  assert.equal(slash.headers.get('location'), host + '/guide/?lang=zh');
  assert.equal(upstream.mock.callCount(), 0);
  const fallback = await worker.fetch(req, { ASSETS, MODE: 'geo' });
  assert.equal(fallback.headers.get('x-preview-origin'), 'edge');
  assert.equal(fallback.headers.get('x-preview-route'), 'fallback');
  assert.equal(upstream.mock.callCount(), 1);
  assert.equal(upstream.mock.calls[0].arguments[0].hostname, 'gomoku2d-hk.byebyebryan.com');
});


test('ranged edge reads stream across chunks and honor If-Range', async () => {
  const ASSETS = { async fetch() {
    const source = new ReadableStream({
      start(c) {
        for (const text of ['012', '3456', '789']) c.enqueue(new TextEncoder().encode(text));
        c.close();
      },
    });
    return new Response(source, { headers: { 'Content-Length': '10', ETag: '"v1"' } });
  } };
  for (const [range, expected, status, contentRange, validator] of [
    ['bytes=2-7', '234567', 206, 'bytes 2-7/10', '"v1"'],
    ['bytes=-3', '789', 206, 'bytes 7-9/10'],
    ['bytes=3-', '3456789', 206, 'bytes 3-9/10'],
    ['bytes=8-99', '89', 206, 'bytes 8-9/10'],
    ['bytes=12-', '', 416, 'bytes */10'],
    ['bytes=-0', '', 416, 'bytes */10'],
    ['bytes=0-0', '0123456789', 200, null, '"other"'],
    ['bytes=0-0,3-4', '0123456789', 200, null],
  ]) {
    const headers = new Headers({ Range: range });
    if (validator) headers.set('If-Range', validator);
    const req = new Request('https://yupu-test.byebyebryan.com/yupu.pdf', { headers });
    const r = await worker.fetch(req, { MODE: 'edge', ASSETS });
    assert.equal(r.status, status);
    assert.equal(r.headers.get('content-range'), contentRange);
    assert.equal(await r.text(), expected);
  }
});

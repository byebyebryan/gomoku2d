// Fixed public origins only. These names deliberately exclude both live hosts.
const sites = new Map([
  ['gomoku2d-test.byebyebryan.com', 'gomoku2d'],
  ['yupu-test.byebyebryan.com', 'yupu'],
]);

const policy = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-cache',
  'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

function simple(status, extra = {}) {
  return new Response(null, { status, headers: { ...policy, ...extra } });
}

function origin(site, region) {
  return 'https://' + site + (region === 'hong-kong' ? '-hk' : '') + '.byebyebryan.com';
}

// The deployment build fills this table from the verified asset manifest.
// Workers can set Content-Length on the wire without exposing it to JavaScript.
const bundleLengths = {};

// The asset binding can return the full file even for a single byte range.
// Bound work to the stream and stop reading as soon as the requested span ends.
async function byteRange(request, file) {
  const h = new Headers(file.headers);
  if (file.status !== 200 || request.method !== 'GET' || !file.body ||
      (h.has('content-encoding') && h.get('content-encoding') !== 'identity')) return file;
  const hash = /^"([0-9a-f]{32})"$/.exec(h.get('etag') ?? '')?.[1];
  const size = h.has('content-length') ? Number(h.get('content-length')) : bundleLengths[hash];
  const m = /^bytes=(\d{0,15})-(\d{0,15})$/i.exec(request.headers.get('range') ?? '');
  const validator = request.headers.get('if-range');
  if (!Number.isSafeInteger(size) || !m || (!m[1] && !m[2]) ||
      (validator && (validator.startsWith('W/') ||
        (validator !== h.get('etag') && validator !== h.get('last-modified'))))) return file;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  h.set('Accept-Ranges', 'bytes');
  h.delete('Content-Length');
  if (start >= size || start > end) {
    await file.body.cancel();
    h.set('Content-Range', 'bytes */' + size);
    return new Response(null, { status: 416, headers: h });
  }

  h.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  const reader = file.body.getReader();
  let offset = 0;
  const stream = new ReadableStream({
    async pull(controller) {
      while (offset <= end) {
        const { done, value } = await reader.read();
        if (done) throw new Error('Truncated static file');
        const left = Math.max(0, start - offset);
        const right = Math.min(value.byteLength, end + 1 - offset);
        offset += value.byteLength;
        if (left < right) {
          controller.enqueue(value.subarray(left, right));
          if (offset > end) {
            controller.close();
            await reader.cancel();
          }
          return;
        }
      }
    },
    cancel: reason => reader.cancel(reason),
  });
  return new Response(stream, { status: 206, headers: h });
}

async function fromBundle(request, site, path, assets, headers) {
  // Every asset belongs to exactly one prefix. The two sites both use /assets.
  const read = (name, method = request.method) => {
    const url = new URL(request.url);
    url.pathname = '/' + site + name;
    url.search = '';
    return assets.fetch(new Request(url, { method, headers, redirect: 'manual' }));
  };
  if (headers.has('range')) headers.set('Accept-Encoding', 'identity');
  const result = await read(path.endsWith('/') ? path + 'index.html' : path);
  if (result.status !== 404) return headers.has('range') ? byteRange(request, result) : result;
  if (!path.endsWith('/') && !path.split('/').at(-1).includes('.')) {
    const directory = await read(path + '/index.html', 'HEAD');
    if (directory.ok || directory.status === 304) {
      await result.body?.cancel();
      return new Response(null, { status: 308, headers: { Location: path + '/' } });
    }
  }
  if (site !== 'gomoku2d') return result;
  await result.body?.cancel();
  const page = await read('/404.html');
  return new Response(page.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function upstream(request, site, path, region, env) {
  const headers = new Headers({ DNT: '1' });
  for (const name of ['range', 'if-range', 'if-none-match', 'if-modified-since']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  if (region === 'edge') return fromBundle(request, site, path, env.ASSETS, headers);
  const target = new URL(origin(site, region));
  target.pathname = path;
  return fetch(target, {
    method: request.method,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const site = sites.get(url.hostname);
    const path = url.pathname;
    if (!site || url.port) return simple(404);
    if (!['GET', 'HEAD'].includes(request.method)) return simple(405, { Allow: 'GET, HEAD' });
    if (url.protocol !== 'https:') {
      url.protocol = 'https:';
      return simple(308, { Location: url.href });
    }
    if (path === '/robots.txt') {
      return new Response(request.method === 'HEAD' ? null : 'User-agent: *\nDisallow: /\n', {
        headers: { ...policy, 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    if (!/^\/[a-zA-Z0-9_@./-]{0,249}$/.test(path) || path.includes('//') ||
        path.includes('/.') || path.toLowerCase() === '/cname') return simple(404);

    // Use provider location only. A missing or unknown country takes the default path.
    const selectHK = env.MODE === 'geo' && request.cf?.country === 'CN';
    // Attach the verified bundle to make the test independent of either production host.
    if (env.MODE === 'edge' && !env.ASSETS) return simple(503);
    const alternate = env.ASSETS && env.MODE !== 'pages' ? 'edge' : 'pages';
    let source = selectHK ? 'hong-kong' : alternate;
    let result;
    try {
      result = await upstream(request, site, path, source, env);
    } catch {
      if (!selectHK) return simple(502);
    }
    const fallback = selectHK && (!result || result.status >= 500);
    if (fallback) {
      try {
        await result?.body?.cancel();
        source = alternate;
        result = await upstream(request, site, path, source, env);
      } catch {
        return simple(502);
      }
    }
    const headers = new Headers(policy);
    headers.set('X-Preview-Origin', source);
    headers.set('X-Preview-Route', fallback ? 'fallback' : selectHK ? 'cn' : 'default');

    // Only canonicalize a same-directory slash. Never forward an upstream Location.
    if ([301, 302, 303, 307, 308].includes(result.status)) {
      await result.body?.cancel();
      const location = result.headers.get('Location');
      const slash = path + '/';
      if (!path.endsWith('/') && (location === slash || (source !== 'edge' && location === origin(site, source) + slash))) {
        url.pathname += '/';
        headers.set('Location', url.href);
        return new Response(null, { status: 308, headers });
      }
      return simple(502);
    }
    for (const name of ['content-type', 'content-encoding', 'content-language', 'content-range',
                        'accept-ranges', 'etag', 'last-modified', 'content-disposition', 'vary']) {
      if (result.headers.has(name)) headers.set(name, result.headers.get(name));
    }
    const empty = request.method === 'HEAD' || [204, 205, 304].includes(result.status);
    return new Response(empty ? null : result.body, { status: result.status, headers });
  },
};

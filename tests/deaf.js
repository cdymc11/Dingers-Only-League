// Test helper, added to a page before it loads. `goDeaf()` copies what an iPhone does when it puts the app to sleep:
// the live connection stays open but nothing ever arrives on it again. New connections work normally.
(() => {
  const real = window.fetch, dead = new Set(), seen = new Set();
  window.goDeaf = () => { seen.forEach((s) => dead.add(s)); return seen.size; };
  window.fetch = async (req, opts) => {
    const url = String(req.url || req), sid = /\/Listen\/channel/.test(url) && /[?&]SID=([^&]+)/.exec(url)?.[1];
    if (!sid || !/RID=rpc/.test(url)) return real(req, opts);
    seen.add(sid);
    if (dead.has(sid)) return new Promise(() => {});
    const r = await real(req, opts), from = r.body.getReader();
    const body = new ReadableStream({ async pull(c) { const { done, value } = await from.read(); if (dead.has(sid)) return new Promise(() => {}); if (done) c.close(); else c.enqueue(value); } });
    return new Response(body, { status: r.status, headers: r.headers });
  };
})();

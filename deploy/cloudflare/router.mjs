const routes = new Map([
  ["/api/v1/providers", "providers"],
  ["/api/v1/knowledge/records", "records"],
  ["/api/v1/knowledge/status", "status"],
  ["/api/v1/external-services/transportation", "transport"],
]);

function reply(status, body, headers) {
  const h = new Headers(headers);
  h.set("Cache-Control", "no-store");
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Robots-Tag", "noindex, nofollow");
  h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  h.set("Referrer-Policy", "no-referrer");
  return new Response(body, {status,headers:h});
}

function fail(status,code,message) {
  return reply(status,JSON.stringify({success:false,error:{code,message}}));
}

export function publicRouter(handlers) {
  return async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (/^\/demo(?:\/|$)/.test(path) && !/^\/demo\/api(?:\/|$)/.test(path))
      return Response.redirect(url.origin + "/", 302);
    const name = routes.get(path) ??
      (/^\/api\/v1\/providers\/[^/]+\/?$/.test(path) ? "detail" : null);
    if (!name) return fail(404,"NOT_FOUND","此 API 尚未提供。");
    if (request.method !== "GET") return fail(405,"INVALID_REQUEST","僅支援 GET。");
    try {
      // Do not accept client-supplied Netlify or forwarded headers.
      const result = await handlers[name]({
        httpMethod: "GET", path, rawUrl: request.url,
        queryStringParameters: Object.fromEntries(url.searchParams),
        headers: {"x-nf-client-connection-ip": request.headers.get("cf-connecting-ip") ?? undefined},
      });
      return reply(result.statusCode,result.body,result.headers);
    } catch {
      return fail(500,"INTERNAL_ERROR","系統發生錯誤，請稍後再試。");
    }
  };
}

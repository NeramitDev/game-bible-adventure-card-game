import { NextResponse } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function resolveExpectedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = req.headers.get("host")?.trim();

  if (forwardedHost) hosts.add(forwardedHost.toLowerCase());
  if (hostHeader) hosts.add(hostHeader.toLowerCase());

  if (hosts.size === 0) {
    try {
      hosts.add(new URL(req.url).host.toLowerCase());
    } catch {
      // ignore malformed URL
    }
  }

  return hosts;
}

export function verifyCsrfOrigin(
  req: Request,
): { ok: true } | { ok: false; reason: string } {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return { ok: true };
  }

  const expectedHosts = resolveExpectedHosts(req);
  if (expectedHosts.size === 0) {
    return { ok: false, reason: "Missing target Host header" };
  }

  const origin = req.headers.get("origin")?.trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (expectedHosts.has(originHost)) {
        return { ok: true };
      }
      return { ok: false, reason: `Origin host mismatch (${originHost})` };
    } catch {
      return { ok: false, reason: "Malformed Origin header" };
    }
  }

  const referer = req.headers.get("referer")?.trim();
  if (referer) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (expectedHosts.has(refererHost)) {
        return { ok: true };
      }
      return { ok: false, reason: `Referer host mismatch (${refererHost})` };
    } catch {
      return { ok: false, reason: "Malformed Referer header" };
    }
  }

  return { ok: false, reason: "Missing Origin and Referer headers" };
}

export function assertCsrf(req: Request): NextResponse | null {
  const check = verifyCsrfOrigin(req);
  if (!check.ok) {
    return NextResponse.json(
      { error: "CSRF validation failed", code: "CSRF_FORBIDDEN" },
      { status: 403 },
    );
  }
  return null;
}

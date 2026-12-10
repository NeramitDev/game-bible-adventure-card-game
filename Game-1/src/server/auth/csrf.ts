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

function resolveExpectedProto(req: Request): string {
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "http" || forwardedProto === "https") {
    return `${forwardedProto}:`;
  }
  try {
    return new URL(req.url).protocol;
  } catch {
    return "https:";
  }
}

function resolveExpectedOrigins(): Set<string> | null {
  if (process.env.NODE_ENV === "production" && process.env.APP_ORIGIN) {
    try {
      return new Set([new URL(process.env.APP_ORIGIN).origin.toLowerCase()]);
    } catch {
      return null;
    }
  }
  return null;
}

export function verifyCsrfOrigin(
  req: Request,
): { ok: true } | { ok: false; reason: string } {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return { ok: true };
  }

  const strictOrigins = resolveExpectedOrigins();
  const expectedHosts = resolveExpectedHosts(req);
  const expectedProto = resolveExpectedProto(req);
  if (!strictOrigins && expectedHosts.size === 0) {
    return { ok: false, reason: "Missing target Host header" };
  }

  const checkUrlMatches = (raw: string, label: string) => {
    try {
      const parsed = new URL(raw);
      if (strictOrigins) {
        if (strictOrigins.has(parsed.origin.toLowerCase())) {
          return { ok: true as const };
        }
        return { ok: false as const, reason: `${label} origin mismatch (${parsed.origin})` };
      }
      const host = parsed.host.toLowerCase();
      if (expectedHosts.has(host) && parsed.protocol === expectedProto) {
        return { ok: true as const };
      }
      return { ok: false as const, reason: `${label} host/scheme mismatch (${parsed.origin})` };
    } catch {
      return { ok: false as const, reason: `Malformed ${label} header` };
    }
  };

  const origin = req.headers.get("origin")?.trim();
  if (origin) {
    return checkUrlMatches(origin, "Origin");
  }

  const referer = req.headers.get("referer")?.trim();
  if (referer) {
    return checkUrlMatches(referer, "Referer");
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

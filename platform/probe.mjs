import https from "node:https";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { performance } from "node:perf_hooks";
import { allowedUrl } from "./sso/lib/status/core.mjs";
export function publicAddress(address) {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  if (isIP(address) === 6)
    return (
      /^[23]/i.test(address) &&
      !/^2001:(db8|0):/i.test(address) &&
      !/^2002:/i.test(address)
    );
  return false;
}
export async function requestHeaders(target, timeoutMs) {
  const started = performance.now();
  const url = new URL(allowedUrl(target));
  const addresses = await Promise.race([
    lookup(url.hostname, { all: true }),
    new Promise((_, reject) => {
      const t = setTimeout(
        () => reject(Error("DNS_TIMEOUT")),
        Math.min(5000, timeoutMs),
      );
      t.unref();
    }),
  ]);
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
    throw Error("UNSAFE_TARGET");
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: "GET",
        headers: {
          "User-Agent": "RifzkiStatus/2.0 (+https://status.rifzki.my.id)",
          Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
          "Cache-Control": "no-cache",
        },
        signal: AbortSignal.timeout(
          Math.max(1, Math.floor(timeoutMs - (performance.now() - started))),
        ),
        lookup: (host, options, callback) => {
          if (options?.all) callback(null, addresses);
          else callback(null, addresses[0].address, addresses[0].family);
        },
      },
      (response) => {
        resolve({
          status: response.statusCode,
          location: response.headers.location,
          challenge: response.headers["cf-mitigated"] === "challenge",
        });
        response.destroy();
      },
    );
    request.on("error", reject);
    request.end();
  });
}
export async function probe(
  service,
  {
    request = requestHeaders,
    clock = () => new Date(),
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = {},
) {
  const start = performance.now();
  let status = null,
    reason = "",
    result = "outage",
    measuredMs = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let current = service.url,
        response;
      const attemptStart = performance.now();
      for (let redirect = 0; redirect <= 4; redirect++) {
        const remaining = Math.floor(
          service.timeoutMs - (performance.now() - attemptStart),
        );
        if (remaining <= 0) throw Error("CHECK_TIMEOUT");
        response = await request(current, remaining);
        if (
          response.status >= 300 &&
          response.status < 400 &&
          response.location
        ) {
          if (redirect === 4) throw Error("REDIRECT_LIMIT");
          current = allowedUrl(new URL(response.location, current).href);
          continue;
        }
        break;
      }
      status = response.status;
      measuredMs = Math.round(performance.now() - attemptStart);
      if (status === 429 || response.challenge) {
        result = "unknown";
        reason = status === 429 ? "probe_rate_limited" : "probe_blocked";
      } else {
        result =
          status >= service.expectedMin && status <= service.expectedMax
            ? "operational"
            : "outage";
        reason = result === "operational" ? "" : "http_" + status;
      }
      if (result === "operational" || attempt === 1) break;
    } catch (e) {
      reason =
        e.message === "UNSAFE_TARGET"
          ? "unsafe_target"
          : e.message === "REDIRECT_LIMIT"
            ? "redirect_limit"
            : /timeout|abort/i.test(e.name + " " + e.message)
              ? "timeout"
              : "connection_error";
      result = reason === "unsafe_target" ? "unknown" : "outage";
      status = null;
      if (reason === "unsafe_target") break;
    }
    if (attempt === 0) await sleep(1500);
  }
  return {
    serviceId: service.id,
    version: service.version,
    checkedAt: clock().toISOString(),
    result,
    httpStatus: status,
    responseMs: result === "operational" ? measuredMs : null,
    reason,
  };
}

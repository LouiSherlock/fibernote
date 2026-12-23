import https from "node:https";
import { Readable } from "node:stream";
import { HttpsProxyAgent } from "https-proxy-agent";

export type ProxyFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

/**
 * Minimal fetch transport for Node's HTTPS requests through the local storage
 * proxy. Used when AI SDK downloads our private S3 image signed URLs in
 * environments whose direct access to Neon Storage is blocked.
 */
export function createProxyFetch(proxyUrl: string): ProxyFetch {
  const agent = new HttpsProxyAgent(proxyUrl);

  return (input, init) => {
    const url = new URL(
      input instanceof Request ? input.url : input.toString(),
    );
    if (url.protocol !== "https:") {
      return fetch(input, init);
    }

    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );

    return new Promise<Response>((resolve, reject) => {
      const req = https.request(
        url,
        {
          method,
          headers: Object.fromEntries(headers.entries()),
          agent,
        },
        (upstream) => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(upstream.headers)) {
            if (value === undefined) continue;
            responseHeaders.set(
              key,
              Array.isArray(value) ? value.join(", ") : value,
            );
          }
          const body = Readable.toWeb(upstream) as ReadableStream<Uint8Array>;
          resolve(
            new Response(body, {
              status: upstream.statusCode ?? 500,
              statusText: upstream.statusMessage ?? "",
              headers: responseHeaders,
            }),
          );
        },
      );

      const signal =
        init?.signal ?? (input instanceof Request ? input.signal : undefined);
      if (signal) {
        if (signal.aborted) {
          req.destroy();
          reject(signal.reason ?? new Error("Aborted"));
          return;
        }
        const onAbort = () => req.destroy(new Error("Aborted"));
        signal.addEventListener("abort", onAbort, { once: true });
        req.on("close", () => signal.removeEventListener("abort", onAbort));
      }

      req.on("error", reject);
      req.end();
    });
  };
}

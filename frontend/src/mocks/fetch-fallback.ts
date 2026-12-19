import { getResponse } from "msw";
import { API_BASE_URL } from "@/lib/constants";
import { handlers } from "./handlers";

/**
 * Fallback for environments where a Service Worker cannot be registered
 * (embedded browsers, some privacy modes): routes API calls through the same
 * MSW handlers by patching window.fetch. Mock mode only.
 */
export function installFetchFallback(): void {
  if (typeof window === "undefined") return;
  const w = window as Window & { __hustlyFetchFallback?: boolean };
  if (w.__hustlyFetchFallback) return;
  w.__hustlyFetchFallback = true;

  const base = API_BASE_URL.replace(/\/$/, "");
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (!request.url.startsWith(base)) return originalFetch(input, init);

    const signal = init?.signal ?? request.signal;
    const pending = getResponse(handlers, request).then(
      (res) =>
        res ??
        new Response(
          JSON.stringify({
            error: { code: "MOCK_NOT_FOUND", message: "Mock chưa hỗ trợ endpoint này." },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        )
    );
    if (!signal) return pending;
    return new Promise<Response>((resolve, reject) => {
      const onAbort = () =>
        reject(new DOMException("The operation was aborted.", "AbortError"));
      if (signal.aborted) return onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      pending.then(resolve, reject);
    });
  };
}

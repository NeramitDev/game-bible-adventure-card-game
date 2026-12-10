import { getBroadcaster, type RealtimeBroadcaster, type RealtimeEvent } from "./broadcaster";

export const SSE_HEARTBEAT_MS = 20_000;
export const SSE_KEEPALIVE_CHUNK = ": keepalive\n\n";

export function formatSseEvent(evt: RealtimeEvent): string {
  const payload = JSON.stringify(evt.data);
  return `event: ${evt.event}\ndata: ${payload}\n\n`;
}

export async function createSseResponse(options: {
  request: Request;
  channel: string;
  getSnapshot: () => Promise<unknown>;
  heartbeatMs?: number;
  broadcaster?: RealtimeBroadcaster;
  subscriberKey?: string;
  extraHeaders?: Record<string, string>;
}): Promise<Response> {
  const broadcaster = options.broadcaster ?? getBroadcaster();
  const heartbeatMs = options.heartbeatMs ?? SSE_HEARTBEAT_MS;
  const encoder = new TextEncoder();

  const releaseSlot = options.subscriberKey
    ? broadcaster.tryAcquireSlot(options.subscriberKey)
    : null;
  if (options.subscriberKey && !releaseSlot) {
    return new Response(
      JSON.stringify({
        error: "Too many active realtime connections",
        code: "SSE_CONNECTION_LIMIT",
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "10",
        },
      },
    );
  }

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let timer: ReturnType<typeof setInterval> | null = null;
      let unsubscribe: (() => void) | null = null;

      const closeStream = () => {
        if (closed) return;
        closed = true;
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        releaseSlot?.();
        try {
          controller.close();
        } catch {
          // Stream may already be closed by abort/cancel
        }
      };

      cleanup = closeStream;

      const enqueueText = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          closeStream();
        }
      };

      options.request.signal.addEventListener("abort", closeStream, { once: true });

      unsubscribe = broadcaster.subscribe(options.channel, (evt) => {
        enqueueText(formatSseEvent(evt));
      });

      if (options.request.signal.aborted) {
        closeStream();
        return;
      }

      try {
        const snapshot = await options.getSnapshot();
        if (closed || options.request.signal.aborted) {
          closeStream();
          return;
        }
        enqueueText(formatSseEvent({ event: "snapshot", data: snapshot }));
      } catch {
        closeStream();
        return;
      }

      if (closed || options.request.signal.aborted) {
        closeStream();
        return;
      }

      timer = setInterval(() => {
        enqueueText(SSE_KEEPALIVE_CHUNK);
      }, heartbeatMs);
      timer.unref?.();
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...(options.extraHeaders ?? {}),
    },
  });
}

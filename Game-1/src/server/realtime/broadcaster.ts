export interface RealtimeEvent {
  event: string;
  data: unknown;
}

export type RealtimeListener = (evt: RealtimeEvent) => void;

export class RealtimeBroadcaster {
  private readonly channels = new Map<string, Set<RealtimeListener>>();

  subscribe(channel: string, listener: RealtimeListener): () => void {
    let listeners = this.channels.get(channel);
    if (!listeners) {
      listeners = new Set();
      this.channels.set(channel, listeners);
    }
    listeners.add(listener);

    return () => {
      const current = this.channels.get(channel);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.channels.delete(channel);
      }
    };
  }

  publish(channel: string, evt: RealtimeEvent): number {
    const listeners = this.channels.get(channel);
    if (!listeners || listeners.size === 0) {
      return 0;
    }
    let delivered = 0;
    for (const listener of [...listeners]) {
      try {
        listener(evt);
        delivered++;
      } catch {
        // Isolate bad listener so other subscribers still receive events
      }
    }
    return delivered;
  }

  listenerCount(channel: string): number {
    return this.channels.get(channel)?.size ?? 0;
  }

  clearAll(): void {
    this.channels.clear();
  }
}

const globalForRealtime = globalThis as unknown as {
  __realtimeBroadcaster?: RealtimeBroadcaster;
};

export function getBroadcaster(): RealtimeBroadcaster {
  if (!globalForRealtime.__realtimeBroadcaster) {
    globalForRealtime.__realtimeBroadcaster = new RealtimeBroadcaster();
  }
  return globalForRealtime.__realtimeBroadcaster;
}

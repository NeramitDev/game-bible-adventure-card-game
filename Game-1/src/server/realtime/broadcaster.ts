export interface RealtimeEvent {
  event: string;
  data: unknown;
}

export type RealtimeListener = (evt: RealtimeEvent) => void;

export const MAX_GLOBAL_SSE_CONNECTIONS = 500;
export const MAX_SSE_CONNECTIONS_PER_KEY = 6;

export class RealtimeBroadcaster {
  private readonly channels = new Map<string, Set<RealtimeListener>>();
  private readonly connectionsByKey = new Map<string, number>();
  private totalConnections = 0;

  tryAcquireSlot(
    key: string,
    maxPerKey: number = MAX_SSE_CONNECTIONS_PER_KEY,
    maxGlobal: number = MAX_GLOBAL_SSE_CONNECTIONS,
  ): (() => void) | null {
    const currentForKey = this.connectionsByKey.get(key) ?? 0;
    if (this.totalConnections >= maxGlobal || currentForKey >= maxPerKey) {
      return null;
    }

    this.totalConnections += 1;
    this.connectionsByKey.set(key, currentForKey + 1);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.totalConnections = Math.max(0, this.totalConnections - 1);
      const latest = this.connectionsByKey.get(key) ?? 0;
      if (latest <= 1) {
        this.connectionsByKey.delete(key);
      } else {
        this.connectionsByKey.set(key, latest - 1);
      }
    };
  }

  activeConnectionCount(key?: string): number {
    if (key !== undefined) {
      return this.connectionsByKey.get(key) ?? 0;
    }
    return this.totalConnections;
  }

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
    this.connectionsByKey.clear();
    this.totalConnections = 0;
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

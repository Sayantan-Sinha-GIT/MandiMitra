export interface RealtimeAuctionEvent {
  type: 'bid_placed' | 'auction_extended' | 'bid_accepted' | 'auction_closed' | 'bid_retracted' | 'counter_offer';
  listingId: string;
  timestampIso: string;
  payload: Record<string, unknown>;
}

export type SseListener = (event: RealtimeAuctionEvent) => void;

export interface RealtimePublisher {
  publishAuctionEvent(event: RealtimeAuctionEvent): Promise<void>;
  subscribeAuction(listingId: string, listener: SseListener): () => void;
}

export class LocalEventHub implements RealtimePublisher {
  private listeners = new Map<string, Set<SseListener>>();

  async publishAuctionEvent(event: RealtimeAuctionEvent): Promise<void> {
    const subs = this.listeners.get(event.listingId);
    if (!subs) return;
    for (const fn of subs) {
      try {
        fn(event);
      } catch {
        // ignore closed listener
      }
    }
  }

  subscribeAuction(listingId: string, listener: SseListener): () => void {
    let set = this.listeners.get(listingId);
    if (!set) {
      set = new Set();
      this.listeners.set(listingId, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.listeners.delete(listingId);
      }
    };
  }
}

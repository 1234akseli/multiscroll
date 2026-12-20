/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type RealtimeListener = (payload: any) => void;

interface OutboundFrame {
  event: string;
  [key: string]: any;
}

class RealtimeClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;
  private listeners = new Map<string, Set<RealtimeListener>>();
  private joinedRooms = new Set<string>();
  private queuedFrames: OutboundFrame[] = [];
  private identity: { uid?: string; username?: string; displayName?: string; avatar?: string } | null = null;
  public onlineUsernames = new Set<string>();
  public isConnected = false;

  private getWsUrl(): string {
    if (typeof window === 'undefined') return '';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const url = this.getWsUrl();
    if (!url) return;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempt = 0;
        if (this.identity?.username) {
          this.sendRaw({ event: 'identify', ...this.identity });
        }
        this.joinedRooms.forEach((room) => {
          this.sendRaw({ event: 'room:join', room });
        });
        while (this.queuedFrames.length > 0) {
          const next = this.queuedFrames.shift();
          if (next) this.sendRaw(next);
        }
        this.emitLocal('ws:connected', { connected: true });
        this.startHeartbeat();
      };

      socket.onmessage = (msg) => {
        try {
          const data = JSON.parse(String(msg.data || '{}'));
          const evt = String(data?.event || '');
          if (!evt) return;

          if (evt === 'presence:snapshot' && Array.isArray(data.onlineUsernames)) {
            this.onlineUsernames = new Set(
              data.onlineUsernames.map((u: string) => String(u).trim().toLowerCase()).filter(Boolean)
            );
          } else if (evt === 'presence:update' && data.username) {
            const clean = String(data.username).trim().toLowerCase();
            if (data.online) {
              this.onlineUsernames.add(clean);
            } else {
              this.onlineUsernames.delete(clean);
            }
          }

          this.emitLocal(evt, data);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        this.isConnected = false;
        this.stopHeartbeat();
        this.emitLocal('ws:connected', { connected: false });
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // close event will handle reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendRaw({ event: 'ping', ts: Date.now() });
      }
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(12000, 1000 * Math.pow(1.6, Math.min(this.reconnectAttempt, 6)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private sendRaw(frame: OutboundFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(frame));
      } catch {
        // ignore write failure
      }
    } else {
      if (frame.event !== 'ping') {
        this.queuedFrames.push(frame);
        if (this.queuedFrames.length > 40) {
          this.queuedFrames.shift();
        }
      }
      this.connect();
    }
  }

  public identify(user: { uid?: string; username?: string; displayName?: string; avatar?: string }): void {
    this.identity = {
      uid: user.uid,
      username: user.username,
      displayName: user.displayName,
      avatar: user.avatar,
    };
    this.connect();
    if (user.username) {
      this.sendRaw({ event: 'identify', ...this.identity });
    }
  }

  public joinRoom(room: string): void {
    const clean = String(room || '').trim();
    if (!clean) return;
    this.joinedRooms.add(clean);
    this.connect();
    this.sendRaw({ event: 'room:join', room: clean });
  }

  public leaveRoom(room: string): void {
    const clean = String(room || '').trim();
    if (!clean) return;
    this.joinedRooms.delete(clean);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw({ event: 'room:leave', room: clean });
    }
  }

  public sendSignal(event: string, payload: Record<string, any> = {}): void {
    this.connect();
    this.sendRaw({ event, ...payload });
  }

  public isUserOnline(username: string): boolean {
    const clean = String(username || '').trim().toLowerCase();
    return Boolean(clean && this.onlineUsernames.has(clean));
  }

  public on(event: string, handler: RealtimeListener): () => void {
    const set = this.listeners.get(event) || new Set<RealtimeListener>();
    set.add(handler);
    this.listeners.set(event, set);
    this.connect();
    return () => {
      const target = this.listeners.get(event);
      if (target) {
        target.delete(handler);
        if (target.size === 0) this.listeners.delete(event);
      }
    };
  }

  private emitLocal(event: string, payload: any): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    });
  }
}

export const realtimeClient = new RealtimeClient();

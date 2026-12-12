'use client';

import { useEffect } from 'react';
import { io } from 'socket.io-client';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000';

export interface SocketHandlers {
  onBreachNew?: (payload: unknown) => void;
  onSosCreated?: (payload: unknown) => void;
  onSosUpdated?: (payload: unknown) => void;
  onZoneUpdated?: (payload: unknown) => void;
  onBroadcastSent?: (payload: unknown) => void;
}

export function useDashboardSocket(handlers: SocketHandlers, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const socket = io(WS_URL, { transports: ['websocket', 'polling'] });

    if (handlers.onBreachNew) socket.on('breach:new', handlers.onBreachNew);
    if (handlers.onSosCreated) socket.on('sos:created', handlers.onSosCreated);
    if (handlers.onSosUpdated) socket.on('sos:updated', handlers.onSosUpdated);
    if (handlers.onZoneUpdated) socket.on('zone:updated', handlers.onZoneUpdated);
    if (handlers.onBroadcastSent) socket.on('broadcast:sent', handlers.onBroadcastSent);

    return () => {
      socket.disconnect();
    };
  }, [enabled]);
}

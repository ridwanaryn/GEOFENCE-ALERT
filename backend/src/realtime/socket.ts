import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';

export interface RealtimeHub {
  emit(event: 'breach:new' | 'sos:created' | 'sos:updated' | 'zone:updated' | 'broadcast:sent', payload: unknown): void;
  close(): Promise<void>;
}

export function attachSocketHub(httpServer: HttpServer): RealtimeHub {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: true, credentials: true },
  });

  io.on('connection', (socket) => {
    socket.emit('connected', { timestamp: new Date().toISOString() });
  });

  return {
    emit(event, payload) {
      io.emit(event, payload);
    },
    async close() {
      await io.close();
    },
  };
}

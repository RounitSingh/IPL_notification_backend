import { Server } from 'socket.io';
import config from './config.js';
import { verifyToken } from './middleware/auth.js';
import { markRead, unreadCount } from './features/services/notification-Service.js';

let io = null;

export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: { origin: config.corsOrigin },
  });

  // JWT in the handshake: io(url, { auth: { token } })
  io.use((socket, next) => {
    try {
      socket.data.user = verifyToken(socket.handshake.auth?.token);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const { id, role } = socket.data.user;
    socket.join(`user:${id}`); // every tab and device of a user
    if (role === 'admin') socket.join('admins');

    try {
      socket.emit('notification:unread-count', { count: await unreadCount(id) });
    } catch {
      /* user may have been deleted */
    }

    socket.on('notification:read', async (payload, ack) => {
      try {
        const result = await markRead(id, payload?.id);
        io.to(`user:${id}`).emit('notification:unread-count', { count: result.unreadCount });
        ack?.({ ok: true, ...result });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    // A page that shows one team joins its room to receive team:content.
    socket.on('team:join', (teamId) => typeof teamId === 'string' && socket.join(`team:${teamId}`));
    socket.on('team:leave', (teamId) => typeof teamId === 'string' && socket.leave(`team:${teamId}`));
  });

  return io;
};

export const emitToUser = (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload);
export const emitToTeam = (teamId, event, payload) => io?.to(`team:${teamId}`).emit(event, payload);
export const emitToAdmins = (event, payload) => io?.to('admins').emit(event, payload);
export const emitToAll = (event, payload) => io?.emit(event, payload);
export const socketStats = () => ({ connected: io?.engine?.clientsCount ?? 0 });

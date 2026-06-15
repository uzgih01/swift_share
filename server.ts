import express from 'express';
import path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';

async function start() {
  const app = express();
  const PORT = 3000;
  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
  });

  io.on('connection', (socket) => {
    socket.on('join-room', (roomCode: string) => {
      if (!roomCode || typeof roomCode !== 'string') {
        socket.emit('error-msg', 'Invalid room code');
        return;
      }

      const room = io.sockets.adapter.rooms.get(roomCode);
      if (room && room.size >= 2) {
        socket.emit('room-full', roomCode);
        return;
      }

      socket.join(roomCode);
      (socket as any).roomCode = roomCode;

      const size = io.sockets.adapter.rooms.get(roomCode)?.size ?? 0;

      if (size === 1) {
        socket.emit('room-joined', { role: 'initiator', roomCode });
      } else if (size === 2) {
        socket.emit('room-joined', { role: 'receiver', roomCode });
        io.to(roomCode).emit('room-ready', roomCode);
      }
    });

    socket.on('signal', (data: { roomCode: string; signal: any }) => {
      if (data?.roomCode) {
        socket.to(data.roomCode).emit('signal', data.signal);
      }
    });

    socket.on('leave-room', (roomCode: string) => {
      if (roomCode) {
        socket.leave(roomCode);
        socket.to(roomCode).emit('peer-left');
      }
    });

    socket.on('disconnect', () => {
      const roomCode = (socket as any).roomCode;
      if (roomCode) {
        io.to(roomCode).emit('peer-left');
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

start().catch(console.error);

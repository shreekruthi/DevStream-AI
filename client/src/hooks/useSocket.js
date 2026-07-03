import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getToken } from '../api/client.js';

const SOCKET_URL = import.meta.env.VITE_API_URL || '';

/**
 * Establishes a single authenticated socket connection for the app.
 * Returns the socket instance and a connected flag. The JWT is passed in the
 * handshake auth, matching the server's socketAuth middleware.
 */
export function useSocket() {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, []);

  return { socket: socketRef.current, connected };
}

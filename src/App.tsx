import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import Header from './components/Header';
import RoomSelector from './components/RoomSelector';
import TransferStatus from './components/TransferStatus';
import FileSender from './components/FileSender';
import FileReceiver from './components/FileReceiver';
import Footer from './components/Footer';
import { ConnectionStatus, FileTransferMetadata, TransferStats } from './types';
import { computeSHA256 } from './utils/crypto';
import { ShieldCheck, Terminal } from 'lucide-react';

const CHUNK_SIZE = 16384; // 16KB

const defaultSenderStats: TransferStats = { bytesProcessed: 0, status: 'idle', progress: 0, speed: 0 };
const defaultReceiverStats: TransferStats = { bytesProcessed: 0, status: 'idle', progress: 0, speed: 0 };

export default function App() {
  const [roomCode, setRoomCode] = useState('');
  const [role, setRole] = useState<'initiator' | 'receiver' | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [logs, setLogs] = useState<string[]>(['Waiting for connection...']);

  const log = (msg: string) => {
    const time = new Date().toISOString().slice(11, 19);
    setLogs(prev => [`[${time}] ${msg}`, ...prev].slice(0, 40));
  };

  const [incomingMetadata, setIncomingMetadata] = useState<FileTransferMetadata | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [senderStats, setSenderStats] = useState<TransferStats>(defaultSenderStats);
  const [receiverStats, setReceiverStats] = useState<TransferStats>(defaultReceiverStats);

  // Refs to keep stable references across re-renders
  const socketRef = useRef<Socket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const roomCodeRef = useRef('');
  const roleRef = useRef<'initiator' | 'receiver' | null>(null);
  const incomingMetadataRef = useRef<FileTransferMetadata | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const abortRef = useRef(false);

  // Receiver chunk buffer
  const chunksRef = useRef<ArrayBuffer[]>([]);
  const receivedBytesRef = useRef(0);
  const receiveStartRef = useRef(0);
  const lastUpdateRef = useRef(0);

  useEffect(() => { roomCodeRef.current = roomCode; }, [roomCode]);
  useEffect(() => { roleRef.current = role; }, [role]);
  useEffect(() => { incomingMetadataRef.current = incomingMetadata; }, [incomingMetadata]);

  useEffect(() => {
    return () => {
      cleanupPeer();
      socketRef.current?.disconnect();
    };
  }, []);

  const cleanupPeer = () => {
    dataChannelRef.current?.close();
    dataChannelRef.current = null;
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    pendingCandidatesRef.current = [];
    abortRef.current = false;
  };

  const resetTransferState = () => {
    setIncomingMetadata(null);
    incomingMetadataRef.current = null;
    setDownloadUrl(null);
    setSenderStats(defaultSenderStats);
    setReceiverStats(defaultReceiverStats);
  };

  const handleJoinRoom = (code: string) => {
    if (!code) return;
    setLoading(true);
    setError('');
    cleanupPeer();
    socketRef.current?.disconnect();

    log(`Joining room ${code}...`);

    const socket = io();
    socketRef.current = socket;

    socket.on('connect', () => {
      log('Connected to signaling server');
      socket.emit('join-room', code);
    });

    socket.on('room-joined', ({ role: r, roomCode: rc }) => {
      setRoomCode(rc);
      setRole(r);
      setStatus(r === 'initiator' ? 'waiting' : 'connecting');
      setLoading(false);
      log(`Joined as ${r === 'initiator' ? 'sender' : 'receiver'}`);
    });

    socket.on('room-full', () => {
      setError('Room is full (max 2 devices).');
      setStatus('idle');
      setLoading(false);
      log('Room is full');
      socket.disconnect();
    });

    socket.on('error-msg', (msg: string) => {
      setError(msg);
      setStatus('idle');
      setLoading(false);
      log(`Error: ${msg}`);
      socket.disconnect();
    });

    socket.on('room-ready', () => {
      setStatus('connecting');
      log('Both peers in room — starting WebRTC handshake');
      if (roleRef.current === 'initiator') {
        initWebRTC(true);
      }
    });

    socket.on('signal', async (signalData: any) => {
      try {
        if (!peerConnectionRef.current) {
          await initWebRTC(false);
        }

        const pc = peerConnectionRef.current!;

        if (signalData.rtcDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(signalData.rtcDescription));

          if (signalData.rtcDescription.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            log('Sending answer...');
            socket.emit('signal', {
              roomCode: roomCodeRef.current,
              signal: { rtcDescription: answer }
            });
          }

          for (const c of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          }
          pendingCandidatesRef.current = [];
        } else if (signalData.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate));
          } else {
            pendingCandidatesRef.current.push(signalData.candidate);
          }
        }
      } catch (err) {
        console.error('Signal handling error:', err);
        log(`Handshake error: ${String(err)}`);
      }
    });

    socket.on('peer-left', () => {
      cleanupPeer();
      setStatus('disconnected');
      resetTransferState();
      log('Peer disconnected');
    });

    socket.on('disconnect', () => {
      cleanupPeer();
      setStatus('idle');
      setRoomCode('');
      setRole(null);
      log('Disconnected from signaling server');
    });
  };

  const handleLeaveRoom = () => {
    if (socketRef.current && roomCode) {
      socketRef.current.emit('leave-room', roomCode);
      socketRef.current.disconnect();
    }
    cleanupPeer();
    setRoomCode('');
    setRole(null);
    setStatus('idle');
    setError('');
    resetTransferState();
    log('Left room');
  };

  const initWebRTC = async (isInitiator: boolean) => {
    cleanupPeer();
    log('Setting up WebRTC connection...');

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun3.l.google.com:19302' },
        { urls: 'stun:stun4.l.google.com:19302' },
      ]
    });
    peerConnectionRef.current = pc;

    pc.onicecandidate = (e) => {
      if (e.candidate && socketRef.current) {
        socketRef.current.emit('signal', {
          roomCode: roomCodeRef.current,
          signal: { candidate: e.candidate }
        });
      }
    };

    pc.onconnectionstatechange = () => {
      log(`Connection state: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') {
        setStatus('connected');
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setStatus('disconnected');
      }
    };

    if (isInitiator) {
      const channel = pc.createDataChannel('file-transfer', { ordered: true });
      channel.binaryType = 'arraybuffer';
      dataChannelRef.current = channel;
      setupChannel(channel);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit('signal', {
        roomCode: roomCodeRef.current,
        signal: { rtcDescription: offer }
      });
    } else {
      pc.ondatachannel = (e) => {
        const channel = e.channel;
        channel.binaryType = 'arraybuffer';
        dataChannelRef.current = channel;
        setupChannel(channel);
        log('Data channel ready');
      };
    }
  };

  const setupChannel = (channel: RTCDataChannel) => {
    try {
      channel.bufferedAmountLowThreshold = 65536;
    } catch (e) {
      console.warn('Could not set bufferedAmountLowThreshold:', e);
    }

    channel.onopen = () => {
      log('Data channel open — ready to transfer');
      setStatus('connected');
    };

    channel.onclose = () => {
      log('Data channel closed');
    };

    channel.onmessage = async (event) => {
      try {
        if (typeof event.data === 'string') {
          const payload = JSON.parse(event.data);

          if (payload.type === 'header') {
            const meta = payload.metadata as FileTransferMetadata;
            log(`Incoming: ${meta.name} (${(meta.size / 1024 / 1024).toFixed(2)} MB)`);
            incomingMetadataRef.current = meta;
            setIncomingMetadata(meta);
            setDownloadUrl(null);
            chunksRef.current = [];
            receivedBytesRef.current = 0;
            receiveStartRef.current = Date.now();
            lastUpdateRef.current = Date.now();
            setReceiverStats({ bytesProcessed: 0, status: 'receiving', progress: 0, speed: 0 });

          } else if (payload.type === 'EOF') {
            const meta = incomingMetadataRef.current;
            if (!meta) {
              console.error('Got EOF but no metadata stored');
              return;
            }
            log('Transfer complete — verifying checksum...');
            setReceiverStats(prev => ({ ...prev, status: 'hashing', progress: 100 }));

            const blob = new Blob(chunksRef.current, { type: meta.type });
            const hash = await computeSHA256(blob);

            if (hash === meta.hash) {
              log('Checksum OK — file saved');
              const url = URL.createObjectURL(blob);
              setDownloadUrl(url);
              setReceiverStats(prev => ({
                ...prev,
                bytesProcessed: blob.size,
                status: 'completed',
                progress: 100,
                speed: 0,
                hash,
                verified: true
              }));

              // Auto-trigger download
              const a = document.createElement('a');
              a.href = url;
              a.download = meta.name;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            } else {
              log('Checksum mismatch — file may be corrupted');
              setReceiverStats(prev => ({
                ...prev,
                status: 'error',
                errorMsg: 'Checksum verification failed. The received file does not match the original.'
              }));
            }

          } else if (payload.type === 'abort') {
            log('Sender cancelled the transfer');
            setReceiverStats(prev => ({
              ...prev,
              status: 'error',
              errorMsg: 'Sender cancelled the transfer.'
            }));
            setIncomingMetadata(null);
            incomingMetadataRef.current = null;
          }

        } else {
          // Binary chunk — handle both ArrayBuffer and Blob (Safari sends Blob)
          let buffer: ArrayBuffer;
          if (event.data instanceof ArrayBuffer) {
            buffer = event.data;
          } else if (event.data instanceof Blob) {
            buffer = await event.data.arrayBuffer();
          } else {
            log('Unknown data type received');
            return;
          }

          chunksRef.current.push(buffer);
          receivedBytesRef.current += buffer.byteLength;

          const now = Date.now();
          const total = incomingMetadataRef.current?.size || 1;
          const progress = (receivedBytesRef.current / total) * 100;
          const elapsed = (now - receiveStartRef.current) / 1000;
          const speed = elapsed > 0 ? receivedBytesRef.current / elapsed : 0;

          if (now - lastUpdateRef.current > 150 || receivedBytesRef.current === total) {
            setReceiverStats(prev => ({ ...prev, bytesProcessed: receivedBytesRef.current, progress, speed }));
            lastUpdateRef.current = now;
          }
        }
      } catch (err: any) {
        console.error('Error handling incoming data:', err);
        log(`Receive error: ${err.message}`);
        setReceiverStats(prev => ({ ...prev, status: 'error', errorMsg: err.message }));
      }
    };
  };

  const handleSend = async (file: File) => {
    if (!dataChannelRef.current || dataChannelRef.current.readyState !== 'open') {
      setSenderStats(prev => ({
        ...prev,
        status: 'error',
        errorMsg: 'No active connection. Make sure both peers are connected.'
      }));
      return;
    }

    abortRef.current = false;
    log(`Hashing ${file.name}...`);
    setSenderStats({ bytesProcessed: 0, status: 'hashing', progress: 0, speed: 0 });

    try {
      const hash = await computeSHA256(file);
      if (abortRef.current) return;

      log('Hash computed — starting transfer');
      setSenderStats({ bytesProcessed: 0, status: 'sending', progress: 0, speed: 0, hash });

      const channel = dataChannelRef.current;
      channel.send(JSON.stringify({
        type: 'header',
        metadata: {
          name: file.name,
          size: file.size,
          type: file.type,
          hash,
          totalChunks: Math.ceil(file.size / CHUNK_SIZE)
        }
      }));

      let offset = 0;
      const startTime = Date.now();
      let lastTime = Date.now();
      const bufferLimit = 256 * 1024; // 256KB

      const sendChunks = async () => {
        while (offset < file.size) {
          if (abortRef.current) {
            channel.send(JSON.stringify({ type: 'abort' }));
            log('Transfer cancelled');
            return;
          }

          if (channel.bufferedAmount > bufferLimit) {
            channel.onbufferedamountlow = () => {
              channel.onbufferedamountlow = null;
              sendChunks();
            };
            return;
          }

          if (channel.readyState !== 'open') {
            setSenderStats(prev => ({
              ...prev,
              status: 'error',
              errorMsg: 'Connection dropped mid-transfer.'
            }));
            log('Connection lost during transfer');
            return;
          }

          const end = Math.min(offset + CHUNK_SIZE, file.size);
          try {
            const buf = await file.slice(offset, end).arrayBuffer();
            channel.send(buf);
            offset = end;

            const now = Date.now();
            const elapsed = (now - startTime) / 1000;
            const speed = elapsed > 0 ? offset / elapsed : 0;
            const progress = (offset / file.size) * 100;

            if (now - lastTime > 150 || offset === file.size) {
              setSenderStats(prev => ({ ...prev, bytesProcessed: offset, progress, speed }));
              lastTime = now;
            }

            // Yield to the event loop every 256KB to avoid starving the UI
            if (offset % (CHUNK_SIZE * 16) === 0) {
              await new Promise(r => setTimeout(r, 0));
            }
          } catch (err: any) {
            log(`Error reading chunk: ${err.message}`);
            setSenderStats(prev => ({ ...prev, status: 'error', errorMsg: `Read error: ${err.message}` }));
            return;
          }
        }

        if (offset >= file.size) {
          channel.send(JSON.stringify({ type: 'EOF' }));
          log('File sent successfully');
          setSenderStats(prev => ({
            ...prev,
            bytesProcessed: file.size,
            progress: 100,
            status: 'completed',
            speed: 0
          }));
        }
      };

      await sendChunks();

    } catch (err: any) {
      log(`Failed to hash file: ${err.message}`);
      setSenderStats(prev => ({ ...prev, status: 'error', errorMsg: `Hash error: ${err.message}` }));
    }
  };

  const handleCancel = () => {
    abortRef.current = true;
    if (dataChannelRef.current?.readyState === 'open') {
      try { dataChannelRef.current.send(JSON.stringify({ type: 'abort' })); } catch {}
    }
    log('Transfer cancelled');
    setSenderStats(prev => ({ ...prev, status: 'idle', progress: 0, speed: 0 }));
    setReceiverStats(prev => ({ ...prev, status: 'idle', progress: 0, speed: 0 }));
    setIncomingMetadata(null);
    incomingMetadataRef.current = null;
    setDownloadUrl(null);
  };

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-[#E0E0E6] flex flex-col font-sans antialiased" id="app">
      <Header roomCode={roomCode} status={status} />

      <main className="flex-1 w-full flex flex-col justify-center min-h-[calc(100vh-5.5rem)]">
        {!roomCode ? (
          <div className="flex flex-col gap-2 items-center justify-center my-6 py-8 px-4">
            <RoomSelector onJoin={handleJoinRoom} isLoading={loading} error={error} />
          </div>
        ) : (
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* Sidebar: logs + security info */}
            <div className="lg:col-span-4 flex flex-col gap-4">

              {/* Activity log */}
              <div className="bg-[#121214] border border-[#27272A] rounded-xl p-4 flex flex-col font-mono">
                <div className="flex items-center gap-2 border-b border-[#27272A] pb-2 mb-3">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#A0A0AA]">Activity Log</span>
                  <span className="ml-auto w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                </div>
                <div className="h-52 overflow-y-auto flex flex-col gap-1 text-[10px] leading-relaxed text-zinc-400 pr-1">
                  {logs.map((entry, i) => (
                    <div key={i} className="border-b border-[#27272A]/30 pb-2 pt-1 break-all">
                      <span className="text-zinc-300">{entry}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Security info */}
              <div className="bg-[#121214] border border-[#27272A] rounded-xl p-4 flex flex-col gap-3 font-mono">
                <h4 className="text-[10px] font-bold text-[#E0E0E6] flex items-center gap-1.5 border-b border-[#27272A] pb-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-400" />
                  TRANSFER SECURITY
                </h4>
                <div className="flex flex-col gap-3 text-[10px] text-zinc-400 leading-relaxed uppercase">
                  <div className="flex items-start gap-2">
                    <span className="px-1 py-0.5 rounded bg-[#1C1C20] border border-[#27272A] text-[8px] font-bold text-indigo-400">P2P</span>
                    <p className="tracking-tight text-zinc-500">Files go directly between browsers — no server storage.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="px-1 py-0.5 rounded bg-[#1C1C20] border border-[#27272A] text-[8px] font-bold text-indigo-400">E2EE</span>
                    <p className="tracking-tight text-zinc-500">WebRTC data channels are encrypted end-to-end.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Main panel: status + sender/receiver */}
            <div className="lg:col-span-8 flex flex-col gap-4 font-mono">
              <TransferStatus
                roomCode={roomCode}
                role={role}
                status={status}
                onLeave={handleLeaveRoom}
              />

              <div className="grid grid-cols-1 gap-4">
                {role === 'initiator' && (
                  <FileSender
                    stats={senderStats}
                    onSendFile={handleSend}
                    onCancel={handleCancel}
                    disabled={status !== 'connected'}
                  />
                )}
                {role === 'receiver' && (
                  <FileReceiver
                    stats={receiverStats}
                    incomingMetadata={incomingMetadata}
                    onReject={handleCancel}
                    disabled={status !== 'connected'}
                    downloadUrl={downloadUrl}
                  />
                )}
              </div>
            </div>

          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

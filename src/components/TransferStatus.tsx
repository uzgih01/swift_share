import React, { useState } from 'react';
import { ConnectionStatus } from '../types';
import { Copy, Check, LogOut, Radio } from 'lucide-react';

interface TransferStatusProps {
  roomCode: string;
  role: 'initiator' | 'receiver' | null;
  status: ConnectionStatus;
  onLeave: () => void;
}

const statusConfig: Record<ConnectionStatus, { bg: string; dot: string; label: string; desc: string }> = {
  idle: {
    bg: 'bg-zinc-950 border-zinc-800 text-zinc-400',
    dot: 'bg-[#27272A]',
    label: 'Offline',
    desc: 'Join or create a room to get started.'
  },
  joining: {
    bg: 'bg-amber-950/20 border-amber-900/40 text-amber-300',
    dot: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)] animate-ping',
    label: 'Connecting...',
    desc: 'Connecting to the signaling server...'
  },
  waiting: {
    bg: 'bg-[#0E0E10] border-indigo-900/30 text-indigo-200',
    dot: 'bg-indigo-400 shadow-[0_0_8px_#818cf8] animate-pulse',
    label: 'Waiting for partner',
    desc: 'Share the room code with the other device. The connection will start automatically once they join.'
  },
  connecting: {
    bg: 'bg-indigo-950/20 border-indigo-900/40 text-indigo-300',
    dot: 'bg-indigo-400 shadow-[0_0_8px_#5c6bc0] animate-ping',
    label: 'Establishing connection...',
    desc: 'Running WebRTC handshake — this only takes a moment.'
  },
  connected: {
    bg: 'bg-emerald-950/15 border-emerald-900/40 text-emerald-300',
    dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)] animate-pulse',
    label: 'Connected',
    desc: 'Direct encrypted connection active. Transfers bypass the server entirely.'
  },
  disconnected: {
    bg: 'bg-zinc-900/40 border-zinc-800 text-zinc-300',
    dot: 'bg-zinc-500',
    label: 'Disconnected',
    desc: 'Your partner left the session.'
  },
  full: {
    bg: 'bg-rose-950/20 border-rose-900/40 text-rose-300',
    dot: 'bg-rose-500 shadow-[0_0_8px_#ef4444]',
    label: 'Room full',
    desc: 'This room already has two devices connected. Try a different code.'
  },
  error: {
    bg: 'bg-red-950/20 border-red-900/45 text-rose-300',
    dot: 'bg-rose-500 animate-ping',
    label: 'Connection failed',
    desc: 'WebRTC handshake failed. Check that both devices have WebRTC enabled and aren\'t behind a restrictive firewall.'
  },
};

export default function TransferStatus({ roomCode, role, status, onLeave }: TransferStatusProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const cfg = statusConfig[status] ?? statusConfig.idle;

  return (
    <div className="w-full bg-[#121214] border border-[#27272A] rounded-xl p-5 shadow-xl flex flex-col gap-4 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#27272A] pb-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] uppercase font-bold tracking-widest text-[#818cf8] font-mono flex items-center gap-1">
            <Radio className="w-3.5 h-3.5 animate-pulse text-indigo-400" />
            Room Code
          </span>
          <div className="flex items-center gap-2">
            <span className="text-sm font-mono font-bold text-white bg-[#0E0E10] px-3 py-1 rounded border border-[#27272A] tracking-widest">
              {roomCode}
            </span>
            <button
              onClick={handleCopy}
              aria-label="Copy room code"
              className="p-1.5 text-zinc-400 hover:text-indigo-400 hover:bg-[#1C1C20] border border-[#27272A] bg-[#0E0E10] rounded transition-all cursor-pointer"
            >
              {copied
                ? <Check className="w-3.5 h-3.5 text-emerald-400" />
                : <Copy className="w-3.5 h-3.5" />
              }
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {role && (
            <span className={`text-[9px] font-bold py-1 px-2.5 rounded font-mono uppercase tracking-wider border ${
              role === 'initiator'
                ? 'bg-indigo-950/40 text-indigo-300 border-indigo-900/40'
                : 'bg-teal-950/40 text-teal-300 border-teal-900/40'
            }`}>
              {role === 'initiator' ? 'Sender' : 'Receiver'}
            </span>
          )}
          <button
            onClick={onLeave}
            className="flex items-center gap-1 text-[9px] text-rose-400 hover:text-white hover:bg-rose-950 hover:border-rose-700 bg-[#0E0E10] border border-[#27272A] px-2.5 py-1.5 rounded font-bold uppercase font-mono tracking-wider transition-all cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      <div className={`p-4 rounded-lg border ${cfg.bg} flex items-start gap-3 transition-all duration-300`}>
        <div className="relative flex items-center justify-center pt-1.5 flex-shrink-0">
          <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold font-mono tracking-wider uppercase">{cfg.label}</span>
          <span className="text-[11px] text-zinc-400 leading-relaxed font-mono">{cfg.desc}</span>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { LogIn, PlusCircle, ArrowRight, ShieldAlert } from 'lucide-react';

interface RoomSelectorProps {
  onJoin: (roomCode: string) => void;
  isLoading: boolean;
  error?: string;
}

export default function RoomSelector({ onJoin, isLoading, error }: RoomSelectorProps) {
  const [inputCode, setInputCode] = useState('');

  const generateCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    onJoin(code);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = inputCode.trim().toUpperCase();
    if (code) onJoin(code);
  };

  return (
    <div className="w-full max-w-lg mx-auto bg-[#121214] border border-[#27272A] rounded-2xl p-6 shadow-2xl flex flex-col gap-6 my-8 select-none">
      <div className="flex flex-col gap-1.5 text-center sm:text-left border-b border-[#27272A] pb-4">
        <h2 className="text-xs uppercase tracking-widest text-indigo-400 font-mono font-bold">P2P File Transfer</h2>
        <h3 className="text-lg font-bold text-[#E0E0E6] mt-1 leading-none">Connect Two Devices</h3>
        <p className="text-[11px] text-zinc-400 mt-2 font-mono leading-relaxed uppercase">
          Files transfer directly between browsers. Nothing is stored on a server.
        </p>
      </div>

      {error && (
        <div className="px-4 py-3 bg-red-950/40 border border-red-900/50 rounded-lg text-rose-300 text-[11px] font-mono flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 flex-shrink-0 text-rose-500 animate-pulse" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Create room */}
        <button
          onClick={generateCode}
          disabled={isLoading}
          className="flex flex-col items-center justify-center p-5 bg-[#0E0E10] hover:bg-[#16161A] border border-[#27272A] hover:border-[#3F3F46] rounded-xl group transition-all text-center cursor-pointer disabled:opacity-50"
        >
          <div className="p-2.5 bg-[#121214] text-indigo-400 rounded-lg mb-3 group-hover:scale-105 transition-transform border border-[#27272A] shadow-lg">
            <PlusCircle className="w-5 h-5" />
          </div>
          <span className="font-bold text-xs uppercase text-[#E0E0E6] font-mono tracking-wider">Create Room</span>
          <span className="text-[10px] text-indigo-400/70 font-mono mt-1">Get a shareable code</span>
        </button>

        {/* Join room */}
        <div className="p-5 bg-[#0E0E10] border border-[#27272A] rounded-xl flex flex-col justify-center">
          <span className="font-bold text-xs uppercase font-mono tracking-wider text-zinc-400 mb-3 block text-center sm:text-left">
            Enter Code
          </span>
          <form onSubmit={handleSubmit} className="flex flex-col gap-2">
            <input
              type="text"
              placeholder="ROOM CODE"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              disabled={isLoading}
              maxLength={12}
              className="w-full text-center tracking-widest placeholder:tracking-normal px-3 py-2 bg-[#121214] border border-[#27272A] hover:border-[#3F3F46] focus:border-indigo-500 rounded-lg text-xs font-mono focus:outline-none transition-all uppercase text-white"
            />
            <button
              type="submit"
              disabled={isLoading || !inputCode.trim()}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-[#16161A] disabled:text-zinc-600 text-white font-bold font-mono text-[10px] uppercase tracking-wider py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer border border-indigo-500/30"
            >
              <span>{isLoading ? 'Connecting...' : 'Join'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* How it works */}
      <div className="border-t border-[#27272A] pt-4">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-3 flex items-center gap-1.5 justify-center font-mono">
          How it works
        </h4>
        <ol className="grid grid-cols-3 gap-2 text-[9px] text-zinc-400 font-mono leading-relaxed text-center">
          <li className="flex flex-col items-center p-2 rounded-lg bg-[#0E0E10] border border-[#27272A]/40">
            <span className="w-4 h-4 rounded bg-indigo-950 border border-indigo-500/30 text-indigo-300 font-bold flex items-center justify-center mb-1 text-[9px]">1</span>
            <span>Create a room or enter a code</span>
          </li>
          <li className="flex flex-col items-center p-2 rounded-lg bg-[#0E0E10] border border-[#27272A]/40">
            <span className="w-4 h-4 rounded bg-indigo-950 border border-indigo-500/30 text-indigo-300 font-bold flex items-center justify-center mb-1 text-[9px]">2</span>
            <span>Pick a file to send</span>
          </li>
          <li className="flex flex-col items-center p-2 rounded-lg bg-[#0E0E10] border border-[#27272A]/40">
            <span className="w-4 h-4 rounded bg-indigo-950 border border-indigo-500/30 text-indigo-300 font-bold flex items-center justify-center mb-1 text-[9px]">3</span>
            <span>File transfers device-to-device</span>
          </li>
        </ol>
      </div>
    </div>
  );
}

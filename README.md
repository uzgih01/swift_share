# SwiftShare — P2P File Transfer

A browser-based peer-to-peer file transfer app built with WebRTC. Files go directly between devices — nothing is uploaded to a server.

## How it works

Two browsers connect via a short room code. A WebSocket signaling server brokers the initial WebRTC handshake (offer/answer + ICE candidates), then steps out of the way. After that, all data flows through an encrypted RTCDataChannel.

Files are chunked at 16KB, streamed across the channel, reassembled on the other end, and verified with SHA-256 before the download is triggered.

## Stack

- **Frontend**: React + TypeScript + Tailwind CSS
- **Signaling**: Node.js + Express + Socket.IO
- **Transport**: WebRTC `RTCDataChannel`
- **Bundler**: Vite

## Run locally

Node.js 18+ required.

```bash
npm install
npm run dev
```

Then open `http://localhost:3000` in two browser tabs (or two devices on the same network).

One tab creates a room and shares the code. The other tab enters it. Once both are connected, the sender picks a file and hits Send.

## Build for production

```bash
npm run build
npm start
```

## Deployment

Live demo: https://swift-share-7dn5.onrender.com/

## Notes

- No file size limit enforced in code — browser memory is the practical ceiling for very large files
- STUN servers used are Google's public ones (`stun.l.google.com`)
- SHA-256 hashing prefers `SubtleCrypto` and falls back to a pure-JS streaming implementation for non-secure contexts

# Health Cheq

Health records that survive no signal, and show any change.

An offline-first iPhone app for Thai village health volunteers making home visits with no signal.

## Run

Needs Node 24. The iPhone app also needs a Mac with Xcode 27.

```bash
npm install
cp .env.example .env.local   # then fill in VITE_ALCHEMY_URL (a Base Sepolia RPC URL)
npm run dev                  # develop in the browser
npm run build && npx cap sync ios && npx cap open ios   # then press Run in Xcode
```

© 2026 Thanaphat Chatsungnoen. Licensed under AGPL-3.0-only, see LICENSE.

# Health Cheq

Health records that survive no signal, and show any change.

An offline-first iPhone app for Thai village health volunteers making home visits with no signal.

## Demo

Tap **Load demo data** on the empty Patients screen for five made-up patients. [DEMO.md](DEMO.md) has every tap of the 90-second demo.

## Nearby phones

With no internet, phones that are close to each other swap signed fingerprints of their records over Bluetooth and Wi-Fi, and the first one that gets internet anchors them all. Only the fingerprint is sent, never patient data. Both apps must be open. iPhone app only.

## Contract

`HealthCheqAnchor` on Base Sepolia (a test network): [`0xc83AC3272482E2BCf2Ad15B819578C499F9Fb005`](https://sepolia.basescan.org/address/0xc83AC3272482E2BCf2Ad15B819578C499F9Fb005#code)

It stores the hash of the newest record and the number of records. No patient data goes on-chain.

```bash
git submodule update --init   # forge-std, for the tests
cd contracts && forge test
```

## Run

Needs Node 24. The iPhone app also needs a Mac with Xcode 27.

```bash
npm install
cp .env.example .env.local   # then fill in VITE_ALCHEMY_URL (a Base Sepolia RPC URL) and VITE_CONTRACT_ADDRESS
npm run dev                  # develop in the browser
npm run build && npx cap sync ios && npx cap open ios   # then press Run in Xcode
```

© 2026 Thanaphat Chatsungnoen. Licensed under AGPL-3.0-only, see LICENSE.

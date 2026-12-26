# Health Cheq

Health records that survive no signal, and show any change.

An offline-first iPhone app for Thai village health volunteers making home visits with no signal.

## Demo

Tap **Load demo data** on the empty Patients screen for five made-up patients. [DEMO.md](DEMO.md) has every tap of the 90-second demo.

## Nearby phones

With no internet, phones that are close to each other swap signed fingerprints of their records over Bluetooth and Wi-Fi, and the first one that gets internet anchors them all. Only the fingerprint is sent, never patient data. Both apps must be open. iPhone app only.

## Threat model

| Protected | How |
|---|---|
| Records on a lost or copied phone | AES-256-GCM. The key is made from the passphrase and stays in memory while the app is unlocked |
| History up to the last anchor | Changing, removing or reordering a record breaks the chain or no longer matches the fingerprint on Base Sepolia |
| Patients' privacy on-chain and nearby | Only fingerprints, record counts and random device IDs are sent, never patient data, not even encrypted |

| Not protected | Why |
|---|---|
| Records that aren't anchored yet | Someone who controls the phone can rebuild the chain from that point with new, valid signatures |
| A forgotten passphrase | Nobody can recover it, so the records can't be read again |
| A rooted phone, or one taken while unlocked | The key is in memory and the records are on screen |
| An exported FHIR file | It is plain text, so anyone who gets it can read it |
| A weak passphrase | Someone with a copy of the storage, or of an exported chain file, can keep guessing. The app asks for 8 characters or more |
| Whether a record was true | The chain shows that a record changed, not that it was right when it was saved |

**One limit to know:** someone who rewrites the chain *and* deletes the app's saved anchors still passes Verify inside the app. Only Basescan, or another phone that holds the fingerprint, shows it.

## Known limits

- **Nearby phones:** the first key seen for a device ID is trusted, so a hostile phone that arrives first can claim another phone's ID. Strangers nearby can add witness records to the chain. At most 20 fingerprints are held for others, and older ones make room even if they aren't anchored yet.
- **Nearby phones after auto-lock:** the app may stay visible to other phones, under its random ID, until it is unlocked again.
- **Anchor account:** its key is stored unencrypted on the phone and survives "Forget all data". It holds test ETH only. A real version would use a relayer.
- **Stuck anchor:** if a transaction was signed but never sent, and network fees then rise a lot, anchoring waits until they drop. No records are lost.
- **Times** come from the phone's clock, so a wrong clock gives wrong times.
- **Corrections** work for visits, not for a patient's name, birth year or village.
- **Names and villages** have no length limit. A pasted text of about 100,000 characters isn't saved.
- **App switcher:** iOS may show the last screen there, patient names included.
- **No Content Security Policy yet.** Typed text is always shown as text, never run as code.

## Export for a clinic

**Export for clinic** on a patient, or **Export all patients** on Sync, writes two files and opens the share sheet. It works offline. The app sends nothing itself: the volunteer confirms first and picks where the files go.

- `healthcheq-fhir-<date>.json`: a [FHIR R4](https://hl7.org/fhir/R4/) Bundle a clinic system can import. **Names and readings are in plain text.**
- `healthcheq-chain-<date>.json`: the whole chain, still encrypted, for every patient on the phone. With the clinic passphrase, someone can check the values against the chain.

The FHIR file links to the chain, but it isn't signed. A record that can't be read is left out, and the app says so. A value that a correction removed isn't in the file.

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

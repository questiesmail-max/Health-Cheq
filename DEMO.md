# The 90-second demo

All patients are made up. Never enter a real person's data.

## Clean reset (about 1 minute, needs internet)

1. Force-quit Health Cheq and open it again.
2. Tap **Forgot passphrase?** → **Forget all data** → **Yes, forget all data**. This deletes every record on the phone.
3. Create a new passphrase, then tap **Load demo data**.
4. Wait for the strip at the top to say **Online · 0 pending**. If it doesn't after 10 seconds, tap **Sync** → **Anchor now**.

The anchor account and its test ETH survive the reset.

## Before going on stage

- [ ] Auto-Lock is set to Never (Settings → Display & Brightness)
- [ ] A Focus is on, so no notifications appear
- [ ] Battery is over 50%, and the phone is on the cable
- [ ] Low Power Mode is off
- [ ] Wi-Fi is off, mobile data is on
- [ ] QuickTime Player → New Movie Recording shows the phone on the projector
- [ ] The app is unlocked on **Patients**, and the strip says **Online · 0 pending** (it locks after 15 idle minutes)
- [ ] **Sync** shows no "too low" warning under **Anchor account**
- [ ] The backup clip is open in a second window

## The taps

| Second | Tap | What the audience sees |
|---|---|---|
| 0:00 | Nothing: stay on **Patients** | Five patients, Mae Ploy on top |
| 0:05 | Control Center → airplane mode on, then close it | The strip turns orange: **Offline · 0 pending** |
| 0:12 | **Mae Ploy** → **Add visit** | An empty visit form |
| 0:18 | Type 162, 98 and pulse 84. Scroll down, **Save visit** | |
| 0:28 | Nothing: point at the screen | "Saved · encrypted · chained" and **Offline · 1 pending** |
| 0:38 | **Verify** | "All 16 records intact" |
| 0:45 | Tap the grey check mark (top right) five times quickly, then **Tamper (demo)** | The demo buttons appear at the bottom |
| 0:52 | **Verify now** | Red: "Record #13: Content changed" |
| 1:02 | **Undo tamper** | It checks again by itself: "All 16 records intact" |
| 1:08 | Control Center → airplane mode off, then **Sync** | **Online · 0 pending** when the anchor is confirmed |
| 1:18 | **View on Basescan** | The transaction on the public blockchain |
| 1:28 | Stop | |

The numbers 16 and #13 are for a clean reset with one visit added. They grow by one for every extra visit.

## With the nearby phone (adds about 15 seconds)

The Mac plays a second volunteer who has internet. Skip this part if it failed in rehearsal: the taps above work without it.

**Set up once:** in Xcode, choose **My Mac (Designed for iPad)** and press Run. Create a passphrase in the app on the Mac, open **Sync**, and send a little test ETH to its anchor account. Allow **Local Network** on both devices when asked.

**Before every run**

- [ ] The app on the Mac is unlocked on **Sync**, and its strip says **Online · 0 pending**
- [ ] On the iPhone, Auto-Join is off for every Wi-Fi network it knows, or it goes online by itself
- [ ] Airplane mode on, then Wi-Fi and Bluetooth off, then airplane mode off. The iPhone remembers this, so airplane mode now turns both off
- [ ] Both apps stay open on screen: nearby phones only find each other while the app is open

**Instead of 1:08 to 1:28**

| Tap | What the audience sees |
|---|---|
| iPhone: Settings → turn on Wi-Fi and Bluetooth, join no network. Leave airplane mode on. Back to the app, **Sync** | Still **Offline**, then **Nearby phones: 1** |
| iPhone: **Last sent** | The exact bytes that left the phone: a fingerprint, no patient data |
| Mac: nothing | "Saw … at record #15", then **Anchored for them** |
| Mac: **Anchored for them: view on Basescan** | The iPhone's fingerprint on the public blockchain, sent while the iPhone was offline |

Each phone also saves what it saw as a **Witness** record. So after this part the iPhone has one more record and shows **2 pending** until it is online itself. #15 is for a clean reset with one visit added.

## If something goes wrong

| Problem | Do this |
|---|---|
| Still **Offline** 10 seconds after airplane mode is off | Turn on Wi-Fi to join the backup hotspot. The app anchors by itself. |
| Online, but still **1 pending** | Keep talking about the 32 bytes. Tap **View on Basescan** anyway: until the new anchor is confirmed, it opens the one made when the demo data was loaded. |
| No anchor opens on the phone | On the laptop, open [this earlier anchor from the iPhone](https://sepolia.basescan.org/tx/0x992df45f9376d4b4b153f5336a4c836b9fe3621c261b5de0e723258465bc3921). |
| The app closed or locked | Open it and unlock. Nothing is lost. If it was tampered, open **Verify** and tap the check mark five times: **Undo tamper** is still there. |
| **Nearby phones** stays 0 | Check that Wi-Fi and Bluetooth are on and both apps are open and unlocked. After 10 seconds, turn airplane mode off instead and carry on from 1:08. |
| The Mac says **Held until this phone has internet** | The Mac is offline or its anchor account is empty. Turn airplane mode off on the iPhone instead. |
| The phone or projector freezes | Play the backup clip. |

## Web backup

In a browser, the demo buttons also have **Simulate offline**, which replaces airplane mode. The iPhone app doesn't show it.

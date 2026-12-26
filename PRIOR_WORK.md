# Prior work disclosure: Health Cheq

ETHChiangmai & Longevity Hackathon 2026 · hacking starts 9:30 AM, 26 Dec 2026 (Chiang Mai time)

The organizers allow research, screen mockups and a written design before the event, as long as they are listed here. Everything below is done before 9:30 AM on 26 Dec. **No project code is written before the event.** The `health-cheq` repo will be created empty at the start of hacking, and every line of code in it will be written during the hackathon.

## Written design

| Date | Item | What it is |
|---|---|---|
| 10 Dec | `PLAN.md` | Project idea, architecture, a 10-line Solidity contract sketch and a TypeScript record type (written by hand as design; the real contract and types are written again at the event, not pasted), demo script, judge Q&A, cut list |
| 10 Dec | `STATUS.md` | Milestone checklist and schedule |
| 10 Dec | `SETUP.md` | List of tools to install |
| 10 Dec | `QUESTIONS.md` | 145 multiple-choice design questions and the answers I picked |
| 10 Dec | `BUILD_PROMPT.md` ("Health Cheq: prompt pack") | The written design as prompts for Claude Code: product decisions, screens, data format, crypto choices and milestone order. Contains no code. Also kept in Notion. |
| 10 Dec | Project spec v2 (section of `BUILD_PROMPT.md`) | Problem, target users and end-to-end flow, merged into the prompt pack. Adopted optional blood glucose, the "Chain Inspector" name and a simulated-offline switch for the web backup. Text only. |
| 10 Dec 2026 | `Health-Cheq-Prompt-Pack.pdf` and `Health-Cheq-Notion-import.zip` | The same prompt pack as a labelled PDF and as Notion pages. **Written text made on 10 Dec 2026**: design and instructions only, no project code. Two small throwaway scripts outside the project were used only to format these documents; they are not part of the app. |
| 10 Dec | `images/workflow.png` | Diagram of my build workflow |
| 11 Dec | `images/workflow.html`, `images/workflow.pdf` | The same workflow diagram as a printable page. Document only, no app code |
| 11 Dec | Revision of `BUILD_PROMPT.md`, `PLAN.md`, `STATUS.md`, `SETUP.md` + `PROMPT_AUDIT.md` | Prompt-pack audit: exact skill names, one record type and contract name across all docs, decrypt-failure and secret-handling rules, QR witness payload, Foundry setup. Text only, no code. Pre-audit copies in `backup/2026-12-11-before-audit/`. |
| 11 Dec | Offline mesh design: new EV-MESH prompt and Spike D in `BUILD_PROMPT.md`; matching updates to `PLAN.md`, `STATUS.md`, `PITCH.md` | Written design inspired by the public BitChat whitepaper (nearby phones relay signed chain fingerprints over Apple's Multipeer Connectivity). Replaces the QR witnessing stretch. Text only, no code. Earlier copies in `backup/2026-12-11-before-mesh/`. |
| 11 Dec | Mesh prompt revision after Spike D: `BUILD_PROMPT.md` (EV-MESH), `PITCH.md`, `STATUS.md` | The second device is now my Mac. Text only, no code. |
| 11 Dec | Rebuilt `Health-Cheq-Prompt-Pack.pdf`, the Notion import zip and the Notion pages | Same text as the updated prompt pack (offline mesh added). Written text only; throwaway scripts outside the project formatted it. |
| 11 Dec | `PRE_EVENT_PROMPT.md` | Starter prompt for the prep sessions: project summary, organizer rules, work order R1–R6. Text only, no code. |
| 15 Dec | `BUILD_PROMPT.md` (new EV-FHIR prompt, small edits to HARD RULE 3 and the M1 slot), `STATUS.md` | Written design for an optional FHIR R4 export so clinic systems can import records: resource mapping, file format, safety rules, tests, and a design-only note on pushing to a clinic server. Text only, no code. Earlier copies in `backup/2026-12-15-before-fhir/`. |
| 15 Dec | `PITCH.md`, `Health-Cheq-Prompt-Pack.pdf`, `Health-Cheq-Notion-import.zip`, `notion-export/` | One line in `PITCH.md` softened (FHIR export is roadmap; the on-chain fingerprint checks an anchored history). The PDF and the Notion import were rebuilt from the updated prompt pack (team update and EV-FHIR added). Written text only; two throwaway scripts outside the project formatted them. |
| 15 Dec | `BUILD_PROMPT.md` (EV-0 step 6 and "How to use" step 3), PDF and Notion import rebuilt again | Added an optional step that writes the P00 text into a git-ignored `CLAUDE.md` at the event. Text only, no code. Earlier copies in `backup/2026-12-15-before-claudemd/`. |
| 17 Dec | `BUILD_PROMPT.md` (P00, EV-H, new U5), `STATUS.md`, `PROMPT_AUDIT.md` | Re-audit of the prompt pack with SkillEvaluator; added which gstack skills Claude may use at the event and a prompt for Microsoft SkillOpt. Text only, no code. Earlier copies in `backup/2026-12-17-before-gstack/`. |
| 17 Dec | `BUILD_PROMPT.md` (P00, R3, EV-M2, EV-M3, EV-H), `PRE_EVENT_PROMPT.md`, `SETUP.md`, PDF and Notion import rebuilt | Fixed the re-audit findings: which record the tamper demo may touch, the path to `forge`, what to fix before the freeze, team facts. Text only, no code; throwaway scripts outside the project formatted the PDF and zip. Earlier copies in `backup/2026-12-17-before-audit-fixes/`. |
| 17 Dec | `BUILD_PROMPT.md`, `PLAN.md`, `STATUS.md`, `SETUP.md`, `PROMPT_AUDIT.md`, PDF and Notion import rebuilt | Fixed 16 findings from a third review: how records are saved and hashed, anchor checks, stage setup, timetable, accounts and skills. The save and hash problems were found with small throwaway test scripts kept outside the project and not reused. Text only, no project code. Earlier copies in `backup/2026-12-17-before-swarm-fixes/` |
| 17 Dec | `health-cheq-hackathon-workflow.html` (in the `HEALTH_CHEQ` folder) | Two printable workflow diagrams made from `PLAN.md`, `STATUS.md` and the prompt pack: who does what over the 24 hours, and the loop for each milestone. Drawn with Claude Code; a throwaway script outside the project laid them out. The HTML only shows the diagrams; it is not app code |

## Research

| Date | Item | What it is |
|---|---|---|
| 11 Dec | `RESEARCH.md` | อสม. network, rural connectivity, Thailand's PDPA, prior art, five stage numbers and pitch corrections, with a source link on every number (prompt R1) |
| 11 Dec | `research-data/` | Research notes (`notes/`, 5 files) and 19 official data tables from Thai government sources (`raw/`: CSV, XLSX, JSON, one PDF), each with a `.source.txt` giving its URL and retrieval date. Data only, no code. |

## Mockups

| Date | Item | What it is |
|---|---|---|
| 11 Dec | Sample screens (`~/hackathon-spikes/mockups/`) | Static SwiftUI mockup with fake data, shown in the iOS Simulator and kept outside the repo; 14 screenshots in `shots/`. The event app is React, so no code is reused (prompt R2) |
| 11 Dec | `DESIGN_TOKENS.md` | Written design: colours with contrast figures, type sizes, layout, badge and copy rules from the R2 review. Text only, no code |

## Toolchain practice and throwaway spikes (none of this code is in the repo)

| Date | Item | What it tested | Result |
|---|---|---|---|
| 10 Dec | Xcode test app | That Xcode and the iOS Simulator work on my Mac | Ran in the simulator, then deleted |
| 11 Dec | Spike B: keys (`~/hackathon-spikes/spike-b-keys/`) | Does a non-extractable ECDSA key survive force-quitting the iPhone app? | iOS Simulator (iOS 27.2, Capacitor 9): **pass**. The key loaded from IndexedDB after 2 force-quits, same public key, private key not exportable, sign + verify passed. Real iPhone 16, 12 Dec: **pass** (same public key after force-quit). 42 lines of throwaway JS; no code reused |
| 11 Dec | Spike A: offline (`~/hackathon-spikes/spike-a-offline/`) | Does a Capacitor + Dexie app save and reload data in airplane mode? | iOS Simulator (iOS 27.2, Vite + React + Dexie + Capacitor 9): **pass**. Rows saved to Dexie were still there after 2 force-quits. `navigator.storage.persist()` returned false in the app. Airplane-mode run on the real iPhone 16, 12 Dec: **pass** (both rows kept after force-quit; checked by hand). 38 lines of throwaway JSX; no code reused |
| 11 Dec | Spike D: mesh (`~/hackathon-spikes/spike-d-mesh/`) | Can two devices find each other and swap a string with Multipeer Connectivity? | Mac ↔ iOS Simulator (iOS 27.2) on the same Mac: **pass**, each received the other's string. Real iPhone 16 ↔ Mac: **pass**, the Mac received the iPhone's string. Repeated with the iPhone in airplane mode (Wi-Fi + Bluetooth on, no network joined; phone setup done by hand), Mac still online: **pass**. About 65 lines of throwaway Swift; no code reused |
| 11 Dec | Spike C: chain (`~/hackathon-spikes/spike-c-chain/`) | One `anchor()` transaction on Base Sepolia, plus its gas cost | **Pass** on Base Sepolia. Throwaway 11-line `SpikeAnchor` deployed with Foundry 1.10.1 to `0x0D40…A728`; one `anchor()` tx sent with viem from a burner key ([tx](https://sepolia.basescan.org/tx/0x50e8d8e1c4ca5ce6cb3e8d5c3d6de59377f8664aba412f8e942314aaafe74e4e)). Gas used 24,206 at 0.0061 gwei, total 0.000000149 testnet ETH incl. L1 fee. Public RPC only, no accounts. Testnet wallets and contract are not reused at the event |
| 17 Dec | Blank signing test (`~/hackathon-spikes/blank-sign-test/`) | Does a new app still install on the iPhone with a free Apple ID, after deleting the three spike apps? | Built, signed, installed and opened on the iPhone 16, then deleted from it. A one-line blank app; nothing from it is reused |
| 18 Dec | Contract verification test (Spike C's contract, `~/hackathon-spikes/spike-c-chain/`) | Can a contract's source be verified on Base Sepolia without a paid key? | **Pass** with Sourcify (`exact_match`, no key needed) and with Etherscan (free key). The 11-line throwaway `SpikeAnchor` source at `0x0D40…A728` is now public on both. No new code; nothing from it is reused |

## Pitch

| Date | Item | What it is |
|---|---|---|
| 11 Dec | `PITCH.md`: slide outline and demo script | Written text only: a 5-slide outline with spoken lines, a 90-second live demo script, a 2-minute video script with timestamps, a 10-answer Q&A practice sheet and the roadmap (prompt R4). The Base mainnet gas price and ETH price for the cost line were read from public sources on 11 Dec. The final deck and demo video will be made during the event. |
| 11 Dec | Practice deck and two slide diagrams (`~/hackathon-spikes/pitch-practice/`) | Throwaway rehearsal drafts kept outside the repo: a 5-slide .pptx and the slide 3 and slide 4 diagrams, made with two small throwaway scripts. Nothing from that folder is in the submission; the final deck and diagrams will be rebuilt from scratch at the event. |
| 12 Dec | `R6_DRILL.md` | Judge Q&A rehearsal notes, text only |
| 13 Dec | `Health-Cheq-Ben-Brief.pdf` (+ `.html`) | Written brief and speaking script for my teammate Phoomphat Jaisin (Ben), made from `PITCH.md`, `R6_DRILL.md` and the prompt pack. Text and simple boxes only; it also prints the 10-line contract sketch from `PLAN.md`. The HTML is only for printing this document, not app code |
| 13 Dec | `PITCH.md`, `R6_DRILL.md` | Updated for two speakers (me and Phoomphat Jaisin), with two wording fixes. Text only. Earlier copies in `backup/2026-12-13-before-team/` |
| 13 Dec | `BUILD_PROMPT.md` | Prompt pack updated for a two-person team. Text only. Earlier copy in `backup/2026-12-13-before-team/` |
| 14 Dec | `SOLO_SCRIPT.md` | 10-minute solo presentation script, in case I present alone. Written text only |
| 14 Dec | `Health-Cheq-Solo-Cards.pdf` | Shorter solo script as printable cue cards. Written text only; a throwaway script outside the project laid it out |
| 16 Dec | `Health-Cheq-Team-Overview-EN` and `-TH` (.pptx, .pdf), `health-cheq-overview.html` (in the `HEALTH_CHEQ` folder) | Team overview slides in English and Thai: the problem, the planned flow and the roadmap, with drawn example screens. The HTML only shows these slides; it is not app code. Not used in the submission: the final deck is built at the event |
| 17 Dec | Same overview slides, slide 6 | Wording corrected: it said the prototype was already built. Nothing is built before the event |
| 17 Dec | `Health-Cheq-Team-Script.pdf` | Speaking script for two people, made from `PITCH.md`. Text only |
| 17 Dec | `PITCH.md`, `SOLO_SCRIPT.md`, `R6_DRILL.md`, `Health-Cheq-Ben-Brief`, `Health-Cheq-Team-Script.pdf`, `Health-Cheq-Solo-Cards.pdf` | Spoken lines reworded, then the demo steps, the cost per sync and the stage setup corrected. Text only |
| 18 Dec | `PITCH.md`, `SOLO_SCRIPT.md`, `PLAN.md`, `STATUS.md`, `BUILD_PROMPT.md` (R4, EV-M4), `Health-Cheq-Ben-Brief`, `Health-Cheq-Team-Script.pdf`, prompt pack PDF and Notion import rebuilt | The demo now reconnects on the iPhone's own mobile data, with the hotspot as backup. Text only, no code. Earlier copies in `backup/2026-12-18-before-own-data/` |
| 22 Dec | `BUILD_PROMPT.md`, `PLAN.md`, `STATUS.md`, `PITCH.md`, `PRE_EVENT_PROMPT.md`, Ben's brief, prompt pack PDF, `tools/build_pack.py` (makes the PDF), Notion pages and import | Fourth audit: a clock, a safer deadline, faster reconnect, and new prompts R7, EV-PRE and U6. Text only. Earlier copies in `backup/2026-12-22-before-fourth-audit/` |
| 24 Dec | `BUILD_PROMPT.md` (P00, EV-0, EV-M3, EV-SUB), `PLAN.md`, `QUESTIONS.md`, `PITCH.md`, `tools/build_pack.py`, both briefs, prompt pack PDF, Notion pages and import | Licence changed from MIT to AGPL-3.0, copyright lines added. Text only. Earlier copies in `backup/2026-12-24-before-copyright/` |
| 22 Dec | `Health-Cheq-Judge-QA-Thanaphat` (HTML and PDF) | Judge questions and practice answers for Thanaphat, from `PITCH.md`, `R6_DRILL.md` and `PLAN.md`. Text only |
| 22 Dec | Throwaway technical checks, outside the repo | An empty Vite + Capacitor scaffold built once to test package versions, and small scripts for network timeouts, transaction hashes, a secret check and git recovery. Nothing from them is reused |
| 18 Dec | `GRANTS.md`, `PROPOSAL_depa.md` (in the `HEALTH_CHEQ` folder) | Funding shortlist and a draft grant proposal to depa. Text only, no project code |
| 24 Dec | `Health-Cheq-Roadmap`, `Health-Cheq-Roadmap-Diagram`, `Health-Cheq-SWOT` (each HTML and PDF) and `Health-Cheq-Plan-English.pdf` (in the `HEALTH_CHEQ` folder) | Plan for after the hackathon: a seven-phase roadmap, the same plan as a diagram and a SWOT analysis, in Thai and English. The last PDF holds the English pages only. Text and diagrams only, no project code; the HTML only shows these documents |
| 19–20 Dec | `Health-Cheq-Thanaphat-Cards.pdf` (19 Dec), `Health-Cheq-Ben-Pocket-Cards.pdf` and `Health-Cheq-Thanaphat-Pocket-Cards.pdf` (20 Dec) | Printable speaking cards for the two of us: spoken lines and demo steps. Written text only, no code |

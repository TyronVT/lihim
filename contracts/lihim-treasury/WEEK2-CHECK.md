# Week 2 Testnet check: sealed approvals

SOW, Deliverable 2 (Jira LIH-10, LIH-11, LIH-12). Run on 2026-12-08 against Stellar Testnet, with test XLM only.

**Result: every step and every refusal behaved as designed.** Two proposals ran on a 2-of-3 treasury. One was approved by sealed votes and paid out. The other was rejected because one member never revealed.

The SOW asks D2 for source, a test log and a feature checklist; the checklist is [D2-CHECKLIST.md](D2-CHECKLIST.md). This Testnet run is extra evidence that the same code behaves the same way on a live network.

## Setup

- Script: [`scripts/week2-check.mjs`](scripts/week2-check.mjs). It uses `@stellar/stellar-sdk` 17.3.0 and fresh friendbot-funded keys. To reproduce, see the header of the script. It takes about four minutes, most of it waiting for the two windows.
- The script has its own JavaScript `commitment()` and first checks it against [`test-vectors/commitment.json`](test-vectors/commitment.json). The Rust tests check the contract against the same file.
- Token: the native XLM Stellar Asset Contract, `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.
- LihimTreasury: [`CBEMANKAWTSUFGDDXEWK6ZGYUBSRGSVMVW3YDBP6BQKNRXYMOG6ONYNL`](https://stellar.expert/explorer/testnet/contract/CBEMANKAWTSUFGDDXEWK6ZGYUBSRGSVMVW3YDBP6BQKNRXYMOG6ONYNL).
  - M = 2 of 3 members. Voting window 90 seconds, reveal window 90 seconds.
  - Built from this branch. The wasm hash `eb40fceeaaba7105ea7c09b1c4473cbcd9436556c4eb9a8a2a092c517f403514` was confirmed equal to the local release build with `stellar contract fetch`, and `scripts/check-spec.sh` passes on the fetched wasm.
- Member A: `GA3WQR52KC4ZTQKD576HI4PEMJHVGFLXYGLXNRB35S4ZGPU7RB4CRFNG`
- Member B: `GCL4H3NH2J3X5F7TW65K52BVFZDRYUO2OLPRIAMRFTG6G6RNH6FP5GZI`
- Member C: `GCDBNWRJMGFCRKW6SFVSGYR4P7WKKE7DBZ7464V4TBWBNRGF4OEOZOIC`
- Outsider (not a member; the payee, and the account that calls `execute`): `GCNG2OMUPUM3AWLQDJ776I7KYBYRW4OBBYMEBK27ENXNWS6WAD2FLKFJ`

Each member is the source account of their own transactions, so every `commit` and `reveal` is signed by that member's own key.

| Step | Transaction |
|---|---|
| Upload LihimTreasury wasm | [7c8296d5…](https://stellar.expert/explorer/testnet/tx/7c8296d578dcbf3e82e7ad158873b7d4ee6632b9690773c5a48cd10e35e80bdd) |
| Deploy LihimTreasury (constructor creates the treasury) | [e5f730be…](https://stellar.expert/explorer/testnet/tx/e5f730be4e63cae48d9d75d010fb57e6e3ac35f94cef3f0aff50e9598672da44) |
| A deposits 10 XLM | [500fdf5e…](https://stellar.expert/explorer/testnet/tx/500fdf5e26ea0bf6700406a8dae199654a74be9b7a5dad9715553f073938f975) |
| A proposes 5 XLM to the outsider (proposal 1) | [7a98e7f6…](https://stellar.expert/explorer/testnet/tx/7a98e7f6611aa0d90a0e921e2eea69acb904a242d293e73987f73faed1ead271) |
| A proposes another 5 XLM (proposal 2) | [0d18f7a3…](https://stellar.expert/explorer/testnet/tx/0d18f7a361cc429d52c0f7eeebcdaf301cb76a71ea77ba164f20eabf2dad5921) |

## Proposal 1: approved by sealed votes, then paid

A and B vote to approve and C votes to reject. Nobody can tell which is which until the reveals.

| Step | Transaction | Measured |
|---|---|---|
| A commits | [6952647a…](https://stellar.expert/explorer/testnet/tx/6952647a12aab2ad1e56ec7427b4664c90316bfe97cf45361aaba1e925be9b7f) | |
| B commits | [6088b26f…](https://stellar.expert/explorer/testnet/tx/6088b26fcb92f88addc631bb9a39e04ea0a01be854afee013bf25fdb6712d63e) | |
| C commits | [84746f42…](https://stellar.expert/explorer/testnet/tx/84746f428f12cfc800113810f866150cffa453b2784c7211013daacf2e127e9c) | `proposal(1)`: 3 commitments, 0 approvals, 0 rejections, `Voting`. `vote(1, member)` is a 32-byte commitment for all three |
| (voting window closes) | | |
| A reveals approve | [b935c775…](https://stellar.expert/explorer/testnet/tx/b935c775ffc683141ecf311d8f952799e1484accff3dace28915bfff9f907e3b) | `Revealing`: 1 approval of the 2 needed |
| B reveals approve | [22e7ade6…](https://stellar.expert/explorer/testnet/tx/22e7ade61bb19ea722aeac6e453870788ddd011c16035ffd238b4736cd81ad53) | `Approved`. This transaction also emits `approved` |
| Outsider executes | [71b322cb…](https://stellar.expert/explorer/testnet/tx/71b322cbd8daf129372e37c63814a208b601e8751987df183c0d189ea7876dc5) | Treasury balance 10 XLM → 5 XLM, outsider is paid 5 XLM |
| C reveals reject | [a83ae88d…](https://stellar.expert/explorer/testnet/tx/a83ae88d6295301dd8e7e3a66752e083fdd2659f9e28ae4552fe2b9f325ebfed) | Recorded: 2 approvals, 1 rejection. Status stays `Executed` |

This is also the first time the treasury's own outbound path ran on Testnet: `execute` calling `SAC.transfer` with the treasury as sender, from an account that is not a member. In Week 1 that path could only be covered by unit tests. Until D3 adds the execution delay, an approved proposal can be executed straight away.

## Proposal 2: one member never reveals

A and B both commit an approval. Only A reveals. B's commitment is an abstention, so the proposal has one approval of the two it needs.

| Step | Transaction | Measured |
|---|---|---|
| A commits | [11b9abf8…](https://stellar.expert/explorer/testnet/tx/11b9abf8c29234e04c2d13e916190bf783b7279c8b7451836e6899d5199a9738) | |
| B commits | [1efc4a8f…](https://stellar.expert/explorer/testnet/tx/1efc4a8f9e273aa1babfa92bbfedb2ca560306b7b708c86e4853a4f279b8e047) | |
| (voting window closes) | | |
| A reveals approve | [3a0a8159…](https://stellar.expert/explorer/testnet/tx/3a0a815937f1920da73344a4d273eacf13409be86e2e6d35b208a5357bf7c0eb) | `Revealing` |
| (reveal deadline passes) | no transaction | `Rejected`: 2 commitments, 1 revealed approval, 1 abstention. Treasury still holds 5 XLM |

No transaction marks the rejection. Settlement is lazy: `proposal(2)` resolves the status from the stored counts and the ledger time.

## Refusals on the live contract

Each call below was simulated against the deployed contract at the point in the run where it applies, and was refused with the expected contract error. A refused call is never sent, so these have no transaction.

| # | Refusal | When | Result |
|---|---|---|---|
| 2 | Non-member commit | voting open | `Error(Contract, #306)` NotMember |
| 3 | Double commit by A | voting open | `Error(Contract, #310)` AlreadyCommitted |
| 5 | Reveal before the window closes | voting open | `Error(Contract, #312)` RevealNotOpen |
| 4 | Commit after the window (C on proposal 2) | reveal phase | `Error(Contract, #311)` VotingClosed |
| 6 | Reveal with the wrong choice | reveal phase | `Error(Contract, #316)` CommitmentMismatch |
| 6 | Reveal with the wrong salt | reveal phase | `Error(Contract, #316)` CommitmentMismatch |
| | Reveal without a commitment | reveal phase | `Error(Contract, #314)` NotCommitted |
| 7 | Execute with 1 revealed approval of 2 (both proposals) | reveal phase | `Error(Contract, #309)` NotExecutable |
| | Second reveal by B | after B's reveal | `Error(Contract, #315)` AlreadyRevealed |
| | Reveal after the deadline (B on proposal 2) | after the deadline | `Error(Contract, #313)` RevealClosed |
| 7 | Execute the rejected proposal 2 | after the deadline | `Error(Contract, #309)` NotExecutable |

The numbers are the SOW's refusal cases, as in [D2-CHECKLIST.md](D2-CHECKLIST.md).

## Not covered on Testnet

All three members here are G accounts. A contract-account member committing and revealing through its own `__check_auth` is covered by the unit test `contract_account_member_commits_and_reveals_through_check_auth`, and contract-account authorization on Testnet was shown in [WEEK1-CHECK.md](WEEK1-CHECK.md).

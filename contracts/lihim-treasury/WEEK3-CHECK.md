# Week 3 Testnet check: spending safeguards

SOW, Deliverable 3 (Jira LIH-13, LIH-14, LIH-15, LIH-16). Run on 2026-12-15 against Stellar Testnet, with test XLM only.

**Result: every step and every refusal behaved as designed.** Five proposals ran on a 2-of-3 treasury, all approved by sealed votes. One was paid after its delay despite a cancel vote, one was refused for the cap and paid in the next period, one was cancelled, one changed the treasury's settings, and one expired.

The SOW asks D3 for source, passing tests and a checklist that maps each safeguard and refusal case to its test; that is [D3-CHECKLIST.md](D3-CHECKLIST.md). This Testnet run is extra evidence that the same code behaves the same way on a live network.

## Setup

- Script: [`scripts/week3-check.mjs`](scripts/week3-check.mjs). It uses `@stellar/stellar-sdk` 17.3.0 and fresh friendbot-funded keys. To reproduce, see the header of the script. It takes about ten minutes, most of it waiting for the windows, the delay, the spend period and the expiry.
- Token: the native XLM Stellar Asset Contract, `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.
- LihimTreasury: [`CCFNQTBE6TTGXDK6UAGGY5GCNVUBTJGC7L3VUZ6NY333HYHLCD3Q5GM4`](https://stellar.expert/explorer/testnet/contract/CCFNQTBE6TTGXDK6UAGGY5GCNVUBTJGC7L3VUZ6NY333HYHLCD3Q5GM4).
  - M = 2 of 3 members, cancel quorum 2. Spending cap 6 XLM per 7-minute period. Voting and reveal windows 2 minutes each, execution delay 1 minute, expiry 5 minutes. The durations are short so the run fits in ten minutes; the contract allows up to a year for each.
  - Built from this branch. The wasm hash `78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094` was confirmed equal to the local release build with `stellar contract fetch`, and `scripts/check-spec.sh` passes on the fetched wasm.
- Member A: `GCV7UT6C5E3DZ7WO2ASZJVYTJYJSBE3EN3LT7ZOGOLNHRY77YXHVYVM6`
- Member B: `GDSM6JXQSJAUJX7ARV3424OY7GYENVKNS22SAKHNWFHYK7FSVD6YOIVZ`
- Member C: `GBBSI43JRLTR2J2ZSLJACIM7YCYZO44PMJLFCTDPXFBBVF23AXMCXAUU`
- D (added by the config change; never signs): `GCOBA6LMSHZK42AVNRKFJZ5VPYLN53OTMUBA6NUEN3KQNPNGHIJZL3M4`
- Outsider (not a member; the payee, and the account that calls `execute`): `GBBSD3DOES3JWVXOJOVNBPGZ4RVM27E23YFS2XZXOCFFHY2PNSAQVYE5`

Each member is the source account of their own transactions, so every `commit`, `reveal` and `cancel` is signed by that member's own key.

| Step | Transaction |
|---|---|
| Upload LihimTreasury wasm | [04d99ad7…](https://stellar.expert/explorer/testnet/tx/04d99ad7b9e333839ea4866fdddf321976d1b06748145c57cf74f58b2d2922e3) |
| Deploy LihimTreasury (constructor creates the treasury and opens the first spend period) | [90833d4b…](https://stellar.expert/explorer/testnet/tx/90833d4b3208c12e0dd9cb2b6ab063924a3130fadb4d1fc672dc77015a6563d2) |
| A deposits 20 XLM | [edf893b5…](https://stellar.expert/explorer/testnet/tx/edf893b5c4db17ba0eca376c0855af0a486a2013df484b3bd32001b36e16b821) |
| A proposes 5 XLM to the outsider (proposal 1) | [fa6d32f9…](https://stellar.expert/explorer/testnet/tx/fa6d32f9a3aad6ef38ddf9acf074c581ff3bebb934f58f003e0222e7d0af1cb2) |
| A proposes 3 XLM (proposal 2) | [392ffa4b…](https://stellar.expert/explorer/testnet/tx/392ffa4b0713c52fa2dc4283cc86259bdce3d841a5084882726ee430b657962d) |
| A proposes 1 XLM (proposal 3) | [0f5615ad…](https://stellar.expert/explorer/testnet/tx/0f5615ad2c8fcbcc9027dffb20e12fe50d1fc8075c32ff3b132feabd0d361629) |
| A proposes a config change: add D, raise M from 2 to 3 (proposal 4) | [64dc57e6…](https://stellar.expert/explorer/testnet/tx/64dc57e6046608dd55e85945f895960b8fa9d1f61dbc4f767f4576727a4e310b) |
| A proposes 1 XLM (proposal 5) | [c501012c…](https://stellar.expert/explorer/testnet/tx/c501012c80cbee7c0be2bb77e3700b9ad68d9d6764d58b6ad6a33a1000f641a8) |

`spending()` right after the deposit: 0 paid, 6 XLM remaining, a 7-minute period.

## Sealed votes

A and B commit an approval on all five proposals and reveal after the voting window closes. Each B reveal is the second approval, so it approves the proposal and starts its execution delay.

| Proposal | A commits | B commits | A reveals | B reveals (approves) |
|---|---|---|---|---|
| 1 | [6c6ca0a7…](https://stellar.expert/explorer/testnet/tx/6c6ca0a73cc54dd95d68298e929a5ba696277f273a8231c66d2b282310ddacad) | [75c6eed9…](https://stellar.expert/explorer/testnet/tx/75c6eed9073733bbd431427cff16d89773e5bad49325feabb1fb58f52d162260) | [2c693f32…](https://stellar.expert/explorer/testnet/tx/2c693f32abe47a6746b8ce12d0654be08b60cb916b5d1213a03cc9e8ce84239d) | [5ba5700e…](https://stellar.expert/explorer/testnet/tx/5ba5700e4b89edf5ab110c44851ec9393a43403c616f8d57bf467d525f286e03) |
| 2 | [ccd6bba8…](https://stellar.expert/explorer/testnet/tx/ccd6bba808f471ae5d4ef15800e8e08dfba33e51efad2c1901a12d6eb5d6e952) | [ab2cc08d…](https://stellar.expert/explorer/testnet/tx/ab2cc08d5a66efa188422b0fa5668653ce3095721eb3452afcc58246b77382b3) | [867cf4b7…](https://stellar.expert/explorer/testnet/tx/867cf4b77a45aa1bcb5abdb3e59b8b724c1b0451fcbd2659f10f443df0a0625d) | [11ca210e…](https://stellar.expert/explorer/testnet/tx/11ca210ee84061265224e3a5a5c8c52f5a99857ed8a41ffc3a463288c9e8e4a9) |
| 3 | [22376c19…](https://stellar.expert/explorer/testnet/tx/22376c19802eda2f781fc4baa4ac11a9e963ee4ed35f1ec9fa60f9026442a317) | [bdcc5b3f…](https://stellar.expert/explorer/testnet/tx/bdcc5b3f1d9b5aa21def0719854f8d64d58957896c0038d07ee15a635c5082d6) | [fc985faa…](https://stellar.expert/explorer/testnet/tx/fc985faa2f84f4402f6974d8c1ed0b0b0d6730e7d3dbea2e55f1ab4d9b972f7a) | [923d5d52…](https://stellar.expert/explorer/testnet/tx/923d5d52c3faee8d465d78246b1424a07aa49d7ebdf06ccfd76a8efb3c2ac3c8) |
| 4 | [e58b7c13…](https://stellar.expert/explorer/testnet/tx/e58b7c13ae3b2af613e2ae1763a03fc19c3613a06b3a2de3d2931b2ce6dd2c19) | [51e7f2d4…](https://stellar.expert/explorer/testnet/tx/51e7f2d4512347d599983449db240f93f965993a44e9468f3565ac96c661d505) | [41c5c5a8…](https://stellar.expert/explorer/testnet/tx/41c5c5a8d945540617db464ae01d604b685bafff3b2d842eaf82d717804d9a60) | [bed3bc0b…](https://stellar.expert/explorer/testnet/tx/bed3bc0b02b138bca6f49320d2fb664a405913670d2eb3a2da65f2a93bfc46e2) |
| 5 | [0749141b…](https://stellar.expert/explorer/testnet/tx/0749141b3f889e7ded596ff9fada3de7fcd8f5d26009bc760d8d8db6b5d7b96a) | [90ad5ef0…](https://stellar.expert/explorer/testnet/tx/90ad5ef040d1921ab485ba03edaac3d127c5c450a62313250f2e02b11549011d) | [38ccaff0…](https://stellar.expert/explorer/testnet/tx/38ccaff047ea52cd48c2d6efeaf37c7621889a573acb6723259031679691ab12) | [17675221…](https://stellar.expert/explorer/testnet/tx/1767522162fb6d91f09b8a488a993d05a541dc1307b5a9a4f96941071dac7902) |

After the reveals, `proposal(id)` reads `Approved` for all five: in the execution delay.

## Proposal 1: one cancel vote, then paid after the delay

| Step | Transaction | Measured |
|---|---|---|
| C votes to cancel | [7173defa…](https://stellar.expert/explorer/testnet/tx/7173defa14e216083851ea9f53f719cd14b2e8ef1aec389df0bb1e3a219144bc) | 1 cancel vote of the 2 needed. Status stays `Approved` |
| (the delay ends) | no transaction | `Executable` |
| Outsider executes | [b7a655fc…](https://stellar.expert/explorer/testnet/tx/b7a655fce6a6a69215f8c28f2f803ae5978a8b467a2adc582de58c4d7a4d337d) | Treasury 20 XLM → 15 XLM. `spending()`: 5 XLM paid, 1 XLM remaining |

## Proposal 2: refused for the cap, paid in the next period

| Step | Transaction | Measured |
|---|---|---|
| Execute 3 XLM with 1 XLM left | refused in simulation | `Error(Contract, #318)` OverCap. Status stays `Executable` |
| (the spend period ends) | no transaction | `spending()`: new period, 0 paid, 6 XLM remaining |
| Outsider executes | [ceb5b276…](https://stellar.expert/explorer/testnet/tx/ceb5b2765353d88ff3c02ad86ef8332e1ea3d62110413b42587e10ec8167da50) | `spending()`: 3 XLM paid in the new period. Treasury holds 12 XLM |

## Proposal 3: cancelled during the delay

| Step | Transaction | Measured |
|---|---|---|
| B votes to cancel | [dbefb7cd…](https://stellar.expert/explorer/testnet/tx/dbefb7cddfb29b2c162aeb92d90e0121750bc6bb74ae1fc48286d5f808d25fd3) | 1 of 2 |
| C votes to cancel | [e34fbd74…](https://stellar.expert/explorer/testnet/tx/e34fbd74a7a1f452d38d5312a84b26b8e1782a28831d375303b5ee425a6265de) | Quorum reached: `Cancelled`, with 2 cancel votes. This transaction also emits `cancelled` |
| Execute | refused in simulation | `Error(Contract, #319)` ProposalCancelled |

## Proposal 4: configuration change

| Step | Transaction | Measured |
|---|---|---|
| Outsider executes the config change | [792eebd5…](https://stellar.expert/explorer/testnet/tx/792eebd586657aee0698d2cc84b226af82f94645df84a6805b1f62e59a18ac72) | `config()` shows M = 3; `members()` lists 4 members, D included. Emits `config_changed` |

The config change went through the same sealed vote and delay as the payments, and could have been cancelled the same way. There is no other way to change the settings: a call to `set_config` fails because no such function exists, and `check-spec.sh` confirms the deployed wasm exposes only the expected functions.

## Proposal 5: expired

Proposal 5 was approved and never executed. Five minutes after its delay ended, `proposal(5)` read `Expired`. No transaction marks it: the status is computed from the ledger time on every read. `execute` was then refused with `Error(Contract, #320)` ProposalExpired, and the treasury still held 12 XLM.

## Refusals on the live contract

Each call below was simulated against the deployed contract at the point in the run where it applies, and was refused with the expected contract error. A refused call is never sent, so these have no transaction.

| # | Refusal | When | Result |
|---|---|---|---|
| | Config change with M above the new N | at propose | `Error(Contract, #302)` InvalidThreshold |
| | Config change that swaps the token | at propose | `Error(Contract, #323)` TokenFixed |
| | Cancel vote while voting is open | voting open | `Error(Contract, #321)` CancelClosed |
| 8 | Execute proposal 1 during the delay | delay | `Error(Contract, #317)` InDelay |
| | Second cancel vote by C on proposal 1 | delay | `Error(Contract, #322)` AlreadyVotedToCancel |
| | Cancel vote by the outsider | delay | `Error(Contract, #306)` NotMember |
| 10 | Execute the cancelled proposal 3 | after cancellation | `Error(Contract, #319)` ProposalCancelled |
| | Cancel vote by B on proposal 1 after its delay | executable | `Error(Contract, #321)` CancelClosed |
| 9 | Execute proposal 2 (3 XLM) with 1 XLM left under the cap | executable | `Error(Contract, #318)` OverCap |
| 12 | Call `set_config` | after the config change | fails: no such function |
| 11 | Execute the expired proposal 5 | after expiry | `Error(Contract, #320)` ProposalExpired |

The numbers are the SOW's refusal cases, as in [D3-CHECKLIST.md](D3-CHECKLIST.md).

## Not covered on Testnet

- Long durations. The contract allows windows, delays, expiries and periods of up to a year; the run uses minutes so it finishes in one sitting. The unit tests cover the one-year bound and the boundaries of each window.
- A config change that shortens the spend period mid-period, and a member list that shrinks below a proposal's cancel quorum. Both are covered by unit tests (`shorter_period_takes_effect_from_the_next_period`, `cancel_quorum_above_the_member_count_falls_to_all_members`).
- All three voting members here are G accounts. A contract-account member voting to cancel through its own `__check_auth` is covered by the unit test `contract_account_member_cancels_through_check_auth`.

# Week 4 Testnet check: a full cycle with the CLI

SOW, Deliverable 4 (Jira LIH-20, LIH-22). Run on 2026-12-18 against Stellar Testnet, with test XLM only.

**Result: every step behaved as designed.** Using only the `lihim-treasury` CLI, a group created a treasury, funded it, approved a payment with sealed votes, waited out the delay and paid it. A second payment was approved too, but two members cancelled it during the delay and it paid nothing. All 8 commands were used.

## Setup

- Script: [`scripts/week4-check.sh`](scripts/week4-check.sh). It runs the CLI from [`packages/treasury`](../../packages/treasury/README.md) and nothing else to change the treasury. It stops at the first result that is not the expected one. It takes about seven minutes, most of it waiting.
- Treasury, made by `create`: [`CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4`](https://stellar.expert/explorer/testnet/contract/CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4). It runs the same wasm as the [Registry entry](RELEASE.md), `78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094`.
- Settings: 2 of 3 approvals, a cancel quorum of 2, a cap of 10 XLM per day, 3 minutes each to vote and to reveal, a 2-minute delay, and 1 hour to execute. The times are short so the run is short.
- Token: the native XLM Stellar Asset Contract, `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.
- Members, who each sign with their own key:
  - Alice: `GCR66SS2HBZSOWCBCMSQ3FTAGCG4KCY4FTWDIBV4Y5RUIS66R4G6TF3I`
  - Bob: `GDVEIVYZ3SEEJ2THUJZ3EMDRRNVY2BLS3BIO2MOIABLRV5DARCNVAAEA`
  - Carol: `GDQWWVTPD6VVACHLQFN7REAAIV62NTUFJAAMTZ53YTAPMWU2HVUMLJPV`
- Payee: `GBQMTMYHL5ACHPRGZIXB7P6FZELENE2GLIL7QFEQKU7EG5XJL2LDIAJN`, an ordinary account that is not a member.

## Create, deposit, propose

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `create --members A,B,C --threshold 2 --cancel-quorum 2 --cap 10 --period 1d --voting 3m --reveal 3m --delay 2m --expiry 1h` | Alice | [1e8dbb30…](https://stellar.expert/explorer/testnet/tx/1e8dbb30d790d4ddd431372d247729477fdedf56cf6e37ab534f470c2a2023cb) | Treasury created |
| `deposit --amount 20` | Alice | [b4e5a14e…](https://stellar.expert/explorer/testnet/tx/b4e5a14e3e0063a883554f24e92195a4fd36e90c226abd22f93dc3abcfe875e0) | Balance 20 XLM |
| `propose --to PAYEE --amount 5 --memo "Venue deposit"` | Alice | [e26ded6e…](https://stellar.expert/explorer/testnet/tx/e26ded6eefef75324f43d94a19676e575b9d02db3aa8ff876b14e579bb4d9de4) | Proposal 1 |
| `propose --to PAYEE --amount 3 --memo "Unplanned purchase"` | Alice | [3bdcea23…](https://stellar.expert/explorer/testnet/tx/3bdcea2365549b4234ed7b47fa766379fad9c0bd53546374cdcdcb3cc6334d8c) | Proposal 2 |

## Commit

Voting is open. Nobody can see a choice, only who has voted.

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `commit --proposal 1 --approve` | Alice | [bae01e88…](https://stellar.expert/explorer/testnet/tx/bae01e882c495c23d538cecb676129afc3e31149998b18a207c6635dddee3865) | Sealed |
| `commit --proposal 1 --approve` | Bob | [8befa63a…](https://stellar.expert/explorer/testnet/tx/8befa63a4683df66bb6ff9f263e199a18072f62a52393a5ceeb3a6db60e5214f) | Sealed |
| `commit --proposal 1 --reject` | Carol | [b322da73…](https://stellar.expert/explorer/testnet/tx/b322da7324820066f73e0087666080708427b4f3e4bf9558bbd8381d1114b8d3) | Sealed |
| `commit --proposal 2 --approve` | Alice | [1dcff922…](https://stellar.expert/explorer/testnet/tx/1dcff9228e846f00e3ce10f251e42f173e12e6f1c23c8d57d3a55e31cdf7b97e) | Sealed |
| `commit --proposal 2 --approve` | Bob | [2691ed08…](https://stellar.expert/explorer/testnet/tx/2691ed08e91012b2e5aa46e53ce70927a33564cde1c0461c116d77fc5799e0fd) | Sealed |
| `reveal --proposal 1` | Alice | none: refused before sending | "cannot be revealed yet", with the time reveals open |
| `status --proposal 1` | nobody (a read) | read, no transaction | `Voting`, 3 votes, all shown as `sealed` |

## Reveal

Voting has closed. Each member opens their vote with the salt saved on their computer.

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `reveal --proposal 1` | Alice | [9d28df7a…](https://stellar.expert/explorer/testnet/tx/9d28df7a3ab0c0ca53c13fb624317f82b83bb2281280ed813db3d3e754d11474) | 1 approval |
| `reveal --proposal 1` | Carol | [9dc9ff7a…](https://stellar.expert/explorer/testnet/tx/9dc9ff7a0cd748774becb2b72a756da7304d21cf029b7e0173683cf92a214d0e) | 1 rejection |
| `reveal --proposal 1` | Bob | [02f4e4d8…](https://stellar.expert/explorer/testnet/tx/02f4e4d81f06dae0bbadab09dd712676a9b354d887cdc603e7ffc97aaa79e991) | 2 approvals: approved, delay starts |
| `reveal --proposal 2` | Alice | [6d199787…](https://stellar.expert/explorer/testnet/tx/6d1997878de526019d878d00f604dbad91e5950712e938bdecda5072b5af5a93) | 1 approval |
| `reveal --proposal 2` | Bob | [a3c59cc5…](https://stellar.expert/explorer/testnet/tx/a3c59cc536bc5e08c94c02ff736b72f9dd5905ccfc705b114a4de73f6a8cdab0) | 2 approvals: approved, delay starts |

## Proposal 1: paid after the delay

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `execute --proposal 1` | Carol | none: refused before sending | "still in its execution delay", with the time it ends |
| `execute --proposal 1` | Carol | [c9c87e93…](https://stellar.expert/explorer/testnet/tx/c9c87e9355a558164f6fcd1e7373482e46ecec25eb4b4ae1be458f4fc539c441) | 5 XLM paid |

## Proposal 2: cancelled during the delay

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `cancel --proposal 2` | Bob | [a4a34f50…](https://stellar.expert/explorer/testnet/tx/a4a34f50f549b96d7c52ac93ad0a36d88b7aeae866aeb4f25d3bd2aa0ffbf60a) | 1 of 2 cancel votes |
| `cancel --proposal 2` | Carol | [0d5f12a7…](https://stellar.expert/explorer/testnet/tx/0d5f12a78ae17754d07a40ac4204c07f20cc251a6d9f76228dc3a9507c706e55) | 2 of 2: `Cancelled` |
| `execute --proposal 2` | Carol | none: refused before sending | "The members cancelled it, so it can never be executed" |

## Final state

| Command | Signed by | Transaction | Result |
|---|---|---|---|
| `status` | nobody (a read) | read, no transaction | Balance 15 XLM; 5 XLM paid and 5 XLM left under the cap; no open proposals |
| `status --proposal 2` | nobody (a read) | read, no transaction | `Cancelled`, with each member's vote |

| Check | Expected | Measured |
|---|---|---|
| Treasury balance | 20 − 5 = 15 XLM | 15 XLM |
| Payee received, read from Horizon before and after | 5 XLM, and nothing from proposal 2 | 5.0000000 XLM |
| Proposal 1 | `Executed` | `Executed` |
| Proposal 2 | `Cancelled` | `Cancelled` |

All 17 transactions are confirmed as successful by Horizon.

## Screenshots

The terminal images show the output of this run.

![Creating the treasury, the deposit, two proposals and the first sealed vote](evidence/cli-create-to-commit.png)

![Two cancel votes stop proposal 2, then proposal 1 is paid](evidence/cli-cancel-and-execute.png)

![The final status and the script's checks](evidence/cli-final-status.png)

## Also checked: a smart wallet as a member

The CLI signs for ordinary accounts only. The SDK also works for a member that is a contract account. On a separate treasury, [`CABD2AWW…KQ5KJ`](https://stellar.expert/explorer/testnet/contract/CABD2AWWJISILJN3L4X5LRKNHOI32GTQSNGUFAJQ2LCVKM4VRRKKQ5KJ), the [test wallet](test-wallet/src/lib.rs) [committed](https://stellar.expert/explorer/testnet/tx/9ee98dd666b6011a058986455bfa9b639bdce753606a32295dd047d6e80ddfcb), [revealed](https://stellar.expert/explorer/testnet/tx/b407c49f4bc67345448ab6164e10550e8f27c2f65573f2dd438549cf526ea5da) and [cancelled](https://stellar.expert/explorer/testnet/tx/f046d99cef96cb868ed0677e2c9b92b0a01ed5bc64347ac1516f04ec97c565cb) through its own `__check_auth`. This was a one-off run and its script is not in the repository. `packages/treasury/test/client.test.ts` covers the signing step.

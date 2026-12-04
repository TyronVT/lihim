# Week 1 Testnet check

Instawards SOW §3.2 and Deliverable 1 (Jira LIH-5). Run on 2026-12-04 against Stellar Testnet, with test XLM only.

**Result: both checks pass. No change to scope, deliverables or budget is needed.**

## Setup

- Script: [`scripts/week1-check.mjs`](scripts/week1-check.mjs). It uses `@stellar/stellar-sdk` 17.3.0 and fresh friendbot-funded keys. To reproduce, see the header of the script.
- Token: the native XLM Stellar Asset Contract, `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.
- G account (fee payer and member): `GBF6MXPLFM2URRMPH2L3GTMZYTNM2Q4FDN7R6AMPKIXFFQ3KYWS23XIG`.
- Contract account (test wallet, one ed25519 owner key, [`test-wallet/`](test-wallet/src/lib.rs)): `CDMXVOC4DHOBGKTOONNZWXOWZHLBH63Z6OXLGX46DI2ALEBILUAXP3AV`.
- LihimTreasury: `CC26X43UGUVV5I6GLPQWHYYTERK3GWZITHZWVCFSOFLMZYUH5GZCULJ2`.
  - Members: the G account and the wallet. M = 2, cancel quorum = 1, cap 100 XLM per 7 days.
  - Built from this branch. The wasm hash `ff0158d15e15f3afa823b7362a06619021aedfa0d5af8e1195a816a6c2b39a84` was confirmed equal to the local release build with `stellar contract fetch`.

| Step | Transaction |
|---|---|
| Upload test wallet wasm | [3842d754…](https://stellar.expert/explorer/testnet/tx/3842d754427ad925fc5cdd227617588c1ce2db570960a302624027376dc243f3) |
| Deploy test wallet | [572558be…](https://stellar.expert/explorer/testnet/tx/572558be21fd252bb6551e2078211bd83b0b5ed87910e28b2de4933efdc94f66) |
| Fund wallet with 50 XLM | [6d2f18bf…](https://stellar.expert/explorer/testnet/tx/6d2f18bfb16b069e9a688c86218721de0cef78421abcbda584d0d7d716a52795) |
| Upload LihimTreasury wasm | [eb74f38f…](https://stellar.expert/explorer/testnet/tx/eb74f38f0f8e42c78527fe037010910e822148460374d74ba06f90d60dcd404c) |
| Deploy LihimTreasury (constructor creates the treasury) | [94dc0edb…](https://stellar.expert/explorer/testnet/tx/94dc0edb8be33f5f87e71b2eb480eb9f4296c6d53bc15e083e49fb6a27d2f70d) |

## Check 1: a contract holds a SAC token and transfers it out — PASS

**Method.** Two deposits go into the treasury: one from the G account, and one from the contract account through `treasury.deposit`, which calls `SAC.transfer` with the wallet as sender. The treasury's holding is then read with both `treasury.balance()` and `SAC.balance(treasury)`. Finally, the wallet contract transfers part of its own XLM out with `SAC.transfer`, authorized by its `__check_auth`.

| Step | Transaction | Measured |
|---|---|---|
| G account deposits 1 XLM | [03df66e8…](https://stellar.expert/explorer/testnet/tx/03df66e869bb26e1f3b5220f61ebfa5559509b6615d4a57c3931545c590abe4f) | |
| Wallet deposits 20 XLM (deposit → SAC transfer, one wallet authorization) | [b4dda042…](https://stellar.expert/explorer/testnet/tx/b4dda0422fb966fd625ba15d4b2e6c1778fd587312730362cf2de8f2bedd6306) | Treasury holds 210,000,000 stroops (21 XLM) by both reads |
| Wallet contract transfers 10 XLM out | [636bbb78…](https://stellar.expert/explorer/testnet/tx/636bbb7891152475ff572aa12221b85509893904cfbcfe6a84ce1fa7138d25a3) | Wallet balance 200,000,000 stroops (50 − 20 − 10 = 20 XLM) |

**Scope of this check.** The transfer out on Testnet was made by the wallet contract. The treasury's own outbound path is `execute`, which calls `SAC.transfer` with the treasury as sender. That path needs an approved proposal, and approvals only arrive in D2. It is covered now by unit tests against the host's real Stellar Asset Contract (`anyone_executes_an_approved_proposal_without_member_auth`, `no_token_transfer_outside_execute`). It runs on Testnet in the D4 full cycle.

## Check 2: a contract-account member authorizes through `require_auth` — PASS

**Method.** The wallet (a C address) calls `treasury.propose(wallet, …)` directly. `propose` calls `member.require_auth()`, so the host invokes the wallet's `__check_auth` with an ed25519 signature over the authorization payload. The signature is built with `authorizeEntry`. As a negative control, the same call signed with a different key must be refused.

| Step | Transaction | Measured |
|---|---|---|
| Wallet member proposes a 5 XLM payment | [7f76103b…](https://stellar.expert/explorer/testnet/tx/7f76103ba65a165de886ecad8d13d6086d0ed8c7a19d2b815e05f8bb8a9d784e) | `proposal(1).proposer` is `CDMXVOC4…P3AV` |
| Same call signed by a foreign key | refused in simulation, no transaction sent | `HostError: Error(Auth, InvalidAction)` |

The wallet deposit in check 1 also shows that a contract account can authorize a nested call tree: `treasury.deposit` with `SAC.transfer` under it, both under one signature.

## Automated tests

The unit tests (`cargo test`) cover the same path without mocking auth. `contract_account_member_proposes_through_check_auth` registers the test wallet as a member and builds a real signed `SorobanAuthorizationEntry`. The host then calls the wallet's `__check_auth`. `contract_account_member_rejects_a_foreign_signature` checks that a signature from another key fails.

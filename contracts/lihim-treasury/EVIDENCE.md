# Lihim Treasury: completion evidence

One page for reviewing the SOW's four deliverables. Everything runs on Stellar Testnet with test tokens only. It is not audited and not production-ready.

**What it is.** A shared fund for a group. Members propose payments and approve them with sealed votes. An approved payment waits, so members can still cancel it, and a spending cap limits how much can leave per period.

**The shortest check, no tools needed:**

1. Open the [Registry entry](https://testnet.rgstry.xyz/wasms/unverified/lihim-treasury). The contract is published as `unverified/lihim-treasury`, version `0.1.0`.
2. Open the [payment](https://stellar.expert/explorer/testnet/tx/c9c87e9355a558164f6fcd1e7373482e46ecec25eb4b4ae1be458f4fc539c441): 5 test XLM leave the treasury after a sealed vote and a delay.
3. Open the [cancel vote](https://stellar.expert/explorer/testnet/tx/0d5f12a78ae17754d07a40ac4204c07f20cc251a6d9f76228dc3a9507c706e55) that stopped a second approved payment.
4. Read the [run log](WEEK4-CHECK.md), which has every step with its link and screenshots.

## Targets

| SOW target | Result | Where to check |
|---|---|---|
| Contract functions with passing tests | **8 of 8** | [Contract functions](#contract-functions) |
| SDK capabilities, each with a passing test | **4 of 4** | [SDK capabilities](#sdk-capabilities) |
| CLI commands working on Testnet | **8 of 8** | [CLI commands](#cli-commands) |
| Contract refusal cases with a passing test | **13 of 13** | [Refusal cases](#refusal-cases) |
| Week 1 check | **Done, both checks pass** | [WEEK1-CHECK.md](WEEK1-CHECK.md) |
| One complete Testnet cycle | **Done** | [WEEK4-CHECK.md](WEEK4-CHECK.md), contract [`CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4`](https://stellar.expert/explorer/testnet/contract/CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4) |
| One cancelled proposal | **Done** | [WEEK4-CHECK.md](WEEK4-CHECK.md#proposal-2-cancelled-during-the-delay), same contract |

## Deliverables

| Deliverable | Source | Tests and checklist | Testnet |
|---|---|---|---|
| 1. Treasury core | [`src/lib.rs`](src/lib.rs) | [`src/test.rs`](src/test.rs) | [WEEK1-CHECK.md](WEEK1-CHECK.md) |
| 2. Sealed approvals | [`src/lib.rs`](src/lib.rs) | [D2-CHECKLIST.md](D2-CHECKLIST.md) | [WEEK2-CHECK.md](WEEK2-CHECK.md) |
| 3. Spending safeguards | [`src/lib.rs`](src/lib.rs) | [D3-CHECKLIST.md](D3-CHECKLIST.md) | [WEEK3-CHECK.md](WEEK3-CHECK.md) |
| 4. SDK, CLI and Testnet release | [`packages/treasury`](../../packages/treasury) | [`packages/treasury/test`](../../packages/treasury/test), tables below | [WEEK4-CHECK.md](WEEK4-CHECK.md), [RELEASE.md](RELEASE.md) |

The [guide](../../packages/treasury/README.md) covers setup, every command, and the limits and trust assumptions.

## Test results

Run on 2026-12-18 from a clean clone of the tag `lihim-treasury-v0.1.0`:

```
$ cd contracts/lihim-treasury && cargo test
test result: ok. 73 passed; 0 failed; 0 ignored

$ npm ci && npm test -w packages/treasury
 Test Files  5 passed (5)
      Tests  160 passed (160)
```

## Contract functions

All tests are in [`src/test.rs`](src/test.rs). The table names one main test for each function; the checklists list the rest.

| Function | Test |
|---|---|
| `create` (the constructor) | `create_stores_config_and_members` |
| `deposit` | `non_member_deposit_raises_balance_and_emits_event` |
| `propose` | `member_proposes_and_event_is_emitted` |
| `commit` | `member_commits_and_only_the_count_is_visible` |
| `reveal` | `matching_reveal_records_the_choice_and_emits_it` |
| `cancel` | `cancel_votes_reaching_the_quorum_cancel_the_proposal` |
| `execute` | `anyone_executes_an_approved_proposal_without_member_auth` |
| Configuration change through a proposal | `config_change_applies_after_approval_and_delay` |

## SDK capabilities

| Capability | Test file in [`packages/treasury/test`](../../packages/treasury/test) | Test group |
|---|---|---|
| Typed contract client | [`client.test.ts`](../../packages/treasury/test/client.test.ts) | `typed contract client (SOW SDK capability 1)` |
| Commitment and salt helpers | [`votes.test.ts`](../../packages/treasury/test/votes.test.ts), [`node.test.ts`](../../packages/treasury/test/node.test.ts) | `commitment and salt helpers (SOW SDK capability 2)` |
| Recent treasury events through `getEvents` | [`history.test.ts`](../../packages/treasury/test/history.test.ts) | `recent treasury events through getEvents (SOW SDK capability 3)` |
| Treasury and proposal status | [`client.test.ts`](../../packages/treasury/test/client.test.ts) | `treasury and proposal status (SOW SDK capability 4)` |

The commitment helper gives the same result as the contract for every entry in [`test-vectors/commitment.json`](test-vectors/commitment.json).

## CLI commands

One Testnet transaction for each command. [WEEK4-CHECK.md](WEEK4-CHECK.md) has all 17.

| Command | Testnet |
|---|---|
| `create` | [1e8dbb30…](https://stellar.expert/explorer/testnet/tx/1e8dbb30d790d4ddd431372d247729477fdedf56cf6e37ab534f470c2a2023cb) |
| `deposit` | [b4e5a14e…](https://stellar.expert/explorer/testnet/tx/b4e5a14e3e0063a883554f24e92195a4fd36e90c226abd22f93dc3abcfe875e0) |
| `propose` | [e26ded6e…](https://stellar.expert/explorer/testnet/tx/e26ded6eefef75324f43d94a19676e575b9d02db3aa8ff876b14e579bb4d9de4) |
| `commit` | [bae01e88…](https://stellar.expert/explorer/testnet/tx/bae01e882c495c23d538cecb676129afc3e31149998b18a207c6635dddee3865) |
| `reveal` | [02f4e4d8…](https://stellar.expert/explorer/testnet/tx/02f4e4d81f06dae0bbadab09dd712676a9b354d887cdc603e7ffc97aaa79e991) |
| `cancel` | [0d5f12a7…](https://stellar.expert/explorer/testnet/tx/0d5f12a78ae17754d07a40ac4204c07f20cc251a6d9f76228dc3a9507c706e55) |
| `execute` | [c9c87e93…](https://stellar.expert/explorer/testnet/tx/c9c87e9355a558164f6fcd1e7373482e46ecec25eb4b4ae1be458f4fc539c441) |
| `status` | a read, so no transaction: [screenshot](evidence/cli-final-status.png) |

## Refusal cases

The SOW's list, in its order. All tests are in [`src/test.rs`](src/test.rs).

| # | Refused | Test |
|---|---|---|
| 1 | Non-member proposal | `non_member_cannot_propose` |
| 2 | Non-member commit | `non_member_cannot_commit` |
| 3 | Double commit | `member_cannot_commit_twice` |
| 4 | Commit after the window | `commit_after_the_window_is_refused` |
| 5 | Reveal before close | `reveal_before_the_window_closes_is_refused` |
| 6 | Mismatched reveal | `reveal_that_does_not_match_the_commitment_is_refused` |
| 7 | Approval below threshold | `approvals_below_the_threshold_reject_the_proposal`, `unrevealed_commitments_are_abstentions`, `too_few_commitments_reject_when_voting_closes` |
| 8 | Execution during the delay | `execute_during_the_delay_is_refused_and_succeeds_when_it_ends` |
| 9 | Execution over the period cap | `execution_over_the_period_cap_is_refused` |
| 10 | Execution of a cancelled proposal | `cancelled_proposal_cannot_be_executed` |
| 11 | Execution of an expired proposal | `expired_proposal_cannot_be_executed` |
| 12 | Configuration change outside a proposal | `no_configuration_change_outside_a_proposal` |
| 13 | Token transfer outside `execute` | `no_token_transfer_outside_execute` |

## Registry entry

![The entry on the Stellar Registry, with its version and wasm hash](evidence/registry-entry.png)

[RELEASE.md](RELEASE.md) has the hash, the treasury deployed from the entry, and how to check that the published contract was built from this source.

## What changed in the repository

The work adds two new directories, `contracts/lihim-treasury` and `packages/treasury`. The earlier Lihim contracts, apps and packages are not changed. To check, from the repository root:

```
$ git diff --stat 39576448 -- . ':!contracts/lihim-treasury' ':!packages/treasury'
 package-lock.json | 38 ++++++++++++++++++++++++++++++++++++++
 1 file changed, 38 insertions(+)
```

`39576448` is the last commit before this work. The one other file is the root `package-lock.json`: npm records the new package and its dependencies there. No existing line in it changed.

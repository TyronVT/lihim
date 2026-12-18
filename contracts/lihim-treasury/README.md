# LihimTreasury

A Soroban contract for shared group funds. A group of 2–20 members, which can be G accounts or contract accounts (C addresses), holds one Stellar Asset Contract token. Members propose payments, and tokens leave the contract only through `execute` on an approved proposal. The contract has no admin and no upgrade entrypoint: its settings change only through a proposal that passes the same sealed vote and delay as a payment.

Status: D1 (treasury core), D2 (sealed commit-reveal approvals) and D3 (spending safeguards: the spending cap, the execution delay with its cancel vote, the expiry, and configuration changes through proposals). [D3-CHECKLIST.md](D3-CHECKLIST.md) maps each safeguard and refusal case to its test.

To use a treasury, start with the [CLI and SDK guide](../../packages/treasury/README.md). The contract is published on the Stellar Registry: see [RELEASE.md](RELEASE.md). [EVIDENCE.md](EVIDENCE.md) collects the tests, checklists and Testnet runs on one page.

Testnet only, test tokens only. This contract is not audited and not production-ready.

This crate is independent of the rest of the repository. It has its own Cargo workspace and lockfile, and it does not depend on any other Lihim crate.

## Build and test

```sh
cd contracts/lihim-treasury
cargo test                    # unit tests, including a contract-account member
stellar contract build        # target/wasm32v1-none/release/lihim_treasury.wasm
./scripts/check-spec.sh       # release wasm exposes exactly the allowed functions
```

`check-spec.sh` fails if the release wasm's contract spec contains any function outside an allow-list. That covers an admin, upgrade, withdraw or sweep function, and any test-only helper. To check the wasm published to the Registry, pass its path: `./scripts/check-spec.sh path/to/lihim_treasury.wasm`.

`test-wallet/` holds a minimal ed25519 contract account. It is used only by the tests and by the Week 1 Testnet check (`scripts/week1-check.mjs`, results in [WEEK1-CHECK.md](WEEK1-CHECK.md)).

The sealed approvals were run on Testnet with `scripts/week2-check.mjs`; results are in [WEEK2-CHECK.md](WEEK2-CHECK.md). [D2-CHECKLIST.md](D2-CHECKLIST.md) maps each sealed-approval feature and refusal case to its test.

The spending safeguards were run on Testnet with `scripts/week3-check.mjs`; results are in [WEEK3-CHECK.md](WEEK3-CHECK.md).

A full cycle and a cancelled payment were run on Testnet with the CLI only, with `scripts/week4-check.sh`; results are in [WEEK4-CHECK.md](WEEK4-CHECK.md).

## Interface

| Function | Who | What |
|---|---|---|
| `__constructor(members, config)` | deployer, once | Validates and stores the treasury. The host refuses any later call. |
| `deposit(from, amount)` | anyone, signed by `from` | Moves `amount` of the token into the treasury. Emits `deposit`. |
| `propose(member, recipient, amount, memo_hash)` | member, signed | Creates a payment proposal. The voting window comes from the config. Returns the id (1, 2, …). Emits `proposed`. |
| `commit(member, proposal_id, commitment)` | member, signed | Stores the member's sealed vote while the voting window is open. One per member per proposal. Emits `committed` with the member and the running count, never the choice. |
| `reveal(member, proposal_id, approve, salt)` | member, signed | Opens the member's sealed vote from `voting_ends` until `reveal_ends`. The contract recomputes the commitment and counts the choice once. Emits `revealed` with the member and the choice, and `approved` when this reveal brings the approvals up to M. |
| `propose_config(member, members, config, memo_hash)` | member, signed | Proposes replacing the member list and the config. See [Configuration changes](#configuration-changes). Emits `proposed_config` with the new settings. |
| `cancel(member, proposal_id)` | member, signed | Votes to cancel an approved proposal during its execution delay. One vote per member. Emits `cancel_vote` with the member and the running count, and `cancelled` when the count reaches the cancel quorum. |
| `execute(proposal_id)` | anyone, no signature | Carries out a proposal once its execution delay is over: pays it, if it fits under the spending cap, and emits `executed`; or applies its config change and emits `config_changed`. |
| `config()`, `members()`, `balance()`, `proposal(id)` | anyone | Reads. `proposal(id)` carries `commits`, the `approvals` and `rejections` revealed so far, and the status as of the current ledger time. |
| `vote(proposal_id, member)` | anyone | Nothing if the member has not committed, `Committed(hash)` while sealed, `Revealed(choice)` after their reveal. |
| `cancel_vote(proposal_id, member)` | anyone | Whether the member has voted to cancel. |
| `spending()` | anyone | The spending cap's current period: `period_start`, `period_end`, `paid` and `remaining`. |

`create` rejects:

| Condition | Error |
|---|---|
| Fewer than 2 or more than 20 members | `InvalidMemberCount` (300) |
| Duplicate members | `DuplicateMember` (301) |
| M = 0 or M > N | `InvalidThreshold` (302) |
| Cancel quorum = 0 or > N | `InvalidCancelQuorum` (303) |
| Cap ≤ 0 | `InvalidCap` (304) |
| Any duration = 0 or longer than a year (`MAX_DURATION`, 31,536,000 seconds) | `InvalidDuration` (305) |

## Sealed approvals

Sealed, not anonymous: who committed is public the whole time. What stays hidden while the window is open is each member's choice. After the reveal, each member's choice is public and tied to their address, on purpose, so spending decisions stay accountable.

| Phase | When (ledger time) | Accepted |
|---|---|---|
| Voting | `created_at` ≤ now < `voting_ends` | `commit` |
| Reveal | `voting_ends` ≤ now < `reveal_ends` | `reveal` |

`voting_ends` is `created_at + voting_window` and `reveal_ends` is `voting_ends + reveal_window`. Both are fixed on the proposal when it is created, and so is its threshold M.

### Outcome

| Status | Meaning |
|---|---|
| `Voting` | The voting window is open. |
| `Revealing` | Voting has closed and the outcome is still open. |
| `Approved` | At least M approvals were revealed. The execution delay is running. See [Execution delay and cancel vote](#execution-delay-and-cancel-vote). |
| `Executable` | The delay is over. Only this status can be executed. |
| `Expired` | Not executed within `expiry` of the end of the delay. |
| `Rejected` | M approvals were not revealed by `reveal_ends`, or can no longer be reached. |
| `Executed` | Paid. |
| `Cancelled` | Cancel votes reached the cancel quorum during the delay. |

- A commitment that is never revealed is an abstention. It counts for nothing, whatever the member chose.
- The proposal is approved by the reveal that brings the approvals up to M. It does not wait for the deadline.
- It is rejected at `reveal_ends` if it has fewer than M approvals. It is rejected earlier, from `voting_ends` on, once the commitments not yet revealed as rejections are fewer than M, because M approvals have become impossible. A proposal with fewer than M commitments is therefore rejected the moment voting closes.
- An outcome is final. Members can still reveal after it, until `reveal_ends`, so their votes go on the record. The counts change and the outcome does not.

**Settlement is lazy.** There is no `settle` call and nobody has to send a transaction when a window closes. The status is a pure function (`status_at`) of the proposal's stored counts, its windows and the ledger time. It is resolved on every read and every write, so `proposal(id)` and `execute` always agree. One consequence: a rejection by timeout has no event, because no transaction marks it. Read the status from `proposal(id)`.

### Commitment

The member computes the commitment off-chain and keeps the salt:

```text
commitment = sha256( proposal_id || member || choice || salt )

proposal_id   8 bytes, u64 big-endian
member        ScVal::Address XDR: 44 bytes for a G account, 40 for a contract account
choice        1 byte: 01 approve, 00 reject
salt          32 bytes
```

`member` is `new Address(member).toScVal().toXDR()` in the JS SDK and `member.to_xdr(&env)` in Rust. Because the member is part of the preimage, copying another member's commitment is useless: it can never be revealed under a different address.

There are only two choices, so the salt is the only thing that hides the vote. It must be 32 fresh random bytes for every commitment, and never reused.

Test vectors (inputs, preimage and expected hash) are in [`test-vectors/commitment.json`](test-vectors/commitment.json). They were produced with the JS Stellar SDK, and `commitment_matches_the_published_test_vectors` checks the contract against them.

### Refusals

| Condition | Error |
|---|---|
| Caller is not a member | `NotMember` (306) |
| Member already committed on this proposal | `AlreadyCommitted` (310) |
| Commit at or after `voting_ends` | `VotingClosed` (311) |
| Reveal before `voting_ends` | `RevealNotOpen` (312) |
| Reveal at or after `reveal_ends` | `RevealClosed` (313) |
| Reveal by a member who never committed | `NotCommitted` (314) |
| Second reveal by the same member | `AlreadyRevealed` (315) |
| Reveal whose choice or salt does not hash to the stored commitment | `CommitmentMismatch` (316) |

A refused reveal changes nothing, so a member who mistypes their salt can try again until the deadline. A member who loses their salt cannot reveal.

## Execution delay and cancel vote

An approved proposal is not paid at once. The reveal that brings the approvals up to M records the time in `approved_at` and starts the execution delay:

| Phase | When (ledger time) | Status | Accepted |
|---|---|---|---|
| Delay | `approved_at` ≤ now < `approved_at + execution_delay` | `Approved` | `cancel` |
| Executable | `approved_at + execution_delay` ≤ now < that + `expiry` | `Executable` | `execute` |
| Expired | from `approved_at + execution_delay + expiry` | `Expired` | nothing |

- During the delay any member can call `cancel`. Each member has one cancel vote per proposal, signed with their own key. A member who approved can still vote to cancel.
- The cancel vote that brings the count up to the cancel quorum sets the status to `Cancelled` and emits `cancelled`. A cancelled proposal can never be executed.
- Fewer cancel votes than the quorum change nothing: when the delay ends the proposal becomes `Executable`.
- If a config change leaves fewer members than a proposal's cancel quorum, cancel votes from every remaining member are enough. A shrinking member list cannot make a payment impossible to stop.
- **Expiry is measured from the end of the delay**, not from approval, so a long delay does not eat into the time the group has to execute.
- Like M, the cancel quorum, the delay and the expiry are copied onto the proposal when it is created (`cancel_quorum`, `execution_delay`, `expiry`).
- The moves from `Approved` to `Executable` to `Expired` are lazy, like the rest of the status: nobody has to send a transaction when the delay ends or the proposal expires, and `proposal(id)` reports `Expired` on its own. Final outcomes (`Executed`, `Cancelled`, `Rejected`) never expire.

### Refusals

| Condition | Error |
|---|---|
| `execute` during the delay | `InDelay` (317) |
| `execute` of a cancelled proposal | `ProposalCancelled` (319) |
| `execute` of an expired proposal | `ProposalExpired` (320) |
| `execute` of a proposal still voting, rejected or already executed | `NotExecutable` (309) |
| `cancel` by a non-member | `NotMember` (306) |
| `cancel` outside the delay: before approval, after the delay, or on a rejected or expired proposal | `CancelClosed` (321) |
| Second cancel vote by the same member | `AlreadyVotedToCancel` (322) |

## Spending cap

`execute` pays a proposal only if the total already paid out in the current period plus the payment is at most `spend_cap`. Otherwise it refuses with `OverCap` (318) and changes nothing.

- **Periods are fixed windows from creation**, not rolling: the first runs from the ledger time of the constructor for `spend_period` seconds, the next starts where it ends, and so on. A quiet stretch skips whole periods; the current one is always the window on that grid that contains the ledger time. A period's end is fixed when it starts, so a config change to `spend_period` applies from the next period.
- The total resets to 0 when a new period starts. Like the status, this is lazy: the contract works it out on the next read or `execute`.
- A payment refused for the cap stays `Executable`. Anyone can try again once a later period has room, as long as the proposal has not expired by then. A single payment larger than the cap can never be executed and will expire.
- `spending()` returns the current period's bounds, what has been paid out in it and what is left.

The cap limits how much a compromised or colluding majority can pay out per period. It does not stop them; the delay and the cancel vote give the other members time to.

## Configuration changes

The contract has no setter, admin or upgrade entrypoint. The member list and every setting change only through a ConfigChange proposal:

1. A member calls `propose_config(member, members, config, memo_hash)` with the complete new member list and config. It replaces both as a whole, so a change to one setting repeats the others.
2. The proposal goes through the same commit, reveal, execution delay, cancel vote and expiry as a payment.
3. `execute` applies it and emits `config_changed` with the settings now in force. The spending cap does not apply to it.

The new settings must pass the same rules as `create` (see the table above): 2–20 members, no duplicates, 1 ≤ M ≤ N, 1 ≤ cancel quorum ≤ N, a positive cap, and every duration between 1 second and a year. The upper bound keeps every deadline far from overflow, so a passed change can never leave a treasury on which `propose` always fails. The token cannot change (`TokenFixed`, 323), because the treasury's balance is in that token. The rules are checked when the change is proposed, so an invalid change is refused before anyone votes on it, and again when it is executed.

### Proposals in flight when the settings change

- **Who may act is the member list in force at the time of the call.** A removed member can no longer commit, reveal or cancel, so a sealed vote they had not revealed becomes an abstention. A new member can commit on a proposal whose voting window is still open, and vote to cancel one in its delay.
- **What a proposal needs is fixed when it is created.** Its threshold M, cancel quorum, voting and reveal windows, delay and expiry are copied onto it (`threshold`, `cancel_quorum`, `voting_ends`, `reveal_ends`, `execution_delay`, `expiry`), and a later change does not move them. A proposal created under M = 2 still passes with 2 approvals after M becomes 3. If the members drop below a proposal's M, that proposal can no longer pass. The one exception is the cancel quorum: if the members drop below it, all remaining members voting to cancel are enough.
- **A new cap takes effect at once; a new period length from the next period.** The current period keeps its start, its end and what it has paid, so shortening the period cannot reset the total mid-period. The new cap applies to the next `execute`.

## Storage layout

All state is in persistent storage.

| Key | Value | Written by |
|---|---|---|
| `Config` | `Config`: token, threshold, cancel quorum, cap and period, voting/reveal windows, delay, expiry | constructor, `execute` of a config change |
| `Members` | `Vec<Address>` | constructor, `execute` of a config change |
| `NextProposalId` | `u64` | constructor, `propose` |
| `Proposal(id)` | `Proposal`, including the commit, approval, rejection and cancel counts | `propose`, `propose_config`, `commit`, `reveal`, `cancel`, `execute` |
| `Vote(id, member)` | the member's sealed commitment, then their revealed choice | `commit`, `reveal` |
| `CancelVote(id, member)` | `true` once the member has voted to cancel | `cancel` |
| `Spent` | the start of the spend period of the last payout, and the total paid in it | constructor, `execute` |

## TTL strategy

Persistent entries are archived when their TTL runs out. The contract keeps them alive in two ways:

- **On every write**, the written entry is extended. If its TTL is below 30 days (518,400 ledgers), it goes back up to 120 days (2,073,600 ledgers).
- **On every state-changing call** (constructor, `deposit`, `propose`, `propose_config`, `commit`, `reveal`, `cancel`, `execute`), `Config`, `Members`, `NextProposalId`, `Spent` and the contract instance (which includes the wasm code) get the same extension.

As a result, the treasury-wide entries always have at least 30 days left after the last state-changing call. Each proposal has at least 30 days left after it was last written. Reads do not extend anything, because simulated reads are never committed.

A treasury left idle longer than that can be kept alive by anyone. Extending a TTL needs no permission from the contract. Any funded account can run:

```sh
# contract instance and code
stellar contract extend --id <TREASURY> --ledgers-to-extend 2073600 --source-account <ANY> --network testnet
# one persistent entry (base64 XDR of the key)
stellar contract extend --id <TREASURY> --key-xdr <KEY_XDR> --durability persistent \
    --ledgers-to-extend 2073600 --source-account <ANY> --network testnet
```

| Key | `--key-xdr` |
|---|---|
| `Config` | `AAAAEAAAAAEAAAABAAAADwAAAAZDb25maWcAAA==` |
| `Members` | `AAAAEAAAAAEAAAABAAAADwAAAAdNZW1iZXJzAA==` |
| `NextProposalId` | `AAAAEAAAAAEAAAABAAAADwAAAA5OZXh0UHJvcG9zYWxJZAAA` |
| `Spent` | `AAAAEAAAAAEAAAABAAAADwAAAAVTcGVudAAAAA==` |
| `Proposal(1)` | `AAAAEAAAAAEAAAACAAAADwAAAAhQcm9wb3NhbAAAAAUAAAAAAAAAAQ==` |

For `Proposal(n)`, the key is `ScVal::Vec([Symbol("Proposal"), U64(n)])` encoded as base64 XDR. The last 8 bytes of the example above hold `n`.

**Restoring an archived entry.** An archived entry is not lost. Restore it with the same key, then extend it:

```sh
stellar contract restore --id <TREASURY> --key-xdr <KEY_XDR> --durability persistent \
    --source-account <ANY> --network testnet
```

Simulation reports the archived entries a call needs (`restorePreamble`). The Stellar CLI restores them before invoking, and the JS SDK's contract client does the same with `restore: true`.

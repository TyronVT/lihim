# LihimTreasury

A Soroban contract for shared group funds. A group of 2–20 members, which can be G accounts or contract accounts (C addresses), holds one Stellar Asset Contract token. Members propose payments, and tokens leave the contract only through `execute` on an approved proposal. The contract has no admin and no upgrade entrypoint.

Status: D1 (treasury core) and D2 (sealed commit-reveal approvals). The spending cap, execution delay, cancel vote, expiry and configuration changes arrive in D3. Their settings are already validated and stored at creation, so until D3 an approved proposal can be executed straight away.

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

## Interface

| Function | Who | What |
|---|---|---|
| `__constructor(members, config)` | deployer, once | Validates and stores the treasury. The host refuses any later call. |
| `deposit(from, amount)` | anyone, signed by `from` | Moves `amount` of the token into the treasury. Emits `deposit`. |
| `propose(member, recipient, amount, memo_hash)` | member, signed | Creates a payment proposal. The voting window comes from the config. Returns the id (1, 2, …). Emits `proposed`. |
| `commit(member, proposal_id, commitment)` | member, signed | Stores the member's sealed vote while the voting window is open. One per member per proposal. Emits `committed` with the member and the running count, never the choice. |
| `reveal(member, proposal_id, approve, salt)` | member, signed | Opens the member's sealed vote from `voting_ends` until `reveal_ends`. The contract recomputes the commitment and counts the choice once. Emits `revealed` with the member and the choice, and `approved` when this reveal brings the approvals up to M. |
| `execute(proposal_id)` | anyone, no signature | Pays an approved proposal once. Emits `executed`. |
| `config()`, `members()`, `balance()`, `proposal(id)` | anyone | Reads. `proposal(id)` carries `commits`, the `approvals` and `rejections` revealed so far, and the status as of the current ledger time. |
| `vote(proposal_id, member)` | anyone | Nothing if the member has not committed, `Committed(hash)` while sealed, `Revealed(choice)` after their reveal. |

`create` rejects:

| Condition | Error |
|---|---|
| Fewer than 2 or more than 20 members | `InvalidMemberCount` (300) |
| Duplicate members | `DuplicateMember` (301) |
| M = 0 or M > N | `InvalidThreshold` (302) |
| Cancel quorum = 0 or > N | `InvalidCancelQuorum` (303) |
| Cap ≤ 0 | `InvalidCap` (304) |
| Any duration = 0 | `InvalidDuration` (305) |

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
| `Approved` | At least M approvals were revealed. Only this status can be executed. |
| `Rejected` | M approvals were not revealed by `reveal_ends`, or can no longer be reached. |
| `Executed` | Paid. |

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

## Storage layout

All state is in persistent storage.

| Key | Value | Written by |
|---|---|---|
| `Config` | `Config`: token, threshold, cancel quorum, cap and period, voting/reveal windows, delay, expiry | constructor (D3: executed config changes) |
| `Members` | `Vec<Address>` | constructor (D3: executed config changes) |
| `NextProposalId` | `u64` | constructor, `propose` |
| `Proposal(id)` | `Proposal`, including the commit, approval and rejection counts | `propose`, `commit`, `reveal`, `execute` (D3: status changes) |
| `Vote(id, member)` | the member's sealed commitment, then their revealed choice | `commit`, `reveal` |
| `Payout(period)` | total paid in a spend period (D3) | `execute` |

## TTL strategy

Persistent entries are archived when their TTL runs out. The contract keeps them alive in two ways:

- **On every write**, the written entry is extended. If its TTL is below 30 days (518,400 ledgers), it goes back up to 120 days (2,073,600 ledgers).
- **On every state-changing call** (constructor, `deposit`, `propose`, `commit`, `reveal`, `execute`), `Config`, `Members`, `NextProposalId` and the contract instance (which includes the wasm code) get the same extension.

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
| `Proposal(1)` | `AAAAEAAAAAEAAAACAAAADwAAAAhQcm9wb3NhbAAAAAUAAAAAAAAAAQ==` |

For `Proposal(n)`, the key is `ScVal::Vec([Symbol("Proposal"), U64(n)])` encoded as base64 XDR. The last 8 bytes of the example above hold `n`.

**Restoring an archived entry.** An archived entry is not lost. Restore it with the same key, then extend it:

```sh
stellar contract restore --id <TREASURY> --key-xdr <KEY_XDR> --durability persistent \
    --source-account <ANY> --network testnet
```

Simulation reports the archived entries a call needs (`restorePreamble`). The Stellar CLI restores them before invoking, and the JS SDK's contract client does the same with `restore: true`.

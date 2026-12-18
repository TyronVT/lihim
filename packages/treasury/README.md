# @lihim/treasury

A CLI and a TypeScript SDK for [LihimTreasury](../../contracts/lihim-treasury/README.md): shared group funds on Stellar. Members propose payments, approve them with sealed votes, and have time to cancel before anything is paid.

**Stellar Testnet and test tokens only. Not audited and not production-ready.** Please read [Limits and trust assumptions](#limits-and-trust-assumptions) before you rely on it, even for a test.

## Set up

You need Node.js 22 or later and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli), which keeps your key.

```sh
git clone https://github.com/TyronVT/lihim.git && cd lihim
npm ci
npm run build -w @lihim/treasury
alias lihim-treasury="node $PWD/packages/treasury/dist/cli.js"

stellar keys generate alice --network testnet --fund   # a key with test XLM
stellar keys address alice                             # the address to give your group
```

Each member does this on their own computer and signs their own transactions. The CLI reads the key with `--identity alice`, or from the environment variable `LIHIM_SECRET`. It talks to a public Stellar RPC node and to nothing else: there is no Lihim server or relay.

## How a payment goes

| Step | Command | Who | When |
|---|---|---|---|
| 1. Propose | `propose` | a member | any time |
| 2. Seal a vote | `commit` | each member | while voting is open |
| 3. Reveal it | `reveal` | each member who committed | after voting closes, until the reveal window closes |
| 4. Stop it, if needed | `cancel` | members | during the execution delay |
| 5. Pay | `execute` | anyone | after the delay, before it expires |

`lihim-treasury status` shows at any time which step a proposal is at and until when.

## Commands

Run `lihim-treasury COMMAND --help` for every option. AMOUNT is in token units, like `12.5`. TIME is a whole number with `s`, `m`, `h` or `d`, like `90m` or `7d`. Each command that sends a transaction prints its hash and a Stellar Expert link.

### create

Deploys a new treasury and prints its contract ID. The whole group agrees on the settings first, because only a proposal can change them afterwards.

```sh
lihim-treasury create --members GA..,GB..,GC.. --threshold 2 --cancel-quorum 2 --cap 100 \
    --period 7d --voting 1d --reveal 1d --delay 1d --expiry 7d --identity alice
export LIHIM_TREASURY=C...     # the ID it printed; every other command uses it
```

This treasury pays with 2 approvals, stops a payment with 2 cancel votes, and pays out at most 100 XLM in 7 days. It holds test XLM unless `--token` names another Stellar Asset Contract. The token can never be changed.

### deposit

```sh
lihim-treasury deposit --amount 25 --identity alice
```

Anyone can deposit, member or not. Tokens leave again only through an executed proposal.

### propose

```sh
lihim-treasury propose --to GD.. --amount 10 --memo "Venue deposit, invoice 42" --identity alice
```

Prints the proposal's number. Only the SHA-256 hash of the memo goes on-chain, so send the members the exact text.

### commit

```sh
lihim-treasury commit --proposal 1 --approve --identity alice     # or --reject
```

Sends a sealed vote. Your choice and its secret salt are saved on your computer, in `~/.config/lihim-treasury/votes` (or under `$XDG_CONFIG_HOME`), and stay there until you reveal. A vote cannot be changed once it is committed.

**Keep that file, and reveal from the same computer.** Without the salt nobody can open your vote, and it counts as an abstention.

### reveal

```sh
lihim-treasury reveal --proposal 1 --identity alice
```

Opens your vote with the saved choice and salt. From then on everyone can see how you voted. The proposal is approved as soon as enough approvals are revealed, and the execution delay starts.

### cancel

```sh
lihim-treasury cancel --proposal 1 --identity alice
```

A vote to stop an approved payment, accepted only during the delay. When the cancel quorum is reached, the payment can never be made. You can vote to cancel even if you approved.

### execute

```sh
lihim-treasury execute --proposal 1 --identity alice
```

Pays an approved proposal once the delay is over. Any account can do it. If the spending cap leaves too little in this period, it is refused and can be tried again in the next one, unless it expires first.

### status

```sh
lihim-treasury status                  # settings, balance, cap, open proposals, recent history
lihim-treasury status --proposal 1     # one proposal in full, with each member's vote
```

Needs no key.

## Limits and trust assumptions

**Votes are sealed, not anonymous.**
- A sealed vote hides your choice only until you reveal it. Who has committed is public the whole time.
- Revealed votes are public for good and tied to each member's address, so the group can see who approved what. This is on purpose.
- Revealing shows your choice to the RPC node you use. The SDK and CLI therefore do not build a reveal until that node reports that voting has closed.

**A treasury needs its members to take part.**
- If fewer than M members commit and reveal an approval, nothing is paid.
- If more than N − M members lose their keys, M approvals can never be reached again and **the funds are frozen**. Nobody can recover them: there is no admin.
- Choose M and N so that you can lose keys. 2 of 3 survives one lost key, 3 of 5 survives two, and N of N survives none. Replace a lost key early with a proposal that changes the members, while M members can still vote.

**The safeguards limit risk, they do not remove it.**
- The spending cap limits what M colluding members, or a thief with M keys, can pay out per period. It does not stop them.
- The delay gives the others time to cancel, but only if enough of them notice and vote. It does not help if too few are left to reach the cancel quorum, or if those members are colluding too.
- Any group that can reach M approvals can also change the settings, after the same delay.

**Event history is temporary.**
- History comes from the RPC provider, which keeps events only for a limited time: about 7 days on the public Testnet RPC. Older events are not shown, and the CLI says so. Transactions stay visible on Stellar Expert.
- Status does not depend on events. Settings, balance, votes and proposals are read from the contract itself.

**Contract state needs to be kept alive.** Stellar archives contract data that nobody renews. Every transaction to the treasury renews its main entries for at least 30 days, and each proposal is renewed when it changes. If a treasury is idle for longer, any account can extend it, or restore it if it has already been archived. Nothing is lost by archiving:

```sh
stellar contract extend --id $LIHIM_TREASURY --ledgers-to-extend 2073600 --source-account alice --network testnet
stellar contract restore --id $LIHIM_TREASURY --source-account alice --network testnet
```

These two cover the contract itself. Its settings, member list and proposals are separate entries, each with its own key: see [TTL strategy](../../contracts/lihim-treasury/README.md#ttl-strategy) for the keys and commands.

**It is a prototype.** It has functional tests and Testnet runs, but no security review or audit. Do not use it with real funds. Testnet is also reset from time to time, which erases every treasury on it.

**Your computer holds secrets.** The saved votes are plain files that only your user account can read. Anyone who copies one before the reveal can see your choice.

## SDK

```ts
import { Keypair } from "@stellar/stellar-sdk";
import { LihimTreasury, TESTNET, commitVote, revealVote, send } from "@lihim/treasury";
import { FileVoteStore } from "@lihim/treasury/node";

const alice = Keypair.fromSecret(process.env.LIHIM_SECRET!);
const member = alice.publicKey();
const treasury = new LihimTreasury({
  ...TESTNET,
  contractId: "C...",
  publicKey: member,
  signTransaction: alice, // or a wallet's signTransaction function
});

// Every contract function is a typed method. `send` signs, sends and waits.
await send(await treasury.deposit({ from: member, amount: 250_000_000n })); // 25 XLM

// Sealed votes: the salt is saved before anything is sent.
const store = new FileVoteStore();
await commitVote(treasury, store, { member, proposalId: 1n, approve: true });
await revealVote(treasury, store, { member, proposalId: 1n });

// Read from contract state.
const { balance, spending } = await treasury.getTreasuryStatus();
const { phase, commits } = await treasury.getProposalStatus(1n);

// Read from events, page by page. `truncated` says the RPC no longer has the start of the range.
const { events, cursor, truncated } = await treasury.getHistory({ limit: 50 });
```

- **Units.** Amounts are `bigint` in the token's smallest unit (1 XLM is 10,000,000). Times are `bigint` seconds.
- **Create** a treasury with `LihimTreasury.create({ members, config }, { ...TESTNET, wasmHash, publicKey, signTransaction })`. The current hash is in [RELEASE.md](../../contracts/lihim-treasury/RELEASE.md).
- **Change the settings** with `treasury.propose_config(...)`, then vote and execute as usual. The CLI can vote on and execute such a proposal, but has no command to make one.
- **Errors.** A call the contract refuses throws `TreasuryError`, with its `code` and `reason` (like `InDelay`), and is never sent. A vote whose salt is gone throws `LostSaltError`.
- **Another place for votes.** `VoteStore` is an interface with two methods, `add` and `list`. Implement it to keep sealed votes somewhere else, for example in a browser's IndexedDB. It must never overwrite a vote.
- **Contract accounts.** A member can be a smart wallet (a C address). The fee payer is then another account, and the wallet signs its own authorization. Pass a function that does so as the last argument of `send`, `commitVote` or `revealVote`: usually `(tx) => tx.signAuthEntries({ address: wallet, signAuthEntry })`, or with `authorizeEntry` if the wallet has its own signature format. The CLI cannot sign for contract accounts.

`src/contract.ts` is generated from the contract's release build by `npm run generate`.

```sh
npm test -w @lihim/treasury
npm run typecheck -w @lihim/treasury
```

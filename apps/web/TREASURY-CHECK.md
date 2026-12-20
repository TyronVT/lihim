# Treasury check: a full run on Testnet through the web app

Jira LIH-41. Run on 2026-12-20 against Stellar Testnet, with test XLM only.

**Result: every step behaved as designed.** Three members and one account that is not a member used only the screens of the web app. They created a treasury, funded it, paid one proposal, cancelled another during its delay and changed the settings. The script ran to its end, and it checked each result against the contract with the SDK.

**The wallet in this run was a test signer, not the real Varial extension.** Read "What was not checked" before you rely on this document.

## Setup

- Script: [`e2e/testnet-run.mjs`](e2e/testnet-run.mjs), started with `npm run e2e -w @lihim/web`. It uses Chromium through Playwright, and [`e2e/fake-wallet.mjs`](e2e/fake-wallet.mjs) in place of the wallet extension. Each person has their own browser context. It stops at the first result that is not the expected one. It takes about six minutes, most of it waiting.
- The web app ran as a development build on this computer, at 1280 px.
- Treasury, made on the "Create a treasury" screen: [`CBV7PXRP5R2AU4H354YU73HIVOTXBKSN6OCGQ5STYQEGEQXGYAIURPZ3`](https://stellar.expert/explorer/testnet/contract/CBV7PXRP5R2AU4H354YU73HIVOTXBKSN6OCGQ5STYQEGEQXGYAIURPZ3). It runs the same wasm as the [release](../../contracts/lihim-treasury/RELEASE.md), `78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094`.
- Settings: 2 of 3 approvals, a cancel quorum of 2, a cap of 10 XLM every 7 days, 2 minutes each to vote and to reveal, a 90-second delay, and 1 hour to execute. The times are short so the run is short.
- Members:
  - Alice: `GDSWM5342N3XWL6UOK4VUNHH3M7KYACWEGT7HE6EBBQEAVEX2RVIO7OT`
  - Bob: `GC3YTEKHQRRDV2YIEIKAOC5UGLANMU2XC2O2YPSSNV4GFBI6766WX3LV`
  - Carol: `GCXVZNHVNJLKQYNOBRB6SGTYT4LUHAFNEASBSTKCTLNBISQVGXQA4FV7`
- Dave, who is not a member: `GAQN3GAFEHHVD2AP3UQRSX3KGQWUN2DURTPQORLDFDY6ZNR42H4D2QGG`
- Payee: `GBDGE436ICLCY5JKZIGPNV3ZDYIUCEOI6XZM2J42QSE6LNKLOZGMPVM2`

## Create, deposit, propose

| On the screen | Signed by | Transaction | Result, also read from the contract |
|---|---|---|---|
| Create a treasury | Alice | [14aaf9cf…](https://stellar.expert/explorer/testnet/tx/14aaf9cfbe53d483326818ef1c8a70d65eff8b310f31e0712a2cb6f129c733b1) | 3 members, 2 approvals, 2 cancel votes, a cap of 10 XLM |
| Deposit 20 XLM | Dave | [5fbe36d0…](https://stellar.expert/explorer/testnet/tx/5fbe36d0f7c682881db5e02c39fdc37b2486bd6823b812c3845556d4d908040b) | Balance 20 XLM |
| Propose to pay 5 XLM | Alice | [563423f5…](https://stellar.expert/explorer/testnet/tx/563423f57b9c7daac56a97eaa8b126ac49fa1b7f2476afb33446b4f4b4733cd3) | Proposal 1 |
| Propose a cap of 50 XLM | Carol | [04a2bbce…](https://stellar.expert/explorer/testnet/tx/04a2bbceeb35b43766ad813c8978cbe61f17af9a0e97d713dbeeefe4e06e7a47) | Proposal 2 |
| Propose to pay 3 XLM | Bob | [2daa378d…](https://stellar.expert/explorer/testnet/tx/2daa378d4eaa2ed66191879066ae88e9976735d8fb6c12e741ab309efffac655) | Proposal 3 |
| Propose to pay 12 XLM | Alice | [db0b7c97…](https://stellar.expert/explorer/testnet/tx/db0b7c9788d0210afd6d8ef4ab8df1acb65bf40de937dac244ed6488f0ede449) | Proposal 4. The review warned that the amount is over the cap |

Each proposal page opened with the memo in the link and said that the text matches the hash.

## Vote and reveal

| On the screen | Signed by | Transaction | Result, also read from the contract |
|---|---|---|---|
| Seal a vote on proposal 1: approve | Alice | [baab879e…](https://stellar.expert/explorer/testnet/tx/baab879ed3349547939fde44d2a313e024f65433708c0418513640f699a7fe4b) | Sealed |
| Seal a vote on proposal 1: approve | Bob | [52bc83a2…](https://stellar.expert/explorer/testnet/tx/52bc83a2e0ce210d955ca127fe802917a4639f54b9e31ed3c7c77327a07d9230) | Sealed |
| Seal a vote on proposal 1: reject | Carol | [dab51b15…](https://stellar.expert/explorer/testnet/tx/dab51b15dd6a95baf90033b67737cf1ee6f72e5f7b25122ada865e50c68fc40c) | Sealed |
| Seal a vote on proposal 2: approve | Alice | [541dd76f…](https://stellar.expert/explorer/testnet/tx/541dd76f9d9d9d950ac3878699441a4a84cf589836c421aacc57abf2a30deccf) | Sealed |
| Seal a vote on proposal 2: approve | Bob | [ce8be7cf…](https://stellar.expert/explorer/testnet/tx/ce8be7cfb65fde18735a822a7b6ae0c3f17469178c22be91da90a90d3fc76977) | Sealed |
| Seal a vote on proposal 2: approve | Carol | [1b9d367f…](https://stellar.expert/explorer/testnet/tx/1b9d367f6507cf93c9371241efcf9c79b3694db1c4cb37a4504418b43b37d693) | Sealed |
| Seal a vote on proposal 3: approve | Alice | [991c4908…](https://stellar.expert/explorer/testnet/tx/991c4908eabc4adc3a7a7493ed1109b2d714097991418e9255de05a585a66439) | Sealed |
| Seal a vote on proposal 3: approve | Bob | [f8dece5c…](https://stellar.expert/explorer/testnet/tx/f8dece5ce23881db24ef983696cc1d2ebd9fe4aeac736ae8158cc44fedac1b46) | Sealed |
| Seal a vote on proposal 4: approve | Alice | [bdae7715…](https://stellar.expert/explorer/testnet/tx/bdae771582390bbe9443689c7f6803aa294bb6ccaaafbd253ba5b917700d3760) | Sealed |
| Seal a vote on proposal 4: approve | Bob | [e79ff7a9…](https://stellar.expert/explorer/testnet/tx/e79ff7a9c604798f8ac6e8231813c4b361cb093a34eb8da90e2ab18e3764b0a7) | Sealed |
| Reveal on proposal 1, from the backup file | Carol | [3d1517f1…](https://stellar.expert/explorer/testnet/tx/3d1517f1db1588a21de3cba3bc943028ac0bcb24ad5d5e9063359b6a7cea30d2) | Reject |
| Reveal on proposal 1 | Alice | [01908368…](https://stellar.expert/explorer/testnet/tx/019083684d560c715ef3e15c6a0931f7a3812a9d612544da925c13d40e500a99) | Approve |
| Reveal on proposal 1 | Bob | [b1e41b15…](https://stellar.expert/explorer/testnet/tx/b1e41b159186b42f0f70a154d92175ccbf9468be2497e116b591e8baf28e406f) | Approve |
| Reveal on proposal 2 | Alice | [c07cca09…](https://stellar.expert/explorer/testnet/tx/c07cca09bc07959a047c56e518f5b76aa29f6da990a85ab3010b5643d24a68a2) | Approve |
| Reveal on proposal 2 | Bob | [880ee33c…](https://stellar.expert/explorer/testnet/tx/880ee33cd04c0dc0576c0dd6fdfd616c12985f1e09bcc0232516e670816cc2fa) | Approve |
| Reveal on proposal 3 | Alice | [15835190…](https://stellar.expert/explorer/testnet/tx/15835190df2a55b4146cca70f5843014a5f5be940f07660d6ef2e646696bfa13) | Approve |
| Reveal on proposal 3 | Bob | [f68eb705…](https://stellar.expert/explorer/testnet/tx/f68eb70517b37d4b2501491ef380c37c9b3f818b5ff4413d84933fdf476996c1) | Approve |
| Reveal on proposal 4 | Alice | [a931cb83…](https://stellar.expert/explorer/testnet/tx/a931cb833782e57da6d18e4ed3af6b367adc7c5e3bc2b0475fcba5795ae42997) | Approve |
| Reveal on proposal 4 | Bob | [12fd4179…](https://stellar.expert/explorer/testnet/tx/12fd4179b0c481ba881815b2b1b0493a61db9eb20ce9f40fd08196a599f724a6) | Approve |

Carol did not reveal her vote on proposal 2.

## Cancel and execute

| On the screen | Signed by | Transaction | Result, also read from the contract |
|---|---|---|---|
| Vote to cancel proposal 3 | Bob | [5c935a55…](https://stellar.expert/explorer/testnet/tx/5c935a559a1ad1c61baf0343738d9c40d00d5c5abf71616c287ab10ba254959b) | 1 of 2. He had approved it |
| Vote to cancel proposal 3 | Carol | [bdf7d235…](https://stellar.expert/explorer/testnet/tx/bdf7d2359231ccd184392a84872b3ea6dbc9613b071f26e916f17a89b94d6438) | 2 of 2: `Cancelled`. The page has no “Pay now” |
| Pay proposal 1 | Dave | [c236cb85…](https://stellar.expert/explorer/testnet/tx/c236cb852b821bb5d3b4dcb9928833773fb22aa3c699e8e0172f7e3076589c79) | `Executed`. The page shows “Paid” and a new balance of 15 XLM |
| Apply the settings of proposal 2 | Bob | [9ba18418…](https://stellar.expert/explorer/testnet/tx/9ba1841808b44e118cc4b62693ff65983cccb3646b2e61f7c06d5bd92de77a81) | The cap is 50 XLM, in the contract and on the home page |

## Refusals

None of these sent a transaction from the web app.

| Attempt | On the screen | Contract |
|---|---|---|
| Dave, not a member, proposes | No link to propose on the home page. The page for a payment says that only a member can propose, and has no form | A simulated call is refused: `NotMember` (306) |
| Carol reveals before voting closes | The page offers no reveal, and says when to come back | The SDK refuses with `RevealNotOpen` (312), and the choice is not sent |
| Alice pays proposal 4, 12 XLM with a cap of 10 | "This payment is more than the whole spending cap". “Pay now” gives "This payment is more than the spending cap allows in this period" | Still `Executable`, balance still 15 XLM |
| Carol reveals after her browser lost the saved votes | The page says that the secret is not in this browser, and offers no reveal. A backup file of another proposal is refused. The correct file works | The vote is then revealed as reject |
| A payment before the end of the delay | Not tried on the screen | A simulated call is refused: `InDelay` (317) |
| A payment that was cancelled | No “Pay now” | A simulated call is refused: `ProposalCancelled` (319) |

## Final state

| Check | Expected | Measured |
|---|---|---|
| Treasury balance | 20 − 5 = 15 XLM | 15 XLM |
| Payee received | 5 XLM | 5 XLM |
| Proposals 1 and 2 | `Executed` | `Executed`, and the cap is 50 XLM |
| Proposal 3 | `Cancelled` | `Cancelled` |

All 29 transactions are confirmed as successful by the RPC.

## The CLI and the web app

- A treasury made with the CLI, [`CDOZ4D7XAQFZ4UIVXJM5SY43RWORMR2YOBBXUBUUX7VIE5XRMDHFVNJZ`](https://stellar.expert/explorer/testnet/contract/CDOZ4D7XAQFZ4UIVXJM5SY43RWORMR2YOBBXUBUUX7VIE5XRMDHFVNJZ), opened in the web app and showed its 3 members and its cap.
- `lihim-treasury status` read the treasury made in the web app.

## Other checks of the treasury screens

These were one-off scripts on 2026-12-20. They are not in the repository.

| Check | Result |
|---|---|
| Start, create, limits, home, proposal (in the delay, revealing, rejected, not found; ready to pay in light only), deposit, propose, propose settings, and an ID that is not a treasury: at 360 px, light and dark | No sideways scroll. Screenshots were taken of all, and some of them were looked at |
| The same screens with the Tab key | Each control is reached, and has a visible focus ring. The second token choice on “Create” is reached with the arrow keys |
| Connect, open a treasury, propose a payment and vote, with the keyboard only, in dark theme at 360 px | Worked, with real transactions |
| Focus after a declined signature, a connected wallet, a loaded backup file and a closed sheet | Stays in the page |
| No connection to the network | The page says that it can be out of date. New settings cannot be sent until it is read again |

## The polls screens

Checked at 360 px and 1280 px with the app's own demo data in the browser, and no server: sign in, groups, create a group, a poll, results, verify, settings and privacy all rendered. At 360 px, one poll was also answered. The landing page and the signed-out pages were opened with the real configuration.

## What was not checked

- **The real Varial extension.** One deposit and one vote by hand are still open on LIH-41.
- **Polls with a real passkey and the real server.** The demo data has a simulated sign-in and a simulated proof, so this run does not show that a real sign-in, a real answer or a real count works.
- A deploy on Vercel. The full run used a development build. The production build was only opened afterwards: the start, create, limits, home, proposal and deposit pages load, and a saved treasury's ID is not sent to the server before the user opens it.
- Firefox, Safari, a real phone and a screen reader.
- Tokens other than XLM in this run, and members that are smart wallets.

## Known limit

Each proposal gets the next number. If two members send a proposal at the same moment, the network can refuse the second one, and that member pays its fee. The page then says that the transaction failed and to try again. This happened in a first run of the script, which now sends proposals one at a time.

import type { Errors } from "@lihim/treasury";

/**
 * Every user-facing string of the treasury area (/treasury). It is the treasury section of
 * lib/copy.ts, in its own file so that the other routes do not load it.
 *
 * The voice rules at the top of lib/copy.ts apply, with one exception: the treasury is not
 * anonymous, so this file may say wallet, Stellar, XLM, fee and vote. It must never say or
 * suggest that a treasury is anonymous.
 *
 * Words: "treasury", "member", "proposal", "vote", "approve", "reject", "reveal", "cancel vote",
 * "spending cap", "pay". A vote that is committed is "sealed".
 */
export const treasuryCopy = {
  area: {
    title: "Treasury",
    description: "Shared funds that a group controls together. Stellar Testnet only, with test tokens.",
    testnet: "Testnet",
    limitsLink: "Read the limits",
    barLabel: "Treasury",
  },

  tx: {
    pending: "Approve the transaction in your wallet. Then wait for the network.",
    pendingLabel: "Working…",
    done: "The transaction is complete.",
    viewTransaction: "View on Stellar Expert",
    failedTitle: "Nothing was sent",
    uncertainTitle: "Check the treasury first",
  },

  load: {
    failedTitle: "Lihim cannot open this treasury",
    invalidId: "This is not a valid contract ID. A contract ID starts with C and has 56 characters.",
    missing: "There is no contract with this ID on Stellar Testnet.",
    otherContract: "This contract is not a Lihim treasury. Do not send funds to it.",
    backToStart: "Go to your treasuries",
  },

  errors: {
    contract: {
      300: "A treasury must have 2 to 20 members.",
      301: "The member list has the same address two times.",
      302: "The number of approvals must be between 1 and the number of members.",
      303: "The number of cancel votes must be between 1 and the number of members.",
      304: "The spending cap must be more than zero.",
      305: "Each time must be between 1 second and 365 days.",
      306: "This account is not a member of the treasury.",
      307: "The amount must be more than zero.",
      308: "This treasury has no proposal with this number.",
      309: "This proposal is not approved, or it is already complete.",
      310: "This account already voted on the proposal. A vote cannot be changed.",
      311: "Voting on this proposal is closed.",
      312: "Votes cannot be revealed yet. Wait until voting closes.",
      313: "The time to reveal votes is over. A vote that was not revealed does not count.",
      314: "This account did not vote on the proposal, so there is no vote to reveal.",
      315: "This account already revealed its vote.",
      316: "The saved vote does not match the sealed vote.",
      317: "The delay is not over. Wait until it ends.",
      318: "This payment is more than the spending cap allows in this period.",
      319: "The members cancelled this proposal. It cannot be paid.",
      320: "This proposal expired. It cannot be paid.",
      321: "Members can cancel a proposal only during its delay.",
      322: "This account already voted to cancel the proposal.",
      323: "The token of a treasury cannot be changed.",
    } satisfies Record<keyof typeof Errors, string>,
    tokenBalance: "The account that pays does not have enough tokens. An account must also keep a small XLM reserve.",
    tokenTrustline: "The account that pays or receives cannot hold this token yet. It must add a trustline first.",
    tokenNoAccount: "The account that receives does not exist on Testnet yet, and the amount is too small to create it.",
    tokenOther: "The token contract refused the transfer.",
    accountMissing: "This account does not exist on Testnet yet. Add test XLM to it first.",
    declined: "You declined the signature. Nothing was sent.",
    walletChanged: "The account or network in your wallet changed. Nothing was sent. Check the wallet and try again.",
    wallet: "The wallet could not sign. Nothing was sent.",
    notAccepted: "The network did not accept the transaction. Nothing changed. Try again.",
    failedOnChain: "The network refused the transaction. Only its fee was paid. Read the page again before you try again.",
    uncertain:
      "The transaction was signed, but the network did not confirm it. It can still go through. Read the page again before you try again.",
    lostSalt:
      "The secret for this sealed vote is not in this browser. Without it, the vote cannot be revealed and does not count.",
    network: "Lihim cannot connect to the Stellar network. Check your connection and try again.",
    unknown: "An error occurred. Try again.",
  },

  wallet: {},
  start: {},
  home: {},
  proposal: {},
  history: {},
  create: {},
  settings: {},
  deposit: {},
  payment: {},
  vote: {},
  reveal: {},
  cancel: {},
  execute: {},
  proposeSettings: {},
  limits: {},
} as const;

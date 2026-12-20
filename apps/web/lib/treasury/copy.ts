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
    description:
      "Shared funds that a group controls together. A treasury is not anonymous: its members and their revealed votes are public. Stellar Testnet only, with test tokens.",
    testnet: "Testnet",
    limitsLink: "Limits",
    barLabel: "Treasury",
  },

  tx: {
    pending: "Approve the transaction in your wallet. Then wait for the network.",
    pendingLabel: "Working…",
    done: "The transaction is complete.",
    viewTransaction: "View on Stellar Expert",
    failedTitle: "Nothing was sent",
    failedOnChainTitle: "The transaction failed",
    feePaid: "Only the network fee was paid.",
    uncertainTitle: "Check the treasury first",
  },

  load: {
    failedTitle: "Lihim cannot open this treasury",
    invalidId: "This is not a valid contract ID. A contract ID starts with C and has 56 characters.",
    missing: "There is no contract with this ID on Stellar Testnet.",
    otherContract: "This contract is not a Lihim treasury. Do not send funds to it.",
    otherToken:
      "The token of this treasury is not a Stellar Asset Contract. Such a token can take funds from your account. Do not send funds to this treasury.",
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
    accountUnread: "Lihim cannot read your account on Testnet. Check your connection. If the account is new, add test XLM to it first.",
    declined: "You declined the signature. Nothing was sent.",
    walletChanged: "The account or network in your wallet changed. Nothing was sent. Check the wallet and try again.",
    wallet: "The wallet could not sign. Nothing was sent.",
    notAccepted: "The network did not accept the transaction. Nothing changed. Try again.",
    failedOnChain:
      "The network refused the transaction. Usually, another transaction changed the treasury first. Only the network fee was paid. Look at the treasury, then try again.",
    uncertain:
      "The transaction was signed, but the network did not confirm it. It can still go through. Do not send it again until you are sure that it did not.",
    lostSalt:
      "The secret for this sealed vote is not in this browser. Without it, the vote cannot be revealed and does not count.",
    network: "Lihim cannot connect to the Stellar network. Check your connection and try again.",
    unknown: "An error occurred. Try again.",
  },

  wallet: {
    address: "Address",
    you: "You",
    title: "Your wallet",
    looking: "Looking…",
    connect: "Connect wallet",
    connecting: "Approve in Varial…",
    disconnect: "Disconnect",
    open: (shortAddress: string) => `Your wallet: ${shortAddress}`,
    publicNote: "This address is public on the Stellar network. Lihim does not link it to your Lihim account.",
    connected: "The wallet is connected.",
    connectDeclined: "You declined the connection. The wallet is not connected.",
    connectFailed: "Lihim cannot connect to the wallet. Open Varial, unlock it and try again.",

    missingShort: "No wallet",
    missingTitle: "No wallet found",
    missingBody:
      "You can view a treasury without a wallet. To sign a transaction, you must have the wallet Varial (formerly Freighter).",
    missingPhone: "The Varial extension works in desktop browsers. On a phone without this wallet, you can only view a treasury.",
    missingReload: "Install Varial. Then load this page again.",
    install: "Get Varial",
    lookAgain: "Look again",

    wrongNetworkTitle: "Switch to Testnet",
    wrongNetworkBody:
      "Varial uses a different network. Open Varial and choose Testnet. You cannot sign a transaction until then. If Lihim asks, connect the wallet again.",

    unfundedShort: "Add test XLM",
    unfundedTitle: "This account does not exist on Testnet yet",
    unfundedBody: "An account must have XLM before it can send a transaction. Test XLM is free and has no value.",
    fund: "Add test XLM",
    funding: "Adding test XLM…",
    funded: "The account now has test XLM.",
    fundFailed: "Lihim cannot add test XLM now. Try again.",
  },
  start: {
    savedTitle: "Your treasuries",
    savedNote: "This list is only on this device, in this browser. Lihim does not receive it.",
    emptyTitle: "You have no treasuries in this list",
    emptyBody:
      "A treasury holds the funds of a group. The members vote on each payment, and a payment needs enough approvals. All members and payments are public.",
    create: "Create a treasury",
    openTitle: "Open a treasury",
    openLabel: "Contract ID or treasury link",
    openHint: "Ask a member for the link. A contract ID starts with C.",
    open: "Open",
    opening: "Opening…",
    /** One row of the list. `atLeast`: not every proposal was read. */
    openProposals: (count: number, atLeast: boolean) =>
      count === 0
        ? atLeast
          ? "No open proposals in the newest ones"
          : "No open proposals"
        : `${atLeast ? "At least " : ""}${count} open ${count === 1 ? "proposal" : "proposals"}`,
    options: (name: string) => `Options for ${name}`,
    rename: "Change the name",
    renameTitle: "Name this treasury",
    nameLabel: "Name",
    nameHint: "Only this browser keeps the name. Leave it empty to show the contract ID.",
    save: "Save",
    remove: "Remove from the list",
    removeTitle: "Remove this treasury from the list?",
    removeBody: "The treasury and its funds do not change. You can open it again with its link.",
    copyLink: "Copy the link",
    copied: "The link is copied.",
  },
  home: {
    contract: "Contract ID",
    balance: "Balance",
    issuer: (code: string) => `Issuer of ${code}`,
    refresh: "Refresh",
    deposit: "Deposit",
    proposePayment: "Propose a payment",
    proposeSettings: "Propose new settings",
    notMemberTitle: "Your account is not a member",
    notMemberBody: "You can view this treasury, deposit, and execute approved proposals. You cannot propose or vote.",

    spendingTitle: "Spending in this period",
    paid: "Paid",
    remaining: "The cap still allows",
    periodEnds: "The period ends",
    periodOver: "This period is over. Refresh the page to see the new one.",

    proposalsTitle: "Proposals",
    proposalsEmptyTitle: "No proposals yet",
    proposalsEmptyBody: "A member can propose a payment or new settings.",
    proposalsFailed: "Lihim cannot read the proposals",
    proposalFailed: "Lihim cannot read this proposal. Refresh the page.",
    pay: (amount: string, recipient: string) => `Pay ${amount} to ${recipient}`,
    changeSettings: "Change the settings",
    number: (id: bigint) => `Proposal ${id}`,
    left: (time: string) => `${time} left`,
    stepOver: "This step is over. Lihim reads the proposal again.",
    /** What the connected account can do now. */
    action: {
      vote: "You can vote",
      reveal: "You can reveal your vote",
      cancel: "You can vote to cancel",
      execute: "You can execute it",
    },
    shown: (shown: number, total: bigint) => `The newest ${shown} of ${total} proposals are shown.`,
    more: "Show more",

    membersTitle: (count: number) => `Members (${count})`,
    settingsTitle: "Settings",
    shareTitle: "Share this treasury",
    shareBody: "Anyone with the link can view this treasury. They do not need a wallet.",
  },
  proposal: {
    title: (id: string) => `Proposal ${id}`,
    back: "Back to the treasury",
    refresh: "Refresh",
    refreshing: "Reading…",
    staleTitle: "This page can be out of date",
    stale: "Lihim could not read the newest state. The page shows what it read before.",

    unknownTitle: "Proposal not found",
    invalidId: "This is not a valid proposal number. A proposal number is a whole number from 1.",
    failedTitle: "Lihim cannot read this proposal",

    content: "What it does",
    payment: "Payment",
    settingsChange: "Settings change",
    recipient: "Pays to",
    proposer: "Proposed by",
    created: "Proposed on",

    change: {
      open: "If this proposal is applied, it changes these settings. “Now” is what the treasury uses today.",
      executed: "This proposal applied these settings. A later proposal can change them again.",
      closed: "This proposal asked for these settings. It was not applied.",
      nothing: "These settings are the same as the settings of the treasury today.",
      rest: "The other settings do not change.",
      now: "Now",
      next: "New",
      members: "Members",
      added: "Added",
      removed: "Removed",
    },

    progress: "Progress",
    timeZone: "Dates are in Philippine time. The times follow the Stellar ledger.",
    phases: {
      Voting: { title: "Voting is open", body: "Members approve or reject. Each choice stays sealed until voting ends." },
      Revealing: { title: "Members reveal their votes", body: "A vote that is not revealed in time does not count." },
      Approved: { title: "Approved, in the delay", body: "Members can still vote to cancel until the delay ends." },
      Executable: { title: "Ready to pay", body: "Any account can send the payment until the proposal expires." },
      Executed: { title: "Paid", body: "The treasury sent the payment." },
      Rejected: { title: "Rejected", body: "The proposal did not get enough approvals. Nothing was paid." },
      Cancelled: { title: "Cancelled", body: "Members cancelled the proposal during the delay. It cannot be paid." },
      Expired: { title: "Expired", body: "The payment was not sent in time. It cannot be paid." },
    },
    /** Replaces the words about a payment when the proposal changes settings. */
    changePhases: {
      Executable: { title: "Ready to apply", body: "Any account can apply the new settings until the proposal expires." },
      Executed: { title: "Settings changed", body: "The new settings were applied to the treasury." },
      Rejected: { title: "Rejected", body: "The proposal did not get enough approvals. The settings did not change." },
      Cancelled: { title: "Cancelled", body: "Members cancelled the proposal during the delay. It cannot be applied." },
      Expired: { title: "Expired", body: "The new settings were not applied in time. They cannot be applied." },
    },
    steps: {
      voting: "Voting",
      reveal: "Reveal",
      delay: "Delay",
      ready: "Ready to pay",
      executed: "Paid",
      rejected: "Rejected",
      cancelled: "Cancelled",
      expired: "Expired",
    },
    changeSteps: { ready: "Ready to apply", executed: "Settings changed" },
    stepState: { over: "Over", current: "Current step", next: "Not started", complete: "Complete", stopped: "Final" },
    timeLeft: (time: string) => `${time} left`,
    until: (date: string) => `Until ${date}`,
    approvedOn: (date: string) => `Approved on ${date}`,
    lasts: (time: string) => `${time} after approval`,
    lastsAfterDelay: (time: string) => `${time} after the delay`,
    stepEnded: "This step ended. Lihim reads the new state from the network. This can take a few seconds.",

    action: "What you can do",
    actionLabels: {
      vote: "Vote on this proposal",
      reveal: "Reveal your vote",
      cancel: "Vote to cancel",
      execute: "Pay now",
      executeChange: "Apply the new settings",
    },
    noAction: {
      final: "This proposal is complete. There is nothing more to do.",
      rejected: "This proposal is rejected. There is nothing more to do.",
      cancelled: "This proposal is cancelled. There is nothing more to do.",
      expired: "This proposal expired. There is nothing more to do.",
      walletLoading: "Lihim looks for your wallet.",
      walletMissing:
        "This page is view-only, because there is no supported wallet in this browser. To vote or pay, open it in a desktop browser that has Varial (formerly Freighter).",
      walletDisconnected: "Connect your wallet to see what you can do.",
      walletNetwork: "Your wallet is not on Testnet. Change the network in your wallet.",
      notMember: "This account is not a member of the treasury. It can read this proposal, but it cannot vote.",
      sealed: "Your vote is sealed and cannot be changed. Come back when voting ends, and reveal it.",
      didNotVote: "This account did not vote on the proposal, so there is no vote to reveal.",
      revealed: "You revealed your vote. The result depends on the other members.",
      votedToCancel: "You voted to cancel this proposal. It stops when there are enough cancel votes.",
    },

    memo: {
      title: "Memo",
      hash: "Memo hash (SHA-256)",
      explain: "Only this hash is on the network. The proposer shares the text.",
      fromLink: "Text from the link",
      label: "Check the memo text",
      hint: "Paste the exact text. Spaces and capital letters count. The text stays in this browser.",
      matches: "The text matches the hash.",
      differs: "The text does not match the hash. Do not trust it.",
    },

    votes: "Votes",
    sealedCount: "Sealed votes",
    membersCount: (count: number, members: number) => `${count} of ${members} members`,
    sealedNote: "Everyone can see who voted. Nobody can see a choice before voting ends.",
    approvals: "Approvals",
    rejections: "Rejections",
    notRevealed: "Not revealed",
    cancelVotes: "Cancel votes",
    needed: (count: number, needed: number) => `${count} of ${needed} needed`,
    memberVote: {
      none: "No vote",
      noneYet: "No vote yet",
      sealed: "Vote sealed",
      notRevealed: "Not revealed",
      approve: "Approve",
      reject: "Reject",
      cancel: "Voted to cancel",
    },
    otherVotes: (count: number) =>
      count === 1
        ? "The count includes 1 vote from an account that is not a member now."
        : `The count includes ${count} votes from accounts that are not members now.`,
    otherCancels: (count: number) =>
      count === 1
        ? "The count includes 1 cancel vote from an account that is not a member now."
        : `The count includes ${count} cancel votes from accounts that are not members now.`,

    rules: "Rules of this proposal",
    rulesNote: "These rules were set when the proposal was made. A later settings change does not move them.",
    threshold: "Approvals needed",
    cancelQuorum: "Cancel votes needed",
    fewerMembers: (set: number, members: number) =>
      `The rule was ${set} cancel votes. The treasury now has only ${members} members, so ${members} are enough.`,
    delay: "Delay after approval",
    expiry: "Time to pay after the delay",
    expiryChange: "Time to apply after the delay",
  },
  history: {
    title: "Activity",
    loading: "Lihim reads the activity. This can take some seconds.",
    failed: "Lihim cannot read the activity",
    failedBody: "The balance and the proposals on this page are not affected.",
    empty: (days: number) => `There was no activity in the last ${days} ${days === 1 ? "day" : "days"}.`,
    truncated: (days: number) =>
      `Older activity is not in this list. The network provider keeps activity for about ${days} ${days === 1 ? "day" : "days"} only. The balance and the proposals on this page are still complete.`,
    unlistedFunds:
      "The balance includes funds that this list does not show. They came in before the list starts, or without a deposit to the treasury. The balance on this page is still complete.",
    more: "Show more",
    event: {
      deposit: (from: string, amount: string) => `${from} deposited ${amount}.`,
      proposed: (id: bigint, who: string, amount: string, to: string) => `${who} proposed to pay ${amount} to ${to} (proposal ${id}).`,
      proposedConfig: (id: bigint, who: string) => `${who} proposed new settings (proposal ${id}).`,
      committed: (id: bigint, who: string) => `${who} sealed a vote on proposal ${id}.`,
      revealed: (id: bigint, who: string, approve: boolean) => `${who} revealed a vote to ${approve ? "approve" : "reject"} proposal ${id}.`,
      approved: (id: bigint, approvals: number) =>
        `Proposal ${id} was approved with ${approvals} ${approvals === 1 ? "approval" : "approvals"}.`,
      cancelVote: (id: bigint, who: string) => `${who} voted to cancel proposal ${id}.`,
      cancelled: (id: bigint, cancels: number) =>
        `Proposal ${id} was cancelled with ${cancels} cancel ${cancels === 1 ? "vote" : "votes"}.`,
      executed: (id: bigint, amount: string, to: string) => `The treasury paid ${amount} to ${to} (proposal ${id}).`,
      configChanged: (id: bigint) => `The new settings of proposal ${id} started.`,
      unknown: "The treasury recorded an event that this page does not know.",
    },
  },
  create: {
    title: "Create a treasury",
    description: "Set the members and the rules. All members, settings, payments and revealed votes are public.",
    review: "Review the settings",
    checking: "Checking the token…",
    reviewTitle: "Check the settings",
    tokenNever: "The token can never change.",
    othersByProposal: "The members and the other settings can change only through a proposal that the members approve.",
    you: "You",
    token: "Token",
    tokenIssuer: (issuer: string) => `Issued by ${issuer}`,
    tokenContract: (id: string) => `Contract ID: ${id}`,
    submit: "Create the treasury",
    needWallet: "Connect a wallet on Testnet to create the treasury. That account pays the network fee.",
    edit: "Change the settings",
    uncertain: "The treasury can exist already. Look at your account on Stellar Expert before you create it again.",
    openAccount: "Open your account on Stellar Expert",
    done: "The treasury is ready",
  },
  settings: {
    /** The settings in words: the review, the home page and settings proposals. */
    rows: {
      threshold: "Approvals needed",
      cancelQuorum: "Cancel votes needed",
      cap: "Spending cap",
      voting: "Time to vote",
      reveal: "Time to reveal votes",
      delay: "Delay after approval",
      expiry: "Expiry",
      ofMembers: (count: number, members: number) => `${count} of ${members} members`,
      capValue: (amount: string, token: string, period: string) => `${amount} ${token} every ${period}`,
      expiryValue: (time: string) => `${time} after the delay`,
    },

    members: "Members",
    membersHint: "Enter the Stellar address of each member. An address starts with G or C.",
    member: (n: number) => `Member ${n}`,
    addMember: "Add a member",
    removeMember: (n: number) => `Remove member ${n}`,
    quorums: "Votes",
    thresholdHint: "This number of members must approve a proposal before it can be paid.",
    cancelQuorumHint: "This number of members can stop an approved proposal during the delay.",
    ofMembers: (n: number) => `of ${n}`,
    spending: "Token and spending cap",
    token: "Token",
    tokenXlm: "Test XLM",
    tokenOther: "Another token",
    tokenId: "Token contract ID",
    tokenIdHint: "Enter the contract ID of a Stellar Asset Contract. It starts with C.",
    tokenFixed: "The token of a treasury can never change.",
    capHint: "The treasury cannot pay more than this amount in one period.",
    capLabel: (token: string | null) => (token ? `Spending cap in ${token}` : "Spending cap"),
    period: "Period of the spending cap",
    periodHint: "A new period starts when the last one ends.",
    times: "Times",
    votingHint: "Members seal their votes during this time.",
    revealHint: "Members reveal their votes during this time. A vote that is not revealed does not count.",
    delayHint: "An approved proposal waits for this time. Members can cancel it only during the delay.",
    expiryHint: "After the delay, the proposal can be paid during this time. Then it expires.",
    unitOf: (label: string) => `${label}: unit`,
    units: { d: "days", h: "hours", m: "minutes", s: "seconds" },

    invalidMember: "This is not a valid Stellar address. An address starts with G or C and has 56 characters.",
    invalidToken: "This is not a valid contract ID. A contract ID starts with C and has 56 characters.",
    notAssetToken: "This is not a Stellar Asset Contract on Testnet. A treasury can hold no other type of token.",
    invalidCap: "Enter an amount more than zero, with at most 7 decimals and no commas. For example, 100.5.",
    invalidTime: "Enter a whole number.",

    warnings: {
      notMember: {
        title: "Your account is not a member",
        body: "The account in your wallet is not in the member list. It cannot propose, vote or cancel.",
      },
      allMustApprove: {
        title: "All members must approve",
        body: "If one member loses a key, the treasury can never pay. Its funds then stay frozen.",
      },
      contractMember: {
        title: "A smart wallet cannot sign here yet",
        body: "A member address that starts with C is a smart wallet. It cannot vote or propose in this app yet.",
      },
    },
  },
  deposit: {
    title: "Deposit",
    description: "Any account can add funds to this treasury. Your address and the amount are public.",
    balances: "Balances",
    treasury: "Treasury",
    yours: "Your account",
    noBalance: "Your account cannot deposit now",
    amount: (token: string) => `Amount in ${token}`,
    reserveHint: "Keep some XLM in your account for its reserve and the network fee.",
    tooMuch: (balance: string) => `Your account has only ${balance}.`,
    finalTitle: "You cannot take a deposit back",
    finalBody: "After the deposit, the funds belong to the treasury. They can leave it only through a proposal that the members approve.",
    needWallet: "Connect a wallet on Testnet to deposit.",
    uncertain: "Press “Refresh” and look at the balances before you deposit again.",
    done: "The deposit is complete",
  },
  payment: {
    title: "Propose a payment",
    description: "The treasury pays only if enough members approve the proposal.",
    needWallet: "Only a member can propose a payment. Connect the wallet of a member on Testnet.",
    notMember: "Only a member can propose a payment. Choose a member account in your wallet.",

    recipient: "Pay to",
    recipientHint: "Enter the Stellar address that receives the payment. It starts with G or C.",
    amount: (token: string) => `Amount in ${token}`,
    memo: "Memo",
    memoHint: "Tell the members what the payment is for. Do not write secret information here.",
    invalidAmount: "Enter an amount more than zero, with at most 7 decimals and no commas. For example, 100.5.",
    ownAddress: "This is the address of the treasury itself. Enter a different address.",
    memoMissing: "Enter a memo. The members need it to know what the payment is for.",
    review: "Review the payment",
    checking: "Checking the recipient…",

    reviewTitle: "Check the payment",
    amountRow: "Amount",
    proposer: "Proposed by",
    publicTitle: "What other people can see",
    publicBody:
      "The recipient, the amount and your address are public. Only a hash of the memo is on the network. After you send the proposal, you get a link that includes the memo. Anyone with that link can read the memo.",
    submit: "Send the proposal",
    edit: "Change the payment",
    uncertain: "The proposal can exist already. Look at the proposals of the treasury before you send it again.",
    openTreasury: "Open the treasury in a new tab",
    done: "The proposal is ready. Share its link with the members.",

    warnings: {
      overCap: {
        title: "The amount is more than the spending cap",
        body: "With the settings of today, the treasury can never pay this amount. The members must first approve a higher cap.",
      },
      overBalance: {
        title: "The amount is more than the balance",
        body: "The treasury does not have enough funds now. It needs a deposit before it can pay.",
      },
      noAccount: {
        title: "The recipient does not exist on Testnet",
        body: "Make sure that the address is correct. If it is correct, add test XLM to the account before the payment.",
      },
      noContract: {
        title: "There is no contract with this address on Testnet",
        body: "Make sure that the address is correct. Funds that the treasury sends to a wrong address can be lost.",
      },
      cannotReceive: {
        title: "The recipient cannot receive this token now",
        body: "The account must have a trustline for the token, and the issuer must permit the account to hold it. Until then, the payment fails.",
      },
      unchecked: {
        title: "Lihim cannot check the recipient now",
        body: "Make sure that the address exists on Testnet and can receive the token.",
      },
    },

    /** On the proposal page, next to a memo that matches. */
    shareTitle: "Share the proposal and its memo",
    shareBody: "Send this link to the members. Anyone with the link can read the memo.",
    copyLink: "Copy the link with the memo",
  },
  vote: {
    choice: "Your choice",
    before: [
      "You cannot change your vote after you seal it.",
      "Everyone can see at once that you voted. Your choice stays sealed until you reveal it.",
      "When you reveal your vote, your choice becomes public and stays with your address.",
    ],
    /** The reveal has a start and an end, so say both before the member votes. */
    comeBack: (from: string, until: string) =>
      `Come back to reveal your vote after ${from} and before ${until}. A vote that is not revealed does not count.`,
    seal: "Seal my vote",
    sealAs: { approve: "Seal my vote: approve", reject: "Seal my vote: reject" },
    notSaved: "This browser could not save the secret of your vote, so Lihim did not send the vote. Allow this site to save data, then try again.",
    uncertain:
      "This browser saved your vote. If this page shows later that your vote is sealed, you do not have to do anything. If not, you can vote again.",
    sealed: "Your vote is sealed",
    backup: {
      title: "Keep the secret of your vote",
      body: "Reveal your vote from this browser, or keep the backup file. You cannot reveal your vote without one of them.",
      warning: "Anyone who has the backup file can see your choice. Do not share it.",
      download: "Download the backup file",
      lostTitle: "The secret of this vote is not in this browser",
      lost: "Reveal your vote from the browser that you voted with. You can also load the backup file here after voting ends. If you do not reveal your vote, it does not count.",
    },
  },
  reveal: {
    saved: "Your sealed choice",
    savedNote: "This choice comes from this device. It is not public yet.",
    until: (date: string, left: string) => `Reveal your vote before ${date} (${left} left). After that, it does not count.`,
    before: "When you reveal your vote, everyone can see your choice. It stays public with your address.",
    decided: (date: string) =>
      `The other votes already decided the result, so your vote does not change it. You can reveal it until ${date}.`,
    submit: "Reveal my vote",
    done: "Your vote is now public",
    doneApproved: (date: string) => `Your vote is now public. The proposal is approved, and its delay ends on ${date}`,
    lostTitle: "The secret of your vote is not in this browser",
    lost: "Load the backup file, or reveal your vote from the browser that you voted with. Without the secret, your vote counts as an abstention: it does not approve or reject.",
    readFailedTitle: "Lihim cannot read the saved votes in this browser",
    load: "Load the backup file",
    loaded: "The backup file is correct.",
    refused: {
      invalid: "This file is not a backup of a sealed vote, or it is damaged.",
      otherTreasury: "This backup is for a different treasury.",
      otherProposal: "This backup is for a different proposal.",
      otherMember: "This backup is for a different member. Check the account in your wallet.",
      otherVote: "This backup does not match your sealed vote.",
    },
    /** In the list of treasuries. */
    waiting: (count: number) => `${count} ${count === 1 ? "vote" : "votes"} to reveal`,
  },
  cancel: {
    explain:
      "You can vote to stop this proposal, even if you approved it. If there are enough cancel votes before the delay ends, it stops permanently.",
    timeLeft: "Time left",
    confirmTitle: "Vote to cancel this proposal?",
    confirmBody: "Your cancel vote and your address are public. You cannot take the vote back.",
    confirmLast: "This is the last vote that is needed. It cancels the proposal permanently.",
    goBack: "Go back",
    recorded: "Your cancel vote is recorded",
    cancelled: "The proposal is cancelled",
    byOthers: "Other members reached the number of cancel votes first. Your vote is not needed.",
    delayEnded: "The delay is over. Members cannot cancel this proposal now.",
  },
  execute: {
    payment: {
      explain: "Any account can send this payment. The funds come from the treasury. Your account pays only the network fee.",
      done: "Paid",
      byOther: "Another account sent this payment first. The treasury paid it only one time.",
      complete: "The treasury sent this payment. It paid it only one time.",
    },
    change: {
      explain:
        "Any account can apply the new settings. “What it does” on this page shows what changes. Your account pays only the network fee.",
      done: "Settings changed",
      byOther: "Another account applied these settings first. They are in force now.",
      complete: "The new settings are in force now.",
    },
    amount: "Amount",
    newSettings: "The new settings are in force now. “What it does” on this page shows them.",
    newBalance: "New balance of the treasury",
    readingBalance: "Reading…",
    balanceFailed: "Lihim cannot read it now. Look at the page of the treasury.",

    overWholeCap: {
      title: "This payment is more than the whole spending cap",
      body: (amount: string, cap: string) =>
        `The payment is ${amount}, but the cap for one period is ${cap}. The treasury can never pay it with the settings of today.`,
      then: (expires: string) => `Members must first approve new settings with a higher cap. This proposal expires on ${expires}.`,
    },
    overCap: {
      title: "The spending cap leaves too little in this period",
      body: (amount: string, remaining: string) => `The payment is ${amount}, but the cap leaves only ${remaining} until the next period.`,
      wait: (starts: string, expires: string) =>
        `The next period starts on ${starts}. You can pay then, because this proposal expires after that, on ${expires}.`,
      expiresFirst: (starts: string, expires: string) =>
        `The next period starts on ${starts}. This proposal expires before that, on ${expires}. Propose the payment again.`,
    },
    lowBalance: {
      title: "The treasury does not have enough funds",
      body: (amount: string, balance: string) => `The payment is ${amount}, but the treasury has only ${balance}.`,
      then: (missing: string, expires: string) => `Deposit ${missing} or more. This proposal expires on ${expires}.`,
    },
    noFunds: "The treasury does not have enough funds for this payment.",
    changeExpired: "This proposal expired. Its settings cannot be applied.",
    changeRefused: (reason: string) =>
      `The treasury cannot use these settings now. ${reason} This proposal cannot be applied. Propose new settings.`,
  },
  proposeSettings: {
    title: "Propose new settings",
    description: "The settings change only if the members approve this proposal. The proposal and your address are public.",
    review: "Review the changes",
    reviewTitle: "Check the changes",
    notMember: "Only a member can propose new settings. Connect the account of a member.",
    nothingTitle: "There is nothing to propose",
    nothing: "These settings are the same as the settings of the treasury today. The order of the members does not count.",
    removeSelf: {
      title: "You remove yourself",
      body: "After this change is applied, your account is not a member. It cannot propose, vote, reveal or cancel.",
    },
    openTitle: "Proposals that are open now",
    open: "Each open proposal keeps its approval count, its cancel count and its times. This proposal also uses the rules of today.",
    openRemoved:
      "After the change is applied, a removed member cannot vote, reveal a vote or cancel on an open proposal. If that member did not reveal a sealed vote before then, the vote does not count.",
    openOthers: "A settings proposal sets the member list and all settings. If two are applied, the last one replaces the first.",
    memo: "Memo",
    memoHint: "Tell the members why the settings must change. The network keeps only a hash of this text.",
    memoShare: "The link of the proposal page will contain the memo. Send that link to the members. Anyone who has it can read the memo.",
    memoMissing: "Enter a memo.",
    submit: "Propose the changes",
    needWallet: "Connect the wallet of a member to propose the changes. That account pays the network fee.",
    edit: "Change the settings",
    uncertain: "The proposal can exist already. Look at the proposals of the treasury before you send it again.",
    done: "The proposal is open for votes",
  },
  /** Must agree with "Limits and trust assumptions" in packages/treasury/README.md. */
  limits: {
    title: "Limits of the treasury",
    description: "Read this page before you use a treasury, even for a test.",
    back: "Treasury",
    sections: [
      {
        title: "Only for tests",
        items: [
          "The treasury uses Stellar Testnet and test tokens only. Do not use it with real funds.",
          "The treasury is a prototype. It has tests, but it has no security review and no audit.",
          "Testnet is reset from time to time. A reset erases every treasury.",
        ],
      },
      {
        title: "Votes are sealed, not anonymous",
        items: [
          "Anyone can see the members, the balance, the proposals and the payments of a treasury.",
          "Anyone can see that you voted. A sealed vote hides only your choice, and only until you reveal it.",
          "After you reveal a vote, your choice and your address stay public. The group can see who approved each payment.",
        ],
      },
      {
        title: "Lost keys can freeze the funds",
        items: [
          "Each payment needs a set number of approvals. If fewer members approve and reveal their votes, nothing is paid.",
          "If too many members lose their keys, the group cannot reach that number again. Then the funds are frozen. There is no admin, so nobody can recover them.",
          "If 2 of 3 members must approve, the group can lose one key. If all members must approve, it can lose none.",
          "If a member loses a key, replace that member soon. Propose new settings while there are sufficient members to approve them.",
        ],
      },
      {
        title: "The spending cap and the delay do not remove the risk",
        items: [
          "The spending cap limits how much the treasury can pay in one period. It does not stop members who work together, or a thief who has their keys.",
          "The delay gives members time to cancel a payment. It helps only if sufficient members see the payment and vote to cancel it.",
          "A group that can approve a payment can also change the settings, after the same delay.",
        ],
      },
      {
        title: "The history is temporary",
        items: [
          "The history comes from a network service that keeps events for a limited time. On the public Testnet service, this is approximately 7 days.",
          "The settings, the balance, the proposals and the votes do not depend on the history. They come from the contract.",
          "Stellar can archive the data of a treasury that nobody uses for more than 30 days. Archived data is not lost. Any account can restore it.",
        ],
      },
      {
        title: "Your sealed votes stay on this device",
        items: [
          "Your choice and its secret are saved only in this browser. You need them to reveal your vote.",
          "Reveal your vote from the same browser, or keep the backup file. Without the secret, your vote does not count.",
          "Anyone who can open the backup file or this browser can see your choice before you reveal it.",
          "The list of your treasuries is also saved only in this browser.",
        ],
      },
    ],
  },
} as const;

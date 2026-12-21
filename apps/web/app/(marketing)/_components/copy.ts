import type { IconName } from "@/components";

/**
 * Text of the landing page. Not in lib/copy.ts, because each screen of the app loads that file.
 * The voice rules there apply here too, with one exception: this page explains the technology, so
 * it may name the proof, the nullifier and Stellar.
 */
export const landingCopy = {
  description:
    "Anonymous polls for groups, verified on Stellar with Semaphore V4 zero-knowledge proofs. Only members can answer, and each member answers one time. Nobody can see who gave which answer. For money, a treasury lets the group approve each payment with a sealed vote.",

  nav: {
    label: "Page sections",
    home: "Lihim home",
    how: "How it works",
    proof: "The proof",
    technology: "The technology",
    treasury: "Treasury",
  },

  open: "Open Lihim",

  hero: {
    before: "Say what you",
    veiled: "really",
    after: "think.",
    lede: "Anonymous polls for your group, verified on Stellar. Each member answers one time. Nobody can see who gave which answer. This includes the admin.",
    proof: "See the proof",
    treasury: "For the group's money, there is a treasury",
  },

  example: {
    title: "Example poll",
    question: "Where do we go for the retreat this term?",
    options: ["The beach", "The mountains", "Stay in the city"],
    yours: "Your answer",
    none: "Select an answer",
    admin: "The admin sees",
    adminSees: "One more answer, no name",
    public: "The public sees",
    publicSees: "The count, no names",
  },

  compare: {
    title: "Other group polls fail in one way or another",
    caption: "A comparison of Lihim with anonymous forms and forms that need a login",
    need: "What you need",
    columns: ["Anonymous form", "Login form", "Lihim"],
    yes: "Yes",
    no: "No",
    rows: [
      { need: "Only members can answer", cells: [false, true, true] },
      { need: "One answer per person", cells: [false, true, true] },
      { need: "Nobody sees who gave which answer", cells: [true, false, true] },
      { need: "Anyone can count the answers again", cells: [false, false, true] },
    ],
  },

  how: {
    title: "How it works",
    intro: "There are five steps. You see only one touch.",
    steps: [
      {
        icon: "passkey",
        title: "Join with a passkey",
        body: "Open the invite. Use Face ID or your fingerprint. For polls, you do not need a password, a wallet or a seed phrase.",
      },
      {
        icon: "members",
        title: "Get a secret for each group",
        body: "Your phone derives a new identity for this group. Only its public commitment goes into the tree.",
      },
      {
        icon: "verified",
        title: "Prove, do not tell",
        body: "When you answer, your browser proves that you are a member. This takes about one second.",
      },
      {
        icon: "send",
        title: "A relay sends it",
        body: "The relay uses no cookies and writes no IP addresses to its logs. No Stellar account is connected to you.",
      },
      {
        icon: "results",
        title: "Anyone can count again",
        body: "Stellar checks the proof. The public verify page counts the answers again from chain data.",
      },
    ] satisfies { icon: IconName; title: string; body: string }[],
  },

  proof: {
    title: "The proof",
    intro:
      "Each answer comes with a Semaphore V4 proof, and a contract on Stellar checks it. The proof says: “I am a member of this group, and this is my one answer to this poll.” It does not say which member.",
    algorithmTitle: "The algorithm, step by step",
    algorithmIntro:
      "Lihim uses the same circuits, verification keys and JS libraries as upstream Semaphore V4. Lihim adds the Stellar part: the group tree, the Groth16 verifier and the storage for nullifiers.",
    algorithm: [
      {
        title: "Identity, one per group",
        math: `prf  = WebAuthn-PRF(passkey, sha256("lihim/v1"))
sk   = HKDF-SHA256(prf, "lihim/sem/" ‖ group)
// on Baby Jubjub
(pk, secretScalar) = EdDSA-Poseidon(sk)`,
        body: "Your phone derives it from your passkey. Thus, a new phone gets the same identities. Each group gives a different key. Nobody can connect your groups on-chain.",
      },
      {
        title: "Commitment",
        math: `C = Poseidon(pk.x, pk.y)`,
        body: "The public value that goes on-chain. It shows that a person joined. It does not show who.",
      },
      {
        title: "Group tree",
        math: `root = LeanIMT_Poseidon(C₀, C₁, …, Cₙ₋₁)
depth ∈ 1..32,  insert ≈ depth hashes`,
        body: "A Lean Incremental Merkle Tree in the Soroban contract, with Poseidon on-chain. When a poll opens, the contract freezes its root.",
      },
      {
        title: "Nullifier",
        math: `N = Poseidon(scope, secretScalar)
scope = poll id,  message = your answer`,
        body: "The same member and the same poll always give the same N. Thus, the contract rejects a second answer. A new poll gives a different N.",
      },
      {
        title: "Groth16 proof over BN254",
        math: `public  = [root, N, h(message), h(scope)]
private = [secretScalar, leaf index, siblings]
h(x)    = keccak256(x) >> 8
π       = 8 field elements`,
        body: "Your browser builds it in a Web Worker. It uses the official Semaphore V4 circuits and the keys from the PSE trusted setup ceremony. There is one verification key for each tree depth.",
      },
      {
        title: "On-chain check",
        math: `// bn254 g1_msm
L = IC₀ + Σ sᵢ·ICᵢ
// pairing_check
e(−A, B)·e(α, β)·e(L, γ)·e(C, δ) = 1
root ∈ recent roots,  N ∉ used  →  store N`,
        body: "LihimVerifier does the pairing check on the native BN254 host functions of Stellar. It rejects inputs that are not on the curve or not in range. Then LihimSemaphore keeps N and emits ProofValidated.",
      },
    ],
    doesTitle: "What the proof guarantees",
    does: [
      "The answer came from a member in the member tree of the group.",
      "Each member answers each poll one time (one nullifier for each poll).",
      "Nobody can connect your answers in different polls and groups.",
      "Each counted answer passed the same on-chain check. Thus, anyone can count the answers again.",
    ],
    doesNotTitle: "What the proof does not do",
    doesNot: [
      "Decide who is a member. The group admin decides this.",
      "Hide that you joined. The admin sees the member list. The admin never sees the answers.",
      "Hide the live count from the chain. Lihim hides live results only in the app.",
      "Prevent guesses in a very small group. For this reason, a poll needs a minimum of five members.",
    ],
  },

  demo: {
    view: "Whose view",
    device: "Your phone",
    chain: "The chain",
    deviceNote: "Only you see the highlighted leaf.",
    chainNote: "All people see the 8 leaves. Nobody sees which leaf is yours.",
    you: "you",
    root: "root",
    answer: "Your answer (the message)",
    yes: "Yes",
    no: "No",
    poll: "Which poll (the scope)",
    pollName: (n: string) => `Poll #${n}`,
    prove: "Prove that I am a member",
    again: "Try to answer again",
    climbing: "Climbing the tree…",
    proving: "Proving…",
    other: "Be a different member",
    status: {
      idle: "Select an answer. Then prove that you are a member.",
      climbing: "Hashing up the tree with Poseidon…",
      proving: "The browser builds the Groth16 proof…",
      accepted: "Accepted. The chain checked the proof and kept the nullifier.",
      rejected: "Rejected. The chain has this nullifier. This member answered this poll before.",
    },
    publicTitle: "Public signals",
    publicCaption: "These go with the proof. Anyone can read them on Stellar.",
    yourAnswer: (choice: string) => `your answer: ${choice}`,
    points: "π: 8 BN254 field elements",
    privateTitle: "Private inputs",
    privateDevice: "These stay on your phone. Lihim never sends them and never keeps them.",
    privateChain: "These are not in the transaction. The chain never sees them.",
    siblings: (n: number) => `${n} hashes (dashed in the tree)`,
    hidden: "hidden",
    standIn: "The hashes in this example are stand-ins. They are not real Poseidon output.",
    treeChain: "Merkle tree of 8 member commitments. The chain sees only the root. No leaf has a mark.",
    treeDevice: (leaf: number, atRoot: boolean) =>
      `Merkle tree of 8 member commitments. Your leaf is number ${leaf}.` +
      (atRoot ? " The path from your leaf to the root is highlighted." : ""),
  },

  treasury: {
    title: "Spend the group's money together",
    intro:
      "Polls never move money. For money, Lihim has a treasury. The members vote on each payment, and nothing leaves until enough of them approve.",
    example: {
      title: "Example proposal",
      payment: "Pay 120 XLM to the retreat venue",
      rule: "2 of 3 members must approve.",
      votesLabel: "Votes",
      you: "you",
      notYet: "Not voted",
      sealedLabel: "Sealed",
      approve: "Approve",
      reject: "Reject",
      seal: "Seal my vote",
      reveal: "Reveal the votes",
      again: "Start again",
      status: {
        voting: "Two members voted. Anyone can see that. Nobody can see how. Choose your vote, then seal it.",
        sealed: "All three votes are sealed. Each is a hash, so nobody can follow the first vote.",
        approved: "Approved, 2 of 3. The payment waits for the delay, so the members can cancel it. Then anyone can send it.",
        rejected: "Rejected, 1 of 3. Nothing leaves the treasury.",
      },
    },
    steps: [
      {
        icon: "deposit",
        title: "Put money in",
        body: "Anyone can deposit. The treasury holds one token, such as XLM. It has no admin. Money leaves only through a proposal that the members approve.",
      },
      {
        icon: "proposePayment",
        title: "Propose a payment",
        body: "A member says who gets how much, and why. Each member connects a Stellar wallet.",
      },
      {
        icon: "seal",
        title: "Vote sealed",
        body: "Each member sends a hash of the vote. Anyone can see who voted. Nobody can see how until the vote closes.",
      },
      {
        icon: "reveal",
        title: "Reveal",
        body: "Then the members reveal. Each choice becomes public, with the address. The payment needs the number of approvals that the group set.",
      },
      {
        icon: "pay",
        title: "Wait, then pay",
        body: "An approved payment waits for a delay, and the members can vote to cancel it. Then anyone can send it, if it fits under the spending cap.",
      },
    ] satisfies { icon: IconName; title: string; body: string }[],
    doesTitle: "What the treasury guarantees",
    does: [
      "Money leaves only through an approved proposal.",
      "A spending cap limits how much leaves in each period.",
      "The delay gives the members time to cancel a payment.",
      "The settings change only through the same vote and delay.",
    ],
    doesNotTitle: "What the treasury does not do",
    doesNot: [
      "Hide how you voted. Votes are sealed, not anonymous. Each choice is public after the reveal.",
      "Recover lost keys. If too many members lose their keys, nobody can move the money.",
      "Stop members who work together. The cap and the delay only slow them down.",
      "Replace an audit. The contract has tests, but no security review yet.",
    ],
    open: "Open the treasury",
  },

  technology: {
    title: "The technology",
    layers: [
      {
        icon: "verified",
        title: "Zero-knowledge",
        blurb: "Semaphore V4. Each byte agrees with the official libraries.",
        items: ["Groth16", "BN254", "Poseidon", "LeanIMT", "Baby Jubjub", "EdDSA-Poseidon", "keccak256", "Circom"],
      },
      {
        icon: "poll",
        title: "Poll contracts",
        blurb: "Three Soroban contracts: the verifier, the Semaphore groups and the polls.",
        items: ["Rust", "soroban-sdk 28", "soroban-poseidon", "BN254 host functions"],
      },
      {
        icon: "treasury",
        title: "Treasury contract",
        blurb: "One Soroban contract for each treasury, with no admin and no upgrade function. Votes are sealed with SHA-256 commitments.",
        items: ["Rust", "soroban-sdk 28", "Stellar Asset Contract tokens", "Commit-reveal", "@lihim/treasury SDK and CLI", "@stellar/varial-sdk"],
      },
      {
        icon: "passkey",
        title: "Keys and identity",
        blurb: "One passkey signs you in and derives all group identities. You do not write anything down.",
        items: ["WebAuthn passkeys", "PRF extension", "HKDF-SHA256", "Ed25519 admin keys", "@noble/curves"],
      },
      {
        icon: "system",
        title: "Client and SDK",
        blurb: "A PWA with the prover in a Web Worker. Other Stellar apps can use the SDK.",
        items: [
          "Next.js 16",
          "React 19",
          "TypeScript",
          "Tailwind CSS 4",
          "Radix UI",
          "@lihim/sdk",
          "@semaphore-protocol/proof",
          "@stellar/stellar-sdk",
        ],
      },
      {
        icon: "send",
        title: "Answer relay",
        blurb: "It pays the fees and sends the proofs. It uses no cookies and no auth header, and it does not log IP addresses.",
        items: ["Hono", "Node.js", "simulate-then-submit"],
      },
      {
        icon: "groups",
        title: "Off-chain data",
        blurb: "Names and invites stay here, behind row-level security. Answers never stay here.",
        items: ["Supabase", "Postgres + RLS", "Edge Functions (Deno)", "pg_cron indexer"],
      },
    ] satisfies { icon: IconName; title: string; blurb: string; items: string[] }[],
  },

  rules: {
    title: "Lihim polls will never do these things",
    items: [
      {
        title: "Move money",
        body: "Polls have no payments, no prizes, no bets and no paid answers. Never.",
      },
      {
        title: "Put your name on-chain",
        body: "On-chain, there are only roots, commitments, nullifiers, poll ids and answers. Names and emails stay off-chain. Only your group admin can see them.",
      },
      {
        title: "Record who gave which answer",
        body: "The zero-knowledge proof shows that a member answered. It does not show which member. Lihim keeps no record that connects you to your answer. Thus, we cannot give that record to anyone.",
      },
    ],
  },

  last: {
    title: "Your group knows the answer. Let the members say it.",
    body: "Create a group. Share one invite link. Ask the question that nobody asks aloud.",
    cta: "Create a group",
  },

  footer: {
    status:
      "The contracts run on the Stellar test network. Lihim polls never move money. Lihim puts no names on-chain.",
  },
};

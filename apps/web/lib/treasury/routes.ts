/** Paths of the treasury area. `C…` contract IDs are URL-safe, so nothing here needs escaping. */
export const treasuryRoutes = {
  start: "/treasury",
  create: "/treasury/new",
  limits: "/treasury/limits",
  home: (contractId: string) => `/treasury/${contractId}`,
  proposal: (contractId: string, proposalId: bigint) => `/treasury/${contractId}/${proposalId}`,
  deposit: (contractId: string) => `/treasury/${contractId}/deposit`,
  proposePayment: (contractId: string) => `/treasury/${contractId}/propose`,
  proposeSettings: (contractId: string) => `/treasury/${contractId}/propose-settings`,
} as const;

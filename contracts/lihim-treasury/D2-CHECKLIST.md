# Deliverable 2 checklist: sealed approvals

SOW, Deliverable 2 (Jira LIH-10, LIH-11, LIH-12). Each feature and refusal case is mapped to the test that proves it. All tests are in [`src/test.rs`](src/test.rs) and run with `cargo test`. The design is in the [README](README.md#sealed-approvals). The Testnet run is in [WEEK2-CHECK.md](WEEK2-CHECK.md).

## Features

| SOW requirement | Test |
|---|---|
| One commitment per member per proposal while the window is open, `c = sha256(proposal_id, member, choice, salt)` | `member_commits_and_only_the_count_is_visible` |
| The commitment byte layout matches an independent implementation (JS Stellar SDK) | `commitment_matches_the_published_test_vectors`, with [`test-vectors/commitment.json`](test-vectors/commitment.json) |
| Only the number of commitments is visible while the window is open, not the choices | `member_commits_and_only_the_count_is_visible` |
| Reveals are accepted only after the window closes, are checked against the stored commitment, and count each member once | `matching_reveal_records_the_choice_and_emits_it`, `member_cannot_reveal_twice` |
| The reveal deadline | `reveal_after_the_deadline_is_refused`, `unrevealed_commitments_are_abstentions` |
| Commitments that are never revealed are abstentions | `unrevealed_commitments_are_abstentions` |
| Approved only if at least M approvals are revealed (boundary: M − 1 is not enough, exactly M is) | `exactly_m_revealed_approvals_approve_the_proposal` |
| An outcome is final, and later reveals are still recorded | `late_reveals_are_recorded_without_changing_the_outcome`, `approval_survives_the_reveal_deadline` |
| A contract-account member commits and reveals through its own `__check_auth` | `contract_account_member_commits_and_reveals_through_check_auth` |
| Tokens still leave only through `execute`, with the vote entrypoints included | `no_token_transfer_outside_execute` |

## Refusal cases

The numbers are the SOW's list of 13 contract refusal cases. Numbers 1 and 13 were delivered in D1; 8 to 12 belong to D3.

| # | Refusal | Error | Test |
|---|---|---|---|
| 2 | Non-member commit | `NotMember` (306) | `non_member_cannot_commit` |
| 3 | Double commit | `AlreadyCommitted` (310) | `member_cannot_commit_twice` |
| 4 | Commit after the window | `VotingClosed` (311) | `commit_after_the_window_is_refused` |
| 5 | Reveal before close | `RevealNotOpen` (312) | `reveal_before_the_window_closes_is_refused` |
| 6 | Mismatched reveal: wrong choice, wrong salt, or a copied commitment | `CommitmentMismatch` (316) | `reveal_that_does_not_match_the_commitment_is_refused` |
| 7 | Approval below threshold: too few approvals revealed | `NotExecutable` (309) on `execute` | `approvals_below_the_threshold_reject_the_proposal` |
| 7 | Approval below threshold: insufficient reveals by the deadline | `NotExecutable` (309) on `execute` | `unrevealed_commitments_are_abstentions` |
| 7 | Approval below threshold: fewer than M members took part | `NotExecutable` (309) on `execute` | `too_few_commitments_reject_when_voting_closes` |

Further refusals, beyond the SOW's list:

| Refusal | Error | Test |
|---|---|---|
| Reveal after the reveal deadline | `RevealClosed` (313) | `reveal_after_the_deadline_is_refused` |
| Second reveal by the same member | `AlreadyRevealed` (315) | `member_cannot_reveal_twice` |
| Reveal by a member who never committed | `NotCommitted` (314) | `reveal_without_a_commitment_is_refused` |
| Reveal by a non-member | `NotMember` (306) | `reveal_without_a_commitment_is_refused` |
| Commit or reveal on an unknown proposal | `ProposalNotFound` (308) | `commit_on_an_unknown_proposal_is_refused`, `reveal_without_a_commitment_is_refused` |

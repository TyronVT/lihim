# Deliverable 3 checklist: spending safeguards

SOW, Deliverable 3 (Jira LIH-13, LIH-14, LIH-15, LIH-16). Each safeguard and refusal case is mapped to the test that proves it. All tests are in [`src/test.rs`](src/test.rs) and run with `cargo test`. The design is in the [README](README.md#execution-delay-and-cancel-vote). The Testnet run is in [WEEK3-CHECK.md](WEEK3-CHECK.md).

## Safeguards

| SOW requirement | Test |
|---|---|
| Spending cap per period, checked at execution against the total already paid in that period; payouts up to the cap succeed | `payouts_up_to_the_cap_succeed` |
| The period total resets in the next period, and a payment refused for the cap goes through then | `execution_over_the_period_cap_is_refused` |
| Period boundaries: fixed windows from creation | `periods_are_fixed_windows_from_creation`, `execution_over_the_period_cap_is_refused` |
| A config change to the period length applies from the next period and cannot reset the current total | `shorter_period_takes_effect_from_the_next_period` |
| A read function returns the paid total and the remaining cap for the current period (`spending()`) | `payouts_up_to_the_cap_succeed`, `execution_over_the_period_cap_is_refused` |
| An approved proposal enters an execution delay; `execute` succeeds the second the delay ends (boundary) | `execute_during_the_delay_is_refused_and_succeeds_when_it_ends` |
| During the delay any member can vote to cancel, signed with `require_auth`; reaching the cancel quorum cancels the proposal and emits an event | `cancel_votes_reaching_the_quorum_cancel_the_proposal` |
| Cancel votes below the quorum do not stop the payment | `cancel_votes_below_the_quorum_do_not_stop_the_payment` |
| If a config change leaves fewer members than a proposal's cancel quorum, all remaining members can still cancel it | `cancel_quorum_above_the_member_count_falls_to_all_members` |
| Only members vote to cancel, once each | `only_members_vote_to_cancel_and_only_once` |
| Cancel votes are accepted only during the delay | `cancel_outside_the_delay_is_refused` |
| A contract-account member votes to cancel through its own `__check_auth` | `contract_account_member_cancels_through_check_auth` |
| Expiry for approved proposals not executed in time, measured from the end of the delay; `proposal(id)` reports `Expired` with no transaction | `expired_proposal_cannot_be_executed`, `proposal_executed_on_the_last_second_before_expiry` |
| Executed, cancelled and rejected proposals do not expire | `final_outcomes_do_not_expire` |
| Configuration changes (members, threshold, cancel quorum, cap, period, delay) through the same proposal, approval and delay path | `config_change_applies_after_approval_and_delay` |
| An executed config change re-checks `create`'s rules; an invalid change is refused at propose time | `invalid_config_change_is_refused_at_propose_time` |
| A config change can be cancelled during its delay | `config_change_can_be_cancelled_during_the_delay` |
| Rule for in-flight proposals after a membership change: current members act, the proposal's own threshold applies | `in_flight_proposals_keep_their_threshold_and_follow_the_new_members` |
| Tokens still leave only through `execute`, with the D3 entrypoints included | `no_token_transfer_outside_execute` |

## Refusal cases

The numbers are the SOW's list of 13 contract refusal cases. Numbers 1 and 13 were delivered in D1, 2 to 7 in D2 ([D2-CHECKLIST.md](D2-CHECKLIST.md)).

| # | Refusal | Error | Test |
|---|---|---|---|
| 8 | Execution during the delay | `InDelay` (317) | `execute_during_the_delay_is_refused_and_succeeds_when_it_ends` |
| 9 | Execution over the period cap, including an amount that would overflow the running total | `OverCap` (318) | `execution_over_the_period_cap_is_refused`, `over_cap_payment_expires_if_never_executed`, `shorter_period_takes_effect_from_the_next_period` |
| 10 | Execution of a cancelled proposal | `ProposalCancelled` (319) | `cancelled_proposal_cannot_be_executed`, `config_change_can_be_cancelled_during_the_delay` |
| 11 | Execution of an expired proposal | `ProposalExpired` (320) | `expired_proposal_cannot_be_executed`, `over_cap_payment_expires_if_never_executed` |
| 12 | Configuration change outside a proposal | no such entrypoint; checked by the test and by [`scripts/check-spec.sh`](scripts/check-spec.sh) | `no_configuration_change_outside_a_proposal`, `create_cannot_run_twice` |

Further refusals, beyond the SOW's list:

| Refusal | Error | Test |
|---|---|---|
| Cancel vote before approval, after the delay, or on a rejected or expired proposal | `CancelClosed` (321) | `cancel_outside_the_delay_is_refused`, `expired_proposal_cannot_be_executed` |
| Second cancel vote by the same member | `AlreadyVotedToCancel` (322) | `only_members_vote_to_cancel_and_only_once` |
| Cancel vote by a non-member, or by a member removed by a config change | `NotMember` (306) | `only_members_vote_to_cancel_and_only_once`, `in_flight_proposals_keep_their_threshold_and_follow_the_new_members` |
| Config change that swaps the token | `TokenFixed` (323) | `invalid_config_change_is_refused_at_propose_time` |
| Config change with M above the new N, fewer than 2 or more than 20 members, a duplicate member, or a duration of 0 or over a year (a huge window would make every later `propose` overflow) | `InvalidThreshold` (302), `InvalidMemberCount` (300), `DuplicateMember` (301), `InvalidDuration` (305) | `invalid_config_change_is_refused_at_propose_time` |
| Config change proposed by a non-member | `NotMember` (306) | `invalid_config_change_is_refused_at_propose_time` |
| Reveal by a member removed by a config change | `NotMember` (306) | `in_flight_proposals_keep_their_threshold_and_follow_the_new_members` |

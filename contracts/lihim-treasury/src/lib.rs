//! LihimTreasury: shared group funds on Stellar.
//!
//! - A member list (2–20 G or C addresses), an approval threshold M, a
//!   cancel quorum and one Stellar Asset Contract token, set in the
//!   constructor. There is no admin and no upgrade entrypoint: the settings
//!   change only through a ConfigChange proposal, which passes the same
//!   sealed vote and delay as a payment.
//! - Anyone can deposit the token. Members propose payments.
//! - Tokens leave the contract only through `execute` on an approved
//!   proposal. Nothing else calls `transfer` with the treasury as sender.
//!
//! - Approval is sealed: while a proposal's voting window is open, each
//!   member commits `sha256(proposal_id, member, choice, salt)` and only the
//!   number of commitments is visible (see `commitment` for the byte layout).
//!   After the window closes, members reveal their choice and salt; the
//!   contract checks each reveal against its commitment and counts it once.
//!   A proposal is approved only when M approvals have been revealed. A
//!   commitment that is never revealed is an abstention.
//!
//! - An approved proposal waits out an execution delay. During the delay any
//!   member can vote to cancel it; reaching the cancel quorum stops it for
//!   good. Once the delay is over, anyone can execute it until it expires.
//! - A payment executes only if it fits under the spending cap: the total
//!   paid in the current period plus the payment may not exceed it.
//!
//! Storage and TTL: see README.md.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    xdr::ToXdr, Address, Bytes, BytesN, Env, IntoVal, Val, Vec,
};

pub const MIN_MEMBERS: u32 = 2;
pub const MAX_MEMBERS: u32 = 20;
/// Longest allowed window, delay, expiry or spend period: one year. Keeps
/// every deadline far from u64 overflow, so no config change can leave a
/// treasury whose `propose` always traps.
pub const MAX_DURATION: u64 = 365 * 86_400;

const DAY_IN_LEDGERS: u32 = 17_280;
/// Entries are extended once their TTL drops below 30 days...
pub const BUMP_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
/// ...back up to 120 days, so a treasury idle between proposals stays live.
pub const BUMP_AMOUNT: u32 = 120 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidMemberCount = 300,
    DuplicateMember = 301,
    InvalidThreshold = 302,
    InvalidCancelQuorum = 303,
    InvalidCap = 304,
    InvalidDuration = 305,
    NotMember = 306,
    InvalidAmount = 307,
    ProposalNotFound = 308,
    NotExecutable = 309,
    AlreadyCommitted = 310,
    VotingClosed = 311,
    RevealNotOpen = 312,
    RevealClosed = 313,
    NotCommitted = 314,
    AlreadyRevealed = 315,
    CommitmentMismatch = 316,
    /// Execute before the execution delay is over.
    InDelay = 317,
    /// Execute of a payment that would take the period's total over the cap.
    OverCap = 318,
    /// Execute of a proposal the members cancelled.
    ProposalCancelled = 319,
    /// Execute after the proposal's expiry.
    ProposalExpired = 320,
    /// Cancel vote outside the execution delay.
    CancelClosed = 321,
    AlreadyVotedToCancel = 322,
    /// A ConfigChange may not swap the treasury's token.
    TokenFixed = 323,
}

/// Treasury settings. Durations are in seconds of ledger time.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// The one Stellar Asset Contract (SEP-41) token this treasury holds.
    pub token: Address,
    /// M: revealed approvals needed to pass a proposal.
    pub threshold: u32,
    /// Cancel votes that stop an approved proposal during its delay.
    pub cancel_quorum: u32,
    /// Most that may be paid out per `spend_period`.
    pub spend_cap: i128,
    pub spend_period: u64,
    /// How long members can commit after a proposal is created.
    pub voting_window: u64,
    /// How long members can reveal after the voting window closes.
    pub reveal_window: u64,
    /// Wait between approval and the earliest execution.
    pub execution_delay: u64,
    /// How long an approved proposal stays executable after its delay ends.
    pub expiry: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub recipient: Address,
    pub amount: i128,
}

/// Replaces the member list and the config as a whole. Every field may
/// change except the token.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ConfigChange {
    pub members: Vec<Address>,
    pub config: Config,
}

/// What a proposal does when executed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ProposalKind {
    Payment(Payment),
    ConfigChange(ConfigChange),
}

/// Voting, Revealing, Approved, Executable and Expired follow the clock;
/// Rejected, Executed and Cancelled are final. See `status_at`.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ProposalStatus {
    /// Members may commit.
    Voting,
    /// Voting has closed; members may reveal and the outcome is still open.
    Revealing,
    /// At least `threshold` approvals were revealed. The execution delay is
    /// running: members may vote to cancel, nobody may execute yet.
    Approved,
    /// The delay is over and the proposal can be executed, until its expiry.
    Executable,
    /// Not executed within `expiry` of the end of the delay.
    Expired,
    /// `threshold` approvals were not, or can no longer be, revealed.
    Rejected,
    Executed,
    /// Cancel votes reached the cancel quorum during the delay.
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Proposal {
    pub id: u64,
    pub proposer: Address,
    pub kind: ProposalKind,
    pub memo_hash: BytesN<32>,
    /// M: revealed approvals this proposal needs. Like the cancel quorum and
    /// the delay below, fixed when the proposal is created.
    pub threshold: u32,
    /// Cancel votes that stop this proposal during its delay.
    pub cancel_quorum: u32,
    pub execution_delay: u64,
    /// How long the proposal stays executable once the delay ends.
    pub expiry: u64,
    pub created_at: u64,
    /// Commits are accepted before this time, reveals from it.
    pub voting_ends: u64,
    /// Reveals are accepted before this time. Fixed when the proposal is
    /// created, so a later config change cannot move its deadline.
    pub reveal_ends: u64,
    /// How many members have committed. Their choices stay sealed.
    pub commits: u32,
    /// Revealed approvals and rejections. Both are 0 until reveals open.
    pub approvals: u32,
    pub rejections: u32,
    /// When the approving reveal landed, 0 until then. The delay runs from
    /// here: executable from `approved_at + execution_delay` until
    /// `expiry` after that.
    pub approved_at: u64,
    /// Cancel votes cast during the delay.
    pub cancels: u32,
    pub status: ProposalStatus,
}

/// A member's vote on one proposal. The commitment hides the choice; the
/// reveal replaces it with the choice (`true` is approve), public on purpose.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Vote {
    Committed(BytesN<32>),
    Revealed(bool),
}

/// The spending cap's current period, as returned by `spending()`.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Spending {
    /// Periods are fixed windows of `spend_period`, counted from creation.
    /// A period's end is set when it starts, so a config change to the
    /// period length takes effect from the next one.
    pub period_start: u64,
    pub period_end: u64,
    /// Paid out by proposals executed in this period.
    pub paid: i128,
    /// What may still be paid out in this period.
    pub remaining: i128,
}

/// What `Spent` stores: the period the last payout fell in and its total.
#[contracttype]
#[derive(Clone)]
struct PeriodTotal {
    start: u64,
    end: u64,
    paid: i128,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Config,
    Members,
    NextProposalId,
    Proposal(u64),
    Vote(u64, Address),
    CancelVote(u64, Address),
    Spent,
}

#[contractevent(topics = ["deposit"], data_format = "vec")]
pub struct Deposited {
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["proposed"], data_format = "vec")]
pub struct Proposed {
    #[topic]
    pub id: u64,
    pub proposer: Address,
    pub recipient: Address,
    pub amount: i128,
    pub memo_hash: BytesN<32>,
    pub voting_ends: u64,
}

/// A ConfigChange proposal, with the settings it would apply.
#[contractevent(topics = ["proposed_config"], data_format = "vec")]
pub struct ConfigProposed {
    #[topic]
    pub id: u64,
    pub proposer: Address,
    pub members: Vec<Address>,
    pub config: Config,
    pub memo_hash: BytesN<32>,
    pub voting_ends: u64,
}

/// Carries who committed, never the choice.
#[contractevent(topics = ["committed"], data_format = "vec")]
pub struct Committed {
    #[topic]
    pub id: u64,
    pub member: Address,
    pub commits: u32,
}

/// Carries the member and their choice: revealed votes are public.
#[contractevent(topics = ["revealed"], data_format = "vec")]
pub struct Revealed {
    #[topic]
    pub id: u64,
    pub member: Address,
    pub approve: bool,
}

/// Published by the reveal that brings the approvals up to the threshold.
#[contractevent(topics = ["approved"], data_format = "vec")]
pub struct Approved {
    #[topic]
    pub id: u64,
    pub approvals: u32,
}

/// One member's cancel vote, with the running count.
#[contractevent(topics = ["cancel_vote"], data_format = "vec")]
pub struct CancelVoted {
    #[topic]
    pub id: u64,
    pub member: Address,
    pub cancels: u32,
}

/// Published by the cancel vote that reaches the cancel quorum.
#[contractevent(topics = ["cancelled"], data_format = "vec")]
pub struct Cancelled {
    #[topic]
    pub id: u64,
    pub cancels: u32,
}

#[contractevent(topics = ["executed"], data_format = "vec")]
pub struct Executed {
    #[topic]
    pub id: u64,
    pub recipient: Address,
    pub amount: i128,
}

/// An executed ConfigChange, with the settings now in force.
#[contractevent(topics = ["config_changed"], data_format = "vec")]
pub struct ConfigChanged {
    #[topic]
    pub id: u64,
    pub members: Vec<Address>,
    pub config: Config,
}

#[contract]
pub struct LihimTreasury;

#[contractimpl]
impl LihimTreasury {
    /// Create the treasury. Runs once, as part of deployment; the host refuses
    /// any later call, so there is no window in which someone else could
    /// initialize it.
    pub fn __constructor(env: Env, members: Vec<Address>, config: Config) {
        if let Err(e) = check_config(&members, &config) {
            panic_with_error!(&env, e);
        }
        set_persistent(&env, &DataKey::Config, &config);
        set_persistent(&env, &DataKey::Members, &members);
        set_persistent(&env, &DataKey::NextProposalId, &1u64);
        let now = env.ledger().timestamp();
        let first = PeriodTotal {
            start: now,
            end: now + config.spend_period,
            paid: 0,
        };
        set_persistent(&env, &DataKey::Spent, &first);
        bump_instance(&env);
    }

    /// Move `amount` of the treasury token from `from` into the treasury.
    /// Anyone may deposit, member or not.
    pub fn deposit(env: Env, from: Address, amount: i128) -> Result<(), Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        from.require_auth();
        token_client(&env).transfer(&from, env.current_contract_address(), &amount);
        bump_core(&env);
        Deposited { from, amount }.publish(&env);
        Ok(())
    }

    /// A member proposes paying `amount` to `recipient`. The voting window
    /// comes from the config. Returns the proposal id (sequential from 1).
    pub fn propose(
        env: Env,
        member: Address,
        recipient: Address,
        amount: i128,
        memo_hash: BytesN<32>,
    ) -> Result<u64, Error> {
        member.require_auth();
        require_member(&env, &member)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let kind = ProposalKind::Payment(Payment {
            recipient: recipient.clone(),
            amount,
        });
        let p = new_proposal(&env, &member, kind, &memo_hash);
        Proposed {
            id: p.id,
            proposer: member,
            recipient,
            amount,
            memo_hash,
            voting_ends: p.voting_ends,
        }
        .publish(&env);
        Ok(p.id)
    }

    /// A member proposes replacing the member list and the config. The new
    /// settings must pass the same rules as the constructor and keep the
    /// token. The proposal then goes through the same commit, reveal, delay
    /// and execute path as a payment; this is the only way settings change.
    pub fn propose_config(
        env: Env,
        member: Address,
        members: Vec<Address>,
        config: Config,
        memo_hash: BytesN<32>,
    ) -> Result<u64, Error> {
        member.require_auth();
        require_member(&env, &member)?;
        let change = ConfigChange { members, config };
        check_change(&env, &change)?;
        let p = new_proposal(
            &env,
            &member,
            ProposalKind::ConfigChange(change.clone()),
            &memo_hash,
        );
        ConfigProposed {
            id: p.id,
            proposer: member,
            members: change.members,
            config: change.config,
            memo_hash,
            voting_ends: p.voting_ends,
        }
        .publish(&env);
        Ok(p.id)
    }

    /// A member seals their vote on a proposal: `commitment` is
    /// `commitment(proposal_id, member, approve, salt)`, computed off-chain
    /// with a fresh random salt the member keeps until the reveal. One per
    /// member per proposal, only while the voting window is open.
    pub fn commit(
        env: Env,
        member: Address,
        proposal_id: u64,
        commitment: BytesN<32>,
    ) -> Result<(), Error> {
        member.require_auth();
        require_member(&env, &member)?;
        let mut proposal = load_proposal(&env, proposal_id)?;
        if env.ledger().timestamp() >= proposal.voting_ends {
            return Err(Error::VotingClosed);
        }
        let key = DataKey::Vote(proposal_id, member.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyCommitted);
        }
        set_persistent(&env, &key, &Vote::Committed(commitment));
        proposal.commits += 1;
        set_persistent(&env, &DataKey::Proposal(proposal_id), &proposal);
        bump_core(&env);

        Committed {
            id: proposal_id,
            member,
            commits: proposal.commits,
        }
        .publish(&env);
        Ok(())
    }

    /// A member opens their sealed vote with the choice and salt they
    /// committed to. Accepted from the moment voting closes until the reveal
    /// deadline, once per member. The reveal that brings the approvals up to
    /// the threshold approves the proposal and starts its execution delay.
    pub fn reveal(
        env: Env,
        member: Address,
        proposal_id: u64,
        approve: bool,
        salt: BytesN<32>,
    ) -> Result<(), Error> {
        member.require_auth();
        require_member(&env, &member)?;
        let mut proposal = load_proposal(&env, proposal_id)?;
        let now = env.ledger().timestamp();
        if now < proposal.voting_ends {
            return Err(Error::RevealNotOpen);
        }
        if now >= proposal.reveal_ends {
            return Err(Error::RevealClosed);
        }
        let key = DataKey::Vote(proposal_id, member.clone());
        match env.storage().persistent().get(&key) {
            None => return Err(Error::NotCommitted),
            Some(Vote::Revealed(_)) => return Err(Error::AlreadyRevealed),
            Some(Vote::Committed(c)) => {
                if c != commitment(&env, proposal_id, &member, approve, &salt) {
                    return Err(Error::CommitmentMismatch);
                }
            }
        }
        set_persistent(&env, &key, &Vote::Revealed(approve));
        if approve {
            proposal.approvals += 1;
        } else {
            proposal.rejections += 1;
        }
        let was_open = matches!(
            proposal.status,
            ProposalStatus::Voting | ProposalStatus::Revealing
        );
        proposal.status = status_at(&proposal, now);
        let approved_now = was_open && proposal.status == ProposalStatus::Approved;
        if approved_now {
            proposal.approved_at = now;
        }
        set_persistent(&env, &DataKey::Proposal(proposal_id), &proposal);
        bump_core(&env);

        Revealed {
            id: proposal_id,
            member,
            approve,
        }
        .publish(&env);
        if approved_now {
            Approved {
                id: proposal_id,
                approvals: proposal.approvals,
            }
            .publish(&env);
        }
        Ok(())
    }

    /// A member votes to cancel an approved proposal during its execution
    /// delay. One vote per member per proposal. The vote that reaches the
    /// proposal's cancel quorum, or the number of members if that is now
    /// lower, cancels it for good.
    pub fn cancel(env: Env, member: Address, proposal_id: u64) -> Result<(), Error> {
        member.require_auth();
        require_member(&env, &member)?;
        let mut proposal = load_proposal(&env, proposal_id)?;
        if proposal.status != ProposalStatus::Approved {
            return Err(Error::CancelClosed);
        }
        let key = DataKey::CancelVote(proposal_id, member.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyVotedToCancel);
        }
        set_persistent(&env, &key, &true);
        proposal.cancels += 1;
        // If a config change has since left fewer members than the quorum,
        // every remaining member is enough, so the payment can still be
        // stopped.
        let quorum = proposal.cancel_quorum.min(load_members(&env).len());
        if proposal.cancels >= quorum {
            proposal.status = ProposalStatus::Cancelled;
        }
        set_persistent(&env, &DataKey::Proposal(proposal_id), &proposal);
        bump_core(&env);

        CancelVoted {
            id: proposal_id,
            member,
            cancels: proposal.cancels,
        }
        .publish(&env);
        if proposal.status == ProposalStatus::Cancelled {
            Cancelled {
                id: proposal_id,
                cancels: proposal.cancels,
            }
            .publish(&env);
        }
        Ok(())
    }

    /// Carry out a proposal whose execution delay is over: pay it, or apply
    /// its config change. Anyone may call it: the group decided when it
    /// approved the proposal, so no member signature is needed here. This is
    /// the only place tokens leave the treasury and the only place settings
    /// change.
    pub fn execute(env: Env, proposal_id: u64) -> Result<(), Error> {
        let mut proposal = load_proposal(&env, proposal_id)?;
        match proposal.status {
            ProposalStatus::Executable => {}
            ProposalStatus::Approved => return Err(Error::InDelay),
            ProposalStatus::Cancelled => return Err(Error::ProposalCancelled),
            ProposalStatus::Expired => return Err(Error::ProposalExpired),
            _ => return Err(Error::NotExecutable),
        }
        match &proposal.kind {
            ProposalKind::Payment(Payment { amount, .. }) => charge_cap(&env, *amount)?,
            // Checked again: the rules must hold for the treasury it lands on.
            ProposalKind::ConfigChange(change) => check_change(&env, change)?,
        }
        // Mark executed before paying so a proposal can never pay twice.
        proposal.status = ProposalStatus::Executed;
        set_persistent(&env, &DataKey::Proposal(proposal_id), &proposal);
        bump_core(&env);

        match proposal.kind {
            ProposalKind::Payment(Payment { recipient, amount }) => {
                token_client(&env).transfer(&env.current_contract_address(), &recipient, &amount);
                Executed {
                    id: proposal_id,
                    recipient,
                    amount,
                }
                .publish(&env);
            }
            ProposalKind::ConfigChange(ConfigChange { members, config }) => {
                set_persistent(&env, &DataKey::Config, &config);
                set_persistent(&env, &DataKey::Members, &members);
                ConfigChanged {
                    id: proposal_id,
                    members,
                    config,
                }
                .publish(&env);
            }
        }
        Ok(())
    }

    // ------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------

    pub fn config(env: Env) -> Config {
        load_config(&env)
    }

    pub fn members(env: Env) -> Vec<Address> {
        load_members(&env)
    }

    /// The treasury's current token balance.
    pub fn balance(env: Env) -> i128 {
        token_client(&env).balance(&env.current_contract_address())
    }

    /// The proposal with its status as of the current ledger time.
    pub fn proposal(env: Env, proposal_id: u64) -> Result<Proposal, Error> {
        load_proposal(&env, proposal_id)
    }

    /// The spending cap's current period: its bounds, what has been paid out
    /// in it and what is left.
    pub fn spending(env: Env) -> Spending {
        let config = load_config(&env);
        let period = period_now(&env, &config);
        Spending {
            period_start: period.start,
            period_end: period.end,
            paid: period.paid,
            remaining: (config.spend_cap - period.paid).max(0),
        }
    }

    /// Whether `member` has voted to cancel a proposal.
    pub fn cancel_vote(env: Env, proposal_id: u64, member: Address) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::CancelVote(proposal_id, member))
    }

    /// `member`'s vote on a proposal, or `None` if they have not committed.
    /// It shows the choice only once the member has revealed it.
    pub fn vote(env: Env, proposal_id: u64, member: Address) -> Option<Vote> {
        env.storage()
            .persistent()
            .get(&DataKey::Vote(proposal_id, member))
    }
}

/// The sealed-vote commitment: sha256 over
///
/// ```text
/// proposal_id   8 bytes, u64 big-endian
/// member        ScVal::Address XDR: 44 bytes for a G account, 40 for a contract
/// choice        1 byte: 01 approve, 00 reject
/// salt          32 bytes
/// ```
///
/// Binding the member stops one member replaying another's commitment. Test
/// vectors: `test-vectors/commitment.json`.
pub fn commitment(
    env: &Env,
    proposal_id: u64,
    member: &Address,
    approve: bool,
    salt: &BytesN<32>,
) -> BytesN<32> {
    let mut preimage = Bytes::from_array(env, &proposal_id.to_be_bytes());
    preimage.append(&member.clone().to_xdr(env));
    preimage.push_back(approve as u8);
    preimage.append(&salt.clone().into());
    env.crypto().sha256(&preimage).to_bytes()
}

/// The rules every config must meet, at creation and for every config
/// change, so an executed change can never leave an invalid treasury.
pub fn check_config(members: &Vec<Address>, config: &Config) -> Result<(), Error> {
    let n = members.len();
    if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&n) {
        return Err(Error::InvalidMemberCount);
    }
    for i in 0..n {
        let m = members.get_unchecked(i);
        for j in (i + 1)..n {
            if members.get_unchecked(j) == m {
                return Err(Error::DuplicateMember);
            }
        }
    }
    if config.threshold == 0 || config.threshold > n {
        return Err(Error::InvalidThreshold);
    }
    if config.cancel_quorum == 0 || config.cancel_quorum > n {
        return Err(Error::InvalidCancelQuorum);
    }
    if config.spend_cap <= 0 {
        return Err(Error::InvalidCap);
    }
    if [
        config.spend_period,
        config.voting_window,
        config.reveal_window,
        config.execution_delay,
        config.expiry,
    ]
    .iter()
    .any(|d| *d == 0 || *d > MAX_DURATION)
    {
        return Err(Error::InvalidDuration);
    }
    Ok(())
}

/// A config change must leave a valid treasury holding the same token.
fn check_change(env: &Env, change: &ConfigChange) -> Result<(), Error> {
    check_config(&change.members, &change.config)?;
    if change.config.token != load_config(env).token {
        return Err(Error::TokenFixed);
    }
    Ok(())
}

/// Stores a new proposal under the next id. Its threshold, cancel quorum,
/// windows, delay and expiry are copied from the config in force now, so a
/// later config change does not move them.
fn new_proposal(
    env: &Env,
    member: &Address,
    kind: ProposalKind,
    memo_hash: &BytesN<32>,
) -> Proposal {
    let config = load_config(env);
    let id: u64 = env
        .storage()
        .persistent()
        .get(&DataKey::NextProposalId)
        .unwrap();
    set_persistent(env, &DataKey::NextProposalId, &(id + 1));

    let now = env.ledger().timestamp();
    let voting_ends = now + config.voting_window;
    let proposal = Proposal {
        id,
        proposer: member.clone(),
        kind,
        memo_hash: memo_hash.clone(),
        threshold: config.threshold,
        cancel_quorum: config.cancel_quorum,
        execution_delay: config.execution_delay,
        expiry: config.expiry,
        created_at: now,
        voting_ends,
        reveal_ends: voting_ends + config.reveal_window,
        commits: 0,
        approvals: 0,
        rejections: 0,
        approved_at: 0,
        cancels: 0,
        status: ProposalStatus::Voting,
    };
    set_persistent(env, &DataKey::Proposal(id), &proposal);
    bump_core(env);
    proposal
}

fn require_member(env: &Env, addr: &Address) -> Result<(), Error> {
    if load_members(env).contains(addr) {
        Ok(())
    } else {
        Err(Error::NotMember)
    }
}

fn load_config(env: &Env) -> Config {
    env.storage().persistent().get(&DataKey::Config).unwrap()
}

fn load_members(env: &Env) -> Vec<Address> {
    env.storage().persistent().get(&DataKey::Members).unwrap()
}

/// Settlement is lazy: nobody has to call anything when a window closes.
/// Every load resolves the status for the current ledger time.
fn load_proposal(env: &Env, proposal_id: u64) -> Result<Proposal, Error> {
    let mut proposal: Proposal = env
        .storage()
        .persistent()
        .get(&DataKey::Proposal(proposal_id))
        .ok_or(Error::ProposalNotFound)?;
    proposal.status = status_at(&proposal, env.ledger().timestamp());
    Ok(proposal)
}

/// A proposal's status at `now`, from its stored status, counts and windows.
/// It is a pure function of those, so every caller gets the same answer, and
/// applying it twice changes nothing. Rejected, Executed and Cancelled are
/// final; an approval is final too, and from then on only the clock moves
/// the status along: Approved during the delay, then Executable, then
/// Expired. Expiry is measured from the end of the delay.
pub fn status_at(p: &Proposal, now: u64) -> ProposalStatus {
    match p.status {
        ProposalStatus::Voting | ProposalStatus::Revealing => tally_at(p, now),
        ProposalStatus::Approved | ProposalStatus::Executable | ProposalStatus::Expired => {
            let delay_ends = p.approved_at.saturating_add(p.execution_delay);
            if now < delay_ends {
                ProposalStatus::Approved
            } else if now < delay_ends.saturating_add(p.expiry) {
                ProposalStatus::Executable
            } else {
                ProposalStatus::Expired
            }
        }
        final_status => final_status,
    }
}

/// The outcome of the vote at `now`, before any approval is recorded.
fn tally_at(p: &Proposal, now: u64) -> ProposalStatus {
    if p.approvals >= p.threshold {
        ProposalStatus::Approved
    } else if now < p.voting_ends {
        ProposalStatus::Voting
    } else if now >= p.reveal_ends || p.commits - p.rejections < p.threshold {
        // Past the deadline every unrevealed commitment is an abstention.
        // Before it, the commitments not yet revealed as rejections are the
        // only approvals still possible; too few of them decides it early.
        ProposalStatus::Rejected
    } else {
        ProposalStatus::Revealing
    }
}

/// The current spend period and its total. Periods are fixed windows of
/// `spend_period` from creation. Once the stored one has ended, the window
/// that contains `now` on the grid that continues from its end starts from
/// zero. A stored period keeps its end, so shortening `spend_period` cannot
/// reset what the current period has paid.
fn period_now(env: &Env, config: &Config) -> PeriodTotal {
    let mut period: PeriodTotal = env.storage().persistent().get(&DataKey::Spent).unwrap();
    let now = env.ledger().timestamp();
    if now >= period.end {
        let len = config.spend_period;
        period.start = period.end + (now - period.end) / len * len;
        period.end = period.start + len;
        period.paid = 0;
    }
    period
}

/// Adds `amount` to the current period's total, or refuses it if that would
/// pass the cap. A refused payment stays Executable: it can go through once a
/// later period has room, unless it expires first.
fn charge_cap(env: &Env, amount: i128) -> Result<(), Error> {
    let config = load_config(env);
    let mut period = period_now(env, &config);
    // Written so it cannot overflow, whatever the amount.
    if amount > config.spend_cap - period.paid {
        return Err(Error::OverCap);
    }
    period.paid += amount;
    set_persistent(env, &DataKey::Spent, &period);
    Ok(())
}

fn token_client(env: &Env) -> token::Client<'_> {
    token::Client::new(env, &load_config(env).token)
}

fn set_persistent<V: IntoVal<Env, Val>>(env: &Env, key: &DataKey, val: &V) {
    env.storage().persistent().set(key, val);
    bump(env, key);
}

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, BUMP_THRESHOLD, BUMP_AMOUNT);
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(BUMP_THRESHOLD, BUMP_AMOUNT);
}

/// Every state-changing call keeps the treasury-wide entries alive.
fn bump_core(env: &Env) {
    for key in [
        DataKey::Config,
        DataKey::Members,
        DataKey::NextProposalId,
        DataKey::Spent,
    ] {
        bump(env, &key);
    }
    bump_instance(env);
}

#[cfg(test)]
mod test;

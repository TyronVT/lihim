extern crate std;

use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Events as _, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{
        self, HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs, Limits,
        ScVal, SorobanAddressCredentials, SorobanAuthorizationEntry, SorobanAuthorizedFunction,
        SorobanAuthorizedInvocation, SorobanCredentials, WriteXdr,
    },
    Symbol, TryFromVal,
};
use treasury_test_wallet::{Ed25519Signature, TestWallet};

const NOW: u64 = 1_000_000;
const VOTING_WINDOW: u64 = 3_600;
const REVEAL_WINDOW: u64 = 1_800;
const VOTING_ENDS: u64 = NOW + VOTING_WINDOW;
const REVEAL_ENDS: u64 = VOTING_ENDS + REVEAL_WINDOW;
const DELAY: u64 = 86_400;
/// `Fx::approve` approves at VOTING_ENDS, so the delay ends here.
const EXECUTABLE: u64 = VOTING_ENDS + DELAY;
const EXPIRY: u64 = 7 * 86_400;
const EXPIRES: u64 = EXECUTABLE + EXPIRY;

fn config(token: &Address) -> Config {
    Config {
        token: token.clone(),
        threshold: 2,
        cancel_quorum: 2,
        spend_cap: 1_000,
        spend_period: 7 * 86_400,
        voting_window: VOTING_WINDOW,
        reveal_window: REVEAL_WINDOW,
        execution_delay: DELAY,
        expiry: EXPIRY,
    }
}

struct Fx {
    env: Env,
    t: LihimTreasuryClient<'static>,
    token: TokenClient<'static>,
    sac: StellarAssetClient<'static>,
    members: Vec<Address>,
}

impl Fx {
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(NOW);
        let token_id = env
            .register_stellar_asset_contract_v2(Address::generate(&env))
            .address();
        let members = vec![
            &env,
            Address::generate(&env),
            Address::generate(&env),
            Address::generate(&env),
        ];
        let t_id = env.register(LihimTreasury, (members.clone(), config(&token_id)));
        Fx {
            t: LihimTreasuryClient::new(&env, &t_id),
            token: TokenClient::new(&env, &token_id),
            sac: StellarAssetClient::new(&env, &token_id),
            members,
            env,
        }
    }

    fn member(&self, i: u32) -> Address {
        self.members.get_unchecked(i)
    }

    fn memo(&self) -> BytesN<32> {
        BytesN::from_array(&self.env, &[7; 32])
    }

    /// A funded non-member deposits `amount`.
    fn fund(&self, amount: i128) {
        let donor = Address::generate(&self.env);
        self.sac.mint(&donor, &amount);
        self.t.deposit(&donor, &amount);
    }

    fn salt(&self, byte: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[byte; 32])
    }

    /// Member `i` commits to `approve`, with salt `[i; 32]`.
    fn commit(&self, id: u64, i: u32, approve: bool) {
        let m = self.member(i);
        let c = commitment(&self.env, id, &m, approve, &self.salt(i as u8));
        self.t.commit(&m, &id, &c);
    }

    /// Member `i` reveals `approve` with the salt `commit` used.
    fn reveal(&self, id: u64, i: u32, approve: bool) {
        self.t
            .reveal(&self.member(i), &id, &approve, &self.salt(i as u8));
    }

    fn at(&self, timestamp: u64) {
        self.env.ledger().set_timestamp(timestamp);
    }

    fn propose(&self, recipient: &Address, amount: i128) -> u64 {
        self.t
            .propose(&self.member(0), recipient, &amount, &self.memo())
    }

    /// Members 0 and 1 (M = 2) commit and reveal approvals for a proposal
    /// created at NOW. Leaves the clock at VOTING_ENDS.
    fn approve(&self, id: u64) {
        self.commit(id, 0, true);
        self.commit(id, 1, true);
        self.at(VOTING_ENDS);
        self.reveal(id, 0, true);
        self.reveal(id, 1, true);
    }

    /// `approve`, then wait out the execution delay.
    fn ready(&self, id: u64) {
        self.approve(id);
        self.at(EXECUTABLE);
    }

    fn status(&self, id: u64) -> ProposalStatus {
        self.t.proposal(&id).status
    }
}

// ----------------------------------------------------------------------
// LIH-6: creation
// ----------------------------------------------------------------------

#[test]
fn create_stores_config_and_members() {
    let fx = Fx::new();
    assert_eq!(fx.t.config(), config(&fx.token.address));
    assert_eq!(fx.t.members(), fx.members);
    assert_eq!(fx.t.balance(), 0);
}

#[test]
fn create_accepts_member_count_bounds_and_threshold_n() {
    for n in [MIN_MEMBERS, MAX_MEMBERS] {
        let env = Env::default();
        let token = Address::generate(&env);
        let members = generate(&env, n);
        let mut c = config(&token);
        c.threshold = n;
        c.cancel_quorum = n;
        let id = env.register(LihimTreasury, (members.clone(), c));
        assert_eq!(LihimTreasuryClient::new(&env, &id).members().len(), n);
    }
}

fn generate(env: &Env, n: u32) -> Vec<Address> {
    let mut v = Vec::new(env);
    for _ in 0..n {
        v.push_back(Address::generate(env));
    }
    v
}

/// Registers a treasury with `n` members and a tweaked config; expected to
/// panic with the given contract error.
fn create_with(n: u32, tweak: impl FnOnce(&mut Config, &mut Vec<Address>)) {
    let env = Env::default();
    let token = Address::generate(&env);
    let mut members = generate(&env, n);
    let mut c = config(&token);
    tweak(&mut c, &mut members);
    env.register(LihimTreasury, (members, c));
}

#[test]
#[should_panic(expected = "Error(Contract, #300)")]
fn create_rejects_one_member() {
    create_with(1, |c, _| {
        c.threshold = 1;
        c.cancel_quorum = 1;
    });
}

#[test]
#[should_panic(expected = "Error(Contract, #300)")]
fn create_rejects_twenty_one_members() {
    create_with(MAX_MEMBERS + 1, |_, _| {});
}

#[test]
#[should_panic(expected = "Error(Contract, #301)")]
fn create_rejects_duplicate_member() {
    create_with(3, |_, m| m.set(2, m.get_unchecked(0)));
}

#[test]
#[should_panic(expected = "Error(Contract, #302)")]
fn create_rejects_threshold_zero() {
    create_with(3, |c, _| c.threshold = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #302)")]
fn create_rejects_threshold_above_member_count() {
    create_with(3, |c, _| c.threshold = 4);
}

#[test]
#[should_panic(expected = "Error(Contract, #303)")]
fn create_rejects_cancel_quorum_zero() {
    create_with(3, |c, _| c.cancel_quorum = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #303)")]
fn create_rejects_cancel_quorum_above_member_count() {
    create_with(3, |c, _| c.cancel_quorum = 4);
}

#[test]
#[should_panic(expected = "Error(Contract, #304)")]
fn create_rejects_zero_cap() {
    create_with(3, |c, _| c.spend_cap = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #304)")]
fn create_rejects_negative_cap() {
    create_with(3, |c, _| c.spend_cap = -1);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_zero_spend_period() {
    create_with(3, |c, _| c.spend_period = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_zero_voting_window() {
    create_with(3, |c, _| c.voting_window = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_zero_reveal_window() {
    create_with(3, |c, _| c.reveal_window = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_zero_execution_delay() {
    create_with(3, |c, _| c.execution_delay = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_zero_expiry() {
    create_with(3, |c, _| c.expiry = 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #305)")]
fn create_rejects_a_duration_above_a_year() {
    create_with(3, |c, _| c.expiry = MAX_DURATION + 1);
}

#[test]
fn create_accepts_durations_of_exactly_a_year() {
    create_with(3, |c, _| {
        c.spend_period = MAX_DURATION;
        c.voting_window = MAX_DURATION;
        c.reveal_window = MAX_DURATION;
        c.execution_delay = MAX_DURATION;
        c.expiry = MAX_DURATION;
    });
}

#[test]
fn create_cannot_run_twice() {
    let fx = Fx::new();
    let other = generate(&fx.env, 2);
    let args: Vec<Val> = (other, config(&fx.token.address)).into_val(&fx.env);
    let res = fx.env.try_invoke_contract::<Val, Error>(
        &fx.t.address,
        &Symbol::new(&fx.env, "__constructor"),
        args,
    );
    assert!(res.is_err());
    assert_eq!(fx.t.members(), fx.members);
}

// ----------------------------------------------------------------------
// LIH-7: deposits
// ----------------------------------------------------------------------

#[test]
fn non_member_deposit_raises_balance_and_emits_event() {
    let fx = Fx::new();
    let donor = Address::generate(&fx.env);
    fx.sac.mint(&donor, &500);
    fx.t.deposit(&donor, &300);
    // events() and auths() cover only the latest invocation; capture first.
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    let auths = fx.env.auths();
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "deposit"), donor.clone()).into_val(&fx.env),
                Vec::<Val>::from_array(&fx.env, [300i128.into_val(&fx.env)]).into_val(&fx.env),
            )
        ]
    );
    assert_eq!(fx.t.balance(), 300);
    assert_eq!(fx.token.balance(&fx.t.address), 300);
    assert_eq!(fx.token.balance(&donor), 200);
    // The depositor authorized the deposit, with the token transfer under it.
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, donor);
    assert_eq!(auths[0].1.sub_invocations.len(), 1);
}

#[test]
fn deposit_rejects_zero_and_negative_amounts() {
    let fx = Fx::new();
    let donor = Address::generate(&fx.env);
    fx.sac.mint(&donor, &500);
    assert_eq!(fx.t.try_deposit(&donor, &0), Err(Ok(Error::InvalidAmount)));
    assert_eq!(fx.t.try_deposit(&donor, &-5), Err(Ok(Error::InvalidAmount)));
    assert_eq!(fx.t.balance(), 0);
}

// ----------------------------------------------------------------------
// LIH-8: proposals
// ----------------------------------------------------------------------

#[test]
fn member_proposes_and_event_is_emitted() {
    let fx = Fx::new();
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 250);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    assert_eq!(id, 1);
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "proposed"), 1u64).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [
                        fx.member(0).into_val(&fx.env),
                        to.into_val(&fx.env),
                        250i128.into_val(&fx.env),
                        fx.memo().into_val(&fx.env),
                        VOTING_ENDS.into_val(&fx.env),
                    ]
                )
                .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(
        fx.t.proposal(&1),
        Proposal {
            id: 1,
            proposer: fx.member(0),
            kind: ProposalKind::Payment(Payment {
                recipient: to.clone(),
                amount: 250
            }),
            memo_hash: fx.memo(),
            threshold: 2,
            cancel_quorum: 2,
            execution_delay: DELAY,
            expiry: EXPIRY,
            created_at: NOW,
            voting_ends: VOTING_ENDS,
            reveal_ends: REVEAL_ENDS,
            commits: 0,
            approvals: 0,
            rejections: 0,
            approved_at: 0,
            cancels: 0,
            status: ProposalStatus::Voting,
        }
    );
    assert_eq!(fx.propose(&to, 1), 2);
}

#[test]
fn propose_requires_the_proposers_auth() {
    let fx = Fx::new();
    let to = Address::generate(&fx.env);
    fx.t.propose(&fx.member(1), &to, &10, &fx.memo());
    assert_eq!(
        fx.env.auths(),
        std::vec![(
            fx.member(1),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    fx.t.address.clone(),
                    Symbol::new(&fx.env, "propose"),
                    (fx.member(1), to, 10i128, fx.memo()).into_val(&fx.env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
}

/// SOW refusal #1.
#[test]
fn non_member_cannot_propose() {
    let fx = Fx::new();
    let outsider = Address::generate(&fx.env);
    assert_eq!(
        fx.t.try_propose(&outsider, &outsider, &10, &fx.memo()),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(fx.t.try_proposal(&1), Err(Ok(Error::ProposalNotFound)));
}

#[test]
fn propose_rejects_zero_and_negative_amounts() {
    let fx = Fx::new();
    let to = Address::generate(&fx.env);
    for amount in [0i128, -1] {
        assert_eq!(
            fx.t.try_propose(&fx.member(0), &to, &amount, &fx.memo()),
            Err(Ok(Error::InvalidAmount))
        );
    }
}

#[test]
fn unknown_proposal_is_not_found() {
    let fx = Fx::new();
    assert_eq!(fx.t.try_proposal(&42), Err(Ok(Error::ProposalNotFound)));
    assert_eq!(fx.t.try_execute(&42), Err(Ok(Error::ProposalNotFound)));
}

// ----------------------------------------------------------------------
// LIH-9: execute
// ----------------------------------------------------------------------

#[test]
fn anyone_executes_an_approved_proposal_without_member_auth() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.ready(id);

    // Enforce auth with no signatures at all: execute must still succeed.
    fx.env.set_auths(&[]);
    fx.t.execute(&id);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);

    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "executed"), id).into_val(&fx.env),
                Vec::<Val>::from_array(&fx.env, [to.into_val(&fx.env), 400i128.into_val(&fx.env)])
                    .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(fx.token.balance(&to), 400);
    assert_eq!(fx.t.balance(), 600);
    assert_eq!(fx.t.proposal(&id).status, ProposalStatus::Executed);
}

#[test]
fn proposal_cannot_be_executed_twice() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.ready(id);
    fx.t.execute(&id);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));
    assert_eq!(fx.token.balance(&to), 400);
    assert_eq!(fx.t.balance(), 600);
}

#[test]
fn proposal_still_voting_is_not_executable() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));
    assert_eq!(fx.t.balance(), 1_000);
}

/// SOW refusal #13: tokens move out only through `execute`. Drives every
/// other entrypoint, from members and outsiders, and checks the balance never
/// drops. `scripts/check-spec.sh` checks the release wasm exposes no other
/// function (no withdraw, sweep, admin transfer or upgrade).
#[test]
fn no_token_transfer_outside_execute() {
    let fx = Fx::new();
    fx.fund(1_000);
    let outsider = Address::generate(&fx.env);
    fx.sac.mint(&outsider, &50);

    fx.t.deposit(&outsider, &50);
    let id = fx.t.propose(&fx.member(0), &outsider, &1_000, &fx.memo());
    let _ = fx.t.try_propose(&outsider, &outsider, &1_000, &fx.memo());
    fx.commit(id, 0, true);
    fx.commit(id, 1, true);
    let _ = fx.t.try_commit(&outsider, &id, &fx.salt(0));
    let _ = fx.t.config();
    let _ = fx.t.members();
    let _ = fx.t.proposal(&id);
    let _ = fx.t.vote(&id, &fx.member(0));
    let _ = fx.t.cancel_vote(&id, &fx.member(0));
    let _ = fx.t.spending();
    let _ = fx.t.try_execute(&id);
    let _ = fx.t.try_cancel(&fx.member(2), &id);
    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);
    let _ = fx.t.try_reveal(&outsider, &id, &true, &fx.salt(0));
    let _ = fx.t.try_execute(&id);
    assert_eq!(fx.t.balance(), 1_050);
    assert_eq!(fx.token.balance(&outsider), 0);

    // Approval alone moves nothing either, nor does a cancel vote.
    fx.reveal(id, 1, true);
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    fx.t.cancel(&fx.member(2), &id);
    let _ = fx.t.try_cancel(&outsider, &id);
    let _ = fx.t.try_execute(&id);
    assert_eq!(fx.t.balance(), 1_050);
    fx.at(EXECUTABLE);
    fx.t.execute(&id);
    assert_eq!(fx.t.balance(), 50);
    assert_eq!(fx.token.balance(&outsider), 1_000);
}

#[test]
fn execute_beyond_balance_fails_and_changes_nothing() {
    let fx = Fx::new();
    fx.fund(100);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.ready(id);
    assert!(fx.t.try_execute(&id).is_err());
    assert_eq!(fx.t.balance(), 100);
    assert_eq!(fx.t.proposal(&id).status, ProposalStatus::Executable);
}

// ----------------------------------------------------------------------
// LIH-5: a contract-account member authorizes through __check_auth
// ----------------------------------------------------------------------

struct WalletFx {
    fx: Fx,
    wallet: Address,
    key: SigningKey,
}

impl WalletFx {
    fn new() -> Self {
        let fx = Fx::new();
        let key = SigningKey::from_bytes(&[42; 32]);
        let owner = BytesN::from_array(&fx.env, &key.verifying_key().to_bytes());
        let wallet = fx.env.register(TestWallet, (owner,));
        // Rebuild the treasury with the wallet as member 0.
        let members = vec![&fx.env, wallet.clone(), fx.member(1), fx.member(2)];
        let t_id = fx
            .env
            .register(LihimTreasury, (members.clone(), config(&fx.token.address)));
        let fx = Fx {
            t: LihimTreasuryClient::new(&fx.env, &t_id),
            members,
            ..fx
        };
        WalletFx { fx, wallet, key }
    }

    /// A real auth entry for `wallet`, signed by `key` over the host's
    /// authorization preimage. With `env.set_auths`, the host calls the
    /// wallet's `__check_auth`; nothing is mocked.
    fn auth_entry(
        &self,
        key: &SigningKey,
        fn_name: &str,
        args: Vec<Val>,
    ) -> SorobanAuthorizationEntry {
        let env = &self.fx.env;
        let sc_address = |a: &Address| match ScVal::try_from_val(env, &a.to_val()).unwrap() {
            ScVal::Address(addr) => addr,
            _ => unreachable!(),
        };
        let invocation = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: sc_address(&self.fx.t.address),
                function_name: fn_name.try_into().unwrap(),
                args: args
                    .iter()
                    .map(|v| ScVal::try_from_val(env, &v).unwrap())
                    .collect::<std::vec::Vec<_>>()
                    .try_into()
                    .unwrap(),
            }),
            sub_invocations: Default::default(),
        };
        // Each call in a test runs at a different ledger time, and the host
        // refuses a nonce it has already seen for this address.
        let nonce = env.ledger().timestamp() as i64;
        let expiration = env.ledger().sequence() + 100;
        let preimage = HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
            network_id: xdr::Hash(env.ledger().network_id().to_array()),
            nonce,
            signature_expiration_ledger: expiration,
            invocation: invocation.clone(),
        });
        let payload: [u8; 32] = env
            .crypto()
            .sha256(&soroban_sdk::Bytes::from_slice(
                env,
                &preimage.to_xdr(Limits::none()).unwrap(),
            ))
            .to_array();
        let sig = Ed25519Signature {
            public_key: BytesN::from_array(env, &key.verifying_key().to_bytes()),
            signature: BytesN::from_array(env, &key.sign(&payload).to_bytes()),
        };
        let sig_val: Val = vec![env, sig].into_val(env);
        SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: sc_address(&self.wallet),
                nonce,
                signature_expiration_ledger: expiration,
                signature: ScVal::try_from_val(env, &sig_val).unwrap(),
            }),
            root_invocation: invocation,
        }
    }

    fn propose_args(&self, to: &Address) -> Vec<Val> {
        (self.wallet.clone(), to.clone(), 10i128, self.fx.memo()).into_val(&self.fx.env)
    }
}

#[test]
fn contract_account_member_proposes_through_check_auth() {
    let w = WalletFx::new();
    let to = Address::generate(&w.fx.env);
    let entry = w.auth_entry(&w.key, "propose", w.propose_args(&to));
    w.fx.env.set_auths(&[entry]);
    let id = w.fx.t.propose(&w.wallet, &to, &10, &w.fx.memo());
    assert_eq!(w.fx.t.proposal(&id).proposer, w.wallet);
}

#[test]
fn contract_account_member_rejects_a_foreign_signature() {
    let w = WalletFx::new();
    let to = Address::generate(&w.fx.env);
    let intruder = SigningKey::from_bytes(&[9; 32]);
    let entry = w.auth_entry(&intruder, "propose", w.propose_args(&to));
    w.fx.env.set_auths(&[entry]);
    assert!(w
        .fx
        .t
        .try_propose(&w.wallet, &to, &10, &w.fx.memo())
        .is_err());
    assert_eq!(w.fx.t.try_proposal(&1), Err(Ok(Error::ProposalNotFound)));
}

// ----------------------------------------------------------------------
// LIH-10: sealed commitments
// ----------------------------------------------------------------------

fn unhex<const N: usize>(s: &str) -> [u8; N] {
    core::array::from_fn(|i| u8::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap())
}

/// The vectors were produced with the JS Stellar SDK, so this checks the
/// contract's preimage layout against an independent implementation.
#[test]
fn commitment_matches_the_published_test_vectors() {
    let env = Env::default();
    let file: serde_json::Value =
        serde_json::from_str(include_str!("../test-vectors/commitment.json")).unwrap();
    let vectors = file["vectors"].as_array().unwrap();
    assert!(vectors.len() >= 3);
    for v in vectors {
        let got = commitment(
            &env,
            v["proposal_id"].as_str().unwrap().parse().unwrap(),
            &Address::from_str(&env, v["member"].as_str().unwrap()),
            v["approve"].as_bool().unwrap(),
            &BytesN::from_array(&env, &unhex(v["salt"].as_str().unwrap())),
        );
        assert_eq!(
            got.to_array(),
            unhex::<32>(v["commitment"].as_str().unwrap()),
            "{v}"
        );
    }
}

#[test]
fn member_commits_and_only_the_count_is_visible() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    assert_eq!(fx.t.vote(&id, &fx.member(1)), None);

    fx.commit(id, 1, true);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    let auths = fx.env.auths();
    let c = commitment(&fx.env, id, &fx.member(1), true, &fx.salt(1));

    // The event names the member and the running count, not the choice.
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "committed"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [fx.member(1).into_val(&fx.env), 1u32.into_val(&fx.env)]
                )
                .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, fx.member(1));

    fx.commit(id, 2, false);
    assert_eq!(fx.t.proposal(&id).commits, 2);
    // An approve and a reject read the same from outside: a commitment each.
    assert_eq!(fx.t.vote(&id, &fx.member(1)), Some(Vote::Committed(c)));
    assert!(matches!(
        fx.t.vote(&id, &fx.member(2)),
        Some(Vote::Committed(_))
    ));
    assert_eq!(fx.t.vote(&id, &fx.member(0)), None);
    assert_eq!(fx.t.proposal(&id).status, ProposalStatus::Voting);
}

/// SOW refusal #2.
#[test]
fn non_member_cannot_commit() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    let outsider = Address::generate(&fx.env);
    let c = commitment(&fx.env, id, &outsider, true, &fx.salt(9));
    assert_eq!(
        fx.t.try_commit(&outsider, &id, &c),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(fx.t.proposal(&id).commits, 0);
}

/// SOW refusal #3. A second commit is refused even with a different choice,
/// so a member cannot change their mind after seeing others commit.
#[test]
fn member_cannot_commit_twice() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    let first = fx.t.vote(&id, &fx.member(0));
    let other = commitment(&fx.env, id, &fx.member(0), false, &fx.salt(8));
    assert_eq!(
        fx.t.try_commit(&fx.member(0), &id, &other),
        Err(Ok(Error::AlreadyCommitted))
    );
    assert_eq!(fx.t.proposal(&id).commits, 1);
    assert_eq!(fx.t.vote(&id, &fx.member(0)), first);
}

/// SOW refusal #4. The last second of the window is open; the second it
/// closes is not.
#[test]
fn commit_after_the_window_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.at(VOTING_ENDS - 1);
    fx.commit(id, 0, true);
    fx.at(VOTING_ENDS);
    let c = commitment(&fx.env, id, &fx.member(1), true, &fx.salt(1));
    assert_eq!(
        fx.t.try_commit(&fx.member(1), &id, &c),
        Err(Ok(Error::VotingClosed))
    );
    assert_eq!(fx.t.proposal(&id).commits, 1);
}

#[test]
fn commit_on_an_unknown_proposal_is_refused() {
    let fx = Fx::new();
    let c = fx.salt(1);
    assert_eq!(
        fx.t.try_commit(&fx.member(0), &42, &c),
        Err(Ok(Error::ProposalNotFound))
    );
}

// ----------------------------------------------------------------------
// LIH-11: reveals
// ----------------------------------------------------------------------

#[test]
fn matching_reveal_records_the_choice_and_emits_it() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    fx.commit(id, 1, false);
    // Nothing is counted while the choices are sealed.
    assert_eq!(fx.t.proposal(&id).approvals, 0);
    assert_eq!(fx.t.proposal(&id).rejections, 0);

    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    let auths = fx.env.auths();
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "revealed"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [fx.member(0).into_val(&fx.env), true.into_val(&fx.env)]
                )
                .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, fx.member(0));

    fx.at(REVEAL_ENDS - 1);
    fx.reveal(id, 1, false);
    let p = fx.t.proposal(&id);
    assert_eq!((p.commits, p.approvals, p.rejections), (2, 1, 1));
    assert_eq!(fx.t.vote(&id, &fx.member(0)), Some(Vote::Revealed(true)));
    assert_eq!(fx.t.vote(&id, &fx.member(1)), Some(Vote::Revealed(false)));
}

#[test]
fn member_cannot_reveal_twice() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);
    assert_eq!(
        fx.t.try_reveal(&fx.member(0), &id, &true, &fx.salt(0)),
        Err(Ok(Error::AlreadyRevealed))
    );
    assert_eq!(fx.t.proposal(&id).approvals, 1);
}

/// SOW refusal #5. The last second of the voting window is too early.
#[test]
fn reveal_before_the_window_closes_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    fx.at(VOTING_ENDS - 1);
    assert_eq!(
        fx.t.try_reveal(&fx.member(0), &id, &true, &fx.salt(0)),
        Err(Ok(Error::RevealNotOpen))
    );
    assert_eq!(
        fx.t.vote(&id, &fx.member(0)),
        Some(Vote::Committed(commitment(
            &fx.env,
            id,
            &fx.member(0),
            true,
            &fx.salt(0)
        )))
    );
    assert_eq!(fx.t.proposal(&id).approvals, 0);
}

/// The reveal deadline: the second it arrives is too late.
#[test]
fn reveal_after_the_deadline_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    fx.at(REVEAL_ENDS);
    assert_eq!(
        fx.t.try_reveal(&fx.member(0), &id, &true, &fx.salt(0)),
        Err(Ok(Error::RevealClosed))
    );
    assert_eq!(fx.t.proposal(&id).approvals, 0);
}

/// SOW refusal #6: the wrong choice, the wrong salt, and another member's
/// commitment copied under your own name.
#[test]
fn reveal_that_does_not_match_the_commitment_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.commit(id, 0, true);
    // Member 1 copies member 0's commitment instead of making their own.
    let copied = commitment(&fx.env, id, &fx.member(0), true, &fx.salt(0));
    fx.t.commit(&fx.member(1), &id, &copied);
    fx.at(VOTING_ENDS);

    for (member, approve, salt) in [
        (0, false, fx.salt(0)), // wrong choice
        (0, true, fx.salt(5)),  // wrong salt
        (1, true, fx.salt(0)),  // member 0's choice and salt, replayed
    ] {
        assert_eq!(
            fx.t.try_reveal(&fx.member(member), &id, &approve, &salt),
            Err(Ok(Error::CommitmentMismatch))
        );
    }
    let p = fx.t.proposal(&id);
    assert_eq!((p.approvals, p.rejections), (0, 0));
    // A refused reveal does not burn the vote: the right one still works.
    fx.reveal(id, 0, true);
    assert_eq!(fx.t.proposal(&id).approvals, 1);
}

#[test]
fn reveal_without_a_commitment_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.at(VOTING_ENDS);
    assert_eq!(
        fx.t.try_reveal(&fx.member(0), &id, &true, &fx.salt(0)),
        Err(Ok(Error::NotCommitted))
    );
    let outsider = Address::generate(&fx.env);
    assert_eq!(
        fx.t.try_reveal(&outsider, &id, &true, &fx.salt(0)),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(
        fx.t.try_reveal(&fx.member(0), &42, &true, &fx.salt(0)),
        Err(Ok(Error::ProposalNotFound))
    );
}

/// A contract-account member votes with its own `__check_auth`, no mocks.
#[test]
fn contract_account_member_commits_and_reveals_through_check_auth() {
    let w = WalletFx::new();
    let fx = &w.fx;
    let id = fx.propose(&Address::generate(&fx.env), 100);
    let salt = fx.salt(3);
    let c = commitment(&fx.env, id, &w.wallet, true, &salt);

    fx.at(NOW + 1);
    let args = (w.wallet.clone(), id, c.clone()).into_val(&fx.env);
    fx.env.set_auths(&[w.auth_entry(&w.key, "commit", args)]);
    fx.t.commit(&w.wallet, &id, &c);

    fx.at(VOTING_ENDS);
    let args: Vec<Val> = (w.wallet.clone(), id, true, salt.clone()).into_val(&fx.env);
    let intruder = SigningKey::from_bytes(&[9; 32]);
    fx.env
        .set_auths(&[w.auth_entry(&intruder, "reveal", args.clone())]);
    assert!(fx.t.try_reveal(&w.wallet, &id, &true, &salt).is_err());

    fx.at(VOTING_ENDS + 1);
    fx.env.set_auths(&[w.auth_entry(&w.key, "reveal", args)]);
    fx.t.reveal(&w.wallet, &id, &true, &salt);
    assert_eq!(fx.t.vote(&id, &w.wallet), Some(Vote::Revealed(true)));
}

// ----------------------------------------------------------------------
// LIH-12: tally and outcome
// ----------------------------------------------------------------------

/// The threshold boundary: M - 1 revealed approvals is not enough, exactly M
/// is, and the reveal that reaches M announces it.
#[test]
fn exactly_m_revealed_approvals_approve_the_proposal() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    for i in 0..3 {
        fx.commit(id, i, true);
    }
    assert_eq!(fx.status(id), ProposalStatus::Voting);

    fx.at(VOTING_ENDS);
    assert_eq!(fx.status(id), ProposalStatus::Revealing);
    fx.reveal(id, 0, true);
    assert_eq!(fx.status(id), ProposalStatus::Revealing);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));

    fx.reveal(id, 1, true);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "revealed"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [fx.member(1).into_val(&fx.env), true.into_val(&fx.env)]
                )
                .into_val(&fx.env),
            ),
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "approved"), id).into_val(&fx.env),
                Vec::<Val>::from_array(&fx.env, [2u32.into_val(&fx.env)]).into_val(&fx.env),
            )
        ]
    );
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    assert_eq!(fx.t.proposal(&id).approved_at, VOTING_ENDS);
    fx.at(EXECUTABLE);
    fx.t.execute(&id);
    assert_eq!(fx.token.balance(&to), 400);
}

/// SOW refusal #7, insufficient reveals. Three members commit an approval
/// but only one reveals: the other two are abstentions, however they voted.
/// Also the reveal-deadline boundary: undecided one second before it,
/// rejected from the deadline on, and a late reveal cannot rescue it.
#[test]
fn unrevealed_commitments_are_abstentions() {
    let fx = Fx::new();
    fx.fund(1_000);
    let id = fx.propose(&Address::generate(&fx.env), 400);
    for i in 0..3 {
        fx.commit(id, i, true);
    }
    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);

    fx.at(REVEAL_ENDS - 1);
    assert_eq!(fx.status(id), ProposalStatus::Revealing);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));

    fx.at(REVEAL_ENDS);
    assert_eq!(fx.status(id), ProposalStatus::Rejected);
    assert_eq!(
        fx.t.try_reveal(&fx.member(1), &id, &true, &fx.salt(1)),
        Err(Ok(Error::RevealClosed))
    );
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));
    let p = fx.t.proposal(&id);
    assert_eq!((p.commits, p.approvals, p.rejections), (3, 1, 0));
    assert_eq!(fx.t.balance(), 1_000);
}

/// SOW refusal #7, approval below threshold. One approval and two
/// rejections: rejected as soon as the second rejection makes M unreachable,
/// without waiting for the deadline.
#[test]
fn approvals_below_the_threshold_reject_the_proposal() {
    let fx = Fx::new();
    fx.fund(1_000);
    let id = fx.propose(&Address::generate(&fx.env), 400);
    fx.commit(id, 0, true);
    fx.commit(id, 1, false);
    fx.commit(id, 2, false);
    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);
    fx.reveal(id, 1, false);
    // Member 2's sealed vote could still be the second approval.
    assert_eq!(fx.status(id), ProposalStatus::Revealing);
    fx.reveal(id, 2, false);
    assert_eq!(fx.status(id), ProposalStatus::Rejected);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::NotExecutable)));
    assert_eq!(fx.t.balance(), 1_000);
}

/// Fewer than M members took part, so nothing can be paid out.
#[test]
fn too_few_commitments_reject_when_voting_closes() {
    let fx = Fx::new();
    let silent = fx.propose(&Address::generate(&fx.env), 400);
    let lonely = fx.propose(&Address::generate(&fx.env), 400);
    fx.commit(lonely, 0, true);
    fx.at(VOTING_ENDS - 1);
    assert_eq!(fx.status(silent), ProposalStatus::Voting);
    assert_eq!(fx.status(lonely), ProposalStatus::Voting);
    fx.at(VOTING_ENDS);
    assert_eq!(fx.status(silent), ProposalStatus::Rejected);
    assert_eq!(fx.status(lonely), ProposalStatus::Rejected);
    // The lone approval is still revealed for the record; it changes nothing.
    fx.reveal(lonely, 0, true);
    assert_eq!(fx.status(lonely), ProposalStatus::Rejected);
    assert_eq!(fx.t.try_execute(&lonely), Err(Ok(Error::NotExecutable)));
}

/// An outcome is final. Reveals that arrive after it are still recorded, so
/// every member's vote can end up on the record.
#[test]
fn late_reveals_are_recorded_without_changing_the_outcome() {
    let fx = Fx::new();
    fx.fund(1_000);
    let id = fx.propose(&Address::generate(&fx.env), 400);
    fx.commit(id, 0, true);
    fx.commit(id, 1, true);
    fx.commit(id, 2, false);
    fx.at(VOTING_ENDS);
    fx.reveal(id, 0, true);
    fx.reveal(id, 1, true);

    fx.at(VOTING_ENDS + 10);
    fx.reveal(id, 2, false);
    let p = fx.t.proposal(&id);
    assert_eq!((p.approvals, p.rejections), (2, 1));
    assert_eq!(p.status, ProposalStatus::Approved);
    // The late reveal does not restart the delay.
    assert_eq!(p.approved_at, VOTING_ENDS);
    assert_eq!(fx.t.vote(&id, &fx.member(2)), Some(Vote::Revealed(false)));
    fx.at(EXECUTABLE);
    fx.t.execute(&id);
    assert_eq!(fx.status(id), ProposalStatus::Executed);
}

/// An approved proposal stays approved after the reveal deadline.
#[test]
fn approval_survives_the_reveal_deadline() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.approve(id);
    fx.at(REVEAL_ENDS + 1);
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    fx.at(EXECUTABLE);
    fx.t.execute(&id);
    assert_eq!(fx.token.balance(&to), 400);
}

// ----------------------------------------------------------------------
// LIH-14: execution delay and cancel vote
// ----------------------------------------------------------------------

/// SOW refusal #8, and the boundary: the last second of the delay is refused,
/// the second it ends is accepted.
#[test]
fn execute_during_the_delay_is_refused_and_succeeds_when_it_ends() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.approve(id);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::InDelay)));
    fx.at(EXECUTABLE - 1);
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::InDelay)));
    assert_eq!(fx.t.balance(), 1_000);

    fx.at(EXECUTABLE);
    assert_eq!(fx.status(id), ProposalStatus::Executable);
    fx.t.execute(&id);
    assert_eq!(fx.token.balance(&to), 400);
}

/// Reaching the cancel quorum (2) cancels the proposal and says so.
#[test]
fn cancel_votes_reaching_the_quorum_cancel_the_proposal() {
    let fx = Fx::new();
    fx.fund(1_000);
    let id = fx.propose(&Address::generate(&fx.env), 400);
    fx.approve(id);

    fx.t.cancel(&fx.member(2), &id);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    let auths = fx.env.auths();
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "cancel_vote"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [fx.member(2).into_val(&fx.env), 1u32.into_val(&fx.env)]
                )
                .into_val(&fx.env),
            )
        ]
    );
    // The vote is signed by the member casting it.
    assert_eq!(
        auths,
        std::vec![(
            fx.member(2),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    fx.t.address.clone(),
                    Symbol::new(&fx.env, "cancel"),
                    (fx.member(2), id).into_val(&fx.env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    assert!(fx.t.cancel_vote(&id, &fx.member(2)));
    assert!(!fx.t.cancel_vote(&id, &fx.member(1)));

    // A member who approved can still change course and cancel.
    fx.at(EXECUTABLE - 1);
    fx.t.cancel(&fx.member(0), &id);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "cancel_vote"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [fx.member(0).into_val(&fx.env), 2u32.into_val(&fx.env)]
                )
                .into_val(&fx.env),
            ),
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "cancelled"), id).into_val(&fx.env),
                Vec::<Val>::from_array(&fx.env, [2u32.into_val(&fx.env)]).into_val(&fx.env),
            )
        ]
    );
    assert_eq!(fx.status(id), ProposalStatus::Cancelled);
    assert_eq!(fx.t.proposal(&id).cancels, 2);
}

/// SOW refusal #10: a cancelled proposal can never be executed.
#[test]
fn cancelled_proposal_cannot_be_executed() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.approve(id);
    fx.t.cancel(&fx.member(1), &id);
    fx.t.cancel(&fx.member(2), &id);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::ProposalCancelled)));
    fx.at(EXECUTABLE + 1);
    assert_eq!(fx.status(id), ProposalStatus::Cancelled);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::ProposalCancelled)));
    assert_eq!(fx.t.balance(), 1_000);
    assert_eq!(fx.token.balance(&to), 0);
}

/// One cancel vote is below the quorum: the payment still goes through.
#[test]
fn cancel_votes_below_the_quorum_do_not_stop_the_payment() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.approve(id);
    fx.t.cancel(&fx.member(2), &id);
    fx.at(EXECUTABLE);
    assert_eq!(fx.status(id), ProposalStatus::Executable);
    fx.t.execute(&id);
    assert_eq!(fx.token.balance(&to), 400);
}

#[test]
fn only_members_vote_to_cancel_and_only_once() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 400);
    fx.approve(id);
    let outsider = Address::generate(&fx.env);
    assert_eq!(fx.t.try_cancel(&outsider, &id), Err(Ok(Error::NotMember)));
    fx.t.cancel(&fx.member(2), &id);
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &id),
        Err(Ok(Error::AlreadyVotedToCancel))
    );
    assert_eq!(fx.t.proposal(&id).cancels, 1);
    assert_eq!(fx.status(id), ProposalStatus::Approved);
    assert_eq!(
        fx.t.try_cancel(&fx.member(0), &42),
        Err(Ok(Error::ProposalNotFound))
    );
}

/// Cancel votes are accepted only during the delay: not while the vote is
/// still open, not on a rejected proposal, and not once the delay is over.
#[test]
fn cancel_outside_the_delay_is_refused() {
    let fx = Fx::new();
    let id = fx.propose(&Address::generate(&fx.env), 400);
    let rejected = fx.propose(&Address::generate(&fx.env), 400);
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &id),
        Err(Ok(Error::CancelClosed))
    );
    fx.approve(id);
    assert_eq!(fx.status(rejected), ProposalStatus::Rejected);
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &rejected),
        Err(Ok(Error::CancelClosed))
    );
    fx.at(EXECUTABLE);
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &id),
        Err(Ok(Error::CancelClosed))
    );
    assert_eq!(fx.t.proposal(&id).cancels, 0);
    assert!(!fx.t.cancel_vote(&id, &fx.member(2)));
}

/// A contract-account member votes to cancel through its own `__check_auth`.
#[test]
fn contract_account_member_cancels_through_check_auth() {
    let w = WalletFx::new();
    let fx = &w.fx;
    let id = fx.propose(&Address::generate(&fx.env), 100);
    fx.approve(id);
    fx.at(VOTING_ENDS + 1);
    let args = (w.wallet.clone(), id).into_val(&fx.env);
    fx.env.set_auths(&[w.auth_entry(&w.key, "cancel", args)]);
    fx.t.cancel(&w.wallet, &id);
    assert!(fx.t.cancel_vote(&id, &w.wallet));
}

// ----------------------------------------------------------------------
// LIH-15: expiry
// ----------------------------------------------------------------------

/// SOW refusal #11. Expiry runs from the end of the delay: the last second
/// is still executable, the second it ends is not. The status turns Expired
/// on read, with no transaction to mark it.
#[test]
fn expired_proposal_cannot_be_executed() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.ready(id);
    fx.at(EXPIRES - 1);
    assert_eq!(fx.status(id), ProposalStatus::Executable);

    fx.at(EXPIRES);
    assert_eq!(fx.status(id), ProposalStatus::Expired);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::ProposalExpired)));
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &id),
        Err(Ok(Error::CancelClosed))
    );
    assert_eq!(fx.t.balance(), 1_000);
    assert_eq!(fx.token.balance(&to), 0);
}

#[test]
fn proposal_executed_on_the_last_second_before_expiry() {
    let fx = Fx::new();
    fx.fund(1_000);
    let to = Address::generate(&fx.env);
    let id = fx.propose(&to, 400);
    fx.ready(id);
    fx.at(EXPIRES - 1);
    fx.t.execute(&id);
    fx.at(EXPIRES);
    assert_eq!(fx.status(id), ProposalStatus::Executed);
    assert_eq!(fx.token.balance(&to), 400);
}

/// Expiry only applies to approved proposals: cancelled and rejected ones
/// keep their final status.
#[test]
fn final_outcomes_do_not_expire() {
    let fx = Fx::new();
    let cancelled = fx.propose(&Address::generate(&fx.env), 400);
    let rejected = fx.propose(&Address::generate(&fx.env), 400);
    fx.approve(cancelled);
    fx.t.cancel(&fx.member(1), &cancelled);
    fx.t.cancel(&fx.member(2), &cancelled);
    fx.at(EXPIRES + 1);
    assert_eq!(fx.status(cancelled), ProposalStatus::Cancelled);
    assert_eq!(fx.status(rejected), ProposalStatus::Rejected);
}

// ----------------------------------------------------------------------
// LIH-13: spending cap
// ----------------------------------------------------------------------

const PERIOD: u64 = 7 * 86_400;
const CAP: i128 = 1_000;

/// Approves and readies one payment per amount, all created at NOW.
fn ready_payments(fx: &Fx, to: &Address, amounts: &[i128]) -> std::vec::Vec<u64> {
    let ids: std::vec::Vec<u64> = amounts.iter().map(|a| fx.propose(to, *a)).collect();
    ready_all(fx, &ids);
    ids
}

/// Approves and readies proposals all created at NOW.
fn ready_all(fx: &Fx, ids: &[u64]) {
    for id in ids {
        fx.commit(*id, 0, true);
        fx.commit(*id, 1, true);
    }
    fx.at(VOTING_ENDS);
    for id in ids {
        fx.reveal(*id, 0, true);
        fx.reveal(*id, 1, true);
    }
    fx.at(EXECUTABLE);
}

fn spending(period_start: u64, paid: i128) -> Spending {
    Spending {
        period_start,
        period_end: period_start + PERIOD,
        paid,
        remaining: CAP - paid,
    }
}

/// Payouts up to the cap succeed, exactly reaching it included, and
/// `spending()` tracks them.
#[test]
fn payouts_up_to_the_cap_succeed() {
    let fx = Fx::new();
    fx.fund(5_000);
    let to = Address::generate(&fx.env);
    assert_eq!(fx.t.spending(), spending(NOW, 0));
    let ids = ready_payments(&fx, &to, &[600, 400]);
    fx.t.execute(&ids[0]);
    assert_eq!(fx.t.spending(), spending(NOW, 600));
    fx.t.execute(&ids[1]);
    assert_eq!(fx.t.spending(), spending(NOW, CAP));
    assert_eq!(fx.token.balance(&to), CAP);
}

/// SOW refusal #9. A payment over what is left of the cap is refused and
/// stays executable; it goes through once the next period starts.
#[test]
fn execution_over_the_period_cap_is_refused() {
    let fx = Fx::new();
    fx.fund(5_000);
    let to = Address::generate(&fx.env);
    let ids = ready_payments(&fx, &to, &[700, 301]);
    fx.t.execute(&ids[0]);
    assert_eq!(fx.t.try_execute(&ids[1]), Err(Ok(Error::OverCap)));
    assert_eq!(fx.status(ids[1]), ProposalStatus::Executable);
    assert_eq!(fx.t.spending(), spending(NOW, 700));
    assert_eq!(fx.token.balance(&to), 700);

    // The last second of the first period still has only 300 left.
    fx.at(NOW + PERIOD - 1);
    assert_eq!(fx.t.try_execute(&ids[1]), Err(Ok(Error::OverCap)));

    fx.at(NOW + PERIOD);
    assert_eq!(fx.t.spending(), spending(NOW + PERIOD, 0));
    fx.t.execute(&ids[1]);
    assert_eq!(fx.t.spending(), spending(NOW + PERIOD, 301));
    assert_eq!(fx.token.balance(&to), 1_001);
}

/// A payment that never fits under the cap is refused until it expires.
#[test]
fn over_cap_payment_expires_if_never_executed() {
    let fx = Fx::new();
    fx.fund(5_000);
    let ids = ready_payments(&fx, &Address::generate(&fx.env), &[CAP + 1, i128::MAX, 1]);
    // With 1 already paid, even the largest amount is a clean refusal, not an
    // overflow.
    fx.t.execute(&ids[2]);
    assert_eq!(fx.t.try_execute(&ids[1]), Err(Ok(Error::OverCap)));
    assert_eq!(fx.t.try_execute(&ids[0]), Err(Ok(Error::OverCap)));
    fx.at(EXPIRES - 1);
    assert_eq!(fx.t.try_execute(&ids[0]), Err(Ok(Error::OverCap)));
    fx.at(EXPIRES);
    assert_eq!(fx.t.try_execute(&ids[0]), Err(Ok(Error::ProposalExpired)));
    assert_eq!(fx.t.balance(), 4_999);
}

/// Periods are fixed windows from creation, not rolling: a quiet stretch
/// skips whole periods and the current one starts on the grid.
#[test]
fn periods_are_fixed_windows_from_creation() {
    let fx = Fx::new();
    fx.fund(5_000);
    let to = Address::generate(&fx.env);
    let ids = ready_payments(&fx, &to, &[1_000, 1_000]);
    fx.t.execute(&ids[0]);
    // Three periods and a bit later; the window that contains now.
    let later = NOW + 3 * PERIOD + 5;
    fx.at(later);
    let ids2 = {
        let id = fx.propose(&to, 1_000);
        fx.commit(id, 0, true);
        fx.commit(id, 1, true);
        fx.at(later + VOTING_WINDOW);
        fx.reveal(id, 0, true);
        fx.reveal(id, 1, true);
        fx.at(later + VOTING_WINDOW + DELAY);
        id
    };
    assert_eq!(fx.t.spending(), spending(NOW + 3 * PERIOD, 0));
    fx.t.execute(&ids2);
    assert_eq!(fx.t.spending(), spending(NOW + 3 * PERIOD, 1_000));
    // The second payment of the first batch has expired by now.
    assert_eq!(fx.status(ids[1]), ProposalStatus::Expired);
}

// ----------------------------------------------------------------------
// LIH-16: configuration changes only through proposals
// ----------------------------------------------------------------------

impl Fx {
    fn propose_config(&self, members: &Vec<Address>, config: &Config) -> u64 {
        self.t
            .propose_config(&self.member(0), members, config, &self.memo())
    }
}

/// An executed ConfigChange replaces the members and every setting, after the
/// same sealed vote and delay as a payment.
#[test]
fn config_change_applies_after_approval_and_delay() {
    let fx = Fx::new();
    let newcomer = Address::generate(&fx.env);
    // Drop member 2, add a newcomer and a fourth, raise M to 3, double the cap.
    let members = vec![
        &fx.env,
        fx.member(0),
        fx.member(1),
        newcomer.clone(),
        Address::generate(&fx.env),
    ];
    let mut new = config(&fx.token.address);
    new.threshold = 3;
    new.cancel_quorum = 1;
    new.spend_cap = 2_000;
    new.spend_period = 86_400;
    new.execution_delay = 2 * DELAY;
    let id = fx.propose_config(&members, &new);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "proposed_config"), id).into_val(&fx.env),
                Vec::<Val>::from_array(
                    &fx.env,
                    [
                        fx.member(0).into_val(&fx.env),
                        members.into_val(&fx.env),
                        new.into_val(&fx.env),
                        fx.memo().into_val(&fx.env),
                        VOTING_ENDS.into_val(&fx.env),
                    ]
                )
                .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(
        fx.t.proposal(&id).kind,
        ProposalKind::ConfigChange(ConfigChange {
            members: members.clone(),
            config: new.clone(),
        })
    );

    fx.approve(id);
    // Nothing changes until it is executed, and not during the delay.
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::InDelay)));
    assert_eq!(fx.t.config(), config(&fx.token.address));
    assert_eq!(fx.t.members(), fx.members);

    fx.at(EXECUTABLE);
    fx.t.execute(&id);
    let events = fx.env.events().all().filter_by_contract(&fx.t.address);
    assert_eq!(
        events,
        vec![
            &fx.env,
            (
                fx.t.address.clone(),
                (Symbol::new(&fx.env, "config_changed"), id).into_val(&fx.env),
                Vec::<Val>::from_array(&fx.env, [members.into_val(&fx.env), new.into_val(&fx.env)])
                    .into_val(&fx.env),
            )
        ]
    );
    assert_eq!(fx.t.config(), new);
    assert_eq!(fx.t.members(), members);
    assert_eq!(fx.status(id), ProposalStatus::Executed);
    // The new cap applies at once, the new period length from the next period.
    assert_eq!(fx.t.spending().remaining, 2_000);
    assert_eq!(fx.t.spending().period_end, NOW + PERIOD);

    // A new proposal takes the new rules; the removed member cannot propose.
    let next = fx.t.propose(&newcomer, &newcomer, &10, &fx.memo());
    let p = fx.t.proposal(&next);
    assert_eq!(
        (p.threshold, p.cancel_quorum, p.execution_delay),
        (3, 1, 2 * DELAY)
    );
    assert_eq!(
        fx.t.try_propose(&fx.member(2), &newcomer, &10, &fx.memo()),
        Err(Ok(Error::NotMember))
    );
}

/// A ConfigChange that would leave an invalid treasury is refused when it is
/// proposed, by the same rules as `create`, and no proposal is stored.
#[test]
fn invalid_config_change_is_refused_at_propose_time() {
    let fx = Fx::new();
    let ok = config(&fx.token.address);
    let two = vec![&fx.env, fx.member(0), fx.member(1)];
    let cases: [(Vec<Address>, Config, Error); 8] = [
        // A window so long every later `propose` would overflow and trap.
        (two.clone(), ok.clone(), Error::InvalidDuration).map_cfg(|c| c.voting_window = u64::MAX),
        (two.clone(), ok.clone(), Error::InvalidDuration)
            .map_cfg(|c| c.execution_delay = MAX_DURATION + 1),
        // M above the new N.
        (two.clone(), ok.clone(), Error::InvalidThreshold).map_cfg(|c| c.threshold = 3),
        (
            vec![&fx.env, fx.member(0)],
            ok.clone(),
            Error::InvalidMemberCount,
        )
            .map_cfg(|c| {
                c.threshold = 1;
                c.cancel_quorum = 1;
            }),
        (
            generate(&fx.env, MAX_MEMBERS + 1),
            ok.clone(),
            Error::InvalidMemberCount,
        ),
        (
            vec![&fx.env, fx.member(0), fx.member(1), fx.member(0)],
            ok.clone(),
            Error::DuplicateMember,
        ),
        (two.clone(), ok.clone(), Error::InvalidDuration).map_cfg(|c| c.execution_delay = 0),
        (two.clone(), ok.clone(), Error::TokenFixed)
            .map_cfg(|c| c.token = Address::generate(&fx.env)),
    ];
    for (members, cfg, err) in cases {
        assert_eq!(
            fx.t.try_propose_config(&fx.member(0), &members, &cfg, &fx.memo()),
            Err(Ok(err))
        );
    }
    let outsider = Address::generate(&fx.env);
    assert_eq!(
        fx.t.try_propose_config(&outsider, &two, &ok, &fx.memo()),
        Err(Ok(Error::NotMember))
    );
    assert_eq!(fx.t.try_proposal(&1), Err(Ok(Error::ProposalNotFound)));
}

trait MapCfg {
    fn map_cfg(self, f: impl FnOnce(&mut Config)) -> Self;
}

impl MapCfg for (Vec<Address>, Config, Error) {
    fn map_cfg(mut self, f: impl FnOnce(&mut Config)) -> Self {
        f(&mut self.1);
        self
    }
}

/// A config change can be stopped like a payment: cancelled during its delay.
#[test]
fn config_change_can_be_cancelled_during_the_delay() {
    let fx = Fx::new();
    let mut new = config(&fx.token.address);
    new.spend_cap = 1_000_000;
    let id = fx.propose_config(&fx.members, &new);
    fx.approve(id);
    fx.t.cancel(&fx.member(1), &id);
    fx.t.cancel(&fx.member(2), &id);
    fx.at(EXECUTABLE);
    assert_eq!(fx.t.try_execute(&id), Err(Ok(Error::ProposalCancelled)));
    assert_eq!(fx.t.config(), config(&fx.token.address));
}

/// The rule for proposals in flight when the members change: who may act is
/// the member list in force at the time of the call; how many approvals and
/// cancel votes are needed, and every deadline, are fixed on the proposal
/// when it is created.
#[test]
fn in_flight_proposals_keep_their_threshold_and_follow_the_new_members() {
    let fx = Fx::new();
    fx.fund(1_000);
    let newcomer = Address::generate(&fx.env);
    // Remove member 2, add the newcomer, raise M to 3.
    let members = vec![&fx.env, fx.member(0), fx.member(1), newcomer.clone()];
    let mut new = config(&fx.token.address);
    new.threshold = 3;
    let change = fx.propose_config(&members, &new);
    fx.approve(change);

    // A payment proposed and voted on by member 2 before the change lands.
    fx.at(EXECUTABLE - 100);
    let to = Address::generate(&fx.env);
    let pay = fx.propose(&to, 400);
    fx.commit(pay, 2, true);
    fx.commit(pay, 0, true);

    fx.at(EXECUTABLE);
    fx.t.execute(&change);
    assert_eq!(fx.t.members(), members);

    // The newcomer joins the vote that is still open.
    let c = commitment(&fx.env, pay, &newcomer, true, &fx.salt(7));
    fx.t.commit(&newcomer, &pay, &c);

    let p = fx.t.proposal(&pay);
    assert_eq!(p.threshold, 2);
    fx.at(p.voting_ends);
    // Member 2 is no longer a member: their sealed vote becomes an abstention.
    assert_eq!(
        fx.t.try_reveal(&fx.member(2), &pay, &true, &fx.salt(2)),
        Err(Ok(Error::NotMember))
    );
    fx.reveal(pay, 0, true);
    fx.t.reveal(&newcomer, &pay, &true, &fx.salt(7));
    // Two approvals pass it: the threshold of 2 it was created with applies,
    // not the new 3.
    assert_eq!(fx.status(pay), ProposalStatus::Approved);
    assert_eq!(
        fx.t.try_cancel(&fx.member(2), &pay),
        Err(Ok(Error::NotMember))
    );
    fx.at(p.voting_ends + DELAY);
    fx.t.execute(&pay);
    assert_eq!(fx.token.balance(&to), 400);
}

/// SOW refusal #12: no entrypoint changes settings outside a proposal. Every
/// entrypoint is driven, by members and outsiders, and the settings never
/// move; common setter names do not exist; the constructor cannot run again
/// (`create_cannot_run_twice`). `scripts/check-spec.sh` checks the release
/// wasm exposes no other function.
#[test]
fn no_configuration_change_outside_a_proposal() {
    let fx = Fx::new();
    fx.fund(1_000);
    let before = (fx.t.config(), fx.t.members());
    let outsider = Address::generate(&fx.env);
    let mut bigger = config(&fx.token.address);
    bigger.spend_cap = 1_000_000;

    let pay = fx.propose(&outsider, 100);
    let cfg = fx.propose_config(&fx.members, &bigger);
    let _ =
        fx.t.try_propose_config(&outsider, &fx.members, &bigger, &fx.memo());
    fx.commit(cfg, 0, true);
    fx.approve(pay);
    let _ = fx.t.try_cancel(&outsider, &pay);
    fx.t.cancel(&fx.member(2), &pay);
    fx.at(EXECUTABLE);
    fx.t.execute(&pay);
    let _ = fx.t.try_execute(&cfg);
    let _ = (fx.t.spending(), fx.t.balance(), fx.t.proposal(&cfg));
    assert_eq!((fx.t.config(), fx.t.members()), before);

    for name in [
        "set_config",
        "update_config",
        "set_members",
        "add_member",
        "remove_member",
        "set_threshold",
        "set_cap",
        "set_admin",
        "upgrade",
    ] {
        let res = fx.env.try_invoke_contract::<Val, Error>(
            &fx.t.address,
            &Symbol::new(&fx.env, name),
            vec![&fx.env, bigger.clone().into_val(&fx.env)],
        );
        assert!(res.is_err(), "{name} should not exist");
    }
    assert_eq!((fx.t.config(), fx.t.members()), before);
}

/// A config change that shortens the period does not reset what the current
/// period has paid: the new length applies from the next period.
#[test]
fn shorter_period_takes_effect_from_the_next_period() {
    let fx = Fx::new();
    fx.fund(5_000);
    let to = Address::generate(&fx.env);
    let mut new = config(&fx.token.address);
    new.spend_period = 86_400;
    let ids = [
        fx.propose(&to, 1_000),
        fx.propose(&to, 1_000),
        fx.propose_config(&fx.members, &new),
    ];
    ready_all(&fx, &ids);
    fx.t.execute(&ids[0]);
    fx.t.execute(&ids[2]);
    assert_eq!(fx.t.config().spend_period, 86_400);

    // Still the first 7-day period, which is spent.
    fx.at(NOW + 3 * 86_400);
    assert_eq!(fx.t.spending(), spending(NOW, CAP));
    assert_eq!(fx.t.try_execute(&ids[1]), Err(Ok(Error::OverCap)));

    // From its end, 1-day periods.
    fx.at(NOW + PERIOD + 86_400 + 5);
    let s = fx.t.spending();
    assert_eq!(
        (s.period_start, s.period_end, s.paid),
        (NOW + PERIOD + 86_400, NOW + PERIOD + 2 * 86_400, 0)
    );
    fx.t.execute(&ids[1]);
    assert_eq!(fx.token.balance(&to), 2_000);
}

/// A proposal's cancel quorum is fixed when it is created, but if a config
/// change leaves fewer members than that, every remaining member voting to
/// cancel is enough: the proposal can still be stopped.
#[test]
fn cancel_quorum_above_the_member_count_falls_to_all_members() {
    let fx = Fx::new();
    fx.fund(1_000);
    // First raise the cancel quorum to 3 (of 3).
    let mut q3 = config(&fx.token.address);
    q3.cancel_quorum = 3;
    let raise = fx.propose_config(&fx.members, &q3);
    fx.approve(raise);
    fx.at(EXECUTABLE);
    fx.t.execute(&raise);
    let t1 = EXECUTABLE;

    // Then shrink to 2 members, and while that change waits out its delay,
    // a payment needing 3 cancel votes is approved.
    let two = vec![&fx.env, fx.member(0), fx.member(1)];
    let shrink = fx.propose_config(&two, &config(&fx.token.address));
    fx.commit(shrink, 0, true);
    fx.commit(shrink, 1, true);
    fx.at(t1 + VOTING_WINDOW);
    fx.reveal(shrink, 0, true);
    fx.reveal(shrink, 1, true);

    fx.at(t1 + VOTING_WINDOW + 10);
    let pay = fx.propose(&Address::generate(&fx.env), 400);
    assert_eq!(fx.t.proposal(&pay).cancel_quorum, 3);
    fx.commit(pay, 0, true);
    fx.commit(pay, 1, true);
    fx.at(t1 + 2 * VOTING_WINDOW + 10);
    fx.reveal(pay, 0, true);
    fx.reveal(pay, 1, true);

    fx.at(t1 + VOTING_WINDOW + DELAY);
    fx.t.execute(&shrink);
    assert_eq!(fx.t.members().len(), 2);
    assert_eq!(fx.status(pay), ProposalStatus::Approved);
    fx.t.cancel(&fx.member(0), &pay);
    assert_eq!(fx.status(pay), ProposalStatus::Approved);
    fx.t.cancel(&fx.member(1), &pay);
    assert_eq!(fx.status(pay), ProposalStatus::Cancelled);
    assert_eq!(fx.t.try_execute(&pay), Err(Ok(Error::ProposalCancelled)));
}

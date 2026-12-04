//! Test fixture: the smallest contract account (smart wallet) that can be a
//! LihimTreasury member. One ed25519 owner key; `__check_auth` accepts exactly
//! one signature from it.
//!
//! The signature type, a vector of `{public_key, signature}` maps, is the
//! format `authorizeEntry` in @stellar/stellar-sdk produces, so the Week 1
//! Testnet check can sign for this wallet without custom tooling.
//!
//! Not a production wallet: no key rotation, no policies, no replay rules
//! beyond the host's own nonce check.

#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    BytesN, Env, Vec,
};

#[contracttype]
#[derive(Clone)]
pub struct Ed25519Signature {
    pub public_key: BytesN<32>,
    pub signature: BytesN<64>,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum WalletError {
    WrongSignatureCount = 1,
    UnknownSigner = 2,
}

#[contracttype]
enum Key {
    Owner,
}

#[contract]
pub struct TestWallet;

#[contractimpl]
impl TestWallet {
    pub fn __constructor(env: Env, owner: BytesN<32>) {
        env.storage().instance().set(&Key::Owner, &owner);
    }

    pub fn owner(env: Env) -> BytesN<32> {
        env.storage().instance().get(&Key::Owner).unwrap()
    }
}

#[contractimpl]
impl CustomAccountInterface for TestWallet {
    type Signature = Vec<Ed25519Signature>;
    type Error = WalletError;

    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signatures: Vec<Ed25519Signature>,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), WalletError> {
        if signatures.len() != 1 {
            return Err(WalletError::WrongSignatureCount);
        }
        let sig = signatures.get_unchecked(0);
        if sig.public_key != Self::owner(env.clone()) {
            return Err(WalletError::UnknownSigner);
        }
        // Traps on a bad signature.
        env.crypto().ed25519_verify(
            &sig.public_key,
            &signature_payload.to_bytes().into(),
            &sig.signature,
        );
        Ok(())
    }
}

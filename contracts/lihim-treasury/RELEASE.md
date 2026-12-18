# LihimTreasury 0.1.0 on the Stellar Registry

SOW, Deliverable 4 (Jira LIH-21). Published on 2026-12-18. Stellar Testnet and test tokens only. Not audited and not production-ready.

| | |
|---|---|
| Registry entry | [`unverified/lihim-treasury`](https://testnet.rgstry.xyz/wasms/unverified/lihim-treasury) |
| Version | `0.1.0` |
| Wasm hash (SHA-256) | `78e40cac01cfb2ed82e7b2b869f9c9310bd35ad4fb817dd8348e6db176ac6094` |
| Git tag | `lihim-treasury-v0.1.0` |
| Publisher | `GCFJTJ56JPM7KY26JIF6NZE6PQZGB7HPVSOAWHPVVC7Q2WZUWX6MMC6L` |
| Treasury deployed from the entry | [`CCASLLO226VPF4MHI3EPMEWA6J2HBZ26XTNKAUA3PGIMOZ74S63X42LZ`](https://stellar.expert/explorer/testnet/contract/CCASLLO226VPF4MHI3EPMEWA6J2HBZ26XTNKAUA3PGIMOZ74S63X42LZ), also [named in the Registry](https://testnet.rgstry.xyz/contracts/unverified/lihim-treasury) |
| Publish transaction | [1cbe69b2…](https://stellar.expert/explorer/testnet/tx/1cbe69b2dd0e49d2a57bbabf2c2325c92b2a2bbc8bc4e393000e87b00fe2bc76) |
| Deploy transaction | [ba1196c3…](https://stellar.expert/explorer/testnet/tx/ba1196c3491501a82c438e13ea4fd88fd16e22d4330e36241c64a46c882a451a) |

`unverified/` is the Registry's open namespace. The root namespace needs approval from the Registry's managers. The prefix is part of the name: use `unverified/lihim-treasury` wherever the Registry asks for one.

The treasury above has three test members, M = 2, a cancel quorum of 2 and a cap of 100 test XLM per day. Nobody else can vote in it. To try the contract, create your own with the [CLI](../../packages/treasury/README.md).

## Check it yourself

The script builds the contract, then checks that the local build, the Registry entry and the wasm running on Testnet all have the same hash. As both names now exist, it sends nothing:

```sh
git checkout lihim-treasury-v0.1.0
cargo install --locked stellar-registry-cli --version 0.3.3
SOURCE=<any Stellar CLI identity> ./contracts/lihim-treasury/scripts/release-testnet.sh
```

Build with **Rust 1.96.0 and Stellar CLI 27.0.0**. The wasm records the versions that built it, so any others give a different hash for the same source.

The contract's source has not changed since Deliverable 3: the [Week 3 treasury](WEEK3-CHECK.md) runs the same wasm.

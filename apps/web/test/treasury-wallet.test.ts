import { Account, Contract, Keypair, Networks, SorobanDataBuilder, TransactionBuilder } from "@stellar/stellar-sdk";
import { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { describe, expect, it } from "vitest";
import { treasuryCopy } from "@/lib/treasury/copy";
import { WalletChangedError, errorMessage } from "@/lib/treasury/errors";
import { signFor, type Varial } from "@/lib/treasury/wallet";

const member = Keypair.random();
const other = Keypair.random().publicKey();
const shown = member.publicKey();

const unsigned = new TransactionBuilder(new Account(shown, "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
  .addOperation(new Contract("CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4").call("balance"))
  .setTimeout(60)
  .build();

/** A wallet on Testnet with the shown account, except for what a test changes. */
function wallet({ address = shown, passphrase = Networks.TESTNET as string, installed = true, sign = {} } = {}) {
  let asked = 0;
  const varial = {
    isConnected: async () => ({ isConnected: installed }),
    getAddress: async () => ({ address }),
    getNetworkDetails: async () => ({ network: "", networkUrl: "", networkPassphrase: passphrase }),
    signTransaction: async (xdr: string) => {
      asked++;
      const tx = TransactionBuilder.fromXdr(xdr, Networks.TESTNET);
      tx.sign(member);
      return { signedTxXdr: tx.toXdr(), signerAddress: shown, ...sign };
    },
  } as unknown as Varial;
  return { varial, asked: () => asked };
}

describe("signFor", () => {
  it("signs when the wallet still has the account and the network that the app shows", async () => {
    const { signedTxXdr, signerAddress } = await signFor(wallet().varial, shown, unsigned.toXdr());
    expect(signerAddress).toBe(shown);
    expect(TransactionBuilder.fromXdr(signedTxXdr, Networks.TESTNET).signatures).toHaveLength(1);
  });

  it.each([
    ["another account", { address: other }],
    ["another network", { passphrase: Networks.PUBLIC as string }],
    ["no access any more", { address: "" }],
    ["no extension any more", { address: "", installed: false }],
  ])("does not ask for a signature: %s", async (_, changed) => {
    const { varial, asked } = wallet(changed);
    await expect(signFor(varial, shown, unsigned.toXdr())).rejects.toBeInstanceOf(WalletChangedError);
    expect(asked()).toBe(0);
  });

  it("refuses a signature from an account that was chosen while the wallet asked", async () => {
    const { varial } = wallet({ sign: { signerAddress: other } });
    await expect(signFor(varial, shown, unsigned.toXdr())).rejects.toBeInstanceOf(WalletChangedError);
  });

  // The codes are the ones that Varial answers with: -4 declined, -1 locked or internal.
  it.each([
    [-4, treasuryCopy.errors.declined],
    [-1, treasuryCopy.errors.wallet],
  ])("explains the wallet's error %d after it goes through the Stellar SDK", async (code, message) => {
    const { varial } = wallet({ sign: { signedTxXdr: "", signerAddress: "", error: { code, message: "x" } } });
    // Only a simulated call can be signed, and a simulation needs the network, so start from its stored result.
    const tx = new (AssembledTransaction as unknown as new (options: object) => AssembledTransaction<unknown>)({
      contractId: "CBUGS6X7F2XR7KFQJA4RZS5DT234PC6P6BTQUB4KP6VDIW56FY4D2FQ4",
      method: "balance",
      networkPassphrase: Networks.TESTNET,
      rpcUrl: "https://localhost",
      publicKey: shown,
    });
    Object.assign(tx, {
      built: unsigned,
      simulationResult: { auth: [] },
      simulationTransactionData: new SorobanDataBuilder().build(),
    });
    const error = await tx.sign({ force: true, signTransaction: (xdr) => signFor(varial, shown, xdr) }).catch((e: unknown) => e);
    expect(errorMessage(error)).toBe(message);
  });
});

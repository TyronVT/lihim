import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

const DECLINED = { apiError: { code: -4, message: "The user rejected this request." } };

/**
 * Stands in for the Varial extension: answers the window messages that @stellar/varial-sdk 7
 * sends, and signs here in Node, so the secret never reaches the page. Like Varial, it gives a
 * site access per account and per network. Call it before `page.goto`.
 *
 * @param {import("playwright").Page} page
 * @param {{ secret: string, network?: "TESTNET" | "PUBLIC" }} options
 */
export async function installFakeWallet(page, { secret, network = "TESTNET" }) {
  let keypair = Keypair.fromSecret(secret);
  let decline = false;
  const allowed = new Set();
  const access = () => `${keypair.publicKey()} ${network}`;
  const declined = () => {
    const now = decline;
    decline = false;
    return now;
  };

  const answers = {
    REQUEST_CONNECTION_STATUS: () => ({ isConnected: true }),
    REQUEST_ALLOWED_STATUS: () => ({ isAllowed: allowed.has(access()) }),
    REQUEST_PUBLIC_KEY: () => ({ publicKey: allowed.has(access()) ? keypair.publicKey() : "" }),
    REQUEST_NETWORK_DETAILS: () => ({ networkDetails: { network, networkUrl: "", networkPassphrase: Networks[network] } }),
    REQUEST_ACCESS: () => {
      if (!allowed.has(access())) {
        if (declined()) return DECLINED;
        allowed.add(access());
      }
      return { publicKey: keypair.publicKey() };
    },
    SUBMIT_TRANSACTION: ({ transactionXdr, networkPassphrase }) => {
      if (declined()) return DECLINED;
      const tx = TransactionBuilder.fromXdr(transactionXdr, networkPassphrase);
      tx.sign(keypair);
      return { signedTransaction: tx.toXdr(), signerAddress: keypair.publicKey() };
    },
    DISCONNECT: () => {
      allowed.delete(access());
      return {};
    },
  };

  await page.exposeFunction("__fakeWallet", (message) => answers[message.type](message));
  await page.addInitScript(() => {
    window.addEventListener("message", async ({ source, data }) => {
      if (source !== window || data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const answer = await window.__fakeWallet(data);
      // "messagedId" is how the SDK spells it.
      window.postMessage({ source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: data.messageId, ...answer }, location.origin);
    });
  });

  return {
    /** The user chooses another account in the wallet. */
    setAccount: (next) => void (keypair = Keypair.fromSecret(next)),
    /** The user chooses another network in the wallet: "TESTNET" or "PUBLIC". */
    setNetwork: (next) => void (network = next),
    /** The user declines the next request for access or for a signature. */
    declineNext: () => void (decline = true),
  };
}

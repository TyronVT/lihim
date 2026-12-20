"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SignTransaction } from "@stellar/stellar-sdk/contract";
import { notify } from "@/components";
import { NETWORK, addressExists, server, type Signer } from "./client";
import { treasuryCopy } from "./copy";
import { WalletChangedError } from "./errors";

export type WalletStatus =
  /** Looking for the wallet after the page loads. */
  | "loading"
  /** No supported wallet in this browser: the treasury is view-only. */
  | "missing"
  | "disconnected"
  /** The wallet is not on Testnet. Nothing can be signed. */
  | "wrong-network"
  | "connected";

export interface Wallet {
  status: WalletStatus;
  /**
   * The connected account. Never sent to a Lihim server or linked to a Lihim user. On the wrong
   * network it can be null, because Varial gives each site access per account and per network.
   */
  address: string | null;
  /** Set only when `status` is "connected". */
  signer: Signer | null;
  /** Asks the wallet for access. Never rejects: it tells the user what went wrong. */
  connect: () => Promise<void>;
  disconnect: () => void;
  /** Adds test XLM to the connected account. Rejects if that fails. */
  fund: () => Promise<void>;
  /** Goes up after each `fund`, so that a screen can read the account again. */
  funded: number;
}

/** The part of the Varial SDK that this file uses. */
export type Varial = Pick<
  typeof import("@stellar/varial-sdk"),
  "isConnected" | "requestAccess" | "getAddress" | "getNetworkDetails" | "signTransaction" | "disconnect"
>;

const loadVarial = (): Promise<Varial> => import("@stellar/varial-sdk");

const POLL_MS = 3_000;
const EARLY_MS = 700;

/** Says only that this browser connected before. The address is not stored. */
const REMEMBER_KEY = "lihim:treasury-wallet:v1";

function remember(connected: boolean): void {
  try {
    if (connected) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Storage blocked: the user connects again after each page load.
  }
}

function remembered(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== null;
  } catch {
    return false;
  }
}

type WalletState = Pick<Wallet, "status" | "address">;

/** What the wallet says now, without a prompt. */
async function readWallet(varial: Varial): Promise<WalletState> {
  const { address } = await varial.getAddress();
  // Only these two calls time out if the extension is gone, so ask them before the network.
  if (!address && !(await varial.isConnected()).isConnected) return { status: "missing", address: null };
  const { networkPassphrase } = await varial.getNetworkDetails();
  if (networkPassphrase !== NETWORK.networkPassphrase) return { status: "wrong-network", address: address || null };
  return address ? { status: "connected", address } : { status: "disconnected", address: null };
}

/** Signs for `address` only. Rejects if the wallet now has another account or network than the app shows. */
export async function signFor(varial: Varial, address: string, xdr: string): ReturnType<SignTransaction> {
  const now = await readWallet(varial);
  if (now.status !== "connected" || now.address !== address) throw new WalletChangedError();
  const result = await varial.signTransaction(xdr, { networkPassphrase: NETWORK.networkPassphrase, address });
  // The user can change the account while the wallet asks for the signature.
  if (!result.error && result.signerAddress !== address) throw new WalletChangedError();
  return result;
}

const WalletContext = createContext<Wallet | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [{ status, address }, setState] = useState<WalletState>({ status: "loading", address: null });
  /** The user chose to connect, so the app follows the wallet. False also stops late answers and old signers. */
  const following = useRef(false);

  const refresh = useCallback(async () => {
    const next = await readWallet(await loadVarial());
    if (!following.current) return;
    setState((shown) => (shown.status === next.status && shown.address === next.address ? shown : next));
  }, []);

  useEffect(() => {
    const start = async () => {
      const varial = await loadVarial();
      // The SDK waits 2 s for an extension that is not there. A slow one still replaces this answer.
      const early = setTimeout(() => setState((now) => (now.status === "loading" ? { status: "missing", address: null } : now)), EARLY_MS);
      const { isConnected } = await varial.isConnected();
      clearTimeout(early);
      if (isConnected && remembered()) {
        following.current = true;
        await refresh();
      } else {
        setState({ status: isConnected ? "disconnected" : "missing", address: null });
      }
    };
    start().catch(() => setState({ status: "disconnected", address: null }));
    const polling = setInterval(() => {
      if (following.current) refresh().catch(() => {}); // the next poll tries again
    }, POLL_MS);
    return () => {
      following.current = false;
      clearInterval(polling);
    };
  }, [refresh]);

  const connect = useCallback(async () => {
    const messages = treasuryCopy.wallet;
    try {
      const varial = await loadVarial();
      const now = await readWallet(varial);
      if (now.status === "missing") {
        setState(now);
        notify.error(messages.missingTitle);
        return;
      }
      // On another network, access would be for that network only, so the user switches first.
      if (now.status !== "wrong-network") {
        const access = await varial.requestAccess();
        if (access.error || !access.address) {
          setState(now);
          notify.error(access.error?.code === -4 ? messages.connectDeclined : messages.connectFailed);
          return;
        }
        remember(true);
      }
      following.current = true;
      await refresh();
      if (now.status !== "wrong-network") notify.success(messages.connected);
    } catch {
      notify.error(messages.connectFailed);
    }
  }, [refresh]);

  const disconnect = useCallback(() => {
    following.current = false;
    remember(false);
    setState({ status: "disconnected", address: null });
    // Also takes the site off the wallet's list. If that fails, the app still forgets the wallet.
    loadVarial().then((varial) => varial.disconnect()).catch(() => {});
  }, []);

  const [funded, setFunded] = useState(0);
  const fund = useCallback(async () => {
    if (!address) return;
    try {
      await server.fundAddress(address);
    } catch (error) {
      // The faucet also refuses an account that got its XLM in another way.
      if (!(await addressExists(address))) throw error;
    }
    setFunded((count) => count + 1);
  }, [address]);

  const wallet = useMemo<Wallet>(() => {
    const signTransaction: SignTransaction = async (xdr) => {
      if (!following.current) throw new WalletChangedError();
      return signFor(await loadVarial(), address!, xdr);
    };
    const signer = status === "connected" && address ? { address, signTransaction } : null;
    return { status, address, signer, connect, disconnect, fund, funded };
  }, [status, address, connect, disconnect, fund, funded]);

  return <WalletContext.Provider value={wallet}>{children}</WalletContext.Provider>;
}

export function useWallet(): Wallet {
  const wallet = useContext(WalletContext);
  if (!wallet) throw new Error("useWallet needs a WalletProvider");
  return wallet;
}

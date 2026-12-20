"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Signer } from "./client";

export type WalletStatus =
  /** Looking for the wallet after the page loads. */
  | "loading"
  /** No supported wallet in this browser: the treasury is view-only. */
  | "missing"
  | "disconnected"
  /** Connected, but the wallet is not on Testnet. Nothing can be signed. */
  | "wrong-network"
  | "connected";

export interface Wallet {
  status: WalletStatus;
  /** The connected account, also on the wrong network. Never sent to a Lihim server or linked to a Lihim user. */
  address: string | null;
  /** Set only when `status` is "connected". */
  signer: Signer | null;
  connect: () => Promise<void>;
  disconnect: () => void;
}

const WalletContext = createContext<Wallet | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallet = useMemo<Wallet>(
    () => ({ status: "missing", address: null, signer: null, connect: async () => {}, disconnect: () => {} }),
    [],
  );
  return <WalletContext.Provider value={wallet}>{children}</WalletContext.Provider>;
}

export function useWallet(): Wallet {
  const wallet = useContext(WalletContext);
  if (!wallet) throw new Error("useWallet needs a WalletProvider");
  return wallet;
}

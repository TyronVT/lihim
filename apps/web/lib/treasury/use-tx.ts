"use client";

import { useCallback, useRef, useState } from "react";
import type { Signer } from "./client";
import { explainError, type Explained } from "./errors";
import { useWallet } from "./wallet";

export type TxState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "done"; hash: string }
  | ({ status: "failed"; error: unknown } & Explained);

export interface Tx {
  state: TxState;
  /**
   * Sends one transaction with the connected wallet. Resolves to its result, or to undefined if
   * it failed (see `state`) or if one is already being sent, so a double click sends once.
   */
  run: <T extends { hash: string }>(send: (signer: Signer) => Promise<T>) => Promise<T | undefined>;
  reset: () => void;
}

/** @example const tx = useTx(); await tx.run(async (s) => send(await openTreasury(id, s).deposit({ from: s.address, amount }))) */
export function useTx(): Tx {
  const { signer } = useWallet();
  const [state, setState] = useState<TxState>({ status: "idle" });
  const busy = useRef(false);

  const run = useCallback<Tx["run"]>(
    async (send) => {
      if (busy.current || !signer) return undefined;
      busy.current = true;
      setState({ status: "pending" });
      let signed = false;
      try {
        const result = await send({
          address: signer.address,
          signTransaction: async (xdr, options) => {
            const signature = await signer.signTransaction(xdr, options);
            signed = !signature.error;
            return signature;
          },
        });
        setState({ status: "done", hash: result.hash });
        return result;
      } catch (error) {
        setState({ status: "failed", error, ...explainError(error, { signed }) });
        return undefined;
      } finally {
        busy.current = false;
      }
    },
    [signer],
  );

  const reset = useCallback(() => {
    if (!busy.current) setState({ status: "idle" });
  }, []);

  return { state, run, reset };
}

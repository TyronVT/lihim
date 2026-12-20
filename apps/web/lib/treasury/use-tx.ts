"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Signer } from "./client";
import { treasuryCopy } from "./copy";
import { explainError, type Explained } from "./errors";
import { outcomeOf, pendingOf, rememberPending, rememberedPending, type PendingTx } from "./pending";
import { useWallet } from "./wallet";

export type TxState =
  | { status: "idle" }
  | { status: "pending" }
  /** It was signed and its result is not known. The app asks the network until it is. */
  | { status: "checking"; hash: string }
  | { status: "done"; hash: string }
  | ({ status: "failed"; error: unknown } & Explained);

export interface Tx {
  state: TxState;
  /** It is being sent, or its result is not known. Do not offer to send it again. */
  busy: boolean;
  /**
   * Sends one transaction with the connected wallet. Resolves to its result, or to undefined if
   * it failed or has no clear result (see `state`), or if one is already being sent, so a double
   * click sends once.
   */
  run: <T extends { hash: string }>(send: (signer: Signer) => Promise<T>) => Promise<T | undefined>;
  /** Forgets a failure. */
  reset: () => void;
}

const ASK_AGAIN_MS = 3_000;

/**
 * `name` says which action this is: two actions that can run at the same time need two names. With
 * it, a transaction of this tab that has no result yet is found again after a reload. `onLate` gets
 * what the contract returned when the result came later than `run`.
 *
 * @example const tx = useTx(`deposit:${id}`); await tx.run(async (s) => send(await openTreasury(id, s).deposit({ from: s.address, amount })))
 */
export function useTx(name: string, onLate?: (returned: unknown) => void): Tx {
  const { signer } = useWallet();
  const [state, setState] = useState<TxState>({ status: "idle" });
  const running = useRef(false);
  const mounted = useRef(false);
  const late = useRef(onLate);
  useEffect(() => {
    late.current = onLate;
  });

  const check = useCallback(
    async (pending: PendingTx) => {
      running.current = true;
      setState({ status: "checking", hash: pending.hash });
      let outcome = null;
      while (mounted.current && !outcome) {
        outcome = await outcomeOf(pending).catch(() => null);
        if (!outcome) await new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_MS));
      }
      running.current = false;
      if (!outcome || !mounted.current) return; // the next visit asks again
      rememberPending(name, null);
      const { errors } = treasuryCopy;
      const failed = (explained: Explained) => setState({ status: "failed", error: null, ...explained });
      switch (outcome.status) {
        case "done":
          setState({ status: "done", hash: pending.hash });
          return late.current?.(outcome.returned);
        case "refused":
          return failed({ message: errors.failedOnChain, uncertain: false, failedOnChain: true });
        case "never":
          return failed({ message: errors.notAccepted, uncertain: false });
        case "unknown":
          return failed({ message: errors.uncertain, uncertain: true });
      }
    },
    [name],
  );

  useEffect(() => {
    mounted.current = true;
    const pending = rememberedPending(name);
    if (pending && !running.current) void check(pending);
    return () => {
      mounted.current = false;
    };
  }, [name, check]);

  const run = useCallback<Tx["run"]>(
    async (send) => {
      if (running.current || !signer) return undefined;
      running.current = true;
      setState({ status: "pending" });
      let signed = false;
      let pending: PendingTx | null = null;
      try {
        const result = await send({
          address: signer.address,
          signTransaction: async (xdr, options) => {
            const signature = await signer.signTransaction(xdr, options);
            signed = !signature.error;
            if (signed) {
              pending = pendingOf(signature.signedTxXdr);
              rememberPending(name, pending); // before it is sent, for a reload while it is on its way
            }
            return signature;
          },
        });
        running.current = false;
        rememberPending(name, null);
        setState({ status: "done", hash: result.hash });
        return result;
      } catch (error) {
        const explained = explainError(error, { signed });
        running.current = false;
        if (explained.uncertain && pending) void check(pending);
        else {
          rememberPending(name, null);
          setState({ status: "failed", error, ...explained });
        }
        return undefined;
      }
    },
    [signer, name, check],
  );

  const reset = useCallback(() => setState((now) => (now.status === "failed" ? { status: "idle" } : now)), []);

  return { state, busy: state.status === "pending" || state.status === "checking", run, reset };
}

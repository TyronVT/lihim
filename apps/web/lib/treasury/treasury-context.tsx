"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@/lib/data/hooks";
import { loadTreasury, type LoadedTreasury } from "./client";

export interface TreasuryContextValue extends LoadedTreasury {
  contractId: string;
  /** Read the contract again. Call it after each transaction; the old data stays on screen meanwhile. */
  reload: () => void;
}

const TreasuryContext = createContext<TreasuryContextValue | null>(null);

/** Loads one treasury for all its pages. Its children render only when the data is there. */
export function TreasuryProvider({
  contractId,
  loading,
  failed,
  children,
}: {
  contractId: string;
  loading: ReactNode;
  failed: (error: unknown, reload: () => void) => ReactNode;
  children: ReactNode;
}) {
  const query = useQuery(() => loadTreasury(contractId), [contractId]);
  if (query.status === "loading") return loading;
  if (query.status === "error") return failed(query.error, query.reload);
  return (
    <TreasuryContext.Provider value={{ contractId, ...query.data, reload: query.reload }}>{children}</TreasuryContext.Provider>
  );
}

export function useTreasury(): TreasuryContextValue {
  const value = useContext(TreasuryContext);
  if (!value) throw new Error("useTreasury needs a TreasuryProvider");
  return value;
}

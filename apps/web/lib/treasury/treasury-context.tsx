"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@/lib/data/hooks";
import { loadTreasury, type LoadedTreasury } from "./client";

export interface TreasuryContextValue extends LoadedTreasury {
  contractId: string;
  /** When the first read ended (`performance.now()`). */
  openedAt: number;
  /** The last `reload` failed, so this is what the read before it found. */
  stale: boolean;
  /** A `reload` is in progress. */
  reading: boolean;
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
  const last = useRef<(LoadedTreasury & { openedAt: number }) | null>(null);
  const [reading, setReading] = useState(false);
  const query = useQuery(async () => {
    try {
      const loaded = await loadTreasury(contractId);
      last.current = { ...loaded, openedAt: last.current?.openedAt ?? performance.now() };
      return { ...last.current, stale: false };
    } catch (error) {
      // A failed reload must not take the page down, with the message of the transaction before it.
      if (last.current?.status.contractId === contractId) return { ...last.current, stale: true };
      throw error;
    } finally {
      setReading(false);
    }
  }, [contractId]);
  const { reload: readAgain } = query;
  const reload = useCallback(() => {
    setReading(true);
    readAgain();
  }, [readAgain]);
  if (query.status === "loading") return loading;
  if (query.status === "error") return failed(query.error, reload);
  return (
    <TreasuryContext.Provider value={{ contractId, ...query.data, reading, reload }}>{children}</TreasuryContext.Provider>
  );
}

export function useTreasury(): TreasuryContextValue {
  const value = useContext(TreasuryContext);
  if (!value) throw new Error("useTreasury needs a TreasuryProvider");
  return value;
}

import { useRef, type DependencyList } from "react";
import { useQuery } from "@/lib/data/hooks";

/** `useQuery`, but a reload that fails keeps the last answer: then there is `data` and also `error`. */
export function useKeptQuery<T>(load: () => Promise<T>, deps: DependencyList) {
  const last = useRef<{ value: T }>(undefined);
  const { data, error, ...query } = useQuery(async () => {
    try {
      last.current = { value: await load() };
      return { ...last.current, error: undefined };
    } catch (error) {
      if (!last.current) throw error;
      return { ...last.current, error };
    }
  }, deps);
  return { ...query, data: data?.value, error: data?.error ?? error };
}

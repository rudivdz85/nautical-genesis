import { useCallback, useEffect, useState } from "react";
import { get, message } from "./api";

/** Load `path` from the engine. `reload` fetches it again and keeps the old data on screen meanwhile. */
export function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(
    () => get<T>(path).then((d) => { setData(d); setError(null); }, (e) => setError(message(e))),
    [path],
  );
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, reload };
}

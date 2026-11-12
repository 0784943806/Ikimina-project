import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

export function useApi(fetcher, deps = [], { enabled = true, errorToast = false } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current();
      setData(result);
      return result;
    } catch (err) {
      setError(err);
      if (errorToast) toast.error(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [errorToast]);

  useEffect(() => {
    if (enabled) load();
    else setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);

  return { data, setData, loading, error, reload: load };
}

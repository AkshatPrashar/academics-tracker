import { useQuery, useQueryClient } from '@tanstack/react-query';
import { get } from './api.js';

/** GET a path with react-query. The path is the cache key. */
export function useGet(path, options = {}) {
  return useQuery({ queryKey: [path], queryFn: () => get(path), ...options });
}

/** Invalidate every cached query whose path starts with one of the prefixes. */
export function useInvalidate() {
  const qc = useQueryClient();
  return (...prefixes) => prefixes.forEach((p) => qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith(p) }));
}

import useSWR, { SWRConfiguration, SWRResponse } from "swr";

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: { message: "Request failed" } }));
    throw new Error(error.error?.message || `HTTP ${res.status}`);
  }
  // Handle CSV export (non-JSON)
  const contentType = res.headers.get("content-type");
  if (contentType?.includes("text/csv")) return res.text();
  return res.json();
};

export function useApi<T = any>(
  url: string | null,
  options?: SWRConfiguration
): SWRResponse<T> & { isLoading: boolean } {
  const swr = useSWR<T>(url, fetcher, {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
    dedupingInterval: 2000, // Dedupe identical requests within 2s
    errorRetryCount: 2,
    ...options,
  });

  return {
    ...swr,
    isLoading: swr.isValidating && !swr.data && !swr.error,
  };
}

// Mutate helper for optimistic updates
export { mutate } from "swr";

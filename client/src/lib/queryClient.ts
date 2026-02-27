import { QueryClient, QueryFunction } from "@tanstack/react-query";

function getToken(): string | null {
  return localStorage.getItem('wizfood_token');
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem('wizfood_token');
      window.location.href = '/auth';
      return;
    }
    let text = '';
    let errorCode = '';
    try {
      const body = await res.text();
      const trimmed = body.trimStart();
      if (trimmed.startsWith('<') || trimmed.startsWith('<!DOCTYPE')) {
        text = 'Error de conexión. Intenta de nuevo.';
      } else {
        try {
          const json = JSON.parse(body);
          text = json.message || body;
          errorCode = json.errorCode || '';
        } catch {
          text = body.length > 200 ? 'Error de conexión. Intenta de nuevo.' : body;
        }
      }
    } catch {
      text = res.statusText;
    }
    if (res.status === 403 && errorCode === 'UNVERIFIED_EXPIRED') {
      window.dispatchEvent(new Event('access-expired'));
    }
    const err = new Error(text || res.statusText);
    (err as any).status = res.status;
    (err as any).errorCode = errorCode;
    throw err;
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (data) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(queryKey.join("/") as string, { headers });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});

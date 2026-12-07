export class BffApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail: string;

  constructor(status: number, detail: string, code?: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

export async function bffFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api/bff/${path.replace(/^\/+/, '')}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `خطای سرور (${res.status})`;
    let code: string | undefined;
    try {
      const problem = (await res.json()) as { detail?: string; code?: string };
      if (problem.detail) detail = problem.detail;
      if (problem.code) code = problem.code;
    } catch {
      // ignore non-json body
    }
    throw new BffApiError(res.status, detail, code);
  }

  return (await res.json()) as T;
}

export async function bffUploadForm<T>(path: string, formData: FormData): Promise<T> {
  return bffFetch<T>(path, {
    method: 'POST',
    body: formData,
  });
}

export function buildBffCsvUrl(path: string, params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  qs.set('export', 'csv');
  return `/api/bff/${path.replace(/^\/+/, '')}?${qs.toString()}`;
}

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

async function rawBffFetch<T>(
  prefixPath: '/api/bff' | '/api/merchant-bff',
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${prefixPath}/${path.replace(/^\/+/, '')}`, {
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

export async function bffFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawBffFetch<T>('/api/bff', path, init);
}

export async function merchantBffFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawBffFetch<T>('/api/merchant-bff', path, init);
}

export interface UploadProgressInfo {
  loaded: number;
  total: number;
  percent: number;
  stage: 'uploading' | 'processing';
}

export interface UploadOptions {
  onProgress?: (info: UploadProgressInfo) => void;
  signal?: AbortSignal;
}

function rawBffUpload<T>(
  prefixPath: '/api/bff' | '/api/merchant-bff',
  path: string,
  formData: FormData,
  options?: UploadOptions,
): Promise<T> {
  if (!options?.onProgress && !options?.signal) {
    return rawBffFetch<T>(prefixPath, path, { method: 'POST', body: formData });
  }

  let estimatedTotal = 0;
  for (const [, value] of formData.entries()) {
    if (typeof File !== 'undefined' && value instanceof File) {
      estimatedTotal += value.size;
    }
  }

  return new Promise<T>((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new BffApiError(0, 'بارگذاری توسط کاربر لغو شد'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${prefixPath}/${path.replace(/^\/+/, '')}`, true);
    xhr.withCredentials = true;

    const cleanup = () => {
      options.signal?.removeEventListener('abort', handleAbort);
    };

    const handleAbort = () => {
      xhr.abort();
    };
    options.signal?.addEventListener('abort', handleAbort);

    xhr.upload.onprogress = (evt) => {
      const total = evt.lengthComputable && evt.total > 0 ? evt.total : estimatedTotal;
      if (total <= 0) return;
      const percent = Math.max(0, Math.min(100, Math.round((evt.loaded / total) * 100)));
      options.onProgress?.({
        loaded: evt.loaded,
        total,
        percent,
        stage: percent >= 100 ? 'processing' : 'uploading',
      });
    };

    xhr.upload.onload = () => {
      const total = estimatedTotal > 0 ? estimatedTotal : 1;
      options.onProgress?.({
        loaded: total,
        total,
        percent: 100,
        stage: 'processing',
      });
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new BffApiError(xhr.status, 'پاسخ نامعتبر از سرور دریافت شد'));
        }
        return;
      }

      let detail = `خطای سرور (${xhr.status})`;
      let code: string | undefined;
      try {
        const problem = JSON.parse(xhr.responseText) as { detail?: string; code?: string };
        if (problem.detail) detail = problem.detail;
        if (problem.code) code = problem.code;
      } catch {
        // ignore non-json body
      }
      reject(new BffApiError(xhr.status, detail, code));
    };

    xhr.onerror = () => {
      cleanup();
      reject(new BffApiError(0, 'خطا در برقراری ارتباط هنگام بارگذاری فایل'));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new BffApiError(0, 'بارگذاری فایل لغو شد'));
    };

    xhr.send(formData);
  });
}

export async function bffUploadForm<T>(
  path: string,
  formData: FormData,
  options?: UploadOptions,
): Promise<T> {
  return rawBffUpload<T>('/api/bff', path, formData, options);
}

export async function merchantUploadForm<T>(
  path: string,
  formData: FormData,
  options?: UploadOptions,
): Promise<T> {
  return rawBffUpload<T>('/api/merchant-bff', path, formData, options);
}

function buildCsvWithPrefix(
  prefix: '/api/bff' | '/api/merchant-bff',
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  qs.set('export', 'csv');
  return `${prefix}/${path.replace(/^\/+/, '')}?${qs.toString()}`;
}

export function buildBffCsvUrl(
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  return buildCsvWithPrefix('/api/bff', path, params);
}

export function buildMerchantCsvUrl(
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  return buildCsvWithPrefix('/api/merchant-bff', path, params);
}

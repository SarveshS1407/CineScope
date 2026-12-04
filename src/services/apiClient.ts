import { Capacitor } from '@capacitor/core';

export class ApiResponseError extends Error {
  readonly status: number;
  readonly contentType: string;
  readonly endpoint: string;
  readonly isHtmlFallback: boolean;
  readonly isTimeout: boolean;
  readonly diagnostic: string;

  constructor(params: {
    userMessage: string;
    status: number;
    contentType: string;
    endpoint: string;
    isHtmlFallback?: boolean;
    isTimeout?: boolean;
    diagnostic?: string;
  }) {
    super(params.userMessage);
    this.name = 'ApiResponseError';
    this.status = params.status;
    this.contentType = params.contentType;
    this.endpoint = params.endpoint;
    this.isHtmlFallback = Boolean(params.isHtmlFallback);
    this.isTimeout = Boolean(params.isTimeout);
    this.diagnostic = params.diagnostic ?? params.userMessage;
  }
}

export function resolveApiUrl(endpoint: string): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (Capacitor.isNativePlatform()) {
    if (!configuredBase) {
      throw new ApiResponseError({
        userMessage: 'CineScope needs its secure API server address configured before live listings can load.',
        status: 0,
        contentType: '',
        endpoint,
        diagnostic: 'VITE_API_BASE_URL is required for native builds.',
      });
    }

    let base: URL;
    try {
      base = new URL(configuredBase);
    } catch {
      throw new ApiResponseError({
        userMessage: 'CineScope could not read its API server address. Please update the app configuration.',
        status: 0,
        contentType: '',
        endpoint,
        diagnostic: 'VITE_API_BASE_URL must be an absolute HTTPS origin.',
      });
    }
    if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/') {
      throw new ApiResponseError({
        userMessage: 'CineScope requires a secure API server address before it can connect.',
        status: 0,
        contentType: '',
        endpoint,
        diagnostic: 'VITE_API_BASE_URL must be a credential-free HTTPS origin without a path.',
      });
    }
    return new URL(endpoint, base).toString();
  }

  return configuredBase ? new URL(endpoint, configuredBase).toString() : endpoint;
}

function isDevMode(): boolean {
  try {
    return Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

function looksLikeHtmlDocument(body: string): boolean {
  const sample = body.trimStart().slice(0, 120).toLowerCase();
  return (
    sample.startsWith('<!doctype') ||
    sample.startsWith('<html') ||
    sample.startsWith('<head') ||
    sample.startsWith('<body') ||
    sample.startsWith('<title')
  );
}

function isJsonContentType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  return lower.includes('application/json') || lower.includes('+json');
}

function logDevDiagnostic(detail: Record<string, unknown>): void {
  if (isDevMode()) {
    console.warn('[CineScope API]', detail);
  }
}

/**
 * Validates HTTP status, Content-Type, and JSON body before parsing.
 * Safely prevents raw SyntaxError ("Unexpected token '<', <!doctype ...") from
 * surfacing when an HTML error page or SPA fallback is accidentally returned.
 */
export async function parseJsonApiResponse<T>(
  response: Response,
  options: {
    endpoint: string;
    fallbackErrorMessage?: string;
    allowErrorPayload?: boolean;
  },
): Promise<T> {
  const {
    endpoint,
    fallbackErrorMessage = 'Unable to load cinema data right now. Please retry.',
    allowErrorPayload = false,
  } = options;

  const status = response.status;
  const contentType = response.headers.get('content-type') ?? '';

  let rawBody = '';
  try {
    rawBody = await response.text();
  } catch (err) {
    const diag = `Failed to read response body from ${endpoint}: ${err instanceof Error ? err.message : String(err)}`;
    logDevDiagnostic({ endpoint, status, contentType, diag });
    throw new ApiResponseError({
      userMessage: fallbackErrorMessage,
      status,
      contentType,
      endpoint,
      diagnostic: diag,
    });
  }

  const trimmed = rawBody.trim();

  // 1. Detect unexpected HTML response (e.g., SPA fallback, proxy error page, redirect to HTML)
  const htmlDetected =
    contentType.toLowerCase().includes('text/html') || looksLikeHtmlDocument(trimmed);

  if (htmlDetected) {
    const diag = `Received HTML instead of JSON from ${endpoint} (HTTP ${status}, Content-Type: ${contentType || 'none'}).`;
    logDevDiagnostic({
      endpoint,
      status,
      contentType,
      redirected: response.redirected,
      responseUrl: response.url,
      bodyPreview: trimmed.slice(0, 120),
    });
    throw new ApiResponseError({
      userMessage:
        'The cinema data service returned an unexpected page instead of screening data. Please retry in a moment.',
      status,
      contentType,
      endpoint,
      isHtmlFallback: true,
      diagnostic: diag,
    });
  }

  // 2. Empty response guard
  if (!trimmed) {
    const diag = `Received empty response body from ${endpoint} (HTTP ${status}).`;
    logDevDiagnostic({ endpoint, status, contentType, diag });
    throw new ApiResponseError({
      userMessage: fallbackErrorMessage,
      status,
      contentType,
      endpoint,
      diagnostic: diag,
    });
  }

  // 3. Enforce JSON Content-Type unless body starts with valid JSON object/array
  const looksLikeJsonStructure = trimmed.startsWith('{') || trimmed.startsWith('[');
  if (!isJsonContentType(contentType) && !looksLikeJsonStructure) {
    const diag = `Unexpected non-JSON Content-Type (${contentType || 'missing'}) from ${endpoint} (HTTP ${status}).`;
    logDevDiagnostic({
      endpoint,
      status,
      contentType,
      bodyPreview: trimmed.slice(0, 120),
    });
    throw new ApiResponseError({
      userMessage: fallbackErrorMessage,
      status,
      contentType,
      endpoint,
      diagnostic: diag,
    });
  }

  // 4. Safe JSON.parse
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const diag = `Malformed JSON from ${endpoint} (HTTP ${status}): ${err instanceof Error ? err.message : String(err)}`;
    logDevDiagnostic({
      endpoint,
      status,
      contentType,
      bodyPreview: trimmed.slice(0, 120),
    });
    throw new ApiResponseError({
      userMessage: fallbackErrorMessage,
      status,
      contentType,
      endpoint,
      diagnostic: diag,
    });
  }

  // 5. HTTP error status handling
  if (!response.ok && !allowErrorPayload) {
    const serverMessage =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : fallbackErrorMessage;

    logDevDiagnostic({ endpoint, status, contentType, serverMessage });
    throw new ApiResponseError({
      userMessage: serverMessage,
      status,
      contentType,
      endpoint,
      diagnostic: `HTTP ${status} from ${endpoint}: ${serverMessage}`,
    });
  }

  return parsed as T;
}

export async function fetchJsonApi<T>(
  url: string,
  options?: {
    init?: RequestInit;
    fallbackErrorMessage?: string;
    allowErrorPayload?: boolean;
    timeoutMs?: number;
  },
): Promise<T> {
  const requestUrl = resolveApiUrl(url);
  const headers = new Headers(options?.init?.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const timeoutMs = options?.timeoutMs ?? 20_000;
  const controller = new AbortController();
  let timedOut = false;

  const externalSignal = options?.init?.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      credentials: 'include',
      ...options?.init,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    const diag = timedOut
      ? `Request to ${url} timed out after ${timeoutMs}ms.`
      : `Network error requesting ${requestUrl}: ${err instanceof Error ? err.message : String(err)}`;
    logDevDiagnostic({ endpoint: requestUrl, timedOut, diag });
    throw new ApiResponseError({
      userMessage:
        options?.fallbackErrorMessage ??
        (timedOut
          ? 'The seat inventory request timed out. Please try again.'
          : 'Unable to reach the CineScope server. Check your connection and retry.'),
      status: timedOut ? 408 : 0,
      contentType: '',
      endpoint: requestUrl,
      isTimeout: timedOut,
      diagnostic: diag,
    });
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  return parseJsonApiResponse<T>(response, {
    endpoint: requestUrl,
    fallbackErrorMessage: options?.fallbackErrorMessage,
    allowErrorPayload: options?.allowErrorPayload,
  });
}

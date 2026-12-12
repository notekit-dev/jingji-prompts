/** Shared same-origin JSON API client with CSRF header & epoch-safe error normalization. */

export class ApiClientError extends Error {
  constructor(message, code = "ERROR", status = 400, details = null) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function createApiClient({ getCsrf = () => "", fetchImpl = globalThis.fetch } = {}) {
  return async function request(path, { method = "GET", body, headers = {}, signal } = {}) {
    const upper = method.toUpperCase();
    const hdrs = { ...headers };
    if (upper !== "GET" && upper !== "HEAD") {
      const csrf = getCsrf();
      if (csrf && !hdrs["X-CSRF-Token"]) hdrs["X-CSRF-Token"] = csrf;
    }
    const init = {
      method: upper,
      credentials: "same-origin",
      headers: hdrs,
      signal,
    };
    if (body !== undefined) {
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        init.body = body;
      } else if (body instanceof Blob || body instanceof ArrayBuffer || body instanceof Uint8Array) {
        init.body = body;
        if (!hdrs["Content-Type"]) hdrs["Content-Type"] = "application/octet-stream";
      } else {
        hdrs["Content-Type"] = hdrs["Content-Type"] || "application/json";
        init.body = typeof body === "string" ? body : JSON.stringify(body);
      }
    }
    const res = await fetchImpl(path, init);
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    if (!res.ok || (payload && payload.ok === false)) {
      throw new ApiClientError(
        payload?.message || `HTTP ${res.status}`,
        payload?.code || (res.status === 401 ? "AUTH_REQUIRED" : "ERROR"),
        res.status,
        payload?.details || null
      );
    }
    return payload && payload.data !== undefined ? payload.data : payload;
  };
}

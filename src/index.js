import { API_PREFIX, ForgeApiError } from "@forge/contracts";

export { ForgeApiError };
export { decodeJwtPayload, getJwtExpiryMs, isJwtExpired } from "./jwt-utils.js";

/**
 * @param {{ baseUrl?: string }} [opts]
 */
export function resolveBaseUrl(opts = {}) {
  if (opts.baseUrl !== undefined) {
    return String(opts.baseUrl).replace(/\/$/, "");
  }
  if (typeof process !== "undefined" && process.env?.FORGE_API_BASE_URL) {
    return process.env.FORGE_API_BASE_URL.replace(/\/$/, "");
  }
  return "http://127.0.0.1:3333";
}

/**
 * @param {string | null} [token]
 */
export function authHeaders(token) {
  if (token && token.length > 0) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

/**
 * @param {string} path
 * @param {{
 *   baseUrl?: string,
 *   token?: string | null,
 *   method?: string,
 *   body?: unknown,
 *   idempotencyKey?: string,
 *   extraHeaders?: Record<string, string>,
 * }} [opts]
 */
async function request(path, opts = {}) {
  const base = resolveBaseUrl(opts);
  const url = `${base}${API_PREFIX}${path}`;
  const method = opts.method ?? "GET";
  /** @type {Record<string, string>} */
  const headers = { ...authHeaders(opts.token ?? null), ...(opts.extraHeaders ?? {}) };
  if (opts.idempotencyKey !== undefined && opts.idempotencyKey !== "") {
    headers["Idempotency-Key"] = String(opts.idempotencyKey).trim().slice(0, 200);
  }
  if (method !== "GET" && method !== "HEAD") {
    headers["Content-Type"] = "application/json";
  }
  /** @type {RequestInit} */
  const init = {
    method,
    headers,
  };
  if (opts.body !== undefined && method !== "GET" && method !== "HEAD") {
    init.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, init);
  if (res.status === 204) {
    return {};
  }
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const errObj = json && typeof json === "object" && "error" in json ? json.error : null;
    const msg = errObj?.message ? String(errObj.message) : `${res.status} ${text.slice(0, 200)}`;
    const code = errObj && typeof errObj.code === "string" ? errObj.code : undefined;
    const details =
      errObj && typeof errObj === "object" && "details" in errObj ? errObj.details : undefined;
    throw new ForgeApiError({ status: res.status, code, message: msg, details });
  }
  return json;
}

/** @param {{ baseUrl?: string }} [opts] */
export function fetchHealth(opts = {}) {
  return request("/health", { ...opts, method: "GET", body: undefined });
}

/**
 * 业务页只读推理渠道列表。
 * @param {{ baseUrl?: string, scenario?: string }} [opts] scenario 与 `@forge/contracts` 中 `LLM_INTEGRATION_SCENARIO` 一致，如 `req_analysis`
 * @returns {Promise<{ items: { id: string, label: string, kind: unknown, configured: boolean, hint?: string | null, scenario?: string | null }[] }>}
 */
export function fetchLlmProfiles(opts = {}) {
  const scenario =
    opts.scenario !== undefined && String(opts.scenario).trim() !== ""
      ? `?scenario=${encodeURIComponent(String(opts.scenario).trim())}`
      : "";
  return request(`/integrations/llm-profiles${scenario}`, { ...opts, method: "GET", body: undefined });
}

/**
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function adminListLlmProfiles(opts) {
  return request("/admin/llm-profiles", { ...opts, method: "GET", body: undefined });
}

/**
 * @param {string} id
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function adminGetLlmProfile(id, opts) {
  return request(`/admin/llm-profiles/${encodeURIComponent(id)}`, {
    ...opts,
    method: "GET",
    body: undefined,
  });
}

/**
 * @param {Record<string, unknown>} body
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function adminCreateLlmProfile(body, opts) {
  return request("/admin/llm-profiles", { ...opts, method: "POST", body });
}

/**
 * @param {string} id
 * @param {Record<string, unknown>} patch
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function adminPatchLlmProfile(id, patch, opts) {
  return request(`/admin/llm-profiles/${encodeURIComponent(id)}`, {
    ...opts,
    method: "PATCH",
    body: patch,
  });
}

/**
 * @param {string} id
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function adminDeleteLlmProfile(id, opts) {
  return request(`/admin/llm-profiles/${encodeURIComponent(id)}`, {
    ...opts,
    method: "DELETE",
    body: undefined,
  });
}

/**
 * @param {{ email: string, password: string, displayName?: string }} body
 * @param {{ baseUrl?: string }} [opts]
 */
export function register(body, opts = {}) {
  return request("/auth/register", { ...opts, method: "POST", body });
}

/**
 * @param {{ email: string, password: string }} body
 * @param {{ baseUrl?: string }} [opts]
 */
export function login(body, opts = {}) {
  return request("/auth/login", { ...opts, method: "POST", body });
}

/**
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function fetchMe(opts) {
  return request("/auth/me", { ...opts, method: "GET", body: undefined });
}

/**
 * @param {{
 *   baseUrl?: string,
 *   token: string | null,
 *   capabilityId?: string,
 *   limit?: number,
 *   cursor?: string | null,
 * }} opts
 * @returns {Promise<{ tasks: unknown[], nextCursor?: string | null }>}
 */
export function fetchTasks(opts) {
  const cap = opts.capabilityId;
  const params = new URLSearchParams();
  if (typeof cap === "string" && cap.length > 0) {
    params.set("capabilityId", cap);
  }
  if (typeof opts.limit === "number" && opts.limit > 0) {
    params.set("limit", String(Math.min(opts.limit, 100)));
  }
  if (typeof opts.cursor === "string" && opts.cursor.length > 0) {
    params.set("cursor", opts.cursor);
  }
  const qs = params.toString();
  return request(`/tasks${qs ? `?${qs}` : ""}`, { ...opts, method: "GET", body: undefined });
}

/**
 * @param {{ title: string, capabilityId?: string, kindId?: string, payload?: Record<string, unknown> }} body
 * @param {{ baseUrl?: string, token: string | null, idempotencyKey?: string }} opts
 */
export function createTask(body, opts) {
  return request("/tasks", { ...opts, method: "POST", body });
}

/**
 * @param {string} id
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function fetchTaskById(id, opts) {
  return request(`/tasks/${encodeURIComponent(id)}`, {
    ...opts,
    method: "GET",
    body: undefined,
  });
}

/**
 * @param {string} id
 * @param {{
 *   baseUrl?: string,
 *   token: string | null,
 *   idempotencyKey?: string,
 * }} opts
 */
export function runTask(id, opts) {
  return request(`/tasks/${encodeURIComponent(id)}/run`, {
    ...opts,
    method: "POST",
    body: {},
  });
}

/**
 * @param {{ baseUrl?: string, token: string | null }} opts
 * @returns {Promise<{ applications: unknown[] }>}
 */
export function fetchApplications(opts) {
  return request("/applications", { ...opts, method: "GET", body: undefined });
}

/**
 * @param {{
 *   name: string,
 *   description?: string,
 *   workflowPhase?: string,
 *   requirements?: unknown[],
 * }} body
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function createApplication(body, opts) {
  return request("/applications", { ...opts, method: "POST", body });
}

/**
 * @param {Record<string, unknown>} bundle Export JSON；可另含 `nameSuffix` 覆盖默认「 (导入)」后缀。
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function importApplicationBundle(bundle, opts) {
  return request("/applications/import", { ...opts, method: "POST", body: bundle });
}

/**
 * @param {string} id
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function fetchApplicationById(id, opts) {
  return request(`/applications/${encodeURIComponent(id)}`, {
    ...opts,
    method: "GET",
    body: undefined,
  });
}

/**
 * @param {string} id
 * @param {{
 *   baseUrl?: string,
 *   token: string | null,
 * }} opts
 * @returns {Promise<Record<string, unknown>>}
 */
export function exportApplication(id, opts) {
  return request(`/applications/${encodeURIComponent(id)}/export`, {
    ...opts,
    method: "GET",
    body: undefined,
  });
}

/**
 * @param {string} id
 * @param {Record<string, unknown>} patch
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function patchApplication(id, patch, opts) {
  return request(`/applications/${encodeURIComponent(id)}`, {
    ...opts,
    method: "PATCH",
    body: patch,
  });
}

/**
 * @param {string} id
 * @param {{ baseUrl?: string, token: string | null }} opts
 */
export function deleteApplication(id, opts) {
  return request(`/applications/${encodeURIComponent(id)}`, {
    ...opts,
    method: "DELETE",
    body: undefined,
  });
}

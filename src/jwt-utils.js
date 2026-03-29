/**
 * 浏览器侧解析 JWT payload（不校验签名，仅用于过期时间与展示）。
 * @param {string} token
 * @returns {Record<string, unknown> | null}
 */
export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }
  try {
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4;
    if (pad) {
      b64 += "=".repeat(4 - pad);
    }
    const json = atob(b64);
    return /** @type {Record<string, unknown>} */ (JSON.parse(json));
  } catch {
    return null;
  }
}

/**
 * JWT `exp` 绝对时间（毫秒）。无 `exp` 时返回 null（由服务端再验证）。
 * @param {string} token
 * @returns {number | null}
 */
export function getJwtExpiryMs(token) {
  const p = decodeJwtPayload(token);
  if (!p || typeof p.exp !== "number" || !Number.isFinite(p.exp)) {
    return null;
  }
  return p.exp * 1000;
}

/**
 * 是否已超过有效期（可配置时钟容差，避免边界秒级误差）。
 * @param {string} token
 * @param {number} [clockSkewSec] 默认 60
 */
export function isJwtExpired(token, clockSkewSec = 60) {
  const expMs = getJwtExpiryMs(token);
  if (expMs === null) {
    return false;
  }
  return Date.now() >= expMs - clockSkewSec * 1000;
}

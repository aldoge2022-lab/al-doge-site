// Review artifact only. Importing or directly running this module performs no I/O.
// No HTTP handler: an authenticated, private runtime adapter requires separate review.
const EXPECTED_REF = 'nrqvembxxdvltfmqsibf';
const EXPECTED_SITE = '698d9e9f-1818-4f04-bb53-20b72a9496a5';

async function emptyArrayOnly(body) {
  if (!body) return false;
  const reader = body.getReader();
  let text = '';
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // Never persist, log, parse or retain returned business records.
      if (value.length + text.length > 64) return false;
      text += decoder.decode(value, { stream: true });
      if (!/^[\s\[\]]*$/.test(text)) return false;
    }
    text += decoder.decode();
    return /^\s*\[\s*\]\s*$/.test(text);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/**
 * ONLY call inside a future reviewed private Netlify runtime adapter.
 * providerIdentity must originate in provider context, never a request/header/body.
 * expectedDeployId/expectedCommit come from the independently verified release record.
 * buildIdentity is a build-produced immutable nonsecret manifest.
 * fetchImpl is supplied explicitly; offline tests use mocks exclusively.
 */
export async function attestServerCredential({ env, providerIdentity, buildIdentity,
  expectedDeployId, expectedCommit, fetchImpl }) {
  const checks = {
    expectedIdentityWellFormed: /^[a-f0-9]{24}$/.test(expectedDeployId ?? '') &&
      /^[a-f0-9]{40}$/.test(expectedCommit ?? ''),
    runtimeDeployMatches: providerIdentity?.deployId === expectedDeployId,
    runtimeSiteMatches: providerIdentity?.siteId === EXPECTED_SITE,
    runtimeContextProduction: providerIdentity?.context === 'production',
    buildCommitMatches: buildIdentity?.commit === expectedCommit,
    buildDeployMatches: buildIdentity?.deployId === expectedDeployId,
    projectUrlMatches: env?.SUPABASE_URL === `https://${EXPECTED_REF}.supabase.co`,
    serverKeyPresent: typeof env?.SUPABASE_SERVICE_ROLE_KEY === 'string' &&
      env.SUPABASE_SERVICE_ROLE_KEY.length > 0,
    legacyJwtShape: false,
    legacyRoleMatches: false,
    legacyRefMatches: false,
    jwtAlgorithmAllowed: false,
    jwtTimeClaimsCurrent: false,
    serverAcceptedBearer: false,
    noRedirect: false,
    emptyResult: false,
    verified: false,
  };
  const result = {
    // Only nonsecret deploy identity plus booleans. No key fingerprint or raw error.
    deployId: /^[a-f0-9]{24}$/.test(providerIdentity?.deployId ?? '') ?
      providerIdentity.deployId : null,
    checks,
  };
  if (!Object.values(checks).slice(0, 8).every(Boolean)) return result;
  const key = env.SUPABASE_SERVICE_ROLE_KEY; // No anon fallback.
  const parts = key.split('.');
  checks.legacyJwtShape = parts.length === 3 && parts.every(p => /^[A-Za-z0-9_-]+$/.test(p)) && key.length < 8192;
  if (!checks.legacyJwtShape) return result; // Opaque keys remain NOT VERIFIED.
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    checks.legacyRoleMatches = claims.role === 'service_role';
    checks.legacyRefMatches = claims.ref === EXPECTED_REF;
    checks.jwtAlgorithmAllowed = ['HS256', 'RS256', 'ES256'].includes(header.alg);
    const now = Date.now() / 1000;
    checks.jwtTimeClaimsCurrent = Number.isFinite(claims.exp) && claims.exp > now &&
      (claims.nbf === undefined || (Number.isFinite(claims.nbf) && claims.nbf <= now));
    if (![checks.legacyRoleMatches, checks.legacyRefMatches,
      checks.jwtAlgorithmAllowed, checks.jwtTimeClaimsCurrent].every(Boolean)) return result;
    const response = await fetchImpl(`https://${EXPECTED_REF}.supabase.co/rest/v1/promotion_votes?select=id&limit=0`, {
      method: 'GET', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    checks.noRedirect = response.redirected === false;
    checks.serverAcceptedBearer = response.status === 200;
    if (checks.serverAcceptedBearer && checks.noRedirect &&
      /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      checks.emptyResult = await emptyArrayOnly(response.body);
    } else {
      await response.body?.cancel().catch(() => {});
    }
    checks.verified = checks.serverAcceptedBearer && checks.noRedirect && checks.emptyResult;
  } catch {
    // Do not include exceptions: they may contain request headers, tokens or server data.
  }
  return result;
}

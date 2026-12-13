// Exchanges the service account's credentials for an OAuth token, then
// calls the Android Publisher API to verify a one-time-product purchase
// and acknowledge it. Deno's built-in Web Crypto API signs the JWT
// (RS256) — no external JWT library needed.

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ANDROID_PUBLISHER_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

type ServiceAccountKey = {
  client_email: string;
  private_key: string;
};

function base64url(input: ArrayBuffer | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemBody = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const der = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function getAccessToken(serviceAccount: ServiceAccountKey): Promise<string> {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const claims = base64url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claims}`;
  const key = await importPrivateKey(serviceAccount.private_key);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${base64url(signature)}`;

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!response.ok) throw new Error(`Google OAuth token exchange failed: ${response.status} ${await response.text()}`);
  const data = await response.json();
  return data.access_token;
}

export type PlayPurchaseResult = {
  valid: boolean;
  raw: unknown;
};

/**
 * Confirms a one-time-product purchase is real, for this app, and in the
 * PURCHASED state (not canceled/pending) — and acknowledges it with
 * Google if it wasn't already (required within 3 days or Google
 * auto-refunds it). Throws on any network/auth failure; returns
 * `{valid: false}` (not a throw) for a purchase Google says isn't valid,
 * so the caller can tell "we couldn't check" apart from "we checked and
 * it's fake."
 */
export async function verifyAndAcknowledgePurchase(
  serviceAccount: ServiceAccountKey,
  packageName: string,
  productId: string,
  purchaseToken: string
): Promise<PlayPurchaseResult> {
  const accessToken = await getAccessToken(serviceAccount);
  const getUrl = `${ANDROID_PUBLISHER_BASE}/${packageName}/purchases/products/${productId}/tokens/${purchaseToken}`;
  const getResponse = await fetch(getUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!getResponse.ok) {
    return { valid: false, raw: { status: getResponse.status, body: await getResponse.text() } };
  }
  const purchase = await getResponse.json();

  // purchaseState: 0 = purchased, 1 = canceled, 2 = pending
  if (purchase.purchaseState !== 0) {
    return { valid: false, raw: purchase };
  }

  // acknowledgementState: 0 = not yet acknowledged, 1 = acknowledged
  if (purchase.acknowledgementState === 0) {
    const ackUrl = `${getUrl}:acknowledge`;
    const ackResponse = await fetch(ackUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!ackResponse.ok) {
      throw new Error(`Failed to acknowledge purchase: ${ackResponse.status} ${await ackResponse.text()}`);
    }
  }

  return { valid: true, raw: purchase };
}

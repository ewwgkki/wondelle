import { createClient } from 'jsr:@supabase/supabase-js@2';
import { verifyAndAcknowledgePurchase } from './google-play.ts';

const PRODUCT_IDS = ['unlock_30', 'unlock_all', 'upgrade_to_all'];

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Missing Authorization header' }), { status: 401 });
  }

  let body: { productId?: string; purchaseToken?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }
  const { productId, purchaseToken } = body;
  if (!productId || !purchaseToken || !PRODUCT_IDS.includes(productId)) {
    return new Response(JSON.stringify({ error: 'productId/purchaseToken missing or invalid' }), { status: 400 });
  }

  // Identify the calling user from their own token (respects RLS for this check).
  const callerClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ error: 'Invalid or expired session' }), { status: 401 });
  }
  // Spec requires a real registered account to purchase — same field this
  // codebase already checks elsewhere (mobile/src/hooks/use-auth-session.ts,
  // supabase/account_system.sql, supabase/registered_user_count.sql).
  if (userData.user.is_anonymous) {
    return new Response(JSON.stringify({ error: 'A registered account is required to purchase' }), { status: 403 });
  }
  const userId = userData.user.id;

  // Service-role client for the actual writes — bypasses RLS deliberately,
  // this is the one place that's allowed to.
  const serviceClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // Optimization only, not the authoritative idempotency guarantee (that's
  // record_verified_purchase's on-conflict-do-nothing, below) — just avoids
  // re-verifying with Google on a retry of an already-fully-processed token.
  const { data: existing } = await serviceClient
    .from('purchases')
    .select('id')
    .eq('purchase_token', purchaseToken)
    .maybeSingle();
  if (existing) {
    return new Response(JSON.stringify({ ok: true, alreadyProcessed: true }), { status: 200 });
  }

  const serviceAccount = JSON.parse(Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON')!);
  const packageName = Deno.env.get('ANDROID_PACKAGE_NAME')!;

  let result;
  try {
    result = await verifyAndAcknowledgePurchase(serviceAccount, packageName, productId, purchaseToken);
  } catch (err) {
    return new Response(JSON.stringify({ error: `Verification failed: ${(err as Error).message}` }), { status: 502 });
  }

  if (!result.valid) {
    return new Response(JSON.stringify({ error: 'Purchase not valid', detail: result.raw }), { status: 402 });
  }

  // Atomic: records the purchase and grants the entitlement in one
  // transaction, so a partial failure can never leave "Google charged the
  // customer" and "we granted nothing" both true with no way to retry.
  const { data: granted, error: grantError } = await serviceClient.rpc('record_verified_purchase', {
    p_user_id: userId,
    p_product_id: productId,
    p_purchase_token: purchaseToken,
    p_raw: result.raw,
  });
  if (grantError) {
    return new Response(JSON.stringify({ error: `Failed to record purchase: ${grantError.message}` }), {
      status: 500,
    });
  }

  return new Response(JSON.stringify({ ok: true, alreadyProcessed: !granted }), { status: 200 });
});

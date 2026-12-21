import { NextRequest, NextResponse } from 'next/server';
import type { BillingInterval } from '@/lib/pricing';
import { isCheckoutKind } from '@/lib/platform/wallet';
import { startWalletCheckout } from '@/lib/payments/wallet-checkout';

export const dynamic = 'force-dynamic';

interface CheckoutBody {
  kind?: string;
  id?: string;
  interval?: BillingInterval;
  currency?: string;
  methods?: string[];
  method?: string;
}

/** Books and Reads use the wallet. Other purchases require a linked checkout. */
export async function POST(req: NextRequest) {
  let body: CheckoutBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const kind = body.kind ?? '';
  if (!isCheckoutKind(kind)) {
    return NextResponse.json({ error: 'kind must be plan, addon, course, book, or reads.' }, { status: 400 });
  }
  if (kind === 'book' || kind === 'reads') return startWalletCheckout(req, body);
  // The old catalogue session had no payer or order ID for the webhook.
  return NextResponse.json({ error: 'Start checkout from your account to link the purchase.' }, { status: 409 });
}

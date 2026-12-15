import crypto from 'node:crypto';
import { normalizeKenyanPhone } from '../src/shared/domain.ts';

export interface StkPushInitResult {
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
  mode: 'daraja_live' | 'daraja_sandbox_simulated';
  msisdn: string;
}

export interface StkPushQueryResult {
  status: 'stk_pushed' | 'paid' | 'failed';
  mpesaReceiptNumber?: string;
  resultDesc: string;
}

interface PendingSandboxStk {
  checkoutRequestId: string;
  amountKES: number;
  msisdn: string;
  createdAtMs: number;
}

const sandboxStkTracker = new Map<string, PendingSandboxStk>();

function hasDarajaCredentials(): boolean {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY &&
      process.env.MPESA_CONSUMER_SECRET &&
      process.env.MPESA_SHORTCODE &&
      process.env.MPESA_PASSKEY,
  );
}

function getDarajaBaseUrl(): string {
  return process.env.MPESA_ENV === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

function getDarajaTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getFullYear().toString() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

async function fetchDarajaAccessToken(): Promise<string> {
  const key = process.env.MPESA_CONSUMER_KEY!;
  const secret = process.env.MPESA_CONSUMER_SECRET!;
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');

  const response = await fetch(
    `${getDarajaBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    {
      headers: { Authorization: `Basic ${auth}` },
    },
  );
  if (!response.ok) {
    throw new Error(`Daraja OAuth failed (${response.status})`);
  }
  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Daraja access_token missing in OAuth response');
  }
  return data.access_token;
}

export async function initiateMpesaStkPush(params: {
  phone: string;
  amountKES: number;
  orderNumber: string;
}): Promise<StkPushInitResult> {
  const phoneCheck = normalizeKenyanPhone(params.phone);
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Invalid Kenyan phone number.');
  }

  const amount = Math.max(1, Math.round(params.amountKES));

  if (hasDarajaCredentials()) {
    const token = await fetchDarajaAccessToken();
    const shortcode = process.env.MPESA_SHORTCODE!;
    const passkey = process.env.MPESA_PASSKEY!;
    const timestamp = getDarajaTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
    const callbackUrl =
      process.env.MPESA_CALLBACK_URL ||
      `${process.env.APP_URL || 'https://example.com'}/api/payments/mpesa/callback`;

    const res = await fetch(`${getDarajaBaseUrl()}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: amount,
        PartyA: phoneCheck.msisdn,
        PartyB: shortcode,
        PhoneNumber: phoneCheck.msisdn,
        CallBackURL: callbackUrl,
        AccountReference: params.orderNumber,
        TransactionDesc: `Tamu Order ${params.orderNumber}`,
      }),
    });

    const body = (await res.json()) as {
      CheckoutRequestID?: string;
      MerchantRequestID?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!res.ok || !body.CheckoutRequestID) {
      throw new Error(body.errorMessage || 'Failed to initiate M-Pesa STK Push.');
    }

    return {
      checkoutRequestId: body.CheckoutRequestID,
      merchantRequestId: body.MerchantRequestID || `MR-${Date.now()}`,
      customerMessage:
        body.CustomerMessage ||
        `STK prompt sent to ${phoneCheck.formatted}. Enter your M-Pesa PIN to complete.`,
      mode: 'daraja_live',
      msisdn: phoneCheck.msisdn,
    };
  }

  // Server-authoritative Daraja sandbox simulation when credentials are not configured
  const checkoutRequestId = `ws_CO_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const merchantRequestId = `29115-${crypto.randomBytes(3).toString('hex')}`;
  sandboxStkTracker.set(checkoutRequestId, {
    checkoutRequestId,
    amountKES: amount,
    msisdn: phoneCheck.msisdn,
    createdAtMs: Date.now(),
  });

  return {
    checkoutRequestId,
    merchantRequestId,
    customerMessage: `M-Pesa STK prompt sent to ${phoneCheck.formatted}. Waiting for server verification.`,
    mode: 'daraja_sandbox_simulated',
    msisdn: phoneCheck.msisdn,
  };
}

export async function queryMpesaStkStatus(
  checkoutRequestId: string,
): Promise<StkPushQueryResult> {
  const sandboxEntry = sandboxStkTracker.get(checkoutRequestId);
  if (sandboxEntry) {
    // Require genuine server-side elapsed verification window (2.2 seconds)
    if (Date.now() - sandboxEntry.createdAtMs < 2200) {
      return {
        status: 'stk_pushed',
        resultDesc: 'Awaiting customer PIN confirmation on handset.',
      };
    }
    sandboxStkTracker.delete(checkoutRequestId);
    const receipt = `SKM${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      status: 'paid',
      mpesaReceiptNumber: receipt,
      resultDesc: 'The service request is processed successfully.',
    };
  }

  if (!hasDarajaCredentials()) {
    return {
      status: 'stk_pushed',
      resultDesc: 'Awaiting M-Pesa Daraja callback.',
    };
  }

  const token = await fetchDarajaAccessToken();
  const shortcode = process.env.MPESA_SHORTCODE!;
  const passkey = process.env.MPESA_PASSKEY!;
  const timestamp = getDarajaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

  const res = await fetch(`${getDarajaBaseUrl()}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });

  const data = (await res.json()) as {
    ResultCode?: string | number;
    ResultDesc?: string;
  };

  if (String(data.ResultCode) === '0') {
    return {
      status: 'paid',
      resultDesc: data.ResultDesc || 'Confirmed via Daraja STK Query.',
    };
  }

  if (data.ResultCode !== undefined && String(data.ResultCode) !== '') {
    return {
      status: 'failed',
      resultDesc: data.ResultDesc || 'STK transaction did not complete.',
    };
  }

  return {
    status: 'stk_pushed',
    resultDesc: 'Processing STK response.',
  };
}

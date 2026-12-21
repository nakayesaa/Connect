import { BadGatewayException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';

export type MidtransStatus = {
  order_id: string;
  gross_amount: string;
  transaction_status: string;
  transaction_id: string;
  payment_type?: string;
  fraud_status?: string;
  currency?: string;
  settlement_time?: string;
};

const SNAP_URL = 'https://app.sandbox.midtrans.com/snap/v1/transactions';
const API_URL = 'https://api.sandbox.midtrans.com/v2';

@Injectable()
export class MidtransService {
  private readonly logger = new Logger(MidtransService.name);

  // Injects the configuration holding Midtrans Sandbox credentials.
  constructor(private readonly config: ConfigService) {}

  // Indicates whether a Midtrans server key is configured.
  get configured() {
    return Boolean(this.config.get<string>('MIDTRANS_SERVER_KEY')?.trim());
  }

  // Rejects payment operations when the gateway is unconfigured.
  ensureConfigured() {
    if (!this.configured) throw new ServiceUnavailableException('Midtrans Sandbox is not configured');
  }

  // Sends an authenticated HTTP request to Midtrans with a timeout.
  private async call(url: string, method: 'GET' | 'POST', body?: object) {
    this.ensureConfigured();
    const key = this.config.getOrThrow<string>('MIDTRANS_SERVER_KEY').trim();
    try {
      const response = await fetch(url, {
        method,
        headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'), Accept: 'application/json', 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      return { response, data };
    } catch {
      throw new ServiceUnavailableException('Midtrans is temporarily unavailable');
    }
  }

  // Creates a GoPay Snap checkout token and redirect URL with deadline-based expiry.
  async createCheckout(orderId: string, amount: number, deadline: Date, customer: { name: string; email: string }, planId: string) {
    const now = new Date();
    const minutes = Math.min(7 * 24 * 60, Math.floor((deadline.getTime() - now.getTime()) / 60000));
    if (minutes < 1) throw new ServiceUnavailableException('Not enough time remains to open checkout');
    const startTime = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ') + ' +0700';
    const returnUrl = (this.config.get<string>('FRONTEND_ORIGIN') || 'http://localhost:5173') + '/plans/' + planId;
    const { response, data } = await this.call(SNAP_URL, 'POST', {
      transaction_details: { order_id: orderId, gross_amount: amount },
      customer_details: { first_name: customer.name, email: customer.email },
      enabled_payments: ['gopay'],
      expiry: { start_time: startTime, unit: 'minutes', duration: minutes },
      page_expiry: { unit: 'minutes', duration: minutes },
      callbacks: { finish: returnUrl, error: returnUrl },
      gopay: { enable_callback: true, callback_url: returnUrl },
    });
    if (!response.ok || typeof data?.token !== 'string' || typeof data?.redirect_url !== 'string') {
      throw new BadGatewayException('Midtrans could not create checkout');
    }
    return { token: data.token as string, redirectUrl: data.redirect_url as string, expiresAt: new Date(now.getTime() + minutes * 60000) };
  }

  // Retrieves and validates the current transaction status from Midtrans.
  async status(orderId: string): Promise<MidtransStatus | null> {
    const { response, data } = await this.call(`${API_URL}/${encodeURIComponent(orderId)}/status`, 'GET');
    if (String(data?.status_code) === '404') return null;
    if (!response.ok || typeof data?.transaction_status !== 'string' || typeof data?.transaction_id !== 'string' || data?.order_id !== orderId || typeof data?.gross_amount !== 'string') {
      throw new BadGatewayException('Midtrans returned an invalid transaction status');
    }
    return data as MidtransStatus;
  }

  // Requests expiry of a pending Midtrans transaction.
  async expire(orderId: string) {
    const { response, data } = await this.call(`${API_URL}/${encodeURIComponent(orderId)}/expire`, 'POST');
    if (!response.ok || String(data?.status_code) !== '200') throw new BadGatewayException('Midtrans could not expire the transaction');
  }

  // Requests a refund using the stable order ID as its refund key.
  async refund(orderId: string, amount: number) {
    const { response, data } = await this.call(`${API_URL}/${encodeURIComponent(orderId)}/refund`, 'POST', {
      refund_key: orderId,
      amount,
      reason: 'Connect plan did not meet its payment target',
    });
    if (!response.ok || String(data?.status_code) !== '200') {
      const code = String(data?.status_code || response.status);
      this.logger.warn(`Midtrans refund rejected for ${orderId} (code ${/^\d+$/.test(code) ? code : response.status})`);
      throw new BadGatewayException('Midtrans has not accepted the refund');
    }
  }

  // Verifies the webhook SHA-512 signature using the configured secret.
  verifyNotification(body: unknown): string {
    const secret = this.config.get<string>('MIDTRANS_SIGNATURE_SECRET_KEY')?.trim();
    if (!secret) throw new ServiceUnavailableException('Midtrans notification secret is not configured');
    if (!body || typeof body !== 'object') throw new UnauthorizedException('Invalid Midtrans notification');
    const { order_id: orderId, status_code: statusCode, gross_amount: amount, signature_key: signature } = body as Record<string, unknown>;
    if (typeof orderId !== 'string' || typeof statusCode !== 'string' || typeof amount !== 'string' || typeof signature !== 'string' || !/^[a-f0-9]{128}$/i.test(signature)) {
      throw new UnauthorizedException('Invalid Midtrans notification');
    }
    const expected = createHash('sha512').update(orderId + statusCode + amount + secret).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new UnauthorizedException('Invalid Midtrans notification signature');
    return orderId;
  }
}

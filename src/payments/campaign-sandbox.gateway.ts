import {
  MercadoPagoConfig,
  Payment,
  PaymentRefund,
  Preference,
  WebhookSignatureValidator,
} from "mercadopago";
import { CampaignSandboxConfig } from "./campaign-sandbox.config";

export type CampaignRemotePreference = Pick<
  Awaited<ReturnType<Preference["get"]>>,
  "id" | "init_point" | "collector_id" | "external_reference" | "items"
>;
export type CampaignRemotePayment = Pick<
  Awaited<ReturnType<Payment["get"]>>,
  | "id"
  | "status"
  | "status_detail"
  | "transaction_amount"
  | "transaction_amount_refunded"
  | "currency_id"
  | "external_reference"
  | "collector_id"
  | "live_mode"
  | "date_approved"
  | "date_last_updated"
  | "order"
  | "fee_details"
  | "transaction_details"
>;
export type CampaignRemoteRefund = Pick<
  Awaited<ReturnType<PaymentRefund["list"]>>[number],
  "id" | "payment_id" | "status" | "amount" | "date_created"
>;
export type CampaignRemoteChargeback = {
  id?: string | number;
  payments?: Array<string | number>;
  amount?: string | number;
  currency?: string;
  coverage_applied?: boolean;
};

export type CampaignMerchantOrder = {
  id?: string | number;
  collector?: { id?: string | number };
  preference_id?: string;
  external_reference?: string;
  payments?: Array<{ id?: string | number }>;
};
export interface CampaignSandboxGateway {
  merchantOrder(id: string): Promise<CampaignMerchantOrder>;
  verifySeller(): Promise<void>;
  signCheck(input: {
    xSignature: string;
    xRequestId: string;
    dataId: string;
  }): void;
  create(
    input: Parameters<Preference["create"]>[0],
  ): Promise<CampaignRemotePreference>;
  findPreferences(reference: string): Promise<CampaignRemotePreference[]>;
  getPayment(id: string): Promise<CampaignRemotePayment>;
  findPaymentPage(
    reference: string,
    offset: number,
  ): Promise<{ ids: string[]; nextOffset: number }>;
  refunds(id: string): Promise<CampaignRemoteRefund[]>;
  chargeback(id: string): Promise<CampaignRemoteChargeback>;
}

// Identity is resolved lazily so a provider outage cannot prevent commerce from booting.
export function createCampaignSandboxGateway(
  config: CampaignSandboxConfig,
): CampaignSandboxGateway {
  const sdk = new MercadoPagoConfig({
    accessToken: config.token,
    options: { timeout: 5_000 },
  });
  const preferences = new Preference(sdk);
  const payments = new Payment(sdk);
  const refunds = new PaymentRefund(sdk);
  let verifiedUntil = 0;
  let verification: Promise<void> | undefined;
  function verifySeller(): Promise<void> {
    if (Date.now() < verifiedUntil) return Promise.resolve();
    if (!verification) {
      verification = (async () => {
        const seller = await get<{ id?: number; tags?: string[] }>(
          config,
          "/users/me",
        );
        const id = String(seller.id);
        if (
          (typeof seller.id !== "string" && !Number.isSafeInteger(seller.id)) ||
          !/^[1-9][0-9]{0,31}$/.test(id) ||
          (config.sellerId ? config.sellerId !== id : !config.shared || !config.live) ||
          !Array.isArray(seller.tags) ||
          seller.tags.includes("test_user") === (config.live === true)
        ) {
          throw new Error("Campaign seller identity or environment was not verified");
        }
        config.sellerId = id;
        verifiedUntil = Date.now() + 5 * 60_000;
      })().finally(() => {
        verification = undefined;
      });
    }
    return verification;
  }
  return {
    verifySeller,
    signCheck: (input) =>
      WebhookSignatureValidator.validate({
        ...input,
        secret: config.webhookSecret,
        toleranceSeconds: 300,
      }),
    create: async (input) => {
      await verifySeller();
      return preferences.create(input);
    },
    findPreferences: async (reference) => {
      const result = await preferences.search({
        options: { external_reference: reference, limit: 2 },
      });
      if ((result.total ?? 0) > 1 || (result.elements?.length ?? 0) > 1) {
        throw new Error("Multiple preferences for campaign checkout");
      }
      return Promise.all(
        (result.elements ?? []).map((item) =>
          preferences.get({ preferenceId: item.id }),
        ),
      );
    },
    getPayment: async (id) => payments.get({ id }),
    findPaymentPage: async (reference, offset) => {
      const limit = 8;
      const page = await payments.search({
        options: {
          external_reference: reference,
          sort: "date_created",
          criteria: "asc",
          offset,
          limit,
        },
      });
      const records = page.results ?? [];
      const ids = records
        .filter(
          (payment) =>
            payment.external_reference === reference && payment.id != null,
        )
        .map((payment) => String(payment.id));
      const hasNext =
        records.length === limit &&
        (page.paging?.total == null || offset + limit < page.paging.total);
      return {
        ids: [...new Set(ids)],
        nextOffset: hasNext ? offset + limit : 0,
      };
    },
    refunds: async (id) => refunds.list({ payment_id: id }),
    merchantOrder: (id) =>
      get(config, `/merchant_orders/${encodeURIComponent(id)}`),
    chargeback: (id) =>
      get(config, `/v1/chargebacks/${encodeURIComponent(id)}`, {
        "X-Caller-Id": config.sellerId,
      }),
  };
}

async function get<T>(
  config: CampaignSandboxConfig,
  path: string,
  headers: Record<string, string> = {},
): Promise<T> {
  const response = await fetch(`https://api.mercadopago.com${path}`, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
    headers: { Authorization: `Bearer ${config.token}`, ...headers },
  });
  if (!response.ok)
    throw new Error(`Campaign provider lookup failed (${response.status})`);
  return response.json() as Promise<T>;
}

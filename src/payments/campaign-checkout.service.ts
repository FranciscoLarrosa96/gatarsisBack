import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource, EntityManager, MoreThan } from "typeorm";
import { CampaignFinanceService } from "../campaigns/campaign-finance.service";
import {
  CampaignDonation,
  DonationOrigin,
} from "../campaigns/campaign.entities";
import { campaignLock, sha } from "../campaigns/campaign.rules";
import { DomainError } from "../common/domain-error";
import {
  CAMPAIGN_SANDBOX_CONFIG,
  CAMPAIGN_SANDBOX_GATEWAY,
  CampaignSandboxConfig,
  liveCampaignIntakeEnabled,
} from "./campaign-sandbox.config";
import {
  CampaignRemotePreference,
  CampaignSandboxGateway,
} from "./campaign-sandbox.gateway";
import {
  campaignReference,
  checkoutUrl,
  exactProviderCents,
  providerId,
} from "./campaign-provider.rules";
import { centsToMercadoPagoAmount } from "./money";

const day = 86_400_000;
const leaseMs = 180_000;

export interface SandboxCheckout {
  donation_id: string;
  external_reference: string;
  seller_id: string;
  state: "CREATING" | "READY" | "REVIEW";
  preference_id: string | null;
  checkout_url: string | null;
  created_at: Date;
  reconcile_until: Date;
  next_check_at: Date;
  failures: number;
  search_offset: number;
}

@Injectable()
export class CampaignCheckoutService {
  private readonly logger = new Logger(CampaignCheckoutService.name);
  constructor(
    private readonly db: DataSource,
    private readonly finance: CampaignFinanceService,
    @Inject(CAMPAIGN_SANDBOX_CONFIG)
    readonly config: CampaignSandboxConfig | null,
    @Inject(CAMPAIGN_SANDBOX_GATEWAY)
    private readonly gateway: CampaignSandboxGateway | null,
  ) {}

  sandbox() {
    if (!this.config || !this.gateway) {
      throw new DomainError(
        "CAMPAIGN_SANDBOX_DISABLED",
        "El checkout de prueba no está disponible.",
        undefined,
        503,
      );
    }
    return { config: this.config, gateway: this.gateway };
  }

  async ensureSeller() {
    const { gateway, config } = this.sandbox();
    if (!config.shared) return;
    try {
      await gateway.verifySeller();
      if (!config.sellerId) throw new Error();
    } catch {
      throw new DomainError("CAMPAIGN_SELLER_UNAVAILABLE", "No pudimos verificar la cuenta de la campaña.", undefined, 503);
    }
  }

  async create(token: string) {
    const { config, gateway } = this.sandbox();
    if (config.live && !liveCampaignIntakeEnabled()) {
      throw new DomainError("CAMPAIGN_CHECKOUT_DISABLED", "Las donaciones online no están habilitadas.", undefined, 503);
    }
    await this.ensureSeller();
    const prepared = await this.db.transaction(async (manager) => {
      const donation = await this.privateDonation(manager, token);
      await campaignLock(manager, { id: donation.campaignId });
      const current = await manager.findOneByOrFail(CampaignDonation, {
        id: donation.id,
      });
      if (!current.expiresAt || current.expiresAt <= new Date()) {
        throw new DomainError(
          "CAMPAIGN_CHECKOUT_EXPIRED",
          "La intención ya venció.",
          undefined,
          410,
        );
      }
      if (
        !Number.isSafeInteger(
          current.amountInCents / current.unitAmountInCents,
        ) ||
        current.amountInCents < current.unitAmountInCents
      ) {
        throw new DomainError(
          "CAMPAIGN_CHECKOUT_SNAPSHOT_INVALID",
          "La intención requiere revisión.",
        );
      }
      if (current.creditedAt) {
        throw new DomainError(
          "CAMPAIGN_ALREADY_CREDITED",
          "El aporte ya se acreditó.",
        );
      }
      const existing = await this.find(manager, current.id);
      if (existing) {
        if (existing.seller_id !== config.sellerId)
          throw new DomainError(
            "CAMPAIGN_CHECKOUT_SELLER_CHANGED",
            "El checkout requiere revisión.",
          );
        return { existing, donation: current };
      }
      await manager.query(
        `
        INSERT INTO campaign_checkouts(donation_id, external_reference, seller_id, state, next_check_at, reconcile_until)
        VALUES ($1,$2,$3,'CREATING',now() + interval '1 minute',now() + interval '60 days')
      `,
        [current.id, campaignReference(current.id), config.sellerId],
      );
      return { existing: null, donation: current };
    });
    if (prepared.existing)
      return this.response(prepared.existing, prepared.donation);
    const donation = prepared.donation;
    try {
      const preference = await gateway.create({
        body: {
          external_reference: campaignReference(donation.id),
          notification_url: config.webhookUrl,
          back_urls: {
            success: config.returnUrl,
            pending: config.returnUrl,
            failure: config.returnUrl,
          },
          auto_return: "approved",
          expires: true,
          expiration_date_from: donation.createdAt.toISOString(),
          expiration_date_to: donation.expiresAt!.toISOString(),
          items: [
            {
              id: "gatarsis-heart",
              title: "Corazón solidario Gatarsis",
              quantity: donation.amountInCents / donation.unitAmountInCents,
              currency_id: donation.currency,
              unit_price: centsToMercadoPagoAmount(donation.unitAmountInCents),
            },
          ],
        },
      });
      const result = await this.savePreference(donation, preference);
      return this.response(result, donation);
    } catch {
      await this.db.query(
        `
        UPDATE campaign_checkouts SET state='REVIEW', last_error='PREFERENCE_UNCERTAIN', next_check_at=now()
        WHERE donation_id=$1 AND state='CREATING'
      `,
        [donation.id],
      );
      this.logger.warn({
        step: "campaign_preference_uncertain",
        donationId: donation.id,
      });
      return this.response(
        await this.find(this.db.manager, donation.id),
        donation,
      );
    }
  }

  async status(token: string) {
    this.sandbox();
    const donation = await this.privateDonation(this.db.manager, token);
    const local = await this.finance.status(token);
    const checkout = await this.find(this.db.manager, donation.id);
    const [latest]: { provider_status: string; reason: string | null }[] =
      await this.db.query(
        `
      SELECT provider_status, reason FROM campaign_provider_payments
      WHERE donation_id=$1
      ORDER BY (financial_entry_id IS NOT NULL AND reason IS NULL) DESC,
        provider_updated_at DESC, provider_payment_id DESC LIMIT 1
    `,
        [donation.id],
      );
    const [flags]: { reviewed: boolean }[] = await this.db.query(
      "SELECT EXISTS (SELECT 1 FROM campaign_provider_payments WHERE donation_id=$1 AND reason IS NOT NULL) AS reviewed",
      [donation.id],
    );
    return {
      ...local,
      checkoutState: checkout?.state ?? "NOT_STARTED",
      paymentState: !latest
        ? "NO_PAYMENT"
        : latest.reason
          ? "IN_REVIEW"
          : latest.provider_status.toUpperCase(),
      requiresReview: flags.reviewed || checkout?.state === "REVIEW",
    };
  }

  async find(
    manager: EntityManager,
    donationId: string,
  ): Promise<SandboxCheckout | null> {
    const [row] = await manager.query(
      "SELECT * FROM campaign_checkouts WHERE donation_id=$1",
      [donationId],
    );
    return row ?? null;
  }

  async recover(row: SandboxCheckout, donation: CampaignDonation) {
    const { gateway } = this.sandbox();
    if (row.state === "READY") return row;
    const preferences = await gateway.findPreferences(row.external_reference);
    if (preferences.length !== 1) {
      throw new Error("Campaign preference recovery needs review");
    }
    return this.savePreference(donation, preferences[0]);
  }

  async claim(limit: number) {
    await this.ensureSeller();
    const { config } = this.sandbox();
    const lease = new Date(Date.now() + leaseMs);
    const rows: SandboxCheckout[] = await this.db.query(
      `
      WITH due AS (
        SELECT donation_id FROM campaign_checkouts
        WHERE seller_id=$1 AND next_check_at <= now() AND reconcile_until > now()
        ORDER BY next_check_at LIMIT $2 FOR UPDATE SKIP LOCKED
      ), claimed AS (
        UPDATE campaign_checkouts c SET next_check_at=$3
        FROM due WHERE c.donation_id=due.donation_id RETURNING c.*
      ) SELECT * FROM claimed
    `,
      [config.sellerId, limit, lease],
    );
    return { rows, lease };
  }

  async completeCheck(
    row: SandboxCheckout,
    lease: Date,
    error: boolean,
    nextOffset: number,
  ) {
    const failures = error ? row.failures + 1 : 0;
    const age = Date.now() - row.created_at.getTime();
    const intervalMs = error
      ? Math.min(12 * 3_600_000, 60_000 * 2 ** Math.min(failures, 10))
      : nextOffset > 0
        ? 15_000
        : age < 3_600_000
          ? 3 * 60_000
          : age < day
            ? 30 * 60_000
            : 12 * 3_600_000;
    await this.db.query(
      `
      UPDATE campaign_checkouts SET next_check_at=$3, failures=$4,
        last_error=$5, search_offset=$6 WHERE donation_id=$1 AND next_check_at=$2
    `,
      [
        row.donation_id,
        lease,
        new Date(Date.now() + intervalMs),
        failures,
        error ? "RECONCILIATION_RETRY" : null,
        nextOffset,
      ],
    );
  }

  private async savePreference(
    donation: CampaignDonation,
    preference: CampaignRemotePreference,
  ) {
    const { config } = this.sandbox();
    const url = preference.init_point && checkoutUrl(preference.init_point);
    const [item] = preference.items ?? [];
    if (
      !preference.id ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(preference.id) ||
      !url ||
      providerId(preference.collector_id) !== config.sellerId ||
      preference.external_reference !== campaignReference(donation.id) ||
      preference.items?.length !== 1 ||
      item?.quantity !== donation.amountInCents / donation.unitAmountInCents ||
      exactProviderCents(item?.unit_price) !== donation.unitAmountInCents ||
      item?.currency_id !== donation.currency
    ) {
      throw new Error("Campaign preference confirmation was inconsistent");
    }
    await this.db.query(
      `
      UPDATE campaign_checkouts SET state='READY', preference_id=$2, checkout_url=$3, last_error=NULL
      WHERE donation_id=$1 AND seller_id=$4 AND state <> 'READY'
    `,
      [donation.id, preference.id, url, config.sellerId],
    );
    const existing = await this.find(this.db.manager, donation.id);
    if (existing?.preference_id !== preference.id)
      throw new Error("Another campaign preference is registered");
    return existing;
  }

  private async privateDonation(manager: EntityManager, token: string) {
    const donation =
      /^[a-f0-9]{64}$/.test(token) &&
      (await manager.findOneBy(CampaignDonation, {
        tokenHash: sha(token),
        origin: DonationOrigin.ONLINE,
        createdAt: MoreThan(new Date(Date.now() - 60 * day)),
      }));
    if (!donation)
      throw new DomainError(
        "DONATION_NOT_FOUND",
        "No encontramos el aporte.",
        undefined,
        404,
      );
    return donation;
  }

  private response(row: SandboxCheckout | null, donation: CampaignDonation) {
    return {
      checkoutState: row?.state ?? "REVIEW",
      checkoutUrl: row?.checkout_url ?? null,
      expiresAt: donation.expiresAt,
      amountInCents: donation.amountInCents,
      currency: donation.currency,
    };
  }
}

import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { DataSource, In } from "typeorm";
import { CampaignDonation } from "../campaigns/campaign.entities";
import { audit, sha } from "../campaigns/campaign.rules";
import { DomainError } from "../common/domain-error";
import { CampaignCheckoutService } from "./campaign-checkout.service";
import { providerId } from "./campaign-provider.rules";
import { campaignInboxProvider } from "./campaign-sandbox.config";
import { CampaignSettlementService } from "./campaign-settlement.service";
import {
  WebhookEvent,
  WebhookEventStatus,
} from "./entities/webhook-event.entity";

const retryDelays = [15, 60, 240, 900, 3600, 10800, 43200];

@Injectable()
export class CampaignPaymentWorker {
  private readonly logger = new Logger(CampaignPaymentWorker.name);
  constructor(
    private readonly db: DataSource,
    private readonly checkout: CampaignCheckoutService,
    private readonly settlement: CampaignSettlementService,
  ) {}

  async receive(
    query: Record<string, unknown>,
    body: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
  ) {
    const { config, gateway } = this.checkout.sandbox();
    const resourceId = providerId(query["data.id"]);
    const xSignature = headers["x-signature"];
    const xRequestId = headers["x-request-id"];
    if (
      !resourceId ||
      typeof xSignature !== "string" ||
      xSignature.length > 300 ||
      typeof xRequestId !== "string" ||
      !xRequestId ||
      xRequestId.length > 150
    ) {
      throw new DomainError(
        "INVALID_CAMPAIGN_NOTIFICATION",
        "La notificación carece de firma verificable.",
        undefined,
        401,
      );
    }
    try {
      gateway.signCheck({ dataId: resourceId, xSignature, xRequestId });
    } catch {
      throw new DomainError(
        "INVALID_CAMPAIGN_NOTIFICATION",
        "La firma de la notificación no es válida.",
        undefined,
        401,
      );
    }
    const data = body.data as { id?: unknown } | undefined;
    if (
      (body.live_mode !== undefined && body.live_mode !== (config.live === true)) ||
      (data?.id != null && providerId(data.id) !== resourceId)
    ) {
      throw new DomainError(
        "CAMPAIGN_NOTIFICATION_MISMATCH",
        "El entorno o recurso de la notificación no coincide.",
        undefined,
        400,
      );
    }
    const topic = (value: unknown) =>
      value === "chargebacks" || value === "topic_chargebacks_wh"
        ? "chargebacks"
        : value === "payment"
          ? "payment"
          : null;
    const type = topic(query.type ?? body.type);
    if (!type) return { received: true };
    if (topic(body.type) && topic(body.type) !== type) {
      throw new DomainError(
        "CAMPAIGN_NOTIFICATION_MISMATCH",
        "El tipo de notificación no coincide.",
        undefined,
        400,
      );
    }
    await this.checkout.ensureSeller();
    const eventId = providerId(body.id) ?? xRequestId;
    await this.db
      .createQueryBuilder()
      .insert()
      .into(WebhookEvent)
      .values({
        provider: campaignInboxProvider(config),
        providerEventId: sha(`${config.live ? config.sellerId + ":" : ""}${type}:${resourceId}:${eventId}`),
        providerResourceId: resourceId,
        type,
        status: WebhookEventStatus.PENDING,
        receivedAt: new Date(),
        payload: { sellerId: config.sellerId },
      })
      .orIgnore()
      .execute();
    return { received: true };
  }

  @Cron("10 * * * * *", {
    name: "campaignSandboxPaymentWorker",
    waitForCompletion: true,
  })
  async run() {
    if (!this.checkout.config) return;
    await this.processInbox();
    await this.recoverPending();
  }

  async processInbox() {
    if (!this.checkout.config) return;
    await this.checkout.ensureSeller();
    const lease = new Date(Date.now() + 180_000);
    const events: {
      id: string;
      provider_resource_id: string;
      type: string;
      attempts: number;
    }[] = await this.db.query(
      `
      WITH due AS (
        SELECT id FROM webhook_events
        WHERE provider=$1 AND payload->>'sellerId'=$3 AND (status='PENDING' OR
          (status IN ('RETRY','PROCESSING') AND next_attempt_at <= now()))
        ORDER BY received_at LIMIT 4 FOR UPDATE SKIP LOCKED
      ), claimed AS (
        UPDATE webhook_events e SET status='PROCESSING', next_attempt_at=$2, updated_at=now()
        FROM due WHERE e.id=due.id RETURNING e.id, e.provider_resource_id, e.type, e.attempts
      ) SELECT * FROM claimed
    `,
      [campaignInboxProvider(this.checkout.config), lease, this.checkout.config.sellerId],
    );
    for (const event of events) {
      const where = {
        id: event.id,
        status: WebhookEventStatus.PROCESSING,
        nextAttemptAt: lease,
      };
      try {
        if (event.type === "chargebacks")
          await this.settlement.readChargeback(event.provider_resource_id);
        else await this.settlement.readPayment(event.provider_resource_id);
        await this.db.getRepository(WebhookEvent).update(where, {
          status: WebhookEventStatus.PROCESSED,
          processedAt: new Date(),
          lastError: null,
          nextAttemptAt: null,
        });
      } catch (error) {
        const reason =
          error instanceof Error && /^[A-Z_]{1,80}$/.test(error.message)
            ? error.message
            : "CAMPAIGN_PROVIDER_OR_PERSISTENCE_RETRY";
        const attempts = event.attempts + 1;
        const delay = retryDelays[attempts - 1];
        await this.db.getRepository(WebhookEvent).update(where, {
          attempts,
          lastError: reason,
          status: delay
            ? WebhookEventStatus.RETRY
            : WebhookEventStatus.DEAD_LETTER,
          nextAttemptAt: delay ? new Date(Date.now() + delay * 1_000) : null,
        });
        this.logger.warn({
          step: "campaign_inbox_retry",
          eventId: event.id,
          attempts,
          reason,
        });
      }
    }
  }

  async recoverPending() {
    if (!this.checkout.config) return;
    const { gateway } = this.checkout.sandbox();
    for (let index = 0; index < 2; index++) {
      const { rows, lease } = await this.checkout.claim(1);
      const [row] = rows;
      if (!row) return;
      let failed = false;
      let pageFailed = false;
      let nextOffset = row.search_offset;
      try {
        const donation = await this.db
          .getRepository(CampaignDonation)
          .findOneByOrFail({ id: row.donation_id });
        await gateway.verifySeller();
        try {
          await this.checkout.recover(row, donation);
        } catch {
          failed = true; // An ambiguous preference still has a searchable external reference.
        }
        const page = await gateway.findPaymentPage(
          row.external_reference,
          row.search_offset,
        );
        for (const id of page.ids) {
          try {
            await this.settlement.readPayment(id, {
              reference: row.external_reference,
            });
          } catch {
            pageFailed = true;
          }
        }
        if (!pageFailed) nextOffset = page.nextOffset;
      } catch {
        pageFailed = true;
      }
      await this.checkout.completeCheck(
        row,
        lease,
        failed || pageFailed,
        nextOffset,
      );
      if (failed || pageFailed)
        this.logger.warn({
          step: "campaign_checkout_reconcile_retry",
          donationId: row.donation_id,
        });
    }
  }

  async retry(id: string, actorId: string) {
    await this.checkout.ensureSeller();
    const { config } = this.checkout.sandbox();
    return this.db.transaction(async (manager) => {
      const [owned] = await manager.query(
        "SELECT id FROM webhook_events WHERE id=$1 AND provider=$2 AND payload->>'sellerId'=$3",
        [id, campaignInboxProvider(config), config.sellerId],
      );
      if (!owned)
        throw new DomainError(
          "CAMPAIGN_EVENT_NOT_FOUND",
          "No encontramos la notificación.",
          undefined,
          404,
        );
      const result = await manager.update(
        WebhookEvent,
        {
          id,
          provider: campaignInboxProvider(config),
          status: In([
            WebhookEventStatus.DEAD_LETTER,
            WebhookEventStatus.RETRY,
          ]),
        },
        {
          status: WebhookEventStatus.RETRY,
          attempts: 0,
          nextAttemptAt: new Date(),
        },
      );
      if (!result.affected)
        throw new DomainError(
          "CAMPAIGN_EVENT_NOT_RETRYABLE",
          "La notificación no admite reintento.",
        );
      await audit(manager, actorId, "CAMPAIGN_WEBHOOK_REQUEUED", id);
      return { queued: true };
    });
  }

  async review(page: number, pageSize: number) {
    await this.checkout.ensureSeller();
    const { config } = this.checkout.sandbox();
    const offset = (page - 1) * pageSize;
    const [payments, inbox, checkouts] = await Promise.all([
      this.db.query(
        `
        SELECT provider_payment_id, donation_id, external_reference, merchant_order_id, amount_in_cents, currency,
          provider_status, reason, financial_entry_id, provider_updated_at FROM campaign_provider_payments
        WHERE seller_id=$1 AND reason IS NOT NULL
        ORDER BY provider_updated_at DESC, provider_payment_id DESC LIMIT $2 OFFSET $3
      `,
        [config.sellerId, pageSize, offset],
      ),
      this.db.query(
        `
        SELECT id, provider_resource_id, type, status, attempts, last_error, next_attempt_at
        FROM webhook_events WHERE provider=$1 AND payload->>'sellerId'=$4 AND status IN ('RETRY','DEAD_LETTER')
        ORDER BY received_at DESC, id LIMIT $2 OFFSET $3
      `,
        [campaignInboxProvider(config), pageSize, offset, config.sellerId],
      ),
      this.db.query(
        `
        SELECT donation_id, state, failures, last_error, reconcile_until
        FROM campaign_checkouts WHERE seller_id=$1
          AND (state <> 'READY' OR last_error IS NOT NULL)
        ORDER BY created_at DESC, donation_id LIMIT $2 OFFSET $3
      `,
        [config.sellerId, pageSize, offset],
      ),
    ]);
    return { page, pageSize, payments, inbox, checkouts };
  }
}

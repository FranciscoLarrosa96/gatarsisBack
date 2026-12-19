import { Injectable } from "@nestjs/common";
import { DataSource, EntityManager, In } from "typeorm";
import { CampaignFinanceService } from "../campaigns/campaign-finance.service";
import {
  AdjustmentKind,
  CampaignDonation,
  CampaignFinancialEntry,
  EntryKind,
} from "../campaigns/campaign.entities";
import { sha } from "../campaigns/campaign.rules";
import {
  CampaignCheckoutService,
  SandboxCheckout,
} from "./campaign-checkout.service";
import {
  CampaignRemoteChargeback,
  CampaignRemotePayment,
  CampaignRemoteRefund,
} from "./campaign-sandbox.gateway";
import {
  exactProviderCents,
  isCampaignReference,
  providerDate,
  providerId,
  refundStatus,
} from "./campaign-provider.rules";

type Refund = { id: string; cents: number; effectiveAt: Date };
type PaymentSnapshot = {
  id: string;
  currency: string;
  cents: number;
  revision: Date;
  approvedAt: Date | null;
  reference: string | null;
  status: string;
  detail: string | null;
  merchantId: string | null;
};
type PreviousPayment = {
  provider_updated_at: Date;
  provider_status: string;
  status_detail: string | null;
  donation_id: string | null;
  amount_in_cents: number;
  currency: string;
  external_reference: string | null;
  financial_entry_id: string | null;
};
type CheckedPayment = {
  snapshot: PaymentSnapshot;
  checkout: SandboxCheckout | null;
  problem: string | null;
  retry: boolean;
  refunds: Refund[];
  chargeback?: CampaignRemoteChargeback;
  fees: number | null;
  net: number | null;
};

@Injectable()
export class CampaignSettlementService {
  constructor(
    private readonly db: DataSource,
    private readonly finance: CampaignFinanceService,
    private readonly checkouts: CampaignCheckoutService,
  ) {}

  async readPayment(
    id: string,
    options: { reference?: string; chargeback?: CampaignRemoteChargeback } = {},
  ) {
    const { config, gateway } = this.checkouts.sandbox();
    await gateway.verifySeller();
    const remote = await gateway.getPayment(id);
    // Only the authenticated provider response can identify a shared-account payment.
    if (config.shared && !isCampaignReference(remote.external_reference)) return;
    const live = config.live === true;
    const snapshot = this.snapshot(id, remote, config.sellerId, live);
    const [checkout]: SandboxCheckout[] = await this.db.query(
      "SELECT * FROM campaign_checkouts WHERE external_reference=$1 AND seller_id=$2",
      [snapshot.reference, config.sellerId],
    );
    const checked: CheckedPayment = {
      snapshot,
      checkout: checkout ?? null,
      problem: null,
      retry: false,
      refunds: [],
      chargeback: options.chargeback,
      fees: null,
      net: null,
    };
    if (
      !checkout ||
      (options.reference && snapshot.reference !== options.reference)
    ) {
      checked.problem = "REFERENCE_UNRESOLVED";
      // No verified link to a campaign checkout.
      checked.checkout = null;
    } else if (this.hasPrincipal(snapshot)) {
      await this.checkPrincipalEvidence(checked, remote);
    }
    await this.db.transaction((manager) =>
      this.apply(manager, config.sellerId, live, checked),
    );
    if (checked.retry)
      throw new Error(checked.problem ?? "CAMPAIGN_EVIDENCE_RETRY");
  }

  async readChargeback(id: string) {
    const { gateway } = this.checkouts.sandbox();
    await gateway.verifySeller();
    const dispute = await gateway.chargeback(id);
    if (
      providerId(dispute.id) !== id ||
      !dispute.payments?.length ||
      dispute.payments.length > 20
    ) {
      throw new Error("CAMPAIGN_CHARGEBACK_RESOURCE_UNVERIFIED");
    }
    for (const value of dispute.payments) {
      const paymentId = providerId(value);
      if (!paymentId) throw new Error("CAMPAIGN_CHARGEBACK_PAYMENT_INVALID");
      await this.readPayment(paymentId, { chargeback: dispute });
    }
  }

  private snapshot(
    id: string,
    remote: CampaignRemotePayment,
    seller: string,
    live: boolean,
  ): PaymentSnapshot {
    if (
      providerId(remote.id) !== id ||
      providerId(remote.collector_id) !== seller ||
      remote.live_mode !== live
    ) {
      throw new Error("CAMPAIGN_PAYMENT_ENVIRONMENT_OR_ACCOUNT_MISMATCH");
    }
    const cents = exactProviderCents(remote.transaction_amount);
    const revision = providerDate(remote.date_last_updated);
    if (
      !cents ||
      !revision ||
      !remote.status ||
      !/^[a-z_]{1,32}$/.test(remote.status) ||
      !remote.currency_id ||
      !/^[A-Z]{3}$/.test(remote.currency_id)
    ) {
      throw new Error("CAMPAIGN_PAYMENT_RESOURCE_INCOMPLETE");
    }
    return {
      id,
      cents,
      revision,
      status: remote.status,
      currency: remote.currency_id,
      detail:
        typeof remote.status_detail === "string"
          ? remote.status_detail.slice(0, 80)
          : null,
      approvedAt: providerDate(remote.date_approved),
      reference:
        typeof remote.external_reference === "string" &&
        remote.external_reference.length <= 200
          ? remote.external_reference
          : null,
      merchantId: providerId(remote.order?.id),
    };
  }

  private hasPrincipal(s: PaymentSnapshot) {
    return (
      s.status === "approved" ||
      ["refunded", "charged_back", "in_mediation"].includes(s.status)
    );
  }

  private async checkPrincipalEvidence(
    checked: CheckedPayment,
    remote: CampaignRemotePayment,
  ) {
    const { snapshot: s, checkout } = checked;
    const { gateway } = this.checkouts.sandbox();
    if (!s.approvedAt || !s.merchantId || checkout?.state !== "READY") {
      checked.problem = "CHECKOUT_CORRELATION_PENDING";
      checked.retry = true;
      return;
    }
    let order;
    try {
      order = await gateway.merchantOrder(s.merchantId);
    } catch {
      checked.problem = "MERCHANT_ORDER_LOOKUP_PENDING";
      checked.retry = true;
      return;
    }
    if (
      providerId(order.id) !== s.merchantId ||
      providerId(order.collector?.id) !== checkout.seller_id ||
      order.preference_id !== checkout.preference_id ||
      order.external_reference !== checkout.external_reference ||
      !order.payments?.some((payment) => providerId(payment.id) === s.id)
    ) {
      checked.problem = "MERCHANT_ORDER_MISMATCH";
      return;
    }
    const reportedRefund = exactProviderCents(
      remote.transaction_amount_refunded,
    );
    if (
      refundStatus(s.status, s.detail ?? undefined) ||
      (reportedRefund ?? 0) > 0
    ) {
      try {
        checked.refunds = this.refundEvidence(
          s,
          await gateway.refunds(s.id),
          reportedRefund,
        );
      } catch {
        checked.problem = "REFUND_EVIDENCE_PENDING";
        checked.retry = true;
      }
    }
    if (
      s.status === "approved" &&
      !checked.problem &&
      checked.refunds.length === 0
    ) {
      const fees = remote.fee_details
        ?.filter((fee) => fee.fee_payer === "collector")
        .map((fee) => exactProviderCents(fee.amount));
      checked.fees =
        fees?.length && fees.every((fee) => fee !== null)
          ? fees.reduce((total, fee) => total + fee!, 0)
          : null;
      checked.net = exactProviderCents(
        remote.transaction_details?.net_received_amount,
      );
    }
  }

  private refundEvidence(
    s: PaymentSnapshot,
    list: CampaignRemoteRefund[],
    reportedRefund: number | null,
  ): Refund[] {
    const evidence = new Map<string, Refund>();
    for (const item of list) {
      if (item.status !== "approved") continue;
      const id = providerId(item.id);
      const cents = exactProviderCents(item.amount);
      const effectiveAt = providerDate(item.date_created);
      if (
        !id ||
        !cents ||
        !effectiveAt ||
        providerId(item.payment_id) !== s.id ||
        (evidence.has(id) && evidence.get(id)!.cents !== cents)
      ) {
        throw new Error("CAMPAIGN_REFUND_RESOURCE_UNVERIFIED");
      }
      evidence.set(id, { id, cents, effectiveAt });
    }
    const total = [...evidence.values()].reduce(
      (sum, refund) => sum + refund.cents,
      0,
    );
    const expected = s.status === "refunded" ? s.cents : reportedRefund;
    if (
      !expected ||
      total !== expected ||
      total > s.cents ||
      (reportedRefund !== null && total !== reportedRefund)
    ) {
      throw new Error("CAMPAIGN_REFUND_TOTAL_MISMATCH");
    }
    return [...evidence.values()].sort(
      (a, b) =>
        a.effectiveAt.getTime() - b.effectiveAt.getTime() ||
        a.id.localeCompare(b.id),
    );
  }

  private async apply(
    manager: EntityManager,
    seller: string,
    live: boolean,
    checked: CheckedPayment,
  ) {
    const { snapshot: s, checkout } = checked;
    // Webhook and polling can fetch together. Recheck the version under this payment lock.
    await manager.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [`campaign-sandbox:${seller}:${s.id}`],
    );
    const [previous]: PreviousPayment[] = await manager.query(
      "SELECT * FROM campaign_provider_payments WHERE seller_id=$1 AND provider_payment_id=$2",
      [seller, s.id],
    );
    if (
      previous &&
      (previous.provider_updated_at > s.revision ||
        (previous.provider_updated_at.getTime() === s.revision.getTime() &&
          (previous.provider_status !== s.status ||
            previous.status_detail !== s.detail)))
    ) {
      checked.retry = false;
      return;
    }
    const donation =
      checkout &&
      (await manager.findOneBy(CampaignDonation, { id: checkout.donation_id }));
    if (
      previous &&
      (previous.amount_in_cents !== s.cents ||
        previous.currency !== s.currency ||
        (previous.donation_id && previous.donation_id !== donation?.id))
    ) {
      await manager.query(
        "UPDATE campaign_provider_payments SET reason='PAYMENT_ID_EVIDENCE_CONFLICT' WHERE seller_id=$1 AND provider_payment_id=$2",
        [seller, s.id],
      );
      checked.retry = false;
      return;
    }
    if (previous?.financial_entry_id && !this.hasPrincipal(s)) {
      checked.retry = false;
      return;
    }
    let entryId = previous?.financial_entry_id ?? null;
    let problem = checked.problem;
    if (donation && this.hasPrincipal(s) && !checked.retry) {
      // A final dispute requires corroborating evidence before a first credit can be exposed.
      const caseEvidence = checked.chargeback;
      const trustworthyCase =
        providerId(caseEvidence?.id) &&
        caseEvidence?.payments?.length === 1 &&
        providerId(caseEvidence.payments[0]) === s.id &&
        caseEvidence.currency === s.currency &&
        (exactProviderCents(caseEvidence.amount) ?? 0) > 0 &&
        (exactProviderCents(caseEvidence.amount) ?? 0) <= s.cents &&
        ((s.detail === "settled" && caseEvidence.coverage_applied === false) ||
          (s.detail === "reimbursed" &&
            caseEvidence.coverage_applied === true));
      const unseenDispute =
        s.status === "charged_back" &&
        s.detail !== "in_process" &&
        !entryId &&
        (!trustworthyCase || checked.refunds.length > 0);
      if (unseenDispute && !problem) {
        problem = "CHARGEBACK_EVIDENCE_PENDING";
        checked.retry = true;
      } else {
        const entry = await this.finance.applyVerifiedPayment(
          {
            campaignId: donation.campaignId,
            donationId: donation.id,
            paymentId: `mp-${live ? "live" : "test"}:${seller}:${s.id}`,
            amountInCents: s.cents,
            currency: s.currency,
            confirmedAt: s.approvedAt ?? s.revision,
            ...(problem ? { reviewReason: problem } : {}),
          },
          manager,
        );
        entryId = entry.id;
        problem = entry.reason ?? problem;
        if (entry.kind === EntryKind.CREDIT && !problem) {
          problem = await this.applyLosses(manager, donation, entry, checked);
          if (!problem) await this.recordQuote(manager, entry, checked);
        }
      }
    }
    await manager.query(
      `
      INSERT INTO campaign_provider_payments (seller_id,provider_payment_id,donation_id,external_reference,
        merchant_order_id,provider_status,status_detail,provider_updated_at,amount_in_cents,currency,reason,financial_entry_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (seller_id,provider_payment_id) DO UPDATE SET
        donation_id=EXCLUDED.donation_id, external_reference=EXCLUDED.external_reference,
        merchant_order_id=EXCLUDED.merchant_order_id, provider_status=EXCLUDED.provider_status,
        status_detail=EXCLUDED.status_detail, provider_updated_at=EXCLUDED.provider_updated_at,
        reason=EXCLUDED.reason, financial_entry_id=EXCLUDED.financial_entry_id
    `,
      [
        seller,
        s.id,
        donation?.id ?? null,
        s.reference,
        s.merchantId,
        s.status,
        s.detail,
        s.revision,
        s.cents,
        s.currency,
        problem,
        entryId,
      ],
    );
  }

  private async applyLosses(
    manager: EntityManager,
    donation: CampaignDonation,
    credit: CampaignFinancialEntry,
    checked: CheckedPayment,
  ) {
    const s = checked.snapshot;
    const losses = await manager.findBy(CampaignFinancialEntry, {
      campaignId: donation.campaignId,
      donationId: donation.id,
      relatedEntryId: credit.id,
      kind: In([EntryKind.REFUND, EntryKind.CHARGEBACK]),
    });
    const hasChargeback = losses.some(
      (loss) => loss.kind === EntryKind.CHARGEBACK,
    );
    const hasRefund =
      checked.refunds.length > 0 ||
      losses.some((loss) => loss.kind === EntryKind.REFUND);
    const finalChargeback =
      s.status === "charged_back" &&
      (s.detail === "settled" || s.detail === "reimbursed");
    if (hasRefund && (hasChargeback || finalChargeback))
      return "OVERLAPPING_LOSS_REQUIRES_REVIEW";
    for (const refund of checked.refunds) {
      const result = await this.finance.applyVerifiedAdjustment(
        {
          campaignId: donation.campaignId,
          donationId: donation.id,
          kind: AdjustmentKind.REFUND,
          amountInCents: refund.cents,
          currency: s.currency,
          confirmedAt: refund.effectiveAt,
          economicId: `${credit.reference}:refund:${refund.id}`,
          relatedEntryId: credit.id,
        },
        manager,
      );
      if (result.kind === EntryKind.REVIEW)
        return result.reason ?? "REFUND_REQUIRES_REVIEW";
    }
    if (!finalChargeback)
      return s.status === "in_mediation" || s.status === "charged_back"
        ? "DISPUTE_PENDING"
        : null;
    const chargeback = checked.chargeback;
    if (!chargeback && hasChargeback && s.detail === "settled") return null;
    const id = providerId(chargeback?.id);
    const cents = exactProviderCents(chargeback?.amount);
    if (
      !id ||
      chargeback?.payments?.length !== 1 ||
      providerId(chargeback.payments[0]) !== s.id ||
      chargeback.currency !== s.currency ||
      !cents ||
      cents > s.cents
    )
      return "CHARGEBACK_EVIDENCE_PENDING";
    const economicId = `${credit.reference}:chargeback:${id}`;
    if (s.detail === "reimbursed" && chargeback.coverage_applied === true) {
      const loss = losses.find((item) => item.reference === economicId);
      if (!loss) return null;
      if (loss.amountInCents !== cents)
        return "CHARGEBACK_RESTITUTION_MISMATCH";
      const change = await this.finance.applyVerifiedAdjustment(
        {
          campaignId: donation.campaignId,
          donationId: donation.id,
          kind: AdjustmentKind.RESTORE,
          amountInCents: cents,
          currency: s.currency,
          confirmedAt: s.revision,
          economicId: `${economicId}:restore`,
          relatedEntryId: loss.id,
        },
        manager,
      );
      return change.kind === EntryKind.REVIEW ? change.reason : null;
    }
    if (s.detail !== "settled" || chargeback.coverage_applied !== false)
      return "CHARGEBACK_EVIDENCE_PENDING";
    const change = await this.finance.applyVerifiedAdjustment(
      {
        campaignId: donation.campaignId,
        donationId: donation.id,
        kind: AdjustmentKind.CHARGEBACK,
        amountInCents: cents,
        currency: s.currency,
        confirmedAt: s.revision,
        economicId,
        relatedEntryId: credit.id,
      },
      manager,
    );
    return change.kind === EntryKind.REVIEW ? change.reason : null;
  }

  private async recordQuote(
    manager: EntityManager,
    credit: CampaignFinancialEntry,
    checked: CheckedPayment,
  ) {
    const fees =
      checked.fees !== null && checked.fees <= credit.amountInCents
        ? checked.fees
        : null;
    const net =
      checked.net !== null && checked.net <= credit.amountInCents
        ? checked.net
        : null;
    if (fees === null && net === null) return;
    const latest = await manager.findOne(CampaignFinancialEntry, {
      where: {
        campaignId: credit.campaignId,
        relatedEntryId: credit.id,
        kind: EntryKind.RECONCILIATION,
      },
      order: { revision: "DESC" },
    });
    if (
      latest &&
      (latest.actorId ||
        latest.fullySettled ||
        latest.settledInCents !== null ||
        (latest.feesInCents === fees && latest.netInCents === net))
    )
      return;
    const revision = (latest?.revision ?? 0) + 1;
    const key = sha(`sandbox-quote:${credit.id}:${revision}`);
    await manager.save(
      manager.create(CampaignFinancialEntry, {
        campaignId: credit.campaignId,
        donationId: credit.donationId,
        relatedEntryId: credit.id,
        kind: EntryKind.RECONCILIATION,
        source: "PROVIDER_QUOTE",
        currency: credit.currency,
        amountInCents: 0,
        effectiveAt: checked.snapshot.revision,
        requestKey: key,
        requestHash: key,
        reference: credit.reference,
        feesInCents: fees,
        netInCents: net,
        settledInCents: null,
        fullySettled: false,
        revision,
      }),
    );
  }
}

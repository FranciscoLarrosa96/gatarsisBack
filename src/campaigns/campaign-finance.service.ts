import { randomUUID } from "node:crypto";
import { HttpStatus, Injectable } from "@nestjs/common";
import { DataSource, EntityManager, In } from "typeorm";
import { DomainError } from "../common/domain-error";
import {
  AdjustmentDto,
  CreateIntentDto,
  ManualDonationDto,
  ReconcileEntryDto,
} from "./campaign.dto";
import {
  AdjustmentKind,
  Campaign,
  CampaignDonation,
  CampaignFinancialEntry,
  CampaignHeart,
  CampaignStatus,
  DonationOrigin,
  ModerationStatus,
  EntryKind,
} from "./campaign.entities";
import {
  acceptingDonations,
  audit,
  campaignKey,
  campaignLock,
  equalReplay,
  findDonation,
  hashInput,
  recognition,
  sha,
  statusToken,
  validateMoney,
} from "./campaign.rules";
import { assignAfterMovement } from "./campaign-heart-assignment";

type EntryDetails = Pick<
  CampaignFinancialEntry,
  "kind" | "source" | "amountInCents" | "currency" | "effectiveAt"
> &
  Partial<
    Pick<
      CampaignFinancialEntry,
      | "economicKey"
      | "relatedEntryId"
      | "reference"
      | "reason"
      | "feesInCents"
      | "netInCents"
      | "settledInCents"
      | "fullySettled"
      | "revision"
    >
  >;
type PaymentEvidence = {
  campaignId: string;
  donationId?: string;
  paymentId: string;
  currency: string;
  amountInCents: number;
  confirmedAt: Date;
  reviewReason?: string;
};
type ReversalEvidence = {
  campaignId: string;
  donationId: string;
  economicId: string;
  kind: AdjustmentKind;
  amountInCents: number;
  currency: string;
  confirmedAt: Date;
  relatedEntryId?: string;
};

@Injectable()
export class CampaignFinanceService {
  constructor(private readonly db: DataSource) {}

  admit(slug: string, input: CreateIntentDto, header?: string) {
    const key = campaignKey(header);
    const requestKey = sha(key);
    const preferences = recognition(input.recognition);
    const requestHash = hashInput([input.quantity, preferences]);
    return this.db.transaction(async (manager) => {
      const campaign = await campaignLock(manager, { slug });
      if (campaign.status === CampaignStatus.DRAFT) {
        throw new DomainError(
          "CAMPAIGN_NOT_FOUND",
          "No encontramos la campaña.",
          undefined,
          HttpStatus.NOT_FOUND,
        );
      }
      const existing = await manager.findOneBy(CampaignDonation, {
        campaignId: campaign.id,
        origin: DonationOrigin.ONLINE,
        requestKey,
      });
      if (existing) {
        equalReplay(existing.requestHash, requestHash);
        return {
          ...this.donationStatus(existing),
          publicToken: statusToken(existing.id, key),
        };
      }
      const now = new Date();
      if (!acceptingDonations(campaign, now)) {
        throw new DomainError(
          "CAMPAIGN_NOT_ACCEPTING_DONATIONS",
          "La campaña no está recibiendo nuevos aportes.",
        );
      }
      const amountInCents = input.quantity * campaign.unitAmountInCents;
      validateMoney(amountInCents);
      const id = randomUUID();
      const publicToken = statusToken(id, key);
      const donation = await manager.save(
        manager.create(CampaignDonation, {
          ...preferences,
          moderation: preferences.publishMessage
            ? ModerationStatus.APPROVED
            : preferences.moderation,
          id,
          campaignId: campaign.id,
          origin: DonationOrigin.ONLINE,
          method: null,
          reference: null,
          amountInCents,
          currency: campaign.currency,
          unitAmountInCents: campaign.unitAmountInCents,
          balanceInCents: 0,
          requestKey,
          requestHash,
          tokenHash: sha(publicToken),
          creditedAt: null,
          expiresAt: new Date(now.getTime() + 30 * 60_000),
        }),
      );
      return { ...this.donationStatus(donation), publicToken };
    });
  }

  status(token: string) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      const donation = /^[a-f0-9]{64}$/.test(token)
        ? await manager.findOneBy(CampaignDonation, { tokenHash: sha(token) })
        : null;
      if (!donation)
        throw new DomainError(
          "DONATION_NOT_FOUND",
          "No encontramos el aporte.",
          undefined,
          HttpStatus.NOT_FOUND,
        );
      const hearts = await manager.find(CampaignHeart, {
        where: {
          campaignId: donation.campaignId,
          donationId: donation.id,
          active: true,
        },
        select: ["number"],
        order: { number: "ASC" },
      });
      return {
        ...this.donationStatus(donation),
        heartNumbers: hearts.map((heart) => Number(heart.number)),
      };
    });
  }

  registerManual(
    campaignId: string,
    input: ManualDonationDto,
    actorId: string,
    header?: string,
  ) {
    const requestKey = sha(campaignKey(header));
    const recordedAt = new Date(input.occurredAt);
    const preferences = recognition(input.recognition);
    const reference = input.reference?.trim() || null;
    const requestHash = hashInput([
      input.amountInCents,
      input.method,
      reference,
      recordedAt,
      preferences,
    ]);
    return this.db.transaction(async (manager) => {
      const campaign = await campaignLock(manager, { id: campaignId });
      const existing = await manager.findOneBy(CampaignDonation, {
        campaignId,
        origin: DonationOrigin.MANUAL,
        requestKey,
      });
      if (existing) {
        equalReplay(existing.requestHash, requestHash);
        return this.adminDonation(existing);
      }
      const now = new Date();
      const dateInside =
        (!campaign.startsAt || recordedAt >= campaign.startsAt) &&
        (!campaign.endsAt || recordedAt < campaign.endsAt) &&
        recordedAt <= now;
      if (
        campaign.status === CampaignStatus.DRAFT ||
        !dateInside ||
        (campaign.closedAt !== null && recordedAt > campaign.closedAt)
      ) {
        throw new DomainError(
          "INVALID_MANUAL_DONATION_DATE",
          "El aporte externo debe corresponder al período de la campaña.",
        );
      }
      if (
        reference &&
        (await manager.existsBy(CampaignDonation, {
          campaignId,
          method: input.method,
          reference,
        }))
      ) {
        throw new DomainError(
          "MANUAL_REFERENCE_ALREADY_RECORDED",
          "La referencia ya está registrada para ese medio.",
        );
      }
      return this.creditManual(
        manager,
        campaign,
        input,
        actorId,
        requestKey,
        requestHash,
        recordedAt,
        reference,
        {
          ...preferences,
          moderation: preferences.publishMessage
            ? ModerationStatus.APPROVED
            : preferences.moderation,
        },
      );
    });
  }

  // Internal ingress for already verified provider evidence. Phase 3 owns retrieval and normalization.
  applyVerifiedPayment(evidence: PaymentEvidence, transaction?: EntityManager) {
    validateMoney(evidence.amountInCents);
    this.validateEvidence(
      evidence.paymentId,
      evidence.currency,
      evidence.confirmedAt,
    );
    const apply = async (manager: EntityManager) => {
      const campaign = await campaignLock(manager, { id: evidence.campaignId });
      const economicKey = `payment:${evidence.paymentId}`;
      await this.lockEconomicIdentity(manager, economicKey);
      const existing = await manager.findOneBy(CampaignFinancialEntry, {
        source: "PROVIDER",
        economicKey,
      });
      if (existing) {
        if (existing.campaignId !== campaign.id)
          throw new DomainError(
            "PROVIDER_PAYMENT_CAMPAIGN_CONFLICT",
            "El cobro ya está registrado en otra campaña.",
          );
        return existing;
      }
      const donation =
        evidence.donationId &&
        /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(
          evidence.donationId,
        )
          ? await manager.findOneBy(CampaignDonation, {
              campaignId: campaign.id,
              id: evidence.donationId,
              origin: DonationOrigin.ONLINE,
            })
          : null;
      const reason = evidence.reviewReason ?? (!donation
        ? "REFERENCE_UNRESOLVED"
        : donation.creditedAt
          ? "ADDITIONAL_PAYMENT"
          : donation.currency !== evidence.currency ||
              donation.amountInCents !== evidence.amountInCents
            ? "AMOUNT_OR_CURRENCY_MISMATCH"
            : null);
      const entry = await this.append(
        manager,
        campaign,
        donation,
        sha(economicKey),
        hashInput(evidence),
        null,
        {
          kind: reason ? EntryKind.REVIEW : EntryKind.CREDIT,
          source: "PROVIDER",
          economicKey,
          currency: evidence.currency,
          amountInCents: evidence.amountInCents,
          effectiveAt: evidence.confirmedAt,
          reference: evidence.paymentId,
          reason,
        },
      );
      if (donation && !reason)
        await this.applyBalance(manager, campaign, donation, entry);
      return entry;
    };
    return transaction ? apply(transaction) : this.db.transaction(apply);
  }

  // Multiple provider observations of the same economic loss must share economicId.
  applyVerifiedAdjustment(evidence: ReversalEvidence, transaction?: EntityManager) {
    validateMoney(evidence.amountInCents);
    this.validateEvidence(
      evidence.economicId,
      evidence.currency,
      evidence.confirmedAt,
    );
    const apply = async (manager: EntityManager) => {
      const campaign = await campaignLock(manager, { id: evidence.campaignId });
      const donation = await findDonation(
        manager,
        campaign.id,
        evidence.donationId,
      );
      const economicKey = `adjustment:${evidence.economicId}`;
      await this.lockEconomicIdentity(manager, economicKey);
      const existing = await manager.findOneBy(CampaignFinancialEntry, {
        source: "PROVIDER",
        economicKey,
      });
      if (existing) {
        if (
          existing.campaignId !== campaign.id ||
          existing.donationId !== donation.id
        ) {
          throw new DomainError(
            "PROVIDER_MOVEMENT_CONFLICT",
            "El movimiento ya está asociado a otro aporte.",
          );
        }
        return existing;
      }
      if (!donation.creditedAt) {
        throw new DomainError(
          "CAMPAIGN_EVIDENCE_PREREQUISITE",
          "La acreditación debe conciliarse antes del ajuste.",
        );
      }
      const details: EntryDetails = {
        kind: this.adjustmentKind(evidence.kind),
        source: "PROVIDER",
        economicKey,
        amountInCents: evidence.amountInCents,
        currency: evidence.currency,
        effectiveAt: evidence.confirmedAt,
        reference: evidence.economicId,
        relatedEntryId: evidence.relatedEntryId,
      };
      try {
        return await this.adjustInTransaction(
          manager,
          campaign,
          donation,
          sha(economicKey),
          hashInput(evidence),
          null,
          details,
        );
      } catch (error) {
        if (
          !(error instanceof DomainError) ||
          error.getStatus() !== HttpStatus.CONFLICT
        )
          throw error;
        return this.append(
          manager,
          campaign,
          donation,
          sha(economicKey),
          hashInput(evidence),
          null,
          {
            ...details,
            kind: EntryKind.REVIEW,
            relatedEntryId: null,
            reason: error.code,
          },
        );
      }
    };
    return transaction ? apply(transaction) : this.db.transaction(apply);
  }

  adjustManual(
    campaignId: string,
    donationId: string,
    input: AdjustmentDto,
    actorId: string,
    header?: string,
  ) {
    const requestKey = sha(`manual-adjustment:${campaignKey(header)}`);
    const requestHash = hashInput([
      donationId,
      input.kind,
      input.amountInCents,
      input.reference,
      input.reason,
      input.occurredAt,
      input.relatedEntryId ?? null,
    ]);
    return this.db.transaction(async (manager) => {
      const campaign = await campaignLock(manager, { id: campaignId });
      const donation = await findDonation(manager, campaignId, donationId);
      const existing = await this.replay(
        manager,
        campaign.id,
        requestKey,
        requestHash,
      );
      if (existing) return existing;
      if (donation.origin !== DonationOrigin.MANUAL) {
        throw new DomainError(
          "ADJUSTMENT_REQUIRES_PROVIDER_EVIDENCE",
          "El aporte requiere evidencia verificada del proveedor.",
        );
      }
      const economicKey = sha(`manual:${campaignId}:${input.reference}`);
      if (
        await manager.existsBy(CampaignFinancialEntry, {
          source: "MANUAL",
          economicKey,
        })
      ) {
        throw new DomainError(
          "MOVEMENT_ALREADY_RECORDED",
          "Esa operación ya está registrada.",
        );
      }
      return this.adjustInTransaction(
        manager,
        campaign,
        donation,
        requestKey,
        requestHash,
        actorId,
        {
          kind: this.adjustmentKind(input.kind),
          source: "MANUAL",
          economicKey,
          amountInCents: input.amountInCents,
          currency: donation.currency,
          effectiveAt: new Date(input.occurredAt),
          reference: input.reference,
          reason: input.reason,
          relatedEntryId: input.relatedEntryId,
        },
      );
    });
  }

  reconcile(
    campaignId: string,
    entryId: string,
    input: ReconcileEntryDto,
    actorId: string,
    header?: string,
  ) {
    const requestKey = sha(`reconciliation:${campaignKey(header)}`);
    const requestHash = hashInput([
      entryId,
      input.reference,
      input.feesInCents ?? null,
      input.netInCents ?? null,
      input.settledInCents ?? null,
      input.fullySettled,
    ]);
    return this.db.transaction(async (manager) => {
      const campaign = await campaignLock(manager, { id: campaignId });
      const existing = await this.replay(
        manager,
        campaign.id,
        requestKey,
        requestHash,
      );
      if (existing) return existing;
      const entry = await manager.findOneBy(CampaignFinancialEntry, {
        campaignId,
        id: entryId,
        kind: In([
          EntryKind.CREDIT,
          EntryKind.REFUND,
          EntryKind.CHARGEBACK,
          EntryKind.RESTORE,
        ]),
      });
      if (!entry)
        throw new DomainError(
          "FINANCIAL_ENTRY_NOT_FOUND",
          "No encontramos un movimiento conciliable.",
          undefined,
          HttpStatus.NOT_FOUND,
        );
      const latest = await manager.findOne(CampaignFinancialEntry, {
        where: {
          campaignId,
          relatedEntryId: entry.id,
          kind: EntryKind.RECONCILIATION,
        },
        order: { revision: "DESC" },
      });
      const net =
        input.netInCents !== undefined
          ? input.netInCents
          : (latest?.netInCents ?? null);
      const settled =
        input.settledInCents !== undefined
          ? input.settledInCents
          : (latest?.settledInCents ?? null);
      const fees =
        input.feesInCents !== undefined
          ? input.feesInCents
          : (latest?.feesInCents ?? null);
      const signed = [EntryKind.REFUND, EntryKind.CHARGEBACK].includes(
        entry.kind,
      )
        ? -1
        : 1;
      if (
        (input.fullySettled && settled === null) ||
        (net !== null &&
          settled !== null &&
          (input.fullySettled
            ? net !== settled
            : Math.abs(settled) > Math.abs(net))) ||
        (net !== null && net * signed < 0) ||
        (settled !== null && settled * signed < 0)
      ) {
        throw new DomainError(
          "INVALID_SETTLEMENT",
          "El neto o la liquidación reportada no es consistente con el movimiento.",
          undefined,
          HttpStatus.BAD_REQUEST,
        );
      }
      // A release-report row can back at most one sandbox financial movement.
      const providerAccount = /^mp-(test|live):([0-9]+):/.exec(entry.reference ?? "");
      const economicKey = entry.source === "PROVIDER" && providerAccount &&
        (input.fullySettled || input.settledInCents != null)
        ? sha(`campaign-release:${providerAccount[1] === "live" ? "live:" : ""}${providerAccount[2]}:${input.reference}`) : null;
      if (economicKey) {
        await this.lockEconomicIdentity(manager, economicKey);
        const recorded = await manager.findOneBy(CampaignFinancialEntry, { source: "RECONCILIATION", economicKey });
        if (recorded) {
          if (recorded.relatedEntryId !== entry.id) {
            throw new DomainError("SETTLEMENT_EVIDENCE_ALREADY_USED", "La liquidación ya está vinculada a otro movimiento.");
          }
          equalReplay(recorded.requestHash, requestHash);
          return recorded;
        }
      }
      const donation = await findDonation(
        manager,
        campaign.id,
        entry.donationId!,
      );
      return this.append(
        manager,
        campaign,
        donation,
        requestKey,
        requestHash,
        actorId,
        {
          kind: EntryKind.RECONCILIATION,
          source: "RECONCILIATION",
          economicKey,
          currency: entry.currency,
          amountInCents: 0,
          effectiveAt: new Date(),
          relatedEntryId: entry.id,
          reference: input.reference,
          feesInCents: fees,
          netInCents: net,
          settledInCents: settled,
          fullySettled: input.fullySettled,
          revision: (latest?.revision ?? 0) + 1,
        },
      );
    });
  }

  adminDonation(donation: CampaignDonation) {
    const {
      id,
      origin,
      method,
      reference,
      amountInCents,
      balanceInCents,
      currency,
      creditedAt,
      createdAt,
      moderation,
    } = donation;
    return {
      id,
      origin,
      method,
      reference,
      amountInCents,
      balanceInCents,
      currency,
      creditedAt,
      createdAt,
      moderation,
      status: this.donationStatus(donation).status,
      expiresAt: donation.expiresAt,
      heartQuantity: Math.floor(balanceInCents / donation.unitAmountInCents),
      recognition: {
        anonymous: donation.anonymous,
        displayName: donation.displayName,
        message: donation.message,
        publishName: donation.publishName,
        publishMessage: donation.publishMessage,
      },
    };
  }

  private async creditManual(
    manager: EntityManager,
    campaign: Campaign,
    input: ManualDonationDto,
    actorId: string,
    requestKey: string,
    requestHash: string,
    recordedAt: Date,
    reference: string | null,
    preferences: ReturnType<typeof recognition>,
  ) {
    const donation = await manager.save(
      manager.create(CampaignDonation, {
        ...preferences,
        campaignId: campaign.id,
        origin: DonationOrigin.MANUAL,
        method: input.method,
        reference,
        amountInCents: input.amountInCents,
        currency: campaign.currency,
        unitAmountInCents: campaign.unitAmountInCents,
        balanceInCents: 0,
        requestKey,
        requestHash,
        tokenHash: null,
        creditedAt: null,
        expiresAt: null,
      }),
    );
    const entry = await this.append(
      manager,
      campaign,
      donation,
      sha(`manual-credit:${requestKey}`),
      requestHash,
      actorId,
      {
        kind: EntryKind.CREDIT,
        source: "MANUAL",
        amountInCents: input.amountInCents,
        currency: campaign.currency,
        effectiveAt: recordedAt,
        reference,
      },
    );
    await this.applyBalance(manager, campaign, donation, entry);
    return this.adminDonation(donation);
  }

  private async adjustInTransaction(
    manager: EntityManager,
    campaign: Campaign,
    donation: CampaignDonation,
    requestKey: string,
    requestHash: string,
    actorId: string | null,
    details: EntryDetails,
  ) {
    if (
      !donation.creditedAt ||
      details.currency !== donation.currency ||
      details.effectiveAt > new Date()
    ) {
      throw new DomainError(
        "ADJUSTMENT_EVIDENCE_REQUIRES_REVIEW",
        "El ajuste todavía no se puede aplicar al aporte.",
      );
    }
    const credit = await manager.findOneByOrFail(CampaignFinancialEntry, {
      campaignId: campaign.id,
      donationId: donation.id,
      kind: EntryKind.CREDIT,
    });
    if (details.kind === EntryKind.RESTORE) {
      const loss =
        details.relatedEntryId &&
        (await manager.findOneBy(CampaignFinancialEntry, {
          id: details.relatedEntryId,
          campaignId: campaign.id,
          donationId: donation.id,
          kind: In([EntryKind.REFUND, EntryKind.CHARGEBACK]),
        }));
      if (!loss)
        throw new DomainError(
          "RESTORATION_REQUIRES_LOSS",
          "Identificá la pérdida que se restituye.",
        );
      const restored = await manager.sum(
        CampaignFinancialEntry,
        "amountInCents",
        {
          campaignId: campaign.id,
          relatedEntryId: loss.id,
          kind: EntryKind.RESTORE,
        },
      );
      if (
        (restored ?? 0) + details.amountInCents > loss.amountInCents ||
        donation.balanceInCents + details.amountInCents > donation.amountInCents
      ) {
        throw new DomainError(
          "RESTORATION_EXCEEDS_LOSS",
          "La restitución supera la pérdida pendiente.",
        );
      }
    } else {
      if (
        (details.relatedEntryId && details.relatedEntryId !== credit.id) ||
        details.amountInCents > donation.balanceInCents
      ) {
        throw new DomainError(
          "ADJUSTMENT_EXCEEDS_BALANCE",
          "El ajuste supera el saldo disponible o la referencia de crédito no coincide.",
        );
      }
      details.relatedEntryId = credit.id;
    }
    const entry = await this.append(
      manager,
      campaign,
      donation,
      requestKey,
      requestHash,
      actorId,
      details,
    );
    await this.applyBalance(manager, campaign, donation, entry);
    return entry;
  }

  private async applyBalance(
    manager: EntityManager,
    campaign: Campaign,
    donation: CampaignDonation,
    entry: CampaignFinancialEntry,
  ) {
    const incoming =
      entry.kind === EntryKind.CREDIT || entry.kind === EntryKind.RESTORE;
    donation.balanceInCents += incoming
      ? entry.amountInCents
      : -entry.amountInCents;
    if (entry.kind === EntryKind.CREDIT)
      donation.creditedAt = entry.effectiveAt;
    await manager.update(
      CampaignDonation,
      { id: donation.id },
      {
        balanceInCents: donation.balanceInCents,
        creditedAt: donation.creditedAt,
      },
    );
    await assignAfterMovement(manager, campaign, donation, entry);
  }

  private async append(
    manager: EntityManager,
    campaign: Campaign,
    donation: CampaignDonation | null,
    requestKey: string,
    requestHash: string,
    actorId: string | null,
    details: EntryDetails,
  ) {
    const entry = await manager.save(
      manager.create(CampaignFinancialEntry, {
        campaignId: campaign.id,
        donationId: donation?.id ?? null,
        requestKey,
        requestHash,
        actorId,
        ...details,
      }),
    );
    if (actorId) {
      await audit(manager, actorId, `CAMPAIGN_${entry.kind}`, entry.id, {
        campaignId: campaign.id,
        donationId: donation?.id ?? null,
        amountInCents: entry.amountInCents,
      });
    }
    return entry;
  }

  private async replay(
    manager: EntityManager,
    campaignId: string,
    requestKey: string,
    requestHash: string,
  ) {
    const entry = await manager.findOneBy(CampaignFinancialEntry, {
      campaignId,
      requestKey,
    });
    if (entry) equalReplay(entry.requestHash, requestHash);
    return entry;
  }

  private lockEconomicIdentity(manager: EntityManager, key: string) {
    return manager.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [`campaign-provider:${key}`],
    );
  }

  private validateEvidence(id: string, currency: string, date: Date) {
    if (
      !id.trim() ||
      id.length > 200 ||
      !/^[A-Z]{3}$/.test(currency) ||
      !Number.isFinite(date.getTime())
    ) {
      throw new DomainError(
        "INVALID_PAYMENT_EVIDENCE",
        "La evidencia de pago no es válida.",
        undefined,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private adjustmentKind(kind: AdjustmentKind): EntryKind {
    const map: Record<AdjustmentKind, EntryKind> = {
      REFUND: EntryKind.REFUND,
      CHARGEBACK: EntryKind.CHARGEBACK,
      RESTORE: EntryKind.RESTORE,
    };
    return map[kind];
  }

  private donationStatus(donation: CampaignDonation) {
    const status = donation.creditedAt
      ? donation.balanceInCents === 0
        ? "REVERSED"
        : donation.balanceInCents < donation.amountInCents
          ? "PARTIALLY_REVERSED"
          : "CONFIRMED"
      : donation.expiresAt && donation.expiresAt <= new Date()
        ? "EXPIRED"
        : "PENDING";
    return {
      status,
      quantity: Math.floor(donation.amountInCents / donation.unitAmountInCents),
      amountInCents: donation.amountInCents,
      balanceInCents: donation.balanceInCents,
      unitAmountInCents: donation.unitAmountInCents,
      currency: donation.currency,
      expiresAt: donation.expiresAt,
    };
  }
}

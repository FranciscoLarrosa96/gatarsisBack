import { HttpStatus, Injectable } from "@nestjs/common";
import { DataSource, QueryFailedError } from "typeorm";
import { DomainError } from "../common/domain-error";
import {
  CreateCampaignDto,
  DedicationDto,
  EditCampaignDto,
  ModerateDonationDto,
  PageDto,
} from "./campaign.dto";
import {
  Campaign,
  CampaignAction,
  CampaignDonation,
  CampaignStatus,
  DonationOrigin,
  ModerationStatus,
} from "./campaign.entities";
import { audit, campaignLock, findDonation } from "./campaign.rules";

const transitions: Record<
  CampaignAction,
  { from: CampaignStatus[]; to: CampaignStatus }
> = {
  publish: { from: [CampaignStatus.DRAFT], to: CampaignStatus.ACTIVE },
  pause: { from: [CampaignStatus.ACTIVE], to: CampaignStatus.PAUSED },
  resume: { from: [CampaignStatus.PAUSED], to: CampaignStatus.ACTIVE },
  close: {
    from: [CampaignStatus.ACTIVE, CampaignStatus.PAUSED],
    to: CampaignStatus.CLOSED,
  },
};

@Injectable()
export class CampaignManagementService {
  constructor(private readonly db: DataSource) {}

  list({ page, pageSize }: PageDto) {
    return this.db
      .getRepository(Campaign)
      .findAndCount({
        order: { createdAt: "DESC", id: "ASC" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      })
      .then(([items, totalCount]) => ({ page, pageSize, totalCount, items }));
  }

  async detail(id: string) {
    return this.find({ id });
  }

  bySlug(slug: string) {
    return this.find({ slug });
  }

  private async find(criteria: { id: string } | { slug: string }) {
    const campaign = await this.db.getRepository(Campaign).findOneBy(criteria);
    if (!campaign)
      throw new DomainError(
        "CAMPAIGN_NOT_FOUND",
        "No encontramos la campaña.",
        undefined,
        HttpStatus.NOT_FOUND,
      );
    return campaign;
  }

  async create(input: CreateCampaignDto, actorId: string) {
    if (
      !input.slug ||
      !input.title ||
      !input.fundsPurpose ||
      !input.surplusPurpose ||
      input.unitAmountInCents === undefined ||
      input.heartGoal === undefined ||
      input.netGoalInCents === undefined
    ) {
      throw new DomainError(
        "MISSING_CAMPAIGN_TERMS",
        "Completá los datos y objetivos de la campaña.",
        undefined,
        HttpStatus.BAD_REQUEST,
      );
    }
    try {
      return await this.db.transaction(async (manager) => {
        const campaign = manager.create(Campaign, {
          currency: "ARS",
          status: CampaignStatus.DRAFT,
          lastHeartNumber: "0",
          blockSize: 100,
          description: "",
          story: [],
          heroImageUrl: null,
          heroImageAlt: null,
        });
        this.applyEdit(campaign, input);
        const saved = await manager.save(campaign);
        await audit(manager, actorId, "CAMPAIGN_CREATED", saved.id);
        return saved;
      });
    } catch (error) {
      this.slugConflict(error);
    }
  }

  async edit(id: string, input: EditCampaignDto, actorId: string) {
    try {
      return await this.db.transaction(async (manager) => {
        const campaign = await campaignLock(manager, { id });
        const terms = [
          "slug",
          "heartGoal",
          "unitAmountInCents",
          "netGoalInCents",
        ] as const;
        if (
          campaign.status !== CampaignStatus.DRAFT &&
          terms.some(
            (term) =>
              input[term] !== undefined && input[term] !== campaign[term],
          )
        ) {
          throw new DomainError(
            "CAMPAIGN_TERMS_LOCKED",
            "La campaña ya tiene términos publicados.",
          );
        }
        this.applyEdit(campaign, input);
        const saved = await manager.save(campaign);
        await audit(manager, actorId, "CAMPAIGN_EDITED", id, {
          fields: Object.keys(input),
        });
        return saved;
      });
    } catch (error) {
      this.slugConflict(error);
    }
  }

  changeState(id: string, action: CampaignAction, actorId: string) {
    return this.db.transaction(async (manager) => {
      const campaign = await campaignLock(manager, { id });
      const { from, to } = transitions[action];
      if (campaign.status === to) return campaign;
      if (!from.includes(campaign.status))
        throw new DomainError(
          "INVALID_CAMPAIGN_TRANSITION",
          "El estado actual no permite esa operación.",
        );
      const previous = campaign.status;
      campaign.status = to;
      if (to === CampaignStatus.CLOSED) campaign.closedAt = new Date();
      const saved = await manager.save(campaign);
      await audit(manager, actorId, "CAMPAIGN_STATE_CHANGED", id, {
        previous,
        status: to,
      });
      return saved;
    });
  }

  moderate(
    campaignId: string,
    donationId: string,
    input: ModerateDonationDto,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      await campaignLock(manager, { id: campaignId });
      const donation = await findDonation(manager, campaignId, donationId);
      if (input.status === "APPROVED" && (!donation.publishMessage || !donation.message)) {
        throw new DomainError("DEDICATION_NOT_AUTHORIZED", "La dedicatoria no tiene autorización de publicación.", undefined, HttpStatus.CONFLICT);
      }
      if (donation.moderation !== input.status) {
        await manager.update(
          CampaignDonation,
          { id: donationId },
          { moderation: input.status },
        );
        await audit(
          manager,
          actorId,
          "CAMPAIGN_DEDICATION_MODERATED",
          donationId,
          { campaignId, status: input.status },
        );
      }
      return { id: donationId, status: input.status };
    });
  }

  // The admin vouches for manual contributions. Online texts belong to the donor.
  dedicate(
    campaignId: string,
    donationId: string,
    { message }: DedicationDto,
    actorId: string,
  ) {
    return this.db.transaction(async (manager) => {
      await campaignLock(manager, { id: campaignId });
      const donation = await findDonation(manager, campaignId, donationId);
      if (donation.origin !== DonationOrigin.MANUAL) {
        throw new DomainError(
          "DEDICATION_NOT_EDITABLE",
          "Solo se puede editar la dedicatoria de un aporte externo.",
        );
      }
      const moderation = ModerationStatus.APPROVED;
      if (
        donation.message !== message ||
        !donation.publishMessage ||
        donation.moderation !== moderation
      ) {
        await manager.update(
          CampaignDonation,
          { campaignId, id: donationId },
          { message, publishMessage: true, moderation },
        );
        await audit(manager, actorId, "CAMPAIGN_DEDICATION_EDITED", donationId, {
          campaignId,
          replaced: !!donation.message,
        });
      }
      return { id: donationId, message, status: moderation };
    });
  }

  withdrawName(campaignId: string, donationId: string, actorId: string) {
    return this.db.transaction(async (manager) => {
      await campaignLock(manager, { id: campaignId });
      const donation = await findDonation(manager, campaignId, donationId);
      if (donation.publishName) {
        await manager.update(CampaignDonation, { campaignId, id: donationId }, { publishName: false });
        await audit(manager, actorId, "CAMPAIGN_PUBLIC_NAME_WITHDRAWN", donationId, { campaignId });
      }
      return { id: donationId, publishName: false };
    });
  }

  private applyEdit(campaign: Campaign, input: EditCampaignDto) {
    const { startsAt, endsAt, ...fields } = input;
    Object.assign(
      campaign,
      Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== undefined),
      ),
    );
    if (startsAt !== undefined)
      campaign.startsAt = startsAt ? new Date(startsAt) : null;
    if (endsAt !== undefined)
      campaign.endsAt = endsAt ? new Date(endsAt) : null;
    if (
      campaign.startsAt &&
      campaign.endsAt &&
      campaign.startsAt >= campaign.endsAt
    ) {
      throw new DomainError(
        "INVALID_CAMPAIGN_DATES",
        "El cierre debe ser posterior al inicio.",
        undefined,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private slugConflict(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === "23505"
    ) {
      throw new DomainError(
        "CAMPAIGN_SLUG_TAKEN",
        "La dirección de campaña ya está en uso.",
      );
    }
    throw error;
  }
}

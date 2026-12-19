import { createHash } from "node:crypto";
import { HttpStatus } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { AdminAuditLog } from "../admin/entities/admin-audit-log.entity";
import { DomainError } from "../common/domain-error";
import {
  Campaign,
  CampaignDonation,
  CampaignStatus,
  ModerationStatus,
} from "./campaign.entities";
import { MAX_AMOUNT, RecognitionDto } from "./campaign.dto";

export const sha = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const hashInput = (value: unknown) => sha(JSON.stringify(value));
export const statusToken = (id: string, key: string) =>
  sha(`campaign-status:v1:${id}:${key}`);

export function campaignKey(key: string | undefined): string {
  if (!key || !/^[A-Za-z0-9_-]{16,120}$/.test(key)) {
    throw new DomainError(
      "INVALID_IDEMPOTENCY_KEY",
      "Usá una clave de idempotencia de 16 a 120 caracteres.",
      undefined,
      HttpStatus.BAD_REQUEST,
    );
  }
  return key;
}

export function equalReplay(expected: string, actual: string): void {
  if (expected !== actual)
    throw new DomainError(
      "IDEMPOTENCY_CONFLICT",
      "La clave ya identifica una operación distinta.",
    );
}

export function acceptingDonations(
  campaign: Campaign,
  now = new Date(),
): boolean {
  return (
    campaign.status === CampaignStatus.ACTIVE &&
    (!campaign.startsAt || campaign.startsAt <= now) &&
    (!campaign.endsAt || campaign.endsAt > now)
  );
}

export function validateMoney(value: number): void {
  if (!Number.isInteger(value) || value < 1 || value > MAX_AMOUNT) {
    throw new DomainError(
      "INVALID_AMOUNT",
      "El importe en centavos está fuera de rango.",
      undefined,
      HttpStatus.BAD_REQUEST,
    );
  }
}

export function recognition(input?: RecognitionDto) {
  const anonymous = input?.anonymous ?? true;
  const displayName =
    anonymous || !input?.publishName ? null : input.displayName?.trim() || null;
  const message = input?.publishMessage ? input.message?.trim() || null : null;
  return {
    anonymous,
    displayName,
    publishName: !!displayName,
    message,
    publishMessage: !!message,
    moderation: ModerationStatus.PENDING,
  };
}

export function publicName(donation: CampaignDonation): string | null {
  return donation.anonymous || !donation.publishName
    ? null
    : donation.displayName;
}

export async function campaignLock(
  manager: EntityManager,
  where: { id: string } | { slug: string },
) {
  const campaign = await manager.findOne(Campaign, {
    where,
    lock: { mode: "pessimistic_write" },
  });
  if (!campaign)
    throw new DomainError(
      "CAMPAIGN_NOT_FOUND",
      "No encontramos la campaña.",
      undefined,
      HttpStatus.NOT_FOUND,
    );
  return campaign;
}

export async function findDonation(
  manager: EntityManager,
  campaignId: string,
  id: string,
) {
  const donation = await manager.findOneBy(CampaignDonation, {
    campaignId,
    id,
  });
  if (!donation)
    throw new DomainError(
      "DONATION_NOT_FOUND",
      "No encontramos el aporte.",
      undefined,
      HttpStatus.NOT_FOUND,
    );
  return donation;
}

export function audit(
  manager: EntityManager,
  actorId: string,
  action: string,
  entityId: string,
  metadata?: Record<string, unknown>,
) {
  return manager.save(
    manager.create(AdminAuditLog, {
      adminUserId: actorId,
      action,
      entityType: "CAMPAIGN",
      entityId,
      metadata: metadata ?? null,
    }),
  );
}

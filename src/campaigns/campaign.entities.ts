import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export enum CampaignStatus {
  DRAFT = "DRAFT",
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  CLOSED = "CLOSED",
}
export enum CampaignAction {
  PUBLISH = "publish",
  PAUSE = "pause",
  RESUME = "resume",
  CLOSE = "close",
}
export enum DonationOrigin {
  ONLINE = "ONLINE",
  MANUAL = "MANUAL",
}
export enum ModerationStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  HIDDEN = "HIDDEN",
}
export enum EntryKind {
  CREDIT = "CREDIT",
  REFUND = "REFUND",
  CHARGEBACK = "CHARGEBACK",
  RESTORE = "RESTORE",
  REVIEW = "REVIEW",
  RECONCILIATION = "RECONCILIATION",
}
export enum AdjustmentKind {
  REFUND = "REFUND",
  CHARGEBACK = "CHARGEBACK",
  RESTORE = "RESTORE",
}
// DEC-012: solo existen corazones directos. La migración inicial conserva la columna y la tabla
// de tramos colectivos sin uso para mantener las migraciones aditivas.
export enum HeartOrigin {
  DIRECT = "DIRECT",
}
export enum HeartSection {
  MAIN = "MAIN",
  EXTRA = "EXTRA",
}

@Entity("campaigns")
export class Campaign {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column() slug!: string;
  @Column() title!: string;
  @Column() description!: string;
  @Column({ type: "jsonb" }) story!: string[];
  @Column({ name: "funds_purpose" }) fundsPurpose!: string;
  @Column({ name: "surplus_purpose" }) surplusPurpose!: string;
  @Column({ name: "hero_image_url", type: "varchar", nullable: true })
  heroImageUrl!: string | null;
  @Column({ name: "hero_image_alt", type: "varchar", nullable: true })
  heroImageAlt!: string | null;
  @Column() currency!: string;
  @Column({ name: "unit_amount_in_cents", type: "int" })
  unitAmountInCents!: number;
  @Column({ name: "heart_goal", type: "int" }) heartGoal!: number;
  @Column({ name: "net_goal_in_cents", type: "int" }) netGoalInCents!: number;
  @Column({ name: "block_size", type: "int" }) blockSize!: number;
  @Column({ type: "varchar" }) status!: CampaignStatus;
  @Column({ name: "starts_at", type: "timestamptz", nullable: true })
  startsAt!: Date | null;
  @Column({ name: "ends_at", type: "timestamptz", nullable: true })
  endsAt!: Date | null;
  @Column({ name: "closed_at", type: "timestamptz", nullable: true })
  closedAt!: Date | null;
  @Column({ name: "last_heart_number", type: "bigint" })
  lastHeartNumber!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}

@Entity("campaign_donations")
export class CampaignDonation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "campaign_id", type: "uuid" }) campaignId!: string;
  @Column({ type: "varchar" }) origin!: DonationOrigin;
  @Column({ type: "varchar", nullable: true }) method!: string | null;
  @Column({ type: "varchar", nullable: true }) reference!: string | null;
  @Column({ name: "request_key" }) requestKey!: string;
  @Column({ name: "request_hash" }) requestHash!: string;
  @Column({ name: "token_hash", type: "varchar", nullable: true }) tokenHash!:
    string | null;
  @Column() currency!: string;
  @Column({ name: "amount_in_cents", type: "int" }) amountInCents!: number;
  @Column({ name: "unit_amount_in_cents", type: "int" })
  unitAmountInCents!: number;
  @Column({ name: "balance_in_cents", type: "int" }) balanceInCents!: number;
  @Column({ name: "expires_at", type: "timestamptz", nullable: true })
  expiresAt!: Date | null;
  @Column({ name: "credited_at", type: "timestamptz", nullable: true })
  creditedAt!: Date | null;
  @Column() anonymous!: boolean;
  @Column({ name: "display_name", type: "varchar", nullable: true })
  displayName!: string | null;
  @Column({ name: "publish_name" }) publishName!: boolean;
  @Column({ type: "varchar", length: 500, nullable: true }) message!: string | null;
  @Column({ name: "publish_message" }) publishMessage!: boolean;
  @Column({ type: "varchar" }) moderation!: ModerationStatus;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

@Entity("campaign_financial_entries")
export class CampaignFinancialEntry {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "campaign_id", type: "uuid" }) campaignId!: string;
  @Column({ name: "donation_id", type: "uuid", nullable: true }) donationId!:
    string | null;
  @Column({ name: "related_entry_id", type: "uuid", nullable: true })
  relatedEntryId!: string | null;
  @Column({ type: "varchar" }) kind!: EntryKind;
  @Column() source!: string;
  @Column({ name: "economic_key", type: "varchar", nullable: true })
  economicKey!: string | null;
  @Column({ name: "request_key" }) requestKey!: string;
  @Column({ name: "request_hash" }) requestHash!: string;
  @Column() currency!: string;
  @Column({ name: "amount_in_cents", type: "int" }) amountInCents!: number;
  @Column({ name: "actor_id", type: "uuid", nullable: true }) actorId!:
    string | null;
  @Column({ type: "varchar", nullable: true }) reference!: string | null;
  @Column({ type: "varchar", nullable: true }) reason!: string | null;
  @Column({ name: "effective_at", type: "timestamptz" }) effectiveAt!: Date;
  @Column({ name: "fees_in_cents", type: "int", nullable: true }) feesInCents!:
    number | null;
  @Column({ name: "net_in_cents", type: "int", nullable: true }) netInCents!:
    number | null;
  @Column({ name: "settled_in_cents", type: "int", nullable: true })
  settledInCents!: number | null;
  @Column({ name: "fully_settled", type: "boolean", nullable: true })
  fullySettled!: boolean | null;
  @Column({ type: "int", nullable: true }) revision!: number | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

@Entity("campaign_hearts")
export class CampaignHeart {
  @Column({ name: "campaign_id", type: "uuid", primary: true })
  campaignId!: string;
  @Column({ type: "bigint", primary: true }) number!: string;
  @Column({ type: "varchar" }) origin!: HeartOrigin;
  @Column({ name: "donation_id", type: "uuid", nullable: true }) donationId!:
    string | null;
  @Column({ name: "created_entry_id", type: "uuid" }) createdEntryId!: string;
  @Column({ name: "last_entry_id", type: "uuid" }) lastEntryId!: string;
  @Column({ name: "backed_in_cents", type: "int" }) backedInCents!: number;
  @Column() active!: boolean;
}

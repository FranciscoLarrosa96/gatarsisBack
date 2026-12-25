import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import {
  AdjustmentKind,
  HeartSection,
  ModerationStatus,
  DonationOrigin,
  EntryKind,
} from "./campaign.entities";

export const MAX_AMOUNT = 2_147_483_647;
export const MAX_HEART_GOAL = 100_000;
export const MAX_ONLINE_QUANTITY = 1_000;

const Trim = () =>
  Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
const OptionalValue = () => ValidateIf((_, value) => value !== undefined);

export class EditCampaignDto {
  @OptionalValue()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(100)
  slug?: string;
  @OptionalValue()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title?: string;
  @OptionalValue() @Trim() @IsString() @MaxLength(1000) description?: string;
  @OptionalValue()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(2000, { each: true })
  story?: string[];
  @OptionalValue()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  fundsPurpose?: string;
  @OptionalValue()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  surplusPurpose?: string;
  @IsOptional()
  @IsUrl({ protocols: ["https"], require_protocol: true })
  @MaxLength(2048)
  heroImageUrl?: string | null;
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  heroImageAlt?: string | null;
  @OptionalValue() @IsInt() @Min(1) @Max(MAX_AMOUNT) unitAmountInCents?: number;
  @OptionalValue() @IsInt() @Min(1) @Max(MAX_HEART_GOAL) heartGoal?: number;
  @OptionalValue() @IsInt() @Min(1) @Max(MAX_AMOUNT) netGoalInCents?: number;
  @OptionalValue() @IsInt() @Min(1) @Max(100) blockSize?: number;
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  startsAt?: string | null;
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  endsAt?: string | null;
}

export class CreateCampaignDto extends EditCampaignDto {
  @IsNotEmpty() declare slug: string;
  @IsNotEmpty() declare title: string;
  @IsNotEmpty() declare fundsPurpose: string;
  @IsNotEmpty() declare surplusPurpose: string;
  @IsInt() declare unitAmountInCents: number;
  @IsInt() declare heartGoal: number;
  @IsInt() declare netGoalInCents: number;
}

export class RecognitionDto {
  @OptionalValue() @IsBoolean() anonymous?: boolean;
  @IsOptional() @Trim() @IsString() @MaxLength(60) displayName?: string;
  @OptionalValue() @IsBoolean() publishName?: boolean;
  @IsOptional() @Trim() @IsString() @MaxLength(500) message?: string;
  @OptionalValue() @IsBoolean() publishMessage?: boolean;
}

export class CreateIntentDto {
  @IsInt() @Min(1) @Max(MAX_ONLINE_QUANTITY) quantity!: number;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RecognitionDto)
  recognition?: RecognitionDto;
}

export enum ExternalMethod {
  CASH = "CASH",
  TRANSFER = "TRANSFER",
  EVENT = "EVENT",
  OTHER = "OTHER",
}

export class ManualDonationDto {
  @IsInt() @Min(1) @Max(MAX_AMOUNT) amountInCents!: number;
  @IsEnum(ExternalMethod) method!: ExternalMethod;
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  reference?: string;
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  occurredAt!: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RecognitionDto)
  recognition?: RecognitionDto;
}

export class AdjustmentDto {
  @IsEnum(AdjustmentKind) kind!: AdjustmentKind;
  @IsInt() @Min(1) @Max(MAX_AMOUNT) amountInCents!: number;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) reference!: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  occurredAt!: string;
  @IsOptional() @IsUUID() relatedEntryId?: string;
}

export class ReconcileEntryDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) reference!: string;
  @IsOptional() @IsInt() @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT) feesInCents?:
    number | null;
  @IsOptional() @IsInt() @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT) netInCents?:
    number | null;
  @IsOptional() @IsInt() @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT) settledInCents?:
    number | null;
  @IsBoolean() fullySettled!: boolean;
}

export class ModerateDonationDto {
  @IsEnum({
    APPROVED: ModerationStatus.APPROVED,
    HIDDEN: ModerationStatus.HIDDEN,
  })
  status!: ModerationStatus.APPROVED | ModerationStatus.HIDDEN;
}

export class DedicationDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(500) message!: string;
}

export class PageDto {
  @Type(() => Number) @OptionalValue() @IsInt() @Min(1) @Max(1_000_000) page =
    1;
  @Type(() => Number) @OptionalValue() @IsInt() @Min(1) @Max(100) pageSize = 20;
}

export class MuralQueryDto {
  @Type(() => Number) @OptionalValue() @IsInt() @Min(1) @Max(1_000_000) page =
    1;
  @OptionalValue() @IsEnum(HeartSection) section = HeartSection.MAIN;
}

export enum DonationFilterState {
  PENDING = "PENDING",
  EXPIRED = "EXPIRED",
  CONFIRMED = "CONFIRMED",
  PARTIALLY_REVERSED = "PARTIALLY_REVERSED",
  REVERSED = "REVERSED",
}

export class AdminDonationQueryDto extends PageDto {
  @IsOptional() @IsEnum(DonationOrigin) origin?: DonationOrigin;
  @IsOptional() @IsEnum(ModerationStatus) moderation?: ModerationStatus;
  @IsOptional() @IsEnum(DonationFilterState) state?: DonationFilterState;
  @IsOptional() @IsISO8601({ strict: true }) @Matches(/(?:Z|[+-]\d{2}:\d{2})$/) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) @Matches(/(?:Z|[+-]\d{2}:\d{2})$/) to?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(150) search?: string;
}

export class AdminEntryQueryDto extends PageDto {
  @IsOptional() @IsEnum(EntryKind) kind?: EntryKind;
  @IsOptional() @IsUUID() donationId?: string;
}

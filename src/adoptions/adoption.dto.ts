import { Transform, Type } from "class-transformer";
import {
  Equals,
  IsDefined,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";
import { ADOPTION_TERMS_VERSION, AdoptionAnswers } from "./adoption-questionnaire";

const singleLine = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value;

const normalizedEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

class AdoptionApplicantDto {
  @Transform(singleLine)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName!: string;

  @Transform(normalizedEmail)
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @Transform(singleLine)
  @IsString()
  @Matches(/^(?=(?:\D*\d){6})[0-9 +()\-]{6,40}$/)
  phone!: string;
}

export class CreateAdoptionApplicationDto {
  @IsOptional()
  @IsUUID("4")
  adoptableCatId?: string | null;

  @IsUUID("4")
  submissionId!: string;

  @Equals(ADOPTION_TERMS_VERSION)
  conditionsVersion!: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => AdoptionApplicantDto)
  applicant!: AdoptionApplicantDto;

  @IsObject()
  answers!: AdoptionAnswers;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

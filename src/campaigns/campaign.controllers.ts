import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { AdminRequest } from "../admin/admin-auth.guard";
import { CampaignAction } from "./campaign.entities";
import {
  AdjustmentDto,
  AdminDonationQueryDto,
  AdminEntryQueryDto,
  CreateCampaignDto,
  CreateIntentDto,
  DedicationDto,
  EditCampaignDto,
  ManualDonationDto,
  ModerateDonationDto,
  MuralQueryDto,
  PageDto,
  ReconcileEntryDto,
} from "./campaign.dto";
import { CampaignFinanceService } from "./campaign-finance.service";
import { CampaignManagementService } from "./campaign-management.service";
import { CampaignReadService, publicAdminEntry } from "./campaign-read.service";
import { acceptingDonations } from "./campaign.rules";
import { liveCampaignIntakeEnabled, publicCampaignEnabled } from "../payments/campaign-sandbox.config";
import { DomainError } from "../common/domain-error";

@Controller("campaigns")
@UseGuards(ThrottlerGuard)
export class PublicCampaignsController {
  constructor(
    private readonly read: CampaignReadService,
    private readonly finance: CampaignFinanceService,
  ) {}

  @Header("Cache-Control", "no-store") @Get(":slug") detail(
    @Param("slug") slug: string,
  ) {
    return this.read.detail(slug);
  }
  @Header("Cache-Control", "no-store") @Get(":slug/progress") progress(
    @Param("slug") slug: string,
  ) {
    return this.read.progress(slug);
  }
  @Header("Cache-Control", "no-store") @Get(":slug/hearts") mural(
    @Param("slug") slug: string,
    @Query() query: MuralQueryDto,
  ) {
    return this.read.mural(slug, query);
  }
  @Header("Cache-Control", "no-store") @Get(":slug/hearts/:number") heart(
    @Param("slug") slug: string,
    @Param("number", ParseIntPipe) number: number,
  ) {
    if (number < 1 || !Number.isSafeInteger(number))
      throw new BadRequestException("Número de corazón inválido.");
    return this.read.heart(slug, number);
  }
  @Header("Cache-Control", "no-store") @Get(":slug/recent-donations") recent(
    @Param("slug") slug: string,
    @Query() query: PageDto,
  ) {
    return this.read.recent(slug, query);
  }
  @Post(":slug/donations")
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  initiate(
    @Param("slug") slug: string,
    @Body() body: CreateIntentDto,
    @Headers("idempotency-key") key?: string,
  ) {
    if (!publicCampaignEnabled())
      throw new DomainError("CAMPAIGN_NOT_FOUND", "No encontramos la campaña.", undefined, 404);
    if (process.env.NODE_ENV === "production" && !liveCampaignIntakeEnabled())
      throw new DomainError("CAMPAIGN_CHECKOUT_DISABLED", "Las donaciones online no están habilitadas.", undefined, 503);
    return this.finance.admit(slug, body, key);
  }
}

@Controller("donations")
@UseGuards(ThrottlerGuard)
export class CampaignStatusController {
  constructor(private readonly finance: CampaignFinanceService) {}

  @Get(":publicToken/status")
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex, nofollow")
  @Header("Referrer-Policy", "no-referrer")
  status(@Param("publicToken") token: string) {
    if (process.env.NODE_ENV === "production")
      throw new DomainError("DONATION_NOT_FOUND", "No encontramos el aporte.", undefined, 404);
    return this.finance.status(token);
  }
}

@Controller("admin/campaigns")
export class AdminCampaignsController {
  constructor(
    private readonly management: CampaignManagementService,
    private readonly read: CampaignReadService,
    private readonly finance: CampaignFinanceService,
  ) {}

  @Get() list(@Query() query: PageDto) {
    return this.management.list(query);
  }
  @Post() create(
    @Body() body: CreateCampaignDto,
    @Req() request: AdminRequest,
  ) {
    return this.management.create(body, request.admin!.id);
  }
  @Get("by-slug/:slug")
  @Header("Cache-Control", "no-store")
  async bySlug(@Param("slug") slug: string) {
    const campaign = await this.management.bySlug(slug);
    return { ...campaign, checkoutAvailable: liveCampaignIntakeEnabled() && acceptingDonations(campaign) };
  }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.management.detail(id);
  }
  @Patch(":id") edit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: EditCampaignDto,
    @Req() request: AdminRequest,
  ) {
    return this.management.edit(id, body, request.admin!.id);
  }
  @Post(":id/:action") state(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("action", new ParseEnumPipe(CampaignAction)) action: CampaignAction,
    @Req() request: AdminRequest,
  ) {
    return this.management.changeState(id, action, request.admin!.id);
  }
  @Get(":id/dashboard") dashboard(@Param("id", ParseUUIDPipe) id: string) {
    return this.read.dashboard(id);
  }
  @Get(":id/donations") donations(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: AdminDonationQueryDto,
  ) {
    return this.read.donations(id, query);
  }
  @Get(":id/donations/:donationId")
  @Header("Cache-Control", "no-store")
  donation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("donationId", ParseUUIDPipe) donationId: string,
  ) {
    return this.read.donation(id, donationId);
  }
  @Get(":id/financial-entries") entries(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: AdminEntryQueryDto,
  ) {
    return this.read.entries(id, query);
  }

  @Get(":id/hearts/:number/history") history(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("number", ParseIntPipe) number: number,
  ) {
    if (number < 1 || !Number.isSafeInteger(number))
      throw new BadRequestException("Número de corazón inválido.");
    return this.read.heartHistory(id, number);
  }

  @Post(":id/donations/manual") manual(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: ManualDonationDto,
    @Req() request: AdminRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.finance.registerManual(id, body, request.admin!.id, key);
  }

  @Post(":id/donations/:donationId/adjust") async adjust(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("donationId", ParseUUIDPipe) donationId: string,
    @Body() body: AdjustmentDto,
    @Req() request: AdminRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return publicAdminEntry(
      await this.finance.adjustManual(
        id,
        donationId,
        body,
        request.admin!.id,
        key,
      ),
    );
  }

  @Post(":id/financial-entries/:entryId/reconcile") async reconcile(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("entryId", ParseUUIDPipe) entryId: string,
    @Body() body: ReconcileEntryDto,
    @Req() request: AdminRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return publicAdminEntry(
      await this.finance.reconcile(id, entryId, body, request.admin!.id, key),
    );
  }

  @Post(":id/donations/:donationId/moderation") moderate(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("donationId", ParseUUIDPipe) donationId: string,
    @Body() body: ModerateDonationDto,
    @Req() request: AdminRequest,
  ) {
    return this.management.moderate(id, donationId, body, request.admin!.id);
  }

  @Post(":id/donations/:donationId/dedication") dedicate(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("donationId", ParseUUIDPipe) donationId: string,
    @Body() body: DedicationDto,
    @Req() request: AdminRequest,
  ) {
    return this.management.dedicate(id, donationId, body, request.admin!.id);
  }

  @Post(":id/donations/:donationId/recognition/withdraw-name")
  withdrawName(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("donationId", ParseUUIDPipe) donationId: string,
    @Req() request: AdminRequest,
  ) {
    return this.management.withdrawName(id, donationId, request.admin!.id);
  }
}

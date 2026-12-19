import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import {
  AdminCampaignsController,
  CampaignStatusController,
  PublicCampaignsController,
} from "./campaign.controllers";
import { CampaignFinanceService } from "./campaign-finance.service";
import { CampaignManagementService } from "./campaign-management.service";
import { CampaignReadService } from "./campaign-read.service";

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [
    AdminCampaignsController,
    CampaignStatusController,
    PublicCampaignsController,
  ],
  providers: [
    CampaignManagementService,
    CampaignFinanceService,
    CampaignReadService,
  ],
  exports: [CampaignFinanceService],
})
export class CampaignsModule {}

import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { CampaignsModule } from "../campaigns/campaigns.module";
import { InventoryModule } from "../inventory/inventory.module";
import { RafflesModule } from "../raffles/raffles.module";
import { CampaignCheckoutService } from "./campaign-checkout.service";
import { CampaignPaymentWorker } from "./campaign-payment-worker";
import { CampaignNotificationController, CampaignPaymentController } from "./campaign-payments.controller";
import { CAMPAIGN_SANDBOX_CONFIG, CAMPAIGN_SANDBOX_GATEWAY, CampaignSandboxConfig, campaignSandboxConfig } from "./campaign-sandbox.config";
import { createCampaignSandboxGateway } from "./campaign-sandbox.gateway";
import { CampaignSettlementService } from "./campaign-settlement.service";
import { MercadoPagoGateway, MERCADO_PAGO_GATEWAY } from "./mercado-pago.gateway";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";

@Module({
  imports: [InventoryModule, RafflesModule, CampaignsModule, ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [PaymentsController, CampaignNotificationController, CampaignPaymentController],
  providers: [
    PaymentsService,
    MercadoPagoGateway,
    { provide: MERCADO_PAGO_GATEWAY, useExisting: MercadoPagoGateway },
    { provide: CAMPAIGN_SANDBOX_CONFIG, useFactory: campaignSandboxConfig },
    {
      provide: CAMPAIGN_SANDBOX_GATEWAY, inject: [CAMPAIGN_SANDBOX_CONFIG],
      useFactory: (config: CampaignSandboxConfig | null) => config && createCampaignSandboxGateway(config),
    },
    CampaignCheckoutService, CampaignSettlementService, CampaignPaymentWorker,
  ],
  exports: [PaymentsService, MERCADO_PAGO_GATEWAY],
})
export class PaymentsModule {}

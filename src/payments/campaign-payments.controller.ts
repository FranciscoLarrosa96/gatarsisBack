import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  BadRequestException,
  UseGuards,
} from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { Request } from "express";
import { AdminRequest } from "../admin/admin-auth.guard";
import { PageDto } from "../campaigns/campaign.dto";
import { CampaignCheckoutService } from "./campaign-checkout.service";
import { CampaignPaymentWorker } from "./campaign-payment-worker";

function bearer(authorization?: string) {
  const token = authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) throw new UnauthorizedException();
  return token;
}

@Controller("campaign-payments")
@UseGuards(ThrottlerGuard)
export class CampaignPaymentController {
  constructor(private readonly checkout: CampaignCheckoutService) {}

  @Post("checkout")
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  create(
    @Headers("authorization") authorization: string,
    @Body() body: unknown,
  ) {
    if (
      body != null &&
      (typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length)
    ) {
      throw new BadRequestException(
        "El checkout toma el importe de la intención guardada.",
      );
    }
    return this.checkout.create(bearer(authorization));
  }

  @Get("status")
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  @Header("X-Robots-Tag", "noindex, nofollow")
  status(@Headers("authorization") authorization: string) {
    return this.checkout.status(bearer(authorization));
  }
}

@Controller()
export class CampaignNotificationController {
  constructor(private readonly worker: CampaignPaymentWorker) {}

  @Post("webhooks/mercado-pago/campaigns")
  @HttpCode(200)
  webhook(@Req() request: Request, @Body() body: Record<string, unknown>) {
    return this.worker.receive(request.query, body ?? {}, request.headers);
  }

  @Get("admin/campaign-payments/review")
  @Header("Cache-Control", "no-store")
  review(@Query() query: PageDto) {
    return this.worker.review(query.page, query.pageSize);
  }

  @Post("admin/campaign-payments/webhooks/:id/retry")
  @HttpCode(202)
  retry(@Param("id", ParseUUIDPipe) id: string, @Req() request: AdminRequest) {
    return this.worker.retry(id, request.admin!.id);
  }
}

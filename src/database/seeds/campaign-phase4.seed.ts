import { randomUUID } from "node:crypto";
import { AdminRole, AdminUser } from "../../admin/entities/admin-user.entity";
import { CampaignFinanceService } from "../../campaigns/campaign-finance.service";
import { CampaignManagementService } from "../../campaigns/campaign-management.service";
import { ExternalMethod } from "../../campaigns/campaign.dto";
import {
  AdjustmentKind,
  Campaign,
  CampaignAction,
  CampaignStatus,
  ModerationStatus,
} from "../../campaigns/campaign.entities";
import { AppDataSource } from "../data-source";
import { initialCampaign } from "./initial-campaign";

async function seed() {
  const env = process.env;
  if (
    env.NODE_ENV === "production" ||
    env.DATABASE_HOST !== "127.0.0.1" ||
    env.DATABASE_NAME !== "gatarsis_phase4_test" ||
    env.MP_ENABLED !== "false" ||
    env.CAMPAIGN_MP_SANDBOX !== "false"
  ) {
    throw new Error(
      "Campaign seed requires gatarsis_phase4_test on loopback with both payment integrations disabled",
    );
  }

  await AppDataSource.initialize();
  try {
    const admins = AppDataSource.getRepository(AdminUser);
    const email = "campaign-seed@example.test";
    const actor =
      (await admins.findOneBy({ email })) ??
      (await admins.save({
        email,
        passwordHash: "inactive:" + randomUUID(),
        role: AdminRole.ADMIN,
        active: false,
      }));
    const management = new CampaignManagementService(AppDataSource);
    const finance = new CampaignFinanceService(AppDataSource);
    const campaigns = AppDataSource.getRepository(Campaign);
    const occurredAt = "2026-01-02T12:00:00.000Z";

    async function campaign(slug: string) {
      let current = await campaigns.findOneBy({ slug });
      if (!current) {
        current =
          (await management.create(
            {
              ...initialCampaign,
              slug,
            },
            actor.id,
          )) ?? null;
        if (!current) throw new Error("Campaign creation failed: " + slug);
      }
      if (current.status === CampaignStatus.DRAFT) {
        await management.changeState(
          current.id,
          CampaignAction.PUBLISH,
          actor.id,
        );
        current.status = CampaignStatus.ACTIVE;
      }
      return current;
    }

    function manual(
      c: Campaign,
      suffix: string,
      amountInCents: number,
      recognition?: { message: string; publishMessage: boolean },
    ) {
      return finance.registerManual(
        c.id,
        {
          amountInCents,
          method: ExternalMethod.OTHER,
          occurredAt,
          reference: "fase4-" + suffix,
          recognition,
        },
        actor.id,
        "fase4-" + suffix,
      );
    }

    const review = await campaign("corazones");
    await manual(review, "parcial-principal", 36_400_000);
    await manual(review, "remanente-1500", 150_000);
    await manual(review, "remanente-2800", 280_000);
    const dedicated = await manual(review, "dedicatoria-aprobada", 50_000, {
      message: "Dedicatoria de prueba para revisar el mural.",
      publishMessage: true,
    });
    await management.moderate(
      review.id,
      dedicated.id,
      { status: ModerationStatus.APPROVED },
      actor.id,
    );
    const direct = await manual(review, "corazon-dedicado", 100_000, {
      message: "Dedicatoria de prueba para revisar el mural.",
      publishMessage: true,
    });
    await management.moderate(
      review.id,
      direct.id,
      { status: ModerationStatus.APPROVED },
      actor.id,
    );

    await campaign("corazones-vacia");
    const extra = await campaign("corazones-excedentes");
    await manual(
      extra,
      "excedentes",
      (extra.heartGoal + 2) * extra.unitAmountInCents,
    );
    const restored = await campaign("corazones-historico");
    const original = await manual(
      restored,
      "meta-original",
      restored.heartGoal * restored.unitAmountInCents,
    );
    await finance.adjustManual(
      restored.id,
      original.id,
      {
        kind: AdjustmentKind.REFUND,
        amountInCents: 300_000,
        reference: "fase4-historico-retiro",
        reason: "Fixture de devolución parcial",
        occurredAt,
      },
      actor.id,
      "fase4-historico-retiro",
    );
    await manual(restored, "meta-recuperada", 300_000);
    const paused = await campaign("corazones-pausada");
    if (paused.status === CampaignStatus.ACTIVE) {
      await management.changeState(paused.id, CampaignAction.PAUSE, actor.id);
    }
    const closed = await campaign("corazones-cerrada");
    if (closed.status === CampaignStatus.ACTIVE) {
      await management.changeState(closed.id, CampaignAction.CLOSE, actor.id);
    }
    console.log("Datos de revisión listos en gatarsis_phase4_test.");
  } finally {
    await AppDataSource.destroy();
  }
}

void seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

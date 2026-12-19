import { Campaign, CampaignStatus } from "../../campaigns/campaign.entities";
import { AppDataSource } from "../data-source";
import { initialCampaign } from "./initial-campaign";

async function seed() {
  const env = process.env;
  const publishLocally = process.argv.includes("--publish-local");
  const productionDraft = process.argv.includes("--production-draft");
  // --deploy corre en cada deploy de producción: crea el borrador si falta y nunca publica.
  // No exige cobros apagados porque un borrador no es público ni admite aportes.
  const deploy = process.argv.includes("--deploy");
  const localAllowed =
    env.NODE_ENV !== "production" &&
    env.DATABASE_HOST === "127.0.0.1" &&
    env.DATABASE_NAME?.endsWith("_test") &&
    env.MP_ENABLED === "false" &&
    env.CAMPAIGN_MP_SANDBOX === "false";
  const productionAllowed =
    env.NODE_ENV === "production" &&
    !!env.DATABASE_HOST &&
    !!env.DATABASE_NAME &&
    env.CAMPAIGN_MP_SANDBOX !== "true" &&
    env.CAMPAIGN_MP_ACCEPT_PAYMENTS !== "true" &&
    !publishLocally;
  const deployAllowed =
    env.NODE_ENV === "production" && !!env.DATABASE_HOST && !!env.DATABASE_NAME && !publishLocally;
  const allowed = deploy ? deployAllowed : productionDraft ? productionAllowed : localAllowed;
  if (!allowed) {
    throw new Error("Use an isolated local database or explicitly request --production-draft with intake disabled");
  }
  await AppDataSource.initialize();
  try {
    const campaign = await AppDataSource.transaction(async (manager) => {
      const campaigns = manager.getRepository(Campaign);
      await campaigns
        .createQueryBuilder()
        .insert()
        .values({
          ...initialCampaign,
          currency: "ARS",
          status: CampaignStatus.DRAFT,
          lastHeartNumber: "0",
        })
        .orIgnore()
        .execute();
      // Adopt the approved public goal for the original configuration only.
      await campaigns.update(
        {
          slug: initialCampaign.slug,
          currency: "ARS",
          unitAmountInCents: initialCampaign.unitAmountInCents,
          heartGoal: 800,
        },
        { heartGoal: initialCampaign.heartGoal },
      );
      await campaigns.update(
        {
          slug: initialCampaign.slug,
          currency: "ARS",
          unitAmountInCents: initialCampaign.unitAmountInCents,
          heartGoal: initialCampaign.heartGoal,
          title: "800 corazones, un deseo.",
        },
        { title: initialCampaign.title },
      );
      if (publishLocally) {
        await campaigns.update(
          { slug: initialCampaign.slug, status: CampaignStatus.DRAFT },
          { status: CampaignStatus.ACTIVE },
        );
      }
      const current = await campaigns.findOneByOrFail({ slug: initialCampaign.slug });
      if (current.heartGoal !== initialCampaign.heartGoal ||
        current.unitAmountInCents !== initialCampaign.unitAmountInCents) {
        throw new Error("Existing campaign terms differ from the approved launch configuration");
      }
      return current;
    });
    console.log(
      `Campaña ${campaign.slug} disponible con estado ${campaign.status}.`,
    );
  } finally {
    await AppDataSource.destroy();
  }
}

void seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

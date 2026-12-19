import type { CreateCampaignDto } from "../../campaigns/campaign.dto";

export const initialCampaign = {
  slug: "corazones",
  title: "850 corazones, un deseo.",
  description:
    "Cada corazón nos acerca a reducir la deuda veterinaria de Gatarsis.",
  story: [
    "Con esta campaña buscamos reducir la deuda veterinaria. Cada corazón representa un aporte que ayuda a sostener el cuidado de los rescatados.",
  ],
  fundsPurpose: "Reducción de la deuda veterinaria",
  surplusPurpose: "Reducción de la deuda veterinaria",
  unitAmountInCents: 100_000,
  heartGoal: 850,
  netGoalInCents: 80_000_000,
  blockSize: 25,
  heroImageUrl: "/images/cases/tiky/cover.avif",
  heroImageAlt: "Tiky, un gato rescatado por Gatarsis",
} satisfies CreateCampaignDto;

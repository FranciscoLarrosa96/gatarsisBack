export function providerId(value: unknown): string | null {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value);
  return /^[0-9]{1,32}$/.test(text) ? text : null;
}

export function exactProviderCents(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) return null;
  const cents =
    BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return cents <= 2_147_483_647n ? Number(cents) : null;
}

export function providerDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

const campaignPrefix = "gatarsis-campaign-v1:";

export function campaignReference(donationId: string): string {
  return campaignPrefix + donationId;
}

export function isCampaignReference(reference: string | null | undefined): boolean {
  return reference?.startsWith(campaignPrefix) === true;
}

export function checkoutUrl(url: string): string | null {
  try {
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.port ||
      !/(^|\.)mercadopago\.com(\.ar)?$/.test(target.hostname)
    )
      return null;
    return target.href;
  } catch {
    return null;
  }
}

export function refundStatus(status: string, detail?: string): boolean {
  return (
    status === "refunded" ||
    detail === "partially_refunded" ||
    detail === "partially_bpp_refunded"
  );
}

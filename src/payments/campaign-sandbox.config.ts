export const CAMPAIGN_SANDBOX_PROVIDER = "mercado_pago_campaign_test";
export const CAMPAIGN_LIVE_PROVIDER = "mercado_pago_campaign_live";
export const CAMPAIGN_SANDBOX_CONFIG = Symbol("CAMPAIGN_SANDBOX_CONFIG");
export const CAMPAIGN_SANDBOX_GATEWAY = Symbol("CAMPAIGN_SANDBOX_GATEWAY");

export interface CampaignSandboxConfig {
  token: string;
  sellerId: string;
  webhookSecret: string;
  webhookUrl: string;
  returnUrl: string;
  live?: boolean;
  shared?: boolean;
}

export function campaignInboxProvider(config: CampaignSandboxConfig) {
  return config.live ? CAMPAIGN_LIVE_PROVIDER : CAMPAIGN_SANDBOX_PROVIDER;
}

export function publicCampaignEnabled(env = process.env): boolean {
  return env.NODE_ENV !== "production" || env.CAMPAIGN_PUBLIC_ENABLED === "true";
}

function campaignReleaseApproved(env: NodeJS.ProcessEnv): boolean {
  return env.CAMPAIGN_MP_VALIDATED === "true" ||
    (env.CAMPAIGN_MP_SHARED === "true" && env.CAMPAIGN_MP_ACCEPT_UNTESTED_SHARED === "true");
}

export function liveCampaignIntakeEnabled(env = process.env): boolean {
  return env.NODE_ENV === "production" && publicCampaignEnabled(env) &&
    env.CAMPAIGN_MP_LIVE === "true" && campaignReleaseApproved(env) &&
    env.CAMPAIGN_MP_ACCEPT_PAYMENTS === "true";
}

export function campaignSandboxConfig(
  env = process.env,
): CampaignSandboxConfig | null {
  const sandbox = env.CAMPAIGN_MP_SANDBOX === "true";
  const live = env.CAMPAIGN_MP_LIVE === "true";
  if (env.CAMPAIGN_MP_ACCEPT_PAYMENTS === "true" && !liveCampaignIntakeEnabled(env)) {
    throw new Error("Live campaign intake requires public activation and campaign release approval");
  }
  if (!sandbox && !live) return null;
  if (live && (sandbox || env.NODE_ENV !== "production" ||
    !campaignReleaseApproved(env) || env.DATABASE_NAME?.endsWith("_test"))) {
    throw new Error("Live campaign payments require production and campaign release approval");
  }
  if (sandbox && (
    env.NODE_ENV === "production" ||
    env.MP_ENABLED === "true" ||
    !["127.0.0.1", "localhost", "::1"].includes(env.DATABASE_HOST ?? "") ||
    !env.DATABASE_NAME?.endsWith("_test")
  )) {
    throw new Error(
      "Campaign checkout requires isolated local PostgreSQL and disabled legacy Mercado Pago",
    );
  }
  const prefix = live ? "CAMPAIGN_MP_LIVE_" : "CAMPAIGN_MP_TEST_";
  const shared = live && env.CAMPAIGN_MP_SHARED === "true";
  if (shared && (env.MP_ENABLED !== "true" ||
      env.CAMPAIGN_MP_LIVE_ACCESS_TOKEN?.trim() ||
      env.CAMPAIGN_MP_LIVE_WEBHOOK_SECRET?.trim())) {
    throw new Error("Shared campaign payments require enabled MP and no dedicated live secrets");
  }
  const credentials = shared ? "MP_" : prefix;
  const token = env[credentials + "ACCESS_TOKEN"]?.trim();
  const sellerId = env[prefix + "SELLER_ID"]?.trim() ?? "";
  const webhookSecret = env[credentials + "WEBHOOK_SECRET"]?.trim();
  if (
    !token ||
    (sellerId ? !/^[1-9][0-9]{0,31}$/.test(sellerId) : !shared) ||
    !webhookSecret ||
    (!shared && (token === env.MP_ACCESS_TOKEN?.trim() ||
      webhookSecret === env.MP_WEBHOOK_SECRET?.trim())) ||
    (live && (token === env.CAMPAIGN_MP_TEST_ACCESS_TOKEN?.trim() ||
      (!!sellerId && sellerId === env.CAMPAIGN_MP_TEST_SELLER_ID?.trim()) ||
      webhookSecret === env.CAMPAIGN_MP_TEST_WEBHOOK_SECRET?.trim()))
  ) {
    throw new Error("Configure valid campaign credentials for the selected environment");
  }
  const url = (key: string) => {
    const target = new URL(env[key] ?? "");
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.search ||
      target.hash
    ) {
      throw new Error(
        `${key} must be an HTTPS URL without credentials, query or fragment`,
      );
    }
    return target;
  };
  const webhook = url(prefix + "WEBHOOK_URL");
  if (webhook.pathname !== "/api/v1/webhooks/mercado-pago/campaigns" || webhook.href.length > 248) {
    throw new Error(
      "The configured webhook URL must point to the campaign webhook",
    );
  }
  const returnUrl = url(prefix + "RETURN_URL");
  if (live && (returnUrl.pathname !== "/corazones/retorno" ||
    returnUrl.origin !== url("FRONTEND_URL").origin)) {
    throw new Error("The live return URL must target /corazones/retorno on the public frontend");
  }
  return {
    token,
    sellerId,
    webhookSecret,
    webhookUrl: webhook.href,
    returnUrl: returnUrl.href,
    ...(shared ? { shared: true } : {}),
    ...(live ? { live: true } : {}),
  };
}

import { createCampaignSandboxGateway } from "./campaign-sandbox.gateway";
import { campaignInboxProvider, campaignSandboxConfig, liveCampaignIntakeEnabled, publicCampaignEnabled } from "./campaign-sandbox.config";

describe("campaign release controls", () => {
  const live = {
    NODE_ENV: "production",
    DATABASE_NAME: "fixture-production-shape",
    FRONTEND_URL: "https://gatarsis.example.org",
    CAMPAIGN_MP_LIVE: "true",
    CAMPAIGN_MP_VALIDATED: "true",
    CAMPAIGN_MP_LIVE_ACCESS_TOKEN: "synthetic-only",
    CAMPAIGN_MP_LIVE_SELLER_ID: "700",
    CAMPAIGN_MP_LIVE_WEBHOOK_SECRET: "synthetic-hook",
    CAMPAIGN_MP_LIVE_WEBHOOK_URL: "https://api.example.org/api/v1/webhooks/mercado-pago/campaigns",
    CAMPAIGN_MP_LIVE_RETURN_URL: "https://gatarsis.example.org/corazones/retorno",
  };

  it("keeps production routes and payments disabled by default", () => {
    expect(publicCampaignEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(campaignSandboxConfig({ NODE_ENV: "production" })).toBeNull();
  });

  it("requires explicit validation, publication and dedicated configuration", () => {
    expect(() => campaignSandboxConfig({ ...live, CAMPAIGN_MP_VALIDATED: "false" })).toThrow();
    expect(() => campaignSandboxConfig({ ...live, CAMPAIGN_MP_ACCEPT_PAYMENTS: "true" })).toThrow();
    expect(() => campaignSandboxConfig({ ...live, MP_ACCESS_TOKEN: live.CAMPAIGN_MP_LIVE_ACCESS_TOKEN })).toThrow();
    expect(() => campaignSandboxConfig({ ...live, CAMPAIGN_MP_SANDBOX: "true" })).toThrow();
    expect(() => campaignSandboxConfig({ ...live, CAMPAIGN_MP_LIVE_RETURN_URL: "https://other.example.org/corazones/retorno" })).toThrow();
  });

  it("uses the existing MP application only with explicit shared live configuration", () => {
    const shared = {
      ...live, MP_ENABLED: "true", CAMPAIGN_MP_SHARED: "true",
      CAMPAIGN_MP_LIVE_ACCESS_TOKEN: "", CAMPAIGN_MP_LIVE_WEBHOOK_SECRET: "",
      MP_ACCESS_TOKEN: "commerce", MP_WEBHOOK_SECRET: "commerce-hook",
    };
    expect(campaignSandboxConfig(shared)).toMatchObject({
      token: "commerce", webhookSecret: "commerce-hook", shared: true,
      sellerId: "700", webhookUrl: live.CAMPAIGN_MP_LIVE_WEBHOOK_URL,
    });
    expect(liveCampaignIntakeEnabled(shared)).toBe(false);
    expect(() => campaignSandboxConfig({ ...shared, MP_ENABLED: "false" })).toThrow();
    expect(() => campaignSandboxConfig({ ...shared, MP_WEBHOOK_SECRET: "" })).toThrow();
    expect(() => campaignSandboxConfig({ ...shared, CAMPAIGN_MP_LIVE_ACCESS_TOKEN: "other" })).toThrow();
    expect(() => campaignSandboxConfig({ ...shared, CAMPAIGN_MP_TEST_ACCESS_TOKEN: "commerce" })).toThrow();
  });

  it("limits DEC-010 to shared credentials and keeps intake independent", () => {
    const deferred = { ...live, CAMPAIGN_MP_VALIDATED: "false", CAMPAIGN_MP_ACCEPT_UNTESTED_SHARED: "true" };
    expect(() => campaignSandboxConfig(deferred)).toThrow();
    const shared = {
      ...deferred, MP_ENABLED: "true", CAMPAIGN_MP_SHARED: "true",
      CAMPAIGN_MP_LIVE_ACCESS_TOKEN: "", CAMPAIGN_MP_LIVE_WEBHOOK_SECRET: "",
      MP_ACCESS_TOKEN: "fixture", MP_WEBHOOK_SECRET: "fixture-hook",
    };
    expect(() => campaignSandboxConfig({ ...shared, CAMPAIGN_MP_ACCEPT_UNTESTED_SHARED: "false" })).toThrow();
    expect(campaignSandboxConfig(shared)?.shared).toBe(true);
    expect(liveCampaignIntakeEnabled(shared)).toBe(false);
    const open = { ...shared, CAMPAIGN_MP_ACCEPT_PAYMENTS: "true" };
    expect(() => campaignSandboxConfig(open)).toThrow();
    expect(campaignSandboxConfig({ ...open, CAMPAIGN_PUBLIC_ENABLED: "true" })?.live).toBe(true);
    expect(() => campaignSandboxConfig({ ...shared, NODE_ENV: "test" })).toThrow();
    expect(() => campaignSandboxConfig({ ...shared, MP_WEBHOOK_SECRET: "" })).toThrow();
  });

  it("discovers only a real shared seller, retries, caches and rejects identity changes", async () => {
    const env = {
      ...live, MP_ENABLED: "true", CAMPAIGN_MP_SHARED: "true",
      CAMPAIGN_MP_LIVE_ACCESS_TOKEN: "", CAMPAIGN_MP_LIVE_WEBHOOK_SECRET: "",
      CAMPAIGN_MP_LIVE_SELLER_ID: "", MP_ACCESS_TOKEN: "fixture", MP_WEBHOOK_SECRET: "hook",
    };
    expect(() => campaignSandboxConfig({ ...live, CAMPAIGN_MP_LIVE_SELLER_ID: "" })).toThrow();
    const config = campaignSandboxConfig(env)!;
    const lookup = jest.spyOn(global, "fetch");
    const reply = (id: unknown, tags: string[] = []) => Response.json({ id, tags });
    try {
      lookup.mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(reply(700, ["test_user"]))
        .mockResolvedValueOnce(reply("bad"))
        .mockResolvedValueOnce(reply(700))
        .mockResolvedValueOnce(reply(701));
      const gateway = createCampaignSandboxGateway(config);
      expect(lookup).not.toHaveBeenCalled();
      for (let n = 0; n < 3; n++) await expect(gateway.verifySeller()).rejects.toThrow();
      expect(config.sellerId).toBe("");
      await Promise.all([gateway.verifySeller(), gateway.verifySeller()]);
      await gateway.verifySeller();
      expect(lookup).toHaveBeenCalledTimes(4);
      expect(lookup).toHaveBeenCalledWith("https://api.mercadopago.com/users/me",
        expect.objectContaining({ headers: { Authorization: "Bearer fixture" } }));
      expect(config.sellerId).toBe("700");
      jest.spyOn(Date, "now").mockReturnValue(Date.now() + 301000);
      await expect(gateway.verifySeller()).rejects.toThrow();
      expect(config.sellerId).toBe("700");
    } finally {
      jest.restoreAllMocks();
    }
  });

  it("can keep the live inbox configured while new payments are stopped", () => {
    const configured = campaignSandboxConfig(live);
    expect(configured?.live).toBe(true);
    expect(campaignInboxProvider(configured!)).toBe("mercado_pago_campaign_live");
    expect(liveCampaignIntakeEnabled(live)).toBe(false);
    expect(liveCampaignIntakeEnabled({ ...live, CAMPAIGN_PUBLIC_ENABLED: "true", CAMPAIGN_MP_ACCEPT_PAYMENTS: "true" })).toBe(true);
  });
});

import { Campaign, CampaignStatus } from "./campaign.entities";
import { heartPosition, muralCounts } from "./campaign-read.service";
import {
  acceptingDonations,
  campaignKey,
  recognition,
  validateMoney,
} from "./campaign.rules";

describe("campaign rules", () => {
  it("uses the active count for sections after historical gaps", () => {
    expect(muralCounts(800, 797)).toEqual({
      remainingHearts: 3,
      extraHearts: 0,
    });
    expect(muralCounts(800, 800)).toEqual({
      remainingHearts: 0,
      extraHearts: 0,
    });
    expect(heartPosition(801, 800)).toEqual({ section: "EXTRA", position: 1 });
  });

  it("admits strictly within the configured interval while active", () => {
    const date = new Date("2026-12-16T00:00:00Z");
    const c = Object.assign(new Campaign(), {
      status: CampaignStatus.ACTIVE,
      startsAt: date,
      endsAt: new Date(date.getTime() + 1000),
    });
    expect(acceptingDonations(c, date)).toBe(true);
    expect(acceptingDonations(c, c.endsAt!)).toBe(false);
    c.status = CampaignStatus.PAUSED;
    expect(acceptingDonations(c, date)).toBe(false);
  });

  it("honors independently authorized messages and anonymous display names", () => {
    expect(
      recognition({
        anonymous: true,
        publishName: true,
        displayName: "A",
        publishMessage: true,
        message: "B",
      }),
    ).toMatchObject({ displayName: null, message: "B", moderation: "PENDING" });
    expect(
      recognition({ anonymous: false, displayName: "A", message: "B" }),
    ).toMatchObject({ displayName: null, message: null });
  });

  it("uses exact positive cents and bounded retry keys", () => {
    expect(() => validateMoney(1)).not.toThrow();
    expect(() => validateMoney(1.25)).toThrow();
    expect(() => validateMoney(2_147_483_648)).toThrow();
    expect(() => campaignKey("short")).toThrow();
  });
});

import { EntityManager } from "typeorm";
import {
  Campaign,
  CampaignDonation,
  CampaignFinancialEntry,
  CampaignHeart,
} from "./campaign.entities";

// DEC-012: cada aporte tiene tantos corazones directos como unidades enteras cubre su saldo vigente.
// El resto suma a la recaudación pero no forma corazones.
export async function assignAfterMovement(
  manager: EntityManager,
  campaign: Campaign,
  donation: CampaignDonation,
  entry: CampaignFinancialEntry,
): Promise<void> {
  const target = Math.floor(
    donation.balanceInCents / donation.unitAmountInCents,
  );
  const criteria = {
    campaignId: campaign.id,
    donationId: donation.id,
    active: true,
  };
  const current = await manager.countBy(CampaignHeart, criteria);
  if (target < current) {
    await setDirectState(
      manager,
      campaign.id,
      donation.id,
      entry.id,
      false,
      current - target,
    );
  }
  if (target > current) {
    const restored = await setDirectState(
      manager,
      campaign.id,
      donation.id,
      entry.id,
      true,
      target - current,
    );
    const missing = target - current - restored;
    if (missing > 0) {
      const start = nextNumbers(campaign, missing);
      await manager.query(
        `
        INSERT INTO campaign_hearts(campaign_id, number, origin, donation_id, created_entry_id, last_entry_id, active, backed_in_cents)
        SELECT $1, n, 'DIRECT', $2, $3, $3, true, $4 FROM generate_series($5::bigint, $6::bigint) AS n
      `,
        [
          campaign.id,
          donation.id,
          entry.id,
          donation.unitAmountInCents,
          start.toString(),
          campaign.lastHeartNumber,
        ],
      );
    }
  }

  await manager.update(
    Campaign,
    { id: campaign.id },
    { lastHeartNumber: campaign.lastHeartNumber },
  );
}

async function setDirectState(
  manager: EntityManager,
  campaignId: string,
  donationId: string,
  entryId: string,
  active: boolean,
  count: number,
) {
  const order = active ? "ASC" : "DESC";
  const rows: { number: string }[] = await manager.query(
    `
    WITH updated AS (
      UPDATE campaign_hearts SET active = $4, last_entry_id = $3
      WHERE campaign_id = $1 AND number IN (
        SELECT number FROM campaign_hearts
        WHERE campaign_id = $1 AND donation_id = $2 AND active != $4
        ORDER BY number ${order} LIMIT $5
      )
      RETURNING number
    )
    SELECT number FROM updated
  `,
    [campaignId, donationId, entryId, active, count],
  );
  return rows.length;
}

function nextNumbers(campaign: Campaign, count: number): bigint {
  const first = BigInt(campaign.lastHeartNumber) + 1n;
  campaign.lastHeartNumber = (first + BigInt(count) - 1n).toString();
  return first;
}

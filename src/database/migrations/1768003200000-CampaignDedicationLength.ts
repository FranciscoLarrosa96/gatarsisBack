import { MigrationInterface, QueryRunner } from "typeorm";

export class CampaignDedicationLength1768003200000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query("ALTER TABLE campaign_donations ALTER COLUMN message TYPE varchar(500)");
  }

  async down(q: QueryRunner): Promise<void> {
    const [row] = await q.query("SELECT EXISTS (SELECT 1 FROM campaign_donations WHERE char_length(message) > 180) AS longer");
    if (row.longer) throw new Error("Cannot shorten existing campaign dedications");
    await q.query("ALTER TABLE campaign_donations ALTER COLUMN message TYPE varchar(180)");
  }
}

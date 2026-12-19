import { MigrationInterface, QueryRunner } from "typeorm";

export class SolidarityCampaigns1767830400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE campaigns (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        slug varchar(100) NOT NULL UNIQUE, title varchar(150) NOT NULL,
        description varchar(1000) NOT NULL, story jsonb NOT NULL,
        funds_purpose varchar(500) NOT NULL, surplus_purpose varchar(500) NOT NULL,
        hero_image_url varchar(2048), hero_image_alt varchar(180),
        currency varchar(3) NOT NULL CHECK (currency = 'ARS'),
        unit_amount_in_cents int NOT NULL CHECK (unit_amount_in_cents > 0),
        heart_goal int NOT NULL CHECK (heart_goal > 0),
        net_goal_in_cents int NOT NULL CHECK (net_goal_in_cents > 0),
        block_size int NOT NULL CHECK (block_size BETWEEN 1 AND 100),
        status varchar(12) NOT NULL CHECK (status IN ('DRAFT','ACTIVE','PAUSED','CLOSED')),
        starts_at timestamptz, ends_at timestamptz, closed_at timestamptz,
        last_heart_number bigint NOT NULL DEFAULT 0 CHECK (last_heart_number BETWEEN 0 AND 9007199254740991),
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (starts_at IS NULL OR ends_at IS NULL OR starts_at < ends_at)
      );
      CREATE TABLE campaign_donations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES campaigns(id),
        origin varchar(10) NOT NULL CHECK (origin IN ('ONLINE','MANUAL')),
        method varchar(16), reference varchar(150),
        request_key varchar(64) NOT NULL, request_hash varchar(64) NOT NULL, token_hash varchar(64) UNIQUE,
        currency varchar(3) NOT NULL CHECK (currency = 'ARS'),
        amount_in_cents int NOT NULL CHECK (amount_in_cents > 0),
        unit_amount_in_cents int NOT NULL CHECK (unit_amount_in_cents > 0),
        balance_in_cents int NOT NULL CHECK (balance_in_cents BETWEEN 0 AND amount_in_cents),
        expires_at timestamptz, credited_at timestamptz,
        anonymous boolean NOT NULL, display_name varchar(60), publish_name boolean NOT NULL,
        message varchar(180), publish_message boolean NOT NULL,
        moderation varchar(10) NOT NULL CHECK (moderation IN ('PENDING','APPROVED','HIDDEN')),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(campaign_id, id), UNIQUE(campaign_id, origin, request_key),
        CHECK (origin <> 'ONLINE' OR (token_hash IS NOT NULL AND expires_at IS NOT NULL))
      );
      CREATE UNIQUE INDEX campaign_manual_reference ON campaign_donations(campaign_id, method, reference)
        WHERE origin = 'MANUAL' AND reference IS NOT NULL;
      CREATE INDEX campaign_recent_donations ON campaign_donations(campaign_id, credited_at DESC, id)
        WHERE balance_in_cents > 0;

      CREATE TABLE campaign_financial_entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES campaigns(id),
        donation_id uuid, related_entry_id uuid,
        kind varchar(20) NOT NULL CHECK (kind IN ('CREDIT','REFUND','CHARGEBACK','RESTORE','REVIEW','RECONCILIATION')),
        source varchar(40) NOT NULL, economic_key varchar(220),
        request_key varchar(64) NOT NULL, request_hash varchar(64) NOT NULL,
        currency varchar(3) NOT NULL,
        amount_in_cents int NOT NULL CHECK (amount_in_cents >= 0),
        actor_id uuid REFERENCES admin_users(id), reference varchar(200), reason varchar(500),
        effective_at timestamptz NOT NULL,
        fees_in_cents int, net_in_cents int, settled_in_cents int, fully_settled boolean, revision int,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(campaign_id, id), UNIQUE(campaign_id, request_key), UNIQUE(campaign_id, related_entry_id, revision),
        FOREIGN KEY(campaign_id, donation_id) REFERENCES campaign_donations(campaign_id, id),
        FOREIGN KEY(campaign_id, related_entry_id) REFERENCES campaign_financial_entries(campaign_id, id),
        CHECK (kind IN ('REVIEW','RECONCILIATION') OR (amount_in_cents > 0 AND donation_id IS NOT NULL)),
        CHECK (kind <> 'RECONCILIATION' OR (related_entry_id IS NOT NULL AND revision IS NOT NULL AND revision > 0 AND fully_settled IS NOT NULL)),
        CHECK (NOT fully_settled OR settled_in_cents IS NOT NULL)
      );
      CREATE UNIQUE INDEX campaign_economic_identity ON campaign_financial_entries(source, economic_key)
        WHERE economic_key IS NOT NULL;
      CREATE UNIQUE INDEX campaign_primary_credit ON campaign_financial_entries(donation_id) WHERE kind = 'CREDIT';
      CREATE INDEX campaign_entry_history ON campaign_financial_entries(campaign_id, created_at DESC, id);
      CREATE INDEX campaign_entry_related ON campaign_financial_entries(campaign_id, related_entry_id, kind);

      CREATE TABLE campaign_hearts (
        campaign_id uuid NOT NULL REFERENCES campaigns(id), number bigint NOT NULL CHECK (number BETWEEN 1 AND 9007199254740991),
        origin varchar(12) NOT NULL CHECK (origin IN ('DIRECT','COLLECTIVE')), donation_id uuid,
        created_entry_id uuid NOT NULL, last_entry_id uuid NOT NULL, active boolean NOT NULL,
        backed_in_cents int NOT NULL CHECK (backed_in_cents > 0),
        PRIMARY KEY(campaign_id, number),
        FOREIGN KEY(campaign_id, donation_id) REFERENCES campaign_donations(campaign_id, id),
        FOREIGN KEY(campaign_id, created_entry_id) REFERENCES campaign_financial_entries(campaign_id, id),
        FOREIGN KEY(campaign_id, last_entry_id) REFERENCES campaign_financial_entries(campaign_id, id),
        CHECK ((origin = 'DIRECT') = (donation_id IS NOT NULL))
      );
      CREATE INDEX campaign_active_hearts ON campaign_hearts(campaign_id, number) WHERE active;
      CREATE INDEX campaign_donation_hearts ON campaign_hearts(campaign_id, donation_id, active, number);
      CREATE TABLE campaign_heart_shares (
        campaign_id uuid NOT NULL, heart_number bigint NOT NULL, donation_id uuid NOT NULL,
        amount_in_cents int NOT NULL CHECK (amount_in_cents > 0),
        PRIMARY KEY(campaign_id, heart_number, donation_id),
        FOREIGN KEY(campaign_id, heart_number) REFERENCES campaign_hearts(campaign_id, number),
        FOREIGN KEY(campaign_id, donation_id) REFERENCES campaign_donations(campaign_id, id)
      );
      CREATE INDEX campaign_donor_shares ON campaign_heart_shares(campaign_id, donation_id, heart_number);

      CREATE TABLE campaign_heart_changes (
        campaign_id uuid NOT NULL,
        heart_number bigint NOT NULL,
        entry_id uuid NOT NULL,
        active boolean NOT NULL,
        PRIMARY KEY (campaign_id, heart_number, entry_id),
        FOREIGN KEY (campaign_id, heart_number) REFERENCES campaign_hearts(campaign_id, number),
        FOREIGN KEY (campaign_id, entry_id) REFERENCES campaign_financial_entries(campaign_id, id)
      );
      CREATE FUNCTION campaign_heart_state_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO campaign_heart_changes (campaign_id, heart_number, entry_id, active)
          VALUES (NEW.campaign_id, NEW.number, NEW.last_entry_id, NEW.active);
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER campaign_heart_state_audit AFTER UPDATE OF active ON campaign_hearts
        FOR EACH ROW WHEN (OLD.active IS DISTINCT FROM NEW.active) EXECUTE FUNCTION campaign_heart_state_audit();

      CREATE FUNCTION campaign_financial_entry_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Campaign financial entries are append-only';
      END;
      $$;
      CREATE TRIGGER campaign_financial_entry_immutable
        BEFORE UPDATE OR DELETE ON campaign_financial_entries
        FOR EACH ROW EXECUTE FUNCTION campaign_financial_entry_immutable();
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM campaign_financial_entries) THEN
          RAISE EXCEPTION 'Campaign financial history prevents schema rollback';
        END IF;
      END $$;
      DROP TABLE campaign_heart_changes, campaign_heart_shares, campaign_hearts, campaign_financial_entries, campaign_donations, campaigns;
      DROP FUNCTION campaign_financial_entry_immutable();
      DROP FUNCTION campaign_heart_state_audit();
    `);
  }
}

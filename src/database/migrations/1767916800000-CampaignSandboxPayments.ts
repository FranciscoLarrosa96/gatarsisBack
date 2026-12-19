import { MigrationInterface, QueryRunner } from "typeorm";

export class CampaignSandboxPayments1767916800000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE campaign_checkouts (
        donation_id uuid PRIMARY KEY REFERENCES campaign_donations(id),
        external_reference varchar(80) NOT NULL UNIQUE,
        seller_id varchar(32) NOT NULL,
        state varchar(16) NOT NULL CHECK (state IN ('CREATING','READY','REVIEW')),
        preference_id varchar(100) UNIQUE,
        checkout_url text,
        created_at timestamptz NOT NULL DEFAULT now(),
        next_check_at timestamptz NOT NULL,
        reconcile_until timestamptz NOT NULL,
        failures int NOT NULL DEFAULT 0,
        search_offset int NOT NULL DEFAULT 0 CHECK (search_offset >= 0),
        last_error varchar(80),
        CHECK ((state = 'READY') = (preference_id IS NOT NULL AND checkout_url IS NOT NULL))
      );
      CREATE INDEX campaign_checkouts_schedule ON campaign_checkouts(seller_id, next_check_at);
      CREATE TABLE campaign_provider_payments (
        seller_id varchar(32) NOT NULL,
        provider_payment_id varchar(32) NOT NULL,
        donation_id uuid REFERENCES campaign_donations(id),
        external_reference varchar(200),
        merchant_order_id varchar(32),
        provider_status varchar(32) NOT NULL,
        status_detail varchar(80),
        provider_updated_at timestamptz NOT NULL,
        amount_in_cents int NOT NULL CHECK (amount_in_cents > 0),
        currency varchar(3) NOT NULL,
        reason varchar(80),
        financial_entry_id uuid REFERENCES campaign_financial_entries(id),
        PRIMARY KEY (seller_id, provider_payment_id)
      );
      CREATE INDEX campaign_provider_payments_donation ON campaign_provider_payments(donation_id, provider_updated_at DESC);
      CREATE INDEX campaign_webhook_schedule ON webhook_events(provider, status, next_attempt_at, received_at);
    `);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM campaign_checkouts)
          OR EXISTS (SELECT 1 FROM campaign_provider_payments)
          OR EXISTS (SELECT 1 FROM webhook_events
                     WHERE provider IN ('mercado_pago_campaign_test', 'mercado_pago_campaign_live'))
        THEN RAISE EXCEPTION 'Campaign provider history prevents schema rollback'; END IF;
      END $$;
      DROP INDEX campaign_webhook_schedule;
      DROP TABLE campaign_provider_payments, campaign_checkouts;
    `);
  }
}

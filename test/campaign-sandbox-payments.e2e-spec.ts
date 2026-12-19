import { createHmac, randomInt, randomUUID } from "node:crypto";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { SchedulerRegistry } from "@nestjs/schedule";
import { hash } from "bcryptjs";
import { WebhookSignatureValidator } from "mercadopago";
import request = require("supertest");
import { DataSource } from "typeorm";
import { AdminRole, AdminUser } from "../src/admin/entities/admin-user.entity";
import { AppModule } from "../src/app.module";
import {
  CampaignDonation,
  CampaignFinancialEntry,
  EntryKind,
} from "../src/campaigns/campaign.entities";
import { CampaignPaymentWorker } from "../src/payments/campaign-payment-worker";
import {
  campaignSandboxConfig,
  CAMPAIGN_SANDBOX_CONFIG,
  CAMPAIGN_SANDBOX_GATEWAY,
  CampaignSandboxConfig,
} from "../src/payments/campaign-sandbox.config";
import {
  CampaignRemoteChargeback,
  CampaignRemotePayment,
  CampaignRemotePreference,
  CampaignRemoteRefund,
  CampaignSandboxGateway,
} from "../src/payments/campaign-sandbox.gateway";
import { PaymentsService } from "../src/payments/payments.service";

const config: CampaignSandboxConfig = {
  token: "fixture-only",
  // Scope the worker leases to this run, even when PostgreSQL retains old fixtures.
  sellerId: String(randomInt(100_000, 1_000_000_000_000)),
  webhookSecret: "fixture-signature-only",
  webhookUrl: "https://test.example.org/api/v1/webhooks/mercado-pago/campaigns",
  returnUrl: "https://test.example.org/corazones",
};
const hook = "/api/v1/webhooks/mercado-pago/campaigns";
const privateApi = "/api/v1/campaign-payments";
const adminApi = "/api/v1/admin/campaigns";
const cents = 100_000;
jest.setTimeout(30_000);

describe("campaign Checkout Pro (isolated PostgreSQL and contract fixtures)", () => {
  let app: INestApplication;
  let db: DataSource;
  let worker: CampaignPaymentWorker;
  let admin: string;
  // Preference IDs are globally unique and event IDs participate in deduplication.
  let sequence = randomInt(1_000_000_000, 100_000_000_000_000);
  const payments = new Map<string, CampaignRemotePayment>();
  const preferences = new Map<string, CampaignRemotePreference>();
  const refunds = new Map<string, CampaignRemoteRefund[]>();
  const disputes = new Map<string, CampaignRemoteChargeback>();
  const orders = new Map<
    string,
    Awaited<ReturnType<CampaignSandboxGateway["merchantOrder"]>>
  >();
  function required<T>(value: T | undefined): T {
    if (value === undefined) throw new Error("Missing provider fixture");
    return value;
  }
  const findPaymentPage = jest.fn<
    ReturnType<CampaignSandboxGateway["findPaymentPage"]>,
    [string, number]
  >(async (reference) => ({
    ids: [...payments]
      .filter(([, payment]) => payment.external_reference === reference)
      .map(([id]) => id),
    nextOffset: 0,
  }));
  const create = jest.fn<
    ReturnType<CampaignSandboxGateway["create"]>,
    Parameters<CampaignSandboxGateway["create"]>
  >(async (input) => {
    const body = input.body;
    const reference = required(body.external_reference);
    const preference: CampaignRemotePreference = {
      id: `preference-${++sequence}`,
      collector_id: Number(config.sellerId),
      init_point: `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=${sequence}`,
      external_reference: reference,
      items: body.items,
    };
    preferences.set(reference, preference);
    return preference;
  });
  const gateway: CampaignSandboxGateway = {
    verifySeller: async () => {},
    signCheck: (input) =>
      WebhookSignatureValidator.validate({
        ...input,
        secret: config.webhookSecret,
        toleranceSeconds: 300,
      }),
    create,
    findPaymentPage,
    findPreferences: async (ref) =>
      preferences.has(ref) ? [required(preferences.get(ref))] : [],
    getPayment: async (id) => required(payments.get(id)),
    merchantOrder: async (id) => required(orders.get(id)),
    refunds: async (id) => refunds.get(id) ?? [],
    chargeback: async (id) => required(disputes.get(id)),
  };

  beforeAll(async () => {
    process.env.DATABASE_NAME ??= "gatarsis_test";
    if (
      !process.env.DATABASE_NAME.endsWith("_test") ||
      !["127.0.0.1", "localhost", "::1"].includes(
        process.env.DATABASE_HOST ?? "localhost",
      ) ||
      process.env.NODE_ENV === "production"
    )
      throw new Error("Use isolated local PostgreSQL");
    process.env.MP_ENABLED = "false";
    const testing = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CAMPAIGN_SANDBOX_CONFIG)
      .useValue(config)
      .overrideProvider(CAMPAIGN_SANDBOX_GATEWAY)
      .useValue(gateway)
      .compile();
    app = testing.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.setGlobalPrefix("api/v1");
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
    await app.init();
    app
      .get(SchedulerRegistry)
      .getCronJob("campaignSandboxPaymentWorker")
      .stop();
    db = app.get(DataSource);
    worker = app.get(CampaignPaymentWorker);
    await db.runMigrations();
    const email = `f3-${randomUUID()}@example.test`;
    const password = "campaign-testing-only";
    await db
      .getRepository(AdminUser)
      .save({
        email,
        passwordHash: await hash(password, 4),
        role: AdminRole.ADMIN,
        active: true,
      });
    const login = await req()
      .post("/api/v1/admin/auth/login")
      .send({ email, password })
      .expect(200);
    admin = login.body.accessToken;
  });
  afterAll(async () => {
    await app?.close();
  });

  function req() {
    return request(app.getHttpServer());
  }
  const clientIp = () => `192.0.2.${(sequence % 250) + 1}`;
  const bearer = (token: string) => `Bearer ${token}`;
  function adminPost(path: string) {
    return req()
      .post(path)
      .set("Authorization", bearer(admin))
      .set("Idempotency-Key", randomUUID());
  }
  async function campaign(goal = 800) {
    const slug = `fase3-${randomUUID()}`;
    const { body } = await adminPost(adminApi)
      .send({
        slug,
        title: "Prueba de corazones",
        fundsPurpose: "Deuda veterinaria",
        surplusPurpose: "Deuda veterinaria",
        unitAmountInCents: cents,
        heartGoal: goal,
        netGoalInCents: 80_000_000,
      })
      .expect(201);
    await adminPost(`${adminApi}/${body.id}/publish`).expect(201);
    return {
      id: body.id as string,
      slug,
      admin: `${adminApi}/${body.id}`,
      url: `/api/v1/campaigns/${slug}`,
    };
  }
  async function intent(c: Awaited<ReturnType<typeof campaign>>, quantity = 1) {
    const { body } = await req()
      .post(`${c.url}/donations`)
      .set("X-Forwarded-For", clientIp())
      .set("Idempotency-Key", randomUUID())
      .send({ quantity })
      .expect(201);
    const donation = await db
      .getRepository(CampaignDonation)
      .findOneByOrFail({ campaignId: c.id, amountInCents: quantity * cents });
    return {
      token: body.publicToken as string,
      donation,
      ref: `gatarsis-campaign-v1:${donation.id}`,
    };
  }
  const checkout = (token: string) =>
    req()
      .post(`${privateApi}/checkout`)
      .set("X-Forwarded-For", clientIp())
      .set("Authorization", bearer(token));
  const status = (token: string) =>
    req()
      .get(`${privateApi}/status`)
      .set("Authorization", bearer(token))
      .expect(200);
  const progress = (c: Awaited<ReturnType<typeof campaign>>) =>
    req().get(`${c.url}/progress`).expect(200);
  function payment(
    i: Awaited<ReturnType<typeof intent>>,
    overrides: CampaignRemotePayment = {},
  ) {
    const id = ++sequence;
    const orderId = ++sequence;
    const pref = required(preferences.get(i.ref));
    orders.set(String(orderId), {
      id: orderId,
      collector: { id: Number(config.sellerId) },
      preference_id: pref.id,
      external_reference: i.ref,
      payments: [{ id }],
    });
    const now = new Date(Date.now() - 500).toISOString();
    payments.set(String(id), {
      id,
      live_mode: false,
      collector_id: Number(config.sellerId),
      status: "approved",
      status_detail: "accredited",
      external_reference: i.ref,
      transaction_amount: i.donation.amountInCents / 100,
      currency_id: "ARS",
      order: { id: orderId },
      date_approved: now,
      date_last_updated: now,
      transaction_amount_refunded: 0,
      ...overrides,
    });
    return String(id);
  }
  function revise(id: string, change: CampaignRemotePayment) {
    const old = required(payments.get(id));
    const date_last_updated = new Date(
      Date.parse(required(old.date_last_updated)) + 10,
    ).toISOString();
    payments.set(id, { ...old, date_last_updated, ...change });
  }
  function notify(
    id: string,
    type = "payment",
    eventId = String(++sequence),
    valid = true,
  ) {
    const ts = String(Math.floor(Date.now() / 1_000));
    const rid = randomUUID();
    const signature = createHmac("sha256", config.webhookSecret)
      .update(`id:${id};request-id:${rid};ts:${ts};`)
      .digest("hex");
    return req()
      .post(hook)
      .query({ "data.id": id, type })
      .set("x-request-id", rid)
      .set("x-signature", `ts=${ts},v1=${valid ? signature : "0".repeat(64)}`)
      .send({ id: eventId, type, data: { id }, live_mode: config.live === true });
  }
  async function observe(id: string, type?: string) {
    await notify(id, type).expect(200);
    await worker.processInbox();
  }

  it("processes only live resources in the live inbox and records production evidence separately", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    const wrong = payment(i);
    const live = payment(i, { live_mode: true });
    const eventId = String(++sequence);
    await notify(live, "payment", eventId).expect(200);
    config.live = true;
    config.shared = true;
    try {
      await notify(live, "payment", eventId).expect(200);
      await notify(wrong).expect(200);
      await worker.processInbox();
      const commerce = payment(i, { live_mode: true, external_reference: randomUUID() });
      await observe(commerce);
      expect(await db.query(
        "SELECT 1 FROM campaign_provider_payments WHERE seller_id=$1 AND provider_payment_id=$2",
        [config.sellerId, commerce],
      )).toHaveLength(0);
      expect((await progress(c)).body.completedHearts).toBe(1);
      const entries = await db.getRepository(CampaignFinancialEntry).findBy({
        campaignId: c.id, kind: EntryKind.CREDIT,
      });
      expect(entries).toHaveLength(1);
      expect(entries[0].reference).toBe(`mp-live:${config.sellerId}:${live}`);
      const retained = await db.query(
        "SELECT provider,status FROM webhook_events WHERE provider_resource_id=$1 ORDER BY provider",
        [live],
      );
      expect(retained).toEqual([
        { provider: "mercado_pago_campaign_live", status: "PROCESSED" },
        { provider: "mercado_pago_campaign_test", status: "PENDING" },
      ]);
    } finally {
      delete config.shared;
      delete config.live;
      await db.query("DELETE FROM webhook_events WHERE provider='mercado_pago_campaign_test' AND provider_resource_id=$1", [live]);
    }
  });

  it("quotes whole hearts only and creates at most one preference under a concurrent retry", async () => {
    const c = await campaign();
    for (const input of [
      { quantity: 1.5 },
      { quantity: 0 },
      { quantity: 3, amountInCents: 1 },
    ]) {
      await req()
        .post(`${c.url}/donations`)
        .set("Idempotency-Key", randomUUID())
        .send(input)
        .expect(400);
    }
    const i = await intent(c, 3);
    await checkout(i.token).send({ amountInCents: 1 }).expect(400);
    const before = create.mock.calls.length;
    await Promise.all([
      checkout(i.token).expect(201),
      checkout(i.token).expect(201),
    ]);
    const response = await checkout(i.token).expect(201);
    expect(create.mock.calls.length - before).toBe(1);
    expect(create.mock.calls.at(-1)?.[0].body).toMatchObject({
      items: [{ quantity: 3, unit_price: 1_000, currency_id: "ARS" }],
      external_reference: i.ref,
      notification_url: config.webhookUrl,
    });
    expect(JSON.stringify(create.mock.calls.at(-1))).not.toContain(i.token);
    expect(response.body).toMatchObject({
      checkoutState: "READY",
      amountInCents: 300_000,
    });
    expect((await progress(c)).body.completedHearts).toBe(0);
  });

  it("recovers a remotely created preference after an ambiguous response without posting again", async () => {
    const c = await campaign();
    const i = await intent(c);
    const normal = required(create.getMockImplementation());
    create.mockImplementationOnce(async (input) => {
      await normal(input);
      throw new Error("remote response lost");
    });
    const before = create.mock.calls.length;
    expect((await checkout(i.token).expect(201)).body.checkoutState).toBe(
      "REVIEW",
    );
    expect((await checkout(i.token).expect(201)).body.checkoutState).toBe(
      "REVIEW",
    );
    await worker.recoverPending();
    expect((await checkout(i.token).expect(201)).body.checkoutState).toBe(
      "READY",
    );
    expect(create.mock.calls.length - before).toBe(1);
  });

  it("verifies signature, persists before work and deduplicates concurrent deliveries without legacy effects", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    const id = payment(i);
    const eventId = String(++sequence);
    await notify(id, "payment", eventId, false).expect(401);
    await Promise.all([
      notify(id, "payment", eventId).expect(200),
      notify(id, "payment", eventId).expect(200),
    ]);
    expect((await progress(c)).body.completedHearts).toBe(0);
    await app.get(PaymentsService).processWebhookInbox();
    expect((await progress(c)).body.completedHearts).toBe(0);
    await Promise.all([worker.processInbox(), worker.processInbox()]);
    expect((await status(i.token)).body).toMatchObject({
      status: "CONFIRMED",
      heartNumbers: [1],
    });
    expect(
      await db
        .getRepository(CampaignFinancialEntry)
        .countBy({ campaignId: c.id, kind: EntryKind.CREDIT }),
    ).toBe(1);
  });

  it("projects pending, rejected and cancelled without credit and discards stale snapshots", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    const id = payment(i, {
      status: "pending",
      status_detail: "pending_waiting_payment",
      date_approved: undefined,
    });
    const old = required(payments.get(id));
    await observe(id);
    expect((await status(i.token)).body.paymentState).toBe("PENDING");
    revise(id, { status: "rejected", status_detail: "cc_rejected" });
    await observe(id);
    expect((await status(i.token)).body.paymentState).toBe("REJECTED");
    revise(id, { status: "cancelled", status_detail: "expired" });
    await observe(id);
    payments.set(id, old);
    await observe(id);
    expect((await status(i.token)).body.paymentState).toBe("CANCELLED");
    expect((await progress(c)).body.grossRaisedInCents).toBe(0);
  });

  it("recovers without webhook or return after provider error, expiry, goal and closure", async () => {
    const c = await campaign(1);
    const i = await intent(c, 2);
    await checkout(i.token).expect(201);
    await adminPost(`${c.admin}/donations/manual`)
      .send({
        amountInCents: cents,
        method: "TRANSFER",
        occurredAt: new Date().toISOString(),
        reference: randomUUID(),
      })
      .expect(201);
    await adminPost(`${c.admin}/close`).expect(201);
    await db
      .getRepository(CampaignDonation)
      .update(i.donation.id, { expiresAt: new Date(Date.now() - 10) });
    payment(i);
    const due = () =>
      db.query(
        "UPDATE campaign_checkouts SET next_check_at=now() WHERE donation_id=$1",
        [i.donation.id],
      );
    await due();
    findPaymentPage.mockRejectedValueOnce(new Error("temporary outage"));
    await worker.recoverPending();
    expect((await status(i.token)).body.status).toBe("EXPIRED");
    await due();
    await worker.recoverPending();
    expect((await progress(c)).body).toMatchObject({
      completedHearts: 3,
      extraHearts: 2,
    });
  });

  it("records wrong amounts, currency, ambiguous resources and a second real payment for review", async () => {
    const c = await campaign();
    const i = await intent(c, 3);
    await checkout(i.token).expect(201);
    for (const amount of [2999.99, 3000.01, 4000])
      await observe(payment(i, { transaction_amount: amount }));
    await observe(payment(i, { currency_id: "USD" }));
    await observe(
      payment(i, { external_reference: "legacy-order-or-unresolved" }),
    );
    expect((await progress(c)).body).toMatchObject({
      grossRaisedInCents: 0,
      completedHearts: 0,
    });
    await observe(payment(i));
    await observe(payment(i));
    expect((await progress(c)).body).toMatchObject({
      grossRaisedInCents: 300_000,
      completedHearts: 3,
    });
    expect((await status(i.token)).body.requiresReview).toBe(true);
    const review = await req()
      .get("/api/v1/admin/campaign-payments/review")
      .set("Authorization", bearer(admin))
      .expect(200);
    expect(review.body.payments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          amount_in_cents: 299_999,
          reason: "AMOUNT_OR_CURRENCY_MISMATCH",
        }),
        expect.objectContaining({
          amount_in_cents: 300_001,
          reason: "AMOUNT_OR_CURRENCY_MISMATCH",
        }),
        expect.objectContaining({
          amount_in_cents: 400_000,
          reason: "AMOUNT_OR_CURRENCY_MISMATCH",
        }),
        expect.objectContaining({
          currency: "USD",
          reason: "AMOUNT_OR_CURRENCY_MISMATCH",
        }),
        expect.objectContaining({
          donation_id: null,
          reason: "REFERENCE_UNRESOLVED",
        }),
        expect.objectContaining({ reason: "ADDITIONAL_PAYMENT" }),
      ]),
    );
  });

  it("leaves live or wrong-seller resources out of the campaign", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    await observe(payment(i, { live_mode: true }));
    await observe(payment(i, { collector_id: 99999 }));
    expect((await progress(c)).body.completedHearts).toBe(0);
    expect(
      await db
        .getRepository(CampaignFinancialEntry)
        .countBy({ campaignId: c.id }),
    ).toBe(0);
  });

  it("applies a first-seen refunded payment and its loss in the same transaction", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    const id = payment(i, {
      status: "refunded",
      status_detail: "refunded",
      transaction_amount_refunded: 1000,
    });
    refunds.set(id, [
      {
        id: ++sequence,
        payment_id: Number(id),
        amount: 1000,
        status: "approved",
        date_created: new Date(Date.now() - 100).toISOString(),
      },
    ]);
    await observe(id);
    expect((await progress(c)).body).toMatchObject({
      completedHearts: 0,
      grossRaisedInCents: 0,
    });
    const journal = await db
      .getRepository(CampaignFinancialEntry)
      .findBy({ campaignId: c.id });
    expect(journal.map((e) => e.kind).sort()).toEqual([
      EntryKind.CREDIT,
      EntryKind.REFUND,
    ]);
  });

  it("reconciles partial and total confirmed refund identities, preserves the historical URLs and handles overlap", async () => {
    const c = await campaign();
    const i = await intent(c, 5);
    await checkout(i.token).expect(201);
    const id = payment(i);
    await observe(id);
    const date_created = new Date(Date.now() - 100).toISOString();
    const first = {
      id: ++sequence,
      payment_id: Number(id),
      amount: 1250,
      status: "approved",
      date_created,
    };
    refunds.set(id, [first, first]);
    revise(id, {
      status_detail: "partially_refunded",
      transaction_amount_refunded: 1250,
    });
    await observe(id);
    await observe(id);
    const partial = (await progress(c)).body;
    expect(partial).toMatchObject({
      grossRaisedInCents: 375_000,
      completedHearts: 3,
    });
    expect(partial).not.toHaveProperty("collectivePartial");
    const caseId = String(++sequence);
    disputes.set(caseId, {
      id: caseId,
      payments: [id],
      amount: "1250.00",
      currency: "ARS",
      coverage_applied: false,
    });
    revise(id, { status: "charged_back", status_detail: "settled" });
    await observe(caseId, "chargebacks");
    expect((await progress(c)).body.grossRaisedInCents).toBe(375_000);
    refunds.set(id, [first, { ...first, id: ++sequence, amount: 3750 }]);
    revise(id, {
      status: "refunded",
      status_detail: "refunded",
      transaction_amount_refunded: 5000,
    });
    await observe(id);
    expect((await progress(c)).body).toMatchObject({
      grossRaisedInCents: 0,
      completedHearts: 0,
      highestHeartNumber: 5,
    });
    expect((await req().get(`${c.url}/hearts/5`).expect(200)).body.status).toBe(
      "REVERSED",
    );
  });

  it("records confirmed chargeback once and restores only when seller coverage is verified", async () => {
    const c = await campaign();
    const i = await intent(c, 2);
    await checkout(i.token).expect(201);
    const id = payment(i);
    await observe(id);
    const caseId = String(++sequence);
    const caseData = {
      id: caseId,
      payments: [id],
      amount: 2000,
      currency: "ARS",
    };
    disputes.set(caseId, { ...caseData, coverage_applied: false });
    revise(id, { status: "charged_back", status_detail: "settled" });
    await observe(caseId, "chargebacks");
    await observe(caseId, "chargebacks");
    expect((await progress(c)).body.grossRaisedInCents).toBe(0);
    disputes.set(caseId, { ...caseData, coverage_applied: true });
    revise(id, { status: "charged_back", status_detail: "reimbursed" });
    await observe(caseId, "chargebacks");
    expect((await status(i.token)).body).toMatchObject({
      status: "CONFIRMED",
      heartNumbers: [1, 2],
    });
  });

  it("reuses the signed inbox after an assignment failure and records quoted fees separately from settlement", async () => {
    const c = await campaign();
    const i = await intent(c);
    await checkout(i.token).expect(201);
    const id = payment(i, {
      fee_details: [
        { amount: 10, fee_payer: "collector", type: "mercadopago_fee" },
      ],
      transaction_details: { net_received_amount: 990 },
    });
    const eventId = String(++sequence);
    await db.query(`ALTER TABLE campaign_hearts ADD CONSTRAINT f3_assignment_failure
      CHECK (campaign_id <> '${c.id}'::uuid) NOT VALID`);
    try {
      await notify(id, "payment", eventId).expect(200);
      await worker.processInbox();
      expect(
        await db
          .getRepository(CampaignFinancialEntry)
          .countBy({ campaignId: c.id }),
      ).toBe(0);
    } finally {
      await db.query(
        "ALTER TABLE campaign_hearts DROP CONSTRAINT f3_assignment_failure",
      );
    }
    await db.query(
      `UPDATE webhook_events SET next_attempt_at=now()
      WHERE provider='mercado_pago_campaign_test' AND provider_resource_id=$1 AND status='RETRY'`,
      [id],
    );
    await worker.processInbox();
    const credit = await db
      .getRepository(CampaignFinancialEntry)
      .findOneByOrFail({ campaignId: c.id, kind: EntryKind.CREDIT });
    const dashboard = () =>
      req()
        .get(`${c.admin}/dashboard`)
        .set("Authorization", bearer(admin))
        .expect(200);
    expect((await dashboard()).body).toMatchObject({
      grossRaisedInCents: 100_000,
      knownNetInCents: 99_000,
      verifiedFeesInCents: 1_000,
      settledInCents: null,
      pendingSettlementCount: 1,
    });
    await adminPost(`${c.admin}/financial-entries/${credit.id}/reconcile`)
      .send({
        reference: "fixture-reporte",
        settledInCents: 99_000,
        fullySettled: true,
      })
      .expect(201);
    await observe(id);
    expect((await dashboard()).body).toMatchObject({
      settledInCents: 99_000,
      pendingSettlementCount: 0,
      knownNetInCents: 99_000,
    });
    const other = await intent(c, 2);
    await checkout(other.token).expect(201);
    await observe(payment(other));
    const otherCredit = await db
      .getRepository(CampaignFinancialEntry)
      .findOneByOrFail({
        donationId: other.donation.id,
        kind: EntryKind.CREDIT,
      });
    await adminPost(`${c.admin}/financial-entries/${otherCredit.id}/reconcile`)
      .send({
        reference: "fixture-reporte",
        settledInCents: 199_000,
        fullySettled: true,
      })
      .expect(409);
  });
});

describe("campaign sandbox runtime isolation", () => {
  it("refuses a production process or the legacy gateway", () => {
    expect(() =>
      campaignSandboxConfig({
        CAMPAIGN_MP_SANDBOX: "true",
        NODE_ENV: "production",
      }),
    ).toThrow(/isolated/);
    expect(() =>
      campaignSandboxConfig({
        CAMPAIGN_MP_SANDBOX: "true",
        MP_ENABLED: "true",
      }),
    ).toThrow(/isolated/);
    expect(campaignSandboxConfig({ NODE_ENV: "test" })).toBeNull();
  });
});

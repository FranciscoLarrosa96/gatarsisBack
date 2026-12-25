import { randomUUID } from "node:crypto";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { hash } from "bcryptjs";
import request = require("supertest");
import { DataSource } from "typeorm";
import { AdminRole, AdminUser } from "../src/admin/entities/admin-user.entity";
import { AppModule } from "../src/app.module";
import { CampaignFinanceService } from "../src/campaigns/campaign-finance.service";
import {
  AdjustmentKind,
  CampaignDonation,
  CampaignFinancialEntry,
  EntryKind,
} from "../src/campaigns/campaign.entities";

const unit = 100_000;
jest.setTimeout(30_000);

describe("solidarity campaigns (PostgreSQL)", () => {
  let app: INestApplication;
  let db: DataSource;
  let finance: CampaignFinanceService;
  let token: string;

  beforeAll(async () => {
    process.env.DATABASE_NAME ??= "gatarsis_test";
    if (
      !process.env.DATABASE_NAME.endsWith("_test") ||
      !["127.0.0.1", "localhost", "::1"].includes(
        process.env.DATABASE_HOST ?? "localhost",
      ) ||
      process.env.NODE_ENV === "production"
    ) {
      throw new Error(
        "Campaign integration tests require isolated local PostgreSQL",
      );
    }
    process.env.MP_ENABLED = "false";
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = app.get(DataSource);
    finance = app.get(CampaignFinanceService);
    await db.runMigrations();

    const email = `campaign-${randomUUID()}@example.test`;
    const password = "Campaigns-test-only-2026";
    await db.getRepository(AdminUser).save({
      email,
      passwordHash: await hash(password, 4),
      role: AdminRole.ADMIN,
      active: true,
    });
    const login = await request(app.getHttpServer())
      .post("/api/v1/admin/auth/login")
      .send({ email, password })
      .expect(200);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  const adminPath = "/api/v1/admin/campaigns";
  const publicPath = (slug: string) => `/api/v1/campaigns/${slug}`;
  const post = (url: string, key = randomUUID()) =>
    request(app.getHttpServer())
      .post(url)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", key);
  const authGet = (url: string) =>
    request(app.getHttpServer())
      .get(url)
      .set("Authorization", `Bearer ${token}`);

  async function campaign(heartGoal = 800, publish = true) {
    const slug = `camp-${randomUUID()}`;
    const created = await post(adminPath)
      .send({
        slug,
        title: `${heartGoal} corazones, un deseo.`,
        fundsPurpose: "Deuda veterinaria",
        surplusPurpose: "Deuda veterinaria",
        unitAmountInCents: unit,
        heartGoal,
        netGoalInCents: 80_000_000,
        blockSize: 100,
      })
      .expect(201);
    const id: string = created.body.id;
    if (publish) await post(`${adminPath}/${id}/publish`).expect(201);
    return { id, slug, admin: `${adminPath}/${id}`, public: publicPath(slug) };
  }

  const progress = (url: string) =>
    request(app.getHttpServer()).get(`${url}/progress`).expect(200);
  function manualBody(amountInCents: number) {
    return {
      amountInCents,
      method: "TRANSFER",
      occurredAt: new Date().toISOString(),
      reference: randomUUID(),
    };
  }
  function manual(admin: string, amountInCents: number) {
    return post(`${admin}/donations/manual`)
      .send(manualBody(amountInCents))
      .expect(201);
  }
  function adjust(
    admin: string,
    donationId: string,
    kind: AdjustmentKind,
    amountInCents: number,
    relatedEntryId?: string,
  ) {
    return post(`${admin}/donations/${donationId}/adjust`).send({
      kind,
      amountInCents,
      occurredAt: new Date().toISOString(),
      reference: randomUUID(),
      reason: "Evidencia externa de prueba",
      relatedEntryId,
    });
  }

  it("guards administrative actions and validates terms, states, DTOs and recognition", async () => {
    await request(app.getHttpServer()).post(adminPath).send({}).expect(401);
    await post(adminPath).send({}).expect(400);
    const c = await campaign(800, false);
    await request(app.getHttpServer()).get(c.public).expect(404);
    await post(`${c.admin}/resume`).expect(409);
    await post(`${c.admin}/publish`).expect(201);
    await request(app.getHttpServer())
      .patch(c.admin)
      .set("Authorization", `Bearer ${token}`)
      .send({ unitAmountInCents: 5 })
      .expect(409);
    await post(`${c.admin}/donations/manual`).send(manualBody(0)).expect(400);
    await post(c.admin + "/donations/manual")
      .send({ ...manualBody(unit), recognition: { publishMessage: true, message: "a".repeat(501) } })
      .expect(400);
    const donated = await post(`${c.admin}/donations/manual`)
      .send({
        ...manualBody(unit),
        recognition: {
          anonymous: true,
          displayName: "Private",
          publishName: true,
          publishMessage: true,
          message: "á".repeat(500),
        },
      })
      .expect(201);
    const heart = () =>
      request(app.getHttpServer()).get(`${c.public}/hearts/1`).expect(200);
    expect((await heart()).body.dedication).toEqual({
      displayName: null,
      message: "á".repeat(500),
    });
    await post(`${c.admin}/donations/${donated.body.id}/moderation`)
      .send({ status: "HIDDEN" })
      .expect(201);
    expect((await heart()).body.dedication).toBeNull();
  });

  it("scopes operational reads, filters donations on the server and audits consent changes without adjusting money", async () => {
    const c = await campaign(850);
    const other = await campaign(850);
    const lookup = `${adminPath}/by-slug/${c.slug}`;
    await request(app.getHttpServer()).get(lookup).expect(401);
    expect((await authGet(lookup).expect(200)).body.id).toBe(c.id);
    const data = {
      ...manualBody(150_000),
      recognition: {
        anonymous: false,
        displayName: "Historial de prueba",
        publishName: true,
        message: "Dedicatoria autorizada",
        publishMessage: true,
      },
    };
    const manualPath = `${c.admin}/donations/manual`;
    const { body: donated } = await post(manualPath).send(data).expect(201);
    await post(manualPath).send(data).expect(409);
    const detail = `${c.admin}/donations/${donated.id}`;
    await request(app.getHttpServer()).get(detail).expect(401);
    await authGet(`${other.admin}/donations/${donated.id}`).expect(404);
    expect((await authGet(detail).expect(200)).body).toMatchObject({
      status: "CONFIRMED",
      heartCount: 1,
      hearts: [{ number: 1, origin: "DIRECT", active: true }],
    });
    const filters = new URLSearchParams({
      origin: "MANUAL", state: "CONFIRMED", moderation: "APPROVED", search: "Historial",
      from: new Date(Date.now() - 60_000).toISOString(),
      to: new Date(Date.now() + 60_000).toISOString(),
    });
    expect((await authGet(`${c.admin}/donations?${filters}`).expect(200)).body.totalCount).toBe(1);
    const journal = await authGet(`${c.admin}/financial-entries?kind=CREDIT&donationId=${donated.id}`).expect(200);
    expect(journal.body.items).toMatchObject([{ donationId: donated.id, kind: "CREDIT", amountInCents: 150_000 }]);
    expect(journal.body.items[0].actorId).toBeTruthy();
    await post(`${detail}/recognition/withdraw-name`).expect(201);
    const heart = () => request(app.getHttpServer()).get(`${c.public}/hearts/1`).expect(200);
    expect((await heart()).body.dedication).toEqual({ displayName: null, message: "Dedicatoria autorizada" });
    await post(`${detail}/moderation`).send({ status: "HIDDEN" }).expect(201);
    expect((await heart()).body.dedication).toBeNull();
    expect((await progress(c.public)).body.grossRaisedInCents).toBe(150_000);
  });

  it("adds and corrects the dedication of a manual contribution without touching money or name", async () => {
    const c = await campaign();
    const { body: donated } = await post(`${c.admin}/donations/manual`)
      .send({
        ...manualBody(150_000),
        recognition: { anonymous: false, displayName: "Luna", publishName: true },
      })
      .expect(201);
    const detail = `${c.admin}/donations/${donated.id}`;
    const url = `${detail}/dedication`;
    const heart = async () =>
      (await request(app.getHttpServer()).get(`${c.public}/hearts/1`).expect(200)).body.dedication;
    const before = (await authGet(detail).expect(200)).body;
    expect(await heart()).toEqual({ displayName: "Luna", message: null });

    await request(app.getHttpServer()).post(url).send({ message: "Hola" }).expect(401);
    for (const message of ["   ", "a".repeat(501), null])
      await post(url).send({ message }).expect(400);
    const other = await campaign();
    await post(`${other.admin}/donations/${donated.id}/dedication`).send({ message: "Hola" }).expect(404);

    await post(url).send({ message: "  Por los michis  " }).expect(201);
    await post(url).send({ message: "Por los michis" }).expect(201);
    expect(await heart()).toEqual({ displayName: "Luna", message: "Por los michis" });
    await post(`${detail}/moderation`).send({ status: "HIDDEN" }).expect(201);
    await post(url).send({ message: "Por todos los michis" }).expect(201);
    expect(await heart()).toEqual({ displayName: "Luna", message: "Por todos los michis" });

    expect((await authGet(detail).expect(200)).body).toEqual({
      ...before,
      moderation: "APPROVED",
      recognition: { ...before.recognition, message: "Por todos los michis", publishMessage: true },
    });
    const logs = await db.query(
      "SELECT metadata FROM admin_audit_logs WHERE action = 'CAMPAIGN_DEDICATION_EDITED' AND entity_id = $1 ORDER BY created_at",
      [donated.id],
    );
    expect(logs).toEqual([
      { metadata: { campaignId: c.id, replaced: false } },
      { metadata: { campaignId: c.id, replaced: true } },
    ]);

    await request(app.getHttpServer())
      .post(`${c.public}/donations`)
      .set("Idempotency-Key", randomUUID())
      .send({ quantity: 1, recognition: { publishMessage: true, message: "Texto del donante" } })
      .expect(201);
    const online = await db.getRepository(CampaignDonation).findOneByOrFail({ campaignId: c.id, message: "Texto del donante" });
    await post(`${c.admin}/donations/${online.id}/dedication`).send({ message: "Otro" }).expect(409);
  });

  it("implements DEC-004 at 850 hearts, retaining withdrawn IDs and returning to the goal", async () => {
    const c = await campaign(850);
    expect(
      (await request(app.getHttpServer()).get(c.public).expect(200)).body,
    ).toMatchObject({ heartGoal: 850, goalInCents: 85_000_000 });
    const first = await manual(c.admin, 850 * unit);
    expect((await progress(c.public)).body).toMatchObject({
      completedHearts: 850,
      extraHearts: 0,
    });
    await adjust(
      c.admin,
      first.body.id,
      AdjustmentKind.REFUND,
      3 * unit,
    ).expect(201);
    expect((await progress(c.public)).body).toMatchObject({
      completedHearts: 847,
      extraHearts: 0,
      highestHeartNumber: 850,
    });
    await manual(c.admin, 3 * unit);
    expect((await progress(c.public)).body).toMatchObject({
      completedHearts: 850,
      extraHearts: 0,
      highestHeartNumber: 853,
      grossRaisedInCents: 85_000_000,
    });
    const main = await request(app.getHttpServer())
      .get(`${c.public}/hearts?section=MAIN&page=9`)
      .expect(200);
    expect(
      main.body.hearts
        .slice(-3)
        .map((heart: { number: number }) => heart.number),
    ).toEqual([851, 852, 853]);
    const extra = await request(app.getHttpServer())
      .get(`${c.public}/hearts?section=EXTRA`)
      .expect(200);
    expect(extra.body.hearts).toEqual([]);
    const retired = await request(app.getHttpServer())
      .get(`${c.public}/hearts/850`)
      .expect(200);
    expect(retired.body).toMatchObject({
      status: "REVERSED",
      position: null,
      dedication: null,
    });
  });

  it("serializes simultaneous donations across the goal and applies a retried manual credit once", async () => {
    const c = await campaign(800);
    await manual(c.admin, 798 * unit);
    const key = randomUUID();
    const data = manualBody(3 * unit);
    const path = `${c.admin}/donations/manual`;
    await Promise.all([
      post(path, key).send(data).expect(201),
      post(path, key).send(data).expect(201),
      manual(c.admin, 2 * unit),
    ]);
    await post(path, key)
      .send({ ...data, amountInCents: unit })
      .expect(409);
    expect((await progress(c.public)).body).toMatchObject({
      completedHearts: 803,
      extraHearts: 3,
      highestHeartNumber: 803,
    });
    const list = await request(app.getHttpServer())
      .get(`${c.public}/hearts?section=EXTRA`)
      .expect(200);
    expect(
      list.body.hearts.map((heart: { number: number }) => heart.number),
    ).toEqual([801, 802, 803]);
  });

  it("keeps remnant cents as money only, without collective hearts, under total and partial reversals", async () => {
    const c = await campaign(8);
    const first = await manual(c.admin, 150_000);
    await manual(c.admin, 280_000);
    await manual(c.admin, 50_000);
    const initial = (await progress(c.public)).body;
    expect(initial).toMatchObject({
      grossRaisedInCents: 480_000,
      completedHearts: 3,
      highestHeartNumber: 3,
    });
    expect(initial).not.toHaveProperty("collectiveHearts");
    expect(initial).not.toHaveProperty("collectivePartial");
    const origins = await db.query(
      "SELECT DISTINCT origin FROM campaign_hearts WHERE campaign_id = $1",
      [c.id],
    );
    expect(origins).toEqual([{ origin: "DIRECT" }]);
    const shares = await db.query(
      "SELECT 1 FROM campaign_heart_shares WHERE campaign_id = $1",
      [c.id],
    );
    expect(shares).toHaveLength(0);
    const loss = await adjust(
      c.admin,
      first.body.id,
      AdjustmentKind.REFUND,
      150_000,
    ).expect(201);
    expect((await progress(c.public)).body).toMatchObject({
      grossRaisedInCents: 330_000,
      completedHearts: 2,
      highestHeartNumber: 3,
    });
    expect(
      (await request(app.getHttpServer()).get(`${c.public}/hearts/1`)).body
        .status,
    ).toBe("REVERSED");
    await adjust(
      c.admin,
      first.body.id,
      AdjustmentKind.RESTORE,
      100_001,
      loss.body.id,
    ).expect(201);
    expect((await progress(c.public)).body).toMatchObject({
      grossRaisedInCents: 430_001,
      completedHearts: 3,
      highestHeartNumber: 3,
    });
    const changes = await db.query(
      "SELECT active FROM campaign_heart_changes WHERE campaign_id = $1 AND heart_number = 1",
      [c.id],
    );
    expect(
      changes.map((item: { active: boolean }) => item.active).sort(),
    ).toEqual([false, true]);
  });

  it("admits once, credits valid evidence after local expiration and closure, and retains unexpected or second charges", async () => {
    const c = await campaign(1);
    const key = randomUUID();
    const path = `${c.public}/donations`;
    const submit = (quantity: number) =>
      request(app.getHttpServer())
        .post(path)
        .set("Idempotency-Key", key)
        .send({ quantity });
    const [[one], [two]] = await Promise.all([
      submit(1)
        .expect(201)
        .then((r) => [r.body]),
      submit(1)
        .expect(201)
        .then((r) => [r.body]),
    ]);
    expect(one.publicToken).toBe(two.publicToken);
    await submit(2).expect(409);
    const donation = await db
      .getRepository(CampaignDonation)
      .findOneByOrFail({ campaignId: c.id });
    await db
      .getRepository(CampaignDonation)
      .update(donation.id, { expiresAt: new Date(Date.now() - 1000) });
    await post(`${c.admin}/pause`).expect(201);
    await request(app.getHttpServer())
      .post(path)
      .set("Idempotency-Key", randomUUID())
      .send({ quantity: 1 })
      .expect(409);
    await post(`${c.admin}/close`).expect(201);
    const status = () =>
      request(app.getHttpServer())
        .get(`/api/v1/donations/${one.publicToken}/status`)
        .expect(200);
    expect((await status()).body.status).toBe("EXPIRED");
    const evidence = {
      campaignId: c.id,
      donationId: donation.id,
      currency: "ARS",
      amountInCents: unit,
      confirmedAt: new Date(),
    };
    const wrong = await finance.applyVerifiedPayment({
      ...evidence,
      paymentId: randomUUID(),
      amountInCents: 99,
    });
    expect(wrong).toMatchObject({
      kind: EntryKind.REVIEW,
      reason: "AMOUNT_OR_CURRENCY_MISMATCH",
      amountInCents: 99,
    });
    const economicId = randomUUID();
    const earlyReversal = {
      ...evidence,
      economicId,
      amountInCents: 25_000,
      kind: AdjustmentKind.REFUND,
    };
    await expect(
      finance.applyVerifiedAdjustment(earlyReversal),
    ).rejects.toMatchObject({ code: "CAMPAIGN_EVIDENCE_PREREQUISITE" });
    const paymentId = randomUUID();
    const applied = await Promise.all(
      Array.from({ length: 4 }, () =>
        finance.applyVerifiedPayment({ ...evidence, paymentId }),
      ),
    );
    expect(new Set(applied.map((entry) => entry.id)).size).toBe(1);
    expect((await status()).body).toMatchObject({
      status: "CONFIRMED",
      heartNumbers: [1],
    });
    const double = await finance.applyVerifiedPayment({
      ...evidence,
      paymentId: randomUUID(),
    });
    expect(double).toMatchObject({
      kind: EntryKind.REVIEW,
      reason: "ADDITIONAL_PAYMENT",
    });
    const reversal = { ...earlyReversal, relatedEntryId: applied[0].id };
    const refund = await finance.applyVerifiedAdjustment({
      ...reversal,
      kind: AdjustmentKind.REFUND,
    });
    expect(
      (
        await finance.applyVerifiedAdjustment({
          ...reversal,
          kind: AdjustmentKind.CHARGEBACK,
        })
      ).id,
    ).toBe(refund.id);
    expect((await status()).body).toMatchObject({
      status: "PARTIALLY_REVERSED",
      balanceInCents: 75_000,
      heartNumbers: [],
    });
    expect((await progress(c.public)).body.grossRaisedInCents).toBe(75_000);
  });

  it.each([false, true])(
    "publishes an online dedication after credit and allows hiding it (anonymous: %s)",
    async (anonymous) => {
      const c = await campaign(1);
      const key = randomUUID();
      const submit = () =>
        request(app.getHttpServer())
          .post(c.public + "/donations")
          .set("Idempotency-Key", key)
          .send({
            quantity: 1,
            recognition: {
              anonymous,
              displayName: "Luna",
              publishName: true,
              message: "Por más rescates.",
              publishMessage: true,
            },
          })
          .expect(201);
      const intent = await submit();
      const donation = await db
        .getRepository(CampaignDonation)
        .findOneByOrFail({ campaignId: c.id });
      const heart = () => request(app.getHttpServer()).get(c.public + "/hearts/1");
      await heart().expect(404);

      await finance.applyVerifiedPayment({
        campaignId: c.id,
        donationId: donation.id,
        paymentId: randomUUID(),
        currency: "ARS",
        amountInCents: unit,
        confirmedAt: new Date(),
      });
      const displayName = anonymous ? null : "Luna";
      expect((await heart().expect(200)).body.dedication).toEqual({
        displayName,
        message: "Por más rescates.",
      });

      await post(c.admin + "/donations/" + donation.id + "/moderation")
        .send({ status: "HIDDEN" })
        .expect(201);
      expect((await submit()).body.publicToken).toBe(intent.body.publicToken);
      expect((await heart().expect(200)).body.dedication).toEqual(
        anonymous ? null : { displayName, message: null },
      );
    },
  );

  it("rolls back the financial entry and balance when heart assignment fails", async () => {
    const c = await campaign(1);
    const intent = await request(app.getHttpServer())
      .post(`${c.public}/donations`)
      .set("Idempotency-Key", randomUUID())
      .send({ quantity: 1 })
      .expect(201);
    const donation = await db
      .getRepository(CampaignDonation)
      .findOneByOrFail({ campaignId: c.id });
    const evidence = {
      campaignId: c.id,
      donationId: donation.id,
      paymentId: randomUUID(),
      currency: "ARS",
      amountInCents: unit,
      confirmedAt: new Date(),
    };
    expect(c.id).toMatch(/^[0-9a-f-]{36}$/);
    await db.query(`ALTER TABLE campaign_hearts ADD CONSTRAINT test_block_campaign_heart
      CHECK (campaign_id <> '${c.id}'::uuid) NOT VALID`);
    try {
      await expect(finance.applyVerifiedPayment(evidence)).rejects.toThrow(
        "test_block_campaign_heart",
      );
      const status = await request(app.getHttpServer())
        .get(`/api/v1/donations/${intent.body.publicToken}/status`)
        .expect(200);
      expect(status.body).toMatchObject({
        status: "PENDING",
        balanceInCents: 0,
        heartNumbers: [],
      });
      expect(
        await db
          .getRepository(CampaignFinancialEntry)
          .countBy({ campaignId: c.id }),
      ).toBe(0);
      expect((await progress(c.public)).body).toMatchObject({
        highestHeartNumber: 0,
        grossRaisedInCents: 0,
      });
    } finally {
      await db.query(
        "ALTER TABLE campaign_hearts DROP CONSTRAINT test_block_campaign_heart",
      );
    }
    await finance.applyVerifiedPayment(evidence);
    expect((await progress(c.public)).body).toMatchObject({
      highestHeartNumber: 1,
      grossRaisedInCents: unit,
    });
  });

  it("separates public principal, verified net, liquidation and pending reconciliation", async () => {
    const c = await campaign();
    const donation = await manual(c.admin, 500_000);
    const credit = await db
      .getRepository(CampaignFinancialEntry)
      .findOneByOrFail({
        donationId: donation.body.id,
        kind: EntryKind.CREDIT,
      });
    const dashboard = () => authGet(`${c.admin}/dashboard`).expect(200);
    expect((await dashboard()).body).toMatchObject({
      grossRaisedInCents: 500_000,
      settledInCents: null,
      knownNetInCents: null,
      pendingSettlementCount: 1,
    });
    const path = `${c.admin}/financial-entries/${credit.id}/reconcile`;
    await post(path)
      .send({
        reference: "statement-1",
        feesInCents: 25_000,
        netInCents: 475_000,
        fullySettled: false,
      })
      .expect(201);
    expect((await dashboard()).body).toMatchObject({
      knownNetInCents: 475_000,
      settledInCents: null,
      pendingSettlementKnownInCents: 475_000,
    });
    await post(path)
      .send({
        reference: "statement-2",
        settledInCents: 475_000,
        fullySettled: true,
      })
      .expect(201);
    expect((await dashboard()).body).toMatchObject({
      grossRaisedInCents: 500_000,
      knownNetInCents: 475_000,
      verifiedFeesInCents: 25_000,
      settledInCents: 475_000,
      pendingSettlementCount: 0,
      pendingReconciliationCount: 0,
    });
    const failure = db.query(
      "UPDATE campaign_financial_entries SET amount_in_cents = 5 WHERE id = $1",
      [credit.id],
    );
    await expect(failure).rejects.toThrow("append-only");
    const result = (await progress(c.public)).body;
    expect(result.grossRaisedInCents).toBe(500_000);
    expect(result).not.toHaveProperty("netGoalInCents");
  });
});

import { HttpStatus, Injectable } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { DomainError } from "../common/domain-error";
import {
  MAX_AMOUNT,
  MAX_ONLINE_QUANTITY,
  AdminDonationQueryDto,
  AdminEntryQueryDto,
  MuralQueryDto,
  PageDto,
} from "./campaign.dto";
import {
  Campaign,
  CampaignDonation,
  CampaignFinancialEntry,
  CampaignHeart,
  CampaignStatus,
  HeartOrigin,
  HeartSection,
  ModerationStatus,
} from "./campaign.entities";
import { acceptingDonations, findDonation, publicName } from "./campaign.rules";
import { CampaignFinanceService } from "./campaign-finance.service";
import { liveCampaignIntakeEnabled, publicCampaignEnabled } from "../payments/campaign-sandbox.config";

function safeNumber(value: string | number): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number))
    throw new Error("Campaign aggregate exceeds the safe integer range");
  return number;
}

export function muralCounts(heartGoal: number, completedHearts: number) {
  return {
    remainingHearts: Math.max(0, heartGoal - completedHearts),
    extraHearts: Math.max(0, completedHearts - heartGoal),
  };
}

export function heartPosition(rank: number, goal: number) {
  return rank <= goal
    ? { section: HeartSection.MAIN, position: rank }
    : { section: HeartSection.EXTRA, position: rank - goal };
}

interface HeartRow {
  number: string;
  active: boolean;
  origin: HeartOrigin;
  anonymous: boolean | null;
  publishName: boolean | null;
  displayName: string | null;
  message: string | null;
  publishMessage: boolean | null;
  moderation: ModerationStatus | null;
}

const heartProjection = `
  SELECT h.number, h.active, h.origin, d.anonymous, d.display_name AS "displayName",
    d.publish_name AS "publishName", d.message, d.publish_message AS "publishMessage", d.moderation
  FROM campaign_hearts h LEFT JOIN campaign_donations d
    ON d.campaign_id = h.campaign_id AND d.id = h.donation_id
`;

@Injectable()
export class CampaignReadService {
  constructor(
    private readonly db: DataSource,
    private readonly finance: CampaignFinanceService,
  ) {}

  async detail(slug: string) {
    const c = await this.publicCampaign(this.db.manager, slug);
    return {
      slug: c.slug,
      title: c.title,
      description: c.description,
      story: c.story,
      fundsPurpose: c.fundsPurpose,
      surplusPurpose: c.surplusPurpose,
      currency: c.currency,
      unitAmountInCents: c.unitAmountInCents,
      heartGoal: c.heartGoal,
      goalInCents: c.heartGoal * c.unitAmountInCents,
      blockSize: c.blockSize,
      status: c.status,
      maxOnlineQuantity: Math.min(
        MAX_ONLINE_QUANTITY,
        Math.floor(MAX_AMOUNT / c.unitAmountInCents),
      ),
      acceptingDonations: acceptingDonations(c),
      checkoutAvailable: liveCampaignIntakeEnabled() && acceptingDonations(c),
      heroImageUrl: c.heroImageUrl,
      heroImageAlt: c.heroImageAlt,
    };
  }

  progress(slug: string) {
    return this.db.transaction("REPEATABLE READ", async (manager) =>
      this.progressSnapshot(manager, await this.publicCampaign(manager, slug)),
    );
  }

  mural(slug: string, { section, page }: MuralQueryDto) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      const campaign = await this.publicCampaign(manager, slug);
      const live = await manager.countBy(CampaignHeart, {
        campaignId: campaign.id,
        active: true,
      });
      const offset = (page - 1) * campaign.blockSize;
      const extra = section === HeartSection.EXTRA;
      const count = extra
        ? Math.max(0, live - campaign.heartGoal)
        : Math.min(live, campaign.heartGoal);
      const first = offset + (extra ? campaign.heartGoal : 0);
      const take = Math.max(0, Math.min(campaign.blockSize, count - offset));
      const rows: HeartRow[] = take
        ? await manager.query(
            heartProjection +
              " WHERE h.campaign_id = $1 AND h.active ORDER BY h.number OFFSET $2 LIMIT $3",
            [campaign.id, first, take],
          )
        : [];
      return {
        section,
        page,
        pageSize: campaign.blockSize,
        totalCount: count,
        hearts: rows.map((row, index) =>
          this.publicHeart(row, { section, position: offset + index + 1 }),
        ),
      };
    });
  }

  heart(slug: string, number: number) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      const campaign = await this.publicCampaign(manager, slug);
      const [row]: HeartRow[] = await manager.query(
        heartProjection + " WHERE h.campaign_id = $1 AND h.number = $2",
        [campaign.id, number],
      );
      if (!row)
        throw new DomainError(
          "HEART_NOT_FOUND",
          "No encontramos ese corazón.",
          undefined,
          HttpStatus.NOT_FOUND,
        );
      const position = row.active
        ? await manager
            .query(
              "SELECT count(*) AS rank FROM campaign_hearts WHERE campaign_id = $1 AND active AND number <= $2",
              [campaign.id, number],
            )
            .then(([result]) =>
              heartPosition(safeNumber(result.rank), campaign.heartGoal),
            )
        : null;
      return this.publicHeart(row, position);
    });
  }

  async recent(slug: string, { page, pageSize }: PageDto) {
    const campaign = await this.publicCampaign(this.db.manager, slug);
    const donations = await this.db
      .getRepository(CampaignDonation)
      .createQueryBuilder("d")
      .where("d.campaign_id = :id AND d.balance_in_cents > 0", {
        id: campaign.id,
      })
      .orderBy("d.credited_at", "DESC")
      .addOrderBy("d.id", "ASC")
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getMany();
    return {
      page,
      pageSize,
      items: donations.map((donation) => ({
        quantity: Math.floor(
          donation.balanceInCents / donation.unitAmountInCents,
        ),
        confirmedAt: donation.creditedAt,
        displayName: publicName(donation),
      })),
    };
  }

  dashboard(id: string) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      const campaign = await this.adminCampaign(manager, id);
      const progress = await this.progressSnapshot(manager, campaign);
      const [totals]: Record<string, string | null>[] = await manager.query(
        `
        WITH entries AS (
          SELECT * FROM campaign_financial_entries WHERE campaign_id = $1
        ), latest AS (
          SELECT DISTINCT ON (related_entry_id) related_entry_id, fees_in_cents, net_in_cents, settled_in_cents, fully_settled
          FROM entries WHERE kind = 'RECONCILIATION' ORDER BY related_entry_id, revision DESC
        )
        SELECT
          COALESCE(SUM(e.amount_in_cents) FILTER (WHERE e.kind = 'CREDIT'), 0) AS "grossCreditedInCents",
          COALESCE(SUM(e.amount_in_cents) FILTER (WHERE e.kind = 'REFUND'), 0) AS "refundedInCents",
          COALESCE(SUM(e.amount_in_cents) FILTER (WHERE e.kind = 'CHARGEBACK'), 0) AS "chargebacksInCents",
          COALESCE(SUM(e.amount_in_cents) FILTER (WHERE e.kind = 'RESTORE'), 0) AS "restoredInCents",
          SUM(l.fees_in_cents) AS "verifiedFeesInCents",
          SUM(COALESCE(l.net_in_cents, l.settled_in_cents)) AS "knownNetInCents",
          SUM(l.settled_in_cents) AS "settledInCents",
          SUM(l.net_in_cents - COALESCE(l.settled_in_cents, 0)) FILTER (WHERE l.fully_settled = false) AS "pendingSettlementKnownInCents",
          COUNT(*) FILTER (WHERE e.kind = 'REVIEW') AS "reviewCount",
          COUNT(*) FILTER (WHERE e.kind IN ('CREDIT','REFUND','CHARGEBACK','RESTORE') AND l.fully_settled IS DISTINCT FROM true) AS "pendingSettlementCount",
          COUNT(*) FILTER (WHERE e.kind IN ('CREDIT','REFUND','CHARGEBACK','RESTORE') AND
            (l.fees_in_cents IS NULL OR (l.net_in_cents IS NULL AND l.settled_in_cents IS NULL) OR l.fully_settled IS DISTINCT FROM true)) AS "pendingReconciliationCount"
        FROM entries e LEFT JOIN latest l ON e.id = l.related_entry_id
      `,
        [id],
      );
      const financial = Object.fromEntries(
        Object.entries(totals).map(([key, value]) => [
          key,
          value === null ? null : safeNumber(value),
        ]),
      );
      return {
        ...progress,
        ...financial,
        netGoalInCents: campaign.netGoalInCents,
        netGoalProgressPercent:
          financial.settledInCents == null
            ? null
            : Math.max(
                0,
                Math.round(
                  (financial.settledInCents / campaign.netGoalInCents) * 10_000,
                ) / 100,
              ),
      };
    });
  }

  async donations(campaignId: string, query: AdminDonationQueryDto) {
    const { page, pageSize, origin, moderation, state, search, from, to } = query;
    await this.adminCampaign(this.db.manager, campaignId);
    const rows = this.db
      .getRepository(CampaignDonation)
      .createQueryBuilder("d")
      .where("d.campaign_id = :campaignId", { campaignId });
    if (origin) rows.andWhere("d.origin = :origin", { origin });
    if (moderation) {
      rows.andWhere("d.moderation = :moderation AND d.publish_message AND NULLIF(d.message, '') IS NOT NULL", { moderation });
    }
    if (from) rows.andWhere("COALESCE(d.credited_at, d.created_at) >= :from", { from });
    if (to) rows.andWhere("COALESCE(d.credited_at, d.created_at) < :to", { to });
    const states = {
      PENDING: "d.credited_at IS NULL AND (d.expires_at IS NULL OR d.expires_at > CURRENT_TIMESTAMP)",
      EXPIRED: "d.credited_at IS NULL AND d.expires_at <= CURRENT_TIMESTAMP",
      CONFIRMED: "d.credited_at IS NOT NULL AND d.balance_in_cents = d.amount_in_cents",
      PARTIALLY_REVERSED: "d.credited_at IS NOT NULL AND d.balance_in_cents > 0 AND d.balance_in_cents < d.amount_in_cents",
      REVERSED: "d.credited_at IS NOT NULL AND d.balance_in_cents = 0",
    };
    if (state) rows.andWhere(states[state]);
    if (search) {
      rows.andWhere(
        "(d.id::text = :search OR strpos(lower(d.reference), lower(:search)) > 0 OR (NOT d.anonymous AND d.publish_name AND strpos(lower(d.display_name), lower(:search)) > 0))",
        { search },
      );
    }
    const [items, totalCount] = await rows.orderBy("d.created_at", "DESC")
      .addOrderBy("d.id", "ASC").skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    return {
      page,
      pageSize,
      totalCount,
      items: items.map((donation) => this.finance.adminDonation(donation)),
    };
  }

  donation(campaignId: string, donationId: string) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      await this.adminCampaign(manager, campaignId);
      const donation = await findDonation(manager, campaignId, donationId);
      const hearts = await manager.query(
        `SELECT h.number, h.active, h.origin, count(*) OVER () AS total
         FROM campaign_hearts h
         WHERE h.campaign_id = $1 AND h.donation_id = $2
         ORDER BY h.number LIMIT 100`,
        [campaignId, donationId],
      ) as { number: string; active: boolean; origin: HeartOrigin; total: string }[];
      return {
        ...this.finance.adminDonation(donation),
        heartCount: safeNumber(hearts[0]?.total ?? 0),
        hearts: hearts.map(({ number, active, origin }) => ({ number: safeNumber(number), active, origin })),
      };
    });
  }

  async entries(campaignId: string, { page, pageSize, kind, donationId }: AdminEntryQueryDto) {
    await this.adminCampaign(this.db.manager, campaignId);
    const [items, totalCount] = await this.db
      .getRepository(CampaignFinancialEntry)
      .findAndCount({
        where: { campaignId, ...(kind ? { kind } : {}), ...(donationId ? { donationId } : {}) },
        order: { createdAt: "DESC", id: "ASC" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
    return { page, pageSize, totalCount, items: items.map(publicAdminEntry) };
  }

  heartHistory(campaignId: string, number: number) {
    return this.db.transaction("REPEATABLE READ", async (manager) => {
      await this.adminCampaign(manager, campaignId);
      const heart = await manager.findOneBy(CampaignHeart, {
        campaignId,
        number: String(number),
      });
      if (!heart)
        throw new DomainError(
          "HEART_NOT_FOUND",
          "No encontramos ese corazón.",
          undefined,
          HttpStatus.NOT_FOUND,
        );
      const changes = await manager.query(
        `
        SELECT hc.entry_id AS "entryId", hc.active, e.kind, e.effective_at AS "effectiveAt"
        FROM campaign_heart_changes hc JOIN campaign_financial_entries e ON e.id = hc.entry_id
        WHERE hc.campaign_id = $1 AND hc.heart_number = $2 ORDER BY e.created_at, e.id
      `,
        [campaignId, number],
      );
      return { ...heart, number, changes };
    });
  }

  private async progressSnapshot(manager: EntityManager, c: Campaign) {
    const [totals]: { gross: string; active: string }[] =
      await manager.query(
        `
      SELECT (SELECT COALESCE(SUM(balance_in_cents), 0) FROM campaign_donations WHERE campaign_id = $1) AS gross,
        COUNT(*) AS active
      FROM campaign_hearts WHERE campaign_id = $1 AND active
    `,
        [c.id],
      );
    const grossRaisedInCents = safeNumber(totals.gross);
    const completedHearts = safeNumber(totals.active);
    const goalInCents = c.heartGoal * c.unitAmountInCents;
    return {
      grossRaisedInCents,
      goalInCents,
      completedHearts,
      ...muralCounts(c.heartGoal, completedHearts),
      highestHeartNumber: safeNumber(c.lastHeartNumber),
      excessInCents: Math.max(0, grossRaisedInCents - goalInCents),
    };
  }

  private publicHeart(
    row: HeartRow,
    placement: { section: HeartSection; position: number } | null,
  ) {
    const displayName =
      row.active && !row.anonymous && row.publishName ? row.displayName : null;
    const message =
      row.active &&
      row.publishMessage &&
      row.moderation === ModerationStatus.APPROVED
        ? row.message
        : null;
    return {
      number: safeNumber(row.number),
      status: row.active ? "CONFIRMED" : "REVERSED",
      origin: row.origin,
      section: placement?.section ?? null,
      position: placement?.position ?? null,
      dedication: displayName || message ? { displayName, message } : null,
    };
  }

  private async publicCampaign(manager: EntityManager, slug: string) {
    const campaign = publicCampaignEnabled()
      ? await manager.findOneBy(Campaign, { slug })
      : null;
    if (!campaign || campaign.status === CampaignStatus.DRAFT)
      throw new DomainError(
        "CAMPAIGN_NOT_FOUND",
        "No encontramos la campaña.",
        undefined,
        HttpStatus.NOT_FOUND,
      );
    return campaign;
  }

  private async adminCampaign(manager: EntityManager, id: string) {
    const campaign = await manager.findOneBy(Campaign, { id });
    if (!campaign)
      throw new DomainError(
        "CAMPAIGN_NOT_FOUND",
        "No encontramos la campaña.",
        undefined,
        HttpStatus.NOT_FOUND,
      );
    return campaign;
  }
}

export function publicAdminEntry(entry: CampaignFinancialEntry) {
  const { requestKey: _key, requestHash: _hash, ...response } = entry;
  return response;
}

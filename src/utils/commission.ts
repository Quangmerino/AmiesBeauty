import type {
  CommissionRule,
  CustomerPackage,
  PaymentRecord,
  ServiceCategory,
  SessionLog,
  Technician,
  TechnicianPayType,
} from '../types/models';
import { CATEGORY_LABELS, formatShortVND } from './format.ts';

export const PAY_TYPE_LABELS: Record<TechnicianPayType, string> = {
  commission_only: 'Không lương cứng',
  base_salary: 'Có lương cứng',
};

/** Mức gợi ý mặc định theo chế độ lương (KTV có lương cứng hưởng % thấp hơn) */
export const SUGGESTED_COMMISSION_RULES: Record<
  TechnicianPayType,
  Partial<Record<ServiceCategory, CommissionRule>>
> = {
  commission_only: {
    nail: { mode: 'percent', value: 40 },
    hair_wash: { mode: 'percent', value: 50 },
    skincare: { mode: 'fixed', value: 70_000 },
    acne_treatment: { mode: 'fixed', value: 70_000 },
    lash: { mode: 'percent', value: 40 },
    hair_removal: { mode: 'percent', value: 30 },
  },
  base_salary: {
    nail: { mode: 'percent', value: 20 },
    hair_wash: { mode: 'percent', value: 25 },
    skincare: { mode: 'fixed', value: 35_000 },
    acne_treatment: { mode: 'fixed', value: 35_000 },
    lash: { mode: 'percent', value: 20 },
    hair_removal: { mode: 'percent', value: 15 },
  },
};

export function formatCommissionRule(rule?: CommissionRule): string {
  if (!rule || rule.value <= 0) return 'Không chia sẻ';
  return rule.mode === 'percent' ? `${rule.value}%` : `${formatShortVND(rule.value)}/lần`;
}

export function summarizeTechnicianRules(tech: Technician): string {
  const entries = Object.entries(tech.commissionRules || {}).filter(
    ([, rule]) => rule && rule.value > 0
  ) as [ServiceCategory, CommissionRule][];

  if (entries.length === 0) {
    return tech.commissionPerSession
      ? `Tour mặc định: ${formatShortVND(tech.commissionPerSession)}/buổi`
      : 'Không chia sẻ doanh thu';
  }

  const preview = entries
    .slice(0, 3)
    .map(([cat, rule]) => `${CATEGORY_LABELS[cat] || cat}: ${formatCommissionRule(rule)}`)
    .join(' · ');

  return entries.length > 3 ? `${preview} (+${entries.length - 3})` : preview;
}

export function calculateItemCommission(
  tech: Technician | undefined,
  category: ServiceCategory | undefined,
  revenueAmount: number
): { amount: number; rule?: CommissionRule; usedFallback: boolean } {
  if (!tech) return { amount: 0, usedFallback: false };

  const rule = category ? tech.commissionRules?.[category] : undefined;
  if (rule && rule.value > 0) {
    if (rule.mode === 'percent') {
      const safeRevenue = Math.max(0, Number(revenueAmount) || 0);
      return {
        amount: Math.round((safeRevenue * rule.value) / 100),
        rule,
        usedFallback: false,
      };
    }
    return { amount: Math.round(rule.value), rule, usedFallback: false };
  }

  if (tech.commissionPerSession && tech.commissionPerSession > 0) {
    return {
      amount: Math.round(tech.commissionPerSession),
      usedFallback: true,
    };
  }

  return { amount: 0, usedFallback: false };
}

export interface KtvCategoryBreakdown {
  category: ServiceCategory;
  label: string;
  count: number;
  revenue: number;
  commission: number;
  ruleText: string;
}

export type KtvReportStatus = 'active' | 'inactive' | 'unknown' | 'unassigned';

export interface KtvPeriodReportItem {
  key: string;
  techId?: string;
  name: string;
  payType: TechnicianPayType;
  baseSalary: number;
  status: KtvReportStatus;
  sessionsCount: number;
  sessionRevenue: number;
  sessionCommission: number;
  singleServiceCount: number;
  singleServiceRevenue: number;
  singleServiceCommission: number;
  productSalesCount: number;
  productSalesAmount: number;
  totalCommission: number;
  hasMissingRule: boolean;
  byCategory: KtvCategoryBreakdown[];
}

const UNASSIGNED_KTV = 'Chưa gắn KTV';

export function technicianIndex(technicians: Technician[] = []) {
  const index = new Map<string, Technician | undefined>();
  for (const tech of technicians) {
    const name = tech.name.trim().toLowerCase();
    if (name) index.set(name, index.has(name) ? undefined : tech);
  }
  return index;
}

export function buildKtvPeriodReport(
  technicians: Technician[],
  logs: SessionLog[],
  payments: PaymentRecord[],
  packages: CustomerPackage[]
): KtvPeriodReportItem[] {
  const pkgMap = new Map(packages.map((p) => [p.id, p]));
  const techById = new Map(technicians.map((t) => [t.id, t]));
  const techByName = technicianIndex(technicians);

  const map = new Map<
    string,
    KtvPeriodReportItem & { catMap: Map<ServiceCategory, KtvCategoryBreakdown> }
  >();

  const makeEntry = (
    key: string,
    tech: Technician | undefined,
    status: KtvReportStatus
  ) => ({
    key,
    techId: tech?.id,
    name: tech ? tech.name.trim() : key,
    payType: tech?.payType || 'commission_only',
    baseSalary: tech?.payType === 'base_salary' ? tech.baseSalary || 0 : 0,
    status,
    sessionsCount: 0,
    sessionRevenue: 0,
    sessionCommission: 0,
    singleServiceCount: 0,
    singleServiceRevenue: 0,
    singleServiceCommission: 0,
    productSalesCount: 0,
    productSalesAmount: 0,
    totalCommission: 0,
    hasMissingRule: false,
    byCategory: [],
    catMap: new Map<ServiceCategory, KtvCategoryBreakdown>(),
  });

  for (const tech of technicians) {
    const key = tech.id;
    map.set(key, makeEntry(key, tech, tech.active ? 'active' : 'inactive'));
  }

  const resolveEntry = (techId?: string, rawName?: string) => {
    if (techId && techById.has(techId)) {
      return { entry: map.get(techId)!, tech: techById.get(techId) };
    }
    const name = rawName?.trim() || UNASSIGNED_KTV;
    const matchedTech = !techId && rawName && techByName.get(name.toLowerCase());
    if (matchedTech && map.has(matchedTech.id)) {
      return { entry: map.get(matchedTech.id)!, tech: matchedTech };
    }
    const fallbackKey = techId ? `missing:${techId}` : `name:${name}`;
    let existing = map.get(fallbackKey);
    if (!existing) {
      existing = makeEntry(
        fallbackKey,
        undefined,
        !techId && name === UNASSIGNED_KTV ? 'unassigned' : 'unknown'
      );
      existing.name = name;
      map.set(fallbackKey, existing);
    }
    return { entry: existing, tech: undefined };
  };

  const addCategoryStat = (
    entry: KtvPeriodReportItem & { catMap: Map<ServiceCategory, KtvCategoryBreakdown> },
    tech: Technician | undefined,
    category: ServiceCategory,
    revenue: number,
    commission: number,
    ruleText: string
  ) => {
    const cur = entry.catMap.get(category) || {
      category,
      label: CATEGORY_LABELS[category] || category,
      count: 0,
      revenue: 0,
      commission: 0,
      ruleText,
    };
    cur.count += 1;
    cur.revenue += revenue;
    cur.commission += commission;
    if (ruleText !== 'Không chia sẻ') cur.ruleText = ruleText;
    else if (tech?.commissionPerSession) {
      cur.ruleText = `${formatShortVND(tech.commissionPerSession)}/lần`;
    }
    entry.catMap.set(category, cur);
  };

  // 1. Buổi liệu trình (Check-in)
  for (const log of logs) {
    const { entry, tech } = resolveEntry(log.technicianId, log.technicianName);
    const pkg = pkgMap.get(log.packageId);
    const category: ServiceCategory = pkg?.category || 'other';
    const perSessionRevenue =
      pkg && pkg.totalSessions > 0 ? Math.round(pkg.totalPrice / pkg.totalSessions) : 0;

    const { amount, rule, usedFallback } = calculateItemCommission(
      tech,
      category,
      perSessionRevenue
    );

    entry.sessionsCount += 1;
    entry.sessionRevenue += perSessionRevenue;
    entry.sessionCommission += amount;
    if (tech && !rule && !usedFallback) entry.hasMissingRule = true;

    const ruleText = rule
      ? formatCommissionRule(rule)
      : usedFallback && tech?.commissionPerSession
        ? `${formatShortVND(tech.commissionPerSession)}/buổi`
        : 'Không chia sẻ';
    addCategoryStat(entry, tech, category, perSessionRevenue, amount, ruleText);
  }

  // 2. Dịch vụ lẻ & Bán mỹ phẩm
  for (const pay of payments) {
    if (!pay.type || pay.type === 'package') continue;
    if (pay.type === 'product' && !pay.technicianId && !pay.technicianName?.trim()) continue;

    const { entry, tech } = resolveEntry(pay.technicianId, pay.technicianName);
    if (pay.type === 'product') {
      entry.productSalesCount += 1;
      entry.productSalesAmount += pay.amount;
      continue;
    }

    // single_service
    const category: ServiceCategory = pay.serviceCategory || 'other';
    const { amount, rule, usedFallback } = calculateItemCommission(
      tech,
      category,
      pay.amount
    );

    entry.singleServiceCount += 1;
    entry.singleServiceRevenue += pay.amount;
    entry.singleServiceCommission += amount;
    if (tech && !rule && !usedFallback) entry.hasMissingRule = true;

    const ruleText = rule
      ? formatCommissionRule(rule)
      : usedFallback && tech?.commissionPerSession
        ? `${formatShortVND(tech.commissionPerSession)}/lần`
        : 'Không chia sẻ';
    addCategoryStat(entry, tech, category, pay.amount, amount, ruleText);
  }

  return Array.from(map.values())
    .map(({ catMap, ...rest }) => ({
      ...rest,
      totalCommission: rest.sessionCommission + rest.singleServiceCommission,
      byCategory: Array.from(catMap.values()).sort((a, b) => b.commission - a.commission),
    }))
    .filter((x) => {
      const hasRules =
        Boolean(x.techId) &&
        (Object.values(techById.get(x.techId!)?.commissionRules || {}).some(
          (r) => r && r.value > 0
        ) ||
          (techById.get(x.techId!)?.commissionPerSession || 0) > 0);
      return (
        x.sessionsCount > 0 ||
        x.singleServiceCount > 0 ||
        x.productSalesCount > 0 ||
        (x.status === 'active' && hasRules)
      );
    })
    .sort((a, b) => b.totalCommission - a.totalCommission || b.sessionsCount - a.sessionsCount);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKtvPeriodReport,
  calculateItemCommission,
  summarizeTechnicianRules,
} from '../src/utils/commission.ts';
import type { PaymentRecord, Technician } from '../src/types/models.ts';

test('KTV without any commission rules calculates 0 commission (no revenue sharing)', () => {
  const tech: Technician = {
    id: 'ktv_no_share',
    name: 'KTV Hoa',
    payType: 'base_salary',
    baseSalary: 6_000_000,
    active: true,
  };

  assert.equal(summarizeTechnicianRules(tech), 'Không chia sẻ doanh thu');
  assert.equal(calculateItemCommission(tech, 'nail', 500_000).amount, 0);
  assert.equal(calculateItemCommission(tech, 'skincare', 300_000).amount, 0);
});

test('KTV with partial commission rules only shares revenue on entered categories', () => {
  const tech: Technician = {
    id: 'ktv_partial',
    name: 'KTV Lan',
    payType: 'commission_only',
    commissionRules: {
      nail: { mode: 'percent', value: 40 },
      skincare: { mode: 'fixed', value: 70_000 },
    },
    active: true,
  };

  // Categories with rules configured
  assert.equal(calculateItemCommission(tech, 'nail', 500_000).amount, 200_000);
  assert.equal(calculateItemCommission(tech, 'skincare', 300_000).amount, 70_000);

  // Categories NOT entered -> 0đ (không chia sẻ)
  assert.equal(calculateItemCommission(tech, 'hair_wash', 200_000).amount, 0);
  assert.equal(calculateItemCommission(tech, 'lash', 400_000).amount, 0);

  const payments: PaymentRecord[] = [
    {
      id: 'pay_1',
      type: 'single_service',
      serviceCategory: 'nail',
      itemName: 'Làm Nail',
      amount: 500_000,
      method: 'transfer',
      paidAt: '2026-12-22',
      technicianId: tech.id,
      technicianName: tech.name,
    },
    {
      id: 'pay_2',
      type: 'single_service',
      serviceCategory: 'hair_wash',
      itemName: 'Gội đầu dưỡng sinh',
      amount: 200_000,
      method: 'cash',
      paidAt: '2026-12-22',
      technicianId: tech.id,
      technicianName: tech.name,
    },
  ];

  const report = buildKtvPeriodReport([tech], [], payments, []);
  assert.equal(report.length, 1);
  assert.equal(report[0].singleServiceCount, 2);
  assert.equal(report[0].singleServiceRevenue, 700_000);
  assert.equal(report[0].totalCommission, 200_000);

  const hairWashRow = report[0].byCategory.find((c) => c.category === 'hair_wash');
  assert.equal(hairWashRow?.commission, 0);
  assert.equal(hairWashRow?.ruleText, 'Không chia sẻ');
});

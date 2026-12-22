import test from 'node:test';
import assert from 'node:assert/strict';
import { stripUndefined, stripUndefinedDeep } from '../src/utils/firestore.ts';

function hasUndefinedDeep(value: unknown): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.some((item) => hasUndefinedDeep(item));
  if (value !== null && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((v) => hasUndefinedDeep(v));
  }
  return false;
}

test('stripUndefined removes undefined deeply inside settings.technicians array', () => {
  const settings = {
    spaName: 'Amies Spa',
    spaPhone: '0901234567',
    spaZaloPhone: '0901234567',
    spaAddress: undefined,
    technicians: [
      {
        id: 'ktv_1',
        name: 'KTV Lan',
        role: undefined,
        payType: 'commission_only',
        baseSalary: undefined,
        commissionRules: {
          nail: { mode: 'percent', value: 40 },
          skincare: undefined,
        },
        commissionPerSession: undefined,
        active: true,
      },
      {
        id: 'ktv_2',
        name: 'KTV Mai',
        role: 'Nail & Mi',
        payType: 'base_salary',
        baseSalary: 5_000_000,
        commissionRules: undefined,
        commissionPerSession: 30_000,
        active: true,
      },
    ],
  };

  const cleaned = stripUndefined(settings);

  assert.equal(hasUndefinedDeep(cleaned), false);
  assert.equal('spaAddress' in cleaned, false);

  const techs = cleaned.technicians as Record<string, unknown>[];
  assert.equal(techs.length, 2);
  assert.equal('baseSalary' in techs[0], false);
  assert.equal('commissionPerSession' in techs[0], false);
  assert.equal('role' in techs[0], false);
  assert.deepEqual(techs[0].commissionRules, {
    nail: { mode: 'percent', value: 40 },
  });

  assert.equal(techs[1].baseSalary, 5_000_000);
  assert.equal(techs[1].commissionPerSession, 30_000);
  assert.equal('commissionRules' in techs[1], false);
});

test('stripUndefinedDeep preserves valid falsy values (0, false, empty string, null)', () => {
  const input = {
    count: 0,
    active: false,
    note: '',
    deletedAt: null,
    nested: {
      value: 0,
      flag: false,
      dropMe: undefined,
    },
    list: [0, false, '', null, undefined, { keep: 0, drop: undefined }],
  };

  const result = stripUndefinedDeep(input);

  assert.deepEqual(result, {
    count: 0,
    active: false,
    note: '',
    deletedAt: null,
    nested: {
      value: 0,
      flag: false,
    },
    list: [0, false, '', null, { keep: 0 }],
  });
});

test('stripUndefinedDeep preserves non-plain objects such as Date and Firestore sentinel instances', () => {
  class FakeFieldValue {
    readonly _methodName = 'increment';
    readonly _operand = 1;
  }

  const sentinel = new FakeFieldValue();
  const createdAt = new Date('2026-12-22T00:00:00.000Z');

  const cleaned = stripUndefined({
    usedSessions: sentinel,
    createdAt,
    ignored: undefined,
  });

  assert.equal(cleaned.usedSessions, sentinel);
  assert.equal(cleaned.createdAt, createdAt);
  assert.equal('ignored' in cleaned, false);
});

test('sequential functional settings updates never lose previously added technicians', () => {
  type SettingsLike = {
    spaName: string;
    technicians: { id: string; name: string; active: boolean }[];
  };

  let latestSettings: SettingsLike = {
    spaName: 'Amies Spa',
    technicians: [{ id: 'ktv_1', name: 'KTV Lan', active: true }],
  };

  const applyUpdate = (updater: (prev: SettingsLike) => SettingsLike) => {
    latestSettings = updater(latestSettings);
  };

  // Add KTV 2
  applyUpdate((prev) => ({
    ...prev,
    technicians: [...prev.technicians, { id: 'ktv_2', name: 'KTV Mai', active: true }],
  }));

  // Update Spa Info immediately after (must keep KTV 1 and KTV 2)
  applyUpdate((prev) => ({
    ...prev,
    spaName: 'Amies Beauty & Spa',
  }));

  // Add KTV 3
  applyUpdate((prev) => ({
    ...prev,
    technicians: [...prev.technicians, { id: 'ktv_3', name: 'KTV Hoa', active: true }],
  }));

  assert.equal(latestSettings.spaName, 'Amies Beauty & Spa');
  assert.deepEqual(
    latestSettings.technicians.map((t) => t.id),
    ['ktv_1', 'ktv_2', 'ktv_3']
  );
});

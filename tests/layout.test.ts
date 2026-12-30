import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const readSrc = (relPath: string) =>
  readFileSync(resolve(process.cwd(), relPath), 'utf8');

test('InitialServiceSection does not wrap DatePickerField inside FieldRow (prevents mobile overlap)', () => {
  const source = readSrc('src/components/customer/InitialServiceSection.tsx');

  // Ensure no <FieldRow> wraps <DatePickerField>
  const fieldRowBlocks = source.match(/<FieldRow[\s\S]*?<\/FieldRow>/g) ?? [];
  for (const block of fieldRowBlocks) {
    assert.equal(
      block.includes('<DatePickerField'),
      false,
      'DatePickerField must NOT be placed inside FieldRow because 2-column grid causes overlapping inputs on narrow screens'
    );
  }

  // Ensure outer container has min-w-0 to prevent horizontal overflow inside Modal
  assert.match(source, /<div className="min-w-0 space-y-3\.5">/);
});

test('DebtFieldsSection keeps DatePickerField outside FieldRow', () => {
  const source = readSrc('src/components/finance/DebtFieldsSection.tsx');
  const fieldRowBlocks = source.match(/<FieldRow[\s\S]*?<\/FieldRow>/g) ?? [];
  for (const block of fieldRowBlocks) {
    assert.equal(block.includes('<DatePickerField'), false);
  }
});

test('TechnicianFormModal omits undefined keys when building Technician record', () => {
  const source = readSrc('src/components/settings/TechnicianFormModal.tsx');

  assert.equal(
    source.includes('baseSalary: payType === \'base_salary\' && baseSalary > 0 ? baseSalary : undefined'),
    false,
    'TechnicianFormModal should not assign undefined to baseSalary'
  );
  assert.equal(
    source.includes('commissionPerSession: commissionPerSession > 0 ? commissionPerSession : undefined'),
    false,
    'TechnicianFormModal should not assign undefined to commissionPerSession'
  );
});

test('CloudRepository imports deep stripUndefined from utils/firestore', () => {
  const source = readSrc('src/services/repository/cloudRepository.ts');
  assert.match(source, /import\s+\{\s*stripUndefined\s*\}\s+from\s+'\.\.\/\.\.\/utils\/firestore'/);
});

test('AppContext synchronizes settingsRef inside saveSettings', () => {
  const source = readSrc('src/store/AppContext.tsx');
  assert.match(source, /const settingsRef = useRef\(settings\);/);
  assert.match(source, /settingsRef\.current = next;/);
});

test('TechnicianFormModal defaults new KTV rules to empty and Firebase enables ignoreUndefinedProperties', () => {
  const modalSource = readSrc('src/components/settings/TechnicianFormModal.tsx');
  assert.match(modalSource, /setRules\(\{\}\);/);

  const fbSource = readSrc('src/services/firebase/config.ts');
  assert.match(fbSource, /ignoreUndefinedProperties:\s*true/);
});

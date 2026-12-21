import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateSubscriptionEndDate, generateDeliveryDates } from './subscriptions.js';

test('WEEKLY subscription generates 7 daily dates', () => {
  const end = calculateSubscriptionEndDate('2026-12-22', 'WEEKLY');
  assert.equal(end, '2026-12-28');
  const dates = generateDeliveryDates('2026-12-22', end, 'EVERY_DAY');
  assert.equal(dates.length, 7);
  assert.equal(dates[0], '2026-12-22');
  assert.equal(dates[6], '2026-12-28');
});

test('BIWEEKLY subscription spans 15 days and filters SELECTED_DAYS (Mon/Wed/Fri)', () => {
  const end = calculateSubscriptionEndDate('2026-12-21', 'BIWEEKLY');
  assert.equal(end, '2027-01-04');
  const dates = generateDeliveryDates('2026-12-21', end, 'SELECTED_DAYS', ['MON', 'WED', 'FRI']);
  // Dec 21 is Monday; over 15 days (Dec 21 - Jan 4) there are 7 Mon/Wed/Fri dates
  assert.equal(dates.length, 7);
  assert.equal(dates[0], '2026-12-21');
});

test('MONTHLY supports both 30-day and calendar month modes', () => {
  assert.equal(calculateSubscriptionEndDate('2026-02-01', 'MONTHLY', 'THIRTY_DAYS'), '2026-03-02');
  assert.equal(
    calculateSubscriptionEndDate('2026-02-01', 'MONTHLY', 'CALENDAR_MONTH'),
    '2026-02-28',
  );
});

test('generateDeliveryDates rejects SELECTED_DAYS when none selected', () => {
  assert.throws(
    () => generateDeliveryDates('2026-12-21', '2026-12-27', 'SELECTED_DAYS', []),
    /Select at least one/,
  );
});

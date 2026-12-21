export type SubscriptionPlanType = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type MonthlyMode = 'THIRTY_DAYS' | 'CALENDAR_MONTH';
export type DeliveryPattern = 'EVERY_DAY' | 'SELECTED_DAYS';
export type WeekdayCode = 'SUN' | 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';

const WEEKDAY_ORDER: WeekdayCode[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function parseIsoDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error('Start date must be in YYYY-MM-DD format.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error('Invalid calendar date.');
  }
  return date;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Computes inclusive end date for Weekly (7d), Biweekly (15d), or Monthly (30d or calendar month).
 */
export function calculateSubscriptionEndDate(
  startDateIso: string,
  planType: SubscriptionPlanType,
  monthlyMode: MonthlyMode = 'THIRTY_DAYS',
): string {
  const start = parseIsoDate(startDateIso);
  const end = new Date(start.getTime());

  if (planType === 'WEEKLY') {
    end.setUTCDate(end.getUTCDate() + 6);
  } else if (planType === 'BIWEEKLY') {
    end.setUTCDate(end.getUTCDate() + 14);
  } else if (monthlyMode === 'CALENDAR_MONTH') {
    end.setUTCMonth(end.getUTCMonth() + 1);
    end.setUTCDate(end.getUTCDate() - 1);
  } else {
    end.setUTCDate(end.getUTCDate() + 29);
  }

  return formatIsoDate(end);
}

/**
 * Generates unique sorted YYYY-MM-DD delivery dates within [startDateIso, endDateIso].
 */
export function generateDeliveryDates(
  startDateIso: string,
  endDateIso: string,
  pattern: DeliveryPattern,
  selectedDays: WeekdayCode[] = [],
): string[] {
  const start = parseIsoDate(startDateIso);
  const end = parseIsoDate(endDateIso);
  if (end < start) {
    throw new Error('End date cannot be before start date.');
  }

  if (pattern === 'SELECTED_DAYS' && selectedDays.length === 0) {
    throw new Error('Select at least one delivery day of the week.');
  }

  const allowedSet = new Set(selectedDays);
  const dates: string[] = [];
  const cursor = new Date(start.getTime());

  while (cursor <= end) {
    const weekday = WEEKDAY_ORDER[cursor.getUTCDay()];
    if (pattern === 'EVERY_DAY' || allowedSet.has(weekday)) {
      dates.push(formatIsoDate(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

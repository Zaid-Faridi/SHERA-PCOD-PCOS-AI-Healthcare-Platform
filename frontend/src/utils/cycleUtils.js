const DAY_MS = 24 * 60 * 60 * 1000;

// Dates are handled as UTC calendar days ("YYYY-MM-DD") so time zones cannot shift them
const toDay = (date) => new Date(date).toISOString().slice(0, 10);
const addDays = (day, count) => toDay(new Date(day).getTime() + count * DAY_MS);

/** Converts a cycle from the API to the shape the tracker uses. */
export const fromServerCycle = (cycle) => ({
  id: cycle._id,
  startDate: toDay(cycle.startDate),
  endDate: cycle.endDate ? toDay(cycle.endDate) : '',
  symptoms: cycle.symptoms || [],
  mood: cycle.mood || '',
  notes: cycle.notes || ''
});

/** Oldest first, whatever order the periods were logged in. */
export const sortCycles = (cycles) =>
  [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate));

/**
 * Works out cycle lengths from sorted cycles. Gaps of 100 days or more are
 * ignored, as a period was probably not logged.
 */
export const getCycleStats = (sortedCycles) => {
  const lengths = sortedCycles
    .slice(1)
    .map((cycle, i) => Math.round((new Date(cycle.startDate) - new Date(sortedCycles[i].startDate)) / DAY_MS))
    .filter(days => days > 0 && days < 100);

  if (lengths.length === 0) return { lengths, average: null, variation: null, prediction: null };

  const average = Math.round(lengths.reduce((sum, days) => sum + days, 0) / lengths.length);
  const nextPeriod = addDays(sortedCycles[sortedCycles.length - 1].startDate, average);

  return {
    lengths,
    average,
    // Needs at least two cycle lengths to compare
    variation: lengths.length > 1 ? Math.max(...lengths) - Math.min(...lengths) : null,
    prediction: {
      nextPeriod,
      fertileWindowStart: addDays(nextPeriod, -19),
      fertileWindowEnd: addDays(nextPeriod, -13)
    }
  };
};

/** Number of days a period lasted, counting both the first and last day. */
export const getPeriodLengths = (cycles) => cycles
  .filter(cycle => cycle.endDate)
  .map(cycle => Math.round((new Date(cycle.endDate) - new Date(cycle.startDate)) / DAY_MS) + 1);

/** Estimates the next periods from the average cycle and period length. */
export const getForecast = (sortedCycles, count = 3) => {
  const { average } = getCycleStats(sortedCycles);
  if (!average) return [];

  const periods = getPeriodLengths(sortedCycles);
  const periodLength = periods.length
    ? Math.round(periods.reduce((sum, days) => sum + days, 0) / periods.length)
    : null;
  const lastStart = sortedCycles[sortedCycles.length - 1].startDate;

  return Array.from({ length: count }, (_, i) => {
    const startDate = addDays(lastStart, average * (i + 1));
    return {
      startDate,
      endDate: periodLength ? addDays(startDate, periodLength - 1) : null,
      fertileWindowStart: addDays(startDate, -19),
      fertileWindowEnd: addDays(startDate, -13)
    };
  });
};

const localToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
};

/**
 * Where the user is in the current cycle. The day is null when nothing usable
 * is logged. The phase is an estimate that assumes ovulation 14 days before
 * the next period.
 */
export const getCurrentCycle = (sortedCycles, average, today = localToday()) => {
  const last = sortedCycles[sortedCycles.length - 1];
  const day = last ? Math.round((new Date(today) - new Date(last.startDate)) / DAY_MS) + 1 : 0;
  if (day < 1) return { day: null, phase: null };

  const length = average || 28;
  const ovulation = length - 14;
  let phase = 'Luteal';
  if (day > length) phase = average ? 'Past expected date' : null;
  else if (day <= 5) phase = 'Menstrual';
  else if (day < ovulation - 1) phase = 'Follicular';
  else if (day <= ovulation + 1) phase = 'Ovulation';
  return { day, phase };
};

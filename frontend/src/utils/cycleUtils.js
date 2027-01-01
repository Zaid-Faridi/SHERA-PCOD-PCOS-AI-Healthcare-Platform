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

  if (lengths.length === 0) return { average: null, variation: null, prediction: null };

  const average = Math.round(lengths.reduce((sum, days) => sum + days, 0) / lengths.length);
  const nextPeriod = addDays(sortedCycles[sortedCycles.length - 1].startDate, average);

  return {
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

import React from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { getCycleStats, getForecast, getPeriodLengths } from '../../utils/cycleUtils';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const CHART_OPTIONS = {
  responsive: true,
  maintainAspectRatio: false,
  scales: { y: { title: { display: true, text: 'Days' }, ticks: { precision: 0 } } },
  plugins: { tooltip: { callbacks: { label: (item) => `${item.dataset.label}: ${item.parsed.y} days` } } }
};

const formatDate = (day) => new Date(day).toLocaleDateString('en-US', {
  year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
});

const describeLengths = (lengths) => {
  if (lengths.length === 0) return { average: 'Not recorded', range: 'Not recorded' };
  const min = Math.min(...lengths);
  const max = Math.max(...lengths);
  return {
    average: `${Math.round(lengths.reduce((sum, days) => sum + days, 0) / lengths.length)} days`,
    range: min === max ? `${min} days` : `${min} to ${max} days`
  };
};

const cell = { padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid rgba(124,58,237,0.10)' };

/** Estimates upcoming periods from averages. `cycleHistory` must be sorted by start date. */
const PeriodPredictor = ({ cycleHistory }) => {
  const { lengths, average } = getCycleStats(cycleHistory);
  const forecast = getForecast(cycleHistory);

  if (forecast.length === 0) {
    return <p style={{ textAlign: 'center', padding: '40px 0', color: '#6B2A5F' }}>Log at least two periods to see a forecast.</p>;
  }

  const cycle = describeLengths(lengths);
  const period = describeLengths(getPeriodLengths(cycleHistory));
  const labels = lengths.map((_, i) => `Cycle ${i + 1}`);

  return (
    <div style={{ display: 'grid', gap: 28, color: '#1A0A2E' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
        {[
          ['Average cycle', cycle.average],
          ['Cycle range', cycle.range],
          ['Average period', period.average],
          ['Period range', period.range]
        ].map(([label, value]) => (
          <div key={label} style={{ padding: '14px 16px', borderRadius: 14, background: 'rgba(124,58,237,0.06)' }}>
            <div style={{ fontSize: '0.75rem', color: '#6B2A5F', marginBottom: 4 }}>{label}</div>
            <div style={{ fontWeight: 800 }}>{value}</div>
          </div>
        ))}
      </div>

      <div>
        <h3 style={{ fontWeight: 800, marginBottom: 12 }}>Your cycle lengths</h3>
        <div style={{ height: 260 }}>
          <Line
            options={CHART_OPTIONS}
            data={{
              labels,
              datasets: [
                { label: 'Cycle length', data: lengths, borderColor: '#7C3AED', backgroundColor: '#7C3AED' },
                { label: 'Average', data: labels.map(() => average), borderColor: '#EC4899', backgroundColor: '#EC4899', borderDash: [5, 5], pointRadius: 0 }
              ]
            }}
          />
        </div>
      </div>

      <div>
        <h3 style={{ fontWeight: 800, marginBottom: 12 }}>Next 3 periods</h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr>{['Starts', 'Ends', 'Estimated fertile window'].map(label => <th key={label} style={cell}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {forecast.map(item => (
                <tr key={item.startDate}>
                  <td style={cell}>{formatDate(item.startDate)}</td>
                  <td style={cell}>{item.endDate ? formatDate(item.endDate) : 'Not enough data'}</td>
                  <td style={cell}>{formatDate(item.fertileWindowStart)} to {formatDate(item.fertileWindowEnd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ fontSize: '0.8rem', color: '#6B2A5F', lineHeight: 1.6, margin: 0 }}>
        These dates are simple estimates from your average cycle length, and later dates are less certain. PCOS often
        makes cycles irregular, so do not rely on them for contraception.
      </p>
    </div>
  );
};

export default PeriodPredictor;

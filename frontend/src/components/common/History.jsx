import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../api';
import { getScanResult } from '../../utils/scanUtils';

const LEVEL_COLORS = { minimal: '#059669', low: '#059669', moderate: '#B45309', high: '#E11D48' };

const formatDate = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const History = ({ currentUser, setActiveTab, onOpenLogin }) => {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const userId = currentUser?._id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setEntries(null);
    setError('');
    apiRequest('/api/health/data')
      .then(data => { if (active) setEntries([...(data.diagnosticHistory || [])].reverse()); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [userId]);

  let content;
  if (!currentUser) {
    content = (
      <div className="aura-card" style={{ textAlign: 'center' }}>
        <p style={{ marginBottom: 16 }}>Log in to see your past assessments. Results are only saved while you are logged in.</p>
        <button className="aura-button" onClick={onOpenLogin}>Log in</button>
      </div>
    );
  } else if (error) {
    content = <div className="aura-card" role="alert">Could not load your results: {error}</div>;
  } else if (!entries) {
    content = <p role="status">Loading your results...</p>;
  } else if (entries.length === 0) {
    content = (
      <div className="aura-card" style={{ textAlign: 'center' }}>
        <p style={{ marginBottom: 16 }}>You have no saved assessments yet.</p>
        <button className="aura-button" onClick={() => setActiveTab('onboarding')}>Start an assessment</button>
      </div>
    );
  } else {
    content = (
      <>
        {entries.some(entry => !entry.clinical_model) && (
          <div role="note" style={{ padding: '14px 18px', borderRadius: 14, marginBottom: 18, fontSize: '0.88rem', lineHeight: 1.6, color: '#78350F', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)' }}>
            <strong>Some of your scores are from an older scoring method.</strong> It missed more cases of PCOS, so
            a low score may have been too low. A change between an older and a newer score does not mean your
            health changed. Run a new assessment for an up-to-date estimate.
          </div>
        )}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 14 }}>
          {entries.map(entry => {
            const color = LEVEL_COLORS[entry.level] || '#6B7280';
            return (
              <li key={entry._id} className="aura-card" style={{ padding: '18px 22px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 800, color }}>{entry.severity} risk</div>
                    <div style={{ fontSize: '0.82rem', color: '#6B2A5F', marginTop: 4 }}>{formatDate(entry.date)}</div>
                  </div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 900, color }}>{entry.score}%</div>
                </div>
                <div aria-hidden="true" style={{ height: 8, borderRadius: 999, background: 'rgba(107,42,95,0.10)', marginTop: 12 }}>
                  <div style={{ height: '100%', borderRadius: 999, width: `${entry.score}%`, background: color }} />
                </div>
                {getScanResult(entry.image_class) && (
                  <p style={{ fontSize: '0.8rem', color: '#6B2A5F', margin: '12px 0 0' }}>
                    Ultrasound scan: {getScanResult(entry.image_class).label}. Not part of this score.
                  </p>
                )}
                {!entry.clinical_model && (
                  <p style={{ fontSize: '0.8rem', color: '#92400E', margin: '12px 0 0' }}>
                    Older scoring method. Do not compare this score with newer ones.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px 80px', color: '#1A0A2E' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: 8 }}>My Results</h1>
      <p style={{ color: '#6B2A5F', marginBottom: 28 }}>
        Your past risk screenings, newest first. These are estimates, not diagnoses.
      </p>
      {content}
    </div>
  );
};

export default History;

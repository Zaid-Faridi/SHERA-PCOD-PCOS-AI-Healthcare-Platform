import React, { useState } from 'react';
import { apiRequest } from '../../api';

const Contact = ({ setActiveTab, currentUser }) => {
  const [form, setForm] = useState({ name: currentUser?.name || '', email: currentUser?.email || '', message: '' });
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  const field = (name) => ({
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
    required: true,
    className: 'aura-input w-full'
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    setError('');
    try {
      await apiRequest('/api/contact', { method: 'POST', body: JSON.stringify(form) });
      setStatus('sent');
    } catch (err) {
      setError(err.data?.errors?.[0]?.message || err.message);
      setStatus('idle');
    }
  };

  return (
    <div className="container mx-auto px-4 py-10">
      <div className="aura-card max-w-3xl mx-auto" style={{ color: '#4A1D42' }}>
        <h2 className="text-2xl font-bold mb-4">Contact Us</h2>
        {status === 'sent' ? (
          <>
            <p role="status" className="mb-6">Thank you. Your message has been sent.</p>
            <button type="button" className="aura-button" onClick={() => setActiveTab('home')}>Back to Home</button>
          </>
        ) : (
          <>
            <p className="mb-6">Send us a question or feedback about SHEra. We cannot give medical advice, so please leave out private health details.</p>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <input type="text" aria-label="Full name" placeholder="Full name" maxLength={100} {...field('name')} />
              <input type="email" aria-label="Email" placeholder="Email" maxLength={254} {...field('email')} />
              <textarea aria-label="Your message" placeholder="Your message" maxLength={2000} rows={5} {...field('message')} />
              {error && <p role="alert" style={{ color: '#BE123C', fontWeight: 600 }}>{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="aura-button-outline" onClick={() => setActiveTab('home')}>Cancel</button>
                <button type="submit" className="aura-button" disabled={status === 'sending'}>{status === 'sending' ? 'Sending...' : 'Send'}</button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default Contact;

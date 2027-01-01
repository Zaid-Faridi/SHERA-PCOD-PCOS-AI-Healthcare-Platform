import React, { useState } from 'react';
import { apiRequest } from '../../api';

const errorText = (err) => err.data?.errors?.[0]?.message || err.message;

const Field = ({ label, ...props }) => (
  <label style={{ display: 'block', marginBottom: 14, fontSize: '0.85rem', fontWeight: 600 }}>
    {label}
    <input className="aura-input" style={{ marginTop: 6 }} required {...props} />
  </label>
);

/** A card whose form shows its own progress, error and success message. */
const Section = ({ title, text, button, onSubmit, children, danger }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      setDone(await onSubmit() || '');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ background: 'white', borderRadius: 20, padding: 24, border: `1px solid ${danger ? '#FDA4AF' : 'rgba(236,72,153,0.18)'}` }}>
      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: danger ? '#9F1239' : '#1A0A2E', marginBottom: 6 }}>{title}</h3>
      {text && <p style={{ fontSize: '0.88rem', lineHeight: 1.6, marginBottom: 16 }}>{text}</p>}
      <form onSubmit={handleSubmit}>
        {children}
        {error && <p role="alert" style={{ color: '#BE123C', fontWeight: 600, marginBottom: 12 }}>{error}</p>}
        {done && <p role="status" style={{ color: '#047857', fontWeight: 600, marginBottom: 12 }}>{done}</p>}
        <button type="submit" disabled={busy} className={danger ? 'aura-button-outline' : 'aura-button'}>
          {busy ? 'Please wait...' : button}
        </button>
      </form>
    </section>
  );
};

const AccountSettings = ({ currentUser, onUserChange, onDeleted }) => {
  const [name, setName] = useState(currentUser.name);
  const [email, setEmail] = useState(currentUser.email);
  const [emailPassword, setEmailPassword] = useState('');
  const [passwords, setPasswords] = useState({ current: '', next: '', repeat: '' });
  const [deletePassword, setDeletePassword] = useState('');

  const update = async (changes) => {
    const updated = await apiRequest('/api/users/profile', { method: 'PUT', body: JSON.stringify(changes) });
    onUserChange(updated);
    return updated;
  };

  const saveName = async () => {
    setName((await update({ name })).name);
    return 'Your name has been updated.';
  };

  const saveEmail = async () => {
    setEmail((await update({ email, currentPassword: emailPassword })).email);
    setEmailPassword('');
    return 'Your email has been updated. Use it the next time you log in.';
  };

  const savePassword = async () => {
    if (passwords.next !== passwords.repeat) throw new Error('The new passwords do not match');
    await update({ password: passwords.next, currentPassword: passwords.current });
    setPasswords({ current: '', next: '', repeat: '' });
    return 'Your password has been changed. Other devices have been logged out.';
  };

  const downloadData = async () => {
    const data = await apiRequest('/api/health/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `shera-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'Your download has started. The file contains private health details, so keep it safe.';
  };

  const deleteAccount = async () => {
    if (!window.confirm('Permanently delete your account and all your data? This cannot be undone.')) return;
    await apiRequest('/api/users/me', { method: 'DELETE', body: JSON.stringify({ currentPassword: deletePassword }) });
    onDeleted();
  };

  const passwordField = (key) => ({
    type: 'password',
    value: passwords[key],
    onChange: e => setPasswords({ ...passwords, [key]: e.target.value })
  });

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <Section title="Name" text="Shown on community posts when you choose not to hide it." button="Save name" onSubmit={saveName}>
        <Field label="Name" value={name} maxLength={100} autoComplete="name" onChange={e => setName(e.target.value)} />
      </Section>

      <Section title="Email" button="Save email" onSubmit={saveEmail}>
        <Field label="Email" type="email" value={email} autoComplete="email" onChange={e => setEmail(e.target.value)} />
        <Field label="Current password" type="password" value={emailPassword} autoComplete="current-password" onChange={e => setEmailPassword(e.target.value)} />
      </Section>

      <Section title="Password" button="Change password" onSubmit={savePassword}>
        <Field label="Current password" autoComplete="current-password" {...passwordField('current')} />
        <Field label="New password (at least 8 characters)" minLength={8} autoComplete="new-password" {...passwordField('next')} />
        <Field label="Repeat new password" minLength={8} autoComplete="new-password" {...passwordField('repeat')} />
      </Section>

      <Section
        title="Download my data" button="Download my data" onSubmit={downloadData}
        text="Get a copy of your account details, health profile, periods, results, community posts and comments, and contact messages."
      />

      <Section
        danger title="Delete my account" button="Delete my account" onSubmit={deleteAccount}
        text="This permanently deletes your account, health data, results, posts, comments and messages. Periods logged without an account stay in this browser. Download your data first if you want a copy."
      >
        <Field label="Current password" type="password" value={deletePassword} autoComplete="current-password" onChange={e => setDeletePassword(e.target.value)} />
      </Section>
    </div>
  );
};

const Account = ({ currentUser, onUserChange, onDeleted, onOpenLogin }) => (
  <div style={{ maxWidth: 640, margin: '0 auto', padding: '40px 20px 80px', color: '#4A1D42' }}>
    <h2 style={{ fontSize: '1.8rem', fontWeight: 900, color: '#1A0A2E', marginBottom: 20 }}>Account Settings</h2>
    {currentUser ? (
      <AccountSettings key={currentUser._id} currentUser={currentUser} onUserChange={onUserChange} onDeleted={onDeleted} />
    ) : (
      <>
        <p style={{ marginBottom: 16 }}>Log in to manage your account.</p>
        <button type="button" className="aura-button" onClick={onOpenLogin}>Log in</button>
      </>
    )}
  </div>
);

export default Account;

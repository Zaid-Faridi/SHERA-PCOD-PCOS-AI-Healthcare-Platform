import React, { useState, useEffect, lazy, Suspense } from 'react';
import Header from '../common/Header';
import Home from '../common/Home';
import { apiRequest } from '../../api';
import MobileNav from '../common/MobileNav';
import Footer from '../common/Footer';

// Loaded when first opened, so the home page does not wait for charts or PDF code
const Results = lazy(() => import('../common/Results'));
const Tracker = lazy(() => import('../common/Tracker'));
const Resources = lazy(() => import('../common/Resources'));
const Onboarding = lazy(() => import('../common/Onboarding'));
const EarlyDetection = lazy(() => import('../common/EarlyDetection'));
const Doctors = lazy(() => import('../common/Doctors'));
const Community = lazy(() => import('../common/Community'));
const Contact = lazy(() => import('../common/Contact'));
const History = lazy(() => import('../common/History'));
const Account = lazy(() => import('../common/Account'));

const PROFILE_KEY = 'shera_profile';
const EMPTY_PROFILE = {
  age: '',
  weight: '',
  height: '',
  cycleRegularity: '',
  symptoms: [],
  lifestyleFactors: []
};

// Kept in sessionStorage so a refresh does not lose it, but closing the tab does.
// Logged-in users also have a copy in their account.
const readSessionProfile = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PROFILE_KEY));
  } catch {
    return null;
  }
};

const SHEraApp = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [theme, setTheme] = useState('dark');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [currentUser, setCurrentUser] = useState(null);
  const [authFormData, setAuthFormData] = useState({ name: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [userData, setUserData] = useState(() => readSessionProfile() || EMPTY_PROFILE);
  const [riskAssessment, setRiskAssessment] = useState(null);

  const handleLogout = () => {
    localStorage.removeItem('shera_user');
    sessionStorage.removeItem(PROFILE_KEY);
    setCurrentUser(null);
    // Do not leave health details on screen for the next person
    setUserData(EMPTY_PROFILE);
    setRiskAssessment(null);
    setCycleData({ startDate: '', endDate: '', symptoms: [], mood: '' });
    setActiveTab('home');
  };

  // Keeps the login token unless the server sent a new one
  const handleUserChange = (changes) => {
    const updated = { ...currentUser, ...changes };
    localStorage.setItem('shera_user', JSON.stringify(updated));
    setCurrentUser(updated);
  };

  const rememberProfile = (profile) => {
    sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    setUserData(profile);
  };

  const loadSavedProfile = async () => {
    try {
      const { profile } = await apiRequest('/api/health/data');
      if (profile) rememberProfile(profile);
    } catch (err) {
      if (err.status === 401) handleLogout();
      else console.error('Could not load saved profile:', err);
    }
  };

  const saveProfileToAccount = async (profile) => {
    try {
      await apiRequest('/api/health/profile', { method: 'PUT', body: JSON.stringify(profile) });
    } catch (err) {
      console.error('Could not save profile to account:', err);
    }
  };

  const saveProfile = async (profile) => {
    rememberProfile(profile);
    if (currentUser) await saveProfileToAccount(profile);
  };

  useEffect(() => {
    const user = localStorage.getItem('shera_user');
    if (user) {
      setCurrentUser(JSON.parse(user));
      if (!readSessionProfile()) loadSavedProfile();
    }
    // Only restore the session once, when the app opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    const endpoint = authMode === 'signup' ? '/api/users/register' : '/api/users/login';

    try {
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(authFormData)
      });

      localStorage.setItem('shera_user', JSON.stringify(data));
      setCurrentUser(data);
      if (authMode === 'login') loadSavedProfile();
      // Keep a profile filled in before signing up
      else if (userData !== EMPTY_PROFILE) saveProfileToAccount(userData);
      setAuthOpen(false);
      setAuthFormData({ name: '', email: '', password: '' });
    } catch (err) {
      // Prefer the specific field error over the generic "Validation failed"
      setAuthError(err.data?.errors?.[0]?.message || err.message);
    } finally {
      setAuthLoading(false);
    }
  };
  const [imageFile, setImageFile] = useState(null);
  const [cycleData, setCycleData] = useState({
    startDate: '',
    endDate: '',
    symptoms: [],
    mood: ''
  });

  const symptomOptions = [
    'Irregular periods',
    'Heavy bleeding',
    'Acne',
    'Weight gain',
    'Hair loss',
    'Excess hair growth',
    'Fatigue',
    'Mood swings',
    'Pelvic pain',
    'Headaches'
  ];

  return (
    <div className={`min-h-screen ${theme === 'light' ? 'theme-light' : ''} bg-dark text-soft-white`}>
      {/* Header */}
      <Header 
        setActiveTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenLogin={() => { setAuthMode('login'); setAuthOpen(true); }}
        onOpenSignup={() => { setAuthMode('signup'); setAuthOpen(true); }}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Mobile Navigation */}
      <MobileNav activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content: add top padding to avoid overlap with sticky header */}
      <main className="mx-auto bg-dark pt-16">
        <Suspense fallback={<p role="status" className="text-center" style={{ padding: '120px 0', color: '#6B2A5F' }}>Loading...</p>}>
        {activeTab === 'home' && (
          <Home setActiveTab={setActiveTab} />
        )}
        {activeTab === 'onboarding' && (
          <Onboarding 
            setActiveTab={setActiveTab} 
            userData={userData}
            setUserData={saveProfile}
            imageFile={imageFile}
            setImageFile={setImageFile}
            setRiskAssessment={setRiskAssessment}
          />
        )}
        {activeTab === 'early-detection' && (
          <EarlyDetection 
            userData={userData} 
            setActiveTab={setActiveTab} 
            imageFile={imageFile}
            setImageFile={setImageFile}
          />
        )}
        {activeTab === 'results' && <Results riskAssessment={riskAssessment} setActiveTab={setActiveTab} />}
        {activeTab === 'history' && (
          <History
            currentUser={currentUser}
            setActiveTab={setActiveTab}
            onOpenLogin={() => { setAuthMode('login'); setAuthOpen(true); }}
          />
        )}
        {activeTab === 'account' && (
          <Account
            currentUser={currentUser}
            onUserChange={handleUserChange}
            onDeleted={() => { handleLogout(); alert('Your account and data have been deleted.'); }}
            onOpenLogin={() => { setAuthMode('login'); setAuthOpen(true); }}
          />
        )}
        {activeTab === 'tracker' && (
          <Tracker
            cycleData={cycleData}
            setCycleData={setCycleData}
            symptomOptions={symptomOptions}
            currentUser={currentUser}
          />
        )}
        {activeTab === 'resources' && <Resources setActiveTab={setActiveTab} />}
        {activeTab === 'doctors' && <Doctors setActiveTab={setActiveTab} />}
        {activeTab === 'community' && (
          <Community
            setActiveTab={setActiveTab}
            currentUser={currentUser}
            onOpenLogin={() => { setAuthMode('login'); setAuthOpen(true); }}
          />
        )}
        {activeTab === 'contact' && <Contact setActiveTab={setActiveTab} currentUser={currentUser} />}
        </Suspense>
      </main>

      {/* Auth Modal */}
      {authOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
          <div className="aura-card w-full max-w-md bg-slate-800 border-teal-500/20">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-bold text-white">{authMode === 'login' ? 'Welcome Back' : 'Create Account'}</h3>
              <button onClick={() => setAuthOpen(false)} className="text-slate-400 hover:text-white transition-colors text-xl font-bold">✕</button>
            </div>
            <div className="flex gap-2 mb-6 p-1 bg-slate-900/50 rounded-xl">
              <button onClick={() => { setAuthMode('login'); setAuthError(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${authMode==='login' ? 'bg-teal-500 text-white' : 'text-slate-400 hover:text-white'}`}>Log in</button>
              <button onClick={() => { setAuthMode('signup'); setAuthError(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-colors ${authMode==='signup' ? 'bg-sky-500 text-white' : 'text-slate-400 hover:text-white'}`}>Sign up</button>
            </div>
            <form className="space-y-4" onSubmit={handleAuthSubmit}>
              {authError && <div className="text-red-500 text-sm bg-red-100/10 p-2 rounded">{authError}</div>}
              {authMode === 'signup' && (
                <div>
                  <input type="text" placeholder="Full name" className="w-full aura-input" value={authFormData.name} onChange={(e) => setAuthFormData({...authFormData, name: e.target.value})} required />
                </div>
              )}
              <div>
                <input type="email" placeholder="Email" className="w-full aura-input" value={authFormData.email} onChange={(e) => setAuthFormData({...authFormData, email: e.target.value})} required />
              </div>
              <div>
                <input type="password" placeholder="Password" className="w-full aura-input" value={authFormData.password} onChange={(e) => setAuthFormData({...authFormData, password: e.target.value})} required />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setAuthOpen(false)} className="px-5 py-2 text-sm font-bold text-slate-400 hover:text-white transition-colors">Cancel</button>
                <button type="submit" disabled={authLoading} className="aura-button py-2 px-6">{authLoading ? 'Please wait...' : (authMode==='signup' ? 'Create account' : 'Log in')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer setActiveTab={setActiveTab} />
    </div>
  );
};

export default SHEraApp;
import React from 'react';

const SPECIALISTS = [
  { title: 'Gynecologist', text: 'A good first step for irregular periods, pelvic pain or a suspected PCOS diagnosis.' },
  { title: 'Endocrinologist', text: 'Looks at hormones and insulin resistance, including thyroid problems and diabetes.' },
  { title: 'Fertility specialist', text: 'Can help if you are trying to become pregnant and it is taking longer than expected.' },
  { title: 'Dermatologist', text: 'Can help with acne, excess hair growth, hair loss or skin darkening.' },
];

const PREPARE = [
  'The dates of your recent periods. The Period Tracker keeps them for you.',
  'A list of your symptoms and when they started',
  'Any medicines or supplements you take',
  'Past blood tests or scans, and your SHEra report if you have one',
  'Family history of PCOS, diabetes or thyroid problems',
];

const QUESTIONS = [
  'Which tests do I need, and why?',
  'Could something other than PCOS explain my symptoms?',
  'What are my treatment options and their side effects?',
  'When should I come back?',
];

const List = ({ title, items }) => (
  <div className="aura-card">
    <h3 className="text-xl font-semibold mb-3">{title}</h3>
    <ul className="list-disc pl-5 space-y-2">{items.map(item => <li key={item}>{item}</li>)}</ul>
  </div>
);

const Doctors = ({ setActiveTab }) => (
  <div className="container mx-auto px-4 py-10" style={{ color: '#4A1D42' }}>
    <h2 className="text-2xl font-bold mb-2">Finding a Doctor</h2>
    <p className="mb-6">SHEra does not list or recommend individual doctors. This page helps you choose who to see and prepare for the visit.</p>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
      {SPECIALISTS.map(({ title, text }) => (
        <div key={title} className="aura-card">
          <h3 className="text-xl font-semibold mb-2">{title}</h3>
          <p className="mb-4">{text}</p>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${title} near me`)}`}
            target="_blank" rel="noopener noreferrer"
            style={{ color: '#BE123C', fontWeight: 700 }}
          >
            Search Google Maps
          </a>
        </div>
      ))}
      <List title="What to bring" items={PREPARE} />
      <List title="Questions to ask" items={QUESTIONS} />
    </div>

    <p className="mb-6" role="note" style={{ padding: '14px 18px', borderRadius: 14, background: '#FFE4E6', color: '#9F1239', fontWeight: 600 }}>
      Seek urgent medical care if you have severe pelvic pain or very heavy bleeding.
    </p>
    <button className="aura-button" onClick={() => setActiveTab('home')}>Back to Home</button>
  </div>
);

export default Doctors;

import React from 'react';

const MobileNav = ({ activeTab, setActiveTab }) => {
  const tabs = [
    { key: 'home', label: 'Home' },
    { key: 'early-detection', label: 'Assessment' },
    { key: 'tracker', label: 'Tracker' },
    { key: 'resources', label: 'Resources' }
  ];

  return (
    <div className="flex justify-around bg-gray-100 p-2 md:hidden">
      {tabs.map(tab => (
        <button
          key={tab.key}
          onClick={() => setActiveTab(tab.key)}
          className={`p-2 text-xs font-medium ${
            activeTab === tab.key ? 'text-blue-500 font-bold' : 'text-gray-500'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};

export default MobileNav;
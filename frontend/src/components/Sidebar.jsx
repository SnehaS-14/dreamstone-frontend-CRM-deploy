import React, { useState } from 'react';
import { X, ChevronDown, LogOut } from 'lucide-react';
const Sidebar = ({
  navItems = [],
  activeTab,
  setActiveTab,
  isSidebarOpen,
  setIsSidebarOpen,
  user,
  onLogout,
  role = 'user',
}) => {
  const [logoutOpen, setLogoutOpen] = useState(false);

  const handleNavClick = (id) => {
    setActiveTab(id);
    setIsSidebarOpen(false); // always close on nav click (admin & user)
  };

  const avatarColor = role === 'admin' ? 'bg-orange-500' : 'bg-blue-500';
  const roleLabel   = role === 'admin' ? 'Administrator' : 'Standard User';

  return (
    <>
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[90] md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside
        className={`bg-[#1a2035] text-gray-400 flex flex-col justify-between transition-all duration-300
          fixed md:sticky top-0 h-screen z-[100] overflow-hidden
          ${isSidebarOpen ? 'w-[260px] translate-x-0' : 'w-[80px] -translate-x-full md:translate-x-0'}`}
      >
        {/* ── TOP SECTION ── */}
        <div>
          {/* Brand + Close Icon */}
          <div className="p-5 flex items-center justify-between h-20">
            {isSidebarOpen ? (
              <>
                <div>
                  <h2 className="text-white text-xl font-bold tracking-tight whitespace-nowrap leading-tight">
                    <span className="text-orange-500">D</span>ream Stone
                  </h2>
                  <p className="text-[10px] tracking-widest uppercase text-gray-500 mt-0.5 whitespace-nowrap">
                    Homes &amp; Constructions
                  </p>
                </div>
                {/* Close (X) Button */}
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors shrink-0 ml-2"
                  title="Close sidebar"
                >
                  <X size={18} />
                </button>
              </>
            ) : (
              <div className="text-white text-xl font-bold tracking-tight mx-auto">
                <span className="text-orange-500">D</span>S
              </div>
            )}
          </div>

          <div className="w-full h-px bg-gray-700/50 mb-4" />

          {/* Navigation */}
          <nav className="px-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <a
                  key={item.id}
                  href="#"
                  onClick={(e) => { e.preventDefault(); handleNavClick(item.id); }}
                  title={!isSidebarOpen ? item.label : ''}
                  className={`flex items-center px-4 py-3 rounded-xl text-sm font-medium transition-all border-l-4
                    ${isActive
                      ? 'bg-[#232a42] text-white border-orange-500'
                      : 'hover:bg-[#232a42]/60 hover:text-gray-200 border-transparent'}
                    ${!isSidebarOpen ? 'justify-center border-l-0 px-0' : ''}`}
                >
                  <Icon
                    size={18}
                    className={`shrink-0 ${isActive ? 'text-orange-500' : 'text-gray-400'}`}
                  />
                  {isSidebarOpen && (
                    <span className="ml-3 whitespace-nowrap">{item.label}</span>
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        {/* ── BOTTOM PROFILE + LOGOUT ACCORDION ── */}
        <div className="border-t border-gray-700/50">
          {/* Profile row — click to toggle accordion */}
          <button
            onClick={() => setLogoutOpen((prev) => !prev)}
            className={`w-full p-4 flex items-center gap-3 hover:bg-[#232a42] transition-colors
              ${!isSidebarOpen ? 'justify-center' : ''}`}
          >
            <div
              className={`w-10 h-10 rounded-full ${avatarColor} text-white flex items-center justify-center
                font-bold text-sm shadow-md shrink-0`}
            >
              {user?.name?.charAt(0)?.toUpperCase() || (role === 'admin' ? 'A' : 'U')}
            </div>

            {isSidebarOpen && (
              <>
                <div className="flex-1 text-left overflow-hidden">
                  <p className="text-white text-sm font-bold truncate leading-tight">
                    {user?.name || (role === 'admin' ? 'Admin' : 'User')}
                  </p>
                  <p className="text-xs text-gray-400 truncate">{roleLabel}</p>
                </div>
                <ChevronDown
                  size={16}
                  className={`text-gray-500 shrink-0 transition-transform duration-200 ${logoutOpen ? 'rotate-180' : ''}`}
                />
              </>
            )}
          </button>

          {/* Accordion Logout — only visible when open */}
          {isSidebarOpen && logoutOpen && (
            <div className="px-4 pb-4 animate-in slide-in-from-top-1 duration-150">
              <button
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/10
                  text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-all font-semibold text-sm"
              >
                <LogOut size={16} />
                Logout
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;

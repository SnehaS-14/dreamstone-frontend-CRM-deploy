import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Menu, Home, Phone, Calendar, Plus, X, Bell, Trash2, ChevronLeft, ChevronRight
} from 'lucide-react';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import LeadsTable from '../components/LeadsTable';
import CreateLead from '../components/CreateLead';
import Sidebar from '../components/Sidebar';
import addNotification, { Notifications } from 'react-push-notification';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

const KanbanCard = ({ name, requirement, phone, tag1, tag1Color }) => (
  <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mb-3 hover:shadow-md transition-all group">
    <div className="flex justify-between items-start mb-1">
      <h4 className="font-bold text-gray-900 text-sm line-clamp-1 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{name}</h4>
      {phone && (
        <a href={`tel:${phone}`} className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-all ml-2 shrink-0">
          <Phone size={12} />
        </a>
      )}
    </div>
    {phone && <p className="text-[10px] font-bold text-indigo-500 mb-2 truncate">{phone}</p>}
    <p className="text-gray-500 text-[11px] mb-4 line-clamp-2 leading-normal min-h-[32px]">{requirement}</p>
    {tag1 && <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${tag1Color}`}>{tag1}</span>}
  </div>
);

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'leads', label: 'My Leads', icon: Phone },
  { id: 'create', label: 'Create Lead', icon: Plus },
  { id: 'sitevisits', label: 'Site Visits', icon: Calendar },
];

const UserDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(localStorage.getItem('userActiveTab') || 'dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [leads, setLeads] = useState([]);
  const [siteVisitLead, setSiteVisitLead] = useState(null);
  const notificationRef = React.useRef(null);

  // Date Range State
  const [dateRange, setDateRange] = useState([null, null]);
  const [startDate, endDate] = dateRange;

  const filteredLeads = useMemo(() => {
    if (!startDate || !endDate) return leads;
    
    return leads.filter(lead => {
      const leadDate = new Date(lead.createdAt);
      return isWithinInterval(leadDate, {
        start: startOfDay(startDate),
        end: endOfDay(endDate)
      });
    });
  }, [leads, startDate, endDate]);

  const stats = useMemo(() => {
    return [
      { title: 'My Leads', value: filteredLeads.length, color: 'text-blue-600' },
      { title: 'Follow-ups', value: filteredLeads.filter(l => l.followUpDate).length, color: 'text-orange-500' },
      { title: 'Site Visits', value: filteredLeads.filter(l => l.status === 'Site visit scheduled').length, color: 'text-green-600' },
      { title: 'Closed Leads', value: filteredLeads.filter(l => l.status === 'Closed').length, color: 'text-emerald-600' }
    ];
  }, [filteredLeads]);

  useEffect(() => {
    localStorage.setItem('userActiveTab', activeTab);
    fetchLeads();
  }, [activeTab]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getHeaders = () => {
    const userStr = localStorage.getItem('user');
    const token = userStr ? JSON.parse(userStr).token : '';
    return { Authorization: `Bearer ${token}` };
  };

  const fetchLeads = async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`,
        { headers: getHeaders() }
      );
      setLeads(res.data);
    } catch (err) {
      console.error('Failed to fetch leads', err);
    }
  };

  // Poll for Reminders
  useEffect(() => {
    const checkReminders = async () => {
      const now = new Date();
      const newNotifications = [];
      for (const lead of leads) {
        if (lead.reminderSet && lead.reminderDate && !lead.notified) {
          const rDate = new Date(lead.reminderDate);
          if (now >= rDate) {
            const leadName = Object.values(lead.data || {})[0] || 'Unknown Lead';
            addNotification({
              title: 'Lead Reminder', subtitle: 'Dream Stone CRM',
              message: `Reminder for ${leadName}`, theme: 'darkblue', duration: 10000, native: true
            });
            newNotifications.push({
              _id: lead._id, name: leadName,
              date: format(rDate, 'PPP'), time: format(rDate, 'p'), fullDate: rDate
            });
            try {
              await axios.put(
                `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${lead._id}`,
                { notified: true }, { headers: getHeaders() }
              );
            } catch (err) { console.error(err); }
          }
        }
      }
      if (newNotifications.length > 0) {
        setNotifications(prev => [...newNotifications, ...prev]);
        setLeads(prev => prev.map(l => {
          const match = newNotifications.find(n => n._id === l._id);
          return match ? { ...l, notified: true } : l;
        }));
      }
    };
    const interval = setInterval(checkReminders, 30000);
    return () => clearInterval(interval);
  }, [leads]);

  const deleteNotification = (id) => setNotifications(prev => prev.filter(n => n._id !== id));

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="flex bg-[#fbf9f4] min-h-screen font-sans">
      <Sidebar
        navItems={NAV_ITEMS}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        user={user}
        onLogout={handleLogout}
        role="user"
      />

      <main className="flex-1 p-4 md:p-8 overflow-auto w-full relative">
        <div className="max-w-7xl mx-auto pt-4 md:pt-4">
          <header className="flex justify-between items-center mb-8 gap-4 px-4 sticky top-0 bg-[#fbf9f4]/80 backdrop-blur-md z-[80] py-4 md:static md:bg-transparent">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 flex items-center justify-center transition-all active:scale-95 shadow-sm"
              >
                <Menu size={20} />
              </button>
              <div className="flex flex-col">
                <h1 className="text-xl md:text-3xl font-bold text-[#1a2035] mb-0.5 capitalize leading-tight">
                  {activeTab === 'dashboard' ? 'Overview' : activeTab === 'create' ? 'Create Lead' : activeTab === 'sitevisits' ? 'Site Visits' : 'My Leads'}
                </h1>
                <p className="text-gray-400 text-[10px] md:text-sm font-bold tracking-widest uppercase">
                  Welcome, {user?.name?.split(' ')[0] || 'User'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Date Range Picker - Only show on dashboard tab */}
              {activeTab === 'dashboard' && (
                <div className="hidden md:block relative">
                  <DatePicker
                    selectsRange={true}
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(update) => setDateRange(update)}
                    isClearable={true}
                    placeholderText="Filter by date range (DD/MM/YY)"
                    dateFormat="dd/MM/yy"
                    className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-600 outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm w-[250px] cursor-pointer"
                  />
                </div>
              )}

              <div className="relative" ref={notificationRef}>
                <button
                  onClick={() => setShowNotifications(!showNotifications)}
                  className={`p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 shadow-sm relative transition-all active:scale-95 ${showNotifications ? 'ring-2 ring-indigo-500' : ''}`}
                >
                  <Bell size={20} />
                  {notifications.length > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
                  )}
                </button>
                {showNotifications && (
                  <div className="absolute right-0 mt-3 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 z-[110]">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="font-bold text-gray-800">Notifications</h3>
                      <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-1 rounded-full">{notifications.length} Active</span>
                    </div>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="py-8 text-center text-gray-400">
                          <Bell size={24} className="mx-auto text-gray-200 mb-2" />
                          <p className="text-xs">No active reminders</p>
                        </div>
                      ) : notifications.map(n => (
                        <div key={n._id} className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 group relative">
                          <p className="text-xs text-blue-900 font-bold">{n.name}</p>
                          <p className="text-[10px] text-blue-400 mt-1">{n.date} · {n.time}</p>
                          <button
                            onClick={() => deleteNotification(n._id)}
                            className="absolute top-2 right-2 p-1 text-blue-300 hover:text-red-500 rounded opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* ── Tab Content ── */}
          {activeTab === 'dashboard' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {stats.map((m, i) => (
                  <div key={i} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between h-32 hover:shadow-md transition-shadow">
                    <h3 className="text-gray-500 text-sm font-medium">{m.title}</h3>
                    <p className={`text-4xl font-bold ${m.color}`}>{m.value}</p>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">YOUR ACTIVE PIPELINE</h3>
                <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-none">
                  {['Interested', 'Site visit scheduled', 'Negotiation', 'Closed'].map(status => (
                    <div key={status} className="min-w-[240px]">
                      <div className="bg-gray-100 text-gray-600 text-[10px] font-bold py-1.5 px-3 rounded-md mb-3 uppercase tracking-wider">{status}</div>
                      <div className="flex flex-col gap-3">
                        {filteredLeads.filter(l => l.status === status).map(lead => {
                          const values = Object.values(lead.data || {});
                          const allData = lead.data || {};
                          const name = allData.full_name || allData.Full_Name || allData.Name || allData['Lead Name'] || allData.Customer || values[0] || 'Guest Lead';
                          const phone = allData.phone || allData.Phone || allData.mobile || allData.Mobile || allData.Contact || allData.Ph || values.find(v => String(v).match(/^\+?[0-9\s-]{10,}$/)) || '';
                          const requirement = allData.requirement || allData.Requirement || allData.Notes || allData.Comment || values[1] || 'No specific requirement';
                          return (
                            <KanbanCard
                              key={lead._id} name={name} phone={phone} requirement={requirement}
                              tag1={lead.status} tag1Color="bg-indigo-50 text-indigo-700 border border-indigo-100"
                            />
                          );
                        })}
                        {leads.filter(l => l.status === status).length === 0 && (
                          <p className="text-[10px] text-gray-300 italic py-4 text-center">Empty Stage</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          ) : activeTab === 'sitevisits' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredLeads.filter(l => l.visitDate || l.status === 'Site visit scheduled').map(lead => {
                const values = Object.values(lead.data || {});
                const allData = lead.data || {};
                const name = allData.full_name || allData.Full_Name || allData.Name || allData['Lead Name'] || allData.Customer || values[0] || 'Guest Lead';
                const phone = allData.phone || allData.Phone || allData.mobile || allData.Mobile || allData.Contact || allData.Ph || values.find(v => String(v).match(/^\+?[0-9\s-]{10,}$/)) || '';
                return (
                  <div
                    key={lead._id}
                    onClick={() => setSiteVisitLead(lead)}
                    className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-lg transition-all group cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-inner group-hover:bg-emerald-600 group-hover:text-white transition-all">
                          <Calendar size={22} />
                        </div>
                        <div>
                          <h4 className="font-bold text-gray-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{name}</h4>
                          <p className="text-[11px] text-gray-400 font-bold uppercase tracking-widest">
                            {lead.visitDate ? format(parseISO(lead.visitDate), 'PPP p') : 'Date TBD'}
                          </p>
                        </div>
                      </div>
                      {phone && (
                        <a href={`tel:${phone}`} onClick={e => e.stopPropagation()} className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm">
                          <Phone size={18} />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-indigo-500 font-bold">Click to view all details →</p>
                  </div>
                );
              })}
              {filteredLeads.filter(l => l.visitDate || l.status === 'Site visit scheduled').length === 0 && (
                <p className="col-span-full py-20 text-center text-gray-400 bg-white rounded-3xl border-2 border-dashed border-gray-100 font-medium">
                  No site visits scheduled for your leads.
                </p>
              )}
            </div>

          ) : activeTab === 'create' ? (
            <CreateLead onComplete={() => fetchLeads()} />

          ) : (
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden p-2">
              <LeadsTable showManual={true} startDate={startDate} endDate={endDate} />
            </div>
          )}
        </div>
      </main>

      {/* ── Site Visit Full-Detail Modal ── */}
      {siteVisitLead && (
        <div
          className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSiteVisitLead(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {(() => {
                    const d = siteVisitLead.data || {};
                    const v = Object.values(d);
                    return d.full_name || d.Full_Name || d.Name || d['Lead Name'] || d.Customer || v[0] || 'Lead Details';
                  })()}
                </h3>
                <p className="text-xs text-gray-400 uppercase tracking-wider mt-0.5">Site Visit Details</p>
              </div>
              <button
                onClick={() => setSiteVisitLead(null)}
                className="p-2 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex flex-col gap-4">
              {siteVisitLead.visitDate && (
                <div className="bg-indigo-50 rounded-xl p-4">
                  <p className="text-xs font-bold text-indigo-400 uppercase mb-1">Visit Date</p>
                  <p className="font-bold text-indigo-800">{format(parseISO(siteVisitLead.visitDate), 'PPP p')}</p>
                </div>
              )}
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs font-bold text-gray-400 uppercase mb-3">Lead Data</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(siteVisitLead.data || {}).map(([k, v]) => (
                    <div key={k}>
                      <p className="text-[10px] font-bold text-gray-400 uppercase mb-0.5">{k.replace(/_/g, ' ')}</p>
                      <p className="text-sm text-gray-800 font-medium break-words">{String(v) || '—'}</p>
                    </div>
                  ))}
                </div>
              </div>
              {siteVisitLead.status && (
                <div className="bg-white border border-gray-100 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-400 uppercase mb-1">Status</p>
                  <span className="text-sm font-bold text-indigo-700">{siteVisitLead.status}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Notifications />
    </div>
  );
};

export default UserDashboard;

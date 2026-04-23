import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Menu, Home, Phone, Calendar, Users, ArrowLeft, Trash2, Edit, Plus, X, Bell, ChevronLeft, ChevronRight
} from 'lucide-react';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import LeadsTable from '../components/LeadsTable';
import CreateLead from '../components/CreateLead';
import Sidebar from '../components/Sidebar';
import addNotification, { Notifications } from 'react-push-notification';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

const KanbanCard = ({ name, requirement, phone, tag1, tag2, tag1Color, tag2Color }) => (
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
    <div className="flex flex-wrap gap-2">
      {tag1 && <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${tag1Color}`}>{tag1}</span>}
      {tag2 && <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider ${tag2Color}`}>{tag2}</span>}
    </div>
  </div>
);

const FollowUpItem = ({ initials, name, desc, status, initColor, statusColor }) => (
  <div className="flex items-start justify-between py-3 border-b border-gray-50 last:border-0 border-dashed">
    <div className="flex items-start gap-3">
      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${initColor}`}>
        {initials}
      </div>
      <div>
        <h4 className="font-bold text-gray-800 text-sm">{name}</h4>
        <p className="text-gray-500 text-xs">{desc}</p>
      </div>
    </div>
    <span className={`text-[10px] px-2 py-1 rounded-md font-semibold font-sans tracking-wide ${statusColor}`}>
      {status}
    </span>
  </div>
);

const ActivityItem = ({ text, time, dotColor }) => (
  <div className="flex items-start gap-3 mb-4">
    <div className={`w-2 h-2 rounded-full mt-1.5 ${dotColor}`}></div>
    <div>
      <p className="text-sm text-gray-700 font-medium leading-tight">{text}</p>
      <span className="text-xs text-gray-400">{time}</span>
    </div>
  </div>
);

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'sitevisits', label: 'Site Visits', icon: Calendar },
  { id: 'users', label: 'User Management', icon: Users },
];

const Dashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Layout State
  const [activeTab, setActiveTab] = useState(localStorage.getItem('activeTab') || 'dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [selectedViewUser, setSelectedViewUser] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [siteVisitLead, setSiteVisitLead] = useState(null); // full detail modal
  const notificationRef = React.useRef(null);

  // Persistence
  useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  // Click Outside Handler
  useEffect(() => {
    function handleClickOutside(event) {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // User Creation & Edit State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState('');
  
  // Data State
  const [dbUsers, setDbUsers] = useState([]);
  const [leads, setLeads] = useState([]);
  const [isLeadsLoading, setIsLeadsLoading] = useState(false);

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
      { title: 'Total Leads', value: filteredLeads.length, color: 'text-blue-600' },
      { title: 'Follow-ups', value: filteredLeads.filter(l => l.followUpDate).length, color: 'text-orange-500' },
      { title: 'Site Visits', value: filteredLeads.filter(l => l.status === 'Site visit scheduled').length, color: 'text-green-600' },
      { title: 'Closed Leads', value: filteredLeads.filter(l => l.status === 'Closed').length, color: 'text-emerald-600' }
    ];
  }, [filteredLeads]);

  useEffect(() => {
    fetchLeads();
    if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab]);

  const getHeaders = () => {
    const userStr = localStorage.getItem('user');
    const token = userStr ? JSON.parse(userStr).token : '';
    return { Authorization: `Bearer ${token}` };
  };

  const fetchLeads = async () => {
    setIsLeadsLoading(true);
    try {
      const res = await axios.get(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`, {
        headers: getHeaders()
      });
      setLeads(res.data);
    } catch (err) {
      console.error("Failed to fetch leads", err);
    } finally {
      setIsLeadsLoading(false);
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
            // Get lead name safely
            const leadName = Object.values(lead.data || {})[0] || 'Unknown Lead';
            
            // Trigger Push Notification
            addNotification({
              title: 'Lead Reminder',
              subtitle: 'Dream Stone CRM',
              message: `Reminder for ${leadName}`,
              theme: 'darkblue',
              duration: 10000,
              native: true
            });

            // Add to bell menu
            newNotifications.push({
              _id: lead._id,
              name: leadName,
              date: format(rDate, "PPP"),
              time: format(rDate, "p"),
              fullDate: rDate
            });

            // Mark as notified in DB
            try {
              await axios.put(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${lead._id}`, {
                notified: true
              }, { headers: getHeaders() });
            } catch (err) {
              console.error("Failed to mark lead as notified", err);
            }
          }
        }
      }

      if (newNotifications.length > 0) {
        setNotifications(prev => [...newNotifications, ...prev]);
        // Update leads local state to prevent multiple triggers in same session
        setLeads(prev => prev.map(l => {
          const match = newNotifications.find(n => n._id === l._id);
          return match ? { ...l, notified: true } : l;
        }));
      }
    };

    const interval = setInterval(checkReminders, 30000); // Check every 30s
    return () => clearInterval(interval);
  }, [leads]);

  const deleteNotification = (id) => {
    setNotifications(prev => prev.filter(n => n._id !== id));
  };

  const fetchUsers = async () => {
    try {
      const userStr = localStorage.getItem('user');
      const token = userStr ? JSON.parse(userStr).token : '';
      const res = await axios.get(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/auth/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDbUsers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setIsCreating(true);
    setCreateMsg('');

    try {
      const userStr = localStorage.getItem('user');
      const token = userStr ? JSON.parse(userStr).token : '';
      
      await axios.post(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/auth/create-user`, {
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setCreateMsg('User created successfully!');
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      if (activeTab === 'users') {
        fetchUsers();
      }
    } catch (error) {
      setCreateMsg(error.response?.data?.message || 'Failed to create user');
    }
    setIsCreating(false);
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    setIsCreating(true);
    setCreateMsg('');

    try {
      await axios.put(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/auth/users/${editingUser._id}`, {
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword || undefined // Only send if changed
      }, {
        headers: getHeaders()
      });
      
      setCreateMsg('User updated successfully!');
      setTimeout(() => setIsEditModalOpen(false), 1500);
      fetchUsers();
    } catch (error) {
      setCreateMsg(error.response?.data?.message || 'Failed to update user');
    }
    setIsCreating(false);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setNewUserName(u.name);
    setNewUserEmail(u.email);
    setNewUserPassword(''); // Hide current password
    setCreateMsg('');
    setIsEditModalOpen(true);
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return;
    try {
      await axios.delete(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/auth/users/${id}`, {
        headers: getHeaders()
      });
      fetchUsers();
    } catch (err) {
      alert("Failed to delete user");
    }
  };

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
        role="admin"
      />

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 overflow-auto w-full relative">

        <div className="max-w-7xl mx-auto pt-4 md:pt-4">
          {/* Header */}
          <header className="flex justify-between items-center mb-8 gap-4 px-4 sticky top-0 bg-[#fbf9f4]/80 backdrop-blur-md z-[80] py-4 md:static md:bg-transparent">
            <div className="flex items-center gap-4">
              {activeTab === 'dashboard' ? (
                <button 
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
                  className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 flex items-center justify-center transition-all active:scale-95 shadow-sm"
                >
                  <Menu size={20} />
                </button>
              ) : (
                <button 
                  onClick={() => setActiveTab('dashboard')} 
                  className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 flex items-center justify-center transition-all active:scale-95 shadow-sm"
                  title="Back to Dashboard"
                >
                  <ArrowLeft size={20} />
                </button>
              )}

              <div className="flex flex-col">
                <h1 className="text-xl md:text-3xl font-bold text-[#1a2035] mb-0.5 capitalize leading-tight">
                  {activeTab === 'users' ? 'User Management' : activeTab === 'leads' ? 'Leads Management' : activeTab === 'sitevisits' ? 'Site Visit Schedule' : 'Dashboard'}
                </h1>
                <p className="text-gray-400 text-[10px] md:text-sm font-bold tracking-widest uppercase">Welcome, {user?.name?.split(' ')[0] || 'Admin'}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Date Range Picker - Show on main dashboard OR when viewing a specific user */}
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
                    className={`p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 shadow-sm relative transition-all active:scale-95 ${showNotifications ? 'ring-2 ring-indigo-500 border-indigo-200' : ''}`}
                  >
                    <Bell size={20} />
                    {notifications.length > 0 && (
                      <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white animate-pulse"></span>
                    )}
                  </button>
                  
                  {showNotifications && (
                    <div className="absolute right-0 md:right-[-10px] mt-3 w-[calc(100vw-2rem)] sm:w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 z-[110] animate-in fade-in slide-in-from-top-2 origin-top-right">
                      <div className="absolute top-[-6px] right-[13px] w-3 h-3 bg-white border-t border-l border-gray-100 rotate-45 hidden md:block"></div>
                      <div className="flex justify-between items-center mb-4 relative">
                        <h3 className="font-bold text-gray-800">Notifications</h3>
                        <span className="text-[10px] font-bold text-gray-400 bg-gray-50 px-2 py-1 rounded-full">{notifications.length} Active</span>
                      </div>
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1 custom-scrollbar relative">
                        {notifications.length === 0 ? (
                          <div className="py-8 text-center text-gray-400">
                            <Bell size={24} className="mx-auto text-gray-200 mb-2" />
                            <p className="text-xs">No active reminders</p>
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <div key={n._id} className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 group relative">
                              <div className="flex justify-between items-start pr-6">
                                <div>
                                  <p className="text-xs text-blue-900 font-bold leading-relaxed">{n.name}</p>
                                  <div className="flex items-center gap-2 mt-1 text-[10px] text-blue-400">
                                    <span className="font-medium">{n.date}</span>
                                    <span className="opacity-40">•</span>
                                    <span className="font-medium">{n.time}</span>
                                  </div>
                                </div>
                                <button 
                                  onClick={() => deleteNotification(n._id)}
                                  className="absolute top-2 right-2 p-1.5 text-blue-300 hover:text-red-500 hover:bg-white rounded-lg transition-all opacity-0 group-hover:opacity-100 shadow-sm"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
          </header>

            {activeTab === 'users' && (
              <button 
                onClick={() => {
                  setNewUserName('');
                  setNewUserEmail('');
                  setNewUserPassword('');
                  setCreateMsg('');
                  setIsUserModalOpen(true);
                }}
                className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md transition-all active:scale-95"
              >
                <Plus size={18} />
                Add User
              </button>
            )}
            
          {/* User Create Modal */}
          {isUserModalOpen && (
            <div className="fixed inset-0 bg-[#00000088] z-[60] flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
                <div className="flex justify-between items-center mb-5">
                  <h2 className="text-xl font-bold text-gray-800">Create New User</h2>
                  <button onClick={() => setIsUserModalOpen(false)} className="text-gray-400 hover:text-gray-600 font-bold"><X size={20}/></button>
                </div>
                
                <form onSubmit={handleCreateUser} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Name</label>
                    <input type="text" value={newUserName} onChange={e => setNewUserName(e.target.value)} required className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" placeholder="User's Full Name" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Email</label>
                    <input type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} required className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" placeholder="user@company.com" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Password</label>
                    <input type="text" value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} required className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" placeholder="Secure Password" />
                  </div>
                  <button type="submit" disabled={isCreating} className="w-full mt-4 bg-orange-600 hover:bg-orange-700 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-70">
                    {isCreating ? 'Creating...' : 'Create User'}
                  </button>
                </form>

                {createMsg && (
                  <div className={`mt-4 p-3 rounded-lg text-sm text-center ${createMsg.includes('success') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                    {createMsg}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* User Edit Modal */}
          {isEditModalOpen && (
            <div className="fixed inset-0 bg-[#00000088] z-[60] flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
                <div className="flex justify-between items-center mb-5">
                  <h2 className="text-xl font-bold text-gray-800">Edit User</h2>
                  <button onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-gray-600 font-bold"><X size={20}/></button>
                </div>
                
                <form onSubmit={handleUpdateUser} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Name</label>
                    <input type="text" value={newUserName} onChange={e => setNewUserName(e.target.value)} required className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Email</label>
                    <input type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} required className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600 block mb-1">Change Password <span className="text-xs font-normal text-gray-400">(Leave blank to keep current)</span></label>
                    <input type="text" value={newUserPassword} onChange={e => setNewUserPassword(e.target.value)} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none" placeholder="New Password" />
                  </div>
                  <button type="submit" disabled={isCreating} className="w-full mt-4 bg-orange-600 hover:bg-orange-700 text-white font-medium py-2.5 rounded-lg transition-colors disabled:opacity-70">
                    {isCreating ? 'Updating...' : 'Update User'}
                  </button>
                </form>

                {createMsg && (
                  <div className={`mt-4 p-3 rounded-lg text-sm text-center ${createMsg.includes('success') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                    {createMsg}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Conditional Rendering Active Tab */}
          {activeTab === 'users' ? (
             <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
               <div className="overflow-x-auto">
                 <table className="w-full text-left border-collapse">
                   <thead>
                     <tr className="bg-gray-50 text-gray-500 text-sm">
                       <th className="p-4 font-semibold">Name</th>
                       <th className="p-4 font-semibold">Email</th>
                       <th className="p-4 font-semibold">Password <span className="text-xs text-red-400 font-normal">(Sensitive)</span></th>
                       <th className="p-4 font-semibold text-right">Actions</th>
                     </tr>
                   </thead>
                   <tbody>
                     {dbUsers.map((u, i) => (
                       <tr key={i} className="border-t border-gray-100 hover:bg-gray-50/50">
                         <td className="p-4 text-sm font-medium text-gray-800">{u.name}</td>
                         <td className="p-4 text-sm text-gray-500">{u.email}</td>
                         <td className="p-4 text-sm text-gray-800 font-mono bg-orange-50/30">{u.plainPassword || 'Hidden'}</td>
                         <td className="p-4 text-right flex justify-end gap-2">
                           <button onClick={() => openEditModal(u)} className="text-gray-400 hover:text-indigo-600 p-1"><Edit size={16} /></button>
                           <button onClick={() => handleDeleteUser(u._id)} className="text-gray-400 hover:text-red-600 p-1"><Trash2 size={16} /></button>
                         </td>
                       </tr>
                     ))}
                     {dbUsers.length === 0 && (
                        <tr><td colSpan="4" className="text-center p-8 text-gray-400">No users found. Create one.</td></tr>
                     )}
                   </tbody>
                 </table>
               </div>
             </div>
          ) : activeTab === 'dashboard' ? (
             selectedViewUser ? (
               /* VIEWING SPECIFIC USER CONTENT (Admin Mode) */
               <div className="space-y-6">
                 <div className="flex items-center gap-2 mb-6">
                   <button 
                     onClick={() => setSelectedViewUser(null)}
                     className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                   >
                     <ArrowLeft size={20} />
                   </button>
                   <h2 className="text-xl font-bold text-gray-800">Viewing: {selectedViewUser.name}'s Dashboard</h2>
                 </div>
                 
                 {/* Stats for the individual user */}
                 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                   {[
                     { title: 'Total leads', value: filteredLeads.filter(l => l.assignedTo === selectedViewUser?._id).length, sub: 'Assigned to user', subColor: 'text-green-600' },
                     { title: 'Follow-ups', value: filteredLeads.filter(l => l.assignedTo === selectedViewUser?._id && l.followUpDate).length, sub: 'Pending action', subColor: 'text-orange-500' },
                     { title: 'Site visits', value: filteredLeads.filter(l => l.assignedTo === selectedViewUser?._id && l.status === 'Site visit scheduled').length, sub: 'Closed deals soon', subColor: 'text-green-600' },
                     { title: 'Performance', value: '88%', sub: 'Avg response time', subColor: 'text-blue-500' }
                   ].map((m, i) => (
                     <div key={i} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                       <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-4">{m.title}</p>
                       <p className="text-3xl font-black text-gray-800 mb-1">{m.value}</p>
                       <p className={`text-[10px] font-bold ${m.subColor} uppercase tracking-tight`}>{m.sub}</p>
                     </div>
                   ))}
                 </div>

                  {/* User's Mini Kanban or Table */}
                  <LeadsTable 
                    forcedUserId={selectedViewUser?._id}
                    startDate={startDate}
                    endDate={endDate}
                    hideImport={true}
                  />
               </div>
             ) : (
               /* ADMIN LANDING: USER CARDS VIEW */
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                 {dbUsers.map(user => (
                   <div 
                     key={user._id} 
                     onClick={() => setSelectedViewUser(user)}
                     className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group"
                   >
                     <div className="flex items-start justify-between mb-6">
                       <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold text-xl shadow-inner group-hover:bg-orange-500 group-hover:text-white transition-colors">
                            {user.name.charAt(0)}
                          </div>
                          <div>
                            <h3 className="font-bold text-gray-800 text-lg">{user.name}</h3>
                            <p className="text-xs text-gray-500 font-medium truncate max-w-[150px]">{user.email}</p>
                          </div>
                       </div>
                       <div className="px-2.5 py-1 bg-green-50 text-green-700 rounded-lg text-[10px] font-bold uppercase tracking-wider">Online</div>
                     </div>
                     
                     <div className="grid grid-cols-2 gap-4 pt-6 border-t border-gray-50">
                        <div>
                          <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">Total Leads</p>
                          <p className="text-lg font-bold text-gray-800">{filteredLeads.filter(l => l.assignedTo === user._id).length}</p>
                        </div>
                        <div>
                           <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">Site Visits</p>
                           <p className="text-lg font-bold text-gray-800">{filteredLeads.filter(l => l.assignedTo === user._id && l.status === 'Site visit scheduled').length}</p>
                        </div>
                     </div>
                     
                     <button className="w-full mt-6 py-2.5 bg-gray-50 group-hover:bg-orange-500 group-hover:text-white text-gray-600 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2">
                       View Individual Dashboard <Plus size={14} className="opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
                     </button>
                   </div>
                 ))}
                 {dbUsers.length === 0 && (
                   <div className="col-span-full py-20 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-3xl">
                     <Users size={48} className="mx-auto mb-4 opacity-20" />
                     <p className="text-lg font-semibold">No users managed yet</p>
                     <p className="text-sm">Create users in "User Management" to see them here.</p>
                   </div>
                 )}
               </div>
             )
          ) : activeTab === 'create' ? (
            <CreateLead onComplete={() => { fetchLeads(); }} />
          ) : activeTab === 'sitevisits' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredLeads.filter(l => l.visitDate || l.status === 'Site visit scheduled').map(lead => {
                const dataValues = Object.values(lead.data || {});
                const allData = lead.data || {};
                const name = allData.full_name || allData.Full_Name || allData.Name || allData['Lead Name'] || allData.Customer || dataValues[0] || 'Guest Lead';
                const phone = allData.phone || allData.Phone || allData.mobile || allData.Mobile || allData.Contact || allData.Ph || dataValues.find(v => String(v).match(/^\+?[0-9\s-]{10,}$/)) || '';
                return (
                  <div
                    key={lead._id}
                    onClick={() => setSiteVisitLead(lead)}
                    className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm hover:shadow-lg transition-all group cursor-pointer"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center shadow-inner group-hover:bg-orange-600 group-hover:text-white transition-all">
                          <Calendar size={22} />
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{name}</h3>
                          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{lead.visitDate ? format(parseISO(lead.visitDate), 'PPP p') : 'N/A'}</p>
                        </div>
                      </div>
                      {phone && (
                        <a href={`tel:${phone}`} onClick={e => e.stopPropagation()} className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl hover:bg-indigo-600 hover:text-white transition-all">
                          <Phone size={18} />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-indigo-500 font-bold mt-1">Click to view all details →</p>
                  </div>
                );
              })}
              {filteredLeads.filter(l => l.visitDate || l.status === 'Site visit scheduled').length === 0 && (
                <p className="col-span-full py-20 text-center text-gray-400 bg-white rounded-3xl border-2 border-dashed border-gray-100 font-medium">
                  No site visits scheduled for this period.
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Quick Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                {[
                  { title: 'Total leads', value: filteredLeads.length, sub: `+${filteredLeads.filter(l => new Date(l.createdAt) > new Date(Date.now() - 7*24*60*60*1000)).length} this week`, subColor: 'text-green-600' },
                  { title: 'Follow-ups due', value: filteredLeads.filter(l => l.followUpDate && new Date(l.followUpDate) <= new Date()).length, sub: `${filteredLeads.filter(l => l.followUpDate && new Date(l.followUpDate) < new Date()).length} overdue`, subColor: 'text-red-500' },
                  { title: 'Site visits booked', value: filteredLeads.filter(l => l.visitDate).length, sub: 'This week', subColor: 'text-green-600' },
                  { title: 'Pipeline value', value: '₹' + (filteredLeads.length * 0.3).toFixed(1) + 'Cr', sub: 'Estimated', subColor: 'text-green-600' }
                ].map((metric, idx) => (
                  <div key={idx} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between h-32 hover:shadow-md transition-shadow">
                    <h3 className="text-gray-500 text-sm font-medium">{metric.title}</h3>
                    <div>
                      <p className="text-3xl font-bold text-[#1a2035] mb-1">{metric.value}</p>
                      <p className={`text-xs font-bold ${metric.subColor}`}>{metric.sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Lead Pipeline */}
              <div className="mb-8">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">LEAD PIPELINE</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 overflow-x-auto pb-4">
                  
                  {[
                    { label: 'New inquiry', status: 'New lead', color: 'bg-blue-50 text-blue-800' },
                    { label: 'Site visit', status: 'Site visit scheduled', color: 'bg-indigo-50 text-indigo-800' },
                    { label: 'Quotation', status: 'Interested', color: 'bg-amber-50 text-amber-800' },
                    { label: 'Negotiation', status: 'Negotiation', color: 'bg-red-50 text-red-800' },
                    { label: 'Booked', status: 'Closed', color: 'bg-emerald-50 text-emerald-800' }
                  ].map((col) => (
                    <div key={col.status} className="min-w-[200px]">
                      <div className={`${col.color} text-xs font-bold py-2 px-3 rounded-lg text-center mb-3`}>{col.label} - {filteredLeads.filter(l => l.status === col.status).length}</div>
                      {filteredLeads.filter(l => l.status === col.status).map(lead => {
                          const dataValues = Object.values(lead.data || {});
                          const allData = lead.data || {};
                          
                          // Expanded Intelligent Search for Name and Phone
                          const name = allData.full_name || allData.Full_Name || allData.Name || allData['Lead Name'] || allData.Customer || dataValues[0] || 'Guest';
                          const phone = allData.phone || allData.Phone || allData.mobile || allData.Mobile || allData.Contact || allData.Ph || dataValues.find(v => String(v).match(/^\+?[0-9\s-]{10,}$/)) || '';
                          const requirement = allData.requirement || allData.Requirement || allData.Notes || allData.Comment || dataValues[1] || 'No Requirement Details';

                          return (
                            <KanbanCard 
                               key={lead._id}
                               name={name} 
                               phone={phone}
                               requirement={requirement}
                               tag1={lead.status} 
                               tag1Color="bg-indigo-50 text-indigo-700 border border-indigo-100"
                            />
                          );
                       })}
                      {filteredLeads.filter(l => l.status === col.status).length === 0 && (
                        <p className="text-[10px] text-gray-400 text-center py-4 italic">Empty stage</p>
                      )}
                    </div>
                  ))}

                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Follow-ups Today */}
                <div className="lg:col-span-2">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">FOLLOW-UPS TODAY</h3>
                  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    {filteredLeads.filter(l => l.followUpDate).slice(0, 5).map(l => (
                       <FollowUpItem 
                          key={l._id}
                          initials={l.data?.Name?.charAt(0) || 'L'} 
                          name={l.data?.Name || l.data?.['Lead Name'] || 'Guest'} 
                          desc={l.data?.Requirement?.slice(0, 30) || 'Scheduled Call'} 
                          status={new Date(l.followUpDate) < new Date() ? "Overdue" : "Scheduled"} 
                          initColor="bg-blue-100 text-blue-600" 
                          statusColor={new Date(l.followUpDate) < new Date() ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}
                        />
                    ))}
                    {filteredLeads.filter(l => l.followUpDate).length === 0 && (
                       <p className="text-center py-10 text-gray-400">No follow-ups for today.</p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

        </div>
      </main>

      {/* â”€â”€ Site Visit Full-Detail Modal â”€â”€ */}
      {siteVisitLead && (
        <div className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSiteVisitLead(null)}>
          <div className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {(() => { const d = siteVisitLead.data || {}; const v = Object.values(d); return d.full_name || d.Full_Name || d.Name || d['Lead Name'] || d.Customer || v[0] || 'Lead Details'; })()}
                </h3>
                <p className="text-xs text-gray-400 uppercase tracking-wider mt-0.5">Site Visit Details</p>
              </div>
              <button onClick={() => setSiteVisitLead(null)} className="p-2 bg-gray-100 hover:bg-gray-200 rounded-full text-gray-500">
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
                      <p className="text-sm text-gray-800 font-medium break-words">{String(v) || 'â€”'}</p>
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

export default Dashboard;

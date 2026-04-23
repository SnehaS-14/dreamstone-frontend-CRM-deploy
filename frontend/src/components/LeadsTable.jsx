import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { toast } from 'react-toastify';
import { Upload, FilePlus, ChevronDown, CheckSquare, Search, Filter, FileSpreadsheet, ArrowLeft, LayoutGrid, List, X, Plus, Trash2, Type, Phone, MapPin, CheckCircle, GripVertical, Trash } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: "New lead", color: "bg-blue-100 text-blue-800", dotColor: "bg-blue-500", borderColor: "border-blue-200" },
  { value: "Contacted", color: "bg-cyan-100 text-cyan-800", dotColor: "bg-cyan-500", borderColor: "border-cyan-200" },
  { value: "Interested", color: "bg-teal-100 text-teal-800", dotColor: "bg-teal-500", borderColor: "border-teal-200" },
  { value: "Site visit scheduled", color: "bg-green-100 text-green-800", dotColor: "bg-green-500", borderColor: "border-green-200" },
  { value: "Negotiation", color: "bg-yellow-100 text-yellow-800", dotColor: "bg-yellow-500", borderColor: "border-yellow-200" },
  { value: "Closed", color: "bg-orange-100 text-orange-800", dotColor: "bg-orange-500", borderColor: "border-orange-200" },
  { value: "Lost", color: "bg-pink-100 text-pink-800", dotColor: "bg-pink-500", borderColor: "border-pink-200" },
  { value: "No response", color: "bg-gray-100 text-gray-800", dotColor: "bg-gray-500", borderColor: "border-gray-200" }
];


const LeadsTable = ({ forcedUserId, startDate, endDate, hideImport = false }) => {
  const [leads, setLeads] = useState([]);
  const [columns, setColumns] = useState([]);
  const [orderedColumns, setOrderedColumns] = useState([]);
  const [colWidths, setColWidths] = useState({});
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef(null);

  // Structural States
  const [sheets, setSheets] = useState([]);
  const [activeFile, setActiveFile] = useState(null); // null means show Files List
  const [viewMode, setViewMode] = useState('kanban'); // 'table' or 'kanban'
  const [statusFilter, setStatusFilter] = useState("All");
  
  // Modal State
  const [selectedLead, setSelectedLead] = useState(null);

  const getHeaders = () => {
    const userStr = localStorage.getItem('user');
    const token = userStr ? JSON.parse(userStr).token : '';
    return { Authorization: `Bearer ${token}` };
  };

  const fetchLeads = async () => {
    try {
      const url = forcedUserId 
        ? `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads?userId=${forcedUserId}`
        : `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`;

      const res = await axios.get(url, {
        headers: getHeaders()
      });
      setLeads(res.data);
      
      const allKeys = new Set();
      const allSheets = new Set();
      
      // Only include columns found in dynamic data

      res.data.forEach(lead => {
        if (lead.sheetName && lead.sheetName !== "INTERNAL_DYNAMIC_CAPTURE_V1") allSheets.add(lead.sheetName);
        if (lead.data && lead.sheetName !== "INTERNAL_DYNAMIC_CAPTURE_V1") {
          Object.keys(lead.data).forEach(key => {
            if (key && !key.toLowerCase().includes('empty') && !key.toLowerCase().includes('blank')) {
              allKeys.add(key);
            }
          });
        }
      });
      
      const extractedCols = Array.from(allKeys);
      setColumns(extractedCols);
      if (orderedColumns.length === 0 && extractedCols.length > 0) {
        setOrderedColumns(extractedCols);
      }
      setSheets(Array.from(allSheets));
    } catch (err) {
      console.error("Failed to fetch leads", err);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, [forcedUserId]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        
        let payload = [];
        wb.SheetNames.forEach(sheetName => {
          const ws = wb.Sheets[sheetName];
          const data = XLSX.utils.sheet_to_json(ws);
          data.forEach(row => {
             // Prefix sheet with filename if needed, here we just use sheetName
             payload.push({ sheetName: `${file.name} - ${sheetName}`, data: row });
          });
        });

        if (payload.length > 0) {
          await axios.post(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/import`, payload, {
            headers: getHeaders()
          });
          fetchLeads();
        }
      } catch (err) {
        console.error("Error importing file", err);
        alert("Failed to import leads. Ensure file format is valid excel/csv.");
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleDeleteSheet = async (sheetName) => {
    if (!window.confirm(`Are you sure you want to delete all leads from "${sheetName}"? This action cannot be undone.`)) return;
    
    try {
      const userStr = localStorage.getItem('user');
      const token = userStr ? JSON.parse(userStr).token : '';
      await axios.delete(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/sheet/${encodeURIComponent(sheetName)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchLeads();
    } catch (err) {
      console.error("Failed to delete sheet", err);
      alert("Failed to delete sheet leads");
    }
  };

  const updateLeadField = async (id, payload) => {
    try {
      setLeads(prev => prev.map(l => l._id === id ? { ...l, ...payload } : l));
      if (selectedLead && selectedLead._id === id) {
        setSelectedLead(prev => ({ ...prev, ...payload }));
      }
      
      await axios.put(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${id}`, payload, {
        headers: getHeaders()
      });
    } catch (err) {
      console.error("Failed to update lead", err);
    }
  };

  const handleAddColumn = () => {
    const colName = window.prompt("Enter new column name:", "Budget");
    if (!colName) return;
    
    if (columns.includes(colName)) {
      alert("Column already exists");
      return;
    }
    
    setColumns(prev => [...prev, colName]);
    setOrderedColumns(prev => [...prev, colName]);
  };

  const handleDeleteColumn = (colName) => {
    if (!window.confirm(`Are you sure you want to hide the "${colName}" column? Data will still be stored in the database.`)) return;
    setOrderedColumns(prev => prev.filter(c => c !== colName));
    setColumns(prev => prev.filter(c => c !== colName));
  };

  const handleCellBlur = async (id, field, value) => {
    try {
      setLeads(prev => prev.map(l => l._id === id ? { ...l, data: { ...l.data, [field]: value } } : l));
      if (selectedLead && selectedLead._id === id) {
        setSelectedLead(prev => ({ ...prev, data: { ...prev.data, [field]: value } }));
      }
      
      await axios.put(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${id}`, {
        data: { [field]: value }
      }, {
        headers: getHeaders()
      });
    } catch (err) {
      console.error("Failed to update lead data", err);
    }
  };

  const handleDocumentUpload = async (e, id) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      await axios.post(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${id}/upload`, formData, {
        headers: { ...getHeaders(), 'Content-Type': 'multipart/form-data' }
      });
      fetchLeads();
      toast.success('Document uploaded successfully!');
    } catch (err) {
      console.error("File upload failed", err);
      toast.error('Failed to upload document.');
    }
  };

  const handleDocumentDelete = async (leadId, documentPath) => {
    if (!window.confirm('Are you sure you want to delete this document?')) return;

    try {
      await axios.delete(
        `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${leadId}/document`,
        { 
          headers: getHeaders(),
          data: { documentPath }
        }
      );
      
      // Update local state
      setLeads(prev => prev.map(l => {
        if (l._id === leadId) {
          return {
            ...l,
            documents: l.documents.filter(doc => doc.path !== documentPath)
          };
        }
        return l;
      }));

      if (selectedLead && selectedLead._id === leadId) {
        setSelectedLead(prev => ({
          ...prev,
          documents: prev.documents.filter(doc => doc.path !== documentPath)
        }));
      }

      toast.success('Document deleted successfully!');
    } catch (err) {
      console.error("File deletion failed", err);
      toast.error('Failed to delete document.');
    }
  };

  // Drag and Drop cols
  const handleDragStart = (e, idx) => e.dataTransfer.setData("colIdx", idx);
  const handleDrop = (e, dropIdx) => {
    const dragIdx = Number(e.dataTransfer.getData("colIdx"));
    const newOrdered = [...orderedColumns];
    const [draggedCol] = newOrdered.splice(dragIdx, 1);
    newOrdered.splice(dropIdx, 0, draggedCol);
    setOrderedColumns(newOrdered);
  };

  const handleMouseDown = (e, col) => {
    const startX = e.clientX;
    const startWidth = colWidths[col] || 150;
    const handleMouseMove = (mmE) => setColWidths(prev => ({ ...prev, [col]: Math.max(80, startWidth + (mmE.clientX - startX)) }));
    const handleMouseUp = () => { document.removeEventListener("mousemove", handleMouseMove); document.removeEventListener("mouseup", handleMouseUp); };
    document.addEventListener("mousemove", handleMouseMove); document.addEventListener("mouseup", handleMouseUp);
  };

  const toLocalDatetime = (isoString) => {
    if (!isoString) return "";
    return format(parseISO(isoString), "yyyy-MM-dd'T'HH:mm");
  };

  const displayedLeads = leads.filter(l => {
    if (l.sheetName === "INTERNAL_DYNAMIC_CAPTURE_V1") return false;
    if (activeFile && l.sheetName !== activeFile) return false;
    if (statusFilter !== "All" && l.status !== statusFilter) return false;
    
    if (startDate && endDate) {
      const leadDate = new Date(l.createdAt);
      return isWithinInterval(leadDate, {
        start: startOfDay(startDate),
        end: endOfDay(endDate)
      });
    }
    
    return true;
  });

  const getStatusCount = (status) => leads.filter(l => {
    if (l.status !== status) return false;
    if (activeFile && l.sheetName !== activeFile) return false;
    
    if (startDate && endDate) {
      const leadDate = new Date(l.createdAt);
      return isWithinInterval(leadDate, {
        start: startOfDay(startDate),
        end: endOfDay(endDate)
      });
    }
    
    return true;
  }).length;

  const getCardTitle = (lead) => {
    if (!lead.data) return "Unnamed Record";
    // Try to guess a good title field (Name, username, etc)
    const titleKey = Object.keys(lead.data).find(k => k.toLowerCase().includes('name')) || Object.keys(lead.data)[0];
    return lead.data[titleKey] || "Unnamed Record";
  };


  // --- VIEW 1: FILES LIST ---
  if (!activeFile) {
    return (
      <div className="flex flex-col gap-6 font-sans w-full max-w-5xl mx-auto">
      {!hideImport && (
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div>
            <h2 className="text-2xl font-bold text-[#1a2035]">Imported Files</h2>
            <p className="text-gray-500 text-sm mt-1">Select a file to view its leads workspace</p>
          </div>
          <div>
            <input type="file" accept=".xlsx, .csv" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
            <button 
              onClick={() => fileInputRef.current.click()}
              disabled={isImporting}
              className="flex items-center gap-2 bg-[#1a2035] hover:bg-[#232a42] text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md transition-all active:scale-95"
            >
              <Upload size={18} />
              {isImporting ? 'Importing...' : 'Import New Leads'}
            </button>
          </div>
        </div>
      )}

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col">
          {sheets.length === 0 ? (
            <div className="p-16 flex flex-col items-center justify-center text-gray-400">
              <FileSpreadsheet size={48} className="mb-4 text-gray-300" />
              <p className="text-lg font-medium text-gray-600">No imported files yet</p>
              <p className="text-sm">Click "Import New Leads" to get started.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {sheets.map((sheet, index) => {
                const sheetLeads = leads.filter(l => l.sheetName === sheet);
                return (
                  <div 
                    key={index}
                    onClick={() => { setActiveFile(sheet); setStatusFilter("All"); }}
                    className="flex items-center justify-between p-4 hover:bg-gray-50 cursor-pointer transition-colors group"
                  >
                    <div className="flex items-center gap-4">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDeleteSheet(sheet); }}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete Sheet"
                      >
                        <Trash2 size={18} />
                      </button>
                      <div className="bg-green-100 text-green-700 p-2.5 rounded-lg group-hover:bg-green-200 transition-colors">
                        <FileSpreadsheet size={24} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-800 text-base">{sheet}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">{sheetLeads.length} leads total</p>
                      </div>
                    </div>
                    <div className="text-sm text-gray-400 group-hover:text-indigo-600 font-medium">
                      Open Workspace &rarr;
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- VIEW 2: LEADS WORKSPACE ---
  return (
    <div className="flex flex-col gap-5 font-sans w-full relative">
      
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-2 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setActiveFile(null)}
            className="p-2 hover:bg-gray-200 bg-gray-100 rounded-full text-gray-600 transition-colors"
            title="Back to Files"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="text-xl font-bold text-[#1a2035]">{activeFile}</h2>
            <p className="text-xs text-gray-500">Leads Workspace & Filters</p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
          <button 
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold transition-all ${viewMode === 'table' ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}
          >
            <List size={16} /> Table
          </button>
          <button 
            onClick={() => setViewMode('kanban')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold transition-all ${viewMode === 'kanban' ? 'bg-white shadow-sm text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}
          >
            <LayoutGrid size={16} /> Board
          </button>
        </div>
      </div>

      {/* Styled Summary Filter Cards (from IMG_1776676239240.png) */}
      <div className="flex overflow-x-auto gap-3 pb-2 scrollbar-none w-full">
        <div 
          onClick={() => setStatusFilter("All")}
          className={`shrink-0 cursor-pointer py-3 px-4 rounded-xl border flex justify-between gap-6 items-center min-w-[160px] transition-all bg-white hover:shadow-sm
            ${statusFilter === "All" ? 'border-indigo-400 ring-1 ring-indigo-400' : 'border-gray-200'}`}
        >
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest leading-none mb-1 text-left">ALL LEADS</span>
            <span className="text-2xl font-black text-gray-800 leading-none text-left">
              {leads.filter(l => {
                if (l.sheetName !== activeFile) return false;
                if (startDate && endDate) {
                  const leadDate = new Date(l.createdAt);
                  return isWithinInterval(leadDate, {
                    start: startOfDay(startDate),
                    end: endOfDay(endDate)
                  });
                }
                return true;
              }).length}
            </span>
          </div>
          <div className="w-2.5 h-2.5 rounded-full bg-gray-300"></div>
        </div>
        
        {STATUS_OPTIONS.map(opt => (
          <div 
            key={opt.value}
            onClick={() => setStatusFilter(opt.value)}
            className={`shrink-0 cursor-pointer py-3 px-4 rounded-xl border flex justify-between gap-6 items-center min-w-[160px] transition-all bg-white hover:shadow-sm
              ${statusFilter === opt.value ? `border-indigo-400 ring-1 ring-indigo-400` : 'border-gray-200'}`}
          >
            <div className="flex flex-col">
               <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest leading-none mb-1 text-left">{opt.value}</span>
               <span className="text-2xl font-black text-gray-800 leading-none text-left">{getStatusCount(opt.value)}</span>
            </div>
            <div className={`w-2.5 h-2.5 rounded-full ${opt.dotColor}`}></div>
          </div>
        ))}
      </div>

      {/* Main View Area */}
      <div className="w-full flex-grow relative min-h-[500px]">
        {viewMode === 'table' ? (
          /* TABLE VIEW */
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col relative w-full h-[600px]">
            <div className="overflow-auto w-full h-full relative">
              <table className="w-full text-left border-collapse min-w-max">
                <thead className="sticky top-0 bg-white z-10 shadow-sm">
                  <tr className="border-b border-gray-200 text-gray-700 text-sm">
                    <th className="p-3 font-semibold w-12 text-center text-gray-400 bg-gray-50/50 sticky left-0 z-20 shadow-sm">
                       <input type="checkbox" className="rounded" />
                    </th>
                    
                    {orderedColumns.map((col, idx) => {
                      const Icon = Type;
                      return (
                        <th 
                          key={idx} draggable onDragStart={(e) => handleDragStart(e, idx)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, idx)}
                          className="p-0 font-semibold bg-gray-50/50 relative group select-none border-r border-gray-100"
                          style={{ width: colWidths[col] || 180, minWidth: colWidths[col] || 180 }}
                        >
                          <div className="px-4 py-4 truncate flex items-center justify-between gap-2 font-semibold text-gray-700">
                             <div className="flex items-center gap-2 truncate">
                               <Icon size={14} className="text-gray-400" />
                               {col}
                             </div>
                             <button 
                               onClick={() => handleDeleteColumn(col)}
                               className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-all"
                               title="Hide Column"
                             >
                               <X size={12} />
                             </button>
                          </div>
                          <div onMouseDown={(e) => handleMouseDown(e, col)} className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize opacity-0 group-hover:opacity-100 bg-indigo-300 z-10" />
                        </th>
                      );
                    })}
                    
                    {/* Add Column Button */}
                    <th className="p-3 bg-gray-50/50 w-32">
                      <button 
                        onClick={handleAddColumn}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-lg hover:bg-indigo-100 transition-all shadow-sm mx-auto"
                      >
                        <Plus size={14} />
                        Add Col
                      </button>
                    </th>

                    <th className="p-3 font-semibold bg-gray-50/50 min-w-[120px] text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {/* INLINE ADD ROW */}
                  <tr className="border-b border-gray-100 bg-blue-50/10">
                     <td className="p-3 text-center sticky left-0 z-10 bg-white shadow-sm">
                        <Plus size={16} className="text-gray-300 mx-auto" />
                     </td>
                     {orderedColumns.map((col, cIdx) => (
                        <td key={cIdx} className="p-0 border-r border-gray-50/50">
                           <input 
                              placeholder={`Enter ${col}...`}
                              className="w-full h-full px-4 py-4 text-sm bg-transparent outline-none focus:bg-white transition-colors"
                              onKeyDown={async (e) => {
                                 if (e.key === 'Enter' && e.target.value.trim()) {
                                    const value = e.target.value;
                                    e.target.value = '';
                                    await axios.post(`${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`, {
                                       sheetName: activeFile || 'Manual Entry',
                                       data: { [col]: value }
                                    }, { headers: getHeaders() });
                                    fetchLeads();
                                 }
                              }}
                           />
                        </td>
                     ))}
                     <td className="p-0 bg-blue-50/5 text-center border-r border-gray-50/50"></td>
                     <td className="p-3 text-center text-xs text-gray-400 italic">Press Enter to create</td>
                  </tr>
                  {displayedLeads.map((lead, idx) => (
                    <tr key={lead._id} className="border-b border-gray-100 hover:bg-indigo-50/30 group transition-colors">
                      <td className="p-3 text-xs font-medium text-gray-400 text-center bg-white group-hover:bg-indigo-50/30 sticky left-0 z-10 shadow-[1px_0_0_0_#f3f4f6]">
                        {idx + 1}
                      </td>
                      
                      {orderedColumns.map((col, colIdx) => (
                        <td key={colIdx} className="p-0 border-r border-gray-50/50">
                          <input 
                            type="text"
                            className="w-full h-full px-4 py-4 text-sm bg-transparent outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-indigo-500"
                            defaultValue={lead.data?.[col] !== undefined ? lead.data[col] : ''}
                            onBlur={(e) => { if (e.target.value !== String(lead.data?.[col] || '')) handleCellBlur(lead._id, col, e.target.value); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                          />
                        </td>
                      ))}

                      {/* Spacer for Add Col */}
                      <td className="p-0 bg-white group-hover:bg-indigo-50/30 border-r border-gray-50/50"></td>

                      {/* Status */}
                      <td className="p-3 border-r border-gray-50/50">
                        <div className="relative">
                          <select
                            value={lead.status}
                            onChange={(e) => updateLeadField(lead._id, { status: e.target.value })}
                            className={`appearance-none w-full bg-white border border-gray-200 py-1.5 pl-3 pr-8 rounded-full text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm text-gray-700
                              ${STATUS_OPTIONS.find(o => o.value === lead.status)?.color.split(' ')[1]}`}
                          >
                            {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.value}</option>)}
                          </select>
                          <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                        </div>
                      </td>

                      {/* Docs */}
                      <td className="p-3 text-center border-r border-gray-50/50">
                        {lead.documents && lead.documents.length > 0 ? (
                           <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded-md font-bold">{lead.documents.length} Files</span>
                        ) : <span className="text-xs text-gray-400">-</span>}
                      </td>

                      {/* Details Action */}
                      <td className="p-3 text-center">
                         <button 
                           onClick={() => setSelectedLead(lead)}
                           className="text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm w-full"
                         >
                           View Details
                         </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* KANBAN BOARD VIEW (from IMG_1776676239294.png) */
          <div className="flex gap-4 overflow-x-auto h-[650px] items-start scrollbar-hide pb-4">
            {STATUS_OPTIONS.map(statusObj => {
              // Hide columns if they don't match the active filter (unless All is selected)
              if (statusFilter !== "All" && statusFilter !== statusObj.value) return null;
              
              const colLeads = displayedLeads.filter(l => l.status === statusObj.value);
              
              return (
                <div key={statusObj.value} className="flex-shrink-0 w-[280px] flex flex-col max-h-full border-r border-gray-100 pr-4">
                  
                  {/* Column Header */}
                  <div className="flex items-center gap-2 mb-4">
                    <span className={`px-2.5 py-1 rounded-[6px] text-xs font-bold ${statusObj.color.split(' ')[0]} text-gray-800 border ${statusObj.borderColor}`}>
                      {statusObj.value}
                    </span>
                    <span className="text-xs font-medium text-gray-400">{colLeads.length}</span>
                  </div>

                  {/* Cards container */}
                  <div className="flex flex-col gap-3 overflow-y-auto pr-1">
                    {colLeads.length === 0 ? (
                      <div className="text-[11px] text-gray-300 font-medium py-2 px-1 text-center">No records</div>
                    ) : (
                      colLeads.map(lead => (
                        <div 
                          key={lead._id} 
                          onClick={() => setSelectedLead(lead)}
                          className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-sm hover:shadow-md cursor-pointer transition-shadow"
                        >
                          <h4 className="font-bold text-gray-800 text-sm mb-2">{getCardTitle(lead)}</h4>
                          
                          {/* Show a couple of dynamic keys as preview */}
                          <div className="flex flex-col gap-1">
                            {orderedColumns.slice(0, 2).map(col => lead.data?.[col] && (
                              <div key={col} className="text-[11px] flex flex-col">
                                <span className="text-gray-400 font-medium capitalize truncate">{col.replace(/_/g, ' ')}</span>
                                <span className="text-gray-700 truncate">{lead.data[col]}</span>
                              </div>
                            ))}
                          </div>
                          
                          {(lead.followUpDate || lead.visitDate) && (
                            <div className="mt-3 pt-2 border-t border-gray-100 flex gap-2">
                               {lead.followUpDate && <span className="bg-blue-50 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-bold">Followup</span>}
                               {lead.visitDate && <span className="bg-green-50 text-green-700 text-[10px] px-1.5 py-0.5 rounded font-bold">Visit</span>}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* LEAD DETAILS MODAL */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 bg-[#0f172a]/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div>
                 <h3 className="text-xl font-bold text-gray-900">{getCardTitle(selectedLead)}</h3>
                 <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mt-1">Lead Details & Followups</p>
              </div>
              <button onClick={() => setSelectedLead(null)} className="p-2 bg-gray-50 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex flex-col gap-6 bg-gray-50/50">
              
              {/* Status Select inside Modal */}
              <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Lead Status</label>
                <select
                  value={selectedLead.status}
                  onChange={(e) => updateLeadField(selectedLead._id, { status: e.target.value })}
                  className={`w-full bg-gray-50 border border-gray-200 py-2.5 px-3 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer
                    ${STATUS_OPTIONS.find(o => o.value === selectedLead.status)?.borderColor}`}
                >
                  {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.value}</option>)}
                </select>
              </div>

              {/* Advanced Dates */}
              <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                   <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Follow-up Date</label>
                   <input 
                      type="datetime-local" 
                      value={toLocalDatetime(selectedLead.followUpDate)}
                      onChange={(e) => updateLeadField(selectedLead._id, { followUpDate: e.target.value ? new Date(e.target.value).toISOString() : null })}
                      className="w-full bg-gray-50 border border-gray-200 py-2 px-3 rounded-lg text-sm focus:border-indigo-500 outline-none"
                    />
                 </div>
                 <div>
                   <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Visit Date</label>
                   <input 
                      type="datetime-local" 
                      value={toLocalDatetime(selectedLead.visitDate)}
                      onChange={(e) => updateLeadField(selectedLead._id, { visitDate: e.target.value ? new Date(e.target.value).toISOString() : null })}
                      className="w-full bg-gray-50 border border-gray-200 py-2 px-3 rounded-lg text-sm focus:border-indigo-500 outline-none"
                    />
                 </div>
                 
                 <div className="col-span-1 md:col-span-2 mt-2 pt-4 border-t border-gray-100">
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-gray-700 mb-3">
                      <input 
                        type="checkbox" 
                        checked={selectedLead.reminderSet || false} 
                        onChange={(e) => updateLeadField(selectedLead._id, { reminderSet: e.target.checked })}
                        className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500"
                      />
                      Set Active Reminder Notification
                    </label>
                    {selectedLead.reminderSet && (
                      <input 
                        type="datetime-local" 
                        value={toLocalDatetime(selectedLead.reminderDate)}
                        onChange={(e) => updateLeadField(selectedLead._id, { reminderDate: e.target.value ? new Date(e.target.value).toISOString() : null })}
                        className="w-full bg-orange-50 border border-orange-200 py-2.5 px-3 rounded-lg text-sm font-bold text-orange-800 outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                      />
                    )}
                 </div>
              </div>

              {/* Dynamic Excel Data Map */}
              <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                 <h4 className="text-xs font-bold text-gray-500 uppercase mb-4">Record Data Fields</h4>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                   {orderedColumns.map((col) => (
                     <div key={col}>
                        <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1 truncate capitalize">{col.replace(/_/g, ' ')}</label>
                        <input 
                          type="text"
                          className="w-full bg-transparent border-b border-gray-200 py-1.5 text-sm text-gray-800 outline-none focus:border-indigo-500 transition-colors"
                          defaultValue={selectedLead.data?.[col] || ''}
                          onBlur={(e) => { if (e.target.value !== String(selectedLead.data?.[col] || '')) handleCellBlur(selectedLead._id, col, e.target.value); }}
                        />
                     </div>
                   ))}
                 </div>
              </div>

              {/* Documents */}
              <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm mb-4">
                 <h4 className="text-xs font-bold text-gray-500 uppercase mb-4 flex justify-between items-center">
                   Attached Documents
                   <label className="cursor-pointer text-indigo-600 hover:text-indigo-800 flex items-center gap-1 normal-case text-xs">
                     <FilePlus size={14}/> Upload New
                     <input type="file" className="hidden" onChange={(e) => handleDocumentUpload(e, selectedLead._id)} />
                   </label>
                 </h4>
                 
                 <div className="flex flex-col gap-2">
                   {selectedLead.documents?.length > 0 ? selectedLead.documents.map((doc, i) => (
                     <div key={i} className="flex items-center gap-2 group/doc">
                       <a 
                         href={`${import.meta.env.VITE_API_BASE || 'http://localhost:5000'}/${doc.path}`} 
                         target="_blank" 
                         rel="noreferrer"
                         className="flex-1 text-sm font-medium text-gray-700 bg-gray-50 hover:bg-indigo-50 hover:text-indigo-700 p-3 rounded-lg border border-gray-200 transition-colors truncate"
                       >
                         {doc.name}
                       </a>
                       <button
                         onClick={() => handleDocumentDelete(selectedLead._id, doc.path)}
                         className="p-2.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-100 transition-all opacity-0 group-hover/doc:opacity-100"
                         title="Delete Document"
                       >
                         <Trash2 size={16} />
                       </button>
                     </div>
                   )) : (
                     <div className="text-sm text-gray-400 p-4 text-center border border-dashed border-gray-200 rounded-lg">No documents attached to this lead.</div>
                   )}
                 </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default LeadsTable;

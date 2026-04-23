import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
  Plus, Trash2, X, Columns, Check, AlertCircle, RefreshCcw,
  Layout, GripVertical, Loader2, Calendar, ChevronLeft, ChevronRight,
  Maximize2
} from 'lucide-react';

const PERSISTENT_SHEET_NAME = 'INTERNAL_DYNAMIC_CAPTURE_V1';

const STATUS_OPTIONS = [
  "New lead", "Contacted", "Interested", "Site visit scheduled",
  "Negotiation", "Closed", "Lost", "No response"
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const CreateLead = ({ onComplete }) => {
  const [columns, setColumns] = useState(['Client Name', 'Phone Number', 'Requirement', 'Source']);
  const [rows, setRows] = useState([
    { id: 'initial', status: 'New lead', data: { 'Client Name': '', 'Phone Number': '', 'Requirement': '', 'Source': '' } }
  ]);

  // Resizable Columns State
  const [colWidths, setColWidths] = useState({});
  const resizingCol = useRef(null);
  const startX = useRef(0);
  const startWidth = useRef(0);

  // Month/Year View State
  const [viewDate, setViewDate] = useState(new Date()); // Default to current month/year
  const [showMonthlyFields, setShowMonthlyFields] = useState(false);
  const [showMonthYearPicker, setShowMonthYearPicker] = useState(false);

  // UI States
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  // Drag state refs (columns & rows)
  const dragColIdx   = useRef(null);
  const dragRowIdx   = useRef(null);
  const dragOverRowIdx = useRef(null);

  // ---------- Auth ----------
  const getHeaders = () => {
    const userStr = localStorage.getItem('user');
    const token = userStr ? JSON.parse(userStr).token : '';
    return { Authorization: `Bearer ${token}` };
  };

  // ---------- Fetch existing data ----------
  useEffect(() => {
    const fetchExisting = async () => {
      try {
        const res = await axios.get(
          `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`,
          { headers: getHeaders() }
        );
        const existingLeads = res.data.filter(l => l.sheetName === PERSISTENT_SHEET_NAME);
        if (existingLeads.length > 0) {
          const allKeys = new Set(['Client Name', 'Phone Number', 'Requirement', 'Source']);
          existingLeads.forEach(l => Object.keys(l.data || {}).forEach(k => allKeys.add(k)));
          setColumns(Array.from(allKeys));
          setRows(existingLeads.map(l => ({ 
            _id: l._id, 
            id: l._id, 
            status: l.status || 'New lead',
            data: l.data 
          })));
        }
      } catch (err) {
        console.error('Failed to load existing data', err);
      }
    };
    fetchExisting();
  }, []);

  // ---------- Show saved feedback ----------
  const flashSaved = () => {
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(''), 2000);
  };

  // ---------- Auto-save single row on blur ----------
  const autoSaveRow = async (row) => {
    const isEmpty = Object.values(row.data).every(v => !v || String(v).trim() === '');
    if (isEmpty) return;

    setSaving(true);
    try {
      const payload = { sheetName: PERSISTENT_SHEET_NAME, data: row.data, status: row.status };
      if (row._id) {
        await axios.put(
          `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${row._id}`,
          payload,
          { headers: getHeaders() }
        );
      } else {
        const res = await axios.post(
          `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads`,
          payload,
          { headers: getHeaders() }
        );
        const newId = res.data.lead._id;
        setRows(prev => prev.map(r => r.id === row.id ? { ...r, _id: newId, id: newId } : r));
      }
      flashSaved();
      if (onComplete) onComplete();
    } catch (err) {
      console.error('Auto-save failed', err);
      setMessage({ type: 'error', text: 'Auto-save failed' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } finally {
      setSaving(false);
    }
  };

  // ---------- Cell change ----------
  const handleCellChange = (rowId, col, value) => {
    setRows(prev => prev.map(r =>
      r.id === rowId ? { ...r, data: { ...r.data, [col]: value } } : r
    ));
  };

  // ---------- Cell blur → auto-save ----------
  const handleCellBlur = (row) => {
    autoSaveRow(row);
  };

  // ---------- Resizable Columns ----------
  const onMouseDown = (e, col) => {
    resizingCol.current = col;
    startX.current = e.pageX;
    startWidth.current = colWidths[col] || 150;
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  const onMouseMove = (e) => {
    if (!resizingCol.current) return;
    const diff = e.pageX - startX.current;
    setColWidths(prev => ({
      ...prev,
      [resizingCol.current]: Math.max(50, startWidth.current + diff)
    }));
  };

  const onMouseUp = () => {
    resizingCol.current = null;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  };

  // ---------- Month/Year Navigation ----------
  const changeMonth = (offset) => {
    const newDate = new Date(viewDate);
    newDate.setMonth(newDate.getMonth() + offset);
    setViewDate(newDate);
  };

  const currentMonthName = MONTHS[viewDate.getMonth()];
  const currentYear = viewDate.getFullYear();
  const monthYearKey = `${currentMonthName}_${currentYear}`;

  // Filter columns to show either static ones or monthly ones
  const displayedColumns = showMonthlyFields 
    ? columns.filter(c => c.startsWith(`${monthYearKey}_`))
    : columns.filter(c => !MONTHS.some(m => c.startsWith(`${m}_`)));

  // ---------- Row operations ----------
  const addRow = () => {
    setRows(prev => [
      ...prev,
      { id: Date.now().toString(), status: 'New lead', data: columns.reduce((acc, c) => ({ ...acc, [c]: '' }), {}) }
    ]);
  };

  const deleteRow = async (rowIndex) => {
    const row = rows[rowIndex];
    if (row._id) {
      if (!window.confirm('Delete this record permanently?')) return;
      try {
        await axios.delete(
          `${import.meta.env.VITE_API_BASE || 'http://localhost:5000/api'}/leads/${row._id}`,
          { headers: getHeaders() }
        );
      } catch (err) {
        console.error('Delete failed', err);
      }
    }
    if (rows.length === 1) {
      setRows([{ id: 'initial', data: columns.reduce((acc, c) => ({ ...acc, [c]: '' }), {}) }]);
    } else {
      setRows(prev => prev.filter((_, i) => i !== rowIndex));
    }
  };

  // ---------- Column operations ----------
  const handleAddColumn = (e) => {
    e.preventDefault();
    let name = newColumnName.trim();
    if (!name) return;
    
    // If we are in monthly view, prefix the column name
    if (showMonthlyFields) {
      name = `${monthYearKey}_${name}`;
    }

    if (columns.includes(name)) {
      setMessage({ type: 'error', text: 'Column already exists' });
      setTimeout(() => setMessage({ type: '', text: '' }), 2000);
      return;
    }
    setColumns(prev => [...prev, name]);
    setRows(prev => prev.map(r => ({ ...r, data: { ...r.data, [name]: '' } })));
    setNewColumnName('');
    setIsAddingColumn(false);
    setMessage({ type: 'success', text: `Column "${name}" added` });
    setTimeout(() => setMessage({ type: '', text: '' }), 2000);
  };

  const deleteColumn = (colName) => {
    if (columns.length === 1) return;
    setColumns(prev => prev.filter(c => c !== colName));
    setRows(prev => prev.map(r => {
      const d = { ...r.data };
      delete d[colName];
      return { ...r, data: d };
    }));
  };

  // ---------- Drag columns ----------
  const handleColDragStart = (e, idx) => {
    dragColIdx.current = idx;
    e.dataTransfer.effectAllowed = 'move';
  };
  const handleColDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
  const handleColDrop = (e, dropIdx) => {
    e.preventDefault();
    if (dragColIdx.current === null || dragColIdx.current === dropIdx) return;
    const newCols = [...columns];
    const [dragged] = newCols.splice(dragColIdx.current, 1);
    newCols.splice(dropIdx, 0, dragged);
    setColumns(newCols);
    dragColIdx.current = null;
  };

  // ---------- Drag rows ----------
  const handleRowDragStart = (e, idx) => {
    dragRowIdx.current = idx;
    e.dataTransfer.effectAllowed = 'move';
  };
  const handleRowDragOver = (e, idx) => {
    e.preventDefault();
    dragOverRowIdx.current = idx;
  };
  const handleRowDrop = (e) => {
    e.preventDefault();
    const from = dragRowIdx.current;
    const to   = dragOverRowIdx.current;
    if (from === null || to === null || from === to) return;
    const newRows = [...rows];
    const [dragged] = newRows.splice(from, 1);
    newRows.splice(to, 0, dragged);
    setRows(newRows);
    dragRowIdx.current   = null;
    dragOverRowIdx.current = null;
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
      {/* ── Header ── */}
      <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <div className="bg-orange-100 text-orange-600 p-1.5 rounded-lg">
              <Layout size={18} />
            </div>
            <h2 className="text-xl font-bold text-gray-800">Create Lead</h2>
          </div>
          <p className="text-xs text-gray-400 pl-1">
            Changes save automatically when you leave a field
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Auto-save indicator */}
          {saving && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-indigo-500 animate-pulse">
              <Loader2 size={14} className="animate-spin" /> Saving…
            </span>
          )}
          {savedMsg && !saving && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-green-600 animate-in fade-in">
              <Check size={14} /> Saved
            </span>
          )}

          {/* Message toast */}
          {message.text && (
            <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold animate-in fade-in
              ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {message.type === 'success' ? <Check size={13} /> : <AlertCircle size={13} />}
              {message.text}
            </div>
          )}
        </div>
      </div>

      {/* ── View Controls (Monthly / General) ── */}
      <div className="px-5 py-3 border-b border-gray-100 bg-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowMonthlyFields(false)}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${!showMonthlyFields ? 'bg-orange-100 text-orange-600' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            General Info
          </button>
          <button 
            onClick={() => setShowMonthlyFields(true)}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${showMonthlyFields ? 'bg-orange-100 text-orange-600' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            Monthly Fields
          </button>
        </div>

        {showMonthlyFields && (
          <div className="flex items-center gap-3 bg-gray-50 px-3 py-1.5 rounded-2xl border border-gray-200 relative">
            <button onClick={() => changeMonth(-1)} className="p-1.5 hover:bg-white rounded-lg transition-colors text-gray-500">
              <ChevronLeft size={18} />
            </button>
            <button 
              onClick={() => setShowMonthYearPicker(prev => !prev)}
              className="flex items-center gap-2 px-2 min-w-[140px] justify-center cursor-pointer hover:bg-gray-100 rounded-lg py-1 transition-colors"
            >
              <Calendar size={16} className="text-orange-500" />
              <span className="text-sm font-bold text-gray-700">{currentMonthName} {currentYear}</span>
            </button>
            <button onClick={() => changeMonth(1)} className="p-1.5 hover:bg-white rounded-lg transition-colors text-gray-500">
              <ChevronRight size={18} />
            </button>

            {showMonthYearPicker && (
              <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-white border border-gray-200 rounded-xl shadow-lg p-4 z-30">
                <div className="flex gap-2 mb-3">
                  <select
                    value={viewDate.getMonth()}
                    onChange={(e) => {
                      const newDate = new Date(viewDate);
                      newDate.setMonth(parseInt(e.target.value));
                      setViewDate(newDate);
                    }}
                    className="p-2 border border-gray-300 rounded-lg text-sm"
                  >
                    {MONTHS.map((month, idx) => (
                      <option key={month} value={idx}>{month}</option>
                    ))}
                  </select>
                  <select
                    value={viewDate.getFullYear()}
                    onChange={(e) => {
                      const newDate = new Date(viewDate);
                      newDate.setFullYear(parseInt(e.target.value));
                      setViewDate(newDate);
                    }}
                    className="p-2 border border-gray-300 rounded-lg text-sm"
                  >
                    {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i).map(year => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                </div>
                <button 
                  onClick={() => setShowMonthYearPicker(false)}
                  className="w-full bg-orange-500 text-white py-2 rounded-lg text-sm font-bold hover:bg-orange-600 transition-colors"
                >
                  Select
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Spreadsheet ── */}
      <div className="flex-1 overflow-auto relative custom-scrollbar">
        <table className="w-full border-collapse table-fixed min-w-[1000px]">
          {/* Column headers — draggable & resizable */}
          <thead className="sticky top-0 z-10 bg-gray-50/95 backdrop-blur-sm shadow-sm">
            <tr>
              {/* Drag handle col */}
              <th className="w-10 p-3 text-center text-[10px] font-black text-gray-300 uppercase"></th>
              {/* Row number col */}
              <th className="w-10 p-3 text-center text-[10px] font-black text-gray-400 uppercase">#</th>
              {/* Status col */}
              <th className="w-36 p-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest">Status</th>

              {displayedColumns.map((col, idx) => (
                <th
                  key={idx}
                  draggable
                  onDragStart={(e) => handleColDragStart(e, idx)}
                  onDragOver={handleColDragOver}
                  onDrop={(e) => handleColDrop(e, idx)}
                  style={{ width: colWidths[col] || 150 }}
                  className="group relative p-0 text-left border-r border-gray-100 last:border-r-0 select-none cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center justify-between px-4 py-3 gap-2">
                    <div className="flex items-center gap-1.5">
                      <GripVertical size={12} className="text-gray-300 group-hover:text-gray-400 shrink-0" />
                      <span className="text-xs font-bold text-gray-600 uppercase tracking-wider truncate">
                        {showMonthlyFields ? col.replace(`${monthYearKey}_`, '') : col}
                      </span>
                    </div>
                    <button
                      onClick={() => deleteColumn(col)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-500 transition-all rounded"
                    >
                      <X size={11} />
                    </button>
                  </div>
                  {/* Resizer handle */}
                  <div
                    onMouseDown={(e) => onMouseDown(e, col)}
                    className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-orange-400 active:bg-orange-600 transition-colors z-20"
                  />
                </th>
              ))}

              {/* Delete row col */}
              <th className="w-12 p-3 bg-gray-50/50"></th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-50">
            {rows.map((row, rowIdx) => (
              <tr
                key={row.id}
                draggable
                onDragStart={(e) => handleRowDragStart(e, rowIdx)}
                onDragOver={(e) => handleRowDragOver(e, rowIdx)}
                onDrop={handleRowDrop}
                className="group hover:bg-blue-50/30 transition-colors"
              >
                {/* Row drag handle */}
                <td className="p-3 text-center cursor-grab active:cursor-grabbing">
                  <GripVertical size={15} className="text-gray-200 group-hover:text-gray-400 mx-auto transition-colors" />
                </td>

                {/* Row number */}
                <td className="p-3 text-center text-xs font-bold text-gray-300 group-hover:text-blue-400 transition-colors">
                  {rowIdx + 1}
                </td>

                {/* Status Dropdown */}
                <td className="p-1.5 border-r border-gray-50">
                  <select
                    value={row.status}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setRows(prev => prev.map(r => r.id === row.id ? { ...r, status: newStatus } : r));
                      autoSaveRow({ ...row, status: newStatus });
                    }}
                    className="w-full bg-white border border-gray-100 rounded-lg px-2 py-1.5 text-xs font-bold text-gray-600 outline-none focus:ring-1 focus:ring-orange-400 cursor-pointer"
                  >
                    {STATUS_OPTIONS.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </td>

                {displayedColumns.map((col) => (
                  <td 
                    key={col} 
                    className="p-0 border-r border-gray-50 last:border-r-0"
                    style={{ width: colWidths[col] || 150 }}
                  >
                    <input
                      type="text"
                      className="w-full h-full px-4 py-3.5 bg-transparent outline-none text-sm text-gray-700
                        focus:bg-white focus:ring-1 focus:ring-inset focus:ring-orange-400 transition-all
                        placeholder:text-gray-200"
                      placeholder={showMonthlyFields ? `Value for ${col.replace(`${monthYearKey}_`, '')}…` : `${col}…`}
                      value={row.data[col] || ''}
                      onChange={(e) => handleCellChange(row.id, col, e.target.value)}
                      onBlur={() => handleCellBlur(row)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                    />
                  </td>
                ))}

                {/* Delete row */}
                <td className="p-3 text-center">
                  <button
                    onClick={() => deleteRow(rowIdx)}
                    className="opacity-0 group-hover:opacity-100 p-2 text-gray-300 hover:text-red-500
                      hover:bg-white rounded-lg shadow-sm transition-all"
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Footer Controls ── */}
      <div className="px-5 py-4 bg-gradient-to-t from-gray-50 to-white border-t border-gray-100 flex flex-wrap items-center gap-3">
        {/* Add Row */}
        <button
          onClick={addRow}
          className="flex items-center gap-2 px-5 py-2.5 bg-white border-2 border-dashed border-gray-200
            hover:border-orange-500 hover:text-orange-600 text-gray-500 rounded-xl text-sm font-bold
            transition-all active:scale-95"
        >
          <Plus size={16} />
          Add Row
        </button>

        <div className="h-8 w-px bg-gray-200 hidden sm:block" />

        {/* Add Column */}
        {isAddingColumn ? (
          <form onSubmit={handleAddColumn} className="flex items-center gap-2 animate-in slide-in-from-left-2">
            <input
              autoFocus
              type="text"
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              placeholder="Column name"
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 outline-none w-36"
            />
            <button type="submit" className="p-2 bg-orange-500 text-white rounded-xl hover:bg-orange-600 shadow-sm">
              <Check size={16} />
            </button>
            <button type="button" onClick={() => setIsAddingColumn(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-xl">
              <X size={16} />
            </button>
          </form>
        ) : (
          <button
            onClick={() => setIsAddingColumn(true)}
            className="flex items-center gap-2 text-gray-500 hover:text-gray-800 text-sm font-bold transition-colors"
          >
            <Columns size={16} className="text-orange-500" />
            Add Column
          </button>
        )}
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #f8fafc; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
      `}</style>
    </div>
  );
};

export default CreateLead;

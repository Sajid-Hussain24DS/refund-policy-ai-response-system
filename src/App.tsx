import React, { useEffect, useState, useRef, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, Loader2, ArrowUpDown, RefreshCw, Database, Clock, CalendarDays, User as UserIcon, CheckCircle2, XCircle, CircleDashed, LogOut, LayoutDashboard, FileText, ChevronDown, PieChart as PieChartIcon, Activity, Users, ShieldCheck, ShieldAlert, Shield, MoreHorizontal, Mail, Calendar } from 'lucide-react';
import { cn } from './lib/utils';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './lib/firebase';
import { GoogleGenAI } from '@google/genai';
import { useForm } from 'react-hook-form';
import Markdown from 'react-markdown';
import { ComposedChart, Area, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

// --- Airtable Configuration ---
const PAT_TOKEN = import.meta.env.VITE_AIRTABLE_PAT || '';
const BASE_ID = import.meta.env.VITE_AIRTABLE_BASE_ID || '';
const TABLE_NAME = import.meta.env.VITE_AIRTABLE_TABLE_ID || 'Table 1';
const USERS_TABLE_NAME = import.meta.env.VITE_AIRTABLE_USERS_TABLE_ID || 'Users';

// --- Types ---
interface AirtableRecord {
  id: string;
  fields: {
    SNO?: number;
    Input?: string;
    Status?: 'Pending' | 'Approved' | 'Rejected' | 'Under Review' | 'Done';
    Output?: string;
    Output_TimeStamp?: string;
    Created?: string;
    Modified?: string;
    Created_By?: string;
  };
  createdTime: string;
}

interface AIDecisionResult {
  recommendation: 'Full Refund' | 'Partial Refund' | 'Replacement' | 'Reject Claim' | 'Manual Review Required' | string;
  reasoning: string;
  policyTags: string[];
  confidence: number;
}

// --- API Functions ---
const fetchRecords = async (): Promise<AirtableRecord[]> => {
  const url = `https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE_NAME)}?sort[0][field]=SNO&sort[0][direction]=desc`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${PAT_TOKEN}` }
  });
  if (!response.ok) throw new Error('Failed to fetch records');
  const data = await response.json();
  return data.records;
};

const createRecord = async (fields: Partial<AirtableRecord['fields']>) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE_NAME)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${PAT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ records: [{ fields }] })
  });
  if (!response.ok) throw new Error('Failed to create record');
  return response.json();
};

const updateRecord = async (id: string, fields: Partial<AirtableRecord['fields']>) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE_NAME)}/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${PAT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields })
  });
  if (!response.ok) throw new Error('Failed to update record');
  return response.json();
};

const deleteRecord = async (id: string) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE_NAME)}/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${PAT_TOKEN}` }
  });
  if (!response.ok) throw new Error('Failed to delete record');
  return response.json();
};

export interface AirtableSystemUser {
  id: string;
  fields: {
    FullName: string;
    Email: string;
    Role: string;
    Permissions?: string; // Stored as comma-separated
    Status: string;
    LastActive?: string;
  };
  createdTime: string;
}

const fetchSystemUsers = async (): Promise<AirtableSystemUser[]> => {
  const url = `https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(USERS_TABLE_NAME)}?sort[0][field]=FullName&sort[0][direction]=asc`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${PAT_TOKEN}` }
  });
  if (!response.ok) {
    if (response.status === 404) return []; // Table might not exist yet
    throw new Error('Failed to fetch users');
  }
  const data = await response.json();
  return data.records;
};

const createSystemUser = async (fields: Partial<AirtableSystemUser['fields']>) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(USERS_TABLE_NAME)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${PAT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ records: [{ fields }] })
  });
  if (!response.ok) throw new Error('Failed to create user');
  return response.json();
};

const updateSystemUser = async (id: string, fields: Partial<AirtableSystemUser['fields']>) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(USERS_TABLE_NAME)}/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${PAT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields })
  });
  if (!response.ok) throw new Error('Failed to update user');
  return response.json();
};

const deleteSystemUser = async (id: string) => {
  const response = await fetch(`https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(USERS_TABLE_NAME)}/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${PAT_TOKEN}` }
  });
  if (!response.ok) throw new Error('Failed to delete user');
  return response.json();
};

const formatDate = (isoString?: string) => {
  if (!isoString) return '-';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true
  }).format(new Date(isoString));
};

function AdminPanel() {
  const [records, setRecords] = useState<AirtableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState<Date | null>(null);
  
  // Filtering, Sorting, Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected' | 'Under Review' | 'Done'>('All');
  const [sortField, setSortField] = useState<keyof AirtableRecord['fields']>('SNO');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AirtableRecord | null>(null);
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<string | null>(null);
  const deleteModalRef = useRef<HTMLDialogElement>(null);

  // Form State
  const { register, handleSubmit, reset, getValues, formState: { errors } } = useForm<{
    Input: string;
    Status: 'Pending' | 'Approved' | 'Rejected' | 'Under Review' | 'Done';
    Output: string;
    Output_TimeStamp: string;
    Created_By: string;
  }>();
  
  const [submitting, setSubmitting] = useState(false);
  const modalRef = useRef<HTMLDialogElement>(null);

  const loadData = async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const data = await fetchRecords();
      setRecords(data);
      setLastSync(new Date());
      setError('');
    } catch (err: any) {
      setError(err.message || 'Error loading data');
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
    const interval = setInterval(() => {
      loadData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleSort = (field: keyof AirtableRecord['fields']) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const filteredAndSortedRecords = useMemo(() => {
    let result = records.filter(r => {
      const matchesSearch = (r.fields.Input?.toLowerCase() || '').includes(search.toLowerCase()) ||
        (r.fields.Output?.toLowerCase() || '').includes(search.toLowerCase()) ||
        (r.fields.Created_By?.toLowerCase() || '').includes(search.toLowerCase());
      
      const matchesStatus = statusFilter === 'All' || r.fields.Status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });

    result = result.sort((a, b) => {
      const valA = a.fields[sortField];
      const valB = b.fields[sortField];
      
      if (valA === undefined && valB === undefined) return 0;
      if (valA === undefined) return sortAsc ? 1 : -1;
      if (valB === undefined) return sortAsc ? -1 : 1;

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }
      return 0;
    });

    return result;
  }, [records, search, statusFilter, sortField, sortAsc]);

  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredAndSortedRecords.slice(start, start + itemsPerPage);
  }, [filteredAndSortedRecords, currentPage]);

  const totalPages = Math.ceil(filteredAndSortedRecords.length / itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  // KPIs
  const kpis = useMemo(() => ({
    total: records.length,
    pending: records.filter(r => r.fields.Status === 'Pending').length,
    approved: records.filter(r => r.fields.Status === 'Approved' || r.fields.Status === 'Done').length,
    rejected: records.filter(r => r.fields.Status === 'Rejected').length,
    review: records.filter(r => r.fields.Status === 'Under Review').length,
  }), [records]);

  const openModal = (record?: AirtableRecord) => {
    if (record) {
      setEditingRecord(record);
      reset({
        Input: record.fields.Input || '',
        Status: record.fields.Status || 'Pending',
        Output: record.fields.Output || '',
        Output_TimeStamp: record.fields.Output_TimeStamp ? record.fields.Output_TimeStamp.slice(0, 16) : '',
        Created_By: record.fields.Created_By || 'Sajid Hussain'
      });
    } else {
      setEditingRecord(null);
      reset({
        Input: '',
        Status: 'Pending',
        Output: '',
        Output_TimeStamp: new Date().toISOString().slice(0, 16),
        Created_By: 'Sajid Hussain'
      });
    }
    setIsModalOpen(true);
    modalRef.current?.showModal();
  };

  const closeModal = () => {
    setIsModalOpen(false);
    modalRef.current?.close();
  };

  const handleUpdateStatus = async (id: string, newStatus: AirtableRecord['fields']['Status']) => {
    try {
      await updateRecord(id, { Status: newStatus });
      await loadData(false);
    } catch (err: any) {
      setError(err.message || 'Failed to update record status');
    }
  };

  const onSubmitForm = async (data: any) => {
    setSubmitting(true);
    try {
      const payload: Partial<AirtableRecord['fields']> = {
        Input: data.Input,
        Status: data.Status,
        Created_By: data.Created_By || 'Sajid Hussain'
      };

      if (data.Output) {
        payload.Output = data.Output;
      }
      
      if (data.Output_TimeStamp) {
        payload.Output_TimeStamp = new Date(data.Output_TimeStamp).toISOString();
      }

      if (editingRecord) {
        await updateRecord(editingRecord.id, payload);
      } else {
        await createRecord(payload);
      }
      await loadData(false);
      closeModal();
    } catch (err: any) {
      setError(err.message || 'Error saving record');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = (id: string) => {
    setRecordToDelete(id);
    setDeleteModalOpen(true);
    deleteModalRef.current?.showModal();
  };

  const executeDelete = async () => {
    if (!recordToDelete) return;
    try {
      await deleteRecord(recordToDelete);
      await loadData(false);
      closeDeleteModal();
    } catch (err: any) {
      setError(err.message || 'Error deleting record');
      closeDeleteModal();
    }
  };

  const closeDeleteModal = () => {
    setDeleteModalOpen(false);
    setRecordToDelete(null);
    deleteModalRef.current?.close();
  };

  const TABLE_COLUMNS = [
    { key: 'SNO', label: 'Claim ID' },
    { key: 'Input', label: 'Input' },
    { key: 'Output', label: 'Output' },
    { key: 'Status', label: 'Status' },
    { key: 'Modified', label: 'Modified' },
    { key: 'Actions', label: 'Actions', sortable: false },
    { key: 'Output_TimeStamp', label: 'Output_Timestamp' },
    { key: 'Created_By', label: 'Created' },
  ];

  return (
    <div className="min-h-full bg-slate-50 text-slate-900 font-sans">
      
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10 w-full flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-inner">
            <Database className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 leading-tight">Refund Policy System</h1>
            <p className="text-xs text-slate-500 font-medium">Administration Console</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Sync Status</span>
            {lastSync ? (
              <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-semibold">LIVE SYNC ({lastSync.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-medium">Waiting...</span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 md:p-8 space-y-6">
        
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg relative flex justify-between items-center shadow-sm" role="alert">
            <div className="flex items-center gap-2">
              <span className="block sm:inline font-medium text-sm">{error}</span>
            </div>
            <button onClick={() => setError('')} className="text-red-500 hover:text-red-700 transition-colors p-1" aria-label="Close error">
              &times;
            </button>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Claims</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{kpis.total}</p>
            </div>
            <div className="w-12 h-12 bg-slate-50 text-slate-600 rounded-xl flex items-center justify-center border border-slate-100">
              <Database className="w-6 h-6" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Pending</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{kpis.pending}</p>
            </div>
            <div className="w-12 h-12 bg-slate-50 text-slate-600 rounded-xl flex items-center justify-center border border-slate-100">
              <CircleDashed className="w-6 h-6" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Approved</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{kpis.approved}</p>
            </div>
            <div className="w-12 h-12 bg-slate-50 text-emerald-600 rounded-xl flex items-center justify-center border border-slate-100">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Rejected</p>
              <p className="text-3xl font-bold text-slate-900 mt-1">{kpis.rejected}</p>
            </div>
            <div className="w-12 h-12 bg-slate-50 text-red-600 rounded-xl flex items-center justify-center border border-slate-100">
              <XCircle className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100">
          <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-4">
            <div className="relative w-full sm:min-w-[300px]">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search claims..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:border-slate-900 sm:text-sm bg-slate-50/50 hover:bg-slate-50 transition-colors placeholder:text-slate-400"
                aria-label="Search records"
              />
            </div>
            
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 pr-8 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:border-slate-900 text-sm bg-slate-50/50 hover:bg-slate-50 transition-colors cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:1em_1em] bg-[right_0.6em_center] bg-no-repeat"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under Review">Under Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          
          <button
            onClick={() => openModal()}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 active:scale-95"
            aria-label="Create new record"
          >
            <Plus className="w-4 h-4" />
            New Claim
          </button>
        </div>

        {/* Data Table */}
        <div className="bg-white rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 overflow-hidden relative">
          {loading && records.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin mb-4 text-indigo-600" />
              <p className="text-sm font-medium">Loading database records...</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-max">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-xs text-slate-500 font-medium">
                      {TABLE_COLUMNS.map((col) => (
                        <th
                          key={col.key}
                          scope="col"
                          className={cn(
                            "px-5 py-3.5 whitespace-nowrap",
                            col.sortable !== false ? "cursor-pointer hover:bg-slate-100 transition-colors group select-none" : ""
                          )}
                          onClick={() => col.sortable !== false && handleSort(col.key as any)}
                        >
                          <div className="flex items-center gap-1.5">
                            {col.label}
                            {col.sortable !== false && (
                              <ArrowUpDown className={cn(
                                "w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition-colors ml-1",
                                sortField === col.key && "text-slate-900 group-hover:text-slate-900"
                              )} />
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {paginatedRecords.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-5 py-16 text-center text-slate-500">
                          <div className="flex flex-col items-center">
                            <Database className="w-10 h-10 text-slate-300 mb-3" />
                            <p className="font-medium text-slate-600">No records found</p>
                            <p className="text-xs mt-1">Try adjusting your search criteria</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedRecords.map((record) => (
                      <tr key={record.id} className="hover:bg-slate-50/50 transition-colors group border-b border-slate-50 last:border-0">
                        <td className="px-5 py-3.5 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                          {record.fields.SNO || '-'}
                        </td>
                        <td className="px-5 py-3.5 max-w-[200px] truncate font-medium text-slate-800" title={record.fields.Input}>
                          {record.fields.Input || '-'}
                        </td>
                        <td className="px-5 py-3.5 max-w-[280px] truncate text-slate-600" title={record.fields.Output}>
                          {(() => {
                            if (!record.fields.Output) return '-';
                            try {
                              const parsed = JSON.parse(record.fields.Output);
                              if (parsed && typeof parsed === 'object' && 'recommendation' in parsed) {
                                return `[AI] ${parsed.recommendation}`;
                              }
                            } catch { }
                            return record.fields.Output;
                          })()}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="relative inline-block w-[140px]">
                            <select
                              value={record.fields.Status || 'Pending'}
                              onChange={(e) => handleUpdateStatus(record.id, e.target.value as any)}
                              className={cn(
                                "w-full appearance-none pl-3 pr-8 py-1.5 rounded-full text-xs font-medium border focus:outline-none focus:ring-2 focus:ring-offset-1 transition-all cursor-pointer",
                                record.fields.Status === 'Approved' || record.fields.Status === 'Done' ? "bg-emerald-50 text-emerald-700 border-emerald-200 focus:ring-emerald-400" :
                                record.fields.Status === 'Rejected' ? "bg-red-50 text-red-700 border-red-200 focus:ring-red-400" :
                                record.fields.Status === 'Under Review' ? "bg-indigo-50 text-indigo-700 border-indigo-200 focus:ring-indigo-400" :
                                "bg-slate-50 text-slate-700 border-slate-200 focus:ring-slate-400"
                              )}
                            >
                              <option value="Pending">Pending</option>
                              <option value="Under Review">Under Review</option>
                              <option value="Approved">Approved</option>
                              <option value="Rejected">Rejected</option>
                              <option value="Done" disabled hidden>Done</option>
                            </select>
                            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-50" />
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 text-xs">
                          {formatDate(record.fields.Modified)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap w-[100px]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openModal(record)}
                              className="text-slate-400 hover:text-slate-800 p-1.5 rounded-md hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900"
                              aria-label={`Edit record ${record.fields.SNO}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmDelete(record.id)}
                              className="text-slate-400 hover:text-red-600 p-1.5 rounded-md hover:bg-red-50 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500"
                              aria-label={`Delete record ${record.fields.SNO}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 text-xs">
                          {formatDate(record.fields.Output_TimeStamp)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-600 text-xs font-medium">
                          {record.fields.Created_By ? (
                            <span className="inline-flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-md text-slate-700 border border-slate-200">
                              <UserIcon className="w-3 h-3 text-slate-400" />
                              {record.fields.Created_By}
                            </span>
                          ) : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            
            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-sm text-slate-500">
                  Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredAndSortedRecords.length)}</span> of <span className="font-medium text-slate-900">{filteredAndSortedRecords.length}</span> results
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 border border-slate-200 rounded-md text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-50 transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm font-medium text-slate-700 px-2">{currentPage} / {totalPages}</span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 border border-slate-200 rounded-md text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-50 transition-colors"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      </main>

      {/* Write/Edit Dialog */}
      <dialog 
        ref={modalRef}
        className="backdrop:bg-slate-900/60 backdrop:backdrop-blur-sm p-0 rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl mx-auto my-auto open:animate-in open:fade-in open:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95 transition-all"
        onCancel={closeModal}
      >
        <div className="bg-white flex flex-col max-h-[90vh]">
          <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                {editingRecord ? 'Edit Record' : 'Create New Record'}
              </h2>
              {editingRecord && (
                <p className="text-xs text-slate-500 font-medium mt-1">
                  Record ID: {editingRecord.fields.SNO || 'Pending'}
                </p>
              )}
            </div>
            <button 
              onClick={closeModal}
              className="text-slate-400 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-300 rounded-md p-1.5 hover:bg-slate-100 transition-colors"
              aria-label="Close modal"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="p-6 overflow-y-auto">
            <form id="record-form" onSubmit={handleSubmit(onSubmitForm)} className="space-y-5">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label htmlFor="inputField" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Input
                  </label>
                  <input
                    id="inputField"
                    type="text"
                    {...register('Input', { required: 'Input is required' })}
                    placeholder="Brief description or title"
                    className={cn("w-full px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm transition-colors", errors.Input ? "border-red-500 focus:border-red-500" : "border-slate-300")}
                    aria-required="true"
                  />
                  {errors.Input && <p className="mt-1 text-xs text-red-600 font-medium">{errors.Input.message}</p>}
                </div>

                <div>
                  <label htmlFor="statusField" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Status
                  </label>
                  <div className="relative">
                    <select
                      id="statusField"
                      {...register('Status', { required: 'Status is required' })}
                      className="w-full pl-3 pr-10 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm appearance-none bg-white transition-colors"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Done" disabled hidden>Done</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="timestampField" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Publish Date
                  </label>
                  <input
                    id="timestampField"
                    type="datetime-local"
                    {...register('Output_TimeStamp')}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm transition-colors tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="outputField" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Output
                  </label>
                  <textarea
                    id="outputField"
                    rows={8}
                    {...register('Output')}
                    placeholder="Provide a detailed resolution, or wait for the AI Decision Engine to generate one in the background..."
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm resize-y transition-colors leading-relaxed font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="createdByField" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Created By
                  </label>
                  <input
                    id="createdByField"
                    type="text"
                    {...register('Created_By', { required: 'Created By is required' })}
                    className={cn("w-full px-3 py-2.5 border bg-white text-slate-900 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm font-medium shadow-sm transition-colors", errors.Created_By ? "border-red-500 focus:border-red-500" : "border-slate-300")}
                  />
                  {errors.Created_By && <p className="mt-1 text-xs text-red-600 font-medium">{errors.Created_By.message}</p>}
                </div>
              </div>

            </form>
          </div>
          
          <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
            <button
              type="button"
              onClick={closeModal}
              className="px-5 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-300 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="record-form"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 border border-transparent rounded-lg shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all disabled:opacity-70 flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Saving Changes...' : 'Save Record'}
            </button>
          </div>
        </div>
      </dialog>

      {/* Delete Confirmation Modal */}
      <dialog 
        ref={deleteModalRef}
        className="backdrop:bg-slate-900/60 backdrop:backdrop-blur-sm p-0 rounded-xl shadow-2xl border border-slate-200 w-full max-w-sm mx-auto my-auto open:animate-in open:fade-in open:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95 transition-all"
        onCancel={closeDeleteModal}
      >
        <div className="bg-white flex flex-col">
          <div className="px-6 py-5 border-b border-slate-100">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-red-500" />
              Confirm Deletion
            </h2>
          </div>
          <div className="p-6">
            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete this record? This action cannot be undone and will remove it from the Airtable base immediately.
            </p>
          </div>
          <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
            <button
              type="button"
              onClick={closeDeleteModal}
              className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-300 transition-all"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={executeDelete}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 border border-transparent rounded-lg shadow-sm hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 transition-all focus:bg-red-700"
            >
              Yes, Delete
            </button>
          </div>
        </div>
      </dialog>

    </div>
  );
}

type ClaimFormData = {
  createdBy: string;
  complaintType: string;
  refundTypeDropdown: string;
  orderId: string;
  claimDate: string;
  deliveryDate: string;
  inputVal: string;
};

function ClaimCreator({ user }: { user: User }) {
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ClaimFormData>({
    defaultValues: {
      createdBy: user.displayName || user.email || 'Unknown User',
      complaintType: 'Damaged Item',
      refundTypeDropdown: 'Refund',
      orderId: '',
      claimDate: '',
      deliveryDate: '',
      inputVal: ''
    }
  });

  const [submitting, setSubmitting] = useState(false);
  const [assisting, setAssisting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const inputVal = watch('inputVal');
  const complaintType = watch('complaintType');
  const orderId = watch('orderId');
  const claimDate = watch('claimDate');
  const deliveryDate = watch('deliveryDate');
  const refundTypeDropdown = watch('refundTypeDropdown');

  const handleGeminiAssist = async () => {
    if (!inputVal.trim()) return;
    setAssisting(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const prompt = `Rewrite the user's raw complaint into the following exact sentence structure, using the context provided:
"Order #{Order ID} delivered on {Delivery Date}. Customer reports {Issue description from raw text combined with Complaint Type} and requests {Refund Type} on {Claim Date}."

Use the following context to fill in the placeholders:
- Order ID: ${orderId || 'Not provided'}
- Delivery Date: ${deliveryDate || 'Not provided'}
- Refund Type: ${refundTypeDropdown}
- Claim Date: ${claimDate || 'Not provided'}
- Complaint Type: ${complaintType}

Raw Text (use this to summarize the issue):
${inputVal}

Only output the final sentence. Do not include quotes.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      if (response.text) {
        setValue('inputVal', response.text.replace(/```json|```/gi, '').trim(), { shouldValidate: true });
        setToast({ message: 'Auto-formatting complete!', type: 'success' });
      }
    } catch (err: any) {
      console.error(err);
      setToast({ message: 'Failed to auto-format: ' + err.message, type: 'error' });
    } finally {
      setAssisting(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const onSubmit = async (data: ClaimFormData) => {
    if (!data.inputVal.trim()) return;
    
    setSubmitting(true);
    setToast(null);

    try {
      const payload: Partial<AirtableRecord['fields']> = {
        Input: `Name: ${data.createdBy.trim()}\nOrder ID: ${data.orderId.trim()}\n\n${data.inputVal}`,
        Status: 'Pending',
        Created_By: user.email || 'Unknown User'
      };
      
      await createRecord(payload);
      setToast({ message: 'Refund claim submitted successfully!', type: 'success' });
      setValue('inputVal', '');
      setValue('complaintType', 'Damaged Item');
      setValue('refundTypeDropdown', 'Refund');
      setValue('orderId', '');
      setValue('claimDate', '');
      setValue('deliveryDate', '');
    } catch (err: any) {
      setToast({ message: err.message || 'Failed to submit claim.', type: 'error' });
    } finally {
      setSubmitting(false);
      setTimeout(() => setToast(null), 4000);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto w-full flex flex-col items-center justify-center min-h-[80vh]">
       {toast && (
         <div className={cn(
           "fixed top-6 right-6 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold flex items-center gap-2.5 animate-in slide-in-from-top-2 fade-in duration-300 z-50",
           toast.type === 'success' ? "bg-emerald-50 border-emerald-200/60 text-emerald-800" : "bg-red-50 border-red-200/60 text-red-800"
         )}>
           {toast.type === 'success' 
              ? <span className="flex items-center justify-center w-5 h-5 bg-emerald-100 rounded-full"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /></span> 
              : <span className="flex items-center justify-center w-5 h-5 bg-red-100 rounded-full text-red-600 font-bold text-[10px]">&times;</span>}
           {toast.message}
         </div>
       )}
       
       <div className="w-full bg-white p-8 md:p-10 rounded-xl shadow-sm border border-slate-200">
          <div className="text-center mb-8">
             <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-4 shadow-sm border border-indigo-100/50">
               <FileText className="w-6 h-6" />
             </div>
             <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Claim Creator</h2>
             <p className="text-slate-500 mt-2 text-sm font-medium max-w-sm mx-auto leading-relaxed">
               Submit a new refund claim. Providing clear details helps us process your request faster.
             </p>
          </div>
          
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
               <div>
                  <label htmlFor="createdByInput" className="block text-sm font-semibold text-slate-700 mb-2.5">
                    Created By *
                  </label>
                  <input
                    id="createdByInput"
                    type="text"
                    placeholder="Your Name or Email"
                    {...register('createdBy', { required: 'Name or email is required' })}
                    className={cn("w-full px-3.5 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors", errors.createdBy ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-slate-300")}
                  />
                  {errors.createdBy && <p className="mt-1.5 text-xs text-red-600 font-medium">{errors.createdBy.message}</p>}
               </div>
               
               <div>
                 <label htmlFor="complaintType" className="block text-sm font-semibold text-slate-700 mb-2.5">
                  Complaint Type *
                 </label>
                 <select
                   id="complaintType"
                   {...register('complaintType', { required: 'Please select a complaint type' })}
                   className={cn("w-full px-3.5 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors appearance-none", errors.complaintType ? "border-red-500" : "border-slate-300")}
                 >
                   <option value="Damaged Item">Damaged Item</option>
                   <option value="Late Delivery">Late Delivery</option>
                   <option value="Oversized">Oversized</option>
                   <option value="Wrong Item">Wrong Item</option>
                   <option value="Missing Item">Missing Item</option>
                   <option value="Other">Other</option>
                 </select>
               </div>
             </div>

             {/* New Additional Inputs Block */}
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-200">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2.5">Refund Type</label>
                  <select
                    {...register('refundTypeDropdown', { required: 'Please select a refund type' })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors appearance-none pr-8 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:1em_1em] bg-[right_0.6em_center] bg-no-repeat"
                  >
                   <option value="Refund">Refund</option>
                   <option value="Exchange">Exchange</option>
                   <option value="Replacement">Replacement</option>
                   <option value="Store Credit">Store Credit</option>
                 </select>
               </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2.5">Order ID</label>
                  <input
                    type="text"
                    placeholder="e.g. ORD-12345"
                    {...register('orderId', { 
                      required: 'Order ID is required',
                      pattern: {
                        value: /^[A-Za-z0-9-]+$/i,
                        message: 'Invalid Order ID format'
                      }
                    })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors"
                  />
                  {errors.orderId && <p className="mt-1.5 text-xs text-red-600 font-medium">{errors.orderId.message}</p>}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2.5">Claim Date</label>
                  <div className="relative">
                    <CalendarDays className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400 pointer-events-none z-10" />
                    <input
                      type="date"
                      max={new Date().toISOString().split('T')[0]}
                      {...register('claimDate', { required: 'Claim date is required' })}
                      className="w-full pl-[2.625rem] pr-3.5 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors relative cursor-pointer [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer appearance-none bg-transparent"
                    />
                  </div>
                  {errors.claimDate && <p className="mt-1.5 text-xs text-red-600 font-medium">{errors.claimDate.message}</p>}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2.5">Delivery Date</label>
                  <div className="relative">
                    <CalendarDays className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400 pointer-events-none z-10" />
                    <input
                      type="date"
                      max={new Date().toISOString().split('T')[0]}
                      {...register('deliveryDate', { required: 'Delivery date is required' })}
                      className="w-full pl-[2.625rem] pr-3.5 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm bg-slate-50/50 hover:bg-white transition-colors relative cursor-pointer [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer appearance-none bg-transparent"
                    />
                  </div>
                  {errors.deliveryDate && <p className="mt-1.5 text-xs text-red-600 font-medium">{errors.deliveryDate.message}</p>}
                </div>
             </div>

             <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between mb-4">
                  <label htmlFor="claimInput" className="block text-sm font-semibold text-slate-800">
                    Raw Complaint Data
                  </label>
                  <button
                    type="button"
                    onClick={handleGeminiAssist}
                    disabled={assisting || !inputVal.trim()}
                    className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition-colors bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-100/80 shadow-sm"
                  >
                    {assisting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Gemini Assist
                  </button>
                </div>
                <textarea
                  id="claimInput"
                  placeholder="For example: I ordered item on Monday but received the wrong size..."
                  rows={4}
                  {...register('inputVal', { required: 'Please provide complaint details' })}
                  className={cn("w-full px-3.5 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm shadow-sm resize-y bg-slate-50/50 hover:bg-white transition-colors leading-relaxed placeholder:text-slate-400", errors.inputVal ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : "border-slate-300")}
                />
                {errors.inputVal && <p className="mt-1.5 text-xs text-red-600 font-medium">{errors.inputVal.message}</p>}
             </div>

              <div className="flex items-center justify-end pt-4 mt-8 border-t border-slate-200">
                <button
                  type="submit"
                  disabled={submitting || assisting}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 px-4 rounded-lg shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm sm:w-auto mt-6 sm:mt-0"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Submitting
                    </>
                  ) : 'Submit Claim'}
                </button>
              </div>
          </form>
       </div>
    </div>
  );
}

function AIDecisionViewer({ output, expanded }: { output: string, expanded: boolean }) {
  const tryParseJSON = (str: string) => {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && 'recommendation' in parsed && 'reasoning' in parsed) {
        return parsed as AIDecisionResult;
      }
    } catch { }
    return null;
  };

  const aiDecision = tryParseJSON(output);

  if (aiDecision) {
    return (
      <div className={cn("bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm", expanded ? "" : "opacity-80")}>
         <div className="flex flex-col gap-3">
            <div>
               <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Recommended Action</p>
               <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("px-2.5 py-1 text-xs font-bold rounded-md border",
                      aiDecision.recommendation.includes('Refund') ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      aiDecision.recommendation.includes('Reject') ? 'bg-red-50 text-red-700 border-red-200' :
                      'bg-indigo-50 text-indigo-700 border-indigo-200'
                  )}>
                      {aiDecision.recommendation}
                  </span>
                  <span className="text-xs font-bold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-md shadow-sm">
                      Confidence: {aiDecision.confidence}%
                  </span>
               </div>
            </div>
            {expanded && (
              <>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">AI Reasoning</p>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium">{aiDecision.reasoning}</p>
                </div>
                <div>
                   <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Tags</p>
                   <div className="flex flex-wrap gap-1.5">
                      {aiDecision.policyTags?.map((tag, i) => (
                           <span key={i} className="text-[10px] font-bold uppercase tracking-widest bg-slate-200/50 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                               {tag}
                           </span>
                      ))}
                   </div>
                </div>
              </>
            )}
         </div>
      </div>
    );
  }

  // Fallback map format for original strings
  return (
    <div className={cn("text-sm text-slate-700 markdown-body", !expanded && "line-clamp-3")}>
      <Markdown>{output}</Markdown>
    </div>
  );
}

function ClaimCard({ record }: { record: AirtableRecord }) {
  const [expanded, setExpanded] = useState(false);
  const isApproved = record.fields.Status === 'Approved' || record.fields.Status === 'Done';
  const isRejected = record.fields.Status === 'Rejected';
  const isReview = record.fields.Status === 'Under Review';
  const isCompleted = isApproved || isRejected;

  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-slate-100 overflow-hidden hover:shadow-md transition-shadow duration-300">
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-50 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <span className="bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-md text-xs font-mono font-bold shadow-sm">
            {'SNO' in record.fields ? `#${record.fields.SNO}` : 'NEW'}
          </span>
          <span className="text-[11px] font-semibold tracking-wide uppercase text-slate-400">
            {formatDate(record.createdTime)} • By {record.fields.Created_By || 'Sajid Hussain'}
          </span>
        </div>
        <div className={cn("px-2.5 py-1.5 rounded-md text-[11px] uppercase tracking-wider font-bold flex items-center gap-1.5 shadow-sm border shrink-0", 
            isApproved 
               ? "bg-emerald-50 text-emerald-700 border-emerald-200"
               : isRejected
               ? "bg-red-50 text-red-700 border-red-200"
               : isReview
               ? "bg-indigo-50 text-indigo-700 border-indigo-200"
               : "bg-slate-50 text-slate-700 border-slate-200" 
         )}>
            {isApproved ? <CheckCircle2 className="w-3.5 h-3.5" /> : isRejected ? <XCircle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
            {record.fields.Status || 'Pending'}
         </div>
      </div>
      
      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Issue / Input</h4>
          <div className={cn("text-sm text-slate-700 markdown-body", !expanded && "line-clamp-3")}>
            <Markdown>{record.fields.Input || ''}</Markdown>
          </div>
        </div>
        <div>
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Resolution / Output</h4>
          {record.fields.Output ? (
             <AIDecisionViewer output={record.fields.Output} expanded={expanded} />
          ) : (
             <div className="flex items-center gap-2 text-sm text-slate-400 italic">
                <Loader2 className="w-4 h-4 animate-spin text-slate-300" />
                Awaiting response...
             </div>
          )}
        </div>
      </div>
      
      {expanded && (
         <div className="px-5 pb-5 pt-2 border-t border-slate-50/50 bg-slate-50/30">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
               <Clock className="w-3.5 h-3.5" /> Progress Timeline
            </h4>
            <div className="relative pl-1">
               <div className="absolute top-2 left-[11px] bottom-6 w-0.5 bg-slate-200" />
               <div className="space-y-6">
                  <div className="relative flex gap-5 items-start">
                     <div className="w-5 h-5 rounded-full bg-indigo-500 border-2 border-white shadow-sm z-10 shrink-0 mt-0.5" />
                     <div className="-mt-1">
                        <p className="text-sm font-bold text-slate-800">Claim Received</p>
                        <p className="text-xs text-slate-500 mt-1 font-medium">{formatDate(record.createdTime)}</p>
                     </div>
                  </div>
                  
                  <div className="relative flex gap-5 items-start">
                     <div className={cn("w-5 h-5 rounded-full border-2 border-white shadow-sm z-10 shrink-0 mt-0.5", 
                        isApproved ? "bg-emerald-500" : isRejected ? "bg-red-500" : "bg-amber-400 animate-pulse")} />
                     <div className="-mt-1">
                        <p className={cn("text-sm font-bold", isApproved ? "text-emerald-700" : isRejected ? "text-red-700" : "text-amber-700")}>
                           {isApproved ? 'Resolution Issued' : isRejected ? 'Claim Rejected' : 'Under Review'}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 font-medium">
                           {isCompleted ? (record.fields.Output_TimeStamp ? formatDate(record.fields.Output_TimeStamp) : 'Action completed') : 'Investigation ongoing'}
                        </p>
                     </div>
                  </div>
               </div>
            </div>
         </div>
      )}

      <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between cursor-pointer rounded-b-2xl hover:bg-slate-100/60 transition-colors" onClick={() => setExpanded(!expanded)}>
        <div className="text-xs text-slate-500 font-medium">
          {isCompleted ? (
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> 
              Completed on {formatDate(record.fields.Output_TimeStamp)}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-600">
              <CircleDashed className="w-3.5 h-3.5 animate-spin-slow" /> 
              Under Review
            </span>
          )}
        </div>
        <button className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1">
          {expanded ? 'Show Less' : 'View Full Details'} 
          <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", expanded && "rotate-180")} />
        </button>
      </div>
    </div>
  );
}

function ClaimStatusViewer({ user }: { user: User }) {
  const [records, setRecords] = useState<AirtableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState<Date | null>(null);
  
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected' | 'Under Review' | 'Done'>('All');

  const loadData = async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const data = await fetchRecords();
      // View-Level RBAC: Users ONLY see their own claims
      setRecords(data.filter(r => r.fields.Created_By?.toLowerCase() === user.email?.toLowerCase()));
      setLastSync(new Date());
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch records');
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
    const interval = setInterval(() => {
      loadData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, [user]);

  // Filter records to only show user's own claims
  const filteredRecords = useMemo(() => {
    return records.filter(record => {
      // Search
      const searchLower = search.toLowerCase();
      const matchesSearch = !search || 
        (record.fields.Input?.toLowerCase().includes(searchLower)) ||
        (record.fields.Output?.toLowerCase().includes(searchLower)) ||
        (String(record.fields.SNO).includes(searchLower));
        
      // Status
      const matchesStatus = statusFilter === 'All' || record.fields.Status === statusFilter || (statusFilter === 'Approved' && record.fields.Status === 'Done');
      
      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);

  return (
    <div className="flex-1 flex flex-col min-h-0 relative">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10 w-full flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-inner">
            <Database className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 leading-tight">Refund Policy System</h1>
            <p className="text-xs text-slate-500 font-medium">My Claims</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Sync Status</span>
            {lastSync ? (
              <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-semibold">LIVE SYNC ({lastSync.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-medium">Waiting...</span>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-7xl mx-auto w-full">
        <div className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-3xl font-bold text-slate-800 tracking-tight flex items-center gap-3">
              <Database className="w-8 h-8 text-indigo-600 drop-shadow-sm" />
              Claim Status Viewer
            </h2>
            <p className="text-slate-500 mt-2 text-[15px] font-medium max-w-xl leading-relaxed">
              Track the status of your submitted refund claims and view detailed resolutions.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row w-full sm:w-auto gap-4">
            <div className="relative w-full sm:min-w-[280px]">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search claims..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:border-slate-900 sm:text-sm bg-slate-50/50 hover:bg-slate-50 transition-colors placeholder:text-slate-400"
                aria-label="Search claims"
              />
            </div>
            
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 pr-8 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:border-slate-900 text-sm bg-slate-50/50 hover:bg-slate-50 transition-colors cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:1em_1em] bg-[right_0.6em_center] bg-no-repeat"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under Review">Under Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

      {loading && records.length === 0 ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 animate-pulse">
              <div className="flex justify-between items-center mb-4">
                 <div className="flex gap-3">
                    <div className="h-6 w-16 bg-slate-100 rounded-md"></div>
                    <div className="h-6 w-32 bg-slate-100 rounded-md"></div>
                 </div>
                 <div className="h-6 w-24 bg-slate-100 rounded-md"></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                   <div className="h-3 w-1/4 bg-slate-100 rounded mb-3"></div>
                   <div className="space-y-2">
                     <div className="h-4 w-full bg-slate-100 rounded"></div>
                     <div className="h-4 w-5/6 bg-slate-100 rounded"></div>
                   </div>
                </div>
                <div>
                   <div className="h-3 w-1/4 bg-slate-100 rounded mb-3"></div>
                   <div className="space-y-2">
                     <div className="h-4 w-full bg-slate-100 rounded"></div>
                     <div className="h-4 w-5/6 bg-slate-100 rounded"></div>
                   </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-red-700 font-medium shadow-sm flex flex-col items-center justify-center min-h-[300px] text-center">
          <CircleDashed className="w-10 h-10 text-red-500 mb-4" />
          <h3 className="text-xl font-bold mb-2">Failed to load claims</h3>
          <p className="text-red-600 max-w-md">{error}</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-16 text-center flex flex-col items-center justify-center min-h-[400px]">
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6 ring-8 ring-slate-50/50">
            <Search className="w-10 h-10 text-slate-400" />
          </div>
          <h3 className="text-2xl font-bold text-slate-800 mb-2">No claims found</h3>
          <p className="text-slate-500 max-w-sm leading-relaxed">
            {records.length === 0 ? "You haven't submitted any refund claims yet. When you submit a claim, you can track its progress here." : "No claims match your search & filter criteria."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5 pb-10">
          {filteredRecords.map(record => {
            return <ClaimCard key={record.id} record={record} />
          })}
        </div>
      )}
      </main>
    </div>
  );
}

function PerformanceAnalytics() {
  const [records, setRecords] = useState<AirtableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const [timeRange, setTimeRange] = useState<'Weekly' | 'Monthly' | 'Yearly'>('Weekly');

  const loadData = async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const data = await fetchRecords();
      setRecords(data);
      setLastSync(new Date());
      setError('');
    } catch (err: any) {
      setError(err.message || 'Error loading data');
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
    const interval = setInterval(() => {
      loadData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const kpis = useMemo(() => ({
    total: records.length,
    pending: records.filter(r => r.fields.Status === 'Pending').length,
    approved: records.filter(r => r.fields.Status === 'Approved' || r.fields.Status === 'Done').length,
    rejected: records.filter(r => r.fields.Status === 'Rejected').length,
    review: records.filter(r => r.fields.Status === 'Under Review').length,
  }), [records]);

  const trendData = useMemo(() => {
    const dataPoints: { name: string, claims: number, average: number }[] = [];
    
    if (timeRange === 'Weekly') {
      const days = Array.from({length: 7}).map((_, i) => {
        const d = new Date(); d.setDate(d.getDate() - i);
        return { 
          d, 
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 
          count: 0 
        };
      }).reverse();
      
      records.forEach(r => {
        const itemDate = new Date(r.createdTime);
        const day = days.find(d => 
          d.d.getDate() === itemDate.getDate() && 
          d.d.getMonth() === itemDate.getMonth() &&
          d.d.getFullYear() === itemDate.getFullYear()
        );
        if (day) day.count++;
      });
      
      const total = days.reduce((acc, d) => acc + d.count, 0);
      const avg = Math.round((total / 7) * 10) / 10;

      days.forEach(d => dataPoints.push({ name: d.label, claims: d.count, average: avg }));
      
    } else if (timeRange === 'Monthly') {
      const weeks = Array.from({length: 4}).map((_, i) => {
        const end = new Date(); 
        end.setDate(end.getDate() - (i * 7));
        const start = new Date(end);
        start.setDate(start.getDate() - 6);
        return {
           start, end,
           label: `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${end.getDate()}`,
           count: 0
        };
      }).reverse();

      records.forEach(r => {
        const d = new Date(r.createdTime);
        d.setHours(0,0,0,0);
        const week = weeks.find(w => {
           const s = new Date(w.start); s.setHours(0,0,0,0);
           const e = new Date(w.end); e.setHours(23,59,59,999);
           return d >= s && d <= e;
        });
        if (week) week.count++;
      });
      
      const total = weeks.reduce((acc, w) => acc + w.count, 0);
      const avg = Math.round((total / 4) * 10) / 10;

      weeks.forEach(w => dataPoints.push({ name: w.label, claims: w.count, average: avg }));

    } else {
      const currentYear = new Date().getFullYear();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => ({
        label: m,
        monthIndex: i,
        count: 0
      }));

      records.forEach(r => {
        const itemDate = new Date(r.createdTime);
        if (itemDate.getFullYear() === currentYear) {
          months[itemDate.getMonth()].count++;
        }
      });
      
      const total = months.reduce((acc, m) => acc + m.count, 0);
      const currentMonthIndex = new Date().getMonth();
      const avg = Math.round((total / (currentMonthIndex + 1)) * 10) / 10;

      months.forEach(m => dataPoints.push({ name: m.label, claims: m.count, average: avg }));
    }
    
    return dataPoints;
  }, [records, timeRange]);

  const categoryData = useMemo(() => {
    const categories: Record<string, number> = {
      'Refund Request': 0,
      'Damaged Item': 0,
      'Warranty': 0,
      'Used Item': 0,
      'Urgent': 0,
      'Size Issue': 0,
      'Replacement Request': 0,
      'Delivery Issue': 0
    };
    
    records.forEach((r) => {
      const txt = ((r.fields.Input || '') + ' ' + (r.fields.Output || '')).toLowerCase();
      let matched = false;
      if (txt.includes('damage') || txt.includes('broken')) { categories['Damaged Item']++; matched = true; }
      else if (txt.includes('warranty')) { categories['Warranty']++; matched = true; }
      else if (txt.includes('used')) { categories['Used Item']++; matched = true; }
      else if (txt.includes('urgent') || txt.includes('asap')) { categories['Urgent']++; matched = true; }
      else if (txt.includes('size') || txt.includes('fit') || txt.includes('small') || txt.includes('large')) { categories['Size Issue']++; matched = true; }
      else if (txt.includes('replace')) { categories['Replacement Request']++; matched = true; }
      else if (txt.includes('deliver') || txt.includes('ship')) { categories['Delivery Issue']++; matched = true; }
      else if (txt.includes('refund')) { categories['Refund Request']++; matched = true; }
      
      if (!matched && r.fields.Input) {
        categories['Refund Request']++;
      }
    });

    return Object.entries(categories).map(([name, value]) => ({ name, value }));
  }, [records]);

  // Premium Stripe-like colors for the donut chart
  const COLORS = ['#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#f59e0b', '#f43f5e'];

  const recentActivity = useMemo(() => {
    return [...records].sort((a, b) => new Date(b.createdTime).getTime() - new Date(a.createdTime).getTime()).slice(0, 5);
  }, [records]);

  return (
    <div className="flex flex-col min-h-0 relative bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10 w-full flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-inner">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 leading-tight">Performance Analytics</h1>
            <p className="text-xs text-slate-500 font-medium">System KPI & Activity Monitor</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Sync Status</span>
            {lastSync ? (
              <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-semibold">LIVE ({lastSync.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-medium">Waiting...</span>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full space-y-8">
        
        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Total</p>
            <p className="text-3xl font-extrabold text-slate-800">{kpis.total}</p>
          </div>
          <div className="bg-amber-50 p-5 rounded-2xl shadow-sm border border-amber-200/50">
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-2">Pending</p>
            <p className="text-3xl font-extrabold text-amber-900">{kpis.pending}</p>
          </div>
          <div className="bg-indigo-50 p-5 rounded-2xl shadow-sm border border-indigo-200/50">
            <p className="text-xs font-bold text-indigo-700 uppercase tracking-wider mb-2">Reviewing</p>
            <p className="text-3xl font-extrabold text-indigo-900">{kpis.review}</p>
          </div>
          <div className="bg-emerald-50 p-5 rounded-2xl shadow-sm border border-emerald-200/50">
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-2">Approved</p>
            <p className="text-3xl font-extrabold text-emerald-900">{kpis.approved}</p>
          </div>
          <div className="bg-red-50 p-5 rounded-2xl shadow-sm border border-red-200/50">
            <p className="text-xs font-bold text-red-700 uppercase tracking-wider mb-2">Rejected</p>
            <p className="text-3xl font-extrabold text-red-900">{kpis.rejected}</p>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Trend Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 lg:col-span-2 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
               <div>
                 <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                    <Activity className="w-4 h-4 text-indigo-500" /> Claim Volumes & Activity
                 </h3>
                 <p className="text-xs text-slate-500 mt-1 font-medium">Tracking total submitted claims against historical 30-day average</p>
               </div>
               <div className="flex bg-slate-50 p-1 rounded-lg border border-slate-200 shrink-0">
                 {(['Weekly', 'Monthly', 'Yearly'] as const).map(tr => (
                   <button
                     key={tr}
                     onClick={() => setTimeRange(tr)}
                     className={cn("px-4 py-1.5 text-xs font-semibold rounded-md transition-all", 
                       timeRange === tr ? "bg-white text-indigo-600 shadow-[0_1px_3px_rgba(0,0,0,0.1)] ring-1 ring-slate-200/50" : "text-slate-500 hover:text-slate-900")}
                   >
                     {tr}
                   </button>
                 ))}
               </div>
            </div>
            
            <div className="h-[320px] w-full mt-auto">
               <ResponsiveContainer width="100%" height="100%">
                 <ComposedChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                   <defs>
                     <linearGradient id="colorClaims" x1="0" y1="0" x2="0" y2="1">
                       <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.8}/>
                       <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.4}/>
                     </linearGradient>
                     <linearGradient id="colorTrend" x1="0" y1="0" x2="0" y2="1">
                       <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.3}/>
                       <stop offset="95%" stopColor="#94a3b8" stopOpacity={0}/>
                     </linearGradient>
                   </defs>
                   <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                   <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12, fontWeight: 500}} dy={12} />
                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12, fontWeight: 500}} />
                   <RechartsTooltip 
                     cursor={{fill: '#f8fafc'}}
                     contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)' }}
                     labelStyle={{ fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}
                   />
                   <Area type="monotone" dataKey="average" name="Historical Avg" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" fillOpacity={1} fill="url(#colorTrend)" />
                   <Bar dataKey="claims" name="Actual Claims" fill="url(#colorClaims)" radius={[6, 6, 0, 0]} maxBarSize={40} />
                 </ComposedChart>
               </ResponsiveContainer>
            </div>
          </div>

          {/* Pie Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
                 <PieChartIcon className="w-4 h-4 text-emerald-500" /> Category Distribution
              </h3>
              <p className="text-xs text-slate-500 mt-1 font-medium">Breakdown of support tickets by primary issue type</p>
            </div>
            
            <div className="flex-1 min-h-[260px] w-full relative mt-4">
              {categoryData.length > 0 ? (
                 <ResponsiveContainer width="100%" height="100%">
                   <PieChart>
                     <Pie
                       data={categoryData}
                       cx="50%"
                       cy="50%"
                       innerRadius={75}
                       outerRadius={105}
                       paddingAngle={3}
                       dataKey="value"
                       stroke="none"
                       cornerRadius={4}
                     >
                       {categoryData.map((entry, index) => (
                         <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                       ))}
                     </Pie>
                     <RechartsTooltip 
                       contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)' }}
                       itemStyle={{ fontWeight: 600, color: '#0f172a' }}
                     />
                   </PieChart>
                 </ResponsiveContainer>
              ) : (
                 <div className="h-full flex items-center justify-center text-slate-400 text-sm font-medium">No data available</div>
              )}
              {/* Inner Label */}
              {categoryData.length > 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-3xl font-black text-slate-800 leading-none tracking-tight">{categoryData.reduce((acc, c) => acc + c.value, 0)}</span>
                  <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mt-1">Total</span>
                </div>
              )}
            </div>
            
            {/* Custom Legend Grid */}
            <div className="mt-8 grid grid-cols-2 gap-y-3 gap-x-4">
               {categoryData.map((entry, index) => (
                 <div key={entry.name} className="flex items-center gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-sm shrink-0 shadow-sm" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span className="text-xs text-slate-700 font-medium truncate" title={entry.name}>{entry.name}</span>
                    <span className="ml-auto text-xs font-bold text-slate-900">{entry.value}</span>
                 </div>
               ))}
            </div>
          </div>

        </div>

        {/* Recent Activity Mini-Feed */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-100">
             <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" /> Recent Claims Activity
             </h3>
          </div>
          <div className="p-0">
             {recentActivity.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No recent activity detected.</div>
             ) : (
                <div className="divide-y divide-slate-100">
                   {recentActivity.map(record => (
                     <div key={record.id} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                           <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0 border",
                              record.fields.Status === 'Done' || record.fields.Status === 'Approved' ? "bg-emerald-50 border-emerald-100 text-emerald-600" :
                              record.fields.Status === 'Rejected' ? "bg-red-50 border-red-100 text-red-600" :
                              "bg-indigo-50 border-indigo-100 text-indigo-600"
                           )}>
                              {record.fields.Status === 'Done' || record.fields.Status === 'Approved' ? <CheckCircle2 className="w-5 h-5" /> : 
                               record.fields.Status === 'Rejected' ? <XCircle className="w-5 h-5" /> : 
                               <Clock className="w-5 h-5" />}
                           </div>
                           <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-800 truncate">
                                 Claim {'SNO' in record.fields ? `#${record.fields.SNO}` : 'NEW'} 
                                 <span className="text-slate-400 font-normal ml-2">— {record.fields.Created_By || 'Sajid Hussain'}</span>
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">{record.fields.Input || 'No input details provided...'}</p>
                           </div>
                        </div>
                        <div className="text-right shrink-0">
                           <span className={cn("text-[10px] uppercase tracking-wider font-bold px-2 py-1 rounded-md",
                              record.fields.Status === 'Done' || record.fields.Status === 'Approved' ? "text-emerald-700 bg-emerald-100" :
                              record.fields.Status === 'Rejected' ? "text-red-700 bg-red-100" :
                              "text-indigo-700 bg-indigo-100"
                           )}>
                              {record.fields.Status}
                           </span>
                           <p className="text-[11px] font-medium text-slate-400 mt-1.5">{formatDate(record.createdTime)}</p>
                        </div>
                     </div>
                   ))}
                </div>
             )}
          </div>
        </div>

      </main>
    </div>
  );
}

export type UserRole = 'Simple User' | 'Claim Operator' | 'Master Admin';
export type UserStatus = 'Active' | 'Inactive' | 'Suspended';

export interface SystemUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  permissions: string[];
  lastActive: Date;
  status: UserStatus;
}

const MOCK_USERS: SystemUser[] = [
  {
    id: 'USR-1092',
    fullName: 'Sajid Hussain',
    email: 'lasharisajidhussain9@gmail.com',
    role: 'Master Admin',
    permissions: ['Full System Access'],
    lastActive: new Date(Date.now() - 1000 * 60 * 5),
    status: 'Active',
  },
  {
    id: 'USR-1284',
    fullName: 'Jane Doe',
    email: 'jane.doe@example.com',
    role: 'Claim Operator',
    permissions: ['View Claims', 'Submit Claims', 'Process Refunds'],
    lastActive: new Date(Date.now() - 1000 * 60 * 60 * 2),
    status: 'Active',
  },
  {
    id: 'USR-8371',
    fullName: 'Alex Smith',
    email: 'alex.smith@example.com',
    role: 'Simple User',
    permissions: ['View Claims', 'Submit Claims'],
    lastActive: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3),
    status: 'Inactive',
  },
  {
    id: 'USR-9012',
    fullName: 'Sarah Johnson',
    email: 'sarah.j@example.com',
    role: 'Claim Operator',
    permissions: ['View Claims', 'Process Refunds'],
    lastActive: new Date(Date.now() - 1000 * 60 * 60 * 24 * 1),
    status: 'Suspended',
  },
  {
    id: 'USR-3451',
    fullName: 'Michael Chen',
    email: 'm.chen@example.com',
    role: 'Simple User',
    permissions: ['View Claims', 'Submit Claims'],
    lastActive: new Date(Date.now() - 1000 * 60 * 45),
    status: 'Active',
  }
];

function ManageUsers() {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | UserRole>('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<SystemUser | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, reset, formState: { errors }, setError } = useForm<Partial<SystemUser>>();

  const loadUsers = async () => {
    try {
      const records = await fetchSystemUsers();
      if (records.length === 0) {
        setUsers(MOCK_USERS);
      } else {
        setUsers(records.map(r => ({
          id: r.id,
          fullName: r.fields.FullName || 'Unknown',
          email: r.fields.Email || '',
          role: (r.fields.Role as UserRole) || 'Simple User',
          permissions: r.fields.Permissions ? r.fields.Permissions.split(',').map(s => s.trim()) : [],
          lastActive: r.fields.LastActive ? new Date(r.fields.LastActive) : new Date(),
          status: (r.fields.Status as UserStatus) || 'Inactive'
        })));
      }
    } catch (e) {
      console.error(e);
      setUsers(MOCK_USERS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadUsers(); }, []);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
       const matchesSearch = !search || 
          u.fullName.toLowerCase().includes(search.toLowerCase()) || 
          u.email.toLowerCase().includes(search.toLowerCase()) || 
          u.id.toLowerCase().includes(search.toLowerCase());
       const matchesRole = roleFilter === 'All' || u.role === roleFilter;
       return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  const getPermissionsForRole = (role: UserRole) => {
    if (role === 'Master Admin') return ['Full System Access'];
    if (role === 'Claim Operator') return ['View Claims', 'Submit Claims', 'Process Refunds'];
    return ['View Claims', 'Submit Claims'];
  };

  const updateRole = async (id: string, newRole: UserRole) => {
    const perms = getPermissionsForRole(newRole);
    // Optimistic update
    setUsers(users.map(u => u.id === id ? { ...u, role: newRole, permissions: perms } : u));
    
    if (!id.startsWith('USR-')) {
       try {
         await updateSystemUser(id, { Role: newRole, Permissions: perms.join(', ') });
       } catch (e) {
         console.error(e);
         // Optionally revert state here
       }
    }
  };

  const openAddModal = () => {
    reset({ fullName: '', email: '', role: 'Simple User', status: 'Active' });
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const openEditModal = (user: SystemUser) => {
    reset(user);
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const openDeleteConfirm = (user: SystemUser) => {
    setSelectedUser(user);
    setIsDeleteModalOpen(true);
  };

  const onSubmit = async (data: Partial<SystemUser>) => {
    // Check for duplicate email
    const isDuplicate = users.some(u => u.email.toLowerCase() === data.email?.toLowerCase() && u.id !== selectedUser?.id);
    if (isDuplicate) {
      setError('email', { type: 'manual', message: 'Email already exists' });
      return;
    }

    setSubmitting(true);
    const role = (data.role as UserRole) || 'Simple User';
    const perms = getPermissionsForRole(role);
    
    try {
      if (selectedUser) {
        // Update
        if (!selectedUser.id.startsWith('USR-')) {
          await updateSystemUser(selectedUser.id, {
            FullName: data.fullName,
            Email: data.email,
            Role: role,
            Permissions: perms.join(', '),
            Status: data.status as string,
          });
        }
      } else {
        // Create
        await createSystemUser({
          FullName: data.fullName,
          Email: data.email,
          Role: role,
          Permissions: perms.join(', '),
          Status: data.status as string,
          LastActive: new Date().toISOString()
        });
      }
      await loadUsers();
      setIsModalOpen(false);
    } catch (e) {
      console.error(e);
      alert('Failed to save user. Check console for details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedUser) return;
    setSubmitting(true);
    try {
      if (!selectedUser.id.startsWith('USR-')) {
        await deleteSystemUser(selectedUser.id);
      }
      await loadUsers();
      setIsDeleteModalOpen(false);
    } catch (e) {
      console.error(e);
      alert('Failed to delete user.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-0 relative bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10 w-full flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-inner">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 leading-tight">Manage Users</h1>
            <p className="text-xs text-slate-500 font-medium">Access Control & Role Management</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">System Status</span>
            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full border border-emerald-100">
               <span className="relative flex h-2 w-2">
                 <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                 <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
               </span>
               <span className="text-xs font-semibold">LIVE SYNC</span>
             </div>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full space-y-6">
        
        {/* Filters & Actions */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
           <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
              <div className="relative w-full sm:w-[320px]">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Search className="h-4 w-4 text-slate-400" />
                </div>
                <input
                  type="text"
                  placeholder="Search users by name, email or ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white shadow-sm transition-colors placeholder:text-slate-400"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="px-3 pr-8 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-white shadow-sm cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:1em_1em] bg-[right_0.6em_center] bg-no-repeat"
              >
                <option value="All">All Roles</option>
                <option value="Master Admin">Master Admin</option>
                <option value="Claim Operator">Claim Operator</option>
                <option value="Simple User">Simple User</option>
              </select>
           </div>
           
           <button onClick={openAddModal} className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm flex items-center justify-center gap-2 transition-colors w-full sm:w-auto">
              <Plus className="w-4 h-4" /> Add User
           </button>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-2xl shadow-[0_2px_12px_-4px_rgba(0,0,0,0.08)] border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
             <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                   <tr>
                      <th className="px-6 py-4 rounded-tl-2xl">User Details</th>
                      <th className="px-6 py-4 hidden md:table-cell">Permissions</th>
                      <th className="px-6 py-4">Role</th>
                      <th className="px-6 py-4">Status & Activity</th>
                      <th className="px-6 py-4 text-right rounded-tr-2xl">Actions</th>
                   </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                   {filteredUsers.length === 0 ? (
                      <tr>
                         <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                            <div className="flex flex-col items-center justify-center">
                               <Search className="w-8 h-8 text-slate-300 mb-3" />
                               <p className="text-sm font-medium text-slate-600">No users found matching your criteria</p>
                            </div>
                         </td>
                      </tr>
                   ) : filteredUsers.map(u => (
                      <tr key={u.id} className="hover:bg-slate-50/60 transition-colors group">
                         <td className="px-6 py-4">
                            <div className="flex items-center gap-4">
                               <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold shadow-inner shrink-0 border border-slate-200/50">
                                  {u.fullName.charAt(0)}{u.fullName.split(' ')[1]?.charAt(0)}
                               </div>
                               <div>
                                  <div className="flex items-center gap-2">
                                     <p className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{u.fullName}</p>
                                     <span className="text-[10px] font-mono bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200">{u.id}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                     <Mail className="w-3.5 h-3.5 text-slate-400" />
                                     <span className="text-slate-500 text-xs">{u.email}</span>
                                  </div>
                               </div>
                            </div>
                         </td>
                         <td className="px-6 py-4 hidden md:table-cell">
                            <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                               {u.permissions.map((p, i) => (
                                  <span key={i} className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-600 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                                     {p === 'Full System Access' ? <ShieldAlert className="w-3 h-3 text-red-500" /> : <ShieldCheck className="w-3 h-3 text-emerald-500" />} {p}
                                  </span>
                               ))}
                            </div>
                         </td>
                         <td className="px-6 py-4">
                            <select
                               value={u.role}
                               onChange={(e) => updateRole(u.id, e.target.value as UserRole)}
                               className={cn("text-[11px] font-bold px-2.5 py-1.5 rounded-md border shadow-sm outline-none cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[length:1em_1em] bg-[right_0.4em_center] bg-no-repeat pr-7 uppercase tracking-wider", 
                                  u.role === 'Master Admin' ? "bg-indigo-50 text-indigo-700 border-indigo-200" :
                                  u.role === 'Claim Operator' ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                  "bg-slate-50 text-slate-600 border-slate-200")}
                            >
                               <option value="Master Admin">Master Admin</option>
                               <option value="Claim Operator">Claim Operator</option>
                               <option value="Simple User">Simple User</option>
                            </select>
                         </td>
                         <td className="px-6 py-4">
                            <div className="flex flex-col gap-1.5">
                               <div className="flex items-center gap-1.5">
                                  <div className={cn("w-2 h-2 rounded-full",
                                     u.status === 'Active' ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" :
                                     u.status === 'Inactive' ? "bg-slate-300" :
                                     "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
                                  )} />
                                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">{u.status}</span>
                               </div>
                               <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                                  <Calendar className="w-3 h-3" />
                                  {u.lastActive.toLocaleDateString()}
                               </div>
                            </div>
                         </td>
                         <td className="px-6 py-4 text-right">
                             <div className="flex items-center justify-end gap-2">
                               <button onClick={() => openEditModal(u)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors border border-transparent hover:border-indigo-100">
                                  <Edit2 className="w-4 h-4" />
                               </button>
                               <button onClick={() => openDeleteConfirm(u)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100">
                                  <Trash2 className="w-4 h-4" />
                               </button>
                             </div>
                         </td>
                      </tr>
                   ))}
                </tbody>
             </table>
          </div>
        </div>

      </main>

      {/* User Edit/Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
             <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-lg">
                  {selectedUser ? 'Edit User' : 'Add New User'}
                </h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 p-1.5 rounded-md transition-colors">
                  <XCircle className="w-5 h-5" />
                </button>
             </div>
             <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Full Name</label>
                  <input
                    {...register('fullName', { required: 'Full name is required' })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white shadow-sm"
                    placeholder="E.g. Jane Doe"
                  />
                  {errors.fullName && <p className="text-red-500 text-xs mt-1 font-medium">{errors.fullName?.message as string}</p>}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Email Address</label>
                  <input
                    type="email"
                    {...register('email', { 
                       required: 'Email is required',
                       pattern: { value: /.+@.+\..+/, message: 'Invalid email address' }
                    })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm bg-white shadow-sm"
                    placeholder="name@example.com"
                  />
                  {errors.email && <p className="text-red-500 text-xs mt-1 font-medium">{errors.email?.message as string}</p>}
                </div>
                <div className="grid grid-cols-2 gap-4">
                   <div>
                     <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Role</label>
                     <select
                       {...register('role')}
                       className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-white shadow-sm cursor-pointer"
                     >
                       <option value="Simple User">Simple User</option>
                       <option value="Claim Operator">Claim Operator</option>
                       <option value="Master Admin">Master Admin</option>
                     </select>
                   </div>
                   <div>
                     <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Status</label>
                     <select
                       {...register('status')}
                       className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-white shadow-sm cursor-pointer"
                     >
                       <option value="Active">Active</option>
                       <option value="Inactive">Inactive</option>
                       <option value="Suspended">Suspended</option>
                     </select>
                   </div>
                </div>

                <div className="pt-4 mt-2 border-t border-slate-100 flex justify-end gap-3">
                   <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold rounded-lg text-sm transition-colors">
                      Cancel
                   </button>
                   <button disabled={submitting} type="submit" className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg text-sm shadow-sm transition-colors flex items-center gap-2">
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {selectedUser ? 'Save Changes' : 'Create User'}
                   </button>
                </div>
             </form>
           </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedUser && (
         <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                 <Trash2 className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="font-bold text-slate-900 text-lg mb-2">Delete User</h3>
              <p className="text-slate-500 text-sm mb-6">
                Are you sure you want to delete <strong>{selectedUser.fullName}</strong>? This action cannot be undone and will immediately sync with the database.
              </p>
              <div className="flex gap-3 w-full">
                 <button onClick={() => setIsDeleteModalOpen(false)} className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold rounded-lg text-sm transition-colors">
                    Cancel
                 </button>
                 <button disabled={submitting} onClick={handleDelete} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg text-sm shadow-sm transition-colors flex items-center justify-center gap-2">
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Delete 
                 </button>
              </div>
           </div>
         </div>
      )}

    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<'admin' | 'claim_creator' | 'claim_status' | 'analytics' | 'users'>('users');
  const [isClaimsDropdownOpen, setIsClaimsDropdownOpen] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser?.email === 'lasharisajidhussain9@gmail.com') {
        setActiveTab('admin');
      } else {
        setActiveTab('claim_creator');
      }
      setLoadingAuth(false);
    });
    return () => unsub();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error('Error logging in:', err);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  if (loadingAuth) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50"><Loader2 className="w-8 h-8 animate-spin text-indigo-600" /></div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-100 max-w-sm w-full text-center">
          <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Database className="w-8 h-8 text-indigo-600" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2 tracking-tight">Refund Policy System</h1>
          <p className="text-slate-500 mb-8 text-sm">Sign in to access your portal</p>
          <button onClick={handleLogin} className="w-full bg-slate-900 text-white font-semibold flex items-center justify-center gap-3 py-3.5 px-4 rounded-xl hover:bg-slate-800 transition shadow-sm active:scale-[0.98]">
            <svg className="w-5 h-5 bg-white rounded-full p-0.5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = user.email === 'lasharisajidhussain9@gmail.com';

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 bg-slate-900 text-white flex-shrink-0 hidden md:flex flex-col border-r border-slate-800 relative z-20">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg outline outline-1 outline-indigo-500/30 bg-indigo-600/20 flex items-center justify-center">
            <Database className="w-5 h-5 text-indigo-400" />
          </div>
          <span className="font-bold tracking-wide text-[15px] uppercase">RPS Portal</span>
        </div>
        
        <div className="px-4 pt-6 pb-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 px-2">Navigation</p>
          <nav className="space-y-1">
            {isAdmin && (
              <>
                <button
                  onClick={() => setActiveTab('admin')}
                  className={cn("w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all font-medium text-sm", activeTab === 'admin' ? "bg-indigo-600/10 text-indigo-400 shadow-sm ring-1 ring-indigo-500/20" : "text-slate-300 hover:bg-slate-800 hover:text-slate-200")}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Manage Claims
                </button>
                <button
                  onClick={() => setActiveTab('analytics')}
                  className={cn("w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all font-medium text-sm", activeTab === 'analytics' ? "bg-indigo-600/10 text-indigo-400 shadow-sm ring-1 ring-indigo-500/20" : "text-slate-300 hover:bg-slate-800 hover:text-slate-200")}
                >
                  <Activity className="w-4 h-4" />
                  Performance Analytics
                </button>
                <button
                  onClick={() => setActiveTab('users')}
                  className={cn("w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all font-medium text-sm", activeTab === 'users' ? "bg-indigo-600/10 text-indigo-400 shadow-sm ring-1 ring-indigo-500/20" : "text-slate-300 hover:bg-slate-800 hover:text-slate-200")}
                >
                  <Users className="w-4 h-4" />
                  Manage Users
                </button>
              </>
            )}
            
            {!isAdmin && (
              <div className="mt-2">
                <button
                  onClick={() => setIsClaimsDropdownOpen(!isClaimsDropdownOpen)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all font-medium text-sm text-slate-300 hover:bg-slate-800 hover:text-slate-200"
                >
                  <div className="flex items-center gap-3">
                    <Database className="w-4 h-4" />
                    Claims
                  </div>
                  <ChevronDown className={cn("w-4 h-4 transition-transform", isClaimsDropdownOpen && "rotate-180")} />
                </button>
                
                {isClaimsDropdownOpen && (
                  <div className="mt-1 pl-10 pr-2 space-y-1">
                    <button
                      onClick={() => setActiveTab('claim_creator')}
                      className={cn("w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm", activeTab === 'claim_creator' ? "text-indigo-400 font-semibold bg-indigo-500/10" : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50")}
                    >
                      Create Claim
                    </button>
                    <button
                      onClick={() => setActiveTab('claim_status')}
                      className={cn("w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all font-medium text-sm", activeTab === 'claim_status' ? "text-indigo-400 font-semibold bg-indigo-500/10" : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50")}
                    >
                      My Claims
                    </button>
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>
        
        <div className="mt-auto p-4 flex flex-col gap-3">
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-700 overflow-hidden flex-shrink-0 border-2 border-slate-600">
               {user.photoURL ? <img src={user.photoURL} alt="User avatar" /> : <UserIcon className="w-full h-full p-2 text-slate-300" />}
            </div>
            <div className="overflow-hidden">
               <p className="text-sm font-semibold truncate text-slate-200 leading-tight">{user.displayName || 'User'}</p>
               <p className="text-[11px] text-slate-400 truncate mt-0.5">{user.email}</p>
            </div>
          </div>
          
          <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-transparent hover:bg-red-500/10 text-slate-400 hover:text-red-400 border border-slate-700 hover:border-red-500/30 rounded-xl transition-all text-sm font-medium">
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden bg-slate-50 relative">
         {/* Mobile Header */}
         <header className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30 shadow-sm">
           <div className="flex items-center gap-2">
             <div className="w-7 h-7 rounded bg-indigo-100 flex items-center justify-center">
               <Database className="w-4 h-4 text-indigo-600" />
             </div>
             <span className="font-bold text-slate-900 text-sm">RPS Portal</span>
           </div>
           
           <div className="flex items-center gap-3">
             <div className="flex gap-1">
               {isAdmin && (
                 <>
                   <button onClick={() => setActiveTab('admin')} className={cn("px-2.5 py-1.5 text-xs font-semibold rounded-md", activeTab === 'admin' ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>Manage Claims</button>
                   <button onClick={() => setActiveTab('analytics')} className={cn("px-2.5 py-1.5 text-xs font-semibold rounded-md", activeTab === 'analytics' ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>Analytics</button>
                   <button onClick={() => setActiveTab('users')} className={cn("px-2.5 py-1.5 text-xs font-semibold rounded-md", activeTab === 'users' ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>Users</button>
                 </>
               )}
               {!isAdmin && (
                 <>
                   <button onClick={() => setActiveTab('claim_creator')} className={cn("px-2.5 py-1.5 text-xs font-semibold rounded-md", activeTab === 'claim_creator' ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>Create Claim</button>
                   <button onClick={() => setActiveTab('claim_status')} className={cn("px-2.5 py-1.5 text-xs font-semibold rounded-md", activeTab === 'claim_status' ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>My Claims</button>
                 </>
               )}
             </div>
             <button onClick={handleLogout} className="text-slate-400 hover:text-red-500 p-1.5 bg-slate-50 rounded-md">
               <LogOut className="w-4 h-4" />
             </button>
           </div>
         </header>
         
         <div className="flex-1 overflow-y-auto">
            {activeTab === 'admin' && isAdmin && <AdminPanel />}
            {activeTab === 'analytics' && isAdmin && <PerformanceAnalytics />}
            {activeTab === 'users' && isAdmin && <ManageUsers />}
            {activeTab === 'claim_creator' && !isAdmin && <ClaimCreator user={user} />}
            {activeTab === 'claim_status' && !isAdmin && <ClaimStatusViewer user={user} />}
         </div>
      </main>
    </div>
  );
}


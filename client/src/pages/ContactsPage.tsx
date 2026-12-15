import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Plus,
  Upload,
  Download,
  Trash2,
  Edit3,
  Filter,
  ChevronLeft,
  ChevronRight,
  Users,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api, getAuthToken } from '../lib/api';
import { Contact, ContactFacets } from '../types';
import { ContactModal } from '../components/ContactModal';

interface ContactsPageProps {
  onOpenImport: () => void;
  refreshSignal: number;
}

export const ContactsPage: React.FC<ContactsPageProps> = ({ onOpenImport, refreshSignal }) => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [facets, setFacets] = useState<ContactFacets | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [zone, setZone] = useState('');
  const [district, setDistrict] = useState('');
  const [assembly, setAssembly] = useState('');
  const [wing, setWing] = useState('');
  const [status, setStatus] = useState('');

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [notice, setNotice] = useState('');

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getContacts({
        page,
        limit: 25,
        search,
        zone,
        district,
        assembly,
        wing,
        status,
      });
      setContacts(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [page, search, zone, district, assembly, wing, status]);

  const loadFacets = useCallback(async () => {
    const res = await api.getContactFacets(zone || undefined, district || undefined);
    setFacets(res);
  }, [zone, district]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts, refreshSignal]);

  useEffect(() => {
    loadFacets();
  }, [loadFacets, refreshSignal]);

  const handleSaveContact = async (payload: Partial<Contact>) => {
    if (editingContact) {
      await api.updateContact(editingContact.id, payload);
      setNotice('Contact updated successfully.');
    } else {
      const res: any = await api.createContact(payload);
      if (res?.skipped) {
        setNotice(res.message || 'Contact already exists — smoothly skipped.');
      } else {
        setNotice('Contact added successfully.');
      }
    }
    setTimeout(() => setNotice(''), 4500);
    loadContacts();
    loadFacets();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this WhatsApp contact?')) return;
    await api.deleteContact(id);
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    loadContacts();
    loadFacets();
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!confirm(`Delete ${selectedIds.length} selected contact(s)?`)) return;
    await api.bulkDeleteContacts({ ids: selectedIds });
    setSelectedIds([]);
    loadContacts();
    loadFacets();
  };

  const toggleAllVisible = () => {
    const visibleIds = contacts.map((c) => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exportUrl = () => {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (zone) qs.set('zone', zone);
    if (district) qs.set('district', district);
    if (assembly) qs.set('assembly', assembly);
    if (wing) qs.set('wing', wing);
    if (status) qs.set('status', status);
    const token = getAuthToken();
    if (token) qs.set('token', token);
    return `./api/contacts/export?${qs.toString()}`;
  };

  const clearFilters = () => {
    setSearch('');
    setZone('');
    setDistrict('');
    setAssembly('');
    setWing('');
    setStatus('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            WhatsApp Contacts Directory
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {facets
              ? `${facets.counts.total.toLocaleString()} total numbers • ${facets.counts.active.toLocaleString()} active`
              : 'Manage individual records or bulk upload from Excel'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.length > 0 && (
            <button
              onClick={handleBulkDelete}
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-semibold flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete ({selectedIds.length})
            </button>
          )}
          <a
            href={exportUrl()}
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </a>
          <button
            onClick={onOpenImport}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-2 shadow-sm"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            Bulk Excel Upload
          </button>
          <button
            onClick={() => {
              setEditingContact(null);
              setModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm shadow-emerald-600/20"
          >
            <Plus className="w-4 h-4" />
            Add Number
          </button>
        </div>
      </div>

      {/* Smooth notification banner (e.g. duplicate skipped) */}
      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-900 font-bold">
            ×
          </button>
        </div>
      )}

      {/* Search & Multi-Facet Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by phone, name, designation, district, assembly..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </div>

          <select
            value={zone}
            onChange={(e) => {
              setZone(e.target.value);
              setDistrict('');
              setAssembly('');
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium bg-white"
          >
            <option value="">All Zones</option>
            {facets?.zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>

          <select
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setAssembly('');
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium bg-white"
          >
            <option value="">All Districts</option>
            {facets?.districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={assembly}
            onChange={(e) => {
              setAssembly(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium bg-white max-w-[160px]"
          >
            <option value="">All Assemblies</option>
            {facets?.assemblies.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={wing}
            onChange={(e) => {
              setWing(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium bg-white max-w-[170px]"
          >
            <option value="">All Wings</option>
            {facets?.wings.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          {(search || zone || district || assembly || wing || status) && (
            <button
              onClick={clearFilters}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Contacts Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left w-10">
                  <input
                    type="checkbox"
                    checked={
                      contacts.length > 0 && contacts.every((c) => selectedIds.includes(c.id))
                    }
                    onChange={toggleAllVisible}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </th>
                <th className="px-4 py-3 text-left font-semibold">Contact & Phone</th>
                <th className="px-4 py-3 text-left font-semibold">Zone / District</th>
                <th className="px-4 py-3 text-left font-semibold">Assembly</th>
                <th className="px-4 py-3 text-left font-semibold">Wing & Body</th>
                <th className="px-4 py-3 text-left font-semibold">Designation</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-slate-400">
                    Loading contacts...
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-700">No contacts found</div>
                    <p className="text-xs text-slate-400 mt-1">
                      Add a WhatsApp number manually or bulk import from `mobile numbers-1.xlsx`
                    </p>
                  </td>
                </tr>
              ) : (
                contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleOne(c.id)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{c.name || '—'}</div>
                      <div className="font-mono text-xs text-emerald-700 font-medium">
                        {c.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-800">{c.district || '—'}</div>
                      <div className="text-slate-400">{c.zone || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{c.assembly || '—'}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="text-slate-800 font-medium">{c.wing || '—'}</div>
                      {c.body && <div className="text-slate-400">{c.body}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="text-slate-800 font-medium">{c.designation || '—'}</div>
                      {c.designation_local && (
                        <div className="text-slate-400">{c.designation_local}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {c.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">
                          <XCircle className="w-3 h-3" /> Opted Out
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingContact(c);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                          title="Edit contact"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete contact"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 text-xs text-slate-600">
          <div>
            Showing <span className="font-semibold text-slate-900">{contacts.length}</span> of{' '}
            <span className="font-semibold text-slate-900">{total.toLocaleString()}</span> contacts
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1 font-medium"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="px-2 font-semibold text-slate-800">
              Page {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1 font-medium"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <ContactModal
        open={modalOpen}
        contact={editingContact}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveContact}
      />
    </div>
  );
};

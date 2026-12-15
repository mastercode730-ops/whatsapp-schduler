import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [workspaceFiles, setWorkspaceFiles] = useState<{ name: string; size: number }[]>([]);
  const [selectedWorkspaceFile, setSelectedWorkspaceFile] = useState<string>('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [defaultTag, setDefaultTag] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSummary(null);
    setError('');
    setPreview(null);
    setUploadedFile(null);
    setSelectedWorkspaceFile('');

    api
      .getWorkspaceExcel()
      .then((res) => {
        setWorkspaceFiles(res.files || []);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSelectWorkspace = async (fileName: string) => {
    setUploadedFile(null);
    setSelectedWorkspaceFile(fileName);
    setError('');
    setSummary(null);
    setLoadingPreview(true);
    try {
      const res = await api.getWorkspaceExcel(fileName);
      setPreview(res.preview);
    } catch (err: any) {
      setError(err.message || 'Failed to read Excel file');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setSelectedWorkspaceFile('');
    setUploadedFile(file);
    setError('');
    setSummary(null);
    setLoadingPreview(true);
    try {
      const res = await api.previewUploadedExcel(file);
      setPreview(res);
    } catch (err: any) {
      setError(err.message || 'Failed to parse uploaded file');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setError('');
    try {
      let res;
      if (selectedWorkspaceFile) {
        res = await api.importWorkspaceExcel({
          fileName: selectedWorkspaceFile,
          sheetName: preview?.activeSheet,
          duplicateMode,
          defaultTag,
        });
      } else if (uploadedFile) {
        res = await api.importUploadedExcel(uploadedFile, {
          sheetName: preview?.activeSheet,
          duplicateMode,
          defaultTag,
        });
      } else {
        throw new Error('Select or upload an Excel file first');
      }
      setSummary(res.summary);
      onImported();
    } catch (err: any) {
      setError(err.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Bulk Import WhatsApp Numbers</h2>
              <p className="text-xs text-slate-500">
                Supports .xlsx, .xls, and .csv — auto-normalizes scientific notation & Indian/international numbers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {summary ? (
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-slate-900">Bulk Import Completed!</h3>
                <p className="text-sm text-slate-600">
                  Processed <span className="font-semibold">{summary.totalRows.toLocaleString()}</span> rows from sheet{' '}
                  <span className="font-semibold">{summary.sheet}</span>
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
                <div className="bg-white rounded-xl p-3 border border-emerald-100">
                  <div className="text-2xl font-bold text-emerald-600">
                    {summary.inserted.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">New Added</div>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-100">
                  <div className="text-2xl font-bold text-sky-600">
                    {summary.updated.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">Updated</div>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-100">
                  <div className="text-2xl font-bold text-amber-600">
                    {summary.skippedBlankOrInvalid.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">Blank / Invalid</div>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-100">
                  <div className="text-2xl font-bold text-slate-600">
                    {summary.skippedDuplicate.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">Duplicates Skipped</div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Done & View Contacts
              </button>
            </div>
          ) : (
            <>
              {/* Workspace Excel Quick-Pick */}
              {workspaceFiles.length > 0 && (
                <div className="rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    Detected in Workspace Folder (1-Click Import)
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {workspaceFiles.map((f) => {
                      const isSelected = selectedWorkspaceFile === f.name;
                      return (
                        <button
                          key={f.name}
                          type="button"
                          onClick={() => handleSelectWorkspace(f.name)}
                          className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-left transition-all ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                              : 'bg-white text-slate-800 border-emerald-200 hover:border-emerald-400'
                          }`}
                        >
                          <FileSpreadsheet className="w-4 h-4 shrink-0" />
                          <div>
                            <div className="text-sm font-semibold">{f.name}</div>
                            <div
                              className={`text-[11px] ${
                                isSelected ? 'text-emerald-100' : 'text-slate-500'
                              }`}
                            >
                              {(f.size / (1024 * 1024)).toFixed(2)} MB
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Or Upload New Excel */}
              <label className="block border-2 border-dashed border-slate-300 hover:border-emerald-400 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50">
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                />
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-700">
                  {uploadedFile
                    ? `Selected: ${uploadedFile.name}`
                    : 'Click to upload any .xlsx, .xls, or .csv file'}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Auto-maps Phone, Name, Zone, District, Assembly, Body, Wing & Designation columns
                </div>
              </label>

              {loadingPreview && (
                <div className="flex items-center justify-center py-8 gap-2 text-sm text-slate-600">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  Parsing Excel workbook & normalizing phone numbers...
                </div>
              )}

              {/* Preview Table */}
              {preview && !loadingPreview && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div className="text-sm">
                      <span className="font-bold text-slate-900">
                        {preview.totalRows.toLocaleString()}
                      </span>{' '}
                      <span className="text-slate-600">rows found in sheet</span>{' '}
                      <span className="font-semibold text-emerald-700">{preview.activeSheet}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={duplicateMode}
                        onChange={(e) => setDuplicateMode(e.target.value as any)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-medium"
                      >
                        <option value="skip">Duplicates: Skip smoothly (Recommended)</option>
                        <option value="update">Duplicates: Update existing</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Optional tag (e.g. batch-1)"
                        value={defaultTag}
                        onChange={(e) => setDefaultTag(e.target.value)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white w-44"
                      />
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 text-left">Row</th>
                          <th className="px-3 py-2 text-left">Normalized Phone</th>
                          <th className="px-3 py-2 text-left">Zone</th>
                          <th className="px-3 py-2 text-left">District</th>
                          <th className="px-3 py-2 text-left">Assembly</th>
                          <th className="px-3 py-2 text-left">Wing</th>
                          <th className="px-3 py-2 text-left">Designation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.sample.map((row: any) => (
                          <tr key={row.rowNumber} className={row.valid ? '' : 'bg-amber-50/60'}>
                            <td className="px-3 py-2 text-slate-400">#{row.rowNumber}</td>
                            <td className="px-3 py-2 font-mono font-medium">
                              {row.valid ? (
                                <span className="text-emerald-700">{row.phone}</span>
                              ) : (
                                <span className="text-amber-600">Blank / Invalid</span>
                              )}
                            </td>
                            <td className="px-3 py-2">{row.zone || '—'}</td>
                            <td className="px-3 py-2">{row.district || '—'}</td>
                            <td className="px-3 py-2">{row.assembly || '—'}</td>
                            <td className="px-3 py-2">{row.wing || '—'}</td>
                            <td className="px-3 py-2">{row.designation || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {!summary && (
          <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!preview || importing}
              onClick={handleImport}
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing {preview?.totalRows?.toLocaleString()} rows...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Import {preview ? `${preview.totalRows.toLocaleString()} Rows` : 'Contacts'}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

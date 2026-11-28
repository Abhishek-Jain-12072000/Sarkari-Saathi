import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Square,
  Download,
  Save,
  Send,
  Trash2,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ListChecks,
} from 'lucide-react';
import {
  ApplicationStatus,
  DraftApplicationRecord,
  DraftApplicationSeed,
  LanguageCode,
} from '../types/sarkari';
import { SEED_SCHEMES, getApplyStepsForScheme } from '../data/seedSchemes';

interface ApplicationDrawerViewProps {
  activeSeed: DraftApplicationSeed | null;
  savedApplications: DraftApplicationRecord[];
  language: LanguageCode;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSaveNewDraft: (seed: DraftApplicationSeed) => Promise<string>;
  onUpdateDraft: (
    applicationId: string,
    patch: Partial<
      Pick<
        DraftApplicationRecord,
        | 'applicantName'
        | 'state'
        | 'district'
        | 'annualIncomeInr'
        | 'landHectares'
        | 'category'
        | 'language'
        | 'status'
        | 'documentChecklist'
        | 'notes'
      >
    >
  ) => Promise<void>;
  onDeleteDraft: (applicationId: string) => Promise<void>;
  onSelectSeed: (seed: DraftApplicationSeed | null) => void;
}

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Draft Saved',
  ready_to_submit: 'Ready to Submit',
  submitted: 'Submitted (Locked)',
};

export function ApplicationDrawerView({
  activeSeed,
  savedApplications,
  language,
  isSignedIn,
  onSignIn,
  onSaveNewDraft,
  onUpdateDraft,
  onDeleteDraft,
  onSelectSeed,
}: ApplicationDrawerViewProps) {
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [formState, setFormState] = useState<DraftApplicationSeed | null>(activeSeed);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (activeSeed) {
      setSelectedAppId(null);
      setFormState(activeSeed);
      const initialChecked: Record<string, boolean> = {};
      activeSeed.documentChecklist.forEach((d) => {
        initialChecked[d] = false;
      });
      setCheckedDocs(initialChecked);
      setFeedback(null);
    }
  }, [activeSeed]);

  const activeSavedRecord = useMemoRecord(savedApplications, selectedAppId);

  const loadSavedRecord = (record: DraftApplicationRecord) => {
    onSelectSeed(null);
    setSelectedAppId(record.applicationId);
    setFormState({
      schemeId: record.schemeId,
      schemeName: record.schemeName,
      applicantName: record.applicantName,
      state: record.state,
      district: record.district,
      annualIncomeInr: record.annualIncomeInr,
      landHectares: record.landHectares,
      category: record.category,
      documentChecklist: record.documentChecklist,
      notes: record.notes,
    });
    const init: Record<string, boolean> = {};
    record.documentChecklist.forEach((docLabel) => {
      init[docLabel] = docLabel.startsWith('[Ready] ');
    });
    setCheckedDocs(init);
    setFeedback(null);
  };

  const toggleDoc = (rawLabel: string) => {
    if (activeSavedRecord?.status === 'submitted') return;
    setCheckedDocs((prev) => ({ ...prev, [rawLabel]: !prev[rawLabel] }));
  };

  const buildChecklistArray = (docs: string[]) =>
    docs.map((item) => {
      const clean = item.replace(/^\[Ready\]\s*/, '');
      return checkedDocs[item] ? `[Ready] ${clean}` : clean;
    });

  const handleSave = async (nextStatus?: ApplicationStatus) => {
    if (!formState) return;
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const checklistPayload = buildChecklistArray(formState.documentChecklist);
      if (selectedAppId && activeSavedRecord) {
        await onUpdateDraft(selectedAppId, {
          applicantName: formState.applicantName,
          state: formState.state,
          district: formState.district,
          annualIncomeInr: formState.annualIncomeInr,
          landHectares: formState.landHectares,
          category: formState.category,
          language,
          status: nextStatus ?? activeSavedRecord.status,
          documentChecklist: checklistPayload,
          notes: formState.notes,
        });
        setFeedback({ type: 'success', message: 'Application changes saved to Firestore.' });
      } else {
        const newId = await onSaveNewDraft({
          ...formState,
          documentChecklist: checklistPayload,
        });
        setSelectedAppId(newId);
        onSelectSeed(null);
        setFeedback({ type: 'success', message: 'Draft application saved to your Firestore account.' });
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Could not save application.';
      setFeedback({
        type: 'error',
        message: rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('Missing or insufficient permissions')
          ? 'This scheme is not yet in the saved Firestore catalog. Use "Download Summary" above to save a copy of your application draft.'
          : rawMsg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSummary = () => {
    if (!formState) return;
    const lines = [
      'SARKARI SAATHI — DRAFT SCHEME APPLICATION SUMMARY',
      '==================================================',
      `Scheme: ${formState.schemeName} (${formState.schemeId})`,
      `Applicant Name: ${formState.applicantName}`,
      `State / District: ${formState.state}${formState.district ? `, ${formState.district}` : ''}`,
      `Annual Household Income: Rs ${formState.annualIncomeInr.toLocaleString('en-IN')}`,
      `Cultivable Landholding: ${formState.landHectares} hectares`,
      `Citizen Category: ${formState.category}`,
      '',
      'DOCUMENT CHECKLIST:',
      ...formState.documentChecklist.map((d) => {
        const clean = d.replace(/^\[Ready\]\s*/, '');
        const ready = checkedDocs[d] || d.startsWith('[Ready] ');
        return `  [${ready ? 'x' : ' '}] ${clean}`;
      }),
      '',
      'SUBMISSION NOTES:',
      formState.notes || 'Verify details on the official government portal before final submission.',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${formState.schemeId}-application-draft.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const isLocked = activeSavedRecord?.status === 'submitted';

  return (
    <section className="space-y-6">
      <div className="pb-5 border-b border-[#E5DFD5] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#B45309] mb-1">
            Pre-Filled Application &amp; Document Checklist
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2547]">
            Citizen Application Workspace
          </h2>
        </div>

        {!isSignedIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F2547] rounded-lg hover:bg-[#1A365D] transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google to Sync Drafts
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E5DFD5] rounded-xl p-4 sm:p-5 text-xs text-[#475569] leading-relaxed">
        <span className="font-semibold text-[#0F2547]">Why prepare a Draft?</span> Official
        government portals require Aadhaar OTP or biometric verification at a Common Service Centre
        (CSC). Your Draft organizes verified figures from your documents, checks off required papers
        so nothing is missed, and gives you a downloadable sheet plus step-by-step instructions to
        submit smoothly on the official `.gov.in` portal.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-white border border-[#E5DFD5] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F2547]">Saved Drafts in Firestore</h3>
            <span className="font-mono-tabular text-xs text-[#64748B]">
              {savedApplications.length}
            </span>
          </div>

          {!isSignedIn ? (
            <p className="text-xs text-[#475569] leading-relaxed">
              Sign in with Google to store and revisit drafted scheme applications across sessions.
            </p>
          ) : savedApplications.length === 0 ? (
            <p className="text-xs text-[#64748B] leading-relaxed">
              No saved applications yet. Ask Sarkari Saathi to check eligibility or select a scheme
              from the catalog to draft one.
            </p>
          ) : (
            <div className="divide-y divide-[#F1EDE6]">
              {savedApplications.map((item) => {
                const selected = selectedAppId === item.applicationId;
                return (
                  <div key={item.applicationId} className="py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => loadSavedRecord(item)}
                      className={`w-full text-left rounded-lg p-2.5 transition-colors ${
                        selected ? 'bg-[#FFF7F0]' : 'hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#0F2547] truncate">
                        {item.schemeName}
                      </div>
                      <div className="text-xs text-[#64748B] mt-1 flex items-center gap-1.5">
                        <span className="truncate">{item.applicantName}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.status === 'submitted'
                              ? 'text-[#1E7D4B] font-medium'
                              : 'text-[#B45309]'
                          }
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <div className="lg:col-span-8 bg-white border border-[#E5DFD5] rounded-xl p-6">
          {!formState ? (
            <div className="py-12 text-center max-w-md mx-auto">
              <FileText className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[#0F2547] mb-2">
                No application selected
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Ask the voice assistant a question, upload a document photo, or click{' '}
                <span className="font-medium text-[#0F2547]">Draft Form</span> on any scheme in the
                catalog to pre-fill your application here.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#F1EDE6]">
                <div>
                  <div className="text-xs text-[#64748B] mb-1">
                    Scheme ID: <span className="font-mono-tabular">{formState.schemeId}</span>
                    {activeSavedRecord && (
                      <>
                        {' · '}
                        <span className="text-[#1E7D4B] font-medium">
                          {STATUS_LABELS[activeSavedRecord.status]}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-xl font-semibold text-[#0F2547]">{formState.schemeName}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(formState.officialPortal ||
                    SEED_SCHEMES.find((s) => s.schemeId === formState.schemeId)?.officialPortal) && (
                    <a
                      href={
                        formState.officialPortal ||
                        SEED_SCHEMES.find((s) => s.schemeId === formState.schemeId)!.officialPortal
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0"
                    >
                      Apply on Official Portal
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadSummary}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Summary
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#334155]">
                  Applicant Full Name
                  <input
                    type="text"
                    disabled={isLocked}
                    value={formState.applicantName}
                    onChange={(e) =>
                      setFormState({ ...formState, applicantName: e.target.value })
                    }
                    className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  Citizen Category
                  <input
                    type="text"
                    disabled={isLocked}
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  State / UT
                  <input
                    type="text"
                    disabled={isLocked}
                    value={formState.state}
                    onChange={(e) => setFormState({ ...formState, state: e.target.value })}
                    className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  District
                  <input
                    type="text"
                    disabled={isLocked}
                    value={formState.district}
                    onChange={(e) => setFormState({ ...formState, district: e.target.value })}
                    className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  Annual Family Income (INR)
                  <input
                    type="number"
                    min={0}
                    disabled={isLocked}
                    value={formState.annualIncomeInr}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        annualIncomeInr: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1.5 w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  Cultivable Landholding (Hectares)
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    disabled={isLocked}
                    value={formState.landHectares}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        landHectares: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1.5 w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                  />
                </label>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#0F2547] mb-2.5">
                  Supporting Document Checklist (Check off documents you have ready)
                </h4>
                <div className="space-y-2">
                  {formState.documentChecklist.map((rawDoc) => {
                    const cleanLabel = rawDoc.replace(/^\[Ready\]\s*/, '');
                    const isChecked = Boolean(checkedDocs[rawDoc]);
                    return (
                      <button
                        key={rawDoc}
                        type="button"
                        disabled={isLocked}
                        onClick={() => toggleDoc(rawDoc)}
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left text-sm rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] hover:border-[#0F2547] transition-colors disabled:opacity-70"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-[#1E7D4B] shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        )}
                        <span className={isChecked ? 'text-[#0F2547] font-medium' : 'text-[#334155]'}>
                          {cleanLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block text-xs font-medium text-[#334155]">
                Citizen &amp; Verification Notes
                <textarea
                  rows={3}
                  disabled={isLocked}
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] disabled:bg-[#FAF8F5]"
                />
              </label>

              <div className="bg-[#FAF8F5] border border-[#EAE4DA] rounded-lg p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2547]">
                  <ListChecks className="w-3.5 h-3.5 text-[#1E7D4B]" />
                  Steps to Submit This Application
                </div>
                <ol className="text-xs text-[#475569] space-y-1.5">
                  {(formState.applySteps && formState.applySteps.length > 0
                    ? formState.applySteps
                    : getApplyStepsForScheme(
                        SEED_SCHEMES.find((s) => s.schemeId === formState.schemeId) ?? {
                          schemeId: formState.schemeId,
                          name: formState.schemeName,
                          category: 'farming',
                          ministry: '',
                          benefitSummary: '',
                          benefitAmountInr: 0,
                          maxIncomeInr: 0,
                          maxLandHectares: 0,
                          eligibilitySummary: '',
                          requiredDocuments: formState.documentChecklist,
                          officialPortal: formState.officialPortal || 'https://www.myscheme.gov.in',
                          stateScope: formState.state || 'All India',
                        }
                      )
                  ).map((step, idx) => (
                    <li key={`${idx}-${step.slice(0, 15)}`} className="flex items-start gap-2">
                      <span className="font-mono-tabular font-semibold text-[#E87722] shrink-0">
                        {idx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {feedback && (
                <div
                  className={`flex items-center gap-2 text-xs font-medium px-3.5 py-2.5 rounded-lg border ${
                    feedback.type === 'error'
                      ? 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
                      : 'text-[#1E7D4B] bg-[#ECFDF5] border-[#BBF7D0]'
                  }`}
                >
                  {feedback.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1EDE6]">
                {selectedAppId && activeSavedRecord ? (
                  confirmDeleteId === selectedAppId ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#B91C1C]">Delete this draft?</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteDraft(selectedAppId);
                          setSelectedAppId(null);
                          setFormState(null);
                          setConfirmDeleteId(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#B91C1C] rounded-lg"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#D8D0C4] rounded-lg"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedAppId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Draft
                    </button>
                  )
                ) : (
                  <div />
                )}

                {!isLocked && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      {isSignedIn ? 'Save to Firestore' : 'Sign In & Save Draft'}
                    </button>

                    {selectedAppId && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave('submitted')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Finalize Application
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function useMemoRecord(records: DraftApplicationRecord[], id: string | null) {
  if (!id) return null;
  return records.find((r) => r.applicationId === id) ?? null;
}

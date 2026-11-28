import { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  FileCheck2,
  Database,
  Loader2,
  ArrowUpRight,
  ListChecks,
  Globe,
  X,
  Plus,
} from 'lucide-react';
import { SchemeCategory, SchemeRecord } from '../types/sarkari';
import { getApplyStepsForScheme } from '../data/seedSchemes';

interface SchemeCatalogViewProps {
  schemes: SchemeRecord[];
  loading: boolean;
  isAdmin: boolean;
  isFirestoreSeeded: boolean;
  onSeedCatalog: () => Promise<void>;
  onDraftFromScheme: (scheme: SchemeRecord) => void;
  onAskAboutScheme: (scheme: SchemeRecord) => void;
}

const CATEGORIES: Array<{ id: 'all' | SchemeCategory; label: string }> = [
  { id: 'all', label: 'All Schemes' },
  { id: 'farming', label: 'Farming' },
  { id: 'education', label: 'Education' },
  { id: 'health', label: 'Health' },
  { id: 'pension', label: 'Pension' },
];

export function SchemeCatalogView({
  schemes,
  loading,
  isAdmin,
  isFirestoreSeeded,
  onSeedCatalog,
  onDraftFromScheme,
  onAskAboutScheme,
}: SchemeCatalogViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | SchemeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [extraSchemes, setExtraSchemes] = useState<SchemeRecord[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activeApplyScheme, setActiveApplyScheme] = useState<SchemeRecord | null>(null);

  const combinedSchemes = useMemo(() => {
    const map = new Map<string, SchemeRecord>();
    for (const s of schemes) map.set(s.schemeId, s);
    for (const s of extraSchemes) {
      if (!map.has(s.schemeId)) map.set(s.schemeId, s);
    }
    return Array.from(map.values());
  }, [schemes, extraSchemes]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedSchemes.filter((s) => {
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.ministry.toLowerCase().includes(q) ||
        s.benefitSummary.toLowerCase().includes(q) ||
        s.eligibilitySummary.toLowerCase().includes(q) ||
        s.stateScope.toLowerCase().includes(q)
      );
    });
  }, [combinedSchemes, selectedCategory, searchQuery]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const handleLoadMoreLive = async (customQuery?: string) => {
    setLoadingMore(true);
    setSearchError(null);
    try {
      const resp = await fetch('/api/schemes/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: customQuery ?? searchQuery.trim(),
          category: selectedCategory,
          existingIds: combinedSchemes.map((s) => s.schemeId),
          existingNames: combinedSchemes.map((s) => s.name),
        }),
      });
      const data = (await resp.json()) as { schemes?: SchemeRecord[]; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not load additional schemes.');
      }
      if (!data.schemes || data.schemes.length === 0) {
        setSearchError('No additional matching schemes found right now. Try another search term.');
      } else {
        setExtraSchemes((prev) => [...prev, ...data.schemes!]);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Live scheme search failed.');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E5DFD5]">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#B45309] mb-1">
            Verified Central &amp; State Welfare Directory · {combinedSchemes.length} Schemes Loaded
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2547]">
            Indian Government Welfare Schemes
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#D8D0C4] bg-white text-[#0F2547] hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {seeding ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Database className="w-3.5 h-3.5 text-[#1E7D4B]" />
              )}
              {!isFirestoreSeeded
                ? 'Initialize Schemes in Firestore'
                : 'Sync Catalog to Firestore'}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAE1] rounded-lg overflow-x-auto max-w-full">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-white text-[#0F2547] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F2547]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (filtered.length === 0 && searchQuery.trim()) {
              handleLoadMoreLive(searchQuery.trim());
            }
          }}
          className="flex items-center gap-2 w-full md:w-auto"
        >
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter or search state/central schemes..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-[#D8D0C4] rounded-lg text-[#0F2547] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F2547]"
            />
          </div>
          {searchQuery.trim() && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => handleLoadMoreLive(searchQuery.trim())}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2547] rounded-lg hover:bg-[#1A365D] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {loadingMore ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              Search .gov.in
            </button>
          )}
        </form>
      </div>

      {searchError && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-2.5 rounded-lg text-xs">
          {searchError}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-3 animate-pulse"
            >
              <div className="h-3 w-40 bg-[#EFEAE1] rounded" />
              <div className="h-6 w-3/4 bg-[#EFEAE1] rounded" />
              <div className="h-4 w-full bg-[#EFEAE1] rounded" />
              <div className="h-4 w-5/6 bg-[#EFEAE1] rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E5DFD5] rounded-xl p-8 text-center">
          <p className="text-sm text-[#475569] mb-4">
            No schemes in the current list matched &ldquo;{searchQuery.trim() || selectedCategory}&rdquo;.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => handleLoadMoreLive(searchQuery.trim())}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors disabled:opacity-50"
            >
              {loadingMore ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              Load Live .gov.in Schemes{searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
            >
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((scheme) => (
              <article
                key={scheme.schemeId}
                className="bg-white border border-[#E5DFD5] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#64748B] mb-2">
                    <span className="capitalize font-medium text-[#1E7D4B]">{scheme.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{scheme.ministry}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">{scheme.stateScope}</span>
                    {scheme.isLiveSearchResult && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#B45309] font-medium shrink-0">Live .gov.in</span>
                      </>
                    )}
                  </div>

                  <h3 className="text-lg font-semibold text-[#0F2547] mb-2">{scheme.name}</h3>
                  <p className="text-sm text-[#334155] leading-relaxed mb-4">
                    {scheme.benefitSummary}
                  </p>

                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#F1EDE6] text-xs mb-4">
                    <div>
                      <div className="text-[#64748B]">Benefit</div>
                      <div className="font-mono-tabular font-semibold text-[#0F2547] mt-0.5">
                        {scheme.benefitAmountInr > 0
                          ? `₹${scheme.benefitAmountInr.toLocaleString('en-IN')}`
                          : 'Subsidy / Aid'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Income Cap</div>
                      <div className="font-mono-tabular font-semibold text-[#0F2547] mt-0.5">
                        {scheme.maxIncomeInr > 0
                          ? `≤ ₹${scheme.maxIncomeInr.toLocaleString('en-IN')}`
                          : 'No Income Cap'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Land Cap</div>
                      <div className="font-mono-tabular font-semibold text-[#0F2547] mt-0.5">
                        {scheme.maxLandHectares > 0 ? `≤ ${scheme.maxLandHectares} ha` : 'N/A'}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#475569] leading-relaxed mb-3">
                    {scheme.eligibilitySummary}
                  </p>

                  <div>
                    <div className="text-xs font-medium text-[#0F2547] mb-1.5 flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-[#1E7D4B]" />
                      Required Documents
                    </div>
                    <ul className="text-xs text-[#475569] space-y-1">
                      {scheme.requiredDocuments.map((docName) => (
                        <li key={docName} className="flex items-start gap-2">
                          <span className="text-[#94A3B8]" aria-hidden="true">
                            —
                          </span>
                          <span>{docName}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#F1EDE6]">
                  <button
                    type="button"
                    onClick={() => setActiveApplyScheme(scheme)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E7D4B] bg-[#ECFDF5] border border-[#BBF7D0] rounded-lg hover:bg-[#D1FAE5] transition-colors whitespace-nowrap shrink-0"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    Apply &amp; Steps
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAskAboutScheme(scheme)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0"
                    >
                      Ask Agent
                    </button>
                    <button
                      type="button"
                      onClick={() => onDraftFromScheme(scheme)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2547] rounded-lg hover:bg-[#1A365D] transition-colors whitespace-nowrap shrink-0"
                    >
                      Draft Form
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-[#E5DFD5] rounded-xl p-5">
            <div>
              <h3 className="text-sm font-semibold text-[#0F2547]">
                Need more Central or State Government schemes?
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Load additional verified schemes directly from official `.gov.in` and
                `myscheme.gov.in` portals for the selected category or search query.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => handleLoadMoreLive()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Searching .gov.in...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Load More Live Schemes
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* Step-by-Step Application Guide Modal */}
      {activeApplyScheme && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2547]/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-guide-title"
        >
          <div className="bg-white border border-[#E5DFD5] rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-lg">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1EDE6]">
              <div>
                <p className="text-xs font-medium text-[#1E7D4B] mb-1">
                  Step-by-Step Official Application Guide
                </p>
                <h3 id="apply-guide-title" className="font-display text-xl font-bold text-[#0F2547]">
                  {activeApplyScheme.name}
                </h3>
                <p className="text-xs text-[#64748B] mt-1">{activeApplyScheme.ministry}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveApplyScheme(null)}
                aria-label="Close application guide"
                className="p-1.5 text-[#64748B] hover:text-[#0F2547] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-[#0F2547] mb-3">
                How to Apply (Online Portal or Village CSC Center)
              </h4>
              <ol className="space-y-3">
                {getApplyStepsForScheme(activeApplyScheme).map((stepText, index) => (
                  <li key={`${index}-${stepText.slice(0, 20)}`} className="flex items-start gap-3 text-sm text-[#334155]">
                    <span className="font-mono-tabular text-xs font-semibold text-[#E87722] bg-[#FFF7F0] border border-[#FED7AA] w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <span className="leading-relaxed">{stepText}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="bg-[#FAF8F5] border border-[#EAE4DA] rounded-lg p-4">
              <div className="text-xs font-semibold text-[#0F2547] mb-2">
                Documents to Keep Ready Before Applying
              </div>
              <ul className="text-xs text-[#475569] space-y-1">
                {activeApplyScheme.requiredDocuments.map((docItem) => (
                  <li key={docItem} className="flex items-start gap-2">
                    <span className="text-[#1E7D4B]" aria-hidden="true">
                      ✓
                    </span>
                    <span>{docItem}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1EDE6]">
              <button
                type="button"
                onClick={() => {
                  const chosen = activeApplyScheme;
                  setActiveApplyScheme(null);
                  onDraftFromScheme(chosen);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                Prepare Pre-Filled Draft First
              </button>

              <a
                href={activeApplyScheme.officialPortal}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors"
              >
                Open Official Portal to Apply
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

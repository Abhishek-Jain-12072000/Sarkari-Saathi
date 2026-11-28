import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Upload,
  Send,
  Volume2,
  Loader2,
  X,
  FileCheck2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  History,
  ExternalLink,
  Sprout,
  GraduationCap,
  HeartPulse,
  ShieldCheck,
  LayoutGrid,
  MessageSquareText,
} from 'lucide-react';
import { auth, googleProvider, ADMIN_EMAIL, testFirestoreConnection } from './lib/firebase';
import {
  createDraftApplication,
  recordUserActivity,
  removeDraftApplication,
  saveCitizenSession,
  seedSchemesCatalog,
  subscribeSchemes,
  subscribeUserApplications,
  subscribeUserSessions,
  updateDraftApplication,
} from './lib/firestoreService';
import { LOCALES, QuickPreset } from './data/locales';
import { SEED_SCHEMES } from './data/seedSchemes';
import {
  AgentConsultResponse,
  ChatTurn,
  CitizenSessionRecord,
  DraftApplicationRecord,
  DraftApplicationSeed,
  EvaluatedSchemeMatch,
  LanguageCode,
  SchemeRecord,
} from './types/sarkari';
import { VoiceRecorderButton } from './components/VoiceRecorderButton';
import { SchemeCatalogView } from './components/SchemeCatalogView';
import { ApplicationDrawerView } from './components/ApplicationDrawerView';
import { HowItWorksSection } from './components/HowItWorksSection';
import { AdminDashboardView } from './components/AdminDashboardView';
import { FormattedAnswer } from './components/FormattedAnswer';
import {
  SchemeSearchProgressCard,
  getShortStageButtonLabel,
  type SearchStageId,
} from './components/SchemeSearchProgressCard';
import { LiveChatView } from './components/LiveChatView';

type ActiveTab = 'assistant' | 'schemes' | 'applications' | 'how-it-works' | 'admin';
type CitizenUiMode = 'standard' | 'live-chat';

const SAMPLE_RATION_CARD_PATH = '/src/assets/images/sample_ration_card_1795760415230.jpg';
const SAMPLE_LAND_RECORD_PATH = '/src/assets/images/sample_land_record_1795760415474.jpg';

const STATUS_TEXT: Record<EvaluatedSchemeMatch['eligibilityStatus'], string> = {
  eligible: 'Eligible',
  likely_eligible: 'Likely Eligible',
  needs_verification: 'Needs Verification',
  not_eligible: 'Not Eligible',
};

const PRESET_ICONS: Record<QuickPreset['id'], typeof Sprout> = {
  farmer: Sprout,
  student: GraduationCap,
  health: HeartPulse,
  senior: ShieldCheck,
};

function getOrCreateVisitorId(): string {
  try {
    const existing = window.sessionStorage.getItem('sarkari_saathi_vid');
    if (existing) return existing;
    const generated = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem('sarkari_saathi_vid', generated);
    return generated;
  } catch {
    return `v-${Date.now().toString(36)}`;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('assistant');
  const [uiMode, setUiMode] = useState<CitizenUiMode>('live-chat');
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [schemes, setSchemes] = useState<SchemeRecord[]>([]);
  const [schemesLoading, setSchemesLoading] = useState(true);
  const [sessions, setSessions] = useState<CitizenSessionRecord[]>([]);
  const [applications, setApplications] = useState<DraftApplicationRecord[]>([]);

  const [queryText, setQueryText] = useState('');
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    label: string;
  } | null>(null);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [consulting, setConsulting] = useState(false);
  const [searchProgress, setSearchProgress] = useState<{
    stage: SearchStageId;
    hasDocument: boolean;
    sourcesCount: number;
    matchedCount: number;
    matchedNames: string[];
  }>({
    stage: 'reading',
    hasDocument: false,
    sourcesCount: 0,
    matchedCount: 0,
    matchedNames: [],
  });
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [firestoreBanner, setFirestoreBanner] = useState<string | null>(null);

  const [latestMatches, setLatestMatches] = useState<EvaluatedSchemeMatch[]>([]);
  const [activeDraftSeed, setActiveDraftSeed] = useState<DraftApplicationSeed | null>(null);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [ttsLoadingTurnId, setTtsLoadingTurnId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const playbackSeqRef = useRef(0);
  const playingTurnIdRef = useRef<string | null>(null);
  playingTurnIdRef.current = playingTurnId;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const progressCardRef = useRef<HTMLDivElement | null>(null);
  const autoSeededRef = useRef(false);

  const visitorId = useMemo(() => getOrCreateVisitorId(), []);

  const isAdmin = Boolean(
    user && user.email === ADMIN_EMAIL && user.emailVerified
  );
  const locale = LOCALES[language];

  useEffect(() => {
    testFirestoreConnection().then((res) => {
      if (res.offline) {
        setFirestoreBanner('Network connection to the scheme service appears offline.');
      }
    });

    const unsubSchemes = subscribeSchemes(
      (items) => {
        setSchemes(items);
        setSchemesLoading(false);
      },
      (err) => {
        setSchemesLoading(false);
        setFirestoreBanner(err.message);
      }
    );

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });

    return () => {
      unsubSchemes();
      unsubAuth();
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
        audioObjectUrlRef.current = null;
      }
    };
  }, []);

  // Quiet presence heartbeat so Admin dashboard sees active public & signed-in visitors
  useEffect(() => {
    const sendPing = () => {
      fetch('/api/analytics/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId,
          language,
          isSignedIn: Boolean(user),
        }),
      }).catch(() => {});
    };

    sendPing();
    const intervalId = window.setInterval(sendPing, 60000);
    return () => window.clearInterval(intervalId);
  }, [visitorId, language, user]);

  // Record signed-in citizen activity in Firestore
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !user.email) return;
    recordUserActivity({
      uid: user.uid,
      displayName: user.displayName || user.email.split('@')[0] || 'Citizen User',
      email: user.email,
      language,
      incrementConsultations: false,
    }).catch(() => {});
  }, [authReady, user, language]);

  // Dedicated Admin Portal: lock admin exclusively to the Admin section; redirect public users away
  useEffect(() => {
    if (isAdmin) {
      setActiveTab('admin');
    } else if (activeTab === 'admin') {
      setActiveTab('assistant');
    }
  }, [activeTab, isAdmin]);

  useEffect(() => {
    if (!authReady || !user) {
      setSessions([]);
      setApplications([]);
      return;
    }

    const unsubSessions = subscribeUserSessions(
      user.uid,
      (rows) => setSessions(rows),
      (err) => setFirestoreBanner(err.message)
    );

    const unsubApps = subscribeUserApplications(
      user.uid,
      (rows) => setApplications(rows),
      (err) => setFirestoreBanner(err.message)
    );

    return () => {
      unsubSessions();
      unsubApps();
    };
  }, [authReady, user]);

  useEffect(() => {
    if (
      authReady &&
      isAdmin &&
      !schemesLoading &&
      schemes.length === 0 &&
      !autoSeededRef.current
    ) {
      autoSeededRef.current = true;
      seedSchemesCatalog().catch((err) => {
        setFirestoreBanner(err instanceof Error ? err.message : String(err));
      });
    }
  }, [authReady, isAdmin, schemesLoading, schemes.length]);

  const handleSignIn = async () => {
    setErrorBanner(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorBanner('Please upload an image file (JPG, PNG, or WebP) of your document.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      setAttachedImage({
        base64,
        mimeType: file.type,
        previewUrl: dataUrl,
        label: file.name,
      });
      setErrorBanner(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const loadSampleDocument = async (path: string, label: string, defaultPrompt: string) => {
    setErrorBanner(null);
    try {
      const resp = await fetch(path);
      if (!resp.ok) throw new Error('Could not load sample document image.');
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        setAttachedImage({
          base64,
          mimeType: blob.type || 'image/jpeg',
          previewUrl: dataUrl,
          label,
        });
        if (!queryText.trim()) {
          setQueryText(defaultPrompt);
        }
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not attach sample document.');
    }
  };

  const handleConsult = async (
    overrideMessage?: string,
    overrideAttachment?: { base64: string; mimeType: string; previewUrl: string; label: string } | null,
    displayText?: string
  ): Promise<AgentConsultResponse | null> => {
    const textToSend = (overrideMessage ?? queryText).trim();
    const effectiveImage = overrideAttachment !== undefined ? overrideAttachment : attachedImage;
    if (!textToSend && !effectiveImage) {
      setErrorBanner('Please tap a category, speak, type a question, or upload a document photo.');
      return null;
    }

    setErrorBanner(null);
    setConsulting(true);
    setActiveStep(2);

    const userTurnId = `u-${Date.now()}`;
    const userTurn: ChatTurn = {
      id: userTurnId,
      role: 'user',
      text:
        displayText?.trim() ||
        textToSend ||
        `Uploaded document: ${effectiveImage?.label ?? 'Document photo'}`,
      language,
      imagePreviewUrl: effectiveImage?.previewUrl,
      imageLabel: effectiveImage?.label,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historySnapshot = turns.slice(-6).map((t) => ({ role: t.role, text: t.text }));
    const imageSnapshot = effectiveImage;

    setSearchProgress({
      stage: 'reading',
      hasDocument: Boolean(imageSnapshot),
      sourcesCount: 0,
      matchedCount: 0,
      matchedNames: [],
    });

    setTurns((prev) => [...prev, userTurn]);
    if (!overrideMessage) setQueryText('');
    if (overrideAttachment === undefined) setAttachedImage(null);

    window.setTimeout(() => {
      progressCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);

    try {
      const resp = await fetch('/api/agent/consult', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/x-ndjson, application/json',
        },
        body: JSON.stringify({
          message: textToSend,
          language,
          imageBase64: imageSnapshot?.base64,
          imageMimeType: imageSnapshot?.mimeType,
          history: historySnapshot,
          visitorId,
        }),
      });

      const contentType = resp.headers.get('content-type') || '';
      let data: (AgentConsultResponse & { error?: string }) | null = null;

      if (contentType.includes('application/x-ndjson') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          const evt = JSON.parse(trimmed) as {
            event?: string;
            stage?: SearchStageId;
            hasDocument?: boolean;
            sourcesCount?: number;
            matchedCount?: number;
            matchedNames?: string[];
            data?: AgentConsultResponse;
            error?: string;
          };

          if (evt.event === 'stage' && evt.stage) {
            setSearchProgress((prev) => ({
              stage: evt.stage!,
              hasDocument: evt.hasDocument ?? prev.hasDocument,
              sourcesCount: evt.sourcesCount ?? prev.sourcesCount,
              matchedCount: evt.matchedCount ?? prev.matchedCount,
              matchedNames: evt.matchedNames ?? prev.matchedNames,
            }));
          } else if (evt.event === 'result' && evt.data) {
            data = evt.data;
          } else if (evt.event === 'error') {
            throw new Error(evt.error || 'Could not check eligibility right now.');
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            processLine(line);
          }
        }
        if (buffer.trim()) {
          processLine(buffer);
        }
      } else {
        data = (await resp.json()) as AgentConsultResponse & { error?: string };
      }

      if (!resp.ok || !data) {
        throw new Error(data?.error || 'Could not check eligibility right now.');
      }

      setActiveStep(data.draftApplication ? 3 : 2);

      const assistantTurnId = `a-${Date.now()}`;
      const assistantTurn: ChatTurn = {
        id: assistantTurnId,
        role: 'assistant',
        text: data.reply,
        language,
        extractedFacts: data.extractedFacts,
        toolTrace: data.toolTrace,
        matchedSchemes: data.matchedSchemes,
        draftApplication: data.draftApplication,
        groundingSources: data.groundingSources,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setTurns((prev) => [...prev, assistantTurn]);

      if (data.matchedSchemes && data.matchedSchemes.length > 0) {
        setLatestMatches(data.matchedSchemes);
      }
      if (data.draftApplication) {
        setActiveDraftSeed(data.draftApplication);
      }

      if (user && user.emailVerified && user.email) {
        await Promise.all([
          saveCitizenSession(user.uid, {
            language,
            title: (textToSend || imageSnapshot?.label || 'Scheme Eligibility Check').slice(0, 120),
            lastQuery: (textToSend || 'Document photo check').slice(0, 900),
            summary: data.reply.slice(0, 1900),
            matchedSchemeIds: data.matchedSchemes.map((m) => m.schemeId),
            extractedFacts: data.extractedFacts.join(' | ').slice(0, 1900),
          }),
          recordUserActivity({
            uid: user.uid,
            displayName: user.displayName || user.email.split('@')[0] || 'Citizen User',
            email: user.email,
            language,
            incrementConsultations: true,
          }),
        ]).catch(() => {});
      }
      return data;
    } catch (err) {
      setActiveStep(1);
      setErrorBanner(err instanceof Error ? err.message : 'Consultation failed.');
      return null;
    } finally {
      setConsulting(false);
    }
  };

  const getSharedAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioPlayerRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      audioPlayerRef.current = el;
    }
    return audioPlayerRef.current;
  }, []);

  const unlockAudioPlayback = useCallback(() => {
    try {
      const audio = getSharedAudioElement();
      if (!audio.paused) return;
      // Tiny valid 1-sample silent WAV played synchronously inside user click unlocks async autoplay
      audio.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      audio.muted = false;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {});
      }
    } catch {
      // ignore unlock errors
    }
  }, [getSharedAudioElement]);

  const handleStopAudio = useCallback(() => {
    playbackSeqRef.current += 1;
    if (audioPlayerRef.current) {
      audioPlayerRef.current.onended = null;
      audioPlayerRef.current.onerror = null;
      audioPlayerRef.current.pause();
    }
    setPlayingTurnId(null);
    setTtsLoadingTurnId(null);
  }, []);

  const handlePlayAudio = useCallback(
    async (turn: ChatTurn) => {
      if (playingTurnIdRef.current === turn.id && audioPlayerRef.current) {
        handleStopAudio();
        return;
      }

      handleStopAudio();
      const mySeq = ++playbackSeqRef.current;

      setTtsLoadingTurnId(turn.id);
      setErrorBanner(null);
      try {
        const resp = await fetch('/api/audio/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: turn.text, language: turn.language, visitorId }),
        });
        const data = (await resp.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };

        // User stopped audio or started another clip while TTS was generating
        if (playbackSeqRef.current !== mySeq) return;

        if (!resp.ok || !data.audioBase64) {
          throw new Error(data.error || 'Could not generate speech audio.');
        }

        // Convert base64 WAV to Blob URL for reliable cross-browser playback
        const binaryStr = window.atob(data.audioBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        const wavBlob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const objectUrl = URL.createObjectURL(wavBlob);

        if (audioObjectUrlRef.current) {
          URL.revokeObjectURL(audioObjectUrlRef.current);
        }
        audioObjectUrlRef.current = objectUrl;

        const audio = getSharedAudioElement();
        audio.pause();
        audio.src = objectUrl;
        audio.currentTime = 0;
        audio.onended = () => {
          if (playbackSeqRef.current === mySeq) {
            setPlayingTurnId(null);
          }
        };
        audio.onerror = () => {
          if (playbackSeqRef.current === mySeq) {
            setPlayingTurnId(null);
            setErrorBanner('Audio playback failed in browser. Tap Listen to retry.');
          }
        };

        setPlayingTurnId(turn.id);
        await audio.play();
      } catch (err) {
        if (playbackSeqRef.current === mySeq) {
          setPlayingTurnId(null);
          const msg = err instanceof Error ? err.message : 'Speech playback error.';
          if (/notallowed|interact|autoplay/i.test(msg)) {
            setErrorBanner('Browser paused auto-play audio — tap Listen on any reply to hear it.');
          } else {
            setErrorBanner(msg);
          }
        }
      } finally {
        if (playbackSeqRef.current === mySeq) {
          setTtsLoadingTurnId(null);
        }
      }
    },
    [getSharedAudioElement, handleStopAudio, visitorId]
  );

  const handleDraftFromScheme = (scheme: SchemeRecord) => {
    setActiveDraftSeed({
      schemeId: scheme.schemeId,
      schemeName: scheme.name,
      applicantName: user?.displayName || 'Citizen Applicant',
      state: 'Maharashtra',
      district: '',
      annualIncomeInr: scheme.maxIncomeInr > 0 ? Math.min(72000, scheme.maxIncomeInr) : 72000,
      landHectares: scheme.maxLandHectares > 0 ? Math.min(1.4, scheme.maxLandHectares) : 0,
      category: scheme.category === 'farming' ? 'Small & Marginal Farmer' : 'Priority Household',
      documentChecklist: scheme.requiredDocuments,
      notes: scheme.eligibilitySummary,
      officialPortal: scheme.officialPortal,
      applySteps: scheme.applySteps,
    });
    setActiveTab('applications');
  };

  const handleLoadSession = (sess: CitizenSessionRecord) => {
    setLanguage(sess.language);
    setTurns([
      {
        id: `hist-u-${sess.sessionId}`,
        role: 'user',
        text: sess.lastQuery,
        language: sess.language,
        timestamp: 'Saved',
      },
      {
        id: `hist-a-${sess.sessionId}`,
        role: 'assistant',
        text: sess.summary,
        language: sess.language,
        extractedFacts: sess.extractedFacts ? sess.extractedFacts.split(' | ').filter(Boolean) : [],
        timestamp: 'Saved',
      },
    ]);
    setActiveStep(2);
    setActiveTab('assistant');
  };

  const navItems: Array<[ActiveTab, string]> = isAdmin
    ? [['admin', 'Active Users & Platform Usage']]
    : [
        ['assistant', 'Assistant'],
        ['schemes', 'Schemes'],
        ['applications', 'Applications'],
        ['how-it-works', 'How It Works'],
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#0F2547]">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-xs border-b border-[#E5DFD5]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab(isAdmin ? 'admin' : 'assistant');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F2547] whitespace-nowrap shrink-0"
          >
            Sarkari Saathi
          </a>

          {(isAdmin || uiMode === 'standard') && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
              {navItems.map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    activeTab === tabId
                      ? 'text-[#0F2547] border-[#E87722]'
                      : 'border-transparent hover:text-[#0F2547]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Normal Citizen Mode Toggle: Live Chat (Default) vs Standard UI */}
            {!isAdmin && (
              <div
                className="inline-flex items-center p-0.5 bg-[#EFEAE1] border border-[#E2DACD] rounded-lg"
                role="group"
                aria-label="Switch interface mode"
              >
                <button
                  type="button"
                  onClick={() => setUiMode('live-chat')}
                  aria-pressed={uiMode === 'live-chat'}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    uiMode === 'live-chat'
                      ? 'bg-[#E87722] text-white shadow-xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F2547]'
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Live Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUiMode('standard')}
                  aria-pressed={uiMode === 'standard'}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    uiMode === 'standard'
                      ? 'bg-white text-[#0F2547] shadow-xs font-semibold'
                      : 'text-[#475569] hover:text-[#0F2547]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Standard UI</span>
                  <span className="sm:hidden">Standard</span>
                </button>
              </div>
            )}

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 max-w-[160px] truncate"
                title={`Signed in as ${user.email ?? user.displayName ?? 'Citizen'}`}
              >
                {user.displayName?.split(' ')[0] || 'Account'} · Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F2547] rounded-lg hover:bg-[#1A365D] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile sub-nav (only in standard mode or admin) */}
        {(isAdmin || uiMode === 'standard') && (
          <div className="md:hidden border-t border-[#EAE4DA] px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-[#475569]">
            {navItems.map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`whitespace-nowrap shrink-0 py-1 ${
                  activeTab === tabId
                    ? 'text-[#0F2547] font-semibold underline underline-offset-4 decoration-[#E87722]'
                    : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main id="top" className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7">
        {firestoreBanner && isAdmin && (
          <div className="flex items-center justify-between gap-4 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-lg text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{firestoreBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setFirestoreBanner(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorBanner && uiMode === 'standard' && activeTab !== 'assistant' && (
          <div className="flex items-center justify-between gap-4 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] px-4 py-3 rounded-lg text-xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Normal Citizen Live Chat Mode */}
        {!isAdmin && uiMode === 'live-chat' && (
          <LiveChatView
            language={language}
            onLanguageChange={setLanguage}
            turns={turns}
            consulting={consulting}
            searchProgress={searchProgress}
            schemes={schemes.length > 0 ? schemes : SEED_SCHEMES}
            latestMatches={latestMatches}
            activeDraftSeed={activeDraftSeed}
            visitorId={visitorId}
            isSignedIn={Boolean(user)}
            applicantDefaultName={user?.displayName || 'Citizen Applicant'}
            playingTurnId={playingTurnId}
            ttsLoadingTurnId={ttsLoadingTurnId}
            errorBanner={errorBanner}
            onClearError={() => setErrorBanner(null)}
            onSetError={(msg) => setErrorBanner(msg)}
            onAppendTurn={(turn) => setTurns((prev) => [...prev, turn])}
            onSendMessage={(msg, attachment, displayText) =>
              handleConsult(msg, attachment, displayText)
            }
            onPlayAudio={handlePlayAudio}
            onStopAudio={handleStopAudio}
            onUnlockAudio={unlockAudioPlayback}
            onSelectDraftSeed={setActiveDraftSeed}
            onFinalizeApplication={async (seed) => {
              if (!user) return null;
              const newId = await createDraftApplication(user.uid, seed, language);
              await updateDraftApplication(newId, { status: 'ready_to_submit' });
              return newId;
            }}
            onSignIn={handleSignIn}
            onResetChat={() => {
              setTurns([]);
              setLatestMatches([]);
              setActiveDraftSeed(null);
              setActiveStep(1);
            }}
          />
        )}

        {!isAdmin && uiMode === 'standard' && activeTab === 'assistant' && (
          <>

            {/* Welcoming Hero & Prominent Language Switcher */}
            <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E5DFD5]">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#B45309] mb-2">
                  Free Citizen Scheme Helper · English, हिन्दी, தமிழ் &amp; मराठी
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F2547] leading-tight [text-wrap:balance]">
                  {locale.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-[#475569] leading-relaxed mt-3">
                  {locale.heroSubtitle}
                </p>
              </div>

              <div className="shrink-0">
                <div className="text-xs font-medium text-[#475569] mb-2">
                  Choose Your Language / अपनी भाषा चुनें
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-[#EFEAE1] rounded-xl">
                  {(['en', 'hi', 'ta', 'mr'] as LanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLanguage(code)}
                      className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        language === code
                          ? 'bg-white text-[#0F2547] shadow-xs font-semibold'
                          : 'text-[#475569] hover:text-[#0F2547]'
                      }`}
                    >
                      {LOCALES[code].nativeName}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Simple 3-Step Citizen Progress Guide */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {locale.stepsTitle.map((stepText, idx) => {
                const stepNum = (idx + 1) as 1 | 2 | 3;
                const isDone = activeStep >= stepNum;
                return (
                  <div
                    key={stepText}
                    className={`px-4 py-3 rounded-xl border flex items-center gap-3 text-sm transition-colors ${
                      isDone
                        ? 'bg-white border-[#1E7D4B]/40 text-[#0F2547]'
                        : 'bg-[#F5F2EC] border-[#E5DFD5] text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`font-mono-tabular text-xs font-bold w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                        isDone
                          ? 'bg-[#ECFDF5] text-[#1E7D4B]'
                          : 'bg-[#EAE4DA] text-[#64748B]'
                      }`}
                    >
                      {stepNum}
                    </span>
                    <span className="font-medium truncate">{stepText}</span>
                  </div>
                );
              })}
            </div>

            {/* 2-Column Main Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Effortless Input & Plain-Language Answers */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-5">
                  {/* One-Tap Citizen Profile Presets */}
                  <div>
                    <div className="text-xs font-semibold text-[#0F2547] mb-2.5">
                      Quick Start — Tap what best describes you:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {locale.quickPresets.map((preset) => {
                        const Icon = PRESET_ICONS[preset.id];
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={consulting}
                            onClick={() => {
                              setQueryText(preset.prompt);
                              handleConsult(preset.prompt);
                            }}
                            className="text-left p-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] hover:border-[#E87722] hover:bg-[#FFF9F4] transition-colors disabled:opacity-50"
                          >
                            <Icon className="w-4 h-4 text-[#E87722] mb-1.5" />
                            <div className="text-xs font-semibold text-[#0F2547] leading-snug">
                              {preset.label}
                            </div>
                            <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                              {preset.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label htmlFor="citizen-query-input" className="block text-xs font-semibold text-[#0F2547]">
                      Or type, speak, or attach a document photo:
                    </label>
                    <textarea
                      id="citizen-query-input"
                      rows={3}
                      value={queryText}
                      onChange={(e) => setQueryText(e.target.value)}
                      placeholder={locale.askPlaceholder}
                      className="w-full px-4 py-3 text-sm sm:text-base bg-[#FAF8F5] border border-[#D8D0C4] rounded-xl text-[#0F2547] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F2547] resize-y"
                    />
                  </div>

                  {attachedImage && (
                    <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#FAF8F5] border border-[#E5DFD5]">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={attachedImage.previewUrl}
                          alt={attachedImage.label}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 object-cover rounded-lg border border-[#D8D0C4] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0F2547] truncate">
                            {attachedImage.label}
                          </div>
                          <div className="text-xs text-[#1E7D4B]">
                            Document attached — click {locale.sendLabel} to read it
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachedImage(null)}
                        aria-label="Remove attached document"
                        className="p-2 text-[#64748B] hover:text-[#0F2547]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {errorBanner && (
                    <div className="flex items-center gap-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-lg">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorBanner}</span>
                    </div>
                  )}

                  {/* Big, Easy-to-Tap Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <VoiceRecorderButton
                        language={language}
                        disabled={consulting}
                        visitorId={visitorId}
                        onTranscriptReady={(transcript) => {
                          setQueryText(transcript);
                        }}
                        onError={(msg) => setErrorBanner(msg)}
                      />

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={consulting}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-white text-[#0F2547] border border-[#D8D0C4] hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Upload className="w-4 h-4 text-[#0F2547]" />
                        {locale.uploadDocLabel}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={consulting}
                      onClick={() => handleConsult()}
                      className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {consulting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {getShortStageButtonLabel(language, searchProgress.stage)}
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          {locale.sendLabel}
                        </>
                      )}
                    </button>
                  </div>

                  {/* Subtle Sample Documents Row */}
                  <div className="pt-3 border-t border-[#F1EDE6] flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#64748B] mr-1">Try a sample document:</span>
                    <button
                      type="button"
                      disabled={consulting}
                      onClick={() =>
                        loadSampleDocument(
                          SAMPLE_RATION_CARD_PATH,
                          'Sample Ration Card (Sunita Devi)',
                          'Please read this ration card and check which health, scholarship, and welfare schemes my family qualifies for.'
                        )
                      }
                      className="px-3 py-1.5 rounded-md bg-[#F5F2EC] text-[#0F2547] hover:bg-[#EAE4DA] transition-colors font-medium whitespace-nowrap shrink-0"
                    >
                      {locale.tryRationCard}
                    </button>
                    <button
                      type="button"
                      disabled={consulting}
                      onClick={() =>
                        loadSampleDocument(
                          SAMPLE_LAND_RECORD_PATH,
                          'Sample Land Record (Ramesh Patil)',
                          'Please inspect this agricultural land record and tell me which farming subsidies and crop insurance schemes I am eligible for.'
                        )
                      }
                      className="px-3 py-1.5 rounded-md bg-[#F5F2EC] text-[#0F2547] hover:bg-[#EAE4DA] transition-colors font-medium whitespace-nowrap shrink-0"
                    >
                      {locale.tryLandRecord}
                    </button>
                  </div>
                </div>

                {/* Conversation Output */}
                {turns.length === 0 ? (
                  <div className="bg-white border border-[#E5DFD5] rounded-xl p-8 text-center space-y-2">
                    <h3 className="text-base font-semibold text-[#0F2547]">
                      Ready to help you find schemes
                    </h3>
                    <p className="text-sm text-[#475569] leading-relaxed max-w-md mx-auto">
                      Tap any option above, speak your question, or upload a photo of your ration
                      card or land record. You will get clear eligibility answers, audio playback,
                      and a ready application checklist.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {turns.map((turn) => (
                      <div
                        key={turn.id}
                        className={`rounded-xl p-6 border ${
                          turn.role === 'user'
                            ? 'bg-[#F5F2EC] border-[#E5DFD5]'
                            : 'bg-white border-[#E5DFD5]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                          <div className="text-xs font-semibold text-[#0F2547]">
                            {turn.role === 'user' ? 'Your Question' : 'Sarkari Saathi'}
                            <span className="font-normal text-[#64748B] ml-2">
                              {LOCALES[turn.language].nativeName} · {turn.timestamp}
                            </span>
                          </div>

                          {turn.role === 'assistant' && (
                            <button
                              type="button"
                              disabled={ttsLoadingTurnId === turn.id}
                              onClick={() => handlePlayAudio(turn)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#FFF7F0] border border-[#FED7AA] text-[#0F2547] hover:border-[#E87722] transition-colors whitespace-nowrap shrink-0"
                            >
                              {ttsLoadingTurnId === turn.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E87722]" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5 text-[#E87722]" />
                              )}
                              {playingTurnId === turn.id
                                ? locale.listeningLabel
                                : locale.listenLabel}
                            </button>
                          )}
                        </div>

                        {turn.imagePreviewUrl && (
                          <div className="mb-3">
                            <img
                              src={turn.imagePreviewUrl}
                              alt={turn.imageLabel || 'Uploaded citizen document'}
                              referrerPolicy="no-referrer"
                              className="max-h-48 rounded-lg border border-[#D8D0C4] object-contain"
                            />
                          </div>
                        )}

                        {turn.role === 'assistant' ? (
                          <FormattedAnswer text={turn.text} />
                        ) : (
                          <p className="text-sm text-[#1E293B] leading-relaxed whitespace-pre-line">
                            {turn.text}
                          </p>
                        )}

                        {turn.extractedFacts && turn.extractedFacts.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[#F1EDE6]">
                            <div className="text-xs font-semibold text-[#0F2547] mb-1.5">
                              Details Used to Check Your Eligibility
                            </div>
                            <ul className="text-xs text-[#475569] space-y-1">
                              {turn.extractedFacts.map((fact) => (
                                <li key={fact} className="flex items-start gap-2">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1E7D4B] shrink-0 mt-0.5" />
                                  <span>{fact}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {turn.groundingSources && turn.groundingSources.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[#F1EDE6]">
                            <div className="text-xs font-semibold text-[#0F2547] mb-1.5">
                              Official Government &amp; Reference Links
                            </div>
                            <ul className="text-xs space-y-1">
                              {turn.groundingSources.slice(0, 5).map((src) => (
                                <li key={src.uri}>
                                  <a
                                    href={src.uri}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-[#0F2547] hover:text-[#E87722] underline underline-offset-2"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    <span className="truncate max-w-[440px]">{src.title}</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                      </div>
                    ))}

                    {consulting && (
                      <div ref={progressCardRef}>
                        <SchemeSearchProgressCard
                          language={language}
                          stage={searchProgress.stage}
                          hasDocument={searchProgress.hasDocument}
                          sourcesCount={searchProgress.sourcesCount}
                          matchedCount={searchProgress.matchedCount}
                          matchedNames={searchProgress.matchedNames}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Matched Schemes, Ready Draft & History */}
              <aside className="lg:col-span-5 space-y-6">
                <div className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold text-[#0F2547]">
                      Your Matching Schemes
                    </h2>
                    <span className="font-mono-tabular text-xs text-[#64748B]">
                      {latestMatches.length} found
                    </span>
                  </div>

                  {latestMatches.length === 0 ? (
                    <div className="space-y-3">
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Schemes that match your details will appear here with benefit amounts,
                        required documents, official portal links, and a pre-filled application
                        draft.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('schemes')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2547] hover:text-[#E87722] transition-colors"
                      >
                        Browse All 12+ Popular Schemes
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1EDE6]">
                      {latestMatches.map((match) => (
                        <div key={match.schemeId} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="capitalize text-[#64748B]">{match.category}</span>
                            <span
                              className={`font-semibold ${
                                match.eligibilityStatus === 'eligible' ||
                                match.eligibilityStatus === 'likely_eligible'
                                  ? 'text-[#1E7D4B]'
                                  : match.eligibilityStatus === 'not_eligible'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {STATUS_TEXT[match.eligibilityStatus]}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#0F2547]">
                              {match.schemeName}
                            </h3>
                            {match.benefitAmountInr > 0 && (
                              <span className="font-mono-tabular text-xs font-semibold text-[#0F2547] shrink-0">
                                ₹{match.benefitAmountInr.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[#475569] leading-relaxed">{match.reason}</p>

                          <div className="text-xs text-[#334155]">
                            <span className="font-medium text-[#0F2547]">Documents needed: </span>
                            {match.requiredDocuments.join(', ')}
                          </div>

                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const found =
                                  schemes.find((s) => s.schemeId === match.schemeId) ||
                                  SEED_SCHEMES.find((s) => s.schemeId === match.schemeId);
                                if (activeDraftSeed && activeDraftSeed.schemeId === match.schemeId) {
                                  setActiveTab('applications');
                                } else if (found) {
                                  handleDraftFromScheme(found);
                                } else {
                                  setActiveDraftSeed({
                                    schemeId: match.schemeId,
                                    schemeName: match.schemeName,
                                    applicantName: user?.displayName || 'Citizen Applicant',
                                    state: 'Maharashtra',
                                    district: '',
                                    annualIncomeInr: 72000,
                                    landHectares: 0,
                                    category: 'Citizen',
                                    documentChecklist: match.requiredDocuments,
                                    notes: match.reason,
                                    officialPortal: match.officialPortal,
                                    applySteps: match.applySteps,
                                  });
                                  setActiveTab('applications');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E87722] hover:text-[#D16615]"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              Prepare Draft &amp; Steps
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>

                            {match.officialPortal && (
                              <a
                                href={match.officialPortal}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E7D4B] hover:underline"
                              >
                                Official Portal
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeDraftSeed && (
                    <div className="pt-4 border-t border-[#E5DFD5]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('applications')}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors"
                      >
                        <FileCheck2 className="w-4 h-4" />
                        Open Ready Draft: {activeDraftSeed.schemeName}
                      </button>
                    </div>
                  )}
                </div>

                {/* Saved Past Consultations */}
                <div className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0F2547] flex items-center gap-2">
                      <History className="w-4 h-4 text-[#0F2547]" />
                      Your Saved History
                    </h3>
                    <span className="font-mono-tabular text-xs text-[#64748B]">
                      {sessions.length}
                    </span>
                  </div>

                  {!user ? (
                    <div className="space-y-3">
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Sign in with Google to save your scheme checks and pre-filled application
                        drafts so you can return to them anytime.
                      </p>
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="px-3.5 py-2 text-xs font-medium text-[#0F2547] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
                      >
                        Sign in with Google
                      </button>
                    </div>
                  ) : sessions.length === 0 ? (
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      Your past scheme checks will automatically save here after your first search.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F1EDE6]">
                      {sessions.slice(0, 5).map((sess) => (
                        <button
                          key={sess.sessionId}
                          type="button"
                          onClick={() => handleLoadSession(sess)}
                          className="w-full text-left py-2.5 first:pt-0 last:pb-0 hover:bg-[#FAF8F5] rounded-md px-2 -mx-2 transition-colors"
                        >
                          <div className="text-xs font-medium text-[#0F2547] truncate">
                            {sess.title}
                          </div>
                          <div className="text-xs text-[#64748B] mt-0.5">
                            {LOCALES[sess.language]?.nativeName ?? sess.language} ·{' '}
                            {sess.matchedSchemeIds.length} matched
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </>
        )}

        {!isAdmin && uiMode === 'standard' && activeTab === 'schemes' && (
          <SchemeCatalogView
            schemes={schemes.length > 0 ? schemes : SEED_SCHEMES}
            loading={false}
            isAdmin={false}
            isFirestoreSeeded={schemes.length > 0}
            onSeedCatalog={async () => {
              await seedSchemesCatalog();
            }}
            onDraftFromScheme={handleDraftFromScheme}
            onAskAboutScheme={(scheme) => {
              const prompt = `Am I eligible for ${scheme.name}? Please explain the benefit, eligibility, and application steps simply.`;
              setActiveTab('assistant');
              setQueryText(prompt);
              handleConsult(prompt);
            }}
          />
        )}

        {!isAdmin && uiMode === 'standard' && activeTab === 'applications' && (
          <ApplicationDrawerView
            activeSeed={activeDraftSeed}
            savedApplications={applications}
            language={language}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onSaveNewDraft={async (seed) => {
              if (!user) throw new Error('Please sign in first.');
              return createDraftApplication(user.uid, seed, language);
            }}
            onUpdateDraft={async (appId, patch) => {
              await updateDraftApplication(appId, patch);
            }}
            onDeleteDraft={async (appId) => {
              await removeDraftApplication(appId);
            }}
            onSelectSeed={setActiveDraftSeed}
          />
        )}

        {!isAdmin && uiMode === 'standard' && activeTab === 'how-it-works' && <HowItWorksSection />}

        {isAdmin && user && (
          <AdminDashboardView
            user={user}
            schemes={schemes}
            onSeedCatalog={async () => {
              await seedSchemesCatalog();
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#E5DFD5] bg-white mt-12">
        <div className="max-w-[1280px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <div>
            {isAdmin
              ? 'Sarkari Saathi · Administrator Usage Console'
              : 'Sarkari Saathi · Citizen Welfare Scheme Helper for India'}
          </div>
          {!isAdmin && uiMode === 'standard' && (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab('schemes')}
                className="hover:text-[#0F2547] transition-colors"
              >
                Browse Schemes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('how-it-works')}
                className="hover:text-[#0F2547] transition-colors"
              >
                How It Works
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

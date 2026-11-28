import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  PhoneOff,
  Printer,
  RotateCcw,
  Send,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AgentConsultResponse,
  ChatTurn,
  DraftApplicationSeed,
  EvaluatedSchemeMatch,
  LanguageCode,
  SchemeRecord,
} from '../types/sarkari';
import { LOCALES } from '../data/locales';
import { getApplyStepsForScheme, SEED_SCHEMES } from '../data/seedSchemes';
import {
  buildProfileSearchPrompt,
  CitizenProfileDraft,
  extractDetailsFromText,
  getNextMissingQuestion,
  IntakeQuestion,
  matchSchemeSelectionIntent,
} from '../lib/chatIntake';
import { useHandsFreeVoice } from '../hooks/useHandsFreeVoice';
import { FormattedAnswer } from './FormattedAnswer';
import {
  SchemeSearchProgressCard,
  getShortStageButtonLabel,
  type SearchStageId,
} from './SchemeSearchProgressCard';

interface LiveChatViewProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  turns: ChatTurn[];
  consulting: boolean;
  searchProgress: {
    stage: SearchStageId;
    hasDocument: boolean;
    sourcesCount: number;
    matchedCount: number;
    matchedNames: string[];
  };
  schemes: SchemeRecord[];
  latestMatches: EvaluatedSchemeMatch[];
  activeDraftSeed: DraftApplicationSeed | null;
  visitorId: string;
  isSignedIn: boolean;
  applicantDefaultName: string;
  playingTurnId: string | null;
  ttsLoadingTurnId: string | null;
  errorBanner: string | null;
  onClearError: () => void;
  onSetError: (msg: string) => void;
  onAppendTurn: (turn: ChatTurn) => void;
  onSendMessage: (
    message: string,
    attachment?: { base64: string; mimeType: string; previewUrl: string; label: string } | null,
    displayText?: string
  ) => Promise<AgentConsultResponse | null>;
  onPlayAudio: (turn: ChatTurn) => Promise<void>;
  onStopAudio: () => void;
  onUnlockAudio: () => void;
  onSelectDraftSeed: (seed: DraftApplicationSeed) => void;
  onFinalizeApplication: (seed: DraftApplicationSeed) => Promise<string | null>;
  onSignIn: () => Promise<void>;
  onResetChat: () => void;
}

const SAMPLE_RATION_CARD_PATH = '/src/assets/images/sample_ration_card_1795760415230.jpg';
const SAMPLE_LAND_RECORD_PATH = '/src/assets/images/sample_land_record_1795760415474.jpg';

const LIVE_COPY: Record<
  LanguageCode,
  {
    title: string;
    subtitle: string;
    greeting: string;
    startVoiceBtn: string;
    endVoiceBtn: string;
    inputPlaceholder: string;
    autoSpeakLabel: string;
    finalizeHeading: string;
    finalizeBtn: string;
    finalizedBadge: string;
    listeningHint: string;
    hearingHint: string;
    transcribingHint: string;
    speakingHint: string;
    starters: Array<{ id: string; label: string; text: string }>;
  }
> = {
  en: {
    title: 'Sarkari Saathi Live Chat',
    subtitle: 'Tap Start Voice Chat once — speak naturally, upload docs, pick a scheme & finalize.',
    greeting:
      'Namaste! Tap "Start Voice Chat" to talk hands-free, type below, or upload a photo of your Ration Card or 7/12 Land Record. I will check your details, ask anything missing, find your eligible government schemes, and help you finalize your application right here.',
    startVoiceBtn: 'Start Voice Chat',
    endVoiceBtn: 'End Voice Chat',
    inputPlaceholder: 'Type your answer or question...',
    autoSpeakLabel: 'Auto-Speak',
    finalizeHeading: 'Review & Finalize Your Application',
    finalizeBtn: 'Confirm & Finalize Application',
    finalizedBadge: 'Application Finalized & Ready to Submit',
    listeningHint: 'Listening — speak naturally, it sends automatically when you pause',
    hearingHint: 'Hearing you — pause when finished to send automatically',
    transcribingHint: 'Understanding your voice...',
    speakingHint: 'Sarkari Saathi is speaking...',
    starters: [
      { id: 'farmer', label: 'I am a Farmer', text: 'I am a farmer looking for government schemes.' },
      { id: 'student', label: 'Student Scholarship', text: 'I am looking for a student scholarship.' },
      { id: 'health', label: 'Family Health Cover', text: 'I need free family health insurance schemes.' },
      { id: 'senior', label: 'Senior Citizen (60+)', text: 'I am a senior citizen looking for pension schemes.' },
    ],
  },
  hi: {
    title: 'सरकारी साथी लाइव चैट',
    subtitle: 'एक बार "वॉइस चैट शुरू करें" दबाएं — बोलें, दस्तावेज़ अपलोड करें, योजना चुनें और फाइनल करें।',
    greeting:
      'नमस्ते! बिना रुके बात करने के लिए "वॉइस चैट शुरू करें" दबाएं, नीचे लिखें, या राशन कार्ड / जमीन के कागज की फोटो अपलोड करें। मैं आपकी ज़रूरी जानकारी पूछकर पात्र सरकारी योजनाएं खोजूंगा और यहीं आवेदन फाइनल करने में मदद करूंगा।',
    startVoiceBtn: 'वॉइस चैट शुरू करें',
    endVoiceBtn: 'वॉइस चैट बंद करें',
    inputPlaceholder: 'अपना उत्तर या प्रश्न लिखें...',
    autoSpeakLabel: 'ऑटो-स्पीक',
    finalizeHeading: 'अपना आवेदन जांचें और फाइनल करें',
    finalizeBtn: 'पुष्टि करें और आवेदन फाइनल करें',
    finalizedBadge: 'आवेदन फाइनल हो गया — जमा करने के लिए तैयार',
    listeningHint: 'सुन रहा हूँ — आराम से बोलें, रुकने पर अपने आप भेज दिया जाएगा',
    hearingHint: 'आवाज़ सुनाई दे रही है — पूरा होने पर थोड़ा रुकें',
    transcribingHint: 'आपकी आवाज़ समझी जा रही है...',
    speakingHint: 'सरकारी साथी बोल रहा है...',
    starters: [
      { id: 'farmer', label: 'मैं किसान हूँ', text: 'मैं किसान हूँ और सरकारी योजना जानना चाहता हूँ।' },
      { id: 'student', label: 'छात्रवृत्ति (पढ़ाई)', text: 'मुझे छात्रवृत्ति योजना चाहिए।' },
      { id: 'health', label: 'परिवार स्वास्थ्य बीमा', text: 'मुझे परिवार के लिए मुफ्त स्वास्थ्य बीमा योजना चाहिए।' },
      { id: 'senior', label: 'वरिष्ठ नागरिक (60+)', text: 'मैं वरिष्ठ नागरिक हूँ, पेंशन योजना जानना चाहता हूँ।' },
    ],
  },
  ta: {
    title: 'சர்க்காரி சாத்தி நேரடி உரையாடல்',
    subtitle: 'ஒருமுறை "குரல் உரையாடல்" அழுத்தவும் — பேசுங்கள், திட்டத்தைத் தேர்ந்தெடுத்து உறுதிப்படுத்தவும்.',
    greeting:
      'வணக்கம்! நேரடியாகப் பேச "குரல் உரையாடல் தொடங்கு" என்பதை அழுத்தவும் அல்லது ரேஷன் கார்டு / நில ஆவணத்தைப் பதிவேற்றவும். தேவையான விவரங்களைக் கேட்டு தகுதியான அரசு திட்டங்களைக் காட்டி விண்ணப்பத்தை இங்கேயே உறுதிப்படுத்த உதவுவேன்.',
    startVoiceBtn: 'குரல் உரையாடல் தொடங்கு',
    endVoiceBtn: 'குரல் உரையாடல் நிறுத்து',
    inputPlaceholder: 'உங்கள் பதில் அல்லது கேள்வியை எழுதுங்கள்...',
    autoSpeakLabel: 'தானியங்கி ஒலி',
    finalizeHeading: 'உங்கள் விண்ணப்பத்தைச் சரிபார்த்து உறுதிப்படுத்தவும்',
    finalizeBtn: 'விண்ணப்பத்தை உறுதிப்படுத்தவும்',
    finalizedBadge: 'விண்ணப்பம் உறுதிப்படுத்தப்பட்டது',
    listeningHint: 'கேட்கிறேன் — இயல்பாகப் பேசுங்கள், நிறுத்தியதும் தானாக அனுப்பப்படும்',
    hearingHint: 'உங்கள் குரல் கேட்கிறது — முடிந்ததும் சிறிது நிறுத்துங்கள்',
    transcribingHint: 'உங்கள் குரலைப் புரிந்துகொள்கிறது...',
    speakingHint: 'சர்க்காரி சாத்தி பேசுகிறது...',
    starters: [
      { id: 'farmer', label: 'நான் விவசாயி', text: 'நான் விவசாயி, அரசு திட்டங்கள் வேண்டும்.' },
      { id: 'student', label: 'மாணவர் உதவித்தொகை', text: 'மாணவர் கல்வி உதவித்தொகை வேண்டும்.' },
      { id: 'health', label: 'குடும்ப மருத்துவக் காப்பீடு', text: 'குடும்ப மருத்துவக் காப்பீட்டுத் திட்டம் வேண்டும்.' },
      { id: 'senior', label: 'மூத்த குடிமகன் (60+)', text: 'மூத்த குடிமகன் ஓய்வூதியத் திட்டம் வேண்டும்.' },
    ],
  },
  mr: {
    title: 'सरकारी साथी लाइव्ह चॅट',
    subtitle: 'एकदा "व्हॉईस चॅट सुरू करा" दाबा — बोला, कागदपत्र अपलोड करा, योजना निवडा आणि फायनल करा.',
    greeting:
      'नमस्कार! सतत बोलण्यासाठी "व्हॉईस चॅट सुरू करा" दाबा, खाली लिहा किंवा रेशन कार्ड / ७/१२ चा फोटो अपलोड करा. मी आवश्यक माहिती विचारून पात्र सरकारी योजना शोधेन आणि येथेच अर्ज फायनल करण्यात मदत करेन.',
    startVoiceBtn: 'व्हॉईस चॅट सुरू करा',
    endVoiceBtn: 'व्हॉईस चॅट बंद करा',
    inputPlaceholder: 'तुमचे उत्तर किंवा प्रश्न लिहा...',
    autoSpeakLabel: 'ऑटो-स्पीक',
    finalizeHeading: 'तुमचा अर्ज तपासा आणि फायनल करा',
    finalizeBtn: 'खात्री करा आणि अर्ज फायनल करा',
    finalizedBadge: 'अर्ज फायनल झाला — सादर करण्यासाठी तयार',
    listeningHint: 'ऐकत आहे — सहज बोला, थांबल्यावर आपोआप पाठवले जाईल',
    hearingHint: 'तुमचा आवाज ऐकू येत आहे — बोलून झाल्यावर थोडे थांबा',
    transcribingHint: 'तुमचा आवाज समजून घेतला जात आहे...',
    speakingHint: 'सरकारी साथी बोलत आहे...',
    starters: [
      { id: 'farmer', label: 'मी शेतकरी आहे', text: 'मी शेतकरी आहे आणि मला सरकारी योजना हव्या आहेत.' },
      { id: 'student', label: 'विद्यार्थी शिष्यवृत्ती', text: 'मला विद्यार्थी शिष्यवृत्ती योजना हवी आहे.' },
      { id: 'health', label: 'कुटुंब आरोग्य विमा', text: 'मला कुटुंबासाठी मोफत आरोग्य विमा योजना हवी आहे.' },
      { id: 'senior', label: 'ज्येष्ठ नागरिक (६०+)', text: 'मी ज्येष्ठ नागरिक आहे, पेन्शन योजना हवी आहे.' },
    ],
  },
};

const FINALIZE_INTENT_REGEX =
  /\b(finali[sz]e|confirm|complete|submit|lock|yes\b|okay\b|ok\b|proceed|done)\b|फाइनल|पुष्टि|हाँ|हां|अंतिम|खात्री|होय|உறுதி|ஆம்/i;

const SKIP_INTAKE_REGEX = /\b(skip|check\s*now|search\s*now|show\s*schemes)\b|छोड़ें|अभी\s*खोजें|वगळा|தவிர்த்து/i;

export function LiveChatView({
  language,
  onLanguageChange,
  turns,
  consulting,
  searchProgress,
  schemes,
  latestMatches,
  activeDraftSeed,
  visitorId,
  isSignedIn,
  applicantDefaultName,
  playingTurnId,
  ttsLoadingTurnId,
  errorBanner,
  onClearError,
  onSetError,
  onAppendTurn,
  onSendMessage,
  onPlayAudio,
  onStopAudio,
  onUnlockAudio,
  onSelectDraftSeed,
  onFinalizeApplication,
  onSignIn,
  onResetChat,
}: LiveChatViewProps) {
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    label: string;
  } | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [showSampleMenu, setShowSampleMenu] = useState(false);
  const [expandedStepsId, setExpandedStepsId] = useState<string | null>(null);

  // Interactive Smart Intake state (collects missing details before heavy .gov.in search)
  const [profileDraft, setProfileDraft] = useState<CitizenProfileDraft>({ rawNotes: [] });
  const [pendingQuestion, setPendingQuestion] = useState<IntakeQuestion | null>(null);
  const [hasSearchedOnce, setHasSearchedOnce] = useState(false);

  // Inline finalization state inside Live Chat
  const [reviewDraft, setReviewDraft] = useState<DraftApplicationSeed | null>(null);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const [finalizing, setFinalizing] = useState(false);
  const [finalizedRecord, setFinalizedRecord] = useState<{
    draft: DraftApplicationSeed;
    savedId: string | null;
    timestamp: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastAutoSpokenTurnId = useRef<string | null>(null);

  const copy = LIVE_COPY[language];
  const locale = LOCALES[language];
  const isSpeakingAudio = playingTurnId !== null || ttsLoadingTurnId !== null;

  // Keep a ref to latest handler for the hands-free voice callback
  const handleUserInputRef = useRef<
    (
      rawText: string,
      overrideAttachment?: { base64: string; mimeType: string; previewUrl: string; label: string } | null,
      displayText?: string
    ) => Promise<void>
  >(async () => {});

  // Hands-Free Voice Chat Loop (Click Start ONCE — auto-detects speech, auto-sends on pause, auto-pauses during AI speech!)
  const voiceLoop = useHandsFreeVoice({
    language,
    visitorId,
    paused: consulting || isSpeakingAudio || finalizing,
    onTranscript: (spokenText) => {
      void handleUserInputRef.current(spokenText, null, spokenText);
    },
    onError: (msg) => onSetError(msg),
  });

  // Scroll smoothly when new messages, questions, progress, or finalize cards appear
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, consulting, searchProgress.stage, pendingQuestion, reviewDraft, finalizedRecord]);

  // Auto-speak newest assistant reply when Auto-Speak OR Hands-Free Voice Chat is active
  useEffect(() => {
    if ((!autoSpeak && !voiceLoop.active) || consulting || turns.length === 0) return;
    const latest = turns[turns.length - 1];
    if (latest.role === 'assistant' && latest.id !== lastAutoSpokenTurnId.current) {
      lastAutoSpokenTurnId.current = latest.id;
      onPlayAudio(latest).catch(() => {});
    }
  }, [autoSpeak, voiceLoop.active, consulting, turns, onPlayAudio]);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const buildDraftFromMatch = (match: EvaluatedSchemeMatch): DraftApplicationSeed => {
    const found =
      schemes.find((s) => s.schemeId === match.schemeId) ||
      SEED_SCHEMES.find((s) => s.schemeId === match.schemeId);
    return {
      schemeId: match.schemeId,
      schemeName: match.schemeName,
      applicantName: activeDraftSeed?.applicantName || applicantDefaultName || 'Citizen Applicant',
      state: profileDraft.state || activeDraftSeed?.state || 'Maharashtra',
      district: activeDraftSeed?.district || '',
      annualIncomeInr:
        profileDraft.annualIncomeInr ??
        activeDraftSeed?.annualIncomeInr ??
        (found && found.maxIncomeInr > 0 ? Math.min(72000, found.maxIncomeInr) : 72000),
      landHectares:
        activeDraftSeed?.landHectares ??
        (found && found.maxLandHectares > 0 ? Math.min(1.4, found.maxLandHectares) : 0),
      category:
        activeDraftSeed?.category ||
        (match.category === 'farming' ? 'Small & Marginal Farmer' : 'Priority Household'),
      documentChecklist:
        match.requiredDocuments.length > 0
          ? match.requiredDocuments
          : found?.requiredDocuments ?? ['Aadhaar Card', 'Ration Card', 'Bank Passbook'],
      notes: match.reason,
      officialPortal: match.officialPortal || found?.officialPortal || 'https://www.myscheme.gov.in',
      applySteps:
        match.applySteps && match.applySteps.length > 0
          ? match.applySteps
          : found
          ? getApplyStepsForScheme(found)
          : undefined,
    };
  };

  const openInlineDraftReview = (seed: DraftApplicationSeed, announceInChat = false) => {
    setFinalizedRecord(null);
    setPendingQuestion(null);
    setReviewDraft(seed);
    onSelectDraftSeed(seed);
    const initialChecks: Record<string, boolean> = {};
    seed.documentChecklist.forEach((doc) => {
      initialChecks[doc] = true;
    });
    setCheckedDocs(initialChecks);

    if (announceInChat) {
      const promptMsg: Record<LanguageCode, string> = {
        en: `I have prepared your draft for ${seed.schemeName}. Please check your details below, or say "Confirm and finalize" to lock it in.`,
        hi: `मैंने ${seed.schemeName} के लिए आपका आवेदन ड्राफ्ट तैयार कर दिया है। नीचे विवरण जांचें, या इसे फाइनल करने के लिए "पुष्टि करें और फाइनल करें" बोलें।`,
        ta: `${seed.schemeName} திட்டத்திற்கான உங்கள் விண்ணப்ப நகலைத் தயாரித்துள்ளேன். கீழே சரிபார்த்து "உறுதி செய்" என்று சொல்லவும்.`,
        mr: `मी ${seed.schemeName} साठी तुमचा अर्ज मसुदा तयार केला आहे. खाली तपशील तपासा किंवा "खात्री करा आणि फायनल करा" असे बोला.`,
      };
      onAppendTurn({
        id: `a-draft-${Date.now()}`,
        role: 'assistant',
        text: promptMsg[language],
        language,
        timestamp: nowTime(),
      });
    }
  };

  const handleConfirmFinalize = async (draftToFinalize?: DraftApplicationSeed) => {
    const target = draftToFinalize ?? reviewDraft ?? activeDraftSeed;
    if (!target) return;

    setFinalizing(true);
    try {
      let savedId: string | null = null;
      if (isSignedIn) {
        savedId = await onFinalizeApplication(target);
      }
      setFinalizedRecord({
        draft: target,
        savedId,
        timestamp: nowTime(),
      });
      setReviewDraft(null);

      const confirmMsg: Record<LanguageCode, string> = {
        en: `Your application draft for ${target.schemeName} is finalized and ready! You can now open the official portal, print your form, or copy your details below.`,
        hi: `${target.schemeName} के लिए आपका आवेदन फाइनल हो गया है! अब आप नीचे आधिकारिक पोर्टल खोल सकते हैं या फॉर्म प्रिंट कर सकते हैं।`,
        ta: `${target.schemeName} விண்ணப்பம் உறுதிப்படுத்தப்பட்டது! கீழே உள்ள அதிகாரப்பூர்வ தளத்தைத் திறந்து சமர்ப்பிக்கலாம்.`,
        mr: `${target.schemeName} साठी तुमचा अर्ज फायनल झाला आहे! तुम्ही खालील अधिकृत पोर्टल उघडून अर्ज सादर करू शकता.`,
      };
      onAppendTurn({
        id: `a-final-${Date.now()}`,
        role: 'assistant',
        text: confirmMsg[language],
        language,
        timestamp: nowTime(),
      });
    } finally {
      setFinalizing(false);
    }
  };

  const triggerSchemeLookup = async (
    queryPrompt: string,
    attachment: { base64: string; mimeType: string; previewUrl: string; label: string } | null,
    displayText?: string
  ) => {
    setPendingQuestion(null);
    setHasSearchedOnce(true);
    await onSendMessage(queryPrompt, attachment, displayText);
  };

  const handleUserInput = async (
    rawText: string,
    overrideAttachment?: { base64: string; mimeType: string; previewUrl: string; label: string } | null,
    displayText?: string
  ) => {
    const text = rawText.trim();
    const attachment = overrideAttachment !== undefined ? overrideAttachment : attachedImage;
    if (!text && !attachment) return;

    setInputText('');
    setAttachedImage(null);
    onClearError();

    // 1. If a document photo is uploaded, skip extra intake questions & scan immediately
    if (attachment) {
      await triggerSchemeLookup(
        text || 'Please read this document photo, check all eligible government schemes, and prepare a draft.',
        attachment,
        displayText || text || `Uploaded document: ${attachment.label}`
      );
      return;
    }

    // 2. If Draft Review card is open and user says/types confirm/finalize/yes -> finalize right away!
    if (reviewDraft && FINALIZE_INTENT_REGEX.test(text)) {
      onAppendTurn({
        id: `u-fin-${Date.now()}`,
        role: 'user',
        text: displayText || text,
        language,
        timestamp: nowTime(),
      });
      await handleConfirmFinalize(reviewDraft);
      return;
    }

    // 3. If schemes are already shown and user speaks/types a choice ("first one", "PM-KISAN", "2", "finalize")
    if (hasSearchedOnce && latestMatches.length > 0 && !pendingQuestion) {
      const selectedMatch = matchSchemeSelectionIntent(text, latestMatches);
      if (selectedMatch) {
        onAppendTurn({
          id: `u-sel-${Date.now()}`,
          role: 'user',
          text: displayText || text,
          language,
          timestamp: nowTime(),
        });
        openInlineDraftReview(buildDraftFromMatch(selectedMatch), true);
        return;
      }
      if (FINALIZE_INTENT_REGEX.test(text) && activeDraftSeed) {
        onAppendTurn({
          id: `u-sel-${Date.now()}`,
          role: 'user',
          text: displayText || text,
          language,
          timestamp: nowTime(),
        });
        openInlineDraftReview(activeDraftSeed, true);
        return;
      }
    }

    // 4. Smart Pre-Search Intake: check if we already have all needed details; otherwise ask 1 quick question!
    const updatedProfile = extractDetailsFromText(text, profileDraft);
    setProfileDraft(updatedProfile);

    if (SKIP_INTAKE_REGEX.test(text)) {
      const searchPrompt = buildProfileSearchPrompt(updatedProfile);
      await triggerSchemeLookup(searchPrompt, null, displayText || text);
      return;
    }

    // Only run intake before the first search (or while an intake question is actively being answered)
    if (!hasSearchedOnce || pendingQuestion) {
      const nextMissing = getNextMissingQuestion(updatedProfile, language);
      if (nextMissing) {
        onAppendTurn({
          id: `u-int-${Date.now()}`,
          role: 'user',
          text: displayText || text,
          language,
          timestamp: nowTime(),
        });
        setPendingQuestion(nextMissing);
        onAppendTurn({
          id: `a-int-${Date.now() + 1}`,
          role: 'assistant',
          text: nextMissing.questionText,
          language,
          timestamp: nowTime(),
        });
        return;
      }

      // All required details are present! Send the rich profile to live .gov.in search
      const fullPrompt = buildProfileSearchPrompt(updatedProfile);
      await triggerSchemeLookup(fullPrompt, null, displayText || text);
      return;
    }

    // 5. Follow-up question after schemes are already displayed
    await triggerSchemeLookup(text, null, displayText || text);
  };

  handleUserInputRef.current = handleUserInput;

  const handleToggleVoiceChat = async () => {
    if (voiceLoop.active) {
      voiceLoop.stopVoiceChat();
      onStopAudio();
    } else {
      onClearError();
      onUnlockAudio();
      setAutoSpeak(true);
      await voiceLoop.startVoiceChat();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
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
      setShowSampleMenu(false);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const attachSampleDoc = async (path: string, label: string, prompt: string) => {
    setShowSampleMenu(false);
    try {
      const resp = await fetch(path);
      if (!resp.ok) return;
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        void handleUserInput(
          prompt,
          { base64, mimeType: blob.type || 'image/jpeg', previewUrl: dataUrl, label },
          `Uploaded ${label}`
        );
      };
      reader.readAsDataURL(blob);
    } catch {
      // ignore sample fetch error
    }
  };

  const handleCopyFinalSummary = async () => {
    if (!finalizedRecord) return;
    const d = finalizedRecord.draft;
    const lines = [
      `Sarkari Saathi — Finalized Application Draft`,
      `Scheme: ${d.schemeName}`,
      `Applicant: ${d.applicantName}`,
      `Location: ${d.district ? `${d.district}, ` : ''}${d.state}`,
      `Annual Income: ₹${d.annualIncomeInr.toLocaleString('en-IN')}`,
      d.landHectares > 0 ? `Land Area: ${d.landHectares} hectares` : '',
      `Category: ${d.category}`,
      `Documents Ready: ${d.documentChecklist.join(', ')}`,
      d.officialPortal ? `Official Portal: ${d.officialPortal}` : '',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const profileSummaryParts = [
    profileDraft.need ? profileDraft.need.charAt(0).toUpperCase() + profileDraft.need.slice(1) : null,
    profileDraft.state || null,
    profileDraft.incomeLabel || null,
  ].filter(Boolean) as string[];

  return (
    <section className="max-w-4xl mx-auto flex flex-col bg-white border border-[#E5DFD5] rounded-2xl overflow-hidden shadow-xs min-h-[calc(100vh-11rem)]">
      {/* Live Chat Header with 1-Click Hands-Free Start Voice Chat */}
      <div className="px-5 py-3.5 border-b border-[#E5DFD5] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-bold text-[#0F2547] leading-snug">
            {copy.title}
          </h1>
          <p className="text-xs text-[#64748B]">{copy.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Primary Hands-Free Voice Chat Toggle */}
          <button
            type="button"
            onClick={() => void handleToggleVoiceChat()}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              voiceLoop.active
                ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                : 'bg-[#1E7D4B] text-white hover:bg-[#166534]'
            }`}
          >
            {voiceLoop.active ? (
              <>
                <PhoneOff className="w-3.5 h-3.5" />
                {copy.endVoiceBtn}
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                {copy.startVoiceBtn}
              </>
            )}
          </button>

          <div className="inline-flex items-center gap-0.5 p-0.5 bg-[#EFEAE1] rounded-lg">
            {(['en', 'hi', 'ta', 'mr'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLanguageChange(code)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  language === code
                    ? 'bg-white text-[#0F2547] shadow-xs font-semibold'
                    : 'text-[#475569] hover:text-[#0F2547]'
                }`}
              >
                {LOCALES[code].nativeName}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setAutoSpeak((prev) => {
                if (!prev) onUnlockAudio();
                return !prev;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              autoSpeak || voiceLoop.active
                ? 'bg-[#FFF7F0] border-[#E87722] text-[#0F2547]'
                : 'bg-white border-[#D8D0C4] text-[#475569] hover:text-[#0F2547]'
            }`}
            title="Automatically speak Sarkari Saathi replies"
          >
            {autoSpeak || voiceLoop.active ? (
              <Volume2 className="w-3.5 h-3.5 text-[#E87722]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#64748B]" />
            )}
            <span className="hidden sm:inline">{copy.autoSpeakLabel}</span>
          </button>

          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                voiceLoop.stopVoiceChat();
                onStopAudio();
                setProfileDraft({ rawNotes: [] });
                setPendingQuestion(null);
                setHasSearchedOnce(false);
                setReviewDraft(null);
                setFinalizedRecord(null);
                onResetChat();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#D8D0C4] rounded-lg hover:text-[#0F2547] hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0"
              title="Start a new chat"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle Collected Profile Strip (appears once citizen shares any detail) */}
      {profileSummaryParts.length > 0 && (
        <div className="px-5 py-2 border-b border-[#F1EDE6] bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#475569]">
            <span className="font-semibold text-[#0F2547]">Details Collected:</span>
            <span>{profileSummaryParts.join(' · ')}</span>
          </div>
          {!hasSearchedOnce && !consulting && (
            <button
              type="button"
              onClick={() => {
                const prompt = buildProfileSearchPrompt(profileDraft);
                void triggerSchemeLookup(prompt, null, 'Check my eligible schemes now');
              }}
              className="text-xs font-semibold text-[#E87722] hover:underline whitespace-nowrap shrink-0"
            >
              Check Schemes Now
            </button>
          )}
        </div>
      )}

      {/* Scrollable Live Conversation Feed */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5 bg-[#FDFCFA]">
        {/* Initial Welcome Bubble */}
        <div className="flex flex-col items-start max-w-2xl">
          <div className="bg-white border border-[#E5DFD5] rounded-2xl rounded-tl-sm px-5 py-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="text-xs font-semibold text-[#1E7D4B]">Sarkari Saathi</div>
              <button
                type="button"
                disabled={ttsLoadingTurnId === 'welcome-greeting'}
                onClick={() => {
                  onUnlockAudio();
                  void onPlayAudio({
                    id: 'welcome-greeting',
                    role: 'assistant',
                    text: copy.greeting,
                    language,
                    timestamp: '',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#FFF7F0] border border-[#FED7AA] text-[#0F2547] hover:border-[#E87722] transition-colors whitespace-nowrap shrink-0"
              >
                {ttsLoadingTurnId === 'welcome-greeting' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#E87722]" />
                ) : (
                  <Volume2 className="w-3 h-3 text-[#E87722]" />
                )}
                {playingTurnId === 'welcome-greeting' ? locale.listeningLabel : locale.listenLabel}
              </button>
            </div>
            <p className="text-sm text-[#1E293B] leading-relaxed">{copy.greeting}</p>

            {/* Quick-Start Citizen Options */}
            <div className="flex flex-wrap gap-2 pt-1">
              {copy.starters.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  disabled={consulting}
                  onClick={() => void handleUserInput(starter.text, null, starter.label)}
                  className="px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg hover:border-[#E87722] hover:bg-[#FFF7F0] transition-colors disabled:opacity-50"
                >
                  {starter.label}
                </button>
              ))}
              <button
                type="button"
                disabled={consulting}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1E7D4B] bg-[#ECFDF5] border border-[#BBF7D0] rounded-lg hover:bg-[#D1FAE5] transition-colors disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {locale.uploadDocLabel}
              </button>
            </div>
          </div>
        </div>

        {/* Conversation Turns */}
        {turns.map((turn, idx) => {
          const isUser = turn.role === 'user';
          const isLatestAssistant = !isUser && idx === turns.length - 1;

          return (
            <div
              key={turn.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-2xl w-full sm:w-auto rounded-2xl px-5 py-4 border ${
                  isUser
                    ? 'bg-[#0F2547] text-white border-[#0F2547] rounded-tr-sm'
                    : 'bg-white text-[#0F2547] border-[#E5DFD5] rounded-tl-sm space-y-4'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      isUser ? 'text-white/80' : 'text-[#1E7D4B]'
                    }`}
                  >
                    {isUser ? 'You' : 'Sarkari Saathi'}
                    <span
                      className={`font-normal ml-2 ${isUser ? 'text-white/60' : 'text-[#64748B]'}`}
                    >
                      {turn.timestamp}
                    </span>
                  </span>

                  {!isUser && (
                    <button
                      type="button"
                      disabled={ttsLoadingTurnId === turn.id}
                      onClick={() => void onPlayAudio(turn)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#FFF7F0] border border-[#FED7AA] text-[#0F2547] hover:border-[#E87722] transition-colors whitespace-nowrap shrink-0"
                    >
                      {ttsLoadingTurnId === turn.id ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#E87722]" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-[#E87722]" />
                      )}
                      {playingTurnId === turn.id ? locale.listeningLabel : locale.listenLabel}
                    </button>
                  )}
                </div>

                {turn.imagePreviewUrl && (
                  <div className="mb-2.5">
                    <img
                      src={turn.imagePreviewUrl}
                      alt={turn.imageLabel || 'Uploaded document'}
                      referrerPolicy="no-referrer"
                      className="max-h-44 rounded-lg border border-white/20 object-contain bg-white/10"
                    />
                  </div>
                )}

                {isUser ? (
                  <p className="text-sm leading-relaxed whitespace-pre-line">{turn.text}</p>
                ) : (
                  <FormattedAnswer text={turn.text} />
                )}

                {/* Interactive Pre-Search Question Options directly inside the latest intake turn */}
                {isLatestAssistant && pendingQuestion && !consulting && (
                  <div className="pt-2 space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      {pendingQuestion.options.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => void handleUserInput(opt.value, null, opt.label)}
                          className="px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg hover:border-[#E87722] hover:bg-[#FFF7F0] transition-colors"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const prompt = buildProfileSearchPrompt(profileDraft);
                          void triggerSchemeLookup(prompt, null, pendingQuestion.skipLabel);
                        }}
                        className="font-semibold text-[#E87722] hover:underline"
                      >
                        {pendingQuestion.skipLabel}
                      </button>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        |
                      </span>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="font-medium text-[#1E7D4B] hover:underline"
                      >
                        Upload Document Photo Instead
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Selectable Scheme Options inside Chat */}
                {!isUser && turn.matchedSchemes && turn.matchedSchemes.length > 0 && (
                  <div className="pt-3 border-t border-[#F1EDE6] space-y-2.5">
                    <div className="text-xs font-semibold text-[#0F2547]">
                      Tap a Scheme (or say &ldquo;Select option 1&rdquo; / scheme name) to Draft &amp; Finalize:
                    </div>
                    <div className="space-y-2.5">
                      {turn.matchedSchemes.map((match, mIdx) => {
                        const found =
                          schemes.find((s) => s.schemeId === match.schemeId) ||
                          SEED_SCHEMES.find((s) => s.schemeId === match.schemeId);
                        const steps =
                          match.applySteps && match.applySteps.length > 0
                            ? match.applySteps
                            : found
                            ? getApplyStepsForScheme(found)
                            : [];
                        const stepsKey = `${turn.id}-${match.schemeId}`;
                        const stepsOpen = expandedStepsId === stepsKey;

                        return (
                          <div
                            key={match.schemeId}
                            className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3.5 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-2.5">
                                <span className="font-mono-tabular text-xs font-bold text-[#E87722] bg-white border border-[#FED7AA] w-5 h-5 rounded flex items-center justify-center shrink-0 mt-0.5">
                                  {mIdx + 1}
                                </span>
                                <div>
                                  <div className="text-sm font-semibold text-[#0F2547]">
                                    {match.schemeName}
                                  </div>
                                  <div className="text-xs text-[#475569] mt-0.5 leading-snug">
                                    {match.reason}
                                  </div>
                                </div>
                              </div>
                              {match.benefitAmountInr > 0 && (
                                <span className="font-mono-tabular text-xs font-bold text-[#1E7D4B] shrink-0">
                                  ₹{match.benefitAmountInr.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-[#475569] pl-7">
                              <strong className="text-[#0F2547]">Documents: </strong>
                              {match.requiredDocuments.join(', ')}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1 pl-7">
                              <button
                                type="button"
                                onClick={() =>
                                  openInlineDraftReview(buildDraftFromMatch(match), true)
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors whitespace-nowrap shrink-0"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                Select &amp; Draft
                              </button>

                              {steps.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedStepsId(stepsOpen ? null : stepsKey)
                                  }
                                  className="px-3 py-1.5 text-xs font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0"
                                >
                                  {stepsOpen ? 'Hide Steps' : 'How to Apply'}
                                </button>
                              )}

                              {match.officialPortal && (
                                <a
                                  href={match.officialPortal}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1E7D4B] hover:underline whitespace-nowrap shrink-0"
                                >
                                  Official Portal
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>

                            {stepsOpen && steps.length > 0 && (
                              <ol className="mt-2 pt-2 border-t border-[#E5DFD5] space-y-1.5 text-xs text-[#334155] pl-7">
                                {steps.map((s, sIdx) => (
                                  <li
                                    key={`${sIdx}-${s.slice(0, 15)}`}
                                    className="flex items-start gap-2"
                                  >
                                    <span className="font-mono-tabular font-semibold text-[#E87722] shrink-0">
                                      {sIdx + 1}.
                                    </span>
                                    <span>{s}</span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Official Citations */}
                {!isUser && turn.groundingSources && turn.groundingSources.length > 0 && (
                  <div className="pt-2.5 border-t border-[#F1EDE6]">
                    <div className="text-[11px] font-semibold text-[#64748B] mb-1">
                      Official Sources
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {turn.groundingSources.slice(0, 4).map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#0F2547] hover:text-[#E87722] underline underline-offset-2 max-w-[260px]"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Contextual Next-Step Options after scheme search */}
                {isLatestAssistant && !pendingQuestion && !consulting && (
                  <div className="pt-3 border-t border-[#F1EDE6] flex flex-wrap gap-2">
                    {turn.draftApplication && !reviewDraft && !finalizedRecord && (
                      <button
                        type="button"
                        onClick={() => openInlineDraftReview(turn.draftApplication!, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Draft &amp; Finalize {turn.draftApplication.schemeName}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F2547] bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
                    >
                      Upload Document to Verify
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void triggerSchemeLookup(
                          'Show me additional Central or State government schemes for this citizen profile.',
                          null,
                          'Check More Schemes'
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#0F2547] bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
                    >
                      Check More Schemes
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Live Changing Status Card inside Chat */}
        {consulting && (
          <div className="max-w-2xl">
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

        {/* Inline Application Review & Finalization Card inside Chat */}
        {reviewDraft && !consulting && (
          <div className="max-w-2xl bg-white border-2 border-[#E87722]/40 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1EDE6]">
              <div>
                <div className="text-xs font-semibold text-[#E87722] mb-0.5">
                  {copy.finalizeHeading}
                </div>
                <h3 className="font-display text-lg font-bold text-[#0F2547]">
                  {reviewDraft.schemeName}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Review your details below, or simply say &ldquo;Confirm and finalize&rdquo; if
                  Voice Chat is active.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewDraft(null)}
                aria-label="Close review card"
                className="p-1 text-[#64748B] hover:text-[#0F2547]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-[#475569]">Applicant Name</span>
                <input
                  type="text"
                  value={reviewDraft.applicantName}
                  onChange={(e) =>
                    setReviewDraft({ ...reviewDraft, applicantName: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg text-[#0F2547] focus:outline-none focus:border-[#0F2547]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-[#475569]">State</span>
                <input
                  type="text"
                  value={reviewDraft.state}
                  onChange={(e) => setReviewDraft({ ...reviewDraft, state: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg text-[#0F2547] focus:outline-none focus:border-[#0F2547]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-[#475569]">District / Village</span>
                <input
                  type="text"
                  value={reviewDraft.district}
                  placeholder="Enter your district"
                  onChange={(e) => setReviewDraft({ ...reviewDraft, district: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg text-[#0F2547] focus:outline-none focus:border-[#0F2547]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-[#475569]">Annual Family Income (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={reviewDraft.annualIncomeInr}
                  onChange={(e) =>
                    setReviewDraft({
                      ...reviewDraft,
                      annualIncomeInr: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg text-[#0F2547] font-mono-tabular focus:outline-none focus:border-[#0F2547]"
                />
              </label>
            </div>

            <div className="bg-[#FAF8F5] border border-[#EAE4DA] rounded-xl p-3.5 space-y-2">
              <div className="text-xs font-semibold text-[#0F2547]">
                Confirm Required Documents Ready
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {reviewDraft.documentChecklist.map((doc) => (
                  <label key={doc} className="flex items-center gap-2 text-xs text-[#334155]">
                    <input
                      type="checkbox"
                      checked={Boolean(checkedDocs[doc])}
                      onChange={(e) =>
                        setCheckedDocs((prev) => ({ ...prev, [doc]: e.target.checked }))
                      }
                      className="rounded border-[#CBD5E1] accent-[#1E7D4B]"
                    />
                    <span>{doc}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-[#64748B]">
                {isSignedIn
                  ? 'Will save directly to your account.'
                  : 'You can finalize now & print/copy, or sign in to save online.'}
              </span>
              <button
                type="button"
                disabled={finalizing}
                onClick={() => void handleConfirmFinalize()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors disabled:opacity-50"
              >
                {finalizing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {copy.finalizeBtn}
              </button>
            </div>
          </div>
        )}

        {/* Finalized Confirmation Card inside Chat */}
        {finalizedRecord && !consulting && (
          <div className="max-w-2xl bg-[#ECFDF5] border border-[#BBF7D0] rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#1E7D4B] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-[#166534]">
                  {copy.finalizedBadge} · {finalizedRecord.timestamp}
                </div>
                <h3 className="font-display text-lg font-bold text-[#0F2547] mt-0.5">
                  {finalizedRecord.draft.schemeName}
                </h3>
                <p className="text-xs text-[#334155] mt-1">
                  Applicant: <strong>{finalizedRecord.draft.applicantName}</strong> ·{' '}
                  {finalizedRecord.draft.district ? `${finalizedRecord.draft.district}, ` : ''}
                  {finalizedRecord.draft.state} · Income: ₹
                  {finalizedRecord.draft.annualIncomeInr.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {finalizedRecord.draft.applySteps && finalizedRecord.draft.applySteps.length > 0 && (
              <div className="bg-white/90 border border-[#BBF7D0] rounded-xl p-3.5 space-y-1.5">
                <div className="text-xs font-semibold text-[#0F2547]">
                  Next Steps to Submit on the Official Portal or CSC Center:
                </div>
                <ol className="text-xs text-[#334155] space-y-1">
                  {finalizedRecord.draft.applySteps.map((step, i) => (
                    <li key={`${i}-${step.slice(0, 14)}`} className="flex items-start gap-2">
                      <span className="font-mono-tabular font-semibold text-[#1E7D4B] shrink-0">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {finalizedRecord.draft.officialPortal && (
                <a
                  href={finalizedRecord.draft.officialPortal}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E7D4B] rounded-lg hover:bg-[#166534] transition-colors"
                >
                  Open Official Portal to Submit
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              <button
                type="button"
                onClick={handleCopyFinalSummary}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-[#1E7D4B]" />
                {copiedSummary ? 'Copied Summary!' : 'Copy Details'}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Form
              </button>

              {!isSignedIn && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="px-3.5 py-2 text-xs font-medium text-[#0F2547] underline underline-offset-2 hover:text-[#E87722]"
                >
                  Sign in to save to account
                </button>
              )}
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Live Hands-Free Voice Status Strip (Visible whenever Start Voice Chat is active) */}
      {voiceLoop.active && (
        <div className="px-4 py-2.5 border-t border-[#E5DFD5] bg-[#FFF7F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Live Audio Meter Bars */}
            <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
              {[0.35, 0.65, 1, 0.7, 0.4].map((scale, idx) => {
                const activeBar =
                  voiceLoop.phase === 'listening' || voiceLoop.phase === 'hearing_speech';
                const heightPx = activeBar
                  ? Math.max(4, Math.round(4 + voiceLoop.volumeLevel * 12 * scale))
                  : 4;
                return (
                  <span
                    key={idx}
                    className={`w-1 rounded-full transition-all duration-75 ${
                      voiceLoop.phase === 'hearing_speech'
                        ? 'bg-[#1E7D4B]'
                        : activeBar
                        ? 'bg-[#E87722]'
                        : 'bg-[#CBD5E1]'
                    }`}
                    style={{ height: `${heightPx}px` }}
                  />
                );
              })}
            </div>

            <div className="min-w-0">
              <div className="text-xs font-medium text-[#0F2547] truncate">
                {consulting
                  ? getShortStageButtonLabel(language, searchProgress.stage)
                  : isSpeakingAudio
                  ? copy.speakingHint
                  : voiceLoop.phase === 'transcribing'
                  ? copy.transcribingHint
                  : voiceLoop.micSignalWarning
                  ? 'No microphone audio detected — check your browser or device mic is unmuted.'
                  : voiceLoop.phase === 'hearing_speech'
                  ? copy.hearingHint
                  : copy.listeningHint}
              </div>
              {voiceLoop.lastHeardText && !consulting && voiceLoop.phase !== 'transcribing' && (
                <div className="text-[11px] text-[#1E7D4B] truncate">
                  Heard: &ldquo;{voiceLoop.lastHeardText}&rdquo;
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(voiceLoop.phase === 'listening' || voiceLoop.phase === 'hearing_speech') &&
              !consulting &&
              !isSpeakingAudio && (
                <button
                  type="button"
                  onClick={() => voiceLoop.flushSpeechNow()}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    voiceLoop.phase === 'hearing_speech'
                      ? 'text-white bg-[#1E7D4B] hover:bg-[#166534]'
                      : 'text-[#0F2547] bg-white border border-[#D8D0C4] hover:border-[#0F2547]'
                  }`}
                >
                  Send Now
                </button>
              )}
            {isSpeakingAudio && (
              <button
                type="button"
                onClick={onStopAudio}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0F2547] bg-white border border-[#D8D0C4] rounded-md hover:border-[#0F2547] whitespace-nowrap shrink-0"
              >
                <SkipForward className="w-3 h-3" />
                Skip &amp; Speak
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Sticky Input & Document Bar */}
      <div className="border-t border-[#E5DFD5] bg-white px-4 py-3.5 space-y-2.5">
        {errorBanner && (
          <div className="flex items-center justify-between gap-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={onClearError}
              className="font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {attachedImage && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-[#E5DFD5]">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={attachedImage.previewUrl}
                alt={attachedImage.label}
                referrerPolicy="no-referrer"
                className="w-12 h-9 object-cover rounded border border-[#D8D0C4] shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0F2547] truncate">
                  {attachedImage.label}
                </div>
                <div className="text-[11px] text-[#1E7D4B]">
                  Ready to scan — tap Send to check schemes directly from this document
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove attached photo"
              className="p-1 text-[#64748B] hover:text-[#0F2547]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showSampleMenu && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-[#E5DFD5] text-xs">
            <span className="text-[#64748B] font-medium">Upload photo or test sample:</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 rounded-md bg-white border border-[#D8D0C4] text-[#0F2547] font-medium hover:border-[#0F2547]"
            >
              Choose Image File
            </button>
            <button
              type="button"
              onClick={() =>
                void attachSampleDoc(
                  SAMPLE_RATION_CARD_PATH,
                  'Sample Ration Card (Sunita Devi)',
                  'Please read this ration card and tell me which government schemes my family qualifies for.'
                )
              }
              className="px-2.5 py-1 rounded-md bg-white border border-[#D8D0C4] text-[#0F2547] hover:border-[#E87722]"
            >
              {locale.tryRationCard}
            </button>
            <button
              type="button"
              onClick={() =>
                void attachSampleDoc(
                  SAMPLE_LAND_RECORD_PATH,
                  'Sample Land Record (Ramesh Patil)',
                  'Please inspect this 7/12 land record and show me farming subsidies I can apply for.'
                )
              }
              className="px-2.5 py-1 rounded-md bg-white border border-[#D8D0C4] text-[#0F2547] hover:border-[#E87722]"
            >
              {locale.tryLandRecord}
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleUserInput(inputText);
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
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
            onClick={() => setShowSampleMenu((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#0F2547] bg-white border border-[#D8D0C4] rounded-lg hover:border-[#0F2547] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Upload Ration Card, 7/12 Land Record, or Income Certificate"
          >
            <FileText className="w-4 h-4 text-[#0F2547]" />
            <span className="hidden sm:inline">Upload Doc</span>
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={copy.inputPlaceholder}
            disabled={consulting}
            className="flex-1 min-w-[180px] px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#D8D0C4] rounded-lg text-[#0F2547] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0F2547] disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={consulting || (!inputText.trim() && !attachedImage)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#E87722] rounded-lg hover:bg-[#D16615] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {consulting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="hidden sm:inline">
                  {getShortStageButtonLabel(language, searchProgress.stage)}
                </span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Send</span>
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}

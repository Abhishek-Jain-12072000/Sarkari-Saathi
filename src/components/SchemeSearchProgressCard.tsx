import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Loader2 } from 'lucide-react';
import { LanguageCode } from '../types/sarkari';

export type SearchStageId = 'reading' | 'searching_gov' | 'matching' | 'drafting';

interface SchemeSearchProgressCardProps {
  language: LanguageCode;
  stage: SearchStageId;
  hasDocument: boolean;
  sourcesCount: number;
  matchedCount: number;
  matchedNames: string[];
}

interface StageCopy {
  heading: string;
  steps: {
    reading: string;
    readingDoc: string;
    searching_gov: string;
    matching: string;
    drafting: string;
  };
  rotatingSubtitles: string[];
  sourcesFoundLabel: (n: number) => string;
  matchedLabel: (names: string[], count: number) => string;
}

const PROGRESS_COPY: Record<LanguageCode, StageCopy> = {
  en: {
    heading: 'Finding Your Eligible Government Schemes',
    steps: {
      reading: 'Understanding your details & location',
      readingDoc: 'Reading details from your uploaded document photo',
      searching_gov: 'Searching official .gov.in & myscheme.gov.in portals',
      matching: 'Checking eligibility rules, income caps & benefits',
      drafting: 'Preparing your plain-language answer & application draft',
    },
    rotatingSubtitles: [
      'Checking live official Indian government portals...',
      'Verifying benefit amounts and required documents...',
      'Comparing Central and State welfare schemes for you...',
      'Almost done — organizing your application steps...',
    ],
    sourcesFoundLabel: (n) => `${n} official government source${n === 1 ? '' : 's'} checked`,
    matchedLabel: (names, count) =>
      names.length > 0
        ? `Matched: ${names.join(', ')}`
        : `${count} matching scheme${count === 1 ? '' : 's'} found`,
  },
  hi: {
    heading: 'आपके लिए सरकारी योजनाएं खोजी जा रही हैं',
    steps: {
      reading: 'आपकी जानकारी समझी जा रही है',
      readingDoc: 'आपके अपलोड किए गए दस्तावेज़ को पढ़ा जा रहा है',
      searching_gov: 'आधिकारिक .gov.in और myscheme.gov.in पोर्टल पर खोज जारी है',
      matching: 'पात्रता नियम, आय सीमा और लाभ की जांच हो रही है',
      drafting: 'आसान भाषा में उत्तर और आवेदन ड्राफ्ट तैयार किया जा रहा है',
    },
    rotatingSubtitles: [
      'आधिकारिक सरकारी वेबसाइटों से ताज़ा जानकारी ली जा रही है...',
      'लाभ राशि और आवश्यक दस्तावेज़ों की पुष्टि हो रही है...',
      'केंद्र और राज्य सरकार की योजनाओं का मिलान किया जा रहा है...',
      'लगभग तैयार — आपके आवेदन के चरण बनाए जा रहे हैं...',
    ],
    sourcesFoundLabel: (n) => `${n} आधिकारिक सरकारी स्रोत जांचे गए`,
    matchedLabel: (names, count) =>
      names.length > 0 ? `मिली योजनाएं: ${names.join(', ')}` : `${count} उपयुक्त योजनाएं मिलीं`,
  },
  ta: {
    heading: 'உங்களுக்கான அரசு திட்டங்களைத் தேடுகிறது',
    steps: {
      reading: 'உங்கள் விவரங்களைப் புரிந்துகொள்கிறது',
      readingDoc: 'நீங்கள் பதிவேற்றிய ஆவணப் புகைப்படத்தைப் படிக்கிறது',
      searching_gov: 'அதிகாரப்பூர்வ .gov.in மற்றும் myscheme.gov.in தளங்களில் தேடுகிறது',
      matching: 'தகுதி விதிகள், வருமான வரம்பு & பலன்களைச் சரிபார்க்கிறது',
      drafting: 'எளிய விளக்கம் மற்றும் விண்ணப்ப நகலைத் தயாரிக்கிறது',
    },
    rotatingSubtitles: [
      'அதிகாரப்பூர்வ இந்திய அரசு தளங்களில் தேடுகிறது...',
      'உதவித்தொகை மற்றும் தேவையான ஆவணங்களைச் சரிபார்க்கிறது...',
      'மத்திய மற்றும் மாநில அரசு திட்டங்களை ஒப்பிடுகிறது...',
      'முடியப்போகிறது — விண்ணப்ப படிகளைத் தயாரிக்கிறது...',
    ],
    sourcesFoundLabel: (n) => `${n} அதிகாரப்பூர்வ அரசு தளங்கள் சரிபார்க்கப்பட்டன`,
    matchedLabel: (names, count) =>
      names.length > 0 ? `பொருந்தியவை: ${names.join(', ')}` : `${count} பொருத்தமான திட்டங்கள்`,
  },
  mr: {
    heading: 'तुमच्यासाठी सरकारी योजना शोधल्या जात आहेत',
    steps: {
      reading: 'तुमची माहिती समजून घेतली जात आहे',
      readingDoc: 'तुम्ही अपलोड केलेला कागदपत्राचा फोटो वाचला जात आहे',
      searching_gov: 'अधिकृत .gov.in आणि myscheme.gov.in पोर्टलवर शोध सुरू आहे',
      matching: 'पात्रता नियम, उत्पन्न मर्यादा आणि लाभ तपासले जात आहेत',
      drafting: 'सोप्या भाषेत उत्तर आणि अर्जाचा मसुदा तयार केला जात आहे',
    },
    rotatingSubtitles: [
      'अधिकृत सरकारी संकेतस्थळांवरून अद्ययावत माहिती घेतली जात आहे...',
      'लाभाची रक्कम आणि आवश्यक कागदपत्रे तपासली जात आहेत...',
      'केंद्र आणि राज्य सरकारच्या योजनांची तुलना केली जात आहे...',
      'जवळपास पूर्ण — अर्जाच्या पायऱ्या तयार होत आहेत...',
    ],
    sourcesFoundLabel: (n) => `${n} अधिकृत सरकारी स्रोत तपासले गेले`,
    matchedLabel: (names, count) =>
      names.length > 0 ? `जुळलेल्या योजना: ${names.join(', ')}` : `${count} योग्य योजना सापडल्या`,
  },
};

const STAGE_ORDER: SearchStageId[] = ['reading', 'searching_gov', 'matching', 'drafting'];

export function getShortStageButtonLabel(language: LanguageCode, stage: SearchStageId): string {
  const labels: Record<LanguageCode, Record<SearchStageId, string>> = {
    en: {
      reading: 'Reading Details...',
      searching_gov: 'Searching .gov.in...',
      matching: 'Matching Schemes...',
      drafting: 'Preparing Draft...',
    },
    hi: {
      reading: 'जानकारी पढ़ रहे हैं...',
      searching_gov: '.gov.in पर खोज...',
      matching: 'योजनाएं मिलान...',
      drafting: 'ड्राफ्ट तैयार...',
    },
    ta: {
      reading: 'விவரம் படிக்கிறது...',
      searching_gov: '.gov.in தேடுகிறது...',
      matching: 'திட்டங்கள் சரிபார்ப்பு...',
      drafting: 'நகல் தயாரிக்கிறது...',
    },
    mr: {
      reading: 'माहिती वाचत आहे...',
      searching_gov: '.gov.in वर शोध...',
      matching: 'योजना तपासत आहे...',
      drafting: 'मसुदा तयार...',
    },
  };
  return labels[language][stage];
}

export function SchemeSearchProgressCard({
  language,
  stage,
  hasDocument,
  sourcesCount,
  matchedCount,
  matchedNames,
}: SchemeSearchProgressCardProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const copy = PROGRESS_COPY[language];
  const activeIdx = STAGE_ORDER.indexOf(stage);
  const subtitleIdx = Math.floor(elapsedSec / 3) % copy.rotatingSubtitles.length;

  // Smooth progress percentage that reflects real stage + subtle forward motion within stage
  const basePercent = [16, 42, 70, 90][activeIdx] ?? 20;
  const subBonus = Math.min(12, elapsedSec * 1.2);
  const progressPercent = Math.min(96, Math.round(basePercent + (activeIdx < 3 ? subBonus * 0.6 : subBonus * 0.3)));

  return (
    <div
      className="bg-white border border-[#E5DFD5] rounded-xl p-6 space-y-5"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#FFF7F0] border border-[#FED7AA] flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4 text-[#E87722]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#0F2547]">{copy.heading}</h3>
            <p className="text-xs text-[#475569] mt-0.5">{copy.rotatingSubtitles[subtitleIdx]}</p>
          </div>
        </div>
        <span className="font-mono-tabular text-xs font-medium text-[#64748B] shrink-0">
          {elapsedSec}s
        </span>
      </div>

      {/* Clean Progress Bar */}
      <div className="h-1.5 w-full bg-[#EFEAE1] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#E87722] transition-all duration-700 ease-out rounded-full"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Live Step-by-Step Status List */}
      <ol className="space-y-3">
        {STAGE_ORDER.map((stepId, idx) => {
          const isCompleted = idx < activeIdx;
          const isCurrent = idx === activeIdx;

          const label =
            stepId === 'reading'
              ? hasDocument
                ? copy.steps.readingDoc
                : copy.steps.reading
              : copy.steps[stepId];

          let liveDetail: string | null = null;
          if (stepId === 'searching_gov' && sourcesCount > 0 && idx <= activeIdx) {
            liveDetail = copy.sourcesFoundLabel(sourcesCount);
          } else if (stepId === 'matching' && (matchedCount > 0 || matchedNames.length > 0) && idx <= activeIdx) {
            liveDetail = copy.matchedLabel(matchedNames, matchedCount);
          }

          return (
            <li key={stepId} className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4 text-[#1E7D4B]" />
                ) : isCurrent ? (
                  <Loader2 className="w-4 h-4 text-[#E87722] animate-spin" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-[#CBD5E1] text-[10px] font-mono-tabular text-[#94A3B8] flex items-center justify-center">
                    {idx + 1}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs leading-snug ${
                    isCurrent
                      ? 'font-semibold text-[#0F2547]'
                      : isCompleted
                      ? 'font-medium text-[#334155]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {label}
                </div>
                {liveDetail && (
                  <div className="text-[11px] font-medium text-[#1E7D4B] mt-0.5 truncate">
                    {liveDetail}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

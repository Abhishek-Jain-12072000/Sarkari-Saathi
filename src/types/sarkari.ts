export type LanguageCode = 'en' | 'hi' | 'ta' | 'mr';

export type SchemeCategory = 'farming' | 'education' | 'health' | 'pension';

export type ApplicationStatus = 'draft' | 'ready_to_submit' | 'submitted';

export interface SchemeRecord {
  schemeId: string;
  name: string;
  category: SchemeCategory;
  ministry: string;
  benefitSummary: string;
  benefitAmountInr: number;
  maxIncomeInr: number;
  maxLandHectares: number;
  eligibilitySummary: string;
  requiredDocuments: string[];
  officialPortal: string;
  stateScope: string;
  applySteps?: string[];
  isLiveSearchResult?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CitizenSessionRecord {
  sessionId: string;
  userId: string;
  language: LanguageCode;
  title: string;
  lastQuery: string;
  summary: string;
  matchedSchemeIds: string[];
  extractedFacts: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DraftApplicationRecord {
  applicationId: string;
  userId: string;
  schemeId: string;
  schemeName: string;
  applicantName: string;
  state: string;
  district: string;
  annualIncomeInr: number;
  landHectares: number;
  category: string;
  language: LanguageCode;
  status: ApplicationStatus;
  documentChecklist: string[];
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ToolTraceItem {
  toolName: string;
  args: Record<string, unknown>;
  resultSummary: string;
}

export interface EvaluatedSchemeMatch {
  schemeId: string;
  schemeName: string;
  category: SchemeCategory;
  benefitSummary: string;
  benefitAmountInr: number;
  eligibilityStatus: 'eligible' | 'likely_eligible' | 'needs_verification' | 'not_eligible';
  reason: string;
  requiredDocuments: string[];
  officialPortal: string;
  applySteps?: string[];
}

export interface DraftApplicationSeed {
  schemeId: string;
  schemeName: string;
  applicantName: string;
  state: string;
  district: string;
  annualIncomeInr: number;
  landHectares: number;
  category: string;
  documentChecklist: string[];
  notes: string;
  officialPortal?: string;
  applySteps?: string[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AgentConsultResponse {
  reply: string;
  language: LanguageCode;
  extractedFacts: string[];
  toolTrace: ToolTraceItem[];
  matchedSchemes: EvaluatedSchemeMatch[];
  draftApplication: DraftApplicationSeed | null;
  groundingSources?: GroundingSource[];
  firestoreEmptyCatalog?: boolean;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: LanguageCode;
  imagePreviewUrl?: string;
  imageLabel?: string;
  extractedFacts?: string[];
  toolTrace?: ToolTraceItem[];
  matchedSchemes?: EvaluatedSchemeMatch[];
  draftApplication?: DraftApplicationSeed | null;
  groundingSources?: GroundingSource[];
  timestamp: string;
}

export interface UserActivityRecord {
  userId: string;
  displayName: string;
  email: string;
  language: LanguageCode;
  consultationsCount: number;
  lastActiveAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveServerStats {
  activeVisitorsNow: number;
  activeGuestsNow: number;
  totalUniqueVisitors: number;
  totalConsultations: number;
  documentScans: number;
  voiceTranscriptions: number;
  audioPlaybacks: number;
  schemeSearches: number;
  byLanguage: Record<string, number>;
  recentEvents: Array<{
    id: string;
    type: 'consult_text' | 'consult_document' | 'voice_transcribe' | 'audio_tts' | 'scheme_search';
    language: string;
    visitorKey: string;
    timestamp: number;
  }>;
}

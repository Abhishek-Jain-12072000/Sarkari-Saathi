import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
};

const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const serverDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

const PORT = Number(process.env.PORT) || 3000;
const AGENT_MODEL = 'gemini-4-hydrogen';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the environment.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface FirestoreScheme {
  schemeId: string;
  name: string;
  category: 'farming' | 'education' | 'health' | 'pension';
  ministry: string;
  benefitSummary: string;
  benefitAmountInr: number;
  maxIncomeInr: number;
  maxLandHectares: number;
  eligibilitySummary: string;
  requiredDocuments: string[];
  officialPortal: string;
  stateScope: string;
}

async function fetchLiveSchemesFromFirestore(): Promise<FirestoreScheme[]> {
  const snapshot = await getDocs(collection(serverDb, 'schemes'));
  if (snapshot.empty) {
    return [];
  }

  return snapshot.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      schemeId: String(d.schemeId ?? docSnap.id),
      name: String(d.name ?? ''),
      category: (d.category as FirestoreScheme['category']) ?? 'farming',
      ministry: String(d.ministry ?? ''),
      benefitSummary: String(d.benefitSummary ?? ''),
      benefitAmountInr: Number(d.benefitAmountInr ?? 0),
      maxIncomeInr: Number(d.maxIncomeInr ?? 0),
      maxLandHectares: Number(d.maxLandHectares ?? 0),
      eligibilitySummary: String(d.eligibilitySummary ?? ''),
      requiredDocuments: Array.isArray(d.requiredDocuments)
        ? d.requiredDocuments.map((item) => String(item))
        : [],
      officialPortal: String(d.officialPortal ?? ''),
      stateScope: String(d.stateScope ?? 'All India'),
    };
  });
}

const lookupSchemesDeclaration: FunctionDeclaration = {
  name: 'lookup_schemes_in_firestore',
  description:
    'Look up live Indian government welfare schemes from the Firestore schemes collection filtered by category, income, land size, or keyword.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      category: {
        type: Type.STRING,
        description: "Optional category filter: 'farming', 'education', 'health', 'pension', or 'all'.",
      },
      annualIncomeInr: {
        type: Type.NUMBER,
        description: 'Optional annual household income in INR to filter income-capped schemes.',
      },
      landHectares: {
        type: Type.NUMBER,
        description: 'Optional agricultural landholding in hectares.',
      },
      keyword: {
        type: Type.STRING,
        description: 'Optional search keyword like ration, crop, scholarship, hospital, or pension.',
      },
    },
  },
};

const searchOfficialGovSitesDeclaration: FunctionDeclaration = {
  name: 'search_official_gov_sites',
  description:
    'Search official Indian government portals (myscheme.gov.in, pmkisan.gov.in, pmfby.gov.in, scholarships.gov.in, beneficiary.nha.gov.in, nsap.nic.in) via Google Search grounding to retrieve current eligibility rules, benefit amounts, documents, and official .gov.in links.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      searchQuery: {
        type: Type.STRING,
        description:
          'Specific query about Indian government welfare schemes (e.g. "PM-KISAN PMFBY Ayushman Bharat eligibility Maharashtra small farmer gov.in").',
      },
    },
    required: ['searchQuery'],
  },
};

const evaluateEligibilityDeclaration: FunctionDeclaration = {
  name: 'evaluate_scheme_eligibility',
  description:
    'Evaluate citizen eligibility against a scheme (from Firestore or official .gov.in search results) and record the verdict, reasoning, and document checklist.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      schemeId: {
        type: Type.STRING,
        description: 'Slug ID for the scheme (from Firestore or lowercase hyphenated slug like pm-kisan).',
      },
      schemeName: {
        type: Type.STRING,
        description: 'Official scheme name.',
      },
      category: {
        type: Type.STRING,
        description: "Category: 'farming', 'education', 'health', or 'pension'.",
      },
      benefitSummary: {
        type: Type.STRING,
        description: 'Short plain-language benefit summary.',
      },
      benefitAmountInr: {
        type: Type.NUMBER,
        description: 'Benefit amount in INR (0 if non-monetary).',
      },
      requiredDocuments: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'List of required supporting documents.',
      },
      officialPortal: {
        type: Type.STRING,
        description: 'Official .gov.in portal URL.',
      },
      eligibilityStatus: {
        type: Type.STRING,
        description: "Verdict: 'eligible', 'likely_eligible', 'needs_verification', or 'not_eligible'.",
      },
      reason: {
        type: Type.STRING,
        description: 'Plain-language explanation comparing the citizen situation with official rules.',
      },
      extractedFacts: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Key citizen facts extracted from their voice/text query or uploaded document photo.',
      },
    },
    required: ['schemeId', 'eligibilityStatus', 'reason'],
  },
};

const prepareApplicationDraftDeclaration: FunctionDeclaration = {
  name: 'prepare_application_draft',
  description:
    'Pre-fill a citizen scheme application draft and required document checklist for the top eligible scheme.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      schemeId: {
        type: Type.STRING,
        description: 'The scheme slug ID.',
      },
      schemeName: {
        type: Type.STRING,
        description: 'Official scheme name.',
      },
      applicantName: {
        type: Type.STRING,
        description: 'Citizen or Head of Family name (from document photo or prompt; use Citizen Applicant if unknown).',
      },
      state: {
        type: Type.STRING,
        description: 'Indian state name (e.g., Maharashtra, Tamil Nadu, Uttar Pradesh).',
      },
      district: {
        type: Type.STRING,
        description: 'District name if known, else empty string.',
      },
      annualIncomeInr: {
        type: Type.NUMBER,
        description: 'Annual household income in INR.',
      },
      landHectares: {
        type: Type.NUMBER,
        description: 'Cultivable landholding in hectares (0 if non-farmer).',
      },
      category: {
        type: Type.STRING,
        description: 'Citizen profile category (e.g., Small & Marginal Farmer, Priority Household, Student, Senior Citizen).',
      },
      requiredDocuments: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Required document checklist items.',
      },
      notes: {
        type: Type.STRING,
        description: 'Helpful submission instructions and verification notes.',
      },
    },
    required: ['schemeId', 'applicantName', 'state', 'annualIncomeInr', 'landHectares', 'category'],
  },
};

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  ta: 'Tamil (Tamil script)',
  mr: 'Marathi (Devanagari script)',
};

const ADMIN_EMAIL = 'devstar3839@gcplab.me';

interface LiveActivityEvent {
  id: string;
  type: 'consult_text' | 'consult_document' | 'voice_transcribe' | 'audio_tts' | 'scheme_search';
  language: string;
  visitorKey: string;
  timestamp: number;
}

const activeVisitors = new Map<string, { lastSeen: number; firstSeen: number; language: string; isSignedIn: boolean }>();
const recentActivityEvents: LiveActivityEvent[] = [];
const usageCounters = {
  totalConsultations: 0,
  documentScans: 0,
  voiceTranscriptions: 0,
  audioPlaybacks: 0,
  schemeSearches: 0,
  byLanguage: { en: 0, hi: 0, ta: 0, mr: 0 } as Record<string, number>,
};

function recordServerEvent(
  type: LiveActivityEvent['type'],
  language: string,
  visitorId?: string
) {
  const safeLang = language in LANGUAGE_NAMES ? language : 'en';
  const key = (visitorId || 'guest').slice(0, 48);
  const now = Date.now();
  const prev = activeVisitors.get(key);
  activeVisitors.set(key, {
    firstSeen: prev?.firstSeen ?? now,
    lastSeen: now,
    language: safeLang,
    isSignedIn: prev?.isSignedIn ?? false,
  });

  if (type === 'consult_text' || type === 'consult_document') {
    usageCounters.totalConsultations += 1;
    usageCounters.byLanguage[safeLang] = (usageCounters.byLanguage[safeLang] || 0) + 1;
    if (type === 'consult_document') usageCounters.documentScans += 1;
  } else if (type === 'voice_transcribe') {
    usageCounters.voiceTranscriptions += 1;
  } else if (type === 'audio_tts') {
    usageCounters.audioPlaybacks += 1;
  } else if (type === 'scheme_search') {
    usageCounters.schemeSearches += 1;
  }

  recentActivityEvents.unshift({
    id: `ev-${now}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    language: safeLang,
    visitorKey: key.slice(0, 10),
    timestamp: now,
  });
  if (recentActivityEvents.length > 40) {
    recentActivityEvents.length = 40;
  }
}

async function verifyAdminIdToken(authHeader?: string): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return false;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    return Boolean(account && account.email === ADMIN_EMAIL && account.emailVerified === true);
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: AGENT_MODEL,
      databaseId: firebaseConfig.firestoreDatabaseId,
    });
  });

  app.post('/api/analytics/ping', (req: Request, res: Response) => {
    const { visitorId, language = 'en', isSignedIn = false } = (req.body ?? {}) as {
      visitorId?: string;
      language?: string;
      isSignedIn?: boolean;
    };
    if (typeof visitorId === 'string' && visitorId.trim().length >= 4) {
      const key = visitorId.trim().slice(0, 48);
      const now = Date.now();
      const prev = activeVisitors.get(key);
      activeVisitors.set(key, {
        firstSeen: prev?.firstSeen ?? now,
        lastSeen: now,
        language: language in LANGUAGE_NAMES ? language : 'en',
        isSignedIn: Boolean(isSignedIn),
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/stats', async (req: Request, res: Response) => {
    const isVerifiedAdmin = await verifyAdminIdToken(req.headers.authorization);
    if (!isVerifiedAdmin) {
      res.status(403).json({ error: 'Administrator verification required.' });
      return;
    }

    const now = Date.now();
    const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
    let activeNowCount = 0;
    let activeGuestCount = 0;
    for (const v of activeVisitors.values()) {
      if (now - v.lastSeen <= ACTIVE_WINDOW_MS) {
        activeNowCount += 1;
        if (!v.isSignedIn) activeGuestCount += 1;
      }
    }

    res.json({
      activeVisitorsNow: activeNowCount,
      activeGuestsNow: activeGuestCount,
      totalUniqueVisitors: activeVisitors.size,
      totalConsultations: usageCounters.totalConsultations,
      documentScans: usageCounters.documentScans,
      voiceTranscriptions: usageCounters.voiceTranscriptions,
      audioPlaybacks: usageCounters.audioPlaybacks,
      schemeSearches: usageCounters.schemeSearches,
      byLanguage: usageCounters.byLanguage,
      recentEvents: recentActivityEvents.slice(0, 20),
    });
  });

  app.post('/api/agent/consult', async (req: Request, res: Response) => {
    try {
      const {
        message,
        language = 'en',
        imageBase64,
        imageMimeType,
        audioBase64,
        audioMimeType,
        history = [],
        visitorId,
      } = req.body as {
        message?: string;
        language?: string;
        imageBase64?: string;
        imageMimeType?: string;
        audioBase64?: string;
        audioMimeType?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        visitorId?: string;
      };

      if (!message && !imageBase64 && !audioBase64) {
        res.status(400).json({ error: 'Please provide a question, voice recording, or document photo.' });
        return;
      }

      recordServerEvent(
        imageBase64 ? 'consult_document' : 'consult_text',
        language,
        visitorId
      );

      const wantsStream = Boolean(req.headers.accept?.includes('application/x-ndjson'));
      const sendStreamLine = (payload: Record<string, unknown>) => {
        if (!wantsStream) return;
        res.write(`${JSON.stringify(payload)}\n`);
      };

      if (wantsStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        sendStreamLine({
          event: 'stage',
          stage: 'reading',
          hasDocument: Boolean(imageBase64),
        });
      }

      const ai = getGeminiClient();
      const targetLang = LANGUAGE_NAMES[language] ?? 'English';

      const systemInstruction = `You are Sarkari Saathi, a warm, trustworthy, plain-language Indian government scheme navigator.
Your goal: help Indian citizens discover schemes they qualify for, verify uploaded document photos (such as Ration Cards, 7/12 Land Records, Income Certificates, or Aadhaar/Student IDs), explain eligibility transparently, and draft an application.

Strict Rules:
1. Live Firestore schemes and live .gov.in Google Search grounding are ALREADY prefetched in System Context. Do NOT call lookup_schemes_in_firestore or search_official_gov_sites if the information is already in System Context (only call them if an uploaded document photo or audio reveals new details like a specific state/crop/income that were not in the text query).
2. If Firestore returns 0 schemes or lacks a requested scheme, rely on the verified official .gov.in search results so the citizen ALWAYS receives an immediate, accurate answer.
3. If an image or audio file is attached, carefully read every printed field (name, state, district, annual income, land area in hectares, crop/irrigation, family members, category) or spoken detail.
4. In a SINGLE tool-calling turn, call evaluate_scheme_eligibility for the top 2 to 3 relevant schemes AND prepare_application_draft for the strongest matching scheme together.
5. Write your final spoken/written response in ${targetLang}. Keep it warm, jargon-free, and concise (under 150 words — since full scheme cards, checklists, and draft forms are displayed right next to your message and the user can click Listen for audio playback).`;

      const userParts: Part[] = [];
      if (imageBase64 && imageMimeType) {
        userParts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      if (audioBase64 && audioMimeType) {
        userParts.push({
          inlineData: {
            mimeType: audioMimeType,
            data: audioBase64,
          },
        });
      }
      userParts.push({
        text:
          message?.trim() ||
          'Please read the attached document/audio, check my eligible Indian government schemes using Firestore and official .gov.in portals, explain simply, and prepare an application draft.',
      });

      const contents: Content[] = [];
      for (const h of history.slice(-6)) {
        contents.push({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        });
      }
      contents.push({ role: 'user', parts: userParts });

      const tools = [
        {
          functionDeclarations: [
            lookupSchemesDeclaration,
            searchOfficialGovSitesDeclaration,
            evaluateEligibilityDeclaration,
            prepareApplicationDraftDeclaration,
          ],
        },
      ];

      const toolTrace: Array<{
        toolName: string;
        args: Record<string, unknown>;
        resultSummary: string;
      }> = [];
      const matchedSchemesMap = new Map<
        string,
        {
          schemeId: string;
          schemeName: string;
          category: FirestoreScheme['category'];
          benefitSummary: string;
          benefitAmountInr: number;
          eligibilityStatus: 'eligible' | 'likely_eligible' | 'needs_verification' | 'not_eligible';
          reason: string;
          requiredDocuments: string[];
          officialPortal: string;
        }
      >();
      const extractedFactsSet = new Set<string>();
      const groundingSourcesMap = new Map<string, { title: string; uri: string }>();
      let draftApplication: {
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
      } | null = null;
      let firestoreEmptyCatalog = false;
      let cachedSchemes: FirestoreScheme[] | null = null;

      const collectGrounding = (resp: Awaited<ReturnType<typeof ai.models.generateContent>>) => {
        const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const chunk of chunks) {
            const web = (chunk as { web?: { uri?: string; title?: string } }).web;
            if (web?.uri) {
              groundingSourcesMap.set(web.uri, {
                title: web.title || web.uri,
                uri: web.uri,
              });
            }
          }
        }
      };

      const tStart = Date.now();
      const timings: Record<string, number> = {};
      sendStreamLine({
        event: 'stage',
        stage: 'searching_gov',
      });
      const [prefetchedSchemes, govSearchSummary] = await Promise.all([
        fetchLiveSchemesFromFirestore()
          .then((res) => {
            timings.firestoreMs = Date.now() - tStart;
            return res;
          })
          .catch(() => {
            timings.firestoreMs = Date.now() - tStart;
            return [] as FirestoreScheme[];
          }),
        message?.trim()
          ? ai.models
              .generateContent({
                model: 'gemini-4-hydrogen',
                contents: `${message.trim()} — Search official Indian government portals (gov.in, nic.in, myscheme.gov.in). Briefly list top 3 eligible schemes with exact INR benefit, eligibility cap, required documents, and official URL.`,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              })
              .then((resp) => {
                timings.govSearchMs = Date.now() - tStart;
                collectGrounding(resp);
                return resp.text?.trim() || '';
              })
              .catch(() => {
                timings.govSearchMs = Date.now() - tStart;
                return '';
              })
          : Promise.resolve(''),
      ]);

      cachedSchemes = prefetchedSchemes;
      if (cachedSchemes.length === 0) {
        firestoreEmptyCatalog = true;
      }

      toolTrace.push({
        toolName: 'lookup_schemes_in_firestore (Prefetch)',
        args: { databaseId: firebaseConfig.firestoreDatabaseId },
        resultSummary:
          cachedSchemes.length > 0
            ? `Loaded ${cachedSchemes.length} live scheme(s) from Firestore`
            : 'Firestore /schemes has 0 docs — using live .gov.in grounding',
      });

      if (govSearchSummary) {
        toolTrace.push({
          toolName: 'search_official_gov_sites (Google Search)',
          args: { query: message?.trim().slice(0, 80) },
          resultSummary: `Grounded ${groundingSourcesMap.size} official web source(s)`,
        });
      }

      const contextBrief = [
        `Live Firestore Schemes (${cachedSchemes.length}): ${
          cachedSchemes.length > 0
            ? JSON.stringify(
                cachedSchemes.map((s) => ({
                  schemeId: s.schemeId,
                  name: s.name,
                  category: s.category,
                  benefitAmountInr: s.benefitAmountInr,
                  maxIncomeInr: s.maxIncomeInr,
                  maxLandHectares: s.maxLandHectares,
                  eligibilitySummary: s.eligibilitySummary,
                  requiredDocuments: s.requiredDocuments,
                  officialPortal: s.officialPortal,
                }))
              )
            : '0 documents seeded yet.'
        }`,
        govSearchSummary ? `Live Official .gov.in Search Grounding:\n${govSearchSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      contents.push({
        role: 'user',
        parts: [{ text: `System Context:\n${contextBrief}` }],
      });

      timings.prefetchTotalMs = Date.now() - tStart;

      sendStreamLine({
        event: 'stage',
        stage: 'matching',
        sourcesCount: groundingSourcesMap.size,
        schemesCount: cachedSchemes.length,
      });

      const tRound0 = Date.now();
      let response = await ai.models.generateContent({
        model: AGENT_MODEL,
        contents,
        config: {
          systemInstruction,
          tools,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      timings.agentRound0Ms = Date.now() - tRound0;

      let rounds = 0;
      while (response.functionCalls && response.functionCalls.length > 0 && rounds < 5) {
        rounds += 1;
        const previousContent = response.candidates?.[0]?.content;
        if (!previousContent) break;

        contents.push(previousContent);
        const functionResponseParts: Part[] = [];

        for (const call of response.functionCalls) {
          const callName = call.name ?? '';
          const args = (call.args ?? {}) as Record<string, unknown>;

          if (callName === 'lookup_schemes_in_firestore') {
            if (!cachedSchemes) {
              cachedSchemes = await fetchLiveSchemesFromFirestore();
            }
            if (cachedSchemes.length === 0) {
              firestoreEmptyCatalog = true;
              const emptyResult = {
                source: 'firestore',
                emptyCatalog: true,
                count: 0,
                schemes: [],
                message:
                  'Firestore /schemes collection currently has 0 documents. Use googleSearch to look up live official Indian government (.gov.in / myscheme.gov.in) scheme rules and eligibility.',
              };
              toolTrace.push({
                toolName: callName,
                args,
                resultSummary: 'Firestore returned 0 schemes — falling back to live .gov.in search grounding',
              });
              functionResponseParts.push({
                functionResponse: {
                  id: call.id,
                  name: callName,
                  response: emptyResult,
                },
              });
              continue;
            }

            const catFilter = typeof args.category === 'string' ? args.category.toLowerCase() : 'all';
            const keyword = typeof args.keyword === 'string' ? args.keyword.toLowerCase() : '';
            const income = typeof args.annualIncomeInr === 'number' ? args.annualIncomeInr : undefined;
            const land = typeof args.landHectares === 'number' ? args.landHectares : undefined;

            let filtered = cachedSchemes;
            if (catFilter && catFilter !== 'all') {
              filtered = filtered.filter((s) => s.category === catFilter);
            }
            if (keyword) {
              const kwMatch = filtered.filter(
                (s) =>
                  s.name.toLowerCase().includes(keyword) ||
                  s.benefitSummary.toLowerCase().includes(keyword) ||
                  s.eligibilitySummary.toLowerCase().includes(keyword) ||
                  s.category.toLowerCase().includes(keyword)
              );
              if (kwMatch.length > 0) filtered = kwMatch;
            }
            if (income !== undefined && income > 0) {
              const incomeMatch = filtered.filter((s) => s.maxIncomeInr === 0 || income <= s.maxIncomeInr);
              if (incomeMatch.length > 0) filtered = incomeMatch;
            }
            if (land !== undefined && land > 0) {
              const landMatch = filtered.filter((s) => s.maxLandHectares === 0 || land <= s.maxLandHectares);
              if (landMatch.length > 0) filtered = landMatch;
            }

            const resultPayload = {
              source: 'firestore',
              databaseId: firebaseConfig.firestoreDatabaseId,
              count: filtered.length,
              schemes: filtered,
            };

            toolTrace.push({
              toolName: callName,
              args,
              resultSummary: `Loaded ${filtered.length} live scheme(s) from Firestore`,
            });

            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: resultPayload,
              },
            });
          } else if (callName === 'search_official_gov_sites') {
            const searchQuery = String(args.searchQuery ?? 'Indian government schemes eligibility gov.in');
            const searchResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `${searchQuery} — Focus on official Indian government portals (gov.in, nic.in, myscheme.gov.in). Summarize exact eligibility criteria, benefit amounts, required documents, and official URLs.`,
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
            collectGrounding(searchResp);
            const sourcesList = Array.from(groundingSourcesMap.values());
            toolTrace.push({
              toolName: 'search_official_gov_sites (Google Search)',
              args: { searchQuery },
              resultSummary: `Grounded ${sourcesList.length} official web source(s)`,
            });
            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: {
                  summary: searchResp.text?.trim() || 'No search summary returned.',
                  sources: sourcesList.slice(0, 8),
                },
              },
            });
          } else if (callName === 'evaluate_scheme_eligibility') {
            if (!cachedSchemes) {
              cachedSchemes = await fetchLiveSchemesFromFirestore();
            }
            const schemeId = String(args.schemeId ?? 'scheme');
            const status = (args.eligibilityStatus as
              | 'eligible'
              | 'likely_eligible'
              | 'needs_verification'
              | 'not_eligible') ?? 'needs_verification';
            const reason = String(args.reason ?? '');
            const facts = Array.isArray(args.extractedFacts) ? args.extractedFacts : [];
            facts.forEach((f) => {
              if (typeof f === 'string' && f.trim()) extractedFactsSet.add(f.trim());
            });

            const scheme = cachedSchemes.find((s) => s.schemeId === schemeId);
            const rawCat = typeof args.category === 'string' ? args.category.toLowerCase() : 'farming';
            const safeCat: FirestoreScheme['category'] =
              rawCat === 'education' || rawCat === 'health' || rawCat === 'pension' ? rawCat : 'farming';
            const docsFromArgs = Array.isArray(args.requiredDocuments)
              ? args.requiredDocuments.map((d) => String(d))
              : [];

            matchedSchemesMap.set(schemeId, {
              schemeId,
              schemeName: scheme?.name || String(args.schemeName || schemeId),
              category: scheme?.category || safeCat,
              benefitSummary: scheme?.benefitSummary || String(args.benefitSummary || reason),
              benefitAmountInr: scheme?.benefitAmountInr ?? (Number(args.benefitAmountInr) || 0),
              eligibilityStatus: status,
              reason,
              requiredDocuments:
                scheme?.requiredDocuments && scheme.requiredDocuments.length > 0
                  ? scheme.requiredDocuments
                  : docsFromArgs.length > 0
                  ? docsFromArgs
                  : ['Aadhaar Card', 'Ration Card / Income Certificate', 'Bank Passbook'],
              officialPortal:
                scheme?.officialPortal || String(args.officialPortal || 'https://www.myscheme.gov.in'),
            });

            toolTrace.push({
              toolName: callName,
              args: { schemeId, eligibilityStatus: status },
              resultSummary: `Evaluated ${scheme ? scheme.name : String(args.schemeName || schemeId)}: ${status}`,
            });

            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: { recorded: true, schemeId, status },
              },
            });
          } else if (callName === 'prepare_application_draft') {
            if (!cachedSchemes) {
              cachedSchemes = await fetchLiveSchemesFromFirestore();
            }
            const schemeId = String(args.schemeId ?? 'scheme');
            const scheme = cachedSchemes.find((s) => s.schemeId === schemeId);
            const docsFromArgs = Array.isArray(args.requiredDocuments)
              ? args.requiredDocuments.map((d) => String(d))
              : [];

            draftApplication = {
              schemeId: scheme?.schemeId || schemeId,
              schemeName: scheme?.name || String(args.schemeName || schemeId),
              applicantName: String(args.applicantName ?? 'Citizen Applicant'),
              state: String(args.state ?? 'Maharashtra'),
              district: String(args.district ?? ''),
              annualIncomeInr: Number(args.annualIncomeInr ?? 0),
              landHectares: Number(args.landHectares ?? 0),
              category: String(args.category ?? 'General'),
              documentChecklist:
                scheme?.requiredDocuments && scheme.requiredDocuments.length > 0
                  ? scheme.requiredDocuments
                  : docsFromArgs.length > 0
                  ? docsFromArgs
                  : ['Aadhaar Card', 'Ration Card / Income Certificate', 'Bank Passbook'],
              notes: String(args.notes ?? scheme?.eligibilitySummary ?? 'Verify details on official portal.'),
            };

            toolTrace.push({
              toolName: callName,
              args: { schemeId, applicantName: args.applicantName },
              resultSummary: `Drafted application form for ${draftApplication.schemeName}`,
            });

            functionResponseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: { drafted: true, schemeId },
              },
            });
          }
        }

        if (functionResponseParts.length === 0) break;
        contents.push({ role: 'user', parts: functionResponseParts });

        sendStreamLine({
          event: 'stage',
          stage: 'drafting',
          sourcesCount: groundingSourcesMap.size,
          matchedCount: matchedSchemesMap.size,
          matchedNames: Array.from(matchedSchemesMap.values())
            .map((m) => m.schemeName)
            .slice(0, 3),
        });

        const tRoundN = Date.now();
        response = await ai.models.generateContent({
          model: AGENT_MODEL,
          contents,
          config: {
            systemInstruction,
            tools,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        timings[`agentRound${rounds}Ms`] = Date.now() - tRoundN;
      }

      const isGovDomain = (text: string) =>
        /\.(gov\.in|nic\.in|ac\.in)\b/i.test(text) || /myscheme|vikaspedia|pmkisan|pmfby|nha\.gov/i.test(text);
      const groundingSources = Array.from(groundingSourcesMap.values())
        .sort((a, b) => Number(isGovDomain(b.title + ' ' + b.uri)) - Number(isGovDomain(a.title + ' ' + a.uri)))
        .slice(0, 8);
      timings.totalMs = Date.now() - tStart;
      console.log('[consult] timings:', JSON.stringify(timings));

      const replyText =
        response.text?.trim() ||
        'I checked the live scheme rules and official government portals. Please review the matched schemes and draft application.';

      const finalPayload = {
        reply: replyText,
        language,
        extractedFacts: Array.from(extractedFactsSet),
        toolTrace,
        matchedSchemes: Array.from(matchedSchemesMap.values()),
        draftApplication,
        groundingSources,
        firestoreEmptyCatalog,
      };

      if (wantsStream) {
        sendStreamLine({ event: 'result', data: finalPayload });
        res.end();
      } else {
        res.json(finalPayload);
      }
    } catch (error) {
      console.error('Agent consult error:', error);
      const message = error instanceof Error ? error.message : 'Failed to process agent consultation.';
      if (res.headersSent) {
        res.write(`${JSON.stringify({ event: 'error', error: message })}\n`);
        res.end();
      } else {
        res.status(500).json({ error: message });
      }
    }
  });

  app.post('/api/audio/transcribe', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType, language = 'en', visitorId } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        language?: string;
        visitorId?: string;
      };

      if (!audioBase64 || !mimeType) {
        res.status(400).json({ error: 'Missing audioBase64 or mimeType.' });
        return;
      }

      recordServerEvent('voice_transcribe', language, visitorId);

      const ai = getGeminiClient();
      const targetLang = LANGUAGE_NAMES[language] ?? 'the spoken language';
      const response = await ai.models.generateContent({
        model: TRANSCRIBE_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: `Transcribe the spoken citizen voice accurately in ${targetLang}. If the recording contains only silence or background noise with no intelligible speech, return an empty string. Return only the spoken words with no extra notes or brackets.`,
            },
          ],
        },
      });

      const rawTranscript = response.text?.trim() ?? '';
      const cleanedTranscript = /^(\[(silence|noise|inaudible|blank_audio)\]|\((silence|noise|no\s*speech)\))$/i.test(
        rawTranscript
      )
        ? ''
        : rawTranscript;
      res.json({ transcript: cleanedTranscript });
    } catch (error) {
      console.error('Transcription error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Audio transcription failed.',
      });
    }
  });

  app.post('/api/audio/speak', async (req: Request, res: Response) => {
    try {
      const { text, language = 'en', visitorId } = req.body as {
        text?: string;
        language?: string;
        visitorId?: string;
      };
      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      recordServerEvent('audio_tts', language, visitorId);

      const ai = getGeminiClient();
      const cleanText = text.replace(/[*#_`]/g, '').slice(0, 1200);
      const langLabel = LANGUAGE_NAMES[language] ?? 'English';

      let base64Audio: string | undefined;
      try {
        const response = await ai.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: `Warm, clear, respectful civic helpline assistant speaking in ${langLabel}`,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        });
        base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      } catch (ttsErr) {
        const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
        if (msg.includes('speechMetadata') || msg.includes('speechConfig') || msg.includes('INVALID_ARGUMENT')) {
          const fallbackResp = await ai.models.generateContent({
            model: TTS_MODEL,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Read the following message aloud in a warm, clear, respectful civic helpline voice in ${langLabel}:\n${cleanText}`,
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
            },
          });
          base64Audio = fallbackResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        } else {
          throw ttsErr;
        }
      }

      if (!base64Audio) {
        res.status(502).json({ error: 'Speech model returned no audio output.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('TTS error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Speech synthesis failed.',
      });
    }
  });

  app.post('/api/schemes/search', async (req: Request, res: Response) => {
    try {
      const {
        query = '',
        category = 'all',
        existingIds = [],
        existingNames = [],
        visitorId,
      } = req.body as {
        query?: string;
        category?: string;
        existingIds?: string[];
        existingNames?: string[];
        visitorId?: string;
      };

      recordServerEvent('scheme_search', 'en', visitorId);

      const ai = getGeminiClient();
      const catHint = category && category !== 'all' ? ` in category "${category}"` : '';
      const queryHint = query.trim() ? ` matching "${query.trim()}"` : '';
      const excludeList = existingNames.slice(0, 20).join(', ');

      const searchPrompt = `Search official Indian government portals (myscheme.gov.in, gov.in, nic.in) and return 4 real Indian central or state government welfare schemes${catHint}${queryHint}.
Do NOT include any of these already-listed schemes: ${excludeList || 'none'}.
Allowed categories for the "category" field are strictly: "farming", "education", "health", "pension" (map housing/livelihood/women welfare to the closest of those four).

Return ONLY a valid JSON array of 4 objects (no markdown prose outside the JSON) with these exact fields:
- schemeId: lowercase hyphenated slug (e.g. "namo-shetkari-mahasanman")
- name: official scheme name
- category: one of "farming" | "education" | "health" | "pension"
- ministry: ministry or state department name
- benefitSummary: concise 1-sentence benefit description with INR amount
- benefitAmountInr: numeric annual or cover amount in INR (0 if non-monetary)
- maxIncomeInr: numeric income limit in INR (0 if no income cap)
- maxLandHectares: numeric land limit in hectares (0 if N/A)
- eligibilitySummary: clear 1-2 sentence eligibility summary
- requiredDocuments: array of 3-5 document strings
- officialPortal: official .gov.in or .nic.in URL
- stateScope: e.g. "All India" or state name
- applySteps: array of 4 clear numbered-style step strings explaining how a citizen applies online or at a CSC`;

      const searchResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = searchResp.text?.trim() || '[]';
      let parsed: Array<Record<string, unknown>> = [];

      const tryExtractArray = (text: string): Array<Record<string, unknown>> | null => {
        const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
        const start = cleaned.indexOf('[');
        const end = cleaned.lastIndexOf(']');
        if (start === -1 || end === -1 || end <= start) return null;
        try {
          const arr = JSON.parse(cleaned.slice(start, end + 1));
          return Array.isArray(arr) ? arr : null;
        } catch {
          return null;
        }
      };

      parsed = tryExtractArray(rawText) ?? [];
      if (parsed.length === 0 && rawText.length > 20) {
        const formatResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Convert this Indian government scheme search result into a JSON array of schemes:\n\n${rawText}`,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  schemeId: { type: Type.STRING },
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  ministry: { type: Type.STRING },
                  benefitSummary: { type: Type.STRING },
                  benefitAmountInr: { type: Type.NUMBER },
                  maxIncomeInr: { type: Type.NUMBER },
                  maxLandHectares: { type: Type.NUMBER },
                  eligibilitySummary: { type: Type.STRING },
                  requiredDocuments: { type: Type.ARRAY, items: { type: Type.STRING } },
                  officialPortal: { type: Type.STRING },
                  stateScope: { type: Type.STRING },
                  applySteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
          },
        });
        parsed = tryExtractArray(formatResp.text ?? '[]') ?? [];
      }

      const existingSet = new Set(existingIds.map((id) => id.toLowerCase()));
      const schemes = parsed
        .map((item) => {
          const rawCat = String(item.category ?? 'farming').toLowerCase();
          const safeCat =
            rawCat === 'education' || rawCat === 'health' || rawCat === 'pension'
              ? rawCat
              : 'farming';
          const schemeId = String(item.schemeId ?? item.name ?? `scheme-${Date.now()}`)
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 80);

          return {
            schemeId,
            name: String(item.name ?? 'Government Scheme').slice(0, 120),
            category: safeCat,
            ministry: String(item.ministry ?? 'Government of India').slice(0, 120),
            benefitSummary: String(item.benefitSummary ?? '').slice(0, 240),
            benefitAmountInr: Math.max(0, Number(item.benefitAmountInr) || 0),
            maxIncomeInr: Math.max(0, Number(item.maxIncomeInr) || 0),
            maxLandHectares: Math.max(0, Number(item.maxLandHectares) || 0),
            eligibilitySummary: String(item.eligibilitySummary ?? '').slice(0, 500),
            requiredDocuments: Array.isArray(item.requiredDocuments)
              ? item.requiredDocuments.slice(0, 8).map((d) => String(d))
              : ['Aadhaar Card', 'Ration Card / Income Certificate', 'Bank Passbook'],
            officialPortal: String(item.officialPortal ?? 'https://www.myscheme.gov.in').slice(0, 200),
            stateScope: String(item.stateScope ?? 'All India').slice(0, 80),
            applySteps: Array.isArray(item.applySteps)
              ? item.applySteps
                  .slice(0, 5)
                  .map((s) => String(s).replace(/^\d+[.)]\s*/, '').trim())
                  .filter(Boolean)
              : [],
            isLiveSearchResult: true,
          };
        })
        .filter((s) => s.schemeId && s.name && !existingSet.has(s.schemeId));

      const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
      const sources: Array<{ title: string; uri: string }> = [];
      if (Array.isArray(chunks)) {
        for (const chunk of chunks) {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            sources.push({ title: web.title || web.uri, uri: web.uri });
          }
        }
      }

      res.json({ schemes, sources: sources.slice(0, 6) });
    } catch (error) {
      console.error('Scheme search error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load live schemes.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sarkari Saathi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

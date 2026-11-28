import { useState } from 'react';
import { Mic, BrainCircuit, Database, MessageSquareText, FileCheck2 } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Speak, type, or upload',
    desc: 'Ask in your own language or upload a photo of a Ration Card, 7/12 Land Record, or Income Certificate.',
    icon: Mic,
  },
  {
    num: '02',
    title: 'Reads your details',
    desc: 'Understands Hindi, Tamil, Marathi, and English—and extracts key fields from uploaded documents automatically.',
    icon: BrainCircuit,
  },
  {
    num: '03',
    title: 'Checks live .gov.in rules',
    desc: 'Matches your profile against curated central & state welfare schemes and live official .gov.in portals.',
    icon: Database,
  },
  {
    num: '04',
    title: 'Explains simply with audio',
    desc: 'Gives a clear eligibility answer in plain language with one-tap spoken audio playback.',
    icon: MessageSquareText,
  },
  {
    num: '05',
    title: 'Prepares your draft',
    desc: 'Builds a document checklist, step-by-step application guide, and pre-filled form you can print or take to a CSC center.',
    icon: FileCheck2,
  },
];

export function HowItWorksSection() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section className="space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-[#E5DFD5] rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-8 flex flex-col justify-center">
          <p className="text-xs font-medium tracking-wide text-[#B45309] mb-2">
            Built for Everyday Citizens
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2547] mb-4">
            Making government welfare schemes simple to find and apply for
          </h2>
          <p className="text-sm sm:text-base text-[#334155] leading-relaxed mb-6">
            Farm subsidies, student scholarships, pensions, and health cover often go unclaimed
            because scheme rules are scattered across websites and written in difficult official
            language. Sarkari Saathi checks your eligibility from official .gov.in portals, explains
            everything clearly in your language, and prepares a ready-to-use application draft.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[#F1EDE6]">
            <div>
              <div className="font-mono-tabular text-xl font-bold text-[#0F2547]">4</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Languages (EN, HI, TA, MR)
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-xl font-bold text-[#0F2547]">12+</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Curated + Live .gov.in Schemes
              </div>
            </div>
            <div>
              <div className="font-mono-tabular text-xl font-bold text-[#1E7D4B]">Voice + Text</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Spoken Answers &amp; Draft Forms
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[260px] bg-[#EFEAE1] relative">
          {!imgFailed ? (
            <img
              src="/src/assets/images/civic_hero_emblem_1795760416405.jpg"
              alt="Indian farmer and daughter reviewing welfare schemes on a smartphone"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F5EFE6] to-[#E8DFD1]">
              <BrainCircuit className="w-10 h-10 text-[#0F2547] mb-3" />
              <div className="text-sm font-semibold text-[#0F2547]">
                Sarkari Saathi Citizen Guide
              </div>
            </div>
          )}
        </div>
      </div>

      <div>
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F2547] mb-5">
          Five simple steps from question to ready application
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="bg-white border border-[#E5DFD5] rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="font-mono-tabular text-xs font-semibold text-[#E87722]">
                      {step.num}
                    </span>
                    <Icon className="w-4 h-4 text-[#0F2547]" />
                  </div>
                  <h4 className="text-sm font-semibold text-[#0F2547] mb-2">{step.title}</h4>
                  <p className="text-xs text-[#475569] leading-relaxed">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

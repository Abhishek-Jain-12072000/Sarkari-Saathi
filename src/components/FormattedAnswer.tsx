import React from 'react';

interface FormattedAnswerProps {
  text: string;
}

function renderInlineBold(line: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0F2547]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function FormattedAnswer({ text }: FormattedAnswerProps) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed === '---' || trimmed === '***') {
      return;
    }

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const heading = trimmed.replace(/^#{2,3}\s+/, '');
      blocks.push(
        <h4 key={idx} className="text-sm font-semibold text-[#0F2547] pt-2 first:pt-0">
          {renderInlineBold(heading)}
        </h4>
      );
      return;
    }

    const numberedMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (numberedMatch) {
      blocks.push(
        <div key={idx} className="flex items-start gap-2.5 pl-0.5">
          <span className="font-mono-tabular text-xs font-semibold text-[#E87722] mt-0.5 shrink-0">
            {numberedMatch[1]}.
          </span>
          <p className="text-sm text-[#1E293B] leading-relaxed">
            {renderInlineBold(numberedMatch[2])}
          </p>
        </div>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      blocks.push(
        <div key={idx} className="flex items-start gap-2 pl-1">
          <span className="text-[#1E7D4B] font-semibold mt-0.5 shrink-0" aria-hidden="true">
            •
          </span>
          <p className="text-sm text-[#1E293B] leading-relaxed">
            {renderInlineBold(bulletMatch[1])}
          </p>
        </div>
      );
      return;
    }

    blocks.push(
      <p key={idx} className="text-sm text-[#1E293B] leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });

  return <div className="space-y-2">{blocks}</div>;
}

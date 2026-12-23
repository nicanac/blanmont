import React from 'react';

/** **bold** and *italic* of one line. */
function inline(text: string): React.ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .map((part, i) =>
      part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
    );
}

/**
 * The committee report on screen and on paper. It reads the few Markdown signs the report uses (titles,
 * lists, bold, a rule, one line in italics), so the text to copy stays the only source.
 */
export default function MarkdownText({ text }: { text: string }): React.ReactElement {
  const blocks: React.ReactNode[] = [];
  let items: string[] = [];
  const closeList = (): void => {
    if (items.length === 0) return;
    blocks.push(
      <ul key={blocks.length} className="list-disc space-y-1 pl-5">
        {items.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>
    );
    items = [];
  };

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      items.push(line.slice(2));
      continue;
    }
    closeList();
    const key = blocks.length;
    if (!line) continue;
    if (line === '---') {
      blocks.push(<hr key={key} className="border-line dark:border-night-line" />);
    } else if (line.startsWith('#### ')) {
      blocks.push(
        <h5 key={key} className="pt-1 font-semiwide text-sm font-bold">
          {line.slice(5)}
        </h5>
      );
    } else if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={key} className="font-semiwide text-base font-bold">
          {line.slice(4)}
        </h4>
      );
    } else if (/^\*[^*].*\*$/.test(line)) {
      blocks.push(
        <p key={key} className="italic text-ink-3 dark:text-snow-3">
          {line.slice(1, -1)}
        </p>
      );
    } else {
      blocks.push(<p key={key}>{inline(line)}</p>);
    }
  }
  closeList();

  return (
    <div className="max-w-prose space-y-2 text-xs leading-relaxed text-ink dark:text-snow">
      {blocks}
    </div>
  );
}

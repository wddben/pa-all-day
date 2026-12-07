import React from 'react';

interface RichInlineTextProps {
  text: string;
}

/**
 * Renders inline markdown (**bold**, `code`) and safe HTML inline tags (<b>, <strong>, <i>, <em>)
 * cleanly without leaking raw markup tokens anywhere in the UI.
 */
export function RichInlineText({ text }: RichInlineTextProps) {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|<b>[\s\S]*?<\/b>|<strong>[\s\S]*?<\/strong>|<i>[\s\S]*?<\/i>|<em>[\s\S]*?<\/em>)/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) {
      parts.push(text.slice(last, m.index));
    }
    const tok = m[0];
    const low = tok.toLowerCase();
    if (tok.startsWith('**')) {
      parts.push(
        <strong key={k++} style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
          {tok.slice(2, -2)}
        </strong>,
      );
    } else if (low.startsWith('<b>') || low.startsWith('<strong>')) {
      const inner = tok.replace(/^<(?:b|strong)>/i, '').replace(/<\/(?:b|strong)>$/i, '');
      parts.push(
        <strong key={k++} style={{ color: 'var(--ink-primary)', fontWeight: 650 }}>
          {inner}
        </strong>,
      );
    } else if (low.startsWith('<i>') || low.startsWith('<em>')) {
      const inner = tok.replace(/^<(?:i|em)>/i, '').replace(/<\/(?:i|em)>$/i, '');
      parts.push(
        <em key={k++} style={{ fontStyle: 'italic' }}>
          {inner}
        </em>,
      );
    } else if (tok.startsWith('`')) {
      parts.push(
        <code
          key={k++}
          className="num-tabular"
          style={{
            padding: '1px 5px',
            borderRadius: '4px',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
            fontSize: '0.92em',
            color: 'var(--accent)',
          }}
        >
          {tok.slice(1, -1)}
        </code>,
      );
    }
    last = m.index + tok.length;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return <>{parts}</>;
}

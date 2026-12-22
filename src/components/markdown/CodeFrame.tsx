import {
  Children,
  isValidElement,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { toggleCodeWrap, useCodeWrap } from '@/components/markdown/codeWrap';
import { CopyButton } from '@/components/markdown/CopyButton';
import { useT } from '@/lib/i18n';

/** A block longer than this can be folded, to read on past it. */
const LONG_CODE_LINES = 30;
const FOLDED_HEIGHT_PX = 480;

/** The language and text of a fenced block, from the <code> markdown put in its <pre>. */
export function readFencedCode(children: ReactNode): { language?: string; code: string } {
  const [first] = Children.toArray(children);
  if (!isValidElement(first)) return { code: '' };
  const { className, children: content } = (
    first as ReactElement<{ className?: string; children?: ReactNode }>
  ).props;
  return {
    // To the next space: `c++` and `c#` are names too.
    language: /(?:^|\s)language-(\S+)/.exec(className ?? '')?.[1],
    code: Array.isArray(content) ? content.join('') : String(content ?? ''),
  };
}

function isLong(code: string): boolean {
  let lines = 1;
  for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1)) {
    if ((lines += 1) > LONG_CODE_LINES) return true;
  }
  return false;
}

/**
 * A fenced code block's frame: the language, a wrap toggle shared by every
 * block (and every tab), folding for a long one, and copy. Nothing here measures
 * the page: a block re-renders with each word that arrives, and a measurement
 * then lays out the whole reply again.
 */
export function CodeFrame({
  code,
  language,
  className = '',
  children,
  ...preProps
}: HTMLAttributes<HTMLPreElement> & { code: string; language?: string }) {
  const t = useT();
  const wrap = useCodeWrap();
  const [folded, setFolded] = useState(false);
  const isFolded = folded && isLong(code);
  return (
    <div className="code-block">
      <div className="code-block__bar">
        <span className="code-block__lang">{language ?? 'text'}</span>
        <div className="code-block__actions">
          <button
            type="button"
            className="code-block__action"
            onClick={toggleCodeWrap}
            title={t(wrap ? 'code.disableWrap' : 'code.enableWrap')}
          >
            {t(wrap ? 'code.unwrap' : 'code.wrap')}
          </button>
          {isLong(code) && (
            <button
              type="button"
              className="code-block__action"
              aria-expanded={!isFolded}
              onClick={() => setFolded(!isFolded)}
            >
              {t(isFolded ? 'code.expand' : 'code.collapse')}
            </button>
          )}
          <CopyButton text={code} label={t('code.copy')} />
        </div>
      </div>
      <pre
        {...preProps}
        className={`overflow-auto relative ${className}`}
        style={isFolded ? { maxHeight: FOLDED_HEIGHT_PX } : undefined}
        data-wrap={wrap}
      >
        {children}
        {isFolded && <div className="pre-fade" aria-hidden />}
      </pre>
    </div>
  );
}

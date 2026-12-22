import { useEffect, useMemo, useState } from 'react';
import {
  highlight,
  isGrammarReady,
  loadGrammar,
  normalizeLanguage,
} from '@/components/markdown/prism';

export function CodeBlock({
  code,
  language,
  streaming = false,
}: {
  code: string;
  language?: string;
  streaming?: boolean;
}) {
  const grammar = normalizeLanguage(language);
  const [loaded, setLoaded] = useState<string>();
  const ready = loaded === grammar || isGrammarReady(grammar);
  useEffect(() => {
    if (ready) return;
    let shown = true;
    void loadGrammar(grammar).then(() => shown && setLoaded(grammar));
    return () => {
      shown = false;
    };
  }, [grammar, ready]);
  const html = useMemo(
    () => highlight(code, grammar, !streaming),
    // `ready` turns when the grammar arrives, which `highlight` reads for itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, grammar, ready, streaming],
  );
  // Only Prism's output or the escaped source: model output never reaches here raw.
  return <code className={`language-${grammar}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

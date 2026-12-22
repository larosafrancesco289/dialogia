// Module: markdown/prism
// Responsibility: Syntax highlighting for fenced code: loads Prism and the grammar a
// block names on demand, and keeps the HTML it produced for finished blocks. Every
// string CodeBlock hands to innerHTML comes from here, so this is the file to audit.

type PrismLib = typeof import('prismjs');

/** A grammar beyond the four in Prism itself, and those it extends, which must load first. */
const GRAMMARS: Record<string, { load: () => Promise<unknown>; extends?: string[] }> = {
  bash: { load: () => import('prismjs/components/prism-bash') },
  c: { load: () => import('prismjs/components/prism-c') },
  cpp: { load: () => import('prismjs/components/prism-cpp'), extends: ['c'] },
  csharp: { load: () => import('prismjs/components/prism-csharp') },
  dart: { load: () => import('prismjs/components/prism-dart') },
  diff: { load: () => import('prismjs/components/prism-diff') },
  docker: { load: () => import('prismjs/components/prism-docker') },
  go: { load: () => import('prismjs/components/prism-go') },
  graphql: { load: () => import('prismjs/components/prism-graphql') },
  haskell: { load: () => import('prismjs/components/prism-haskell') },
  ini: { load: () => import('prismjs/components/prism-ini') },
  java: { load: () => import('prismjs/components/prism-java') },
  json: { load: () => import('prismjs/components/prism-json') },
  jsx: { load: () => import('prismjs/components/prism-jsx') },
  julia: { load: () => import('prismjs/components/prism-julia') },
  kotlin: { load: () => import('prismjs/components/prism-kotlin') },
  latex: { load: () => import('prismjs/components/prism-latex') },
  lua: { load: () => import('prismjs/components/prism-lua') },
  makefile: { load: () => import('prismjs/components/prism-makefile') },
  markdown: { load: () => import('prismjs/components/prism-markdown') },
  matlab: { load: () => import('prismjs/components/prism-matlab') },
  'markup-templating': { load: () => import('prismjs/components/prism-markup-templating') },
  php: { load: () => import('prismjs/components/prism-php'), extends: ['markup-templating'] },
  powershell: { load: () => import('prismjs/components/prism-powershell') },
  python: { load: () => import('prismjs/components/prism-python') },
  r: { load: () => import('prismjs/components/prism-r') },
  ruby: { load: () => import('prismjs/components/prism-ruby') },
  rust: { load: () => import('prismjs/components/prism-rust') },
  scala: { load: () => import('prismjs/components/prism-scala'), extends: ['java'] },
  scss: { load: () => import('prismjs/components/prism-scss') },
  sql: { load: () => import('prismjs/components/prism-sql') },
  swift: { load: () => import('prismjs/components/prism-swift') },
  toml: { load: () => import('prismjs/components/prism-toml') },
  tsx: { load: () => import('prismjs/components/prism-tsx'), extends: ['jsx', 'typescript'] },
  typescript: { load: () => import('prismjs/components/prism-typescript') },
  yaml: { load: () => import('prismjs/components/prism-yaml') },
  zig: { load: () => import('prismjs/components/prism-zig') },
};

const ALIASES: Record<string, string> = {
  'c#': 'csharp',
  'c++': 'cpp',
  cs: 'csharp',
  dockerfile: 'docker',
  golang: 'go',
  hs: 'haskell',
  html: 'markup',
  js: 'javascript',
  jsonc: 'json',
  kt: 'kotlin',
  make: 'makefile',
  md: 'markdown',
  ps1: 'powershell',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'bash',
  shell: 'bash',
  svg: 'markup',
  tex: 'latex',
  ts: 'typescript',
  vue: 'markup',
  xml: 'markup',
  yml: 'yaml',
  zsh: 'bash',
};

/** The grammar a fence's language goes by; plain markup when it names none. */
export function normalizeLanguage(language?: string): string {
  const name = language?.toLowerCase() ?? 'markup';
  return ALIASES[name] ?? name;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Code as safe HTML, for when no grammar has loaded, or none exists. */
export const escapeHtml = (code: string): string =>
  code.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

let prism: PrismLib | undefined;
const loading = new Map<string, Promise<void>>();
/** Loaded, or known to have no grammar. */
const settled = new Set<string>();

async function loadPrism(): Promise<PrismLib> {
  if (prism) return prism;
  // Prism otherwise highlights every block on the page by itself once it loads,
  // rewriting what React rendered. The grammars extend the same global.
  const scope = globalThis as { Prism?: unknown };
  scope.Prism ??= { manual: true };
  const library = (await import('prismjs')).default as unknown as PrismLib;
  scope.Prism = library;
  return (prism = library);
}

/** Loads a language's grammar, after those it extends. Resolves whether or not it could. */
export function loadGrammar(language: string): Promise<void> {
  const under = loading.get(language);
  if (under) return under;
  const load = (async () => {
    try {
      const library = await loadPrism();
      const grammar = GRAMMARS[language];
      if (grammar && !library.languages[language]) {
        for (const base of grammar.extends ?? []) {
          await loadGrammar(base);
          // Run without its base, a grammar fails for good: the browser keeps the failure.
          if (!settled.has(base)) return void loading.delete(language);
        }
        await grammar.load();
      }
      settled.add(language);
    } catch {
      // Offline, say: the next block that names it tries again.
      loading.delete(language);
    }
  })();
  loading.set(language, load);
  return load;
}

/** Whether `highlight` has all it will get for this language. */
export const isGrammarReady = (language: string): boolean => settled.has(language);

const FINISHED_MAX = 200;
const finished = new Map<string, string>();

/**
 * Safe HTML for `code`: Prism's, which escapes it, or the escaped code while its grammar
 * loads or when it has none. A finished block's is kept, for the next time its chat opens;
 * one still being written is a different block with every word.
 */
export function highlight(code: string, language: string, keep: boolean): string {
  const grammar = prism?.languages[language];
  if (!prism || !grammar) return escapeHtml(code);
  const key = `${language}\u0000${code}`;
  const kept = finished.get(key);
  if (kept !== undefined) return kept;
  const html = prism.highlight(code, grammar, language);
  if (keep) {
    finished.set(key, html);
    if (finished.size > FINISHED_MAX) finished.delete(finished.keys().next().value!);
  }
  return html;
}

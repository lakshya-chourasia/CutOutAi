import React, { useState, useMemo } from 'react';
import { Copy, Download } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

// Safe rich Markdown -> HTML renderer (escapes raw HTML first)
function renderMarkdown(md) {
  const esc = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const codeBlocks = [];
  let text = esc.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="jk-ascii-box" style="margin:8px 0"><code>${code.trimEnd()}</code></pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });

  // Tables
  text = text.replace(/^(\|.+\|)\n(\|[-:\s|]+\|)\n((?:\|.+\|\n?)+)/gm, (_, header, _sep, body) => {
    const ths = header.split('|').slice(1, -1).map((c) => `<th>${c.trim()}</th>`).join('');
    const rows = body.trim().split('\n').map((row) => {
      const tds = row.split('|').slice(1, -1).map((c) => `<td>${c.trim()}</td>`).join('');
      return `<tr>${tds}</tr>`;
    }).join('');
    return `<div class="jk-table-wrap" style="margin:8px 0"><table class="jk-table"><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table></div>`;
  });

  text = text
    .replace(/^---$/gm, '<hr class="jk-divider" />')
    .replace(/^&gt; (.*)$/gm, '<blockquote style="border-left:3px solid var(--accent);padding-left:10px;color:var(--ink-2);margin:6px 0">$1</blockquote>')
    .replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/~~(.*?)~~/g, '<del>$1</del>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code style="background:var(--surface);padding:1px 5px;border-radius:4px">$1</code>')
    .replace(/^- \[x\] (.*)$/gm, '<div>☑ $1</div>')
    .replace(/^- \[ \] (.*)$/gm, '<div>☐ $1</div>')
    .replace(/^- (.*)$/gm, '<li>$1</li>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer" style="color:var(--accent);text-decoration:underline">$1</a>')
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>');

  codeBlocks.forEach((html, idx) => {
    text = text.replace(`@@CODEBLOCK_${idx}@@`, html);
  });
  return text;
}

function htmlToMarkdown(rawHtml) {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const walk = (node) => {
    if (node.nodeType === 3) return node.textContent || '';
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    const inner = [...node.childNodes].map(walk).join('');
    if (tag === 'h1') return `# ${inner.trim()}\n\n`;
    if (tag === 'h2') return `## ${inner.trim()}\n\n`;
    if (tag === 'h3') return `### ${inner.trim()}\n\n`;
    if (tag === 'p') return `${inner.trim()}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${inner}**`;
    if (tag === 'em' || tag === 'i') return `*${inner}*`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'pre') return `\`\`\`\n${node.textContent}\n\`\`\`\n\n`;
    if (tag === 'blockquote') return `> ${inner.trim()}\n\n`;
    if (tag === 'li') return `- ${inner.trim()}\n`;
    if (tag === 'ul' || tag === 'ol') return `${inner}\n`;
    if (tag === 'a') return `[${inner}](${node.getAttribute('href') || '#'})`;
    if (tag === 'br') return '\n';
    if (tag === 'hr') return `---\n\n`;
    return inner;
  };
  return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
}

const LATEX_SYMBOLS = {
  '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε', '\\theta': 'θ',
  '\\lambda': 'λ', '\\mu': 'μ', '\\pi': 'π', '\\sigma': 'σ', '\\phi': 'φ', '\\omega': 'ω',
  '\\Delta': 'Δ', '\\Sigma': 'Σ', '\\Omega': 'Ω', '\\Pi': 'Π', '\\infty': '∞', '\\pm': '±',
  '\\times': '×', '\\cdot': '·', '\\div': '÷', '\\neq': '≠', '\\leq': '≤', '\\geq': '≥',
  '\\approx': '≈', '\\rightarrow': '→', '\\Rightarrow': '⇒', '\\sum': '∑', '\\prod': '∏',
  '\\int': '∫', '\\partial': '∂', '\\nabla': '∇', '\\forall': '∀', '\\exists': '∃', '\\in': '∈',
};

function renderLatexPreview(tex) {
  let out = tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Replace \frac{a}{b} (supports simple nesting up to 2 passes)
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(
      /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
      '<span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 4px"><span style="border-bottom:1.5px solid currentColor;padding:0 4px;line-height:1.15">$1</span><span style="padding:0 4px;line-height:1.15">$2</span></span>'
    );
  }
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, '<span style="display:inline-flex;align-items:center">√<span style="border-top:1.5px solid currentColor;padding:0 3px;margin-left:1px">$1</span></span>');
  out = out.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>').replace(/\^([a-zA-Z0-9])/g, '<sup>$1</sup>');
  out = out.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>').replace(/_([a-zA-Z0-9])/g, '<sub>$1</sub>');
  Object.entries(LATEX_SYMBOLS).forEach(([k, v]) => {
    out = out.split(k).join(v);
  });
  return out.replace(/\\left|\\right|\\quad/g, ' ').replace(/\n/g, '<br/>');
}

const LATEX_PRESETS = [
  ['Quadratic Formula', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'],
  ['Euler Identity', 'e^{i\\pi} + 1 = 0'],
  ['Gaussian', 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}'],
  ['Series Sum', '\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}'],
];

export function TextMarkdownTool({ initialText, preset, onStatus }) {
  const [mode, setMode] = useState(preset === 'html-to-md' ? 'html-to-md' : preset === 'latex' ? 'latex' : 'markdown');
  const [md, setMd] = useState(
    initialText || '# CutOutAI Markdown Studio\n\nWrite **bold**, *italic*, ~~strike~~, `code`, blockquotes, and tables:\n\n> 100% private local preview with GFM tables and code blocks.\n\n| Feature | Status |\n| --- | --- |\n| Local Preview | Ready |\n| HTML & MD Export | Ready |\n\n```js\nconsole.log("CutOutAI");\n```\n\n- [x] 100% local preview\n- [ ] Export `.md` or `.html`'
  );
  const [htmlInput, setHtmlInput] = useState('<h1>Hello CutOutAI</h1>\n<p>Convert <strong>HTML</strong> to <em>clean Markdown</em> with <code>links</code>.</p>\n<ul><li>Fast local parser</li><li>No server calls</li></ul>');
  const [latex, setLatex] = useState('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');

  const html = useMemo(() => renderMarkdown(md), [md]);
  const convertedMd = useMemo(() => htmlToMarkdown(htmlInput), [htmlInput]);
  const latexHtml = useMemo(() => renderLatexPreview(latex), [latex]);

  const copyToc = () => {
    const headings = md.split('\n').filter((l) => /^#{1,3}\s+/.test(l)).map((l) => {
      const level = l.match(/^#+/)[0].length;
      const title = l.replace(/^#+\s+/, '').trim();
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return `${'  '.repeat(level - 1)}- [${title}](#${slug})`;
    }).join('\n');
    copyText(headings || 'No headings found');
    onStatus?.('Copied Markdown TOC');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        <button className={`jk-chip-btn ${mode === 'markdown' ? 'is-active' : ''}`} onClick={() => setMode('markdown')}>Markdown Editor</button>
        <button className={`jk-chip-btn ${mode === 'html-to-md' ? 'is-active' : ''}`} onClick={() => setMode('html-to-md')}>HTML → Markdown</button>
        <button className={`jk-chip-btn ${mode === 'latex' ? 'is-active' : ''}`} onClick={() => setMode('latex')}>LaTeX Math Preview</button>
      </div>

      {mode === 'markdown' && (
        <>
          <div className="jk-row-actions">
            <button className="jk-btn-secondary" onClick={copyToc}><Copy size={14} /> Copy TOC</button>
            <button className="jk-btn-secondary" onClick={() => copyText(html)}><Copy size={14} /> Copy HTML</button>
            <button className="jk-btn-secondary" onClick={() => downloadBlob(new Blob([html], { type: 'text/html' }), 'document.html')}><Download size={14} /> .html</button>
            <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob([md], { type: 'text/markdown' }), 'document.md')}><Download size={14} /> .md</button>
          </div>
          <div className="jk-split-2">
            <textarea className="jk-textarea jk-mono" rows={14} value={md} onChange={(e) => setMd(e.target.value)} />
            <div className="jk-md-preview" dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        </>
      )}

      {mode === 'html-to-md' && (
        <>
          <div className="jk-row-actions">
            <button className="jk-btn-secondary" onClick={() => copyText(convertedMd)}><Copy size={14} /> Copy Markdown</button>
            <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob([convertedMd], { type: 'text/markdown' }), 'converted.md')}><Download size={14} /> Download .md</button>
          </div>
          <div className="jk-split-2">
            <textarea className="jk-textarea jk-mono" rows={12} value={htmlInput} onChange={(e) => setHtmlInput(e.target.value)} placeholder="Paste HTML..." />
            <textarea className="jk-textarea jk-mono" rows={12} readOnly value={convertedMd} />
          </div>
        </>
      )}

      {mode === 'latex' && (
        <>
          <div className="jk-chip-grid">
            {LATEX_PRESETS.map(([name, expr]) => (
              <button key={name} className="jk-chip-btn" onClick={() => setLatex(expr)}>{name}</button>
            ))}
            <button className="jk-btn-secondary" onClick={() => copyText(latex)}><Copy size={14} /> Copy LaTeX</button>
          </div>
          <div className="jk-split-2">
            <textarea className="jk-textarea jk-mono" rows={8} value={latex} onChange={(e) => setLatex(e.target.value)} placeholder="Enter LaTeX math expression..." />
            <div className="jk-preview-box" style={{ fontSize: 24, fontFamily: 'Georgia, Cambria, serif', lineHeight: 1.7 }} dangerouslySetInnerHTML={{ __html: latexHtml }} />
          </div>
        </>
      )}
    </div>
  );
}

export function TextAnalyzerTool({ initialText }) {
  const [text, setText] = useState(initialText || 'CutOutAI runs fast, private tools directly in your browser. Nothing is uploaded.');

  const stats = useMemo(() => {
    const words = text.trim() ? text.trim().split(/\s+/) : [];
    const chars = text.length;
    const charsNoSpace = text.replace(/\s/g, '').length;
    const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length;
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
    const lines = text ? text.split('\n').length : 0;
    const readMin = Math.max(1, Math.ceil(words.length / 200));
    const freq = {};
    words.forEach((w) => {
      const k = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (k) freq[k] = (freq[k] || 0) + 1;
    });
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { words: words.length, chars, charsNoSpace, sentences, paragraphs, lines, readMin, top };
  }, [text]);

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste or type text..." />
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Words</span><strong>{stats.words}</strong></div>
        <div className="jk-kv-card"><span>Characters</span><strong>{stats.chars}</strong></div>
        <div className="jk-kv-card"><span>No Spaces</span><strong>{stats.charsNoSpace}</strong></div>
        <div className="jk-kv-card"><span>Sentences</span><strong>{stats.sentences}</strong></div>
        <div className="jk-kv-card"><span>Paragraphs</span><strong>{stats.paragraphs}</strong></div>
        <div className="jk-kv-card"><span>Lines</span><strong>{stats.lines}</strong></div>
        <div className="jk-kv-card"><span>Reading Time</span><strong>~{stats.readMin} min</strong></div>
      </div>
      {stats.top.length > 0 && (
        <div className="jk-chip-grid">
          {stats.top.map(([w, c]) => <span key={w} className="jk-chip-btn">{w} ({c})</span>)}
        </div>
      )}
    </div>
  );
}

export function TextCleanerTool({ initialText }) {
  const [text, setText] = useState(initialText || 'banana\napple\nbanana\n  cherry  \n\ndate');
  const [find, setFind] = useState('');
  const [repl, setRepl] = useState('');
  const [showWs, setShowWs] = useState(false);

  const lines = () => text.split('\n');
  const shuffle = () => {
    const arr = [...lines()];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setText(arr.join('\n'));
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        <button className="jk-chip-btn" onClick={() => setText([...new Set(lines())].join('\n'))}>Dedupe Lines</button>
        <button className="jk-chip-btn" onClick={() => setText([...lines()].sort().join('\n'))}>Sort A–Z</button>
        <button className="jk-chip-btn" onClick={() => setText([...lines()].reverse().join('\n'))}>Reverse</button>
        <button className="jk-chip-btn" onClick={shuffle}>Shuffle</button>
        <button className="jk-chip-btn" onClick={() => setText(lines().filter((l) => l.trim()).join('\n'))}>Remove Empty</button>
        <button className="jk-chip-btn" onClick={() => setText(lines().map((l) => l.trim()).join('\n'))}>Trim Lines</button>
        <button className="jk-chip-btn" onClick={() => setText(text.replace(/[ \t]{2,}/g, ' '))}>Extra Spaces</button>
        <button className="jk-chip-btn" onClick={() => setText(text.replace(/<[^>]+>/g, ''))}>Strip HTML</button>
        <button className="jk-chip-btn" onClick={() => setText(text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"))}>Straighten Quotes</button>
        <button className="jk-chip-btn" onClick={() => setText(lines().map((l, i) => `${i + 1}. ${l}`).join('\n'))}>Add Line #</button>
        <button className={`jk-chip-btn ${showWs ? 'is-active' : ''}`} onClick={() => setShowWs(!showWs)}>Show Whitespace</button>
        <button className="jk-btn-secondary" onClick={() => copyText(text)}><Copy size={14} /> Copy</button>
      </div>
      <div className="jk-row-actions">
        <input className="jk-input" placeholder="Find..." value={find} onChange={(e) => setFind(e.target.value)} />
        <input className="jk-input" placeholder="Replace..." value={repl} onChange={(e) => setRepl(e.target.value)} />
        <button className="jk-btn-primary" onClick={() => find && setText(text.split(find).join(repl))}>Replace All</button>
      </div>
      <textarea className="jk-textarea jk-mono" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
      {showWs && (
        <pre className="jk-ascii-box">{text.replace(/ /g, '·').replace(/\t/g, '→').replace(/\n/g, '↵\n')}</pre>
      )}
    </div>
  );
}

export function TextCaseTool({ initialText }) {
  const [text, setText] = useState(initialText || 'hello world from cutout ai');
  const words = useMemo(() => text.trim().replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_-]+/).filter(Boolean), [text]);
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

  const cases = {
    'lowercase': text.toLowerCase(),
    'UPPERCASE': text.toUpperCase(),
    'Title Case': words.map(cap).join(' '),
    'Sentence case': text.charAt(0).toUpperCase() + text.slice(1).toLowerCase(),
    'camelCase': words.map((w, i) => (i === 0 ? w.toLowerCase() : cap(w))).join(''),
    'PascalCase': words.map(cap).join(''),
    'snake_case': words.map((w) => w.toLowerCase()).join('_'),
    'kebab-case / slug': words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean).join('-'),
    'CONSTANT_CASE': words.map((w) => w.toUpperCase()).join('_'),
    'dot.case': words.map((w) => w.toLowerCase()).join('.'),
  };

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="jk-result-list">
        {Object.entries(cases).map(([label, val]) => (
          <div key={label} className="jk-result-row">
            <div><strong>{label}</strong> <code className="jk-wrap-code">{val}</code></div>
            <button className="jk-icon-btn" onClick={() => copyText(val)}><Copy size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

const EXTRACT_PATTERNS = {
  emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  urls: /https?:\/\/[^\s]+/g,
  hashtags: /#[a-zA-Z0-9_]+/g,
  mentions: /@[a-zA-Z0-9_]+/g,
  numbers: /-?\d+(?:\.\d+)?/g,
  phones: /\+?\d[\d\s()-]{6,}\d/g,
};

export function TextExtractTool({ initialText, preset }) {
  const [text, setText] = useState(initialText || 'Email hello@cutoutai.app, visit https://cutoutai.app #ai @lakshya +1-555-0199 2026');
  const [kind, setKind] = useState(['emails', 'urls', 'hashtags', 'mentions', 'numbers', 'phones'].includes(preset) ? preset : 'emails');

  const matches = useMemo(() => [...new Set(text.match(EXTRACT_PATTERNS[kind]) || [])], [text, kind]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        {Object.keys(EXTRACT_PATTERNS).map((k) => (
          <button key={k} className={`jk-chip-btn ${kind === k ? 'is-active' : ''}`} onClick={() => setKind(k)}>{k}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => copyText(matches.join('\n'))}><Copy size={14} /> Copy ({matches.length})</button>
      </div>
      <textarea className="jk-textarea" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      <textarea className="jk-textarea jk-mono" rows={6} readOnly value={matches.join('\n')} />
    </div>
  );
}

export function TextFancyTool() {
  const [text, setText] = useState('CutOutAI Studio');
  const [paras, setParas] = useState(2);

  const mapOffset = (str, upperBase, lowerBase) =>
    [...str].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(upperBase + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(lowerBase + code - 97);
      return c;
    }).join('');

  const SMALL_CAPS = { a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',s:'ꜱ',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ' };
  const UPSIDE = { a:'ɐ',b:'q',c:'ɔ',d:'p',e:'ǝ',f:'ɟ',g:'ƃ',h:'ɥ',i:'ᴉ',j:'ɾ',k:'ʞ',l:'l',m:'ɯ',n:'u',o:'o',p:'d',q:'b',r:'ɹ',s:'s',t:'ʇ',u:'n',v:'ʌ',w:'ʍ',x:'x',y:'ʎ',z:'z' };

  const styles = {
    'Bold Serif': mapOffset(text, 0x1d400, 0x1d41a),
    'Italic Serif': mapOffset(text, 0x1d434, 0x1d44e),
    'Bold Sans': mapOffset(text, 0x1d5d4, 0x1d5ee),
    'Cursive / Script': mapOffset(text, 0x1d4d0, 0x1d4ea),
    'Monospace': mapOffset(text, 0x1d670, 0x1d68a),
    'Small Caps': [...text.toLowerCase()].map((c) => SMALL_CAPS[c] || c).join(''),
    'Bubble': mapOffset(text, 0x24b6, 0x24d0),
    'Upside Down': [...text.toLowerCase()].reverse().map((c) => UPSIDE[c] || c).join(''),
    'Strikethrough': [...text].map((c) => `${c}\u0336`).join(''),
  };

  const lorem = Array.from({ length: Math.min(10, Math.max(1, paras)) }, () =>
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.'
  ).join('\n\n');

  return (
    <div className="jk-panel-stack">
      <input className="jk-input" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="jk-result-list">
        {Object.entries(styles).map(([name, val]) => (
          <div key={name} className="jk-result-row">
            <div><strong>{name}</strong> <span>{val}</span></div>
            <button className="jk-icon-btn" onClick={() => copyText(val)}><Copy size={14} /></button>
          </div>
        ))}
      </div>
      <hr className="jk-divider" />
      <div className="jk-row-actions">
        <strong>Lorem Ipsum</strong>
        <input type="number" className="jk-input" style={{ width: 80 }} value={paras} onChange={(e) => setParas(Number(e.target.value))} />
        <button className="jk-btn-secondary" onClick={() => copyText(lorem)}><Copy size={14} /> Copy Lorem</button>
      </div>
      <textarea className="jk-textarea" rows={4} readOnly value={lorem} />
    </div>
  );
}

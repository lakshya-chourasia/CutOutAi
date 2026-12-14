const cap = word => word.replace(/^\p{L}/u, c => c.toUpperCase());
const separated = separator => (_, words) => words.join(separator);
const patterns = {
  'extract-emails': /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  'extract-urls': /https?:\/\/[^\s<>"']+/gi,
  'extract-numbers': /[+-]?(?:\d*\.)?\d+/g,
  'extract-phones': /\+?\d(?:[ ().-]*\d){6,14}(?!\d)/g,
  'extract-hashtags': /(?<![\p{L}\p{N}_])#[\p{L}\p{M}\p{N}_]+/gu,
  'extract-mentions': /(?<![\w.+-])@[\w]+/g,
};
export const actions = {
  camelcase: (_, words) => words.map((w,i) => i ? cap(w) : w).join(''),
  pascalcase: (_, words) => words.map(cap).join(''),
  'snake-case': separated('_'),
  'constant-case': (_, words) => words.join('_').toUpperCase(),
  'kebab-case': separated('-'),
  'slug-generator': separated('-'),
  'dot-case': separated('.'),
  'path-case': separated('/'),
  lowercase: s => s.toLowerCase(),
  uppercase: s => s.toUpperCase(),
  'title-case': s => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase()),
  'sentence-case': s => s.replace(/(^|[.!?]\s+|\n)\s*\p{L}/gu, m => m.toUpperCase()),
  'trim-whitespace': s => s.trim(),
  'remove-extra-spaces': s => s.replace(/[ \t]+/g,' '),
  'smart-quotes-straight': s => s.replace(/[“”]/g,'"').replace(/[‘’]/g,"'"),
  'whitespace-visualizer': s => s.replace(/ /g,'·').replace(/\t/g,'→'),
  'line-numbers': (s,_,i) => (i+1) + '. ' + s,
};
const list = ['sort-lines','reverse-lines','remove-duplicate-lines','remove-empty-lines','find-replace'];
export const supportsAction = id => Object.hasOwn(actions,id) || Object.hasOwn(patterns,id) || list.includes(id);

export function transform(id, value, {reverse=false, unique=true, find='', replacement=''}={}) {
  if (!value) return '';
  const text = value.replace(/\r\n?/g,'\n');
  if (patterns[id]) {
    const matches = (text.match(patterns[id]) || []).map(m =>
      id === 'extract-urls' ? m.replace(/[.,;!?]+$/,'') : m);
    return (unique ? [...new Set(matches)] : matches).join('\n');
  }
  if (id === 'find-replace') return find ? text.split(find).join(replacement) : text;
  const lines = text.split('\n');
  const end = lines.at(-1) === '' ? '\n' : '';
  if (end) lines.pop();
  if (id === 'remove-empty-lines') {
    const kept = lines.filter(s => s.trim());
    return kept.length ? kept.join('\n') + end : '';
  }
  if (id === 'remove-duplicate-lines') return [...new Set(lines)].join('\n') + end;
  if (id === 'reverse-lines') return lines.reverse().join('\n') + end;
  if (id === 'sort-lines') {
    const sorter = new Intl.Collator(undefined, { numeric:true, sensitivity:'base' });
    return lines.sort((a,b) => reverse ? sorter.compare(b,a) : sorter.compare(a,b)).join('\n') + end;
  }
  return lines.map((line,i) => {
    const words = actions[id].length > 1 && id !== 'line-numbers'
      ? line.replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu,'$1 $2')
        .replace(/([\p{Ll}\d])(\p{Lu})/gu,'$1 $2').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []
      : [];
    return actions[id](line, words, i);
  }).join('\n') + end;
}

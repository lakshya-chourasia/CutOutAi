export const metricLabels = {
  words: 'Words',
  characters: 'Characters',
  compactCharacters: 'Characters without whitespace',
  sentences: 'Sentences',
  paragraphs: 'Paragraphs',
  lines: 'Lines',
};

export function measureText(input, wordsPerMinute = 200) {
  const text = input.replace(/\r\n?/g, '\n');
  const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)]
    .filter(part => part.isWordLike);
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const characters = [...graphemes.segment(text)];
  const frequency = new Map();
  for (const { segment } of words) {
    const word = segment.toLocaleLowerCase();
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  return {
    words: words.length,
    characters: characters.length,
    compactCharacters: characters.filter(({ segment }) => !/^\s+$/u.test(segment)).length,
    sentences: [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)]
      .filter(({ segment }) => segment.trim()).length,
    paragraphs: text.trim() ? text.trim().split(/\n[^\S\n]*\n+/).length : 0,
    lines: text ? text.split('\n').length : 0,
    seconds: Math.ceil(words.length * 60 / wordsPerMinute),
    frequency: [...frequency].sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b)),
  };
}

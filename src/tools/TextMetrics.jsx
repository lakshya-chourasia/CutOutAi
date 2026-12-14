import { useMemo, useState } from 'react';
import { measureText, metricLabels } from '../utils/textMetrics';
import { copyText } from '../utils/storage';

const mainMetric = {
  'word-counter': 'words',
  'character-counter': 'characters',
  'sentence-counter': 'sentences',
  'paragraph-counter': 'paragraphs',
  'line-counter': 'lines',
};
const sample = 'The first draft is ready. Read it out loud.\n\nThen read it again and revise.';

export default function TextMetrics({ id, initialText }) {
  const [text, setText] = useState(initialText ?? '');
  const [pace, setPace] = useState(200);
  const stats = useMemo(() => measureText(text, pace), [text, pace]);
  const metric = mainMetric[id];
  const frequencyMode = ['duplicate-word-finder', 'repeated-phrase-finder'].includes(id);
  const frequencies = id === 'duplicate-word-finder'
    ? stats.frequency.filter(([, count]) => count > 1)
    : stats.frequency;
  const time = [Math.floor(stats.seconds / 60), stats.seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
  return <section className="jk-panel-stack">
    <label>
      Text
      <textarea className="jk-textarea" rows={9} value={text}
        onChange={event => setText(event.target.value)} placeholder="Paste or type text" />
    </label>
    <div className="jk-row-actions">
      <button className="jk-chip-btn" onClick={() => setText(sample)}>Try sample</button>
      <button className="jk-chip-btn" disabled={!text} onClick={() => setText('')}>Clear</button>
    </div>
    {id === 'reading-time' && <label>Reading speed
      <select value={pace} onChange={event => setPace(Number(event.target.value))}>
        {[120, 150, 200, 250, 300, 400].map(speed => <option key={speed} value={speed}>{speed} words/min</option>)}
      </select>
    </label>}
    {!frequencyMode && <div className="jk-kv-grid" aria-live="polite">
      {(metric === 'characters' ? ['characters', 'compactCharacters']
        : metric ? [metric] : id === 'reading-time' ? [] : Object.keys(metricLabels))
        .map(key => <div key={key} className="jk-kv-card"><span>{metricLabels[key]}</span><strong>{stats[key]}</strong></div>)}
      {(!metric || id === 'reading-time') && <div className="jk-kv-card">
        <span>Reading time (mm:ss)</span><strong>{time}</strong>
      </div>}
    </div>}
    {frequencyMode && (frequencies.length ? <>
      <button className="jk-btn-secondary" onClick={() => copyText(frequencies.map(row => row.join('\t')).join('\n'))}>Copy counts</button>
      <ol>{frequencies.slice(0, 100).map(([word, count]) => <li key={word}>{word} ({count})</li>)}</ol>
      {frequencies.length > 100 && <small>Showing 100 of {frequencies.length} words. Copy counts includes the full list.</small>}
    </> : <p role="status">{text ? 'No matching words found.' : 'Enter text to count words.'}</p>)}
  </section>;
}

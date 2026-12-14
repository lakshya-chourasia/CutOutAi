import { useState, useMemo } from 'react';
import { Copy, Download, ArrowLeft } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';
import { transform } from '../utils/textActions';
import './QuickText.css';

const sample = '  New Product 12  \nNew Product 2\nNew Product 2\n\n“Hello” from Bhopal\n@studio #design hello@example.com https://example.com +91 98765 43210';

export default function QuickText({ id, initialText }) {
  const [input, setInput] = useState(initialText || '');
  const [options, setOptions] = useState({ unique:true, find:'', replacement:'' });
  const [previous, setPrevious] = useState(null);
  const update = change => setOptions(old => ({...old,...change}));
  const result = useMemo(() => transform(id,input,options), [id,input,options]);
  const extracting = id.startsWith('extract-');
  function replace(next) {
    setPrevious(input);
    setInput(next);
  }
  return <section className="quick-text">
    <div className="jk-row-actions">
      <button className="jk-chip-btn" onClick={() => replace(sample)}>Try sample</button>
      <button className="jk-chip-btn" disabled={!input} onClick={() => replace('')}>Clear</button>
      {previous !== null && <button className="jk-chip-btn" onClick={() => {setInput(previous);setPrevious(null);}}>Undo</button>}
      {extracting && <label><input type="checkbox" checked={options.unique} onChange={e => update({unique:e.target.checked})}/> Unique only</label>}
      {id === 'sort-lines' && <label><input type="checkbox" checked={!!options.reverse} onChange={e => update({reverse:e.target.checked})}/> Descending</label>}
      {id === 'find-replace' && <>
        <input aria-label="Find literal text" placeholder="Find text" value={options.find} onChange={e => update({find:e.target.value})}/>
        <input aria-label="Replacement" placeholder="Replace with" value={options.replacement} onChange={e => update({replacement:e.target.value})}/>
      </>}
    </div>
    <div className="qt-panes">
      <label>Input<textarea value={input} placeholder="Type or paste text here" onChange={e => {setInput(e.target.value);setPrevious(null);}} /></label>
      <label>Result<textarea readOnly value={result} placeholder={input && extracting ? 'No matches found' : 'Live preview'} /></label>
    </div>
    <div className="jk-row-actions">
      <small role="status">{extracting ? (result ? result.split('\n').length : 0) + ' matches' : new Blob([result]).size + ' bytes'}</small>
      <button className="jk-btn-secondary" disabled={!result || input===result} onClick={() => replace(result)}><ArrowLeft size={15}/>Use result</button>
      <button className="jk-btn-secondary" disabled={!result} onClick={() => downloadBlob(new Blob([result],{type:'text/plain;charset=utf-8'}),id+'.txt')}><Download size={15}/>Save TXT</button>
      <button className="jk-btn-primary" disabled={!result} onClick={() => copyText(result)}><Copy size={15}/>Copy result</button>
    </div>
  </section>;
}

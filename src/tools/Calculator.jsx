import { useState } from 'react';
import { copyText } from '../utils/storage';

export default function Calculator({ config }) {
  const [inputs, setInputs] = useState(config.inputs);
  const values = Object.values(inputs);
  const valid = values.every(value => value !== '' && Number(value) >= 0);
  const result = valid ? config.compute(...values.map(Number)) : NaN;
  const ready = typeof result === 'string' || Number.isFinite(result);
  const display = typeof result === 'number' ? Number(result.toPrecision(12)).toString() : result;
  return <section className="jk-panel-stack">
    <div className="jk-kv-grid">
      {Object.entries(inputs).map(([name, value]) => (
        <label className="jk-control-group" key={name}>{name}
          <input className="jk-input" type="number" step="any" min="0" value={value}
            onChange={event => setInputs({ ...inputs, [name]: event.target.value })} />
        </label>
      ))}
    </div>
    {config.hint && <p className="jk-muted">{config.hint}</p>}
    <output className="jk-kv-card" aria-live="polite">
      <span>{config.output}</span>
      <strong>{ready ? display : 'Check the input values'}</strong>
    </output>
    <div className="jk-row-actions">
      <button className="jk-btn-primary" disabled={!ready} onClick={() => copyText(display)}>Copy result</button>
      <button className="jk-btn-secondary" onClick={() => setInputs(config.inputs)}>Reset example</button>
    </div>
  </section>;
}

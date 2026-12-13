import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Upload, Download, Copy, Undo2 } from 'lucide-react';
import { downloadBlob, copyText } from '../utils/storage';

// ─── CSV Parser / Serializer ──────────────────────────────────────────────────
function parseDelimited(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n').filter((l) => l.length > 0);
  if (!lines.length) return { headers: [], rows: [], delimiter: ',' };
  const first = lines[0];
  const delimiter = (first.match(/\t/g)?.length || 0) > (first.match(/,/g)?.length || 0) ? '\t' : ',';
  const splitLine = (line) => {
    const res = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === delimiter && !inQ) {
        res.push(cur); cur = '';
      } else cur += ch;
    }
    res.push(cur);
    return res;
  };
  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows, delimiter };
}

function toCsv(headers, rows, delim = ',') {
  const esc = (v) => {
    const s = String(v ?? '');
    return s.includes(delim) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(delim), ...rows.map((r) => r.map(esc).join(delim))].join('\n');
}

// ─── 1. CSV Studio ────────────────────────────────────────────────────────────
const SAMPLE_CSV = `name,department,salary,city
Aarav,Engineering,125000,Bengaluru
Maya,Design,98000,Mumbai
Liam,Engineering,132000,Delhi
Zoya,Marketing,84000,Pune
Aarav,Engineering,125000,Bengaluru
Noah,Design,102000,Bengaluru`;

export function CsvStudioTool({ initialFile, initialText, onFileRecord, onStatus }) {
  const [raw, setRaw] = useState(initialText || SAMPLE_CSV);
  const [fileName, setFileName] = useState(() => initialFile?.name || 'sample.csv');
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('table'); // table | columns | chart | raw
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedCol, setSelectedCol] = useState(0);
  const [chartCol, setChartCol] = useState(1);
  const [chartType, setChartType] = useState('bar'); // bar | line | pie
  const [measure, setMeasure] = useState('count'); // count | sum | avg
  const [measureCol, setMeasureCol] = useState(2);

  // Filter, Find/Replace, Column transforms
  const [filterOp, setFilterOp] = useState('contains');
  const [filterVal, setFilterVal] = useState('');
  const [findStr, setFindStr] = useState('');
  const [replStr, setReplStr] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [fillVal, setFillVal] = useState('');
  const [splitDelim, setSplitDelim] = useState(',');
  const [mergeColA, setMergeColA] = useState(0);
  const [mergeColB, setMergeColB] = useState(1);
  const [mergeSep, setMergeSep] = useState(' ');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    initialFile.text().then((t) => {
      if (cancelled) return;
      setRaw(t);
      onFileRecord?.(initialFile);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord]);

  const parsed = useMemo(() => parseDelimited(raw), [raw]);

  const commit = (nextRaw, msg) => {
    setHistory((h) => [raw, ...h].slice(0, 8));
    setRaw(nextRaw);
    onStatus?.(msg);
  };

  const filteredRows = useMemo(() => {
    let r = parsed.rows;
    if (search.trim()) {
      const q = search.toLowerCase();
      r = r.filter((row) => row.some((c) => String(c).toLowerCase().includes(q)));
    }
    if (filterVal.trim() || filterOp === 'empty' || filterOp === 'not_empty') {
      r = r.filter((row) => {
        const cell = String(row[selectedCol] ?? '');
        if (filterOp === 'empty') return cell.trim() === '';
        if (filterOp === 'not_empty') return cell.trim() !== '';
        if (filterOp === 'contains') return cell.toLowerCase().includes(filterVal.toLowerCase());
        if (filterOp === 'equals') return cell === filterVal;
        if (filterOp === 'gt') return Number(cell) > Number(filterVal);
        if (filterOp === 'lt') return Number(cell) < Number(filterVal);
        return true;
      });
    }
    if (sortCol !== null) {
      r = [...r].sort((a, b) => {
        const av = a[sortCol] ?? '';
        const bv = b[sortCol] ?? '';
        const an = Number(av), bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn)) return sortAsc ? an - bn : bn - an;
        return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      });
    }
    return r;
  }, [parsed, search, filterVal, filterOp, selectedCol, sortCol, sortAsc]);

  const trimAll = () => commit(toCsv(parsed.headers.map((h) => h.trim()), parsed.rows.map((r) => r.map((c) => c.trim()))), 'Trimmed whitespace');
  const removeEmptyRows = () => commit(toCsv(parsed.headers, parsed.rows.filter((r) => r.some((c) => String(c).trim() !== ''))), 'Removed empty rows');
  const dedupeRows = () => {
    const seen = new Set();
    const unique = parsed.rows.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
    commit(toCsv(parsed.headers, unique), `Removed ${parsed.rows.length - unique.length} duplicate(s)`);
  };

  const applyFindReplace = () => {
    if (!findStr) return;
    const re = useRegex ? new RegExp(findStr, matchCase ? 'g' : 'gi') : null;
    const nextRows = parsed.rows.map((r) => r.map((c) => {
      const s = String(c ?? '');
      return re ? s.replace(re, replStr) : matchCase ? s.split(findStr).join(replStr) : s.replace(new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replStr);
    }));
    commit(toCsv(parsed.headers, nextRows), 'Applied Find & Replace');
  };

  const colTransformCase = (mode) => {
    const nextRows = parsed.rows.map((r) => r.map((c, idx) => {
      if (idx !== selectedCol) return c;
      const s = String(c ?? '');
      if (mode === 'upper') return s.toUpperCase();
      if (mode === 'lower') return s.toLowerCase();
      return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }));
    commit(toCsv(parsed.headers, nextRows), `Changed case of ${parsed.headers[selectedCol]}`);
  };

  const renameSelectedCol = () => {
    if (!renameVal.trim()) return;
    const nextH = parsed.headers.map((h, i) => (i === selectedCol ? renameVal.trim() : h));
    commit(toCsv(nextH, parsed.rows), 'Renamed column');
  };

  const fillMissingSelected = () => {
    const nextRows = parsed.rows.map((r) => r.map((c, i) => (i === selectedCol && String(c ?? '').trim() === '' ? fillVal : c)));
    commit(toCsv(parsed.headers, nextRows), 'Filled missing cells');
  };

  const splitSelectedCol = () => {
    const baseName = parsed.headers[selectedCol] || 'col';
    const nextH = [...parsed.headers.slice(0, selectedCol + 1), `${baseName}_2`, ...parsed.headers.slice(selectedCol + 1)];
    const nextRows = parsed.rows.map((r) => {
      const parts = String(r[selectedCol] ?? '').split(splitDelim);
      return [...r.slice(0, selectedCol), parts[0] ?? '', parts.slice(1).join(splitDelim), ...r.slice(selectedCol + 1)];
    });
    commit(toCsv(nextH, nextRows), `Split ${baseName}`);
  };

  const deleteSelectedCol = () => {
    if (parsed.headers.length <= 1) return;
    const nextH = parsed.headers.filter((_, i) => i !== selectedCol);
    const nextRows = parsed.rows.map((r) => r.filter((_, i) => i !== selectedCol));
    setSelectedCol(0);
    commit(toCsv(nextH, nextRows), 'Deleted column');
  };

  const mergeColumns = () => {
    const hA = parsed.headers[mergeColA] || 'ColA';
    const hB = parsed.headers[mergeColB] || 'ColB';
    const nextH = [...parsed.headers, `${hA}_${hB}`];
    const nextRows = parsed.rows.map((r) => [...r, `${r[mergeColA] ?? ''}${mergeSep}${r[mergeColB] ?? ''}`]);
    commit(toCsv(nextH, nextRows), `Merged ${hA} + ${hB}`);
  };

  const chartData = useMemo(() => {
    const groups = {};
    filteredRows.forEach((r) => {
      const k = r[chartCol] || '(empty)';
      const val = Number(r[measureCol]);
      if (!groups[k]) groups[k] = { count: 0, sum: 0, n: 0 };
      groups[k].count += 1;
      if (!Number.isNaN(val)) { groups[k].sum += val; groups[k].n += 1; }
    });
    return Object.entries(groups).slice(0, 12).map(([k, g]) => [
      k,
      measure === 'count' ? g.count : measure === 'sum' ? g.sum : g.n ? Number((g.sum / g.n).toFixed(2)) : 0,
    ]);
  }, [filteredRows, chartCol, measure, measureCol]);

  const columnStats = useMemo(() => {
    return parsed.headers.map((header, colIdx) => {
      const vals = parsed.rows.map((r) => (r[colIdx] ?? '').trim());
      const nonEmpty = vals.filter(Boolean);
      const missing = vals.length - nonEmpty.length;
      const unique = new Set(nonEmpty).size;
      const nums = nonEmpty.map(Number).filter((n) => !Number.isNaN(n));
      const isNum = nonEmpty.length > 0 && nums.length === nonEmpty.length;
      return {
        header,
        type: isNum ? 'Number' : 'Text',
        unique,
        missing,
        min: isNum ? Math.min(...nums) : '—',
        max: isNum ? Math.max(...nums) : '—',
      };
    });
  }, [parsed]);

  const exportChartSvg = () => {
    const max = Math.max(...chartData.map((d) => d[1]), 1);
    const bars = chartData.map(([label, val], i) => {
      const y = 16 + i * 32;
      const w = Math.max(4, Math.round((val / max) * 320));
      return `<text x="10" y="${y + 16}" font-size="12" fill="#2a2723" font-family="sans-serif">${label.slice(0, 16)}</text><rect x="140" y="${y}" width="${w}" height="20" rx="4" fill="#3554f5"/><text x="${148 + w}" y="${y + 15}" font-size="12" fill="#2a2723" font-family="monospace">${val}</text>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="${Math.max(80, chartData.length * 32 + 24)}" style="background:#fff">${bars}</svg>`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'chart.svg');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
        {fileName} · {parsed.rows.length} rows · {parsed.headers.length} columns · Delimiter: {parsed.delimiter === '\t' ? 'Tab' : 'Comma'}
      </div>
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".csv,.tsv,.txt" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setFileName(f.name); f.text().then((t) => { commit(t, `Loaded ${f.name}`); onFileRecord?.(f); }); }
        }} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Open CSV</button>
        <button className={`jk-chip-btn ${tab === 'table' ? 'is-active' : ''}`} onClick={() => setTab('table')}>Table ({filteredRows.length})</button>
        <button className={`jk-chip-btn ${tab === 'columns' ? 'is-active' : ''}`} onClick={() => setTab('columns')}>Columns ({parsed.headers.length})</button>
        <button className={`jk-chip-btn ${tab === 'chart' ? 'is-active' : ''}`} onClick={() => setTab('chart')}>Chart</button>
        <button className={`jk-chip-btn ${tab === 'raw' ? 'is-active' : ''}`} onClick={() => setTab('raw')}>Raw</button>
        {history.length > 0 && (
          <button className="jk-chip-btn" onClick={() => { setRaw(history[0]); setHistory(history.slice(1)); }}><Undo2 size={13} /> Undo</button>
        )}
        <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob(['\ufeff' + toCsv(parsed.headers, filteredRows)], { type: 'text/csv' }), 'export.csv')}><Download size={14} /> CSV</button>
        <button className="jk-btn-secondary" onClick={() => downloadBlob(new Blob([toCsv(parsed.headers, filteredRows, '\t')], { type: 'text/tab-separated-values' }), 'export.tsv')}>TSV</button>
        <button className="jk-btn-secondary" onClick={() => {
          const objs = filteredRows.map((r) => Object.fromEntries(parsed.headers.map((h, i) => [h, r[i] ?? ''])));
          downloadBlob(new Blob([JSON.stringify(objs, null, 2)], { type: 'application/json' }), 'export.json');
        }}>JSON</button>
      </div>

      <div className="jk-split-workspace">
        <div className="jk-panel-stack">
          {tab === 'columns' && (
            <div className="jk-table-wrap">
              <table className="jk-table">
                <thead><tr><th>Column</th><th>Type</th><th>Unique</th><th>Missing</th><th>Min</th><th>Max</th></tr></thead>
                <tbody>
                  {columnStats.map((c, idx) => (
                    <tr key={c.header} onClick={() => setSelectedCol(idx)} style={{ cursor: 'pointer', background: selectedCol === idx ? 'var(--surface-2)' : undefined }}>
                      <td><strong>{c.header}</strong></td><td>{c.type}</td><td>{c.unique}</td><td>{c.missing}</td><td>{c.min}</td><td>{c.max}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'table' && (
            <>
              <input className="jk-input" placeholder="Search all columns..." value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="jk-table-wrap">
                <table className="jk-table">
                  <thead>
                    <tr>
                      {parsed.headers.map((h, idx) => (
                        <th key={idx} onClick={() => { setSelectedCol(idx); setSortCol(idx); setSortAsc(sortCol === idx ? !sortAsc : true); }}>
                          {h} {sortCol === idx ? (sortAsc ? '↑' : '↓') : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.slice(0, 200).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {parsed.headers.map((_, cIdx) => <td key={cIdx}>{row[cIdx] ?? ''}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'chart' && (
            <div className="jk-panel-stack">
              <div className="jk-row-actions">
                {['bar', 'line', 'area', 'pie'].map((ct) => (
                  <button key={ct} className={`jk-chip-btn ${chartType === ct ? 'is-active' : ''}`} onClick={() => setChartType(ct)}>{ct.toUpperCase()}</button>
                ))}
                <select className="jk-select" style={{ width: 150 }} value={chartCol} onChange={(e) => setChartCol(Number(e.target.value))}>
                  {parsed.headers.map((h, i) => <option key={i} value={i}>X: {h}</option>)}
                </select>
                <select className="jk-select" style={{ width: 120 }} value={measure} onChange={(e) => setMeasure(e.target.value)}>
                  <option value="count">Count</option><option value="sum">Sum</option><option value="avg">Average</option>
                </select>
                {measure !== 'count' && (
                  <select className="jk-select" style={{ width: 140 }} value={measureCol} onChange={(e) => setMeasureCol(Number(e.target.value))}>
                    {parsed.headers.map((h, i) => <option key={i} value={i}>Val: {h}</option>)}
                  </select>
                )}
                <button className="jk-btn-secondary" onClick={exportChartSvg}><Download size={14} /> SVG</button>
              </div>
              {chartType === 'bar' && (
                <div className="jk-bar-chart">
                  {chartData.map(([label, val]) => {
                    const max = Math.max(...chartData.map((d) => d[1]), 1);
                    return (
                      <div key={label} className="jk-bar-row">
                        <span className="jk-bar-label">{label}</span>
                        <div className="jk-bar-track"><div className="jk-bar-fill" style={{ width: `${(val / max) * 100}%` }} /></div>
                        <span className="jk-bar-val">{val}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              {(chartType === 'line' || chartType === 'area') && (
                <svg viewBox="0 0 520 180" style={{ width: '100%', height: 200, background: 'var(--surface-2)', borderRadius: 10 }}>
                  {(() => {
                    const max = Math.max(...chartData.map((d) => d[1]), 1);
                    const pts = chartData.map((d, i) => `${24 + (i * 472) / Math.max(1, chartData.length - 1)},${156 - (d[1] / max) * 130}`).join(' ');
                    return (
                      <>
                        {chartType === 'area' && <polygon fill="rgba(53,84,245,0.22)" points={`24,156 ${pts} 496,156`} />}
                        <polyline fill="none" stroke="var(--accent)" strokeWidth="3" points={pts} />
                      </>
                    );
                  })()}
                </svg>
              )}
              {chartType === 'pie' && (() => {
                const palette = ['#3554f5', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#84cc16'];
                const sum = chartData.reduce((s, d) => s + Math.max(0, d[1]), 0) || 1;
                const slices = chartData.reduce((acc, [label, val], idx) => {
                  const startPct = acc.length ? acc[acc.length - 1].endPct : 0;
                  const pct = (Math.max(0, val) / sum) * 100;
                  acc.push({ label, val, pct, startPct, endPct: startPct + pct, color: palette[idx % palette.length] });
                  return acc;
                }, []);
                const r = 56;
                const circ = 2 * Math.PI * r;
                return (
                  <div className="jk-panel-stack">
                    <svg viewBox="0 0 180 180" style={{ width: 190, height: 190, alignSelf: 'center' }} aria-label="Pie chart">
                      {slices.map((s) => (
                        <circle
                          key={s.label}
                          cx="90"
                          cy="90"
                          r={r}
                          fill="none"
                          stroke={s.color}
                          strokeWidth="36"
                          strokeDasharray={`${(s.pct / 100) * circ} ${circ}`}
                          strokeDashoffset={-((s.startPct / 100) * circ)}
                          transform="rotate(-90 90 90)"
                        />
                      ))}
                      <text x="90" y="94" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">{chartData.length} groups</text>
                    </svg>
                    <div className="jk-kv-grid">
                      {slices.map((s) => (
                        <div key={s.label} className="jk-kv-card">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 9, height: 9, borderRadius: '50%', background: s.color }} />
                            {s.label}
                          </span>
                          <strong>{s.val} ({Math.round(s.pct)}%)</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'raw' && (
            <textarea className="jk-textarea" rows={14} value={raw} onChange={(e) => setRaw(e.target.value)} />
          )}
        </div>

        {/* Right Inspector */}
        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Column: {parsed.headers[selectedCol] || 'None'}</div>
          {columnStats[selectedCol] && (
            <div className="jk-kv-grid">
              <div className="jk-kv-card"><span>Type</span><strong>{columnStats[selectedCol].type}</strong></div>
              <div className="jk-kv-card"><span>Unique</span><strong>{columnStats[selectedCol].unique}</strong></div>
              <div className="jk-kv-card"><span>Min / Max</span><strong>{columnStats[selectedCol].min} / {columnStats[selectedCol].max}</strong></div>
            </div>
          )}

          <div className="jk-mini-label" style={{ marginTop: 6 }}>Clean Dataset</div>
          <div className="jk-chip-grid">
            <button className="jk-chip-btn" onClick={trimAll}>Trim spaces</button>
            <button className="jk-chip-btn" onClick={dedupeRows}>Dedupe</button>
            <button className="jk-chip-btn" onClick={removeEmptyRows}>Empty rows</button>
          </div>

          <div className="jk-mini-label" style={{ marginTop: 6 }}>Filter Selected Column</div>
          <div className="jk-controls-row">
            <select className="jk-select" value={filterOp} onChange={(e) => setFilterOp(e.target.value)}>
              <option value="contains">contains</option><option value="equals">equals</option>
              <option value="gt">&gt;</option><option value="lt">&lt;</option>
              <option value="empty">is empty</option><option value="not_empty">not empty</option>
            </select>
            <input className="jk-input" value={filterVal} onChange={(e) => setFilterVal(e.target.value)} placeholder="Value..." />
          </div>

          <div className="jk-mini-label" style={{ marginTop: 6 }}>Find &amp; Replace</div>
          <input className="jk-input" placeholder="Find..." value={findStr} onChange={(e) => setFindStr(e.target.value)} />
          <input className="jk-input" placeholder="Replace with..." value={replStr} onChange={(e) => setReplStr(e.target.value)} />
          <div className="jk-row-actions">
            <label className="jk-inline-label"><input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} /> Regex</label>
            <label className="jk-inline-label"><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Case</label>
            <button className="jk-btn-secondary" onClick={applyFindReplace}>Replace all</button>
          </div>

          <div className="jk-mini-label" style={{ marginTop: 6 }}>Column Actions</div>
          <div className="jk-row-actions">
            <input className="jk-input" style={{ flex: 1 }} placeholder="Rename..." value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
            <button className="jk-chip-btn" onClick={renameSelectedCol}>Rename</button>
          </div>
          <div className="jk-chip-grid">
            <button className="jk-chip-btn" onClick={() => colTransformCase('upper')}>UPPER</button>
            <button className="jk-chip-btn" onClick={() => colTransformCase('lower')}>lower</button>
            <button className="jk-chip-btn" onClick={() => colTransformCase('title')}>Title</button>
          </div>
          <div className="jk-row-actions">
            <input className="jk-input" style={{ flex: 1 }} placeholder="Fill missing..." value={fillVal} onChange={(e) => setFillVal(e.target.value)} />
            <button className="jk-chip-btn" onClick={fillMissingSelected}>Fill</button>
          </div>
          <div className="jk-row-actions">
            <input className="jk-input" style={{ width: 65 }} value={splitDelim} onChange={(e) => setSplitDelim(e.target.value)} />
            <button className="jk-chip-btn" onClick={splitSelectedCol}>Split col</button>
            <button className="jk-chip-btn" onClick={deleteSelectedCol}>Delete col</button>
          </div>
          <div className="jk-mini-label" style={{ marginTop: 6 }}>Merge Two Columns</div>
          <div className="jk-row-actions">
            <select className="jk-select" style={{ flex: 1 }} value={mergeColA} onChange={(e) => setMergeColA(Number(e.target.value))}>
              {parsed.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
            </select>
            <input className="jk-input" style={{ width: 42 }} value={mergeSep} onChange={(e) => setMergeSep(e.target.value)} title="Separator" />
            <select className="jk-select" style={{ flex: 1 }} value={mergeColB} onChange={(e) => setMergeColB(Number(e.target.value))}>
              {parsed.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
            </select>
            <button className="jk-chip-btn" onClick={mergeColumns}>Merge</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 2. JSON Studio & Formatter ───────────────────────────────────────────────
const SAMPLE_JSON = JSON.stringify({
  app: 'CutOutAI',
  version: '2.0.0',
  localFirst: true,
  features: ['Background Removal', 'PDF Suite', '500+ Utility Workflows'],
  metrics: { users: 4000000, latencyMs: 12 },
}, null, 2);

function toYaml(obj, indent = 0) {
  const sp = '  '.repeat(indent);
  if (obj === null) return 'null';
  if (typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return obj.map((v) => `${sp}- ${typeof v === 'object' && v !== null ? '\n' + toYaml(v, indent + 1) : toYaml(v)}`).join('\n');
  return Object.entries(obj).map(([k, v]) => `${sp}${k}:${typeof v === 'object' && v !== null ? '\n' + toYaml(v, indent + 1) : ' ' + toYaml(v)}`).join('\n');
}

function toTsInterface(obj, name = 'Root') {
  if (typeof obj !== 'object' || obj === null) return `type ${name} = ${typeof obj};`;
  const lines = Object.entries(obj).map(([k, v]) => {
    const t = Array.isArray(v) ? `${typeof v[0] === 'object' ? 'Record<string, unknown>' : typeof v[0]}[]` : v === null ? 'null' : typeof v;
    return `  ${k}: ${t};`;
  });
  return `export interface ${name} {\n${lines.join('\n')}\n}`;
}

function JsonTreeNode({ label, value }) {
  const [open, setOpen] = useState(true);
  const isObj = value !== null && typeof value === 'object';
  if (!isObj) {
    return (
      <div className="jk-tree-leaf">
        <span className="jk-tree-key">{label}:</span>{' '}
        <span className="jk-tree-val">{JSON.stringify(value)}</span>
      </div>
    );
  }
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v]) : Object.entries(value);
  return (
    <div className="jk-tree-branch">
      <button className="jk-tree-toggle" onClick={() => setOpen(!open)}>
        <span>{open ? '▾' : '▸'} {label}</span> <span className="jk-muted">({Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`})</span>
      </button>
      {open && (
        <div className="jk-tree-children">
          {entries.map(([k, v]) => <JsonTreeNode key={k} label={k} value={v} />)}
        </div>
      )}
    </div>
  );
}

function flattenObj(obj, prefix = '', res = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenObj(v, key, res);
    else res[key] = v;
  }
  return res;
}

export function JsonStudioTool({ initialText, preset, onStatus }) {
  const [input, setInput] = useState(initialText || SAMPLE_JSON);
  const [inputB, setInputB] = useState(SAMPLE_JSON);
  const [tab, setTab] = useState(preset === 'diff' ? 'diff' : preset === 'jsonpath' ? 'jsonpath' : 'raw');
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(false);
  const [rawMode, setRawMode] = useState('beautify');
  const [jsonPath, setJsonPath] = useState('$.features[*]');

  const parsed = useMemo(() => {
    try {
      return { ok: true, data: JSON.parse(input), error: null };
    } catch (e) {
      return { ok: false, data: null, error: e.message };
    }
  }, [input]);

  const sortObj = (v) => {
    if (Array.isArray(v)) return v.map(sortObj);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortObj(v[k])]));
    }
    return v;
  };

  const beautify = () => {
    if (!parsed.ok) return;
    const d = sortKeys ? sortObj(parsed.data) : parsed.data;
    setRawMode('beautify');
    setInput(JSON.stringify(d, null, indent));
    onStatus?.('Formatted JSON');
  };

  const minify = () => {
    if (!parsed.ok) return;
    setRawMode('minify');
    setInput(JSON.stringify(parsed.data));
    onStatus?.('Minified JSON');
  };

  const evalJsonPath = (data, path) => {
    const clean = (path || '$').trim().replace(/^\$\.?/, '');
    if (!clean) return data;
    const tokens = clean.split(/\.|\[|\]/).filter(Boolean);
    let cur = [data];
    for (const tok of tokens) {
      const next = [];
      for (const node of cur) {
        if (node === null || typeof node !== 'object') continue;
        if (tok === '*') {
          next.push(...(Array.isArray(node) ? node : Object.values(node)));
        } else if (tok in node) {
          next.push(node[tok]);
        }
      }
      cur = next;
    }
    return cur.length === 1 ? cur[0] : cur;
  };

  const outputView = useMemo(() => {
    if (!parsed.ok) return `Syntax Error: ${parsed.error}`;
    if (tab === 'yaml') return toYaml(parsed.data);
    if (tab === 'ts') return toTsInterface(parsed.data);
    if (tab === 'flatten') return JSON.stringify(flattenObj(parsed.data), null, indent);
    if (tab === 'jsonpath') return JSON.stringify(evalJsonPath(parsed.data, jsonPath), null, indent);
    if (tab === 'csv') {
      const arr = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
      const headers = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : [])))];
      return toCsv(headers, arr.map((o) => headers.map((h) => (typeof o?.[h] === 'object' ? JSON.stringify(o[h]) : o?.[h] ?? ''))));
    }
    if (tab === 'schema') {
      const props = typeof parsed.data === 'object' && parsed.data ? Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, { type: Array.isArray(v) ? 'array' : typeof v }])) : {};
      return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: typeof parsed.data, properties: props }, null, 2);
    }
    return rawMode === 'minify' ? JSON.stringify(parsed.data) : JSON.stringify(parsed.data, null, indent);
  }, [parsed, tab, indent, rawMode, jsonPath]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['raw', 'tree', 'table', 'yaml', 'csv', 'ts', 'schema', 'flatten', 'jsonpath', 'diff'].map((tName) => (
          <button key={tName} className={`jk-chip-btn ${tab === tName ? 'is-active' : ''}`} onClick={() => setTab(tName)}>
            {tName.toUpperCase()}
          </button>
        ))}
        <button className="jk-btn-primary" onClick={beautify} disabled={!parsed.ok}>Beautify</button>
        <button className="jk-btn-secondary" onClick={minify} disabled={!parsed.ok}>Minify</button>
        <label className="jk-inline-label">
          <input type="checkbox" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} /> Sort keys
        </label>
        <select className="jk-select" style={{ width: 110 }} value={indent} onChange={(e) => setIndent(Number(e.target.value))}>
          <option value={2}>2 spaces</option>
          <option value={4}>4 spaces</option>
        </select>
        <button className="jk-btn-secondary" onClick={() => copyText(tab === 'raw' ? input : outputView)}><Copy size={14} /> Copy</button>
      </div>

      {tab === 'jsonpath' && (
        <input className="jk-input jk-mono" value={jsonPath} onChange={(e) => setJsonPath(e.target.value)} placeholder="JSONPath e.g. $.metrics.users or $.features[*]" />
      )}

      {!parsed.ok && <div className="jk-alert-error">{parsed.error}</div>}

      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={14} value={input} onChange={(e) => setInput(e.target.value)} />
        {tab === 'diff' ? (
          <textarea className="jk-textarea jk-mono" rows={14} value={inputB} onChange={(e) => setInputB(e.target.value)} placeholder="Compare JSON B..." />
        ) : tab === 'tree' && parsed.ok ? (
          <div className="jk-ascii-box" style={{ maxHeight: 340 }}>
            <JsonTreeNode label="root" value={parsed.data} />
          </div>
        ) : tab === 'table' && parsed.ok ? (
          <div className="jk-table-wrap">
            {(() => {
              const arr = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
              const headers = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))];
              return (
                <table className="jk-table">
                  <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {arr.slice(0, 200).map((row, idx) => (
                      <tr key={idx}>
                        {headers.map((h) => (
                          <td key={h}>{typeof row === 'object' && row !== null ? (typeof row[h] === 'object' ? JSON.stringify(row[h]) : String(row[h] ?? '')) : String(row)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        ) : (
          <textarea className="jk-textarea jk-mono" rows={14} readOnly value={outputView} />
        )}
      </div>
    </div>
  );
}

// ─── 3. Statistics Calculator ─────────────────────────────────────────────────
export function StatsCalcTool() {
  const [raw, setRaw] = useState('12, 15, 18, 22, 22, 27, 35, 42, 50');
  const stats = useMemo(() => {
    const nums = raw.split(/[\s,;]+/).map(Number).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
    if (!nums.length) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    const mean = sum / nums.length;
    const mid = Math.floor(nums.length / 2);
    const median = nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    const variance = nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length;
    const stdDev = Math.sqrt(variance);
    return { count: nums.length, sum, mean: mean.toFixed(4), median, min: nums[0], max: nums[nums.length - 1], variance: variance.toFixed(4), stdDev: stdDev.toFixed(4) };
  }, [raw]);

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea" rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Enter numbers separated by commas, spaces, or newlines" />
      {stats && (
        <div className="jk-kv-grid">
          {Object.entries(stats).map(([k, v]) => (
            <div key={k} className="jk-kv-card"><span>{k}</span><strong>{v}</strong></div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 4. Mock Data Generator ───────────────────────────────────────────────────
const MOCK_NAMES = ['Aarav', 'Maya', 'Liam', 'Zoya', 'Noah', 'Elena', 'Rohan', 'Sofia'];
const MOCK_CITIES = ['Bengaluru', 'London', 'New York', 'Tokyo', 'Berlin', 'Toronto'];

export function MockDataTool() {
  const [count, setCount] = useState(10);
  const [fmt, setFmt] = useState('json');

  const output = useMemo(() => {
    const rows = Array.from({ length: Math.min(200, Math.max(1, count)) }, (_, i) => {
      const name = MOCK_NAMES[i % MOCK_NAMES.length];
      return {
        id: i + 1,
        name,
        email: `${name.toLowerCase()}${i + 1}@example.com`,
        city: MOCK_CITIES[(i * 3) % MOCK_CITIES.length],
        active: i % 3 !== 0,
      };
    });
    if (fmt === 'json') return JSON.stringify(rows, null, 2);
    if (fmt === 'csv') return toCsv(['id', 'name', 'email', 'city', 'active'], rows.map((r) => [r.id, r.name, r.email, r.city, r.active]));
    return rows.map((r) => `INSERT INTO users (id, name, email, city, active) VALUES (${r.id}, '${r.name}', '${r.email}', '${r.city}', ${r.active});`).join('\n');
  }, [count, fmt]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <label className="jk-inline-label">Rows: <input type="number" className="jk-input" style={{ width: 90 }} value={count} onChange={(e) => setCount(Number(e.target.value))} /></label>
        {['json', 'csv', 'sql'].map((f) => (
          <button key={f} className={`jk-chip-btn ${fmt === f ? 'is-active' : ''}`} onClick={() => setFmt(f)}>{f.toUpperCase()}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => copyText(output)}><Copy size={14} /> Copy</button>
        <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob([output], { type: 'text/plain' }), `mock.${fmt}`)}><Download size={14} /> Download</button>
      </div>
      <textarea className="jk-textarea jk-mono" rows={12} readOnly value={output} />
    </div>
  );
}

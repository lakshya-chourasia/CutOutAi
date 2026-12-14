import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Upload, Download, Copy, Undo2, Plus } from 'lucide-react';
import { downloadBlob, copyText, formatBytes } from '../utils/storage';

// ─── RFC 4180 CSV Parser / Serializer ─────────────────────────────────────────
function detectDelimiter(text) {
  const firstLine = text.replace(/\r\n/g, '\n').split('\n').find((l) => l.trim().length > 0) || '';
  const counts = [',', ';', '\t', '|'].map((d) => [d, firstLine.split(d).length - 1]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ',';
}

function parseDelimited(text, delimOverride = 'auto') {
  const normalized = text.replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) return { headers: [], rows: [], delimiter: ',' };
  const delimiter = delimOverride === 'auto' ? detectDelimiter(normalized) : delimOverride;

  const records = [];
  let row = [];
  let cell = '';
  let inQ = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQ) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQ = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c !== '') || row.length > 1) records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c !== '') || row.length > 1) records.push(row);

  if (!records.length) return { headers: [], rows: [], delimiter };
  const headers = records[0];
  const rows = records.slice(1).map((r) => {
    if (r.length < headers.length) return [...r, ...Array(headers.length - r.length).fill('')];
    return r;
  });
  return { headers, rows, delimiter };
}

function toCsv(headers, rows, delim = ',') {
  const esc = (v) => {
    const s = String(v ?? '');
    return s.includes(delim) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(delim), ...rows.map((r) => headers.map((_, i) => esc(r[i] ?? '')).join(delim))].join('\n');
}

function toSqlInserts(headers, rows, tableName = 'dataset') {
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, '_') || 'dataset';
  const cols = headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(', ');
  const sqlVal = (v) => {
    const s = String(v ?? '');
    if (s === '') return 'NULL';
    if (/^-?\d+(\.\d+)?$/.test(s)) return s;
    return `'${s.replace(/'/g, "''")}'`;
  };
  return rows.map((r) => `INSERT INTO ${safeTable} (${cols}) VALUES (${headers.map((_, i) => sqlVal(r[i])).join(', ')});`).join('\n');
}

// ─── 1. CSV Studio ────────────────────────────────────────────────────────────
const SAMPLE_CSV = `name,department,salary,city
Aarav,Engineering,125000,Bengaluru
Maya,Design,98000,Mumbai
Liam,Engineering,132000,Delhi
Zoya,Marketing,84000,Pune
Aarav,Engineering,125000,Bengaluru
Noah,Design,102000,Bengaluru`;

export function CsvStudioTool({ toolId, initialFile, initialText, onFileRecord, onStatus }) {
  const [raw, setRaw] = useState(initialText || SAMPLE_CSV);
  const [fileName, setFileName] = useState(() => initialFile?.name || 'sample.csv');
  const [delimOverride, setDelimOverride] = useState('auto');
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState(() => ({
    'csv-charts': 'chart',
    'column-splitter': 'columns',
    'column-merger': 'columns',
    'csv-formatter': 'raw',
    'csv-delimiter-converter': 'raw',
    'tsv-to-csv': 'raw',
    'csv-to-tsv': 'raw',
  })[toolId] ?? 'table');
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedCol, setSelectedCol] = useState(0);
  const [editingCell, setEditingCell] = useState(null); // { rowIdx, colIdx, value }
  const [chartCol, setChartCol] = useState(1);
  const [chartType, setChartType] = useState('bar'); // bar | line | area | pie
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

  const parsed = useMemo(() => parseDelimited(raw, delimOverride), [raw, delimOverride]);

  const commit = (nextRaw, msg) => {
    setHistory((h) => [raw, ...h].slice(0, 12));
    setRaw(nextRaw);
    onStatus?.(msg);
  };

  // Track original row indices so inline edits always update the right row even when filtered/sorted
  const indexedRows = useMemo(() => {
    let r = parsed.rows.map((cells, origIdx) => ({ cells, origIdx }));
    if (search.trim()) {
      const q = search.toLowerCase();
      r = r.filter(({ cells }) => cells.some((c) => String(c).toLowerCase().includes(q)));
    }
    if (filterVal.trim() || filterOp === 'empty' || filterOp === 'not_empty') {
      r = r.filter(({ cells }) => {
        const cell = String(cells[selectedCol] ?? '');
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
        const av = a.cells[sortCol] ?? '';
        const bv = b.cells[sortCol] ?? '';
        const an = Number(av), bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') return sortAsc ? an - bn : bn - an;
        return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      });
    }
    return r;
  }, [parsed, search, filterVal, filterOp, selectedCol, sortCol, sortAsc]);

  const filteredRows = useMemo(() => indexedRows.map((x) => x.cells), [indexedRows]);

  const commitCellEdit = () => {
    if (!editingCell) return;
    const { origIdx, colIdx, value } = editingCell;
    const nextRows = parsed.rows.map((r, i) => {
      if (i !== origIdx) return r;
      const copy = [...r];
      copy[colIdx] = value;
      return copy;
    });
    setEditingCell(null);
    commit(toCsv(parsed.headers, nextRows, parsed.delimiter), 'Updated cell');
  };

  const addEmptyRow = () => {
    const nextRows = [...parsed.rows, Array(Math.max(1, parsed.headers.length)).fill('')];
    commit(toCsv(parsed.headers, nextRows, parsed.delimiter), 'Added new row');
  };

  const addNewColumn = () => {
    const nextName = `column_${parsed.headers.length + 1}`;
    const nextH = [...parsed.headers, nextName];
    const nextRows = parsed.rows.map((r) => [...r, '']);
    setSelectedCol(nextH.length - 1);
    commit(toCsv(nextH, nextRows, parsed.delimiter), `Added column ${nextName}`);
  };

  const trimAll = () => commit(toCsv(parsed.headers.map((h) => h.trim()), parsed.rows.map((r) => r.map((c) => c.trim())), parsed.delimiter), 'Trimmed whitespace');
  const removeEmptyRows = () => commit(toCsv(parsed.headers, parsed.rows.filter((r) => r.some((c) => String(c).trim() !== '')), parsed.delimiter), 'Removed empty rows');
  const dedupeRows = () => {
    const seen = new Set();
    const unique = parsed.rows.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
    commit(toCsv(parsed.headers, unique, parsed.delimiter), `Removed ${parsed.rows.length - unique.length} duplicate(s)`);
  };

  const applyFindReplace = () => {
    if (!findStr) return;
    let re = null;
    if (useRegex) {
      try {
        re = new RegExp(findStr, matchCase ? 'g' : 'gi');
      } catch {
        onStatus?.('Invalid regular expression');
        return;
      }
    }
    const nextRows = parsed.rows.map((r) => r.map((c) => {
      const s = String(c ?? '');
      return re ? s.replace(re, replStr) : matchCase ? s.split(findStr).join(replStr) : s.replace(new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replStr);
    }));
    commit(toCsv(parsed.headers, nextRows, parsed.delimiter), 'Applied Find & Replace');
  };

  const colTransformCase = (mode) => {
    const nextRows = parsed.rows.map((r) => r.map((c, idx) => {
      if (idx !== selectedCol) return c;
      const s = String(c ?? '');
      if (mode === 'upper') return s.toUpperCase();
      if (mode === 'lower') return s.toLowerCase();
      return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }));
    commit(toCsv(parsed.headers, nextRows, parsed.delimiter), `Changed case of ${parsed.headers[selectedCol]}`);
  };

  const renameSelectedCol = () => {
    if (!renameVal.trim()) return;
    const nextH = parsed.headers.map((h, i) => (i === selectedCol ? renameVal.trim() : h));
    setRenameVal('');
    commit(toCsv(nextH, parsed.rows, parsed.delimiter), 'Renamed column');
  };

  const fillMissingSelected = () => {
    const nextRows = parsed.rows.map((r) => r.map((c, i) => (i === selectedCol && String(c ?? '').trim() === '' ? fillVal : c)));
    commit(toCsv(parsed.headers, nextRows, parsed.delimiter), 'Filled missing cells');
  };

  const splitSelectedCol = () => {
    const baseName = parsed.headers[selectedCol] || 'col';
    const nextH = [...parsed.headers.slice(0, selectedCol + 1), `${baseName}_2`, ...parsed.headers.slice(selectedCol + 1)];
    const nextRows = parsed.rows.map((r) => {
      const parts = String(r[selectedCol] ?? '').split(splitDelim);
      return [...r.slice(0, selectedCol), parts[0] ?? '', parts.slice(1).join(splitDelim), ...r.slice(selectedCol + 1)];
    });
    commit(toCsv(nextH, nextRows, parsed.delimiter), `Split ${baseName}`);
  };

  const deleteSelectedCol = () => {
    if (parsed.headers.length <= 1) return;
    const nextH = parsed.headers.filter((_, i) => i !== selectedCol);
    const nextRows = parsed.rows.map((r) => r.filter((_, i) => i !== selectedCol));
    setSelectedCol(0);
    commit(toCsv(nextH, nextRows, parsed.delimiter), 'Deleted column');
  };

  const mergeColumns = () => {
    const hA = parsed.headers[mergeColA] || 'ColA';
    const hB = parsed.headers[mergeColB] || 'ColB';
    const nextH = [...parsed.headers, `${hA}_${hB}`];
    const nextRows = parsed.rows.map((r) => [...r, `${r[mergeColA] ?? ''}${mergeSep}${r[mergeColB] ?? ''}`]);
    commit(toCsv(nextH, nextRows, parsed.delimiter), `Merged ${hA} + ${hB}`);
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
      measure === 'count' ? g.count : measure === 'sum' ? Number(g.sum.toFixed(2)) : g.n ? Number((g.sum / g.n).toFixed(2)) : 0,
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

  const buildChartSvgString = () => {
    const max = Math.max(...chartData.map((d) => d[1]), 1);
    const height = Math.max(100, chartData.length * 34 + 32);
    const bars = chartData.map(([label, val], i) => {
      const y = 20 + i * 34;
      const w = Math.max(4, Math.round((val / max) * 320));
      const safeLabel = String(label).slice(0, 18).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return `<text x="12" y="${y + 16}" font-size="12" fill="#2a2723" font-family="sans-serif">${safeLabel}</text><rect x="148" y="${y}" width="${w}" height="22" rx="4" fill="#3554f5"/><text x="${156 + w}" y="${y + 15}" font-size="12" fill="#2a2723" font-family="monospace">${val}</text>`;
    }).join('');
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="${height}" style="background:#ffffff">${bars}</svg>`, width: 540, height };
  };

  const exportChartSvg = () => {
    const { svg } = buildChartSvgString();
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'chart.svg');
    onStatus?.('Exported chart SVG');
  };

  const exportChartPng = () => {
    const { svg, width, height } = buildChartSvgString();
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = width * 2;
      c.height = height * 2;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.scale(2, 2);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((blob) => {
        if (blob) downloadBlob(blob, 'chart.png');
        onStatus?.('Exported chart PNG');
      }, 'image/png');
    };
    img.src = url;
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          {fileName} · {parsed.rows.length} rows · {parsed.headers.length} cols · Delimiter: {parsed.delimiter === '\t' ? 'Tab' : parsed.delimiter === ';' ? 'Semicolon (;)' : parsed.delimiter === '|' ? 'Pipe (|)' : 'Comma (,)'} · Click any cell to edit
        </div>
        <select className="jk-select" style={{ width: 145 }} value={delimOverride} onChange={(e) => setDelimOverride(e.target.value)} aria-label="CSV delimiter">
          <option value="auto">Delimiter: Auto</option>
          <option value=",">Comma (,)</option>
          <option value=";">Semicolon (;)</option>
          <option value={'\t'}>Tab (TSV)</option>
          <option value="|">Pipe (|)</option>
        </select>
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
        <button className="jk-chip-btn" onClick={addEmptyRow}><Plus size={13} /> Row</button>
        <button className="jk-chip-btn" onClick={addNewColumn}><Plus size={13} /> Col</button>
        {history.length > 0 && (
          <button className="jk-chip-btn" onClick={() => { setRaw(history[0]); setHistory(history.slice(1)); }}><Undo2 size={13} /> Undo</button>
        )}
        <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob(['\ufeff' + toCsv(parsed.headers, filteredRows)], { type: 'text/csv' }), 'export.csv')}><Download size={14} /> CSV</button>
        <button className="jk-btn-secondary" onClick={() => downloadBlob(new Blob([toCsv(parsed.headers, filteredRows, '\t')], { type: 'text/tab-separated-values' }), 'export.tsv')}>TSV</button>
        <button className="jk-btn-secondary" onClick={() => {
          const objs = filteredRows.map((r) => Object.fromEntries(parsed.headers.map((h, i) => [h, r[i] ?? ''])));
          downloadBlob(new Blob([JSON.stringify(objs, null, 2)], { type: 'application/json' }), 'export.json');
        }}>JSON</button>
        <button className="jk-btn-secondary" onClick={() => {
          const tableBase = fileName.replace(/\.[^.]+$/, '');
          const sql = toSqlInserts(parsed.headers, filteredRows, tableBase);
          downloadBlob(new Blob([sql], { type: 'text/sql' }), `${tableBase || 'export'}.sql`);
          onStatus?.('Exported SQL INSERT statements');
        }}>SQL</button>
        <button className="jk-btn-secondary" onClick={() => {
          const md = [
            `| ${parsed.headers.join(' | ')} |`,
            `| ${parsed.headers.map(() => '---').join(' | ')} |`,
            ...filteredRows.map((r) => `| ${parsed.headers.map((_, i) => String(r[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`),
          ].join('\n');
          copyText(md);
          onStatus?.('Copied Markdown table');
        }}><Copy size={13} /> Markdown</button>
      </div>

      <div className="jk-split-workspace">
        <div className="jk-panel-stack">
          {tab === 'columns' && (
            <div className="jk-table-wrap">
              <table className="jk-table">
                <thead><tr><th>Column</th><th>Type</th><th>Unique</th><th>Missing</th><th>Min</th><th>Max</th></tr></thead>
                <tbody>
                  {columnStats.map((c, idx) => (
                    <tr key={`${c.header}-${idx}`} onClick={() => setSelectedCol(idx)} style={{ cursor: 'pointer', background: selectedCol === idx ? 'var(--surface-2)' : undefined }}>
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
                      <th style={{ width: 42, color: 'var(--ink-4)' }}>#</th>
                      {parsed.headers.map((h, idx) => (
                        <th
                          key={idx}
                          style={{ background: selectedCol === idx ? 'var(--surface-3)' : undefined }}
                          onClick={() => { setSelectedCol(idx); setSortCol(idx); setSortAsc(sortCol === idx ? !sortAsc : true); }}
                        >
                          {h} {sortCol === idx ? (sortAsc ? '↑' : '↓') : ''}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {indexedRows.slice(0, 200).map(({ cells, origIdx }, rIdx) => (
                      <tr key={origIdx}>
                        <td style={{ color: 'var(--ink-4)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{rIdx + 1}</td>
                        {parsed.headers.map((_, cIdx) => {
                          const isEditing = editingCell && editingCell.origIdx === origIdx && editingCell.colIdx === cIdx;
                          return (
                            <td
                              key={cIdx}
                              onClick={() => {
                                setSelectedCol(cIdx);
                                if (!isEditing) setEditingCell({ origIdx, colIdx: cIdx, value: cells[cIdx] ?? '' });
                              }}
                              style={{ cursor: 'text' }}
                            >
                              {isEditing ? (
                                <input
                                  autoFocus
                                  className="jk-input"
                                  style={{ padding: '2px 6px', minHeight: 24, fontSize: 12.5 }}
                                  value={editingCell.value}
                                  onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                  onBlur={commitCellEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitCellEdit();
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                />
                              ) : (
                                cells[cIdx] ?? ''
                              )}
                            </td>
                          );
                        })}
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
                <button className="jk-btn-secondary" onClick={exportChartPng}><Download size={14} /> PNG</button>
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
            <textarea className="jk-textarea jk-mono" rows={14} value={raw} onChange={(e) => setRaw(e.target.value)} />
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
  features: ['Background Removal', 'PDF Editor', 'Photo Studio', 'JSON & CSV Studio'],
  metrics: { users: 4000000, latencyMs: 12, regions: ['US', 'EU', 'IN'] },
}, null, 2);

const SAMPLE_JSON_ARRAY = JSON.stringify([
  { id: 1, name: 'Aarav', role: 'Engineering', active: true, score: 94.5 },
  { id: 2, name: 'Maya', role: 'Design', active: true, score: 91.2 },
  { id: 3, name: 'Liam', role: 'Product', active: false, score: 87.8 },
], null, 2);

const SAMPLE_NDJSON = `{"event":"page_view","path":"/pdf-editor","ms":18}
{"event":"export_pdf","pages":4,"compressed":true}
{"event":"copy_jsonpath","path":"$.metrics.users"}`;

function parseJsonOrNdjson(text) {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, data: null, error: 'Input is empty', isNdjson: false };
  try {
    return { ok: true, data: JSON.parse(trimmed), error: null, isNdjson: false };
  } catch (primaryErr) {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1) {
      try {
        const items = lines.map((l) => JSON.parse(l));
        return { ok: true, data: items, error: null, isNdjson: true };
      } catch {
        // fall through to primary error
      }
    }
    return { ok: false, data: null, error: primaryErr.message, isNdjson: false };
  }
}

function measureJsonStats(val, depth = 0) {
  if (val === null || typeof val !== 'object') return { nodes: 1, maxDepth: depth };
  const children = Array.isArray(val) ? val : Object.values(val);
  let nodes = 1;
  let maxDepth = depth;
  for (const child of children) {
    const sub = measureJsonStats(child, depth + 1);
    nodes += sub.nodes;
    if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
  }
  return { nodes, maxDepth };
}

function toYaml(obj, indent = 0) {
  const sp = '  '.repeat(indent);
  if (obj === null) return 'null';
  if (typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return obj.map((v) => `${sp}- ${typeof v === 'object' && v !== null ? '\n' + toYaml(v, indent + 1) : toYaml(v)}`).join('\n');
  return Object.entries(obj).map(([k, v]) => `${sp}${k}:${typeof v === 'object' && v !== null ? '\n' + toYaml(v, indent + 1) : ' ' + toYaml(v)}`).join('\n');
}

function toToml(obj, prefix = '') {
  if (obj === null || typeof obj !== 'object') return `value = ${JSON.stringify(obj)}`;
  const scalars = [];
  const tables = [];
  for (const [k, v] of Object.entries(obj)) {
    const safeKey = /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const section = prefix ? `${prefix}.${safeKey}` : safeKey;
      tables.push(`\n[${section}]\n${toToml(v, section)}`);
    } else {
      scalars.push(`${safeKey} = ${JSON.stringify(v)}`);
    }
  }
  return [...scalars, ...tables].join('\n').trim();
}

function toEnv(obj) {
  const flat = flattenObj(obj);
  return Object.entries(flat)
    .map(([k, v]) => {
      const envKey = k.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase();
      const rawVal = typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
      const needsQ = /\s|#|=/.test(rawVal);
      return `${envKey}=${needsQ ? JSON.stringify(rawVal) : rawVal}`;
    })
    .join('\n');
}

function toPascal(str) {
  return String(str)
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^[a-z]/, (c) => c.toUpperCase())
    .replace(/[^a-zA-Z0-9]/g, '') || 'Item';
}

function toTsInterface(data, rootName = 'Root') {
  const defs = [];
  const seenNames = new Set();
  const uniqueName = (base) => {
    let n = toPascal(base);
    let idx = 2;
    while (seenNames.has(n)) n = `${toPascal(base)}${idx++}`;
    seenNames.add(n);
    return n;
  };

  const inferType = (val, hint) => {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (!val.length) return 'unknown[]';
      const itemTypes = [...new Set(val.slice(0, 12).map((item) => inferType(item, `${hint}Item`)))];
      return itemTypes.length === 1 ? `${itemTypes[0]}[]` : `(${itemTypes.join(' | ')})[]`;
    }
    if (typeof val === 'object') {
      const ifaceName = uniqueName(hint);
      const lines = Object.entries(val).map(([k, v]) => {
        const safeK = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        return `  ${safeK}: ${inferType(v, k)};`;
      });
      defs.push(`export interface ${ifaceName} {\n${lines.join('\n')}\n}`);
      return ifaceName;
    }
    return typeof val;
  };

  if (Array.isArray(data)) {
    const t = inferType(data, rootName);
    defs.push(`export type ${rootName}List = ${t};`);
    return defs.reverse().join('\n\n');
  }
  if (typeof data !== 'object' || data === null) {
    return `export type ${rootName} = ${data === null ? 'null' : typeof data};`;
  }
  inferType(data, rootName);
  return defs.reverse().join('\n\n');
}

function buildJsonSchemaNode(val) {
  if (val === null) return { type: 'null' };
  if (Array.isArray(val)) {
    return {
      type: 'array',
      items: val.length ? buildJsonSchemaNode(val[0]) : {},
    };
  }
  if (typeof val === 'object') {
    const keys = Object.keys(val);
    return {
      type: 'object',
      properties: Object.fromEntries(keys.map((k) => [k, buildJsonSchemaNode(val[k])])),
      required: keys,
      additionalProperties: false,
    };
  }
  if (typeof val === 'number' && Number.isInteger(val)) return { type: 'integer' };
  return { type: typeof val };
}

function toNdjson(data) {
  if (Array.isArray(data)) return data.map((item) => JSON.stringify(item)).join('\n');
  return JSON.stringify(data);
}

function JsonTreeNode({ label, value, path, defaultOpen, searchTerm, onCopyPath }) {
  const [open, setOpen] = useState(defaultOpen);
  const isObj = value !== null && typeof value === 'object';
  const matchesSearch = !searchTerm || label.toLowerCase().includes(searchTerm) || (!isObj && String(value).toLowerCase().includes(searchTerm));

  if (!isObj) {
    if (!matchesSearch) return null;
    const valColor = typeof value === 'string' ? '#a5d6a7' : typeof value === 'number' ? '#90caf9' : typeof value === 'boolean' ? '#ffcc80' : '#ef9a9a';
    return (
      <div className="jk-tree-leaf" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          className="jk-tree-toggle"
          style={{ padding: 0, textAlign: 'left' }}
          title={`Click to copy JSONPath: ${path}`}
          onClick={() => onCopyPath?.(path)}
        >
          <span className="jk-tree-key">{label}:</span>{' '}
          <span className="jk-tree-val" style={{ color: valColor }}>{JSON.stringify(value)}</span>
        </button>
      </div>
    );
  }

  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v, `${path}[${i}]`]) : Object.entries(value).map(([k, v]) => [k, v, /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`]);

  return (
    <div className="jk-tree-branch">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" className="jk-tree-toggle" onClick={() => setOpen(!open)}>
          <span>{open ? '▾' : '▸'} {label}</span> <span className="jk-muted">({Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`})</span>
        </button>
        <button
          type="button"
          className="jk-muted"
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10.5, fontFamily: 'var(--font-mono)' }}
          title={`Copy path ${path}`}
          onClick={() => onCopyPath?.(path)}
        >
          {path}
        </button>
      </div>
      {open && (
        <div className="jk-tree-children">
          {entries.map(([k, v, childPath]) => (
            <JsonTreeNode
              key={childPath}
              label={k}
              value={v}
              path={childPath}
              defaultOpen={defaultOpen}
              searchTerm={searchTerm}
              onCopyPath={onCopyPath}
            />
          ))}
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

function unflattenObj(flat) {
  const result = {};
  for (const [key, val] of Object.entries(flat || {})) {
    const parts = key.split('.');
    let cur = result;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }
  return result;
}

function toXml(obj, tag = 'root', indent = 0) {
  const sp = '  '.repeat(indent);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (obj === null || obj === undefined) return `${sp}<${tag} />`;
  if (typeof obj !== 'object') return `${sp}<${tag}>${esc(obj)}</${tag}>`;
  if (Array.isArray(obj)) return obj.map((item) => toXml(item, 'item', indent)).join('\n');
  const inner = Object.entries(obj).map(([k, v]) => toXml(v, k.replace(/[^a-zA-Z0-9_-]/g, '_'), indent + 1)).join('\n');
  return `${sp}<${tag}>\n${inner}\n${sp}</${tag}>`;
}

function computeJsonDiff(a, b, path = '$') {
  const diffs = [];
  if (a === b) return diffs;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    diffs.push({ type: 'changed', path, from: JSON.stringify(a), to: JSON.stringify(b) });
    return diffs;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const sub = Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`;
    if (!(k in a)) diffs.push({ type: 'add', path: sub, to: JSON.stringify(b[k]) });
    else if (!(k in b)) diffs.push({ type: 'del', path: sub, from: JSON.stringify(a[k]) });
    else diffs.push(...computeJsonDiff(a[k], b[k], sub));
  }
  return diffs;
}

const JSON_TAB_EXT = {
  raw: 'json',
  tree: 'json',
  table: 'json',
  yaml: 'yaml',
  toml: 'toml',
  env: 'env',
  xml: 'xml',
  csv: 'csv',
  jsonl: 'jsonl',
  ts: 'ts',
  schema: 'schema.json',
  flatten: 'json',
  unflatten: 'json',
  jsonpath: 'json',
  diff: 'json',
};

export function JsonStudioTool({ toolId, initialFile, initialText, preset, onFileRecord, onStatus }) {
  const [input, setInput] = useState(initialText || SAMPLE_JSON);
  const [inputB, setInputB] = useState(SAMPLE_JSON);
  const [tab, setTab] = useState(() => ({
    'json-to-csv': 'csv',
    'json-viewer': 'tree',
    'json-schema-generator': 'schema',
    'json-flatten': 'flatten',
    'json-unflatten': 'unflatten',
    'json-to-typescript': 'ts',
    'yaml-json': 'yaml',
  })[toolId] ?? (['diff', 'jsonpath'].includes(preset) ? preset : 'raw'));
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(toolId === 'json-sort-keys');
  const [rawMode, setRawMode] = useState(toolId === 'json-minifier' ? 'minify' : 'beautify');
  const [jsonPath, setJsonPath] = useState('$.features[*]');
  const [treeSearch, setTreeSearch] = useState('');
  const [treeExpand, setTreeExpand] = useState({ open: true, ver: 0 });
  const fileRef = useRef(null);

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    initialFile.text().then((t) => {
      if (cancelled) return;
      setInput(t);
      onFileRecord?.(initialFile);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord]);

  const parsed = useMemo(() => parseJsonOrNdjson(input), [input]);

  const stats = useMemo(() => {
    const bytes = new Blob([input]).size;
    if (!parsed.ok) return { bytes, nodes: 0, maxDepth: 0 };
    const { nodes, maxDepth } = measureJsonStats(parsed.data);
    return { bytes, nodes, maxDepth };
  }, [input, parsed]);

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

  const escapeJsonString = () => {
    setInput(JSON.stringify(input));
    onStatus?.('Escaped as JSON string');
  };

  const unescapeJsonString = () => {
    try {
      const val = JSON.parse(input);
      if (typeof val === 'string') {
        setInput(val);
        onStatus?.('Unescaped JSON string');
      } else {
        onStatus?.('Input is already structured JSON');
      }
    } catch {
      onStatus?.('Input is not a valid escaped JSON string');
    }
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
    if (tab === 'toml') return toToml(parsed.data);
    if (tab === 'env') return toEnv(parsed.data);
    if (tab === 'xml') return `<?xml version="1.0" encoding="UTF-8"?>\n${toXml(parsed.data, 'root')}`;
    if (tab === 'jsonl') return toNdjson(parsed.data);
    if (tab === 'ts') return toTsInterface(parsed.data);
    if (tab === 'flatten') return JSON.stringify(flattenObj(parsed.data), null, indent);
    if (tab === 'unflatten') return JSON.stringify(unflattenObj(parsed.data), null, indent);
    if (tab === 'jsonpath') return JSON.stringify(evalJsonPath(parsed.data, jsonPath), null, indent);
    if (tab === 'csv') {
      const arr = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
      const headers = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : [])))];
      return toCsv(headers, arr.map((o) => headers.map((h) => (typeof o?.[h] === 'object' ? JSON.stringify(o[h]) : o?.[h] ?? ''))));
    }
    if (tab === 'schema') {
      return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...buildJsonSchemaNode(parsed.data) }, null, 2);
    }
    const value = sortKeys ? sortObj(parsed.data) : parsed.data;
    return JSON.stringify(value, null, rawMode === 'minify' ? 0 : indent);
  }, [parsed, tab, indent, rawMode, jsonPath, sortKeys]);

  const jsonDiff = useMemo(() => {
    if (tab !== 'diff') return null;
    const a = parseJsonOrNdjson(input);
    const b = parseJsonOrNdjson(inputB);
    if (!a.ok) return { ok: false, error: `JSON A: ${a.error}` };
    if (!b.ok) return { ok: false, error: `JSON B: ${b.error}` };
    return { ok: true, items: computeJsonDiff(a.data, b.data) };
  }, [tab, input, inputB]);

  const downloadOutput = () => {
    const ext = JSON_TAB_EXT[tab] || 'json';
    const content = parsed.ok ? outputView : input;
    downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), `output.${ext}`);
    onStatus?.(`Downloaded output.${ext}`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-row-actions">
          <input ref={fileRef} type="file" accept=".json,.jsonl,.ndjson,.txt" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) f.text().then((t) => { setInput(t); onFileRecord?.(f); onStatus?.(`Loaded ${f.name}`); });
          }} />
          <button className="jk-btn-secondary" onClick={() => fileRef.current?.click()}><Upload size={14} /> Open JSON / JSONL</button>
          <button className="jk-chip-btn" onClick={() => setInput(SAMPLE_JSON)}>Sample API</button>
          <button className="jk-chip-btn" onClick={() => setInput(SAMPLE_JSON_ARRAY)}>Sample Array</button>
          <button className="jk-chip-btn" onClick={() => setInput(SAMPLE_NDJSON)}>Sample NDJSON</button>
          <button className="jk-chip-btn" onClick={escapeJsonString}>Escape</button>
          <button className="jk-chip-btn" onClick={unescapeJsonString}>Unescape</button>
        </div>
        <div className="jk-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <strong style={{ color: parsed.ok ? 'var(--success)' : 'var(--danger)' }}>
            {parsed.ok ? (parsed.isNdjson ? 'Valid NDJSON' : 'Valid JSON') : 'Invalid JSON'}
          </strong>
          {' · '}
          {formatBytes(stats.bytes)}
          {parsed.ok && ` · ${stats.nodes} nodes · depth ${stats.maxDepth}`}
        </div>
      </div>

      <div className="jk-row-actions">
        {['raw', 'tree', 'table', 'yaml', 'toml', 'env', 'xml', 'csv', 'jsonl', 'ts', 'schema', 'flatten', 'unflatten', 'jsonpath', 'diff'].map((tName) => (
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
        <button className="jk-btn-secondary" onClick={() => { copyText(parsed.ok ? outputView : input); onStatus?.('Copied output'); }}><Copy size={14} /> Copy</button>
        <button className="jk-btn-secondary" onClick={downloadOutput}><Download size={14} /> Download</button>
      </div>

      {tab === 'jsonpath' && (
        <input className="jk-input jk-mono" value={jsonPath} onChange={(e) => setJsonPath(e.target.value)} placeholder="JSONPath e.g. $.metrics.users or $.features[*]" />
      )}

      {tab === 'tree' && parsed.ok && (
        <div className="jk-row-actions">
          <input className="jk-input" style={{ flex: 1 }} value={treeSearch} onChange={(e) => setTreeSearch(e.target.value)} placeholder="Filter keys or values in Tree View... (click any node to copy JSONPath)" />
          <button className="jk-chip-btn" onClick={() => setTreeExpand((s) => ({ open: true, ver: s.ver + 1 }))}>Expand All</button>
          <button className="jk-chip-btn" onClick={() => setTreeExpand((s) => ({ open: false, ver: s.ver + 1 }))}>Collapse All</button>
        </div>
      )}

      {!parsed.ok && <div className="jk-alert-error">{parsed.error}</div>}

      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={15} value={input} onChange={(e) => setInput(e.target.value)} />
        {tab === 'diff' ? (
          <textarea className="jk-textarea jk-mono" rows={15} value={inputB} onChange={(e) => setInputB(e.target.value)} placeholder="Compare JSON B..." />
        ) : tab === 'tree' && parsed.ok ? (
          <div className="jk-ascii-box" style={{ maxHeight: 370 }}>
            <JsonTreeNode
              key={`tree-${treeExpand.ver}`}
              label="root"
              value={parsed.data}
              path="$"
              defaultOpen={treeExpand.open}
              searchTerm={treeSearch.trim().toLowerCase()}
              onCopyPath={(p) => { copyText(p); onStatus?.(`Copied JSONPath: ${p}`); }}
            />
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
          <textarea className="jk-textarea jk-mono" rows={15} readOnly value={outputView} />
        )}
      </div>

      {tab === 'diff' && jsonDiff && (
        jsonDiff.ok ? (
          jsonDiff.items.length === 0 ? (
            <div className="jk-alert-ok">Both JSON documents are structurally identical.</div>
          ) : (
            <div className="jk-diff-box">
              {jsonDiff.items.map((d, idx) => (
                <div key={idx} className={`jk-diff-line is-${d.type === 'add' ? 'add' : d.type === 'del' ? 'del' : 'changed'}`}>
                  {d.type === 'add' && `+ ${d.path}: ${d.to}`}
                  {d.type === 'del' && `- ${d.path}: ${d.from}`}
                  {d.type === 'changed' && `~ ${d.path}: ${d.from}  →  ${d.to}`}
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="jk-alert-error">{jsonDiff.error}</div>
        )
      )}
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

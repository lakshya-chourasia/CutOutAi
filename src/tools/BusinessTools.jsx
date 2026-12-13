import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Trash2, Printer, Save, ArrowUp, ArrowDown, FilePlus } from 'lucide-react';
import { getPref, setPref } from '../utils/storage';

const SAVED_INVOICES_KEY = 'cutoutai_saved_invoices';

export function BizInvoiceTool({ preset }) {
  const [docType, setDocType] = useState(preset || 'Invoice');
  const [look, setLook] = useState('Classic');
  const [accent, setAccent] = useState('#f6dc84');
  const [docNo, setDocNo] = useState('INV-1001');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [terms, setTerms] = useState('Net 14');
  const [fromName, setFromName] = useState('CutOutAI Studio');
  const [fromAddr, setFromAddr] = useState('Bengaluru, India');
  const [toName, setToName] = useState('Acme Corp');
  const [toAddr, setToAddr] = useState('San Francisco, CA');
  const [currency, setCurrency] = useState('$');
  const [taxRate, setTaxRate] = useState(10);
  const [discountPct, setDiscountPct] = useState(0);
  const [shipping, setShipping] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [notes, setNotes] = useState('Thank you for your business.');
  const [items, setItems] = useState([
    { desc: 'Design & Frontend Engineering', qty: 1, price: 1200 },
    { desc: 'AI Integration & QA', qty: 2, price: 350 },
  ]);
  const [savedList, setSavedList] = useState(() => getPref(SAVED_INVOICES_KEY, []));

  useEffect(() => {
    setPref(SAVED_INVOICES_KEY, savedList);
  }, [savedList]);

  const subtotal = useMemo(() => items.reduce((s, it) => s + it.qty * it.price, 0), [items]);
  const discountAmt = (subtotal * discountPct) / 100;
  const taxable = Math.max(0, subtotal - discountAmt);
  const tax = (taxable * taxRate) / 100;
  const total = taxable + tax + shipping;
  const balanceDue = Math.max(0, total - amountPaid);

  const updateItem = (idx, field, val) => {
    setItems(items.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  };

  const moveItem = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const saveCurrent = () => {
    const entry = {
      id: `${docNo}-${Date.now()}`,
      docType, docNo, issueDate, dueDate, terms, look, accent,
      fromName, fromAddr, toName, toAddr, currency, taxRate, discountPct, shipping, amountPaid, notes, items,
    };
    setSavedList((prev) => [entry, ...prev.slice(0, 14)]);
  };

  const loadSaved = (entry) => {
    setDocType(entry.docType); setDocNo(entry.docNo); setIssueDate(entry.issueDate);
    setDueDate(entry.dueDate || ''); setTerms(entry.terms || 'Net 14');
    setLook(entry.look || 'Classic'); setAccent(entry.accent || '#f6dc84');
    setFromName(entry.fromName); setFromAddr(entry.fromAddr || '');
    setToName(entry.toName); setToAddr(entry.toAddr || '');
    setCurrency(entry.currency); setTaxRate(entry.taxRate);
    setDiscountPct(entry.discountPct || 0); setShipping(entry.shipping || 0);
    setAmountPaid(entry.amountPaid || 0); setNotes(entry.notes || '');
    setItems(entry.items || []);
  };

  const newBlank = () => {
    setDocNo(`INV-${Math.floor(1000 + Math.random() * 9000)}`);
    setItems([{ desc: 'Service item', qty: 1, price: 100 }]);
    setAmountPaid(0);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <button className="jk-btn-secondary" onClick={newBlank}><FilePlus size={14} /> New</button>
        <button className="jk-btn-secondary" onClick={saveCurrent}><Save size={14} /> Save ({savedList.length})</button>
        <button className="jk-btn-primary" onClick={() => window.print()}><Printer size={14} /> Print / PDF</button>
      </div>

      <div className="jk-3pane">
        {/* Left: Line Items */}
        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Line items</div>
          {items.map((it, idx) => (
            <div key={idx} className="jk-card-box" style={{ padding: 10 }}>
              <input className="jk-input" value={it.desc} onChange={(e) => updateItem(idx, 'desc', e.target.value)} placeholder="Description" />
              <div className="jk-row-actions" style={{ marginTop: 6 }}>
                <input type="number" className="jk-input" style={{ width: 65 }} value={it.qty} onChange={(e) => updateItem(idx, 'qty', Number(e.target.value))} />
                <input type="number" className="jk-input" style={{ width: 90 }} value={it.price} onChange={(e) => updateItem(idx, 'price', Number(e.target.value))} />
                <button className="jk-icon-btn" onClick={() => moveItem(idx, -1)}><ArrowUp size={12} /></button>
                <button className="jk-icon-btn" onClick={() => moveItem(idx, 1)}><ArrowDown size={12} /></button>
                <button className="jk-icon-btn" onClick={() => setItems(items.filter((_, j) => j !== idx))}><Trash2 size={12} /></button>
              </div>
            </div>
          ))}
          <button className="jk-btn-secondary" onClick={() => setItems([...items, { desc: 'New Item', qty: 1, price: 100 }])}><Plus size={14} /> Add item</button>
          <div className="jk-kv-card"><span>Subtotal</span><strong>{currency}{subtotal.toFixed(2)}</strong></div>
          <div className="jk-kv-card"><span>Total</span><strong>{currency}{total.toFixed(2)}</strong></div>
        </div>

        {/* Center: Live Invoice Preview */}
        <div className="jk-invoice-preview" style={{ borderTop: `6px solid ${accent}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <h2 style={{ fontSize: look === 'Minimal' ? 20 : 26 }}>{docType}</h2>
              <div>#{docNo} · {issueDate}</div>
              {dueDate && <div>Due: {dueDate}</div>}
              <div style={{ fontSize: 12, opacity: 0.7 }}>Terms: {terms}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <strong>{fromName}</strong>
              <div style={{ fontSize: 12, opacity: 0.75 }}>{fromAddr}</div>
              <div style={{ marginTop: 8 }}><strong>Bill To:</strong> {toName}</div>
              <div style={{ fontSize: 12, opacity: 0.75 }}>{toAddr}</div>
            </div>
          </div>
          <table className="jk-table">
            <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}><td>{it.desc}</td><td>{it.qty}</td><td>{currency}{it.price}</td><td>{currency}{(it.qty * it.price).toFixed(2)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ textAlign: 'right', marginTop: 16, fontSize: 13 }}>
            <div>Subtotal: {currency}{subtotal.toFixed(2)}</div>
            {discountPct > 0 && <div>Discount ({discountPct}%): -{currency}{discountAmt.toFixed(2)}</div>}
            <div>Tax ({taxRate}%): {currency}{tax.toFixed(2)}</div>
            {shipping > 0 && <div>Shipping: {currency}{shipping.toFixed(2)}</div>}
            <h3 style={{ marginTop: 6 }}>Total: {currency}{total.toFixed(2)}</h3>
            {amountPaid > 0 && <div>Paid: -{currency}{amountPaid.toFixed(2)} · <strong>Balance Due: {currency}{balanceDue.toFixed(2)}</strong></div>}
          </div>
          {notes && <div style={{ marginTop: 18, paddingTop: 10, borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#475569' }}>{notes}</div>}
        </div>

        {/* Right: Invoice Pro Inspector */}
        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Invoice Pro</div>
          <div className="jk-control-group">
            <label>Look &amp; Accent</label>
            <div className="jk-row-actions">
              <select className="jk-select" style={{ flex: 1 }} value={look} onChange={(e) => setLook(e.target.value)}>
                {['Classic', 'Modern', 'Minimal'].map((l) => <option key={l}>{l}</option>)}
              </select>
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} />
            </div>
          </div>
          <div className="jk-control-group">
            <label>Type &amp; Number</label>
            <div className="jk-row-actions">
              <select className="jk-select" style={{ flex: 1 }} value={docType} onChange={(e) => setDocType(e.target.value)}>
                {['Invoice', 'Receipt', 'Quote', 'Purchase Order', 'Proforma', 'Packing Slip'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <input className="jk-input" style={{ width: 100 }} value={docNo} onChange={(e) => setDocNo(e.target.value)} />
            </div>
          </div>
          <div className="jk-control-group"><label>Date / Due / Currency</label>
            <div className="jk-row-actions">
              <input type="date" className="jk-input" style={{ flex: 1 }} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
              <select className="jk-select" style={{ width: 65 }} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {['$', '₹', '€', '£', '¥'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="jk-control-group"><label>From</label><input className="jk-input" value={fromName} onChange={(e) => setFromName(e.target.value)} /></div>
          <div className="jk-control-group"><label>Bill To</label><input className="jk-input" value={toName} onChange={(e) => setToName(e.target.value)} /></div>
          <div className="jk-controls-row">
            <div className="jk-control-group"><label>Tax %</label><input type="number" className="jk-input" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Discount %</label><input type="number" className="jk-input" value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value))} /></div>
          </div>
          <div className="jk-controls-row">
            <div className="jk-control-group"><label>Shipping</label><input type="number" className="jk-input" value={shipping} onChange={(e) => setShipping(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Paid</label><input type="number" className="jk-input" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} /></div>
          </div>
          <div className="jk-control-group"><label>Notes</label><textarea className="jk-textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {savedList.length > 0 && (
            <div className="jk-control-group">
              <label>Saved invoices ({savedList.length})</label>
              <div className="jk-mini-list">
                {savedList.slice(0, 4).map((s) => (
                  <button key={s.id} className="jk-mini-row" onClick={() => loadSaved(s)}>
                    <span>#{s.docNo} · {s.toName}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function BizCalcTool() {
  const [cost, setCost] = useState(60);
  const [revenue, setRevenue] = useState(100);
  const [hourly, setHourly] = useState(50);
  const [clicks, setClicks] = useState(250);
  const [impressions, setImpressions] = useState(10000);
  const [adSpend, setAdSpend] = useState(500);

  const profit = revenue - cost;
  const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
  const markup = cost > 0 ? (profit / cost) * 100 : 0;
  const annual = hourly * 40 * 52;
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpm = impressions > 0 ? (adSpend / impressions) * 1000 : 0;
  const cpc = clicks > 0 ? adSpend / clicks : 0;

  return (
    <div className="jk-panel-stack">
      <h3>Margin, Markup &amp; Salary</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Cost</label><input type="number" className="jk-input" value={cost} onChange={(e) => setCost(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Revenue</label><input type="number" className="jk-input" value={revenue} onChange={(e) => setRevenue(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Hourly Rate</label><input type="number" className="jk-input" value={hourly} onChange={(e) => setHourly(Number(e.target.value))} /></div>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Profit</span><strong>{profit.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>Profit Margin</span><strong>{margin.toFixed(1)}%</strong></div>
        <div className="jk-kv-card"><span>Markup</span><strong>{markup.toFixed(1)}%</strong></div>
        <div className="jk-kv-card"><span>Annual Salary (40h/wk)</span><strong>{annual.toLocaleString()}</strong></div>
      </div>
      <hr className="jk-divider" />
      <h3>Marketing (CTR / CPM / CPC)</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Impressions</label><input type="number" className="jk-input" value={impressions} onChange={(e) => setImpressions(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Clicks</label><input type="number" className="jk-input" value={clicks} onChange={(e) => setClicks(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Ad Spend</label><input type="number" className="jk-input" value={adSpend} onChange={(e) => setAdSpend(Number(e.target.value))} /></div>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>CTR</span><strong>{ctr.toFixed(2)}%</strong></div>
        <div className="jk-kv-card"><span>CPM</span><strong>{cpm.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>CPC</span><strong>{cpc.toFixed(2)}</strong></div>
      </div>
    </div>
  );
}

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { PDFDocument, StandardFonts, rgb, PageSizes } from 'pdf-lib';
import { Plus, Trash2, Printer, Save, ArrowUp, ArrowDown, FilePlus, Download, Upload, FileJson } from 'lucide-react';
import { getPref, setPref, downloadBlob, emitToast } from '../utils/storage';

const SAVED_INVOICES_KEY = 'cutoutai_saved_invoices';

function hexToRgb01(hex) {
  const clean = (hex || '#3554f5').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16) || 0;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// Sanitize currency/unicode characters for WinAnsi Helvetica encoding in pdf-lib
function pdfSafeText(str) {
  return String(str || '')
    .replace(/₹/g, 'INR ')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/¥/g, 'JPY ')
    .replace(/[^\x20-\x7E]/g, '');
}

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
  const [logoDataUrl, setLogoDataUrl] = useState(null);
  const [items, setItems] = useState([
    { desc: 'Design & Frontend Engineering', qty: 1, price: 1200 },
    { desc: 'AI Integration & QA', qty: 2, price: 350 },
  ]);
  const [savedList, setSavedList] = useState(() => getPref(SAVED_INVOICES_KEY, []));
  const logoRef = useRef(null);
  const importRef = useRef(null);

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

  const currentSnapshot = () => ({
    docType, docNo, issueDate, dueDate, terms, look, accent,
    fromName, fromAddr, toName, toAddr, currency, taxRate, discountPct, shipping, amountPaid, notes, items,
  });

  const saveCurrent = () => {
    const entry = { id: `${docNo}-${Date.now()}`, ...currentSnapshot() };
    setSavedList((prev) => [entry, ...prev.slice(0, 14)]);
    emitToast(`Saved ${docNo} locally`, 'success');
  };

  const loadSaved = (entry) => {
    setDocType(entry.docType || 'Invoice'); setDocNo(entry.docNo || 'INV-1001');
    setIssueDate(entry.issueDate || new Date().toISOString().slice(0, 10));
    setDueDate(entry.dueDate || ''); setTerms(entry.terms || 'Net 14');
    setLook(entry.look || 'Classic'); setAccent(entry.accent || '#f6dc84');
    setFromName(entry.fromName || ''); setFromAddr(entry.fromAddr || '');
    setToName(entry.toName || ''); setToAddr(entry.toAddr || '');
    setCurrency(entry.currency || '$'); setTaxRate(Number(entry.taxRate) || 0);
    setDiscountPct(Number(entry.discountPct) || 0); setShipping(Number(entry.shipping) || 0);
    setAmountPaid(Number(entry.amountPaid) || 0); setNotes(entry.notes || '');
    setItems(Array.isArray(entry.items) ? entry.items : []);
  };

  const newBlank = () => {
    setDocNo(`INV-${Math.floor(1000 + Math.random() * 9000)}`);
    setItems([{ desc: 'Service item', qty: 1, price: 100 }]);
    setAmountPaid(0);
  };

  const handleLogoUpload = (f) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setLogoDataUrl(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  const exportJsonBackup = () => {
    downloadBlob(new Blob([JSON.stringify(currentSnapshot(), null, 2)], { type: 'application/json' }), `${docNo || 'invoice'}.json`);
  };

  const importJsonBackup = async (f) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      loadSaved(parsed);
      emitToast(`Loaded ${f.name}`, 'success');
    } catch {
      emitToast('Invalid invoice JSON file', 'error');
    }
  };

  // Direct crisp Vector PDF export via pdf-lib (zero browser print headers, zero watermarks)
  const downloadVectorPdf = async () => {
    const doc = await PDFDocument.create();
    doc.setTitle(`${docType} ${docNo}`);
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const accentRgb = hexToRgb01(accent);
    const ink = rgb(0.11, 0.11, 0.1);
    const muted = rgb(0.42, 0.42, 0.44);
    const lineCol = rgb(0.88, 0.87, 0.84);
    const cur = pdfSafeText(currency);

    // Top accent bar (Modern fills header banner, Classic draws crisp top strip, Minimal draws subtle rule)
    if (look === 'Modern') {
      page.drawRectangle({ x: 0, y: height - 92, width, height: 92, color: accentRgb });
    } else if (look === 'Classic') {
      page.drawRectangle({ x: 0, y: height - 12, width, height: 12, color: accentRgb });
    } else {
      page.drawLine({ start: { x: 48, y: height - 90 }, end: { x: width - 48, y: height - 90 }, thickness: 1, color: lineCol });
    }

    let leftX = 48;
    if (logoDataUrl) {
      try {
        const res = await fetch(logoDataUrl);
        const bytes = await res.arrayBuffer();
        const embeddedLogo = logoDataUrl.startsWith('data:image/png')
          ? await doc.embedPng(bytes)
          : await doc.embedJpg(bytes);
        const scale = Math.min(48 / embeddedLogo.height, 120 / embeddedLogo.width);
        const lw = embeddedLogo.width * scale;
        const lh = embeddedLogo.height * scale;
        page.drawImage(embeddedLogo, { x: 48, y: height - 26 - lh, width: lw, height: lh });
        leftX = 48 + lw + 14;
      } catch {
        // skip unsupported logo format
      }
    }

    page.drawText(pdfSafeText(docType.toUpperCase()), { x: leftX, y: height - 56, size: look === 'Minimal' ? 20 : 24, font: fontBold, color: ink });
    page.drawText(pdfSafeText(`#${docNo}   |   Issued: ${issueDate}${dueDate ? `   |   Due: ${dueDate}` : ''}`), {
      x: leftX, y: height - 74, size: 10, font: fontReg, color: muted,
    });

    // From / Bill To columns
    let y = height - 126;
    page.drawText('FROM', { x: 48, y, size: 8, font: fontBold, color: muted });
    page.drawText('BILL TO', { x: width / 2 + 12, y, size: 8, font: fontBold, color: muted });
    y -= 16;
    page.drawText(pdfSafeText(fromName), { x: 48, y, size: 12, font: fontBold, color: ink });
    page.drawText(pdfSafeText(toName), { x: width / 2 + 12, y, size: 12, font: fontBold, color: ink });
    y -= 14;
    page.drawText(pdfSafeText(fromAddr), { x: 48, y, size: 10, font: fontReg, color: muted });
    page.drawText(pdfSafeText(toAddr), { x: width / 2 + 12, y, size: 10, font: fontReg, color: muted });
    if (terms) {
      y -= 14;
      page.drawText(pdfSafeText(`Terms: ${terms}`), { x: 48, y, size: 9, font: fontReg, color: muted });
    }

    // Table Header
    y -= 34;
    page.drawRectangle({ x: 48, y: y - 6, width: width - 96, height: 22, color: rgb(0.96, 0.95, 0.93) });
    page.drawText('DESCRIPTION', { x: 56, y: y + 1, size: 9, font: fontBold, color: muted });
    page.drawText('QTY', { x: width - 220, y: y + 1, size: 9, font: fontBold, color: muted });
    page.drawText('RATE', { x: width - 170, y: y + 1, size: 9, font: fontBold, color: muted });
    page.drawText('AMOUNT', { x: width - 108, y: y + 1, size: 9, font: fontBold, color: muted });

    y -= 24;
    for (const it of items) {
      if (y < 140) break;
      const amt = (Number(it.qty) || 0) * (Number(it.price) || 0);
      page.drawText(pdfSafeText(it.desc).slice(0, 52), { x: 56, y, size: 10.5, font: fontReg, color: ink });
      page.drawText(String(it.qty), { x: width - 220, y, size: 10.5, font: fontReg, color: ink });
      page.drawText(`${cur}${Number(it.price).toFixed(2)}`, { x: width - 170, y, size: 10.5, font: fontReg, color: ink });
      page.drawText(`${cur}${amt.toFixed(2)}`, { x: width - 108, y, size: 10.5, font: fontBold, color: ink });
      page.drawLine({ start: { x: 48, y: y - 7 }, end: { x: width - 48, y: y - 7 }, thickness: 0.6, color: lineCol });
      y -= 22;
    }

    // Totals block
    y -= 14;
    const drawTotalLine = (label, val, bold = false) => {
      page.drawText(label, { x: width - 230, y, size: bold ? 12 : 10, font: bold ? fontBold : fontReg, color: bold ? ink : muted });
      page.drawText(val, { x: width - 115, y, size: bold ? 12 : 10, font: bold ? fontBold : fontReg, color: ink });
      y -= bold ? 20 : 16;
    };

    drawTotalLine('Subtotal', `${cur}${subtotal.toFixed(2)}`);
    if (discountPct > 0) drawTotalLine(`Discount (${discountPct}%)`, `-${cur}${discountAmt.toFixed(2)}`);
    if (taxRate > 0) drawTotalLine(`Tax (${taxRate}%)`, `${cur}${tax.toFixed(2)}`);
    if (shipping > 0) drawTotalLine('Shipping', `${cur}${shipping.toFixed(2)}`);
    y -= 4;
    drawTotalLine('Total', `${cur}${total.toFixed(2)}`, true);
    if (amountPaid > 0) {
      drawTotalLine('Amount Paid', `-${cur}${amountPaid.toFixed(2)}`);
      drawTotalLine('Balance Due', `${cur}${balanceDue.toFixed(2)}`, true);
    }

    if (notes) {
      page.drawLine({ start: { x: 48, y: 92 }, end: { x: width - 48, y: 92 }, thickness: 0.7, color: lineCol });
      page.drawText('NOTES', { x: 48, y: 76, size: 8, font: fontBold, color: muted });
      page.drawText(pdfSafeText(notes).slice(0, 110), { x: 48, y: 60, size: 9.5, font: fontReg, color: muted });
    }

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${docType.toLowerCase().replace(/\s+/g, '-')}-${docNo}.pdf`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <button className="jk-btn-secondary" onClick={newBlank}><FilePlus size={14} /> New</button>
        <button className="jk-btn-secondary" onClick={saveCurrent}><Save size={14} /> Save ({savedList.length})</button>
        <input ref={logoRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => handleLogoUpload(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => logoRef.current?.click()}><Upload size={14} /> {logoDataUrl ? 'Change Logo' : 'Add Logo'}</button>
        <button className="jk-btn-secondary" onClick={exportJsonBackup}><FileJson size={14} /> Export JSON</button>
        <input ref={importRef} type="file" accept=".json" hidden onChange={(e) => importJsonBackup(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => importRef.current?.click()}>Import JSON</button>
        <button className="jk-btn-primary" onClick={downloadVectorPdf}><Download size={14} /> Download Vector PDF</button>
        <button className="jk-btn-secondary" onClick={() => window.print()}><Printer size={14} /> Print</button>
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
        <div className="jk-invoice-preview" style={{ borderTop: look === 'Modern' ? `18px solid ${accent}` : look === 'Classic' ? `6px solid ${accent}` : '1px solid var(--edge)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18, gap: 12 }}>
            <div>
              {logoDataUrl && <img src={logoDataUrl} alt="Logo" style={{ maxHeight: 42, maxWidth: 130, marginBottom: 8, objectFit: 'contain' }} />}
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
                <tr key={i}><td>{it.desc}</td><td className="jk-tabular">{it.qty}</td><td className="jk-tabular">{currency}{it.price}</td><td className="jk-tabular">{currency}{(it.qty * it.price).toFixed(2)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ textAlign: 'right', marginTop: 16, fontSize: 13 }} className="jk-tabular">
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
          <div className="jk-control-group"><label>From Address</label><input className="jk-input" value={fromAddr} onChange={(e) => setFromAddr(e.target.value)} /></div>
          <div className="jk-control-group"><label>Bill To</label><input className="jk-input" value={toName} onChange={(e) => setToName(e.target.value)} /></div>
          <div className="jk-control-group"><label>Bill To Address</label><input className="jk-input" value={toAddr} onChange={(e) => setToAddr(e.target.value)} /></div>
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
  const [fixedCost, setFixedCost] = useState(2400);
  const [hourly, setHourly] = useState(50);
  const [clicks, setClicks] = useState(250);
  const [impressions, setImpressions] = useState(10000);
  const [adSpend, setAdSpend] = useState(500);
  const [adRevenue, setAdRevenue] = useState(2200);

  const profit = revenue - cost;
  const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
  const markup = cost > 0 ? (profit / cost) * 100 : 0;
  const breakEvenUnits = profit > 0 ? Math.ceil(fixedCost / profit) : 0;
  const annual = hourly * 40 * 52;
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpm = impressions > 0 ? (adSpend / impressions) * 1000 : 0;
  const cpc = clicks > 0 ? adSpend / clicks : 0;
  const roas = adSpend > 0 ? adRevenue / adSpend : 0;

  return (
    <div className="jk-panel-stack">
      <h3>Margin, Markup, Break-Even &amp; Salary</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Unit Cost</label><input type="number" className="jk-input" value={cost} onChange={(e) => setCost(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Unit Price</label><input type="number" className="jk-input" value={revenue} onChange={(e) => setRevenue(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Fixed Overhead</label><input type="number" className="jk-input" value={fixedCost} onChange={(e) => setFixedCost(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Hourly Rate</label><input type="number" className="jk-input" value={hourly} onChange={(e) => setHourly(Number(e.target.value))} /></div>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Unit Profit</span><strong>{profit.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>Profit Margin</span><strong>{margin.toFixed(1)}%</strong></div>
        <div className="jk-kv-card"><span>Markup</span><strong>{markup.toFixed(1)}%</strong></div>
        <div className="jk-kv-card"><span>Break-Even Units</span><strong>{breakEvenUnits > 0 ? breakEvenUnits.toLocaleString() : '—'}</strong></div>
        <div className="jk-kv-card"><span>Annual Salary (40h/wk)</span><strong>{annual.toLocaleString()}</strong></div>
      </div>
      <hr className="jk-divider" />
      <h3>Marketing (CTR / CPM / CPC / ROAS)</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Impressions</label><input type="number" className="jk-input" value={impressions} onChange={(e) => setImpressions(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Clicks</label><input type="number" className="jk-input" value={clicks} onChange={(e) => setClicks(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Ad Spend</label><input type="number" className="jk-input" value={adSpend} onChange={(e) => setAdSpend(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Ad Revenue</label><input type="number" className="jk-input" value={adRevenue} onChange={(e) => setAdRevenue(Number(e.target.value))} /></div>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>CTR</span><strong>{ctr.toFixed(2)}%</strong></div>
        <div className="jk-kv-card"><span>CPM</span><strong>{cpm.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>CPC</span><strong>{cpc.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>ROAS</span><strong>{roas.toFixed(2)}×</strong></div>
      </div>
    </div>
  );
}

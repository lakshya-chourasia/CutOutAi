// Client-side sample file generators (Image, Screenshot, PDF, Audio) so users can test every file tool in 1 click
import { PDFDocument, StandardFonts, rgb, PageSizes } from 'pdf-lib';

export async function generateSamplePhotoFile(name = 'sample-landscape.png') {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 640;
  const ctx = c.getContext('2d');

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(0.55, '#6366f1');
  sky.addColorStop(1, '#f59e0b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, c.width, c.height);

  // Sun
  ctx.beginPath();
  ctx.arc(720, 180, 68, 0, Math.PI * 2);
  ctx.fillStyle = '#fde68a';
  ctx.fill();

  // Mountains
  ctx.fillStyle = '#312e81';
  ctx.beginPath();
  ctx.moveTo(0, 440);
  ctx.lineTo(220, 240);
  ctx.lineTo(440, 410);
  ctx.lineTo(680, 210);
  ctx.lineTo(960, 430);
  ctx.lineTo(960, 640);
  ctx.lineTo(0, 640);
  ctx.closePath();
  ctx.fill();

  // Foreground lake reflection
  const lake = ctx.createLinearGradient(0, 430, 0, 640);
  lake.addColorStop(0, '#0f172a');
  lake.addColorStop(1, '#065f46');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 430, c.width, 210);

  // Crisp badge
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '700 28px sans-serif';
  ctx.fillText('CutOutAI Sample Photo', 36, 56);

  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return new File([blob], name, { type: 'image/png' });
}

export async function generateSampleLogoFile(name = 'sample-signature.png') {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(80, 200);
  ctx.bezierCurveTo(160, 80, 220, 260, 310, 150);
  ctx.bezierCurveTo(370, 90, 420, 240, 560, 160);
  ctx.stroke();
  ctx.fillStyle = '#3554f5';
  ctx.font = '700 24px sans-serif';
  ctx.fillText('CUTOUT AI SIGNATURE', 165, 270);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return new File([blob], name, { type: 'image/png' });
}

export async function generateSamplePdfFile(name = 'sample-document.pdf') {
  const doc = await PDFDocument.create();
  doc.setTitle('CutOutAI Sample PDF');
  doc.setAuthor('CutOutAI Studio');
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= 3; i++) {
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    page.drawRectangle({ x: 40, y: height - 110, width: width - 80, height: 64, color: rgb(0.96, 0.86, 0.52) });
    page.drawText(`CutOutAI Sample PDF — Page ${i}`, { x: 56, y: height - 84, size: 20, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('This multi-page sample PDF was generated 100% locally in your browser.', { x: 56, y: height - 150, size: 13, font: fontReg, color: rgb(0.2, 0.2, 0.25) });
    page.drawText('Use Merge, Split, Rotate, Watermark, Redact, Sign, PDF-to-Images, or PDF-to-Text.', { x: 56, y: height - 174, size: 12, font: fontReg, color: rgb(0.35, 0.35, 0.4) });
  }
  const bytes = await doc.save();
  return new File([bytes], name, { type: 'application/pdf' });
}

export function generateSampleAudioFile(name = 'sample-chord.wav') {
  const sr = 22050;
  const dur = 2.5;
  const len = Math.floor(sr * dur);
  const buf = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buf);
  const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len * 2, true);

  let off = 44;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const env = Math.min(1, t * 8) * Math.min(1, (dur - t) * 4);
    const sample = env * 0.28 * (Math.sin(2 * Math.PI * 261.63 * t) + Math.sin(2 * Math.PI * 329.63 * t) + Math.sin(2 * Math.PI * 392.0 * t));
    view.setInt16(off, Math.max(-1, Math.min(1, sample)) * 0x7fff, true);
    off += 2;
  }
  return new File([buf], name, { type: 'audio/wav' });
}

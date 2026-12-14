import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import { Upload, Download, Play, Square, Camera, Video, Mic, Monitor, Sparkles, Volume2, X } from 'lucide-react';
import { downloadBlob, formatBytes } from '../utils/storage';
import { encodeAnimatedGif } from '../utils/gifEncoder';
import { generateSampleAudioFile } from '../utils/sampleGenerators';

function encodeWav(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const len = audioBuffer.length * numCh * 2;
  const buf = new ArrayBuffer(44 + len);
  const view = new DataView(buf);
  const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, audioBuffer.sampleRate, true);
  view.setUint32(28, audioBuffer.sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len, true);
  let off = 44;
  for (let i = 0; i < audioBuffer.length; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const sample = Math.max(-1, Math.min(1, audioBuffer.getChannelData(ch)[i]));
      view.setInt16(off, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// ─── 1. Audio Studio (Waveform, Trim, Gain, Fade, Normalize, Mono, Reverse, Join) ──
async function decodeAudioFileData(file) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  return {
    decoded,
    meta: {
      name: file.name,
      size: formatBytes(file.size),
      channels: decoded.numberOfChannels,
      sampleRate: `${decoded.sampleRate} Hz`,
      duration: `${decoded.duration.toFixed(2)} s`,
    },
  };
}

export function MediaAudioTool({ toolId, initialFile, onStatus }) {
  const hasInitAudio = Boolean(initialFile?.type?.startsWith('audio/'));
  const [audioUrl, setAudioUrl] = useState(() => (hasInitAudio ? URL.createObjectURL(initialFile) : null));
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [gainDb, setGainDb] = useState(0);
  const [fadeIn, setFadeIn] = useState(toolId === 'audio-fade-in-out' ? 0.5 : 0);
  const [fadeOut, setFadeOut] = useState(toolId === 'audio-fade-in-out' ? 0.5 : 0);
  const [speed, setSpeed] = useState(1);
  const [mono, setMono] = useState(toolId === 'stereo-mono');
  const [normalize, setNormalize] = useState(toolId === 'normalize-audio');
  const [reverse, setReverse] = useState(toolId === 'reverse-audio');
  const [audioBuf, setAudioBuf] = useState(null);
  const [meta, setMeta] = useState(null);
  const waveCanvasRef = useRef(null);
  const inputRef = useRef(null);
  const joinRef = useRef(null);

  const loadAudio = async (file) => {
    if (!file) return;
    setAudioUrl(URL.createObjectURL(file));
    const { decoded, meta: m } = await decodeAudioFileData(file);
    setAudioBuf(decoded);
    setDuration(decoded.duration);
    setStartSec(0);
    setEndSec(Number(decoded.duration.toFixed(2)));
    setMeta(m);
    onStatus?.(`Loaded ${file.name} (${decoded.duration.toFixed(2)}s, ${decoded.sampleRate} Hz)`);
  };

  useEffect(() => {
    if (!hasInitAudio) return;
    let cancelled = false;
    decodeAudioFileData(initialFile).then(({ decoded, meta: m }) => {
      if (cancelled) return;
      setAudioBuf(decoded);
      setDuration(decoded.duration);
      setStartSec(0);
      setEndSec(Number(decoded.duration.toFixed(2)));
      setMeta(m);
      onStatus?.(`Loaded ${initialFile.name} (${decoded.duration.toFixed(2)}s, ${decoded.sampleRate} Hz)`);
    });
    return () => { cancelled = true; };
  }, [hasInitAudio, initialFile, onStatus]);

  useEffect(() => {
    if (!audioBuf || !waveCanvasRef.current) return;
    const c = waveCanvasRef.current;
    const ctx = c.getContext('2d');
    c.width = 760; c.height = 120;
    ctx.clearRect(0, 0, c.width, c.height);
    const ch = audioBuf.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / c.width));
    ctx.fillStyle = '#3554f5';
    for (let x = 0; x < c.width; x++) {
      let min = 1, max = -1;
      for (let j = 0; j < step; j++) {
        const v = ch[x * step + j] || 0;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const y = ((1 + min) * c.height) / 2;
      const h = Math.max(1, ((max - min) * c.height) / 2);
      ctx.fillRect(x, y, 1, h);
    }
    // Highlight trimmed region
    if (duration > 0) {
      const sx = (startSec / duration) * c.width;
      const ex = (endSec / duration) * c.width;
      ctx.fillStyle = 'rgba(246, 220, 132, 0.28)';
      ctx.fillRect(sx, 0, Math.max(2, ex - sx), c.height);
    }
  }, [audioBuf, startSec, endSec, duration]);

  const exportWav = () => {
    if (!audioBuf) return;
    const sr = audioBuf.sampleRate;
    const sIdx = Math.max(0, Math.floor(startSec * sr));
    const eIdx = Math.min(audioBuf.length, Math.floor(endSec * sr));
    const srcLen = Math.max(1, eIdx - sIdx);
    const outLen = Math.max(1, Math.floor(srcLen / speed));
    const outCh = mono ? 1 : audioBuf.numberOfChannels;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const out = ctx.createBuffer(outCh, outLen, sr);
    const gainLin = Math.pow(10, gainDb / 20);
    const fadeInSamples = Math.floor(fadeIn * sr);
    const fadeOutSamples = Math.floor(fadeOut * sr);

    let peak = 0.0001;
    for (let ch = 0; ch < outCh; ch++) {
      const dst = out.getChannelData(ch);
      for (let i = 0; i < outLen; i++) {
        const srcPos = sIdx + Math.min(srcLen - 1, Math.floor(i * speed));
        let val = 0;
        if (mono && audioBuf.numberOfChannels > 1) {
          for (let k = 0; k < audioBuf.numberOfChannels; k++) val += audioBuf.getChannelData(k)[srcPos];
          val /= audioBuf.numberOfChannels;
        } else {
          val = audioBuf.getChannelData(ch)[srcPos];
        }
        val *= gainLin;
        if (fadeInSamples > 0 && i < fadeInSamples) val *= i / fadeInSamples;
        if (fadeOutSamples > 0 && i > outLen - fadeOutSamples) val *= (outLen - i) / fadeOutSamples;
        dst[i] = val;
        if (Math.abs(val) > peak) peak = Math.abs(val);
      }
      if (reverse) dst.reverse();
    }
    if (normalize && peak > 0) {
      const normFactor = 0.98 / peak;
      for (let ch = 0; ch < outCh; ch++) {
        const dst = out.getChannelData(ch);
        for (let i = 0; i < outLen; i++) dst[i] *= normFactor;
      }
    }
    downloadBlob(encodeWav(out), 'edited-audio.wav');
  };

  const joinMultiple = async (fileList) => {
    const arr = Array.from(fileList || []);
    if (arr.length < 2) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const bufs = await Promise.all(arr.map(async (f) => ctx.decodeAudioData(await f.arrayBuffer())));
    const sr = bufs[0].sampleRate;
    const ch = Math.max(...bufs.map((b) => b.numberOfChannels));
    const totalLen = bufs.reduce((s, b) => s + b.length, 0);
    const out = ctx.createBuffer(ch, totalLen, sr);
    let offset = 0;
    for (const b of bufs) {
      for (let c = 0; c < ch; c++) {
        const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        out.getChannelData(c).set(src, offset);
      }
      offset += b.length;
    }
    downloadBlob(encodeWav(out), 'joined-audio.wav');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="audio/*" hidden onChange={(e) => loadAudio(e.target.files[0])} />
        <input ref={joinRef} type="file" accept="audio/*" multiple hidden onChange={(e) => joinMultiple(e.target.files)} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Open Audio File</button>
        <button className="jk-btn-secondary" onClick={async () => loadAudio(generateSampleAudioFile())}>Try Sample Audio</button>
        <button className="jk-btn-secondary" onClick={() => joinRef.current?.click()}><Upload size={14} /> Join 2+ Audio Files → WAV</button>
      </div>

      {meta && (
        <div className="jk-kv-grid">
          {Object.entries(meta).map(([k, v]) => <div key={k} className="jk-kv-card"><span>{k}</span><strong>{v}</strong></div>)}
        </div>
      )}

      {audioUrl && (
        <>
          <canvas ref={waveCanvasRef} style={{ width: '100%', height: 110, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--edge)' }} />
          <audio controls src={audioUrl} style={{ width: '100%' }} />
          <div className="jk-controls-row">
            <div className="jk-control-group"><label>Start (s)</label><input type="number" step="0.1" className="jk-input" value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>End (s)</label><input type="number" step="0.1" className="jk-input" value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Volume: {gainDb} dB</label><input type="range" min={-24} max={12} value={gainDb} onChange={(e) => setGainDb(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Speed: {speed}x</label><input type="range" min={0.5} max={2} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Fade In: {fadeIn}s</label><input type="range" min={0} max={5} step={0.5} value={fadeIn} onChange={(e) => setFadeIn(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Fade Out: {fadeOut}s</label><input type="range" min={0} max={5} step={0.5} value={fadeOut} onChange={(e) => setFadeOut(Number(e.target.value))} /></div>
          </div>
          <div className="jk-row-actions">
            <label className="jk-inline-label"><input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} /> Mix to Mono</label>
            <label className="jk-inline-label"><input type="checkbox" checked={normalize} onChange={(e) => setNormalize(e.target.checked)} /> Normalize Peak</label>
            <label className="jk-inline-label"><input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> Reverse</label>
          </div>
          <button className="jk-btn-success" style={{ width: 'fit-content' }} onClick={exportWav}><Download size={14} /> Export Processed WAV</button>
        </>
      )}
    </div>
  );
}

// ─── 2. Sound Lab (Tone, Noise, Binaural, DTMF, Metronome + WAV Export) ───────
const DTMF_FREQS = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
};

function buildNoiseBuffer(ctx, noiseType) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (noiseType === 'brown') {
      lastOut = (lastOut + 0.02 * w) / 1.02;
      d[i] = lastOut * 3.5;
    } else if (noiseType === 'pink') {
      lastOut = 0.9 * lastOut + 0.1 * w;
      d[i] = lastOut * 2;
    } else {
      d[i] = w;
    }
  }
  return buf;
}

export function MediaToneTool({ preset }) {
  const [tab, setTab] = useState(['tone', 'binaural', 'noise', 'sweep', 'dtmf', 'metronome'].includes(preset) ? preset : 'tone');
  const [freq, setFreq] = useState(440);
  const [sweepEnd, setSweepEnd] = useState(1200);
  const [binauralBeat, setBinauralBeat] = useState(10);
  const [wave, setWave] = useState('sine');
  const [playing, setPlaying] = useState(false);
  const [noiseType, setNoiseType] = useState('white');
  const [noiseOn, setNoiseOn] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [metroOn, setMetroOn] = useState(false);
  const oscRef = useRef(null);
  const noiseRef = useRef(null);
  const ctxRef = useRef(null);

  const getCtx = () => {
    ctxRef.current = ctxRef.current || new (window.AudioContext || window.webkitAudioContext)();
    return ctxRef.current;
  };

  const toggleTone = () => {
    if (playing) {
      oscRef.current?.forEach((o) => o.stop());
      setPlaying(false);
      return;
    }
    const ctx = getCtx();
    if (tab === 'binaural') {
      const merger = ctx.createChannelMerger(2);
      const oL = ctx.createOscillator(), oR = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0.2;
      oL.frequency.value = freq;
      oR.frequency.value = freq + binauralBeat;
      oL.connect(merger, 0, 0);
      oR.connect(merger, 0, 1);
      merger.connect(g).connect(ctx.destination);
      oL.start(); oR.start();
      oscRef.current = [oL, oR];
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.2;
      osc.type = wave; osc.frequency.value = freq;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      oscRef.current = [osc];
    }
    setPlaying(true);
  };

  const saveToneWav = () => {
    const sr = 44100, dur = 3, len = sr * dur;
    const ctx = getCtx();
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      d[i] = 0.5 * Math.sin(2 * Math.PI * freq * t);
    }
    downloadBlob(encodeWav(buf), `tone-${freq}hz.wav`);
  };

  const toggleNoise = () => {
    if (noiseOn) {
      noiseRef.current?.stop();
      setNoiseOn(false);
      return;
    }
    const ctx = getCtx();
    const buf = buildNoiseBuffer(ctx, noiseType);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); g.gain.value = 0.12;
    src.connect(g).connect(ctx.destination);
    src.start();
    noiseRef.current = src;
    setNoiseOn(true);
  };

  const playDtmf = (key) => {
    const [f1, f2] = DTMF_FREQS[key];
    const ctx = getCtx();
    const g = ctx.createGain(); g.gain.value = 0.15;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.frequency.value = f1; o2.frequency.value = f2;
    o1.connect(g); o2.connect(g); g.connect(ctx.destination);
    o1.start(); o2.start();
    o1.stop(ctx.currentTime + 0.18); o2.stop(ctx.currentTime + 0.18);
  };

  useEffect(() => {
    if (!metroOn) return;
    const ctx = getCtx();
    const iv = setInterval(() => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.3, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.07);
    }, (60 / bpm) * 1000);
    return () => clearInterval(iv);
  }, [metroOn, bpm]);

  const playSweep = () => {
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0.2;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, sweepEnd), ctx.currentTime + 2.5);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 2.6);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        {['tone', 'binaural', 'noise', 'sweep', 'dtmf', 'metronome'].map((tName) => (
          <button key={tName} className={`jk-chip-btn ${tab === tName ? 'is-active' : ''}`} onClick={() => setTab(tName)}>{tName.toUpperCase()}</button>
        ))}
      </div>

      {(tab === 'tone' || tab === 'binaural') && (
        <div className="jk-panel-stack">
          <div className="jk-row-actions">
            {['sine', 'square', 'sawtooth', 'triangle'].map((w) => (
              <button key={w} className={`jk-chip-btn ${wave === w ? 'is-active' : ''}`} onClick={() => setWave(w)}>{w}</button>
            ))}
            <button className="jk-chip-btn" onClick={() => setFreq(440)}>A4 (440)</button>
            <button className="jk-chip-btn" onClick={() => setFreq(261.6)}>C4 (261.6)</button>
            <button className="jk-chip-btn" onClick={() => setFreq(1000)}>1 kHz</button>
          </div>
          <div className="jk-row-actions">
            <label className="jk-inline-label">Base Freq: {freq} Hz <input type="range" min={60} max={2000} value={freq} onChange={(e) => setFreq(Number(e.target.value))} /></label>
            {tab === 'binaural' && (
              <label className="jk-inline-label">Beat Offset: {binauralBeat} Hz <input type="range" min={1} max={40} value={binauralBeat} onChange={(e) => setBinauralBeat(Number(e.target.value))} /></label>
            )}
            <button className="jk-btn-primary" onClick={toggleTone}>{playing ? <Square size={14} /> : <Play size={14} />} {playing ? 'Stop' : 'Play'}</button>
            <button className="jk-btn-secondary" onClick={saveToneWav}><Download size={14} /> Save 3s WAV</button>
          </div>
        </div>
      )}

      {tab === 'noise' && (
        <div className="jk-row-actions">
          {['white', 'pink', 'brown'].map((nt) => (
            <button key={nt} className={`jk-chip-btn ${noiseType === nt ? 'is-active' : ''}`} onClick={() => setNoiseType(nt)}>{nt.toUpperCase()} NOISE</button>
          ))}
          <button className="jk-btn-primary" onClick={toggleNoise}>{noiseOn ? 'Stop Noise' : 'Play Noise'}</button>
        </div>
      )}

      {tab === 'sweep' && (
        <div className="jk-row-actions">
          <label className="jk-inline-label">Start Hz: <input type="number" className="jk-input" style={{ width: 90 }} value={freq} onChange={(e) => setFreq(Number(e.target.value))} /></label>
          <label className="jk-inline-label">End Hz: <input type="number" className="jk-input" style={{ width: 90 }} value={sweepEnd} onChange={(e) => setSweepEnd(Number(e.target.value))} /></label>
          <button className="jk-btn-primary" onClick={playSweep}><Play size={14} /> Play 2.5s Sweep</button>
        </div>
      )}

      {tab === 'dtmf' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gap: 8 }}>
          {Object.keys(DTMF_FREQS).map((k) => (
            <button key={k} className="jk-btn-secondary" style={{ height: 48 }} onClick={() => playDtmf(k)}>{k}</button>
          ))}
        </div>
      )}

      {tab === 'metronome' && (
        <div className="jk-row-actions">
          <label className="jk-inline-label">BPM: {bpm} <input type="range" min={30} max={260} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} /></label>
          <button className="jk-btn-primary" onClick={() => setMetroOn(!metroOn)}>{metroOn ? 'Stop Metronome' : 'Start Metronome'}</button>
        </div>
      )}
    </div>
  );
}

// ─── 3. Video Metadata, Frame Extractor & Thumbnail Grid ───────────────────────
export function MediaVideoTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitVid = Boolean(initialFile?.type?.startsWith('video/'));
  const [videoUrl, setVideoUrl] = useState(() => (hasInitVid ? URL.createObjectURL(initialFile) : null));
  const [meta, setMeta] = useState(() => (
    hasInitVid ? { name: initialFile.name, size: formatBytes(initialFile.size), type: initialFile.type || 'video/*' } : null
  ));
  const [frames, setFrames] = useState([]);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);
  const inputRef = useRef(null);

  const loadVid = (f) => {
    if (!f) return;
    setVideoUrl(URL.createObjectURL(f));
    setFrames([]);
    onFileRecord?.(f);
    setMeta({ name: f.name, size: formatBytes(f.size), type: f.type || 'video/*' });
  };

  useEffect(() => {
    if (hasInitVid) onFileRecord?.(initialFile);
  }, [hasInitVid, initialFile, onFileRecord]);

  const captureFrame = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    setFrames((f) => [...f, { url: c.toDataURL('image/png'), t: v.currentTime.toFixed(2) }]);
  };

  const generateThumbnailGrid = async (count = 8) => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    setBusy(true);
    const out = [];
    for (let i = 0; i < count; i++) {
      const targetTime = (v.duration * (i + 0.5)) / count;
      await new Promise((res) => {
        const onSeek = () => { v.removeEventListener('seeked', onSeek); res(); };
        v.addEventListener('seeked', onSeek);
        v.currentTime = targetTime;
      });
      const c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      out.push({ url: c.toDataURL('image/png'), t: targetTime.toFixed(2) });
    }
    setFrames(out);
    setBusy(false);
    onStatus?.(`Extracted ${out.length} thumbnail frames`);
  };

  const downloadZip = async () => {
    const zip = new JSZip();
    for (let i = 0; i < frames.length; i++) {
      const res = await fetch(frames[i].url);
      zip.file(`frame-${i + 1}-${frames[i].t}s.png`, await res.blob());
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'video-frames.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => loadVid(e.target.files[0])} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Open Video</button>
        {videoUrl && (
          <>
            <button className="jk-btn-secondary" onClick={captureFrame}><Camera size={14} /> Capture Current Frame</button>
            <button className="jk-btn-secondary" disabled={busy} onClick={() => generateThumbnailGrid(8)}>{busy ? 'Sampling...' : 'Auto-Extract 8 Thumbnails'}</button>
          </>
        )}
        {frames.length > 1 && <button className="jk-btn-success" onClick={downloadZip}><Download size={14} /> Download ZIP ({frames.length})</button>}
      </div>

      {meta && (
        <div className="jk-kv-grid">
          {Object.entries(meta).map(([k, v]) => <div key={k} className="jk-kv-card"><span>{k}</span><strong>{v}</strong></div>)}
        </div>
      )}

      {videoUrl && (
        <video
          ref={videoRef}
          controls
          src={videoUrl}
          style={{ maxHeight: 320, borderRadius: 12 }}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setMeta((m) => ({ ...m, resolution: `${v.videoWidth}×${v.videoHeight}`, duration: `${v.duration.toFixed(2)}s` }));
          }}
        />
      )}

      {frames.length > 0 && (
        <div className="jk-pdf-thumb-grid">
          {frames.map((fr, i) => (
            <div key={i} className="jk-pdf-thumb-card">
              <img src={fr.url} alt={`Frame ${i}`} />
              <div className="jk-pdf-thumb-bar">
                <span>{fr.t}s</span>
                <a href={fr.url} download={`frame-${fr.t}s.png`} className="jk-icon-btn"><Download size={12} /></a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 4. Video Editor (Timeline Trim, Speed, Rotate/Flip, Aspect Crop, Filters, Snap, Extract Audio -> WebM) ──
const VIDEO_ASPECT_RATIOS = {
  original: null,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '1:1': 1,
  '4:3': 4 / 3,
};

function computeVideoCropRect(srcW, srcH, aspectKey) {
  const ratio = VIDEO_ASPECT_RATIOS[aspectKey];
  if (!ratio) return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  const srcRatio = srcW / srcH;
  if (srcRatio > ratio) {
    const sw = Math.round(srcH * ratio);
    return { sx: Math.round((srcW - sw) / 2), sy: 0, sw, sh: srcH };
  }
  const sh = Math.round(srcW / ratio);
  return { sx: 0, sy: Math.round((srcH - sh) / 2), sw: srcW, sh };
}

async function generateSampleVideoFile() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d');
  const stream = c.captureStream(30);

  let audioCtx = null;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const dest = audioCtx.createMediaStreamDestination();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(523.25, audioCtx.currentTime + 2);
    osc.frequency.exponentialRampToValueAtTime(392, audioCtx.currentTime + 4);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 4);
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    osc.stop(audioCtx.currentTime + 4);
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  } catch { /* video-only sample fallback */ }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const mr = new MediaRecorder(stream, { mimeType });
  const chunks = [];
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  return new Promise((resolve) => {
    mr.onstop = () => {
      if (audioCtx) audioCtx.close().catch(() => {});
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(new File([blob], 'sample-clip.webm', { type: 'video/webm' }));
    };
    mr.start();
    const totalMs = 4000;
    const t0 = performance.now();
    const draw = (now) => {
      const elapsed = now - t0;
      const p = Math.min(1, elapsed / totalMs);
      const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
      grad.addColorStop(0, `hsl(${220 + p * 80}, 70%, 18%)`);
      grad.addColorStop(1, `hsl(${280 + p * 60}, 65%, 28%)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, c.width, c.height);

      // Animated motion orbs
      for (let i = 0; i < 4; i++) {
        const ang = p * Math.PI * 2 + i * 1.57;
        const x = c.width / 2 + Math.cos(ang) * 165;
        const y = c.height / 2 + Math.sin(ang * 1.3) * 85;
        ctx.beginPath();
        ctx.arc(x, y, 28 + i * 5, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${(i * 75 + p * 180) % 360}, 85%, 65%, 0.42)`;
        ctx.fill();
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CutOutAI Video Studio', c.width / 2, c.height / 2 - 8);
      ctx.font = '500 16px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(`LOCAL TIMELINE SAMPLE · ${(elapsed / 1000).toFixed(2)}s / 4.00s`, c.width / 2, c.height / 2 + 24);

      if (elapsed < totalMs) requestAnimationFrame(draw);
      else mr.stop();
    };
    requestAnimationFrame(draw);
  });
}

export function MediaVideoEditorTool({ toolId, initialFile, onFileRecord, onStatus }) {
  const [sourceFile, setSourceFile] = useState(() => (initialFile?.type?.startsWith('video/') ? initialFile : null));
  const [videoUrl, setVideoUrl] = useState(() => (initialFile?.type?.startsWith('video/') ? URL.createObjectURL(initialFile) : null));
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [rotate, setRotate] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [aspectCrop, setAspectCrop] = useState(toolId === 'crop-video' ? '1:1' : 'original');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [mute, setMute] = useState(toolId === 'remove-audio-video');
  const [maxWidth, setMaxWidth] = useState(() => ({
    'compress-video': 720,
    'resize-video': 1280,
  })[toolId] ?? 0);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [generatingSample, setGeneratingSample] = useState(false);
  const [extractingAudio, setExtractingAudio] = useState(false);
  const [outUrl, setOutUrl] = useState(null);
  const videoRef = useRef(null);
  const inputRef = useRef(null);
  const cancelRenderRef = useRef(false);
  const activeRecorderRef = useRef(null);
  const previewClipRef = useRef(false);

  const loadVideoFile = (f) => {
    if (!f) return;
    setSourceFile(f);
    setVideoUrl(URL.createObjectURL(f));
    setOutUrl(null);
    setStartSec(0);
    setProgress(0);
    onFileRecord?.(f);
    onStatus?.(`Loaded ${f.name}`);
  };

  const loadSampleVideo = async () => {
    setGeneratingSample(true);
    onStatus?.('Generating 4s local sample video...');
    try {
      const f = await generateSampleVideoFile();
      loadVideoFile(f);
    } finally {
      setGeneratingSample(false);
    }
  };

  const cssFilter = `brightness(${brightness}%) contrast(${contrast}%) grayscale(${grayscale}%)`;
  const previewTransform = `rotate(${rotate}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`;

  const snapCurrentFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const { sx, sy, sw, sh } = computeVideoCropRect(v.videoWidth, v.videoHeight, aspectCrop);
    const swap = rotate % 180 !== 0;
    const c = document.createElement('canvas');
    c.width = swap ? sh : sw;
    c.height = swap ? sw : sh;
    const ctx = c.getContext('2d');
    ctx.filter = cssFilter;
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotate * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(v, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
    c.toBlob((blob) => {
      if (blob) downloadBlob(blob, `frame-${v.currentTime.toFixed(2)}s.png`);
      onStatus?.(`Snapped frame at ${v.currentTime.toFixed(2)}s`);
    }, 'image/png');
  };

  const extractAudioWav = async () => {
    if (!sourceFile) return;
    setExtractingAudio(true);
    onStatus?.('Extracting trimmed audio track locally...');
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const decoded = await ctx.decodeAudioData(await sourceFile.arrayBuffer());
      const sr = decoded.sampleRate;
      const s0 = Math.max(0, Math.floor(startSec * sr));
      const s1 = Math.min(decoded.length, Math.floor(Math.min(endSec, decoded.duration) * sr));
      const len = Math.max(1, s1 - s0);
      const trimmed = ctx.createBuffer(decoded.numberOfChannels, len, sr);
      for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
        trimmed.getChannelData(ch).set(decoded.getChannelData(ch).subarray(s0, s0 + len));
      }
      const wavBlob = encodeWav(trimmed);
      downloadBlob(wavBlob, `${sourceFile.name.replace(/\.[^.]+$/, '')}-audio.wav`);
      await ctx.close();
      onStatus?.('Extracted WAV audio track');
    } catch {
      onStatus?.('This video has no decodable audio track in the browser');
    } finally {
      setExtractingAudio(false);
    }
  };

  const previewTrimmedClip = async () => {
    const v = videoRef.current;
    if (!v || !duration) return;
    previewClipRef.current = true;
    v.currentTime = Math.max(0, Math.min(startSec, duration));
    v.playbackRate = speed;
    v.muted = mute;
    try { await v.play(); } catch { /* autoplay guard */ }
  };

  const cancelRender = () => {
    cancelRenderRef.current = true;
    const v = videoRef.current;
    if (v) v.pause();
    if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
      activeRecorderRef.current.stop();
    }
    setRendering(false);
    setProgress(0);
    onStatus?.('Cancelled video export');
  };

  const renderWebm = async () => {
    const v = videoRef.current;
    if (!v || !duration) return;
    const clampedStart = Math.max(0, Math.min(startSec, duration));
    const clampedEnd = Math.max(clampedStart + 0.1, Math.min(endSec, duration));
    cancelRenderRef.current = false;
    previewClipRef.current = false;
    setRendering(true);
    setProgress(0);
    setOutUrl(null);
    onStatus?.('Rendering video locally...');

    const { sx, sy, sw, sh } = computeVideoCropRect(v.videoWidth, v.videoHeight, aspectCrop);
    const swap = rotate % 180 !== 0;
    let w = swap ? sh : sw;
    let h = swap ? sw : sh;
    if (maxWidth > 0 && w > maxWidth) {
      const s = maxWidth / w;
      w = Math.round(w * s);
      h = Math.round(h * s);
    }

    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const stream = c.captureStream(30);
    if (!mute && v.captureStream) {
      try {
        v.captureStream().getAudioTracks().forEach((tr) => stream.addTrack(tr));
      } catch { /* fallback video-only */ }
    }

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const mr = new MediaRecorder(stream, { mimeType });
    activeRecorderRef.current = mr;
    const chunks = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      activeRecorderRef.current = null;
      if (!cancelRenderRef.current && chunks.length) {
        setOutUrl(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })));
        setProgress(100);
        onStatus?.('Exported WebM video');
      }
      setRendering(false);
    };

    v.currentTime = clampedStart;
    v.playbackRate = speed;
    v.muted = true;
    await v.play();
    mr.start();

    const span = Math.max(0.1, clampedEnd - clampedStart);
    const drawLoop = () => {
      if (cancelRenderRef.current) return;
      if (v.currentTime >= clampedEnd || v.paused || v.ended) {
        v.pause();
        if (mr.state !== 'inactive') mr.stop();
        return;
      }
      setProgress(Math.min(99, Math.round(((v.currentTime - clampedStart) / span) * 100)));
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.filter = cssFilter;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      const dw = swap ? h : w, dh = swap ? w : h;
      ctx.drawImage(v, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
      requestAnimationFrame(drawLoop);
    };
    drawLoop();
  };

  const startPct = duration > 0 ? Math.max(0, Math.min(100, (startSec / duration) * 100)) : 0;
  const endPct = duration > 0 ? Math.max(startPct, Math.min(100, (endSec / duration) * 100)) : 100;
  const curPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
  const clipDuration = Math.max(0, Math.min(endSec, duration) - startSec);

  return (
    <div className="jk-panel-stack">
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && loadVideoFile(e.target.files[0])} />
      <div className="jk-row-actions">
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Open Video</button>
        <button className="jk-btn-secondary" disabled={generatingSample} onClick={loadSampleVideo}>
          <Sparkles size={14} /> {generatingSample ? 'Creating Sample...' : 'Try Sample Video'}
        </button>
        {sourceFile && (
          <span className="jk-muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            {sourceFile.name} · {formatBytes(sourceFile.size)}
          </span>
        )}
      </div>

      {videoUrl && (
        <>
          <div style={{ background: '#0b0b0d', borderRadius: 12, padding: 12, display: 'flex', justifyContent: 'center', overflow: 'hidden' }}>
            <video
              ref={videoRef}
              controls
              src={videoUrl}
              style={{
                maxHeight: 320,
                maxWidth: '100%',
                borderRadius: 8,
                filter: cssFilter,
                transform: previewTransform,
                transition: 'transform 0.15s ease',
              }}
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                setDuration(d);
                setStartSec(0);
                setEndSec(Number(d.toFixed(2)));
              }}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                setCurrentTime(t);
                if (previewClipRef.current && t >= Math.min(endSec, duration)) {
                  e.currentTarget.pause();
                  previewClipRef.current = false;
                }
              }}
            />
          </div>

          {/* Visual Interactive Timeline Bar */}
          <div className="jk-card-box" style={{ padding: 12 }}>
            <div className="jk-row-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <span className="jk-mini-label" style={{ margin: 0 }}>
                Timeline Trim · Clip: {(clipDuration / speed).toFixed(2)}s (source {clipDuration.toFixed(2)}s)
              </span>
              <div className="jk-row-actions">
                <button className="jk-chip-btn" onClick={() => {
                  const t = Number(currentTime.toFixed(2));
                  setStartSec(Math.min(t, Math.max(0, endSec - 0.1)));
                }}>Set In ({currentTime.toFixed(1)}s)</button>
                <button className="jk-chip-btn" onClick={() => {
                  const t = Number(currentTime.toFixed(2));
                  setEndSec(Math.max(t, Math.min(duration, startSec + 0.1)));
                }}>Set Out ({currentTime.toFixed(1)}s)</button>
                <button className="jk-chip-btn" onClick={previewTrimmedClip}><Play size={12} /> Preview Clip</button>
              </div>
            </div>
            <div
              role="slider"
              aria-label="Video timeline"
              aria-valuemin={0}
              aria-valuemax={duration}
              aria-valuenow={currentTime}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                if (videoRef.current && duration) {
                  videoRef.current.currentTime = pct * duration;
                  setCurrentTime(pct * duration);
                }
              }}
              style={{
                position: 'relative',
                height: 30,
                borderRadius: 8,
                background: 'var(--surface-2)',
                border: '1px solid var(--edge)',
                cursor: 'pointer',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${startPct}%`,
                  width: `${Math.max(0.5, endPct - startPct)}%`,
                  background: 'color-mix(in srgb, var(--accent) 28%, transparent)',
                  borderLeft: '3px solid var(--accent)',
                  borderRight: '3px solid var(--accent)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${curPct}%`,
                  width: 2,
                  background: '#ef4444',
                }}
              />
            </div>
            <div className="jk-controls-row" style={{ marginTop: 10 }}>
              <div className="jk-control-group">
                <label>Start (s)</label>
                <input type="number" step="0.1" min={0} max={duration} className="jk-input" value={startSec} onChange={(e) => setStartSec(Math.max(0, Number(e.target.value)))} />
              </div>
              <div className="jk-control-group">
                <label>End (s) / {duration.toFixed(2)}s</label>
                <input type="number" step="0.1" min={0} max={duration} className="jk-input" value={endSec} onChange={(e) => setEndSec(Math.min(duration || 999, Number(e.target.value)))} />
              </div>
              <div className="jk-control-group">
                <label>Aspect Crop</label>
                <select className="jk-select" value={aspectCrop} onChange={(e) => setAspectCrop(e.target.value)}>
                  <option value="original">Original</option>
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Vertical / Reels</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="4:3">4:3 Classic</option>
                </select>
              </div>
              <div className="jk-control-group">
                <label>Resize Width</label>
                <select className="jk-select" value={maxWidth} onChange={(e) => setMaxWidth(Number(e.target.value))}>
                  <option value={0}>Original</option>
                  <option value={480}>480 px</option>
                  <option value={720}>720 px</option>
                  <option value={1280}>1280 px</option>
                </select>
              </div>
            </div>
          </div>

          {/* Speed, Transform & Color Adjustments */}
          <div className="jk-row-actions">
            <span className="jk-mini-label" style={{ margin: 0 }}>Speed:</span>
            {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((sp) => (
              <button
                key={sp}
                className={`jk-chip-btn ${speed === sp ? 'is-active' : ''}`}
                onClick={() => {
                  setSpeed(sp);
                  if (videoRef.current) videoRef.current.playbackRate = sp;
                }}
              >
                {sp}x
              </button>
            ))}
          </div>

          <div className="jk-row-actions">
            <span className="jk-mini-label" style={{ margin: 0 }}>Rotate:</span>
            {[0, 90, 180, 270].map((deg) => (
              <button key={deg} className={`jk-chip-btn ${rotate === deg ? 'is-active' : ''}`} onClick={() => setRotate(deg)}>{deg}°</button>
            ))}
            <button className={`jk-chip-btn ${flipH ? 'is-active' : ''}`} onClick={() => setFlipH(!flipH)}>Flip H</button>
            <button className={`jk-chip-btn ${flipV ? 'is-active' : ''}`} onClick={() => setFlipV(!flipV)}>Flip V</button>
            <label className="jk-inline-label"><input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} /> Mute Audio</label>
          </div>

          <div className="jk-controls-row">
            <div className="jk-control-group">
              <label>Brightness: {brightness}%</label>
              <input type="range" min={50} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
            </div>
            <div className="jk-control-group">
              <label>Contrast: {contrast}%</label>
              <input type="range" min={50} max={150} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
            </div>
            <div className="jk-control-group">
              <label>Grayscale: {grayscale}%</label>
              <input type="range" min={0} max={100} value={grayscale} onChange={(e) => setGrayscale(Number(e.target.value))} />
            </div>
          </div>

          {/* Export Progress Bar */}
          {rendering && (
            <div className="jk-card-box" style={{ padding: 10 }}>
              <div className="jk-row-actions" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)' }}>Encoding WebM locally... {progress}%</span>
                <button className="jk-chip-btn" onClick={cancelRender}><X size={12} /> Cancel</button>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.12s linear' }} />
              </div>
            </div>
          )}

          <div className="jk-row-actions">
            <button className="jk-btn-primary" disabled={rendering} onClick={renderWebm}>
              <Video size={14} /> {rendering ? `Exporting (${progress}%)...` : 'Export Edited WebM'}
            </button>
            <button className="jk-btn-secondary" onClick={snapCurrentFrame}><Camera size={14} /> Snap Frame (PNG)</button>
            <button className="jk-btn-secondary" disabled={extractingAudio} onClick={extractAudioWav}>
              <Volume2 size={14} /> {extractingAudio ? 'Extracting...' : 'Extract Audio (WAV)'}
            </button>
            {outUrl && <a href={outUrl} download="edited-video.webm" className="jk-btn-success"><Download size={14} /> Download WebM</a>}
          </div>
          {outUrl && <video controls src={outUrl} style={{ maxHeight: 260, borderRadius: 10 }} />}
        </>
      )}
    </div>
  );
}

// ─── 5. Video to Animated GIF ─────────────────────────────────────────────────
export function MediaVideoGifTool({ initialFile, onStatus }) {
  const [videoUrl, setVideoUrl] = useState(() => (initialFile?.type?.startsWith('video/') ? URL.createObjectURL(initialFile) : null));
  const [startSec, setStartSec] = useState(0);
  const [durSec, setDurSec] = useState(3);
  const [fps, setFps] = useState(8);
  const [width, setWidth] = useState(360);
  const [gifUrl, setGifUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);
  const inputRef = useRef(null);

  const convertToGif = async () => {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    setBusy(true);
    const totalFrames = Math.min(80, Math.max(2, Math.round(durSec * fps)));
    const h = Math.max(40, Math.round((v.videoHeight / v.videoWidth) * width));
    const c = document.createElement('canvas');
    c.width = width; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const frames = [];

    for (let i = 0; i < totalFrames; i++) {
      const t = Math.min(v.duration, startSec + i / fps);
      await new Promise((res) => {
        const onSeek = () => { v.removeEventListener('seeked', onSeek); res(); };
        v.addEventListener('seeked', onSeek);
        v.currentTime = t;
      });
      ctx.drawImage(v, 0, 0, width, h);
      frames.push(ctx.getImageData(0, 0, width, h));
    }
    const blob = encodeAnimatedGif(frames, width, h, Math.round(1000 / fps));
    setGifUrl(URL.createObjectURL(blob));
    setBusy(false);
    onStatus?.(`Encoded ${frames.length}-frame GIF (${formatBytes(blob.size)})`);
  };

  return (
    <div className="jk-panel-stack">
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={(e) => e.target.files[0] && setVideoUrl(URL.createObjectURL(e.target.files[0]))} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Open Video</button>
      {videoUrl && (
        <>
          <video ref={videoRef} controls src={videoUrl} style={{ maxHeight: 260, borderRadius: 10 }} />
          <div className="jk-controls-row">
            <div className="jk-control-group"><label>Start (s)</label><input type="number" step="0.5" className="jk-input" value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Duration (s)</label><input type="number" min={1} max={10} className="jk-input" value={durSec} onChange={(e) => setDurSec(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>FPS: {fps}</label><input type="range" min={3} max={15} value={fps} onChange={(e) => setFps(Number(e.target.value))} /></div>
            <div className="jk-control-group"><label>Width (px)</label><input type="number" className="jk-input" value={width} onChange={(e) => setWidth(Number(e.target.value))} /></div>
          </div>
          <div className="jk-row-actions">
            <button className="jk-btn-primary" disabled={busy} onClick={convertToGif}>{busy ? 'Encoding GIF...' : 'Convert Video to GIF'}</button>
            {gifUrl && <a href={gifUrl} download="video.gif" className="jk-btn-success"><Download size={14} /> Download GIF</a>}
          </div>
          {gifUrl && <img src={gifUrl} alt="Video GIF" style={{ maxWidth: 400, borderRadius: 12, border: '1px solid var(--edge)' }} />}
        </>
      )}
    </div>
  );
}

// ─── 6. Screen, Webcam & Voice Capture Studio ─────────────────────────────────
export function MediaCaptureTool() {
  const [recMode, setRecMode] = useState(null); // 'screen' | 'webcam' | 'voice' | 'photo'
  const [outUrl, setOutUrl] = useState(null);
  const [outKind, setOutKind] = useState('video');
  const [err, setErr] = useState('');
  const previewRef = useRef(null);
  const recRef = useRef(null);
  const streamRef = useRef(null);

  const stopAll = () => {
    recRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setRecMode(null);
  };

  const startCapture = async (kind) => {
    setErr('');
    setOutUrl(null);
    try {
      const stream =
        kind === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        : kind === 'voice' ? await navigator.mediaDevices.getUserMedia({ audio: true })
        : await navigator.mediaDevices.getUserMedia({ video: true, audio: kind === 'webcam' });
      streamRef.current = stream;
      if (previewRef.current && kind !== 'voice') {
        previewRef.current.srcObject = stream;
        previewRef.current.play();
      }
      setRecMode(kind);
      if (kind === 'photo') return;

      const mime = kind === 'voice' ? 'audio/webm' : 'video/webm';
      const mr = new MediaRecorder(stream, { mimeType: mime });
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        setOutKind(kind === 'voice' ? 'audio' : 'video');
        setOutUrl(URL.createObjectURL(new Blob(chunks, { type: mime })));
      };
      mr.start();
      recRef.current = mr;
    } catch (e) {
      setErr(e.message || 'Permission denied or device unavailable.');
    }
  };

  const snapWebcamPhoto = () => {
    const v = previewRef.current;
    if (!v) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
    c.getContext('2d').drawImage(v, 0, 0);
    setOutKind('image');
    setOutUrl(c.toDataURL('image/png'));
    stopAll();
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <button className="jk-btn-primary" disabled={!!recMode} onClick={() => startCapture('screen')}><Monitor size={14} /> Record Screen</button>
        <button className="jk-btn-secondary" disabled={!!recMode} onClick={() => startCapture('webcam')}><Video size={14} /> Record Webcam</button>
        <button className="jk-btn-secondary" disabled={!!recMode} onClick={() => startCapture('photo')}><Camera size={14} /> Webcam Photo</button>
        <button className="jk-btn-secondary" disabled={!!recMode} onClick={() => startCapture('voice')}><Mic size={14} /> Record Voice</button>
        {recMode === 'photo' && <button className="jk-btn-success" onClick={snapWebcamPhoto}><Camera size={14} /> Snap Photo</button>}
        {recMode && recMode !== 'photo' && <button className="jk-btn-ink" onClick={stopAll}><Square size={14} /> Stop Recording</button>}
      </div>
      {err && <div className="jk-alert-error">{err}</div>}
      <video ref={previewRef} muted playsInline style={{ display: recMode && recMode !== 'voice' ? 'block' : 'none', maxHeight: 300, borderRadius: 12 }} />
      {outUrl && outKind === 'video' && (
        <div className="jk-panel-stack">
          <video controls src={outUrl} style={{ maxHeight: 300, borderRadius: 12 }} />
          <a href={outUrl} download="recording.webm" className="jk-btn-success" style={{ width: 'fit-content' }}><Download size={14} /> Download WebM</a>
        </div>
      )}
      {outUrl && outKind === 'audio' && (
        <div className="jk-panel-stack">
          <audio controls src={outUrl} />
          <a href={outUrl} download="voice-memo.webm" className="jk-btn-success" style={{ width: 'fit-content' }}><Download size={14} /> Download Audio</a>
        </div>
      )}
      {outUrl && outKind === 'image' && (
        <div className="jk-panel-stack">
          <img src={outUrl} alt="Webcam snap" style={{ maxHeight: 300, borderRadius: 12, objectFit: 'contain' }} />
          <a href={outUrl} download="webcam-photo.png" className="jk-btn-success" style={{ width: 'fit-content' }}><Download size={14} /> Download PNG</a>
        </div>
      )}
    </div>
  );
}

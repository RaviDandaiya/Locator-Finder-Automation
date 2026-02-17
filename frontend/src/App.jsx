import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Search, Loader2, Clipboard, CheckCircle2, FileJson,
  FileCode, AlertTriangle, ShieldCheck, Filter, Download,
  ExternalLink, Layout, Database, Code, ChevronDown, ChevronRight, Tag, Plus, Copy, Play, RefreshCcw, MousePointer2, Camera, Maximize2, Type
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const API_URL = 'http://localhost:5001/api';

function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [filter, setFilter] = useState('all');
  const [expandedIndex, setExpandedIndex] = useState(null);
  const [isHeaded, setIsHeaded] = useState(false);
  const [showHeadInstructions, setShowHeadInstructions] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const isSelectionMode = false;

  const handleScan = async (e, headedOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!url) return;

    const currentHeaded = headedOverride !== null ? headedOverride : isHeaded;
    let targetUrl = url;
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = `http://${targetUrl}`;
      setUrl(targetUrl);
    }

    setLoading(true);
    setError('');
    setResults([]);
    setExpandedIndex(null);
    if (currentHeaded) {
      setShowHeadInstructions(true);
      setIsLaunching(true);
    }

    try {
      if (currentHeaded) {
        const response = await fetch(`${API_URL}/scan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl, headed: true })
        });

        if (!response.ok) throw new Error('Failed to start selection mode');

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop();

          for (const line of lines) {
            if (line.trim()) {
              try {
                const element = JSON.parse(line);
                setResults(prev => [element, ...prev]);
              } catch (e) {
                console.error('Failed to parse line:', line);
              }
            }
          }
        }

        // Handle remaining buffer
        if (buffer.trim()) {
          try {
            const element = JSON.parse(buffer);
            setResults(prev => [element, ...prev]);
          } catch (e) {
            console.error('Failed to parse remaining buffer:', buffer);
          }
        }
        setShowHeadInstructions(false);
      } else {
        const response = await axios.post(`${API_URL}/scan`, {
          url: targetUrl,
          headed: currentHeaded,
          selectionMode: false
        });
        setResults(response.data.elements);
        setShowHeadInstructions(false);
      }
    } catch (err) {
      setError(err.message || 'Target URL could not be scanned. Make sure the backend is running.');
      setShowHeadInstructions(false);
    } finally {
      setLoading(false);
      setIsLaunching(false);
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const filteredResults = filter === 'all'
    ? results
    : results.filter(el => {
      if (filter === 'buttons') return el.tagName === 'button' || el.role === 'button';
      if (filter === 'inputs') return ['input', 'select', 'textarea'].includes(el.tagName);
      if (filter === 'links') return el.tagName === 'a';
      return true;
    });

  const exportAsJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(results, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "locators.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const exportAsPOM = () => {
    let pomContent = `import { Page, Locator } from '@playwright/test';\n\n`;
    pomContent += `export class ScannedPage {\n`;
    pomContent += `  readonly page: Page;\n`;
    results.forEach((el, i) => {
      const name = (el.text || el.tagName + i).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase().slice(0, 30);
      pomContent += `  readonly ${name}: Locator;\n`;
    });
    pomContent += `\n  constructor(page: Page) {\n    this.page = page;\n`;
    results.forEach((el, i) => {
      const name = (el.text || el.tagName + i).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase().slice(0, 30);
      pomContent += `    this.${name} = page.locator('${el.bestLocator}');\n`;
    });
    pomContent += `  }\n}\n`;
    const dataStr = "data:text/plain;charset=utf-8," + encodeURIComponent(pomContent);
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "PageObject.ts");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const getStabilityColor = (score) => {
    if (score >= 90) return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
    if (score >= 70) return 'text-amber-400 bg-amber-400/10 border-amber-400/20';
    return 'text-rose-400 bg-rose-400/10 border-rose-400/20';
  };
  useEffect(() => {
    const checkBackend = async () => {
      try {
        await axios.get(`${API_URL.replace('/api', '')}/health`);
        setBackendOnline(true);
      } catch (err) {
        setBackendOnline(false);
      }
    };
    checkBackend();
    const interval = setInterval(checkBackend, 5000);
    return () => clearInterval(interval);
  }, []);

  const [backendOnline, setBackendOnline] = useState(false);

  const toggleHeadedMode = () => {
    const newHeaded = !isHeaded;
    setIsHeaded(newHeaded);
    if (newHeaded && url) {
      // Auto-trigger scan if URL is present
      handleScan({ preventDefault: () => { } }, true);
    }
  };

  const getStatusConfig = (score) => {
    if (score >= 90) return {
      label: 'RELIABLE',
      color: 'text-emerald-400',
      bg: 'bg-emerald-400/10',
      border: 'border-emerald-400/20',
      glow: 'shadow-[0_0_15px_rgba(16,185,129,0.4)]',
      gradient: 'from-emerald-500 to-sky-500'
    };
    if (score >= 70) return {
      label: 'STABLE',
      color: 'text-sky-400',
      bg: 'bg-sky-400/10',
      border: 'border-sky-400/20',
      glow: 'shadow-[0_0_15px_rgba(14,165,233,0.4)]',
      gradient: 'from-sky-500 to-indigo-500'
    };
    if (score >= 40) return {
      label: 'UNSTABLE',
      color: 'text-amber-400',
      bg: 'bg-amber-400/10',
      border: 'border-amber-400/20',
      glow: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
      gradient: 'from-amber-500 to-rose-500'
    };
    return {
      label: 'RISKY',
      color: 'text-rose-400',
      bg: 'bg-rose-400/10',
      border: 'border-rose-400/20',
      glow: 'shadow-[0_0_15px_rgba(244,63,94,0.4)]',
      gradient: 'from-rose-500 to-orange-500'
    };
  };


  return (
    <div className="min-h-screen w-full bg-[#030712] text-slate-200 font-sans selection:bg-sky-500/30">
      {/* Background Blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-sky-600/10 blur-[120px] rounded-full"></div>
        <div className="absolute top-[40%] -right-[10%] w-[30%] h-[30%] bg-indigo-600/10 blur-[120px] rounded-full"></div>
        <div className="absolute -bottom-[10%] left-[20%] w-[30%] h-[30%] bg-emerald-600/5 blur-[120px] rounded-full"></div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
        {/* ... (Header and Search section) ... */}
        <header className="mb-20">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center text-center gap-12"
          >
            <div className="space-y-6 max-w-2xl">
              <div className="flex flex-col items-center gap-6 mb-2">
                <div className="w-20 h-20 bg-gradient-to-br from-sky-400 to-indigo-600 rounded-[2rem] flex items-center justify-center shadow-2xl shadow-sky-500/20 ring-8 ring-sky-500/10 hover:scale-110 transition-transform duration-500">
                  <Play className="w-10 h-10 text-white fill-current" />
                </div>
                <h1 className="text-5xl lg:text-7xl font-black tracking-tighter text-white uppercase italic text-gradient">
                  Locator<span className="text-sky-500">Finder</span> Pro
                </h1>
              </div>
              <p className="text-slate-400 text-xl font-medium leading-relaxed max-w-xl mx-auto">
                Generate ultra-stable, visual-first locators for your test suites with meaningful reliability scores.
              </p>
            </div>

            {/* ACTION CENTER */}
            <motion.div
              className="glass-card p-3 rounded-[2.5rem] w-full max-w-3xl ring-1 ring-white/5 shadow-sky-500/5"
              layoutId="search-container"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
            >
              <form onSubmit={handleScan} className="flex flex-col">
                <div className="flex items-center gap-4 px-6 py-4">
                  <div className="text-slate-500">
                    <Search className="w-6 h-6" />
                  </div>
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com or localhost:3000"
                    disabled={loading}
                    aria-label="Target Website URL"
                    className="bg-transparent border-none flex-1 py-4 focus:ring-0 text-white placeholder:text-slate-600 font-bold text-xl"
                    required
                  />
                  <button
                    type="submit"
                    disabled={loading || !url}
                    className="hidden sm:flex flex-shrink-0 items-center gap-3 bg-sky-600 hover:bg-sky-500 active:scale-95 disabled:opacity-50 px-10 py-5 rounded-2xl transition-all shadow-xl shadow-sky-600/20 text-white font-black uppercase tracking-widest text-sm"
                  >
                    {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : "Find"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-6 pt-4 border-t border-slate-800/50">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={toggleHeadedMode}
                      className={`group flex items-center gap-3 px-5 py-3 rounded-2xl border transition-all text-xs font-black uppercase tracking-widest ${isHeaded ? 'bg-fuchsia-500/10 border-fuchsia-400/50 text-fuchsia-400 shadow-xl shadow-fuchsia-500/20' : 'bg-slate-800/50 border-slate-700 text-slate-500 hover:text-slate-400 hover:border-slate-600'}`}
                    >
                      <div className={`w-2.5 h-2.5 rounded-full ${isHeaded ? 'bg-fuchsia-500 animate-pulse shadow-[0_0_10px_rgba(217,70,239,0.8)]' : 'bg-slate-600'}`}></div>
                      Live Login Mode
                    </button>
                  </div>
                  <span className="text-xs text-slate-500 font-bold hidden md:block italic">
                    {isHeaded ? "🔑 Browser will open for manual interaction" : "🔍 Instant visual extraction"}
                  </span>

                  <button
                    type="submit"
                    disabled={loading || !url}
                    className="sm:hidden w-full flex items-center justify-center gap-3 bg-sky-600 p-4 rounded-xl font-bold"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : "Generate Locators"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>

          <AnimatePresence>
            {showHeadInstructions && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="mt-10 p-6 border border-fuchsia-500/20 bg-fuchsia-500/5 rounded-[2rem] flex items-center gap-6 shadow-2xl relative overflow-hidden group"
              >
                <div className="absolute top-0 right-0 w-32 h-32 blur-[60px] opacity-20 transition-opacity group-hover:opacity-40 bg-fuchsia-400"></div>
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 relative shadow-inner bg-fuchsia-500/20 text-fuchsia-400">
                  <Layout className="w-7 h-7" />
                </div>
                <div className="space-y-1 relative z-10">
                  <h4 className="text-lg font-black tracking-tight text-fuchsia-200">
                    Headed Login Window Active
                  </h4>
                  <p className="text-sm font-medium leading-relaxed text-fuchsia-400/70">
                    The browser is open. Log in manually, then click **Start Scan Now** in the browser window to start analysis.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main>
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-8 rounded-[2rem] mb-12 flex items-center gap-6 shadow-2xl ring-1 ring-rose-500/10"
              >
                <div className="w-14 h-14 bg-rose-500/20 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <div className="text-lg font-bold uppercase tracking-tight">{error}</div>
              </motion.div>
            )}

            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-32 text-center"
              >
                <div className={`w-32 h-32 rounded-[2.5rem] flex items-center justify-center mb-10 animate-pulse border relative overflow-hidden ${isHeaded ? 'bg-fuchsia-500/10 border-fuchsia-500/20' : 'bg-sky-500/10 border-sky-500/20'}`}>
                  <div className={`absolute inset-0 bg-gradient-to-br ${isHeaded ? 'from-fuchsia-500/20' : 'from-sky-500/20'} to-transparent animate-pulse`}></div>
                  <Loader2 className={`w-12 h-12 animate-spin relative z-10 ${isHeaded ? 'text-fuchsia-400' : 'text-sky-400'}`} />
                </div>
                <h3 className="text-3xl font-black text-white mb-3 uppercase tracking-tighter italic text-gradient">
                  {isLaunching ? 'Launching Browser' : isHeaded ? 'Extraction in Progress' : 'Analyzing Page'}
                </h3>
                <p className="text-slate-500 max-w-sm mx-auto font-medium leading-relaxed">
                  {isLaunching ? 'Bringing the browser window to the front...' : isHeaded ? 'Please wait while we finalize the locator analysis from your live session.' : 'Capturing interactive elements and calculating reliability scores...'}
                </p>

                {isLaunching && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="w-full max-w-2xl mt-12 p-8 glass-card rounded-[2.5rem] bg-sky-500/5 border-sky-500/20 relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 w-1 h-full bg-sky-500 shadow-sky-500/50"></div>
                    <div className="flex items-center gap-6 text-left">
                      <div className="w-12 h-12 rounded-xl bg-sky-500/20 flex items-center justify-center border border-sky-500/30">
                        <Play className="w-5 h-5 text-sky-400 fill-current" />
                      </div>
                      <div>
                        <h4 className="text-white font-black uppercase tracking-tight text-sm">Automated Launch Sequence</h4>
                        <p className="text-slate-500 text-xs mt-0.5">Initializing Chromium instance with visual monitoring hooks.</p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            ) : results.length > 0 ? (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8"
              >
                {/* TOOLBAR */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 bg-slate-900/40 p-5 rounded-[2rem] border border-slate-800/50 backdrop-blur-xl">
                  <div className="flex items-center gap-3 overflow-x-auto pb-2 lg:pb-0 no-scrollbar">
                    <div className="p-3 bg-slate-800/50 rounded-xl mr-2">
                      <Filter className="w-4 h-4 text-slate-500" />
                    </div>
                    {['all', 'buttons', 'inputs', 'links'].map((f) => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-8 py-3 rounded-xl capitalize transition-all font-black text-[10px] tracking-widest ${filter === f
                          ? 'bg-sky-600 text-white shadow-xl shadow-sky-600/30 ring-1 ring-white/20'
                          : 'bg-slate-800/50 text-slate-500 hover:text-slate-300 hover:bg-slate-800 border border-white/5'
                          }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        const allCode = results.map(el => `// ${el.tagName}${el.text ? ': ' + el.text : ''}\npage.locator('${el.bestLocator}')`).join('\n\n');
                        copyToClipboard(allCode, 'all-code');
                      }}
                      className={`flex items-center gap-3 px-6 py-3.5 rounded-xl border transition-all text-[10px] font-black uppercase tracking-widest shadow-xl ${copiedIndex === 'all-code'
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400'
                        : 'bg-indigo-500/10 border-indigo-500/20 hover:border-indigo-500/50 text-indigo-400 shadow-indigo-500/10'
                        }`}
                    >
                      {copiedIndex === 'all-code' ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedIndex === 'all-code' ? 'Copied' : 'Copy All Code'}
                    </button>
                    <button
                      onClick={exportAsJSON}
                      className="bg-slate-800/80 hover:bg-slate-700 border border-slate-700 px-6 py-3.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest text-slate-300 shadow-xl active:scale-95"
                    >
                      JSON
                    </button>
                    <button
                      onClick={exportAsPOM}
                      className="bg-sky-600 hover:bg-sky-500 px-8 py-3.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest text-white shadow-xl shadow-sky-600/20 active:scale-95 ring-1 ring-white/20"
                    >
                      POM
                    </button>
                  </div>
                </div>

                {/* RESULTS TABLE */}
                <div className="p-2 glass-card rounded-[3rem] overflow-hidden border border-white/5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/5">
                          <th className="px-10 py-6 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Element Context</th>
                          <th className="px-10 py-6 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Stability Matrix</th>
                          <th className="px-10 py-6 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Primary Locator</th>
                          <th className="px-10 py-6"></th>
                        </tr>
                      </thead>
                      <motion.tbody
                        initial="hidden"
                        animate="visible"
                        variants={{
                          visible: {
                            transition: {
                              staggerChildren: 0.05
                            }
                          }
                        }}
                      >
                        {filteredResults.map((el, idx) => {
                          const status = getStatusConfig(el.stabilityScore);
                          return (
                            <React.Fragment key={idx}>
                              <motion.tr
                                variants={{
                                  hidden: { opacity: 0, y: 10 },
                                  visible: { opacity: 1, y: 0 }
                                }}
                                layout
                                onClick={() => setExpandedIndex(expandedIndex === idx ? null : idx)}
                                className={`cursor-pointer transition-all relative group border-b border-white/5 ${expandedIndex === idx ? 'bg-sky-500/5' : 'hover:bg-white/5'}`}
                              >
                                {expandedIndex === idx && (
                                  <motion.div
                                    layoutId="active-marker"
                                    className={`absolute left-0 top-0 bottom-0 w-1 ${status.gradient.split(' ')[0].replace('from-', 'bg-')}`}
                                  />
                                )}

                                <td className="px-10 py-8">
                                  <div className="flex items-center gap-6">
                                    <div className="relative">
                                      <div className="w-14 h-14 rounded-2xl overflow-hidden ring-1 ring-white/10 group-hover:ring-sky-500/50 transition-all shadow-2xl">
                                        <img src={`data:image/jpeg;base64,${el.screenshot}`} alt="element" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                                      </div>
                                      <div className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-lg ${status.bg} border ${status.border} flex items-center justify-center backdrop-blur-md shadow-lg`}>
                                        {el.tagName === 'button' || el.role === 'button' ? <MousePointer2 className={`w-3 h-3 ${status.color}`} /> : el.tagName === 'a' ? <ExternalLink className={`w-3 h-3 ${status.color}`} /> : <Type className={`w-3 h-3 ${status.color}`} />}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-black tracking-[0.2em] text-slate-500 uppercase mb-1 opacity-70">{el.tagName} {el.role ? `• ${el.role}` : ''}</div>
                                      <div className="text-white font-bold text-lg tracking-tight truncate max-w-[180px]">
                                        {el.text || <span className="text-slate-600 italic font-medium">Untitled</span>}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td className="px-10 py-8">
                                  <div className="flex flex-col gap-2.5">
                                    <div className="flex items-center justify-between">
                                      <span className={`text-[10px] font-black tracking-[0.15em] px-2.5 py-1 rounded-full border ${status.bg} ${status.border} ${status.color} shadow-lg`}>
                                        {status.label}
                                      </span>
                                      <span className="text-[10px] font-black text-slate-500 tracking-tighter uppercase">{el.stabilityScore}%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                                      <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${el.stabilityScore}%` }}
                                        transition={{ duration: 1 }}
                                        className={`h-full bg-gradient-to-r ${status.gradient} ${status.glow} rounded-full`}
                                      />
                                    </div>
                                  </div>
                                </td>

                                <td className="px-10 py-8">
                                  <div className="flex items-center gap-4 bg-black/40 border border-white/5 px-5 py-3 rounded-2xl group-hover:border-sky-500/30 transition-colors shadow-inner max-w-[320px]">
                                    <code className="text-sky-400 font-mono text-xs tracking-tight truncate">
                                      {el.bestLocator}
                                    </code>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        copyToClipboard(el.bestLocator, idx);
                                      }}
                                      className="ml-auto p-2 hover:bg-sky-500/10 rounded-xl transition-colors text-slate-500 hover:text-sky-400"
                                    >
                                      {copiedIndex === idx ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                                    </button>
                                  </div>
                                </td>

                                <td className="px-10 py-8 text-right">
                                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${expandedIndex === idx ? 'bg-sky-500 text-white rotate-180 shadow-lg shadow-sky-500/20' : 'bg-white/5 text-slate-500 group-hover:bg-white/10'}`}>
                                    <ChevronDown className="w-5 h-5" />
                                  </div>
                                </td>
                              </motion.tr>

                              <AnimatePresence mode="wait">
                                {expandedIndex === idx && (
                                  <motion.tr
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="bg-black/20"
                                  >
                                    <td colSpan="4" className="px-10 py-8 border-t border-white/5">
                                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                                        <div className="space-y-8">
                                          <div>
                                            <h4 className="text-[11px] font-black text-slate-500 tracking-[0.2em] uppercase mb-4 flex items-center gap-2">
                                              <Code className="w-4 h-4" />
                                              Alternative Locators
                                            </h4>
                                            <div className="space-y-3">
                                              {el.locators.map((loc, lIdx) => (
                                                <div key={lIdx} className="group/code relative bg-black/40 rounded-2xl border border-white/5 overflow-hidden hover:border-sky-500/30 transition-colors">
                                                  <div className="flex items-center justify-between px-5 py-2 border-b border-white/5">
                                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{loc.description}</span>
                                                    <button
                                                      onClick={() => copyToClipboard(loc.value)}
                                                      className="p-1 px-3 text-[10px] font-bold text-sky-500 hover:text-sky-400 flex items-center gap-2 rounded-lg hover:bg-sky-500/10 transition-all opacity-0 group-hover/code:opacity-100"
                                                    >
                                                      <Copy className="w-3 h-3" />
                                                      COPY
                                                    </button>
                                                  </div>
                                                  <div className="p-4 overflow-x-auto no-scrollbar">
                                                    <code className="text-sky-400/90 font-mono text-xs block whitespace-nowrap">
                                                      {loc.value}
                                                    </code>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        </div>

                                        <div>
                                          <h4 className="text-[11px] font-black text-slate-500 tracking-[0.2em] uppercase mb-4 flex items-center gap-2">
                                            <Camera className="w-4 h-4" />
                                            Visual Preview
                                          </h4>
                                          <div className="relative group/img rounded-3xl overflow-hidden border border-white/10 shadow-3xl bg-black aspect-video ring-1 ring-white/5">
                                            <img
                                              src={`data:image/jpeg;base64,${el.screenshot}`}
                                              alt="Element detail"
                                              className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-700"
                                            />
                                            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60"></div>
                                            <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between">
                                              <span className="text-[10px] font-black text-white/50 tracking-widest uppercase truncate max-w-[200px]">
                                                {el.text || 'Element Preview'}
                                              </span>
                                              <button
                                                onClick={() => setSelectedImage(el.screenshot)}
                                                className="bg-white/10 hover:bg-white/20 backdrop-blur-md p-2 rounded-xl transition-all border border-white/10"
                                              >
                                                <Maximize2 className="w-4 h-4 text-white" />
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                  </motion.tr>
                                )}
                              </AnimatePresence>
                            </React.Fragment>
                          );
                        })}
                      </motion.tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            ) : !loading && !error && (
              <motion.div
                key="intro"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                className="flex flex-col items-center justify-center py-32 text-center"
              >
                <div className="w-32 h-32 bg-slate-900 border border-white/10 rounded-[3rem] flex items-center justify-center mb-10 relative shadow-3xl ring-1 ring-white/5 group hover:border-sky-500/30 transition-all">
                  <div className="absolute inset-0 bg-gradient-to-br from-sky-500/10 to-indigo-600/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <ShieldCheck className="w-14 h-14 text-sky-500 drop-shadow-[0_0_15px_rgba(14,165,233,0.4)]" />
                </div>
                <h2 className="text-4xl font-black text-white mb-4 tracking-tight uppercase italic text-gradient">Generate Stable Locators</h2>
                <p className="text-slate-500 max-w-md mx-auto leading-relaxed text-lg font-medium">
                  Enter a URL above to perform a deep visual scan and generate high-reliability Playwright locators.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mt-24 text-left max-w-5xl w-full">
                  {[
                    { icon: <Layout className="text-fuchsia-500" />, title: 'Stable Strategy', desc: 'Prioritizes robust ARIA roles and data-test attributes.' },
                    { icon: <Code className="text-sky-500" />, title: 'Visual First', desc: 'Includes full context screenshots for every element.' },
                    { icon: <RefreshCcw className="text-emerald-500" />, title: 'Live Session', desc: 'Interact with any complex auth flow before extraction.' },
                  ].map((feat, i) => (
                    <div key={i} className="glass-card p-10 rounded-[2.5rem] border border-white/5 hover:border-white/10 transition-all group relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 blur-3xl rounded-full"></div>
                      <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center mb-6 border border-white/10 group-hover:bg-white/10 transition-all">{feat.icon}</div>
                      <h3 className="text-xl font-black text-white mb-3 uppercase tracking-tighter">{feat.title}</h3>
                      <p className="text-slate-500 leading-relaxed font-medium text-sm">{feat.desc}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Image Preview Modal */}
        <AnimatePresence>
          {selectedImage && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-xl p-6 md:p-20"
              onClick={() => setSelectedImage(null)}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="relative max-w-5xl w-full bg-slate-900 rounded-[3rem] border border-white/10 overflow-hidden shadow-[0_0_100px_rgba(14,165,233,0.3)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="absolute top-8 right-8 z-10">
                  <button
                    onClick={() => setSelectedImage(null)}
                    className="w-12 h-12 bg-white/10 hover:bg-white/20 rounded-2xl flex items-center justify-center text-white transition-colors border border-white/10"
                  >
                    <Plus className="w-6 h-6 rotate-45" />
                  </button>
                </div>
                <div className="p-4 md:p-10">
                  <img
                    src={`data:image/jpeg;base64,${selectedImage}`}
                    alt="Preview"
                    className="w-full h-auto rounded-2xl shadow-2xl"
                  />
                  <div className="mt-8 flex items-center justify-between px-2">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-sky-500/20 rounded-xl flex items-center justify-center">
                        <Layout className="w-6 h-6 text-sky-400" />
                      </div>
                      <div>
                        <h4 className="text-white font-black text-xl uppercase tracking-tight">Element Preview</h4>
                        <p className="text-slate-500 font-medium">Visual context captured during scan</p>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer */}
        <footer className="mt-40 pt-16 border-t border-slate-900/50 flex flex-col md:flex-row justify-between items-center gap-10 pb-20">
          <div className="flex items-center gap-10">
            <div className="flex items-center gap-3">
              <div className={`w-2.5 h-2.5 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.5)] ${backendOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}></div>
              <span className={`text-[11px] font-black tracking-[0.2em] ${backendOnline ? 'text-slate-500' : 'text-rose-500'}`}>
                {backendOnline ? 'BACKEND ONLINE' : 'BACKEND OFFLINE'}
              </span>
            </div>
            <div className="text-slate-600 text-[11px] font-black tracking-[0.2em] uppercase">© 2026 LocatorFinder Pro</div>
          </div>
          <div className="flex items-center gap-10 text-[11px] font-black tracking-[0.2em] text-slate-600">
            <span className="hover:text-sky-500 cursor-pointer transition-colors">DOCUMENTATION</span>
            <span className="hover:text-sky-500 cursor-pointer transition-colors">V1.3.0 PREVIEW</span>
          </div>
        </footer>
      </div >
    </div >
  );
}

export default App;

'use client';
import React, { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { Activity, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface AIExecutionLog {
  _id: string;
  feature: string;
  task: string;
  promptKey: string;
  promptVersion: number;
  provider: string;
  llmModel: string;
  success: boolean;
  isFallback: boolean;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  errorMessage?: string;
  rawPrompt?: string;
  rawResponse?: string;
  createdAt: string;
}

export default function ExecutionLogsPage() {
  const [logs, setLogs] = useState<AIExecutionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<AIExecutionLog | null>(null);

  const fetchLogs = async (isSilent = false) => {
    try {
      const res = await apiClient.get('/v1/ai-control-plane/logs');
      setLogs(res.data);
    } catch (err: any) {
      if (!isSilent) toast.error('Failed to load execution logs');
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    
    // Poll every 10 seconds for real-time updates
    const interval = setInterval(() => fetchLogs(true), 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="animate-spin text-accentIndigo" />
      </div>
    );
  }

  return (
    <div className="p-6 h-full flex flex-col w-full">
      <div className="flex items-center justify-between mb-6 shrink-0 bg-white/[0.02] backdrop-blur-md border border-white/10 p-5 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.12)]">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-3 tracking-tight">
            <div className="p-2 bg-indigo-500/20 rounded-xl shadow-[0_0_15px_rgba(99,102,241,0.15)]">
              <Activity className="text-indigo-400" size={20} />
            </div>
            Execution Logs Stream
          </h2>
          <p className="text-sm text-textMuted mt-1 ml-12">Real-time observability and performance metrics for AI requests.</p>
        </div>
        <div className="flex items-center gap-3 bg-indigo-500/10 px-4 py-2 rounded-xl border border-indigo-500/20">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
          <span className="text-[11px] font-bold text-indigo-300 tracking-wider uppercase">
            Auto-refreshing (10s)
          </span>
        </div>
      </div>

      <div className="flex-1 bg-white/[0.02] backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.12)] flex flex-col">
        <div className="overflow-auto custom-scrollbar flex-1 relative">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-white/[0.03] text-textMuted border-b border-white/10 sticky top-0 z-10 backdrop-blur-md">
              <tr>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px]">Timestamp</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px]">Status</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px]">Feature / Task</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px]">Model Route</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px] text-right">Latency</th>
                <th className="px-6 py-4 font-semibold uppercase tracking-wider text-[11px] text-right">Tokens (In / Out)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-textSecondary">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center justify-center text-textMuted">
                      <Activity size={32} className="text-white/10 mb-3" />
                      <p>Listening for execution logs...</p>
                    </div>
                  </td>
                </tr>
              ) : logs.map((log) => (
                <tr 
                  key={log._id} 
                  onClick={() => setSelectedLog(log)}
                  className="hover:bg-white/[0.04] transition-colors group cursor-pointer"
                >
                  <td className="px-6 py-4 text-xs font-medium text-textMuted group-hover:text-white transition-colors">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {log.success ? (
                        <div className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 px-2.5 py-1 rounded-md border border-emerald-500/20">
                          <CheckCircle2 size={14} />
                          <span className="text-[10px] font-bold tracking-wider uppercase">OK</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-rose-500/10 text-rose-400 px-2.5 py-1 rounded-md border border-rose-500/20">
                          <XCircle size={14} />
                          <span className="text-[10px] font-bold tracking-wider uppercase">Error</span>
                        </div>
                      )}
                      {log.isFallback && (
                        <span className="text-[10px] bg-amber-500/10 text-amber-400 px-2.5 py-1 rounded-md border border-amber-500/20 font-bold uppercase tracking-wider">
                          Fallback Triggered
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-white font-semibold">{log.feature}</span>
                      <span className="text-xs text-textMuted mt-0.5">{log.task} <span className="text-indigo-400/50">(v{log.promptVersion})</span></span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-indigo-400 text-[11px] font-bold uppercase tracking-wider">{log.provider}</span>
                      <span className="text-white text-xs font-mono bg-white/5 px-1.5 py-0.5 rounded border border-white/10 w-fit mt-1">{log.llmModel}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className={`font-mono font-semibold px-2 py-1 rounded-md ${log.latencyMs > 3000 ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                      {log.latencyMs}ms
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-3 font-mono text-xs">
                      <span className="flex items-center gap-1 text-pink-400 bg-pink-500/10 px-2 py-0.5 rounded border border-pink-500/20">
                        <span className="text-[9px] uppercase tracking-wider text-pink-500/50">In</span> {log.inputTokens.toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1 text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                        <span className="text-[9px] uppercase tracking-wider text-purple-500/50">Out</span> {log.outputTokens.toLocaleString()}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deep Dive Log Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <div className="bg-[#0B0C10] border border-white/10 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden">
            <div className="p-5 border-b border-white/10 flex justify-between items-center bg-white/[0.02]">
              <h3 className="text-xl font-extrabold text-white flex items-center gap-3">
                <Activity className="text-indigo-400" size={20} />
                Execution Log Details
                <span className={`text-[11px] px-2 py-0.5 rounded font-bold uppercase tracking-widest ${selectedLog.success ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                  {selectedLog.success ? 'SUCCESS' : 'FAILED'}
                </span>
              </h3>
              <button onClick={() => setSelectedLog(null)} className="text-textMuted hover:text-white p-2">✕</button>
            </div>
            
            <div className="flex-1 flex overflow-hidden">
              {/* Left sidebar - Meta data */}
              <div className="w-1/3 border-r border-white/10 p-5 bg-white/[0.01] overflow-y-auto custom-scrollbar space-y-6">
                <div>
                  <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">Meta Information</h4>
                  <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3 text-sm">
                    <div className="flex justify-between"><span className="text-textMuted">Timestamp</span><span className="text-white">{new Date(selectedLog.createdAt).toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Feature</span><span className="text-indigo-300 font-mono">{selectedLog.feature}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Task / Key</span><span className="text-indigo-300 font-mono">{selectedLog.task}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Prompt Ver</span><span className="text-white">v{selectedLog.promptVersion}</span></div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">Routing & Performance</h4>
                  <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-3 text-sm">
                    <div className="flex justify-between"><span className="text-textMuted">Provider</span><span className="text-white capitalize">{selectedLog.provider}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Model</span><span className="text-white font-mono">{selectedLog.llmModel}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Latency</span><span className="text-amber-400">{selectedLog.latencyMs}ms</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Input Tokens</span><span className="text-sky-400">{selectedLog.inputTokens}</span></div>
                    <div className="flex justify-between"><span className="text-textMuted">Output Tokens</span><span className="text-sky-400">{selectedLog.outputTokens}</span></div>
                  </div>
                </div>
              </div>

              {/* Right area - Raw payloads */}
              <div className="flex-1 p-6 flex flex-col bg-[#0a0a0a]/50 relative overflow-y-auto custom-scrollbar">
                
                <div className="mb-6">
                  <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-3">Exact System Prompt Sent</h4>
                  <div className="bg-white/5 border border-white/10 rounded-xl p-5 text-[#e0e0e0] font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
                    {selectedLog.rawPrompt || 'No prompt payload available.'}
                  </div>
                </div>

                {!selectedLog.success && selectedLog.errorMessage && (
                  <div>
                    <h4 className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-3">Error Details</h4>
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-5 text-rose-300 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
                      {selectedLog.errorMessage}
                    </div>
                  </div>
                )}

                {selectedLog.success && (
                  <div>
                    <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-3">Raw LLM Response</h4>
                    <div className="bg-white/5 border border-white/10 rounded-xl p-5 text-[#e0e0e0] font-sans text-sm leading-relaxed whitespace-pre-wrap">
                      {selectedLog.rawResponse || 'No response available.'}
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

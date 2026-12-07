'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { Heading, Text, SectionCard, Badge, Button } from '@/components/ui';
import { Terminal, Search, RefreshCw, Filter, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { toast } from 'sonner';

export default function LogsPage() {
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/v1/logs', { params: { level: filterLevel } });
      setLogs(res.data.data || []);
    } catch (err: any) {
      console.error('Failed to fetch system logs:', err);
    } finally {
      setLoading(false);
    }
  }, [filterLevel]);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 5000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  const filteredLogs = logs.filter((l) => {
    const matchesLevel = filterLevel === 'all' || l.level === filterLevel;
    const matchesSearch = l.message.toLowerCase().includes(search.toLowerCase());
    return matchesLevel && matchesSearch;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <Heading as="h1">Centralized System & Execution Logs</Heading>
          <Text variant="secondary">
            Structured Winston log streaming and live audit trail across backend API and worker processes.
          </Text>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
            <RefreshCw size={14} className="mr-1" /> Refresh Logs
          </Button>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <SectionCard className="py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-textMuted" />
            <span className="text-xs text-textSecondary font-semibold">Filter Level:</span>
            {['all', 'info', 'warn', 'error'].map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFilterLevel(lvl)}
                className={`px-3 py-1 text-xs rounded-full uppercase font-semibold transition-all ${
                  filterLevel === lvl
                    ? 'bg-accentPurple text-white shadow-glow'
                    : 'bg-white/5 text-textMuted hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="absolute left-2.5 top-2.5 text-textMuted" size={14} />
            <input
              type="text"
              placeholder="Search log stream..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-bgSecondary border border-borderColor rounded pl-8 pr-3 py-1 text-xs text-white outline-none focus:border-accentPurple"
            />
          </div>
        </div>
      </SectionCard>

      {/* Log Output Console */}
      <SectionCard className="p-0 overflow-hidden font-mono text-xs">
        <div className="bg-bgSecondary p-3 px-4 border-b border-borderColor flex items-center justify-between text-textMuted text-[11px]">
          <div className="flex items-center gap-2">
            <Terminal size={14} className="text-accentEmerald" />
            <span>System Log Console Stream</span>
          </div>
          <span>Showing {filteredLogs.length} entries</span>
        </div>

        <div className="flex flex-col divide-y divide-borderColor/40 max-h-[500px] overflow-y-auto">
          {loading && logs.length === 0 ? (
            <div className="flex items-center justify-center py-10 gap-2 text-textMuted text-xs font-sans">
              <Loader2 size={16} className="animate-spin text-accentPurple" />
              <span>Fetching Winston log stream...</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-textMuted text-xs font-sans">
              No log entries match your filter.
            </div>
          ) : (
            filteredLogs.map((log: any, idx: number) => (
              <div key={log.id || `log_${idx}`} className="p-3 px-4 hover:bg-white/[0.02] flex items-start gap-4">
                <span className="text-textMuted text-[11px] whitespace-nowrap">
                  {log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : 'Live'}
                </span>
                <Badge
                  variant={log.level === 'info' ? 'info' : log.level === 'warn' ? 'draft' : 'failed'}
                  className="text-[9px] px-2 py-0"
                >
                  {log.level || 'info'}
                </Badge>
                <span className="text-textPrimary flex-1 font-mono text-xs break-all">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}

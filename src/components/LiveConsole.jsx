import React, { useEffect, useRef } from 'react';
import { Terminal } from 'lucide-react';
import { cn, formatTime } from '../lib/utils';

const LEVEL = {
  info: { dot: 'bg-slate-500', text: 'text-slate-400' },
  success: { dot: 'bg-emerald-400', text: 'text-emerald-300' },
  warn: { dot: 'bg-amber-400', text: 'text-amber-300' },
  error: { dot: 'bg-rose-400', text: 'text-rose-300' },
};

export default function LiveConsole({ logs = [], height = 240, className, emptyText = 'Waiting for activity…' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs]);

  return (
    <div className={cn('flex flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-ink-950/70', className)}>
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3.5 py-2.5">
        <Terminal className="h-3.5 w-3.5 text-slate-500" />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Live log</span>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          streaming
        </span>
      </div>
      <div ref={ref} className="overflow-y-auto px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed" style={{ height }}>
        {logs.length === 0 ? (
          <div className="flex h-full items-center justify-center text-slate-600">{emptyText}</div>
        ) : (
          <div className="space-y-1">
            {logs.map((log) => {
              const meta = LEVEL[log.level] || LEVEL.info;
              return (
                <div key={log.id || `${log.ts}-${log.message}`} className="flex items-start gap-2">
                  <span className={cn('mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} />
                  <span className="shrink-0 text-slate-600">{formatTime(log.ts)}</span>
                  <span className={cn('min-w-0 break-words', meta.text)}>{log.message}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

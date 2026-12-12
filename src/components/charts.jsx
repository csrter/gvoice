import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '../lib/utils';

const axisStyle = {
  fontSize: 11,
  fill: '#6b7280',
};

function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-ink-800/95 px-3 py-2 shadow-2xl backdrop-blur">
      {label != null && <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>}
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />
            <span className="text-slate-400">{p.name}</span>
            <span className="ml-auto font-semibold text-white">
              {p.value}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivityChart({ data, height = 280, showReplies = true }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="gradSent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7c5cff" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#7c5cff" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="gradReply" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
          <XAxis dataKey="label" tick={axisStyle} axisLine={false} tickLine={false} dy={8} />
          <YAxis tick={axisStyle} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.12)' }} />
          <Area
            type="monotone"
            dataKey="sent"
            name="Sent"
            stroke="#8b80ff"
            strokeWidth={2.5}
            fill="url(#gradSent)"
            activeDot={{ r: 4, strokeWidth: 0, fill: '#a5a8ff' }}
          />
          {showReplies && (
            <Area
              type="monotone"
              dataKey="replied"
              name="Replied"
              stroke="#34d399"
              strokeWidth={2.5}
              fill="url(#gradReply)"
              activeDot={{ r: 4, strokeWidth: 0, fill: '#6ee7b7' }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ReplyDonut({ data, total, centerLabel = 'replies', height = 210 }) {
  const isEmpty = !data || data.length === 0;
  return (
    <div className="relative" style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={isEmpty ? [{ name: 'No data', value: 1, color: 'rgba(255,255,255,0.06)' }] : data}
            dataKey="value"
            nameKey="name"
            innerRadius="68%"
            outerRadius="94%"
            paddingAngle={isEmpty ? 0 : 3}
            cornerRadius={6}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {(isEmpty ? [{ color: 'rgba(255,255,255,0.06)' }] : data).map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Pie>
          {!isEmpty && <Tooltip content={<ChartTooltip />} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-white">{total}</span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{centerLabel}</span>
      </div>
    </div>
  );
}

export function CampaignBars({ data, height = 260 }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={12}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
          <XAxis
            type="number"
            tick={axisStyle}
            axisLine={false}
            tickLine={false}
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={{ ...axisStyle, fill: '#9ca3af' }}
            axisLine={false}
            tickLine={false}
            width={110}
          />
          <Tooltip content={<ChartTooltip suffix="%" />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="rate" name="Reply rate" radius={[0, 6, 6, 0]} maxBarSize={18}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color || '#7c5cff'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MiniBars({ data, className }) {
  const max = Math.max(1, ...data.map((d) => d.value || 0));
  return (
    <div className={cn('flex h-10 items-end gap-1', className)}>
      {data.map((d, i) => (
        <div
          key={i}
          className="flex-1 rounded-sm bg-gradient-to-t from-brand-600/40 to-brand-400/80"
          style={{ height: `${Math.max(6, (d.value / max) * 100)}%` }}
          title={`${d.label}: ${d.value}`}
        />
      ))}
    </div>
  );
}

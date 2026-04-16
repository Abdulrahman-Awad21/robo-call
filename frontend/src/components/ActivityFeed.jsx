import { useRef, useEffect } from 'react'
import { clearLogs } from '../api/client.js'

const LEVEL_STYLES = {
  system:  { bar: 'bg-violet-500',  bg: 'bg-violet-950/30',  badge: 'bg-violet-900/60 text-violet-300 border-violet-700/50',  dot: 'bg-violet-400',  label: 'SYSTEM'  },
  info:    { bar: 'bg-sky-500',     bg: 'bg-sky-950/30',     badge: 'bg-sky-900/60 text-sky-300 border-sky-700/50',           dot: 'bg-sky-400',     label: 'INFO'    },
  call:    { bar: 'bg-indigo-500',  bg: 'bg-indigo-950/30',  badge: 'bg-indigo-900/60 text-indigo-300 border-indigo-700/50',  dot: 'bg-indigo-400',  label: 'CALL'    },
  success: { bar: 'bg-emerald-500', bg: 'bg-emerald-950/30', badge: 'bg-emerald-900/60 text-emerald-300 border-emerald-700/50', dot: 'bg-emerald-400', label: 'DONE'  },
  error:   { bar: 'bg-red-500',     bg: 'bg-red-950/30',     badge: 'bg-red-900/60 text-red-300 border-red-700/50',           dot: 'bg-red-400',     label: 'ERROR'   },
  idle:    { bar: 'bg-slate-600',   bg: 'bg-slate-800/40',   badge: 'bg-slate-800 text-slate-500 border-slate-700/50',        dot: 'bg-slate-500',   label: 'IDLE'    },
}

function formatTime(iso) {
  try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }
  catch { return '' }
}

function LogLine({ entry }) {
  const style = LEVEL_STYLES[entry.level] ?? LEVEL_STYLES.info
  return (
    <div className={`flex gap-2.5 px-4 py-2.5 border-b border-slate-800/60 last:border-0 hover:bg-slate-800/30 transition-colors animate-slide-in`}>
      {/* Left accent bar */}
      <div className={`w-0.5 rounded-full flex-shrink-0 self-stretch my-0.5 ${style.bar}`} />

      {/* Badge */}
      <div className="flex-shrink-0 pt-0.5">
        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-mono font-bold border ${style.badge}`}>
          <span className={`w-1 h-1 rounded-full ${style.dot}`} />
          {style.label}
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 pt-0.5">
        <p className="text-slate-200 text-sm leading-snug break-words">{entry.message}</p>
        {entry.contact && (
          <p className="text-slate-600 text-xs mt-0.5 font-mono">→ {entry.contact}</p>
        )}
      </div>

      {/* Timestamp */}
      <div className="flex-shrink-0 pt-0.5">
        <span className="text-slate-700 text-xs font-mono tabular-nums">{formatTime(entry.timestamp)}</span>
      </div>
    </div>
  )
}

export default function ActivityFeed({ logs, onClear }) {
  const bottomRef = useRef(null)

  // Auto-scroll to newest entry
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs.length])

  async function handleClear() {
    try { await clearLogs() } catch {}
    onClear()
  }

  const counts = Object.fromEntries(
    Object.keys(LEVEL_STYLES).map(k => [k, logs.filter(l => l.level === k).length])
  )

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 flex flex-col h-full min-h-0 overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-white font-semibold text-sm">Activity Feed</h2>
          {logs.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-xs font-mono">
              {logs.length}
            </span>
          )}
        </div>

        {/* Legend pills */}
        <div className="hidden sm:flex items-center gap-1.5">
          {[
            { key: 'call',    label: 'Calls',    dot: 'bg-indigo-400' },
            { key: 'success', label: 'Done',     dot: 'bg-emerald-400' },
            { key: 'error',   label: 'Errors',   dot: 'bg-red-400' },
          ].map(({ key, label, dot }) => counts[key] > 0 && (
            <span key={key} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700/50 text-xs text-slate-400">
              <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
              {counts[key]} {label}
            </span>
          ))}
        </div>

        <button
          onClick={handleClear}
          disabled={logs.length === 0}
          className="text-xs text-slate-600 hover:text-slate-400 transition-colors disabled:opacity-30 ml-3"
        >
          Clear
        </button>
      </div>

      {/* Log list — oldest at top, newest at bottom */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-4">
              <span className="text-xl opacity-40">📡</span>
            </div>
            <p className="text-slate-500 text-sm font-medium">No activity yet</p>
            <p className="text-slate-700 text-xs mt-1.5 max-w-xs">Launch a campaign to see live events streaming here in real time</p>
          </div>
        ) : (
          <>
            {logs.map((entry, i) => (
              <LogLine key={`${entry.timestamp}-${i}`} entry={entry} />
            ))}
            <div ref={bottomRef} className="h-1" />
          </>
        )}
      </div>

      {/* Footer — scroll hint when there are many logs */}
      {logs.length >= 10 && (
        <div className="px-5 py-2 border-t border-slate-800 flex-shrink-0">
          <p className="text-slate-700 text-xs text-center">↓ Scroll for full history</p>
        </div>
      )}
    </div>
  )
}

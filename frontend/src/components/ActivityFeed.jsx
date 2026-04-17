import { useRef, useEffect } from 'react'
import { clearLogs } from '../api/client.js'

const STATUS_STYLES = {
  system:  { dot: 'bg-violet-400', text: 'text-violet-400', label: 'SYSTEM'  },
  info:    { dot: 'bg-sky-400',    text: 'text-sky-400',    label: 'INFO'    },
  call:    { dot: 'bg-indigo-400', text: 'text-indigo-400', label: 'CALL'    },
  success: { dot: 'bg-emerald-400',text: 'text-emerald-400',label: 'DONE'   },
  error:   { dot: 'bg-red-400',    text: 'text-red-400',    label: 'ERROR'   },
  idle:    { dot: 'bg-slate-500',  text: 'text-slate-500',  label: 'IDLE'    },
}

function formatTime(iso) {
  try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }
  catch { return '' }
}

function BotBubble({ entry }) {
  return (
    <div className="flex items-end gap-2 animate-slide-in">
      {/* Avatar */}
      <div className="w-7 h-7 rounded-full bg-indigo-600 flex items-center justify-center flex-shrink-0 mb-1">
        <span className="text-white text-xs font-bold">AI</span>
      </div>

      <div className="max-w-[75%]">
        <div className="bg-indigo-950/80 border border-indigo-700/40 text-slate-100 text-sm px-4 py-2.5 rounded-2xl rounded-bl-sm leading-relaxed">
          {entry.message}
        </div>
        <div className="flex items-center gap-1.5 mt-1 ml-1">
          {entry.contact && (
            <span className="text-slate-600 text-xs font-mono">→ {entry.contact}</span>
          )}
          <span className="text-slate-700 text-xs font-mono tabular-nums">{formatTime(entry.timestamp)}</span>
        </div>
      </div>
    </div>
  )
}

function UserBubble({ entry }) {
  return (
    <div className="flex items-end gap-2 flex-row-reverse animate-slide-in">
      {/* Avatar */}
      <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center flex-shrink-0 mb-1">
        <span className="text-slate-300 text-xs">👤</span>
      </div>

      <div className="max-w-[75%]">
        <div className="bg-slate-700/60 border border-slate-600/40 text-slate-100 text-sm px-4 py-2.5 rounded-2xl rounded-br-sm leading-relaxed">
          {entry.message}
        </div>
        <div className="flex items-center gap-1.5 mt-1 mr-1 flex-row-reverse">
          <span className="text-slate-700 text-xs font-mono tabular-nums">{formatTime(entry.timestamp)}</span>
        </div>
      </div>
    </div>
  )
}

function StatusRow({ entry }) {
  const style = STATUS_STYLES[entry.level] ?? STATUS_STYLES.info
  return (
    <div className="flex items-center gap-2 justify-center py-1 animate-slide-in">
      <div className="flex-1 h-px bg-slate-800" />
      <span className={`flex items-center gap-1.5 text-xs font-mono px-2 ${style.text}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
        {style.label}: {entry.message}
      </span>
      <div className="flex-1 h-px bg-slate-800" />
    </div>
  )
}

function ConversationEntry({ entry }) {
  if (entry.level === 'bot')  return <BotBubble entry={entry} />
  if (entry.level === 'user') return <UserBubble entry={entry} />
  return <StatusRow entry={entry} />
}

export default function ActivityFeed({ logs, onClear }) {
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs.length])

  async function handleClear() {
    try { await clearLogs() } catch {}
    onClear()
  }

  const callCount    = logs.filter(l => l.level === 'call').length
  const successCount = logs.filter(l => l.level === 'success').length
  const errorCount   = logs.filter(l => l.level === 'error').length

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 flex flex-col h-full min-h-0 overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-white font-semibold text-sm">Conversation</h2>
          {logs.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-xs font-mono">
              {logs.filter(l => l.level === 'bot' || l.level === 'user').length} messages
            </span>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-1.5">
          {callCount > 0 && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700/50 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />{callCount} Calls
            </span>
          )}
          {successCount > 0 && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700/50 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />{successCount} Done
            </span>
          )}
          {errorCount > 0 && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700/50 text-xs text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400" />{errorCount} Errors
            </span>
          )}
        </div>

        <button
          onClick={handleClear}
          disabled={logs.length === 0}
          className="text-xs text-slate-600 hover:text-slate-400 transition-colors disabled:opacity-30 ml-3"
        >
          Clear
        </button>
      </div>

      {/* Conversation */}
      <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4 flex flex-col gap-3">
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mb-4">
              <span className="text-xl opacity-40">💬</span>
            </div>
            <p className="text-slate-500 text-sm font-medium">No conversation yet</p>
            <p className="text-slate-700 text-xs mt-1.5 max-w-xs">Launch a campaign to see the bot and user messages appear here in real time</p>
          </div>
        ) : (
          <>
            {logs.map((entry, i) => (
              <ConversationEntry key={`${entry.timestamp}-${i}`} entry={entry} />
            ))}
            <div ref={bottomRef} className="h-1" />
          </>
        )}
      </div>
    </div>
  )
}

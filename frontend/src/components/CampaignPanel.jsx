import { useState } from 'react'
import { startCampaign, stopCampaign } from '../api/client.js'

const BOT_OPTIONS = [
  { id: 'simple',         label: 'Simple',        desc: 'One-way broadcast',      icon: '📢' },
  { id: 'interactive',    label: 'Interactive',    desc: 'Yes / No confirmation',  icon: '🔔' },
  { id: 'conversational', label: 'Conversational', desc: 'Full LLM conversation',  icon: '🤖' },
  { id: 'ramadan',        label: 'Ramadan',        desc: 'Seasonal greeting',       icon: '🌙' },
]

const PERSONA_OPTIONS = [
  { id: 'order_update', label: 'Order Updates', desc: 'Cairo Couriers — Sami',  icon: '📦' },
  { id: 'ramadan',      label: 'Ramadan',        desc: 'Greeting — default',     icon: '✨' },
  { id: 'ramadan_v2',   label: 'Ramadan v2',     desc: 'Greeting — Karim',       icon: '🌟' },
]

function ProgressBar({ called, total }) {
  const pct = total === 0 ? 0 : Math.round((called / total) * 100)
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-slate-500">
        <span>{called} of {total} called</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-600 to-emerald-500 rounded-full transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function CampaignPanel({ campaign, contacts, onRefresh }) {
  const [botType,  setBotType]  = useState('conversational')
  const [persona,  setPersona]  = useState('order_update')
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState(null)

  const isRunning = campaign?.status === 'running'
  const total     = contacts.length
  const pending   = contacts.filter(c => c.Called === 'no').length
  const called    = total - pending

  async function handleStart() {
    setLoading(true); setError(null)
    try { await startCampaign({ bot_type: botType, persona }); onRefresh() }
    catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  async function handleStop() {
    setLoading(true); setError(null)
    try { await stopCampaign(); onRefresh() }
    catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">

      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-white font-semibold text-sm">Campaign Control</h2>
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-300 ${
            isRunning
              ? 'bg-emerald-950 border-emerald-800 text-emerald-400'
              : 'bg-slate-800 border-slate-700 text-slate-500'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
            {isRunning ? 'Running' : 'Idle'}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          {[
            { label: 'Total',   value: total,   cls: 'text-slate-300' },
            { label: 'Pending', value: pending,  cls: 'text-amber-400' },
            { label: 'Called',  value: called,   cls: 'text-emerald-400' },
          ].map(s => (
            <div key={s.label} className="bg-slate-800/70 rounded-lg px-3 py-2.5 text-center border border-slate-700/50">
              <p className={`text-xl font-bold tabular-nums ${s.cls}`}>{s.value}</p>
              <p className="text-slate-600 text-xs mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        <ProgressBar called={called} total={total} />
      </div>

      <div className="px-5 py-4 space-y-4">
        {/* Bot type */}
        <div className="space-y-2">
          <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Agent Type</p>
          <div className="grid grid-cols-2 gap-1.5">
            {BOT_OPTIONS.map(opt => (
              <button
                key={opt.id}
                onClick={() => !isRunning && setBotType(opt.id)}
                disabled={isRunning}
                className={`text-left p-3 rounded-lg border transition-all duration-150 group ${
                  botType === opt.id
                    ? 'border-indigo-500/70 bg-indigo-950/80 text-indigo-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                    : 'border-slate-700/60 bg-slate-800/50 text-slate-400 hover:border-slate-600 hover:bg-slate-800'
                } ${isRunning ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-sm">{opt.icon}</span>
                  <p className="font-medium text-xs">{opt.label}</p>
                </div>
                <p className="text-xs opacity-50 leading-tight pl-5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Persona */}
        <div className="space-y-2">
          <p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Persona</p>
          <div className="space-y-1.5">
            {PERSONA_OPTIONS.map(opt => (
              <button
                key={opt.id}
                onClick={() => !isRunning && setPersona(opt.id)}
                disabled={isRunning}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all duration-150 flex items-center gap-3 ${
                  persona === opt.id
                    ? 'border-violet-500/70 bg-violet-950/70 text-violet-300'
                    : 'border-slate-700/60 bg-slate-800/50 text-slate-400 hover:border-slate-600 hover:bg-slate-800'
                } ${isRunning ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <span className="text-base">{opt.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-xs">{opt.label}</p>
                  <p className="text-xs opacity-50 truncate">{opt.desc}</p>
                </div>
                {persona === opt.id && (
                  <span className="text-violet-400 text-xs flex-shrink-0">✓</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-950/60 border border-red-800/60">
            <span className="text-red-400 text-xs flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-red-600 hover:text-red-400 text-xs">✕</button>
          </div>
        )}

        {/* Launch / Stop */}
        {!isRunning ? (
          <button
            onClick={handleStart}
            disabled={loading || pending === 0}
            className="w-full py-2.5 rounded-lg font-semibold text-sm transition-all duration-150
                       bg-indigo-600 hover:bg-indigo-500 text-white
                       disabled:opacity-40 disabled:cursor-not-allowed
                       active:scale-[0.99] flex items-center justify-center gap-2
                       shadow-[0_1px_0_rgba(255,255,255,0.08)_inset]"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : pending === 0 ? (
              'No pending contacts'
            ) : (
              <>
                <span>▶</span>
                <span>Launch Campaign</span>
              </>
            )}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="px-3 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-500 flex items-center justify-between">
              <span>Bot: <span className="text-indigo-400 font-medium">{campaign.bot_type}</span></span>
              <span>Persona: <span className="text-violet-400 font-medium">{campaign.persona}</span></span>
            </div>
            <button
              onClick={handleStop}
              disabled={loading}
              className="w-full py-2.5 rounded-lg font-semibold text-sm transition-all duration-150
                         bg-red-700/80 hover:bg-red-600 text-white border border-red-600/40
                         disabled:opacity-40 active:scale-[0.99]
                         flex items-center justify-center gap-2"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>■</span>
                  <span>Stop Campaign</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

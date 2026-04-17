import { useState } from 'react'
import { createPersona, updatePersona, deletePersona } from '../api/client.js'

const NAME_RE = /^[a-zA-Z0-9_]+$/

export default function PersonaManager({ personas, onRefresh, disabled }) {
  // view: 'list' | 'edit' | 'new'
  const [view,       setView]       = useState('list')
  const [target,     setTarget]     = useState(null)   // persona being edited
  const [editName,   setEditName]   = useState('')
  const [editContent,setEditContent]= useState('')
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState(null)
  const [confirmDel, setConfirmDel] = useState(null)   // name to confirm-delete

  function openEdit(persona) {
    setTarget(persona)
    setEditContent(persona.content)
    setError(null)
    setView('edit')
  }

  function openNew() {
    setTarget(null)
    setEditName('')
    setEditContent('')
    setError(null)
    setView('new')
  }

  function cancel() {
    setView('list')
    setError(null)
    setConfirmDel(null)
  }

  async function handleSave() {
    setLoading(true); setError(null)
    try {
      if (view === 'new') {
        if (!editName.trim()) { setError('Name is required'); setLoading(false); return }
        if (!NAME_RE.test(editName.trim())) { setError('Name must be letters, numbers or underscores only'); setLoading(false); return }
        await createPersona(editName.trim(), editContent)
      } else {
        await updatePersona(target.name, editContent)
      }
      await onRefresh()
      setView('list')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(name) {
    setLoading(true); setError(null)
    try {
      await deletePersona(name)
      await onRefresh()
      setConfirmDel(null)
      if (view !== 'list') setView('list')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  // ── Edit / Create form ──────────────────────────────────────────────────
  if (view === 'edit' || view === 'new') {
    return (
      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
        {/* Form header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-white font-semibold text-sm">
              {view === 'new' ? 'New Persona' : `Edit — ${target.name}`}
            </h2>
            {view === 'edit' && (
              <p className="text-slate-600 text-xs mt-0.5 font-mono">{target.name}.txt</p>
            )}
          </div>
          <button onClick={cancel} className="text-slate-600 hover:text-slate-400 text-xs transition-colors">
            Cancel
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          {/* Name field (new only) */}
          {view === 'new' && (
            <div className="space-y-1.5">
              <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Name</label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                placeholder="e.g. support_agent"
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 text-sm font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors"
              />
              <p className="text-slate-700 text-xs">Letters, numbers and underscores only</p>
            </div>
          )}

          {/* Content textarea */}
          <div className="space-y-1.5">
            <label className="text-slate-500 text-xs font-medium uppercase tracking-wider">
              System Prompt
            </label>
            <p className="text-slate-700 text-xs">
              Use <code className="text-slate-500 bg-slate-800 px-1 rounded">{'{customer_name}'}</code> to insert the contact's name.
            </p>
            <textarea
              value={editContent}
              onChange={e => setEditContent(e.target.value)}
              rows={10}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-slate-200 text-xs font-mono leading-relaxed placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              placeholder="You are a helpful AI assistant..."
            />
          </div>

          {error && (
            <p className="text-red-400 text-xs px-3 py-2 bg-red-950/60 border border-red-800/60 rounded-lg">{error}</p>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={loading}
              className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {loading
                ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : view === 'new' ? 'Create' : 'Save'
              }
            </button>
            {view === 'edit' && (
              <button
                onClick={() => setConfirmDel(target.name)}
                disabled={loading}
                className="px-3 py-2 rounded-lg bg-red-900/40 hover:bg-red-800/60 text-red-400 text-sm border border-red-800/40 transition-colors disabled:opacity-40"
              >
                Delete
              </button>
            )}
          </div>

          {/* Delete confirmation */}
          {confirmDel && (
            <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-red-950/60 border border-red-800/60">
              <p className="text-red-300 text-xs">Delete <span className="font-mono font-bold">{confirmDel}</span>?</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmDel(null)} className="text-slate-500 hover:text-slate-300 text-xs transition-colors">Cancel</button>
                <button onClick={() => handleDelete(confirmDel)} disabled={loading} className="text-red-400 hover:text-red-300 text-xs font-semibold transition-colors disabled:opacity-40">
                  {loading ? '…' : 'Delete'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── List view ───────────────────────────────────────────────────────────
  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <h2 className="text-white font-semibold text-sm">Personas</h2>
          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-xs font-mono">{personas.length}</span>
        </div>
        <button
          onClick={openNew}
          disabled={disabled}
          className="text-xs px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors disabled:opacity-40"
        >
          + New
        </button>
      </div>

      <div className="divide-y divide-slate-800/60">
        {personas.length === 0 ? (
          <div className="px-5 py-6 text-center">
            <p className="text-slate-500 text-sm">No personas yet</p>
            <p className="text-slate-700 text-xs mt-1">Create one to get started</p>
          </div>
        ) : (
          personas.map(p => (
            <div key={p.name} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-800/30 transition-colors group">
              <div className="flex-1 min-w-0">
                <p className="text-slate-200 text-sm font-mono font-medium">{p.name}</p>
                <p className="text-slate-600 text-xs truncate mt-0.5">{p.content.split('\n')[0]}</p>
              </div>
              <button
                onClick={() => openEdit(p)}
                disabled={disabled}
                className="text-xs px-2.5 py-1 rounded-lg border border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200 transition-colors opacity-0 group-hover:opacity-100 disabled:opacity-30"
              >
                Edit
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

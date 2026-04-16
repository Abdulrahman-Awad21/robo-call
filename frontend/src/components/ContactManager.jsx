import { useState } from 'react'
import { addContact, deleteContact, resetContacts } from '../api/client.js'

const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/

function validate(name, phone) {
  if (!name.trim())             return 'Name is required.'
  if (!phone.trim())            return 'Phone number is required.'
  if (!PHONE_REGEX.test(phone)) return 'Invalid phone number — digits, +, spaces, hyphens only.'
  return null
}

function StatusBadge({ called }) {
  return called === 'yes' ? (
    <span className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/60 font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
      Called
    </span>
  ) : (
    <span className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-amber-950 text-amber-400 border border-amber-800/60 font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
      Pending
    </span>
  )
}

export default function ContactManager({ contacts, onRefresh, disabled }) {
  const [name,         setName]         = useState('')
  const [phone,        setPhone]        = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [loading,      setLoading]      = useState(false)
  const [error,        setError]        = useState(null)
  const [confirmReset, setConfirmReset] = useState(false)

  // Only allow digits, +, spaces, hyphens, parentheses in the phone field
  function handlePhoneChange(e) {
    const val = e.target.value.replace(/[^\d\s\+\-()]/g, '')
    setPhone(val)
    setPhoneTouched(true)
  }

  const phoneError = phoneTouched && phone && !PHONE_REGEX.test(phone)
    ? 'Digits, +, spaces and hyphens only'
    : null

  async function handleAdd(e) {
    e.preventDefault()
    const validationError = validate(name, phone)
    if (validationError) { setError(validationError); return }
    setLoading(true); setError(null)
    try {
      await addContact(name.trim(), phone.trim())
      setName(''); setPhone(''); setPhoneTouched(false)
      onRefresh()
    } catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }

  async function handleDelete(contactName) {
    setError(null)
    try { await deleteContact(contactName); onRefresh() }
    catch (err) { setError(err.message) }
  }

  async function handleReset() {
    if (!confirmReset) { setConfirmReset(true); return }
    setConfirmReset(false); setError(null)
    try { await resetContacts(); onRefresh() }
    catch (err) { setError(err.message) }
  }

  const pending = contacts.filter(c => c.Called === 'no').length
  const called  = contacts.filter(c => c.Called === 'yes').length

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 flex flex-col overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <h2 className="text-white font-semibold text-sm">Contacts</h2>
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-800 text-amber-400">{pending} pending</span>
            <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-800 text-emerald-400">{called} called</span>
          </div>
        </div>
        {contacts.some(c => c.Called === 'yes') && (
          <button
            onClick={handleReset}
            disabled={disabled}
            className={`text-xs px-2.5 py-1 rounded-lg border transition-all disabled:opacity-40 ${
              confirmReset
                ? 'border-amber-600 bg-amber-950 text-amber-400 animate-pulse'
                : 'border-slate-700 text-slate-500 hover:border-slate-600 hover:text-slate-300'
            }`}
            onBlur={() => setConfirmReset(false)}
          >
            {confirmReset ? 'Confirm reset?' : '↺ Reset all'}
          </button>
        )}
      </div>

      {/* Add form */}
      <div className="px-5 py-4 border-b border-slate-800/60">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {/* Name field */}
            <div className="flex flex-col gap-1">
              <label className="text-slate-500 text-xs font-medium">Name</label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ahmed"
                disabled={disabled}
                autoComplete="off"
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm
                           text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500
                           focus:ring-1 focus:ring-indigo-500/30 transition-colors
                           disabled:opacity-40 disabled:cursor-not-allowed"
              />
            </div>

            {/* Phone field */}
            <div className="flex flex-col gap-1">
              <label className="text-slate-500 text-xs font-medium">Phone</label>
              <input
                value={phone}
                onChange={handlePhoneChange}
                onBlur={() => setPhoneTouched(true)}
                placeholder="+20100..."
                disabled={disabled}
                autoComplete="off"
                inputMode="tel"
                className={`w-full bg-slate-800 border rounded-lg px-3 py-2 text-sm font-mono
                            text-white placeholder-slate-600 focus:outline-none transition-colors
                            disabled:opacity-40 disabled:cursor-not-allowed ${
                  phoneError
                    ? 'border-red-600 focus:border-red-500 focus:ring-1 focus:ring-red-500/30'
                    : 'border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30'
                }`}
              />
              {phoneError && (
                <p className="text-red-400 text-xs">{phoneError}</p>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-950/60 border border-red-800/60">
              <span className="text-red-400 text-xs flex-1">{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-red-600 hover:text-red-400 text-xs">✕</button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || disabled || !name.trim() || !phone.trim() || !!phoneError}
            className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium
                       rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed
                       active:scale-[0.98] flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span className="text-base leading-none">+</span>
                Add Contact
              </>
            )}
          </button>
        </form>
      </div>

      {/* Contact list */}
      <div className="flex-1 overflow-y-auto max-h-64">
        {contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="text-3xl mb-2 opacity-20">👤</p>
            <p className="text-slate-600 text-sm">No contacts added yet</p>
            <p className="text-slate-700 text-xs mt-1">Use the form above to add your first contact</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-800/60">
            {contacts.map(c => (
              <li
                key={c.Name}
                className="flex items-center justify-between px-5 py-3 hover:bg-slate-800/40 group transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                    c.Called === 'yes'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/50'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    {c.Name.trim()[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{c.Name}</p>
                    <p className="text-slate-500 text-xs font-mono tracking-wide">{c.Phone}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                  <StatusBadge called={c.Called} />
                  <button
                    onClick={() => handleDelete(c.Name)}
                    disabled={disabled}
                    className="w-6 h-6 flex items-center justify-center rounded opacity-0 group-hover:opacity-100
                               text-slate-600 hover:text-red-400 hover:bg-red-950/50 transition-all
                               disabled:pointer-events-none text-xs"
                    title={`Remove ${c.Name}`}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

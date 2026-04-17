import { useState, useEffect, useCallback, useRef } from 'react'
import Header from './components/Header.jsx'
import CampaignPanel from './components/CampaignPanel.jsx'
import ContactManager from './components/ContactManager.jsx'
import PersonaManager from './components/PersonaManager.jsx'
import ActivityFeed from './components/ActivityFeed.jsx'
import { getContacts, getCampaign, getLogs, getPersonas, WS_URL } from './api/client.js'

const POLL_ONLINE  = 5_000   // poll every 5s when backend is up
const POLL_OFFLINE = 10_000  // retry every 10s when backend is down

export default function App() {
  const [contacts,      setContacts]      = useState([])
  const [campaign,      setCampaign]      = useState({ status: 'idle' })
  const [logs,          setLogs]          = useState([])
  const [personas,      setPersonas]      = useState([])
  const [wsConnected,   setWsConnected]   = useState(false)
  const [backendOnline, setBackendOnline] = useState(null)

  const wsRef        = useRef(null)
  const pollRef      = useRef(null)
  const onlineRef    = useRef(null) // mirror of backendOnline for use inside closures

  // ── Loaders ───────────────────────────────────────────────────────────────

  const loadContacts = useCallback(async () => {
    try { setContacts(await getContacts()) } catch {}
  }, [])

  const loadLogs = useCallback(async () => {
    try { setLogs(await getLogs()) } catch {}
  }, [])

  const loadPersonas = useCallback(async () => {
    try { setPersonas(await getPersonas()) } catch {}
  }, [])

  // Returns true if backend responded, false if not
  const loadCampaign = useCallback(async () => {
    try {
      setCampaign(await getCampaign())
      return true
    } catch {
      return false
    }
  }, [])

  const refreshAll = useCallback(() => {
    loadContacts()
    loadCampaign()
  }, [loadContacts, loadCampaign])

  // ── Adaptive polling ──────────────────────────────────────────────────────
  // When backend is up   → poll campaign every 5s
  // When backend is down → retry every 10s; on first success reload everything

  const startPolling = useCallback((interval) => {
    clearInterval(pollRef.current)
    pollRef.current = setInterval(async () => {
      const ok = await loadCampaign()

      if (ok && !onlineRef.current) {
        // Backend just came back online
        onlineRef.current = true
        setBackendOnline(true)
        loadContacts()
        loadLogs()
        loadPersonas()
        startPolling(POLL_ONLINE)
      } else if (!ok && onlineRef.current) {
        // Backend just went offline
        onlineRef.current = false
        setBackendOnline(false)
        startPolling(POLL_OFFLINE)
      }
    }, interval)
  }, [loadCampaign, loadContacts, loadLogs, loadPersonas])

  // ── WebSocket ─────────────────────────────────────────────────────────────

  useEffect(() => {
    let reconnectTimer = null
    let destroyed = false

    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => { if (!destroyed) setWsConnected(true) }

      ws.onmessage = (event) => {
        if (destroyed) return
        const msg = JSON.parse(event.data)
        if (msg.type === 'log') {
          const { type, ...entry } = msg
          setLogs(prev => [...prev, entry])
        } else if (msg.type === 'contacts_updated') {
          loadContacts()
        } else if (msg.type === 'campaign_updated') {
          loadCampaign()
        }
      }

      ws.onclose = () => {
        if (destroyed) return
        setWsConnected(false)
        reconnectTimer = setTimeout(connect, 3000)
      }

      ws.onerror = () => ws.close()
    }

    connect()
    return () => {
      destroyed = true
      clearTimeout(reconnectTimer)
      wsRef.current?.close()
    }
  }, [loadContacts, loadCampaign])

  // ── Boot: probe once, then start the right polling rate ───────────────────

  useEffect(() => {
    async function boot() {
      // Single initial probe — determines online/offline
      const ok = await loadCampaign()
      onlineRef.current = ok
      setBackendOnline(ok)

      if (ok) {
        loadContacts()
        loadLogs()
        loadPersonas()
        startPolling(POLL_ONLINE)
      } else {
        startPolling(POLL_OFFLINE)
      }
    }

    boot()
    return () => clearInterval(pollRef.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      <Header campaign={campaign} wsConnected={wsConnected} />

      {backendOnline === false && (
        <div className="flex items-center justify-center gap-3 px-4 py-3 bg-red-950/80 border-b border-red-800/60 text-sm">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
          <span className="text-red-300">
            Backend unreachable —{' '}
            <code className="font-mono text-red-200 text-xs bg-red-900/60 px-1.5 py-0.5 rounded">
              uvicorn backend.app.main:app --port 5000
            </code>
            {' '}· retrying every 10s
          </span>
        </div>
      )}

      <main className="flex-1 p-4 md:p-6 grid grid-cols-1 lg:grid-cols-5 gap-4 min-h-0">
        <div className="lg:col-span-2 flex flex-col gap-4 overflow-y-auto">
          <CampaignPanel
            campaign={campaign}
            contacts={contacts}
            personas={personas}
            onRefresh={refreshAll}
          />
          <PersonaManager
            personas={personas}
            onRefresh={loadPersonas}
            disabled={campaign?.status === 'running'}
          />
          <ContactManager
            contacts={contacts}
            onRefresh={loadContacts}
            disabled={campaign?.status === 'running'}
          />
        </div>

        <div className="lg:col-span-3 flex flex-col min-h-[500px] lg:min-h-0">
          <ActivityFeed
            logs={logs}
            onClear={() => setLogs([])}
          />
        </div>
      </main>
    </div>
  )
}

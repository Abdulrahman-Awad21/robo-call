// Direct connection to the backend — no Vite proxy needed (CORS is open)
const BASE = 'http://localhost:5000'
export const WS_URL = 'ws://localhost:5000/ws'

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Request failed')
  }
  if (res.status === 204) return null
  return res.json()
}

// Contacts
export const getContacts   = ()            => req('/api/contacts')
export const addContact    = (Name, Phone) => req('/api/contacts',        { method: 'POST',   body: JSON.stringify({ Name, Phone, Called: 'no' }) })
export const deleteContact = (name)        => req('/api/contacts/delete', { method: 'POST',   body: JSON.stringify({ name }) })
export const resetContacts = ()            => req('/api/contacts/reset',  { method: 'POST' })

// Campaign
export const getCampaign   = ()       => req('/api/campaign')
export const startCampaign = (config) => req('/api/campaign/start', { method: 'POST', body: JSON.stringify(config) })
export const stopCampaign  = ()       => req('/api/campaign/stop',  { method: 'POST' })

// Logs
export const getLogs   = () => req('/api/logs')
export const clearLogs = () => req('/api/logs', { method: 'DELETE' })

// Personas
export const getPersonas    = ()                    => req('/api/personas')
export const createPersona  = (name, content)       => req('/api/personas',        { method: 'POST',   body: JSON.stringify({ name, content }) })
export const updatePersona  = (name, content)       => req(`/api/personas/${name}`, { method: 'PUT',    body: JSON.stringify({ content }) })
export const deletePersona  = (name)                => req(`/api/personas/${name}`, { method: 'DELETE' })

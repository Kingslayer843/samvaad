export type Message = { id: number; sender: 'customer' | 'business'; text: string; owner_text: string; is_voice: boolean; audio: string | null }
export type Conversation = { id: number; channel: string; customer_name: string; language: string; intent: string; draft_owner: string | null; messages: Message[] }
export type Lead = { id: number; conversation_id: number; name: string | null; phone: string | null; interest: string | null }
export type Appointment = { id: number; conversation_id: number; when_text: string | null; status: 'pending' | 'approved' | 'declined' }
export type State = { mock: boolean; business: { name: string; profile: string; owner_language: string }; conversations: Conversation[]; leads: Lead[]; appointments: Appointment[] }

export async function api<T = unknown>(path: string, method = 'GET', body?: object | FormData): Promise<T> {
  const form = body instanceof FormData
  const res = await fetch('/api' + path, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body && JSON.stringify(body),
  }).catch(() => {
    throw new Error('Cannot reach the server. Is the backend running?')
  })
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${res.status}). Is the backend running?`)
  }
  return res.json()
}

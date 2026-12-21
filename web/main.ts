import { createChat } from './chat.ts'
import { renderMessage } from './render.ts'
import { configOk, getSession, onAuthChange, sendMagicLink, sendToAgent, signOut } from './auth.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const screens = ['config', 'login', 'app'].map((id) => $(id))
function show(id: string) {
  screens.forEach((s) => (s.hidden = s.id !== id))
  $('new').hidden = $('logout').hidden = id !== 'app'
}

const chat = createChat(sendToAgent)
let busy = false

function draw() {
  const list = $('list')
  list.innerHTML = ''
  for (const m of chat.messages) {
    const d = document.createElement('div')
    d.className = 'msg ' + m.role + (m.notice ? ' notice' : '')
    if (m.notice) d.textContent = m.content
    else d.innerHTML = renderMessage(m.content)
    list.appendChild(d)
  }
  if (busy) {
    const d = document.createElement('div')
    d.className = 'msg assistant wait'
    d.textContent = 'Calculando…'
    list.appendChild(d)
  }
  list.scrollTop = list.scrollHeight
  $<HTMLButtonElement>('send').disabled = busy
}

async function submit() {
  const input = $<HTMLTextAreaElement>('text')
  const text = input.value.trim()
  if (!text || busy) return
  input.value = ''
  busy = true
  const p = chat.ask(text)
  draw()
  await p
  busy = false
  draw()
  input.focus()
}

function start() {
  if (!configOk) { show('config'); return }
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const email = $<HTMLInputElement>('email').value.trim()
    const msg = $('login-msg')
    msg.textContent = 'Enviando…'
    const err = await sendMagicLink(email)
    msg.textContent = err ? 'Erro: ' + err : 'Link enviado. Abra o e-mail neste aparelho.'
  })
  $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); void submit() })
  $('new').addEventListener('click', () => { chat.reset(); draw() })
  $('logout').addEventListener('click', async () => { chat.reset(); await signOut() })
  const apply = (signedIn: boolean) => { if (!signedIn) chat.reset(); show(signedIn ? 'app' : 'login'); draw() }
  onAuthChange(apply)
  void getSession().then((s) => apply(Boolean(s)))
}

start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}) })
}

import { expect, test } from 'vitest'
import { renderMessage } from '../web/render.ts'

test('escapa HTML', () => {
  const out = renderMessage('<script>alert(1)</script> & "x"')
  expect(out).not.toContain('<script>')
  expect(out).toContain('&lt;script&gt;')
  expect(out).toContain('&amp;')
})
test('negrito', () => { expect(renderMessage('a **b** c')).toBe('a <strong>b</strong> c') })
test('quebras de linha', () => { expect(renderMessage('a\nb')).toBe('a<br>b') })
test('negrito não reabre HTML injetado', () => {
  expect(renderMessage('**<img src=x onerror=1>**')).toBe('<strong>&lt;img src=x onerror=1&gt;</strong>')
})

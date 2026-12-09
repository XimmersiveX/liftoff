import { describe, expect, it } from 'vitest'
import { findSecrets } from '../scripts/lib/secrets.ts'

// Keys are assembled at run time so no key-shaped string sits in the repo.
const x = (n: number) => 'x'.repeat(n)
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const jwt = (payload: object) => [b64({ alg: 'HS256', typ: 'JWT' }), b64(payload), x(30)].join('.')

describe('findSecrets', () => {
  it('finds secret keys and says where', () => {
    const found = findSecrets({
      'a.js': `const k = "${['sk', 'ant', x(48)].join('-')}"`,
      'b.js': `stripe("${['sk', 'live', x(24)].join('_')}")`,
      'c.js': `const t = "${['ghp', x(36)].join('_')}"`,
    })
    expect([...found.keys()]).toEqual(['an Anthropic API key', 'a Stripe secret key', 'a GitHub token'])
    expect(found.get('a GitHub token')).toEqual(['c.js'])
  })
  it('tells a Supabase service_role key from the public anon key', () => {
    expect([...findSecrets({ 'db.js': `createClient(url, "${jwt({ role: 'service_role' })}")` }).keys()]).toEqual(['a Supabase service_role key'])
    expect(findSecrets({ 'db.js': `createClient(url, "${jwt({ role: 'anon' })}")` }).size).toBe(0)
  })
  it('leaves Firebase web config and publishable keys alone', () => {
    expect(findSecrets({ 'fb.js': `const firebaseConfig = { apiKey: "${'AIza' + x(35)}" }` }).size).toBe(0)
    expect(findSecrets({ 'pay.js': `Stripe("${['pk', 'live', x(24)].join('_')}")` }).size).toBe(0)
  })
  it('skips package files and class names', () => {
    expect(findSecrets({ 'package-lock.json': `"${['sk', 'ant', x(48)].join('-')}"`, 'x.css': '.task-list-item-checkbox {}' }).size).toBe(0)
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readApiJson } from '../lib/client-api.ts'

test('non-JSON API failures report the HTTP status instead of a JSON parser exception', async () => {
  await assert.rejects(
    readApiJson(new Response('Internal Server Error', { status: 500, headers: { 'Content-Type': 'text/plain' } })),
    /unexpected response \(HTTP 500\)/,
  )
})

test('invalid JSON responses are reported explicitly and valid error JSON remains readable', async () => {
  await assert.rejects(
    readApiJson(new Response('{broken', { status: 500, headers: { 'Content-Type': 'application/json' } })),
    /invalid data \(HTTP 500\)/,
  )
  assert.deepEqual(
    await readApiJson(new Response(JSON.stringify({ error: 'Farmer sign-in is required.' }), { status: 401, headers: { 'Content-Type': 'application/json' } })),
    { error: 'Farmer sign-in is required.' },
  )
})

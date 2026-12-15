import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { client } from '@/api/client'
const adapter = client.defaults.adapter
afterEach(() => {
  cleanup()
  client.defaults.adapter = adapter
  sessionStorage.clear()
})

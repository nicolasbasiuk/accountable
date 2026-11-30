import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { followTheme, setMode, storedMode, useMode } from './mode'

const KEY = 'accountable-mode'
const mark = () => document.documentElement.dataset.mode

/** A device with a light or dark setting that can change, as `matchMedia` reports it. */
function device(dark: boolean) {
  const target = new EventTarget()
  const media = {
    matches: dark,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  }
  vi.stubGlobal('matchMedia', () => media)
  return (nowDark: boolean) => {
    media.matches = nowDark
    target.dispatchEvent(new Event('change'))
  }
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.mode
  device(false)
})

afterEach(() => {
  vi.restoreAllMocks()
})

test('light by default, dark and system are kept, and a dark stored before system existed is still dark', () => {
  expect(storedMode()).toBe('light')
  localStorage.setItem(KEY, 'blue')
  expect(storedMode()).toBe('light')
  localStorage.setItem(KEY, 'dark')
  expect(storedMode()).toBe('dark')
  setMode('system')
  expect(localStorage.getItem(KEY)).toBe('system')
  expect(storedMode()).toBe('system')
  setMode('light')
  expect(localStorage.getItem(KEY)).toBe('light')
  expect(mark()).toBeUndefined()
})

test("system follows the device's setting and switches the moment the device does", () => {
  const change = device(true)
  const stop = followTheme()
  const { result } = renderHook(() => useMode())
  act(() => setMode('system'))
  expect(mark()).toBe('dark')
  expect(result.current).toBe('system')

  act(() => change(false))
  expect(mark()).toBeUndefined()
  act(() => change(true))
  expect(mark()).toBe('dark')

  // A fixed choice ignores the device.
  setMode('light')
  act(() => change(true))
  expect(mark()).toBeUndefined()
  stop()
})

test("a change in another tab switches this one and tells what's listening", () => {
  const stop = followTheme()
  const { result } = renderHook(() => useMode())
  expect(result.current).toBe('light')

  // The other tab stores its choice, and this one hears of it.
  act(() => {
    localStorage.setItem(KEY, 'dark')
    window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: 'dark' }))
  })
  expect(mark()).toBe('dark')
  expect(result.current).toBe('dark')

  act(() => {
    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
  })
  expect(mark()).toBeUndefined()
  expect(result.current).toBe('light')
  stop()
})

test('when the browser refuses storage, it stays light and nothing throws', () => {
  const refuse = () => {
    throw new DOMException('Refused', 'SecurityError')
  }
  const reading = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
  const writing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
  expect(storedMode()).toBe('light')
  expect(() => followTheme()()).not.toThrow()
  expect(() => setMode('dark')).not.toThrow()
  expect(reading).toHaveBeenCalled()
  expect(writing).toHaveBeenCalled()
  // Not kept, but shown until the page closes.
  expect(mark()).toBe('dark')
})

import { describe, expect, it } from 'vitest'
import { formatShortcut, matchesShortcut, type ShortcutPlatform } from './keyboardShortcuts'

function keyboardEvent(
  overrides: Partial<KeyboardEvent> & { key: string },
): KeyboardEvent {
  const { key, ...eventOverrides } = overrides

  return {
    altKey: false,
    ctrlKey: false,
    isComposing: false,
    key,
    metaKey: false,
    shiftKey: false,
    ...eventOverrides,
  } as KeyboardEvent
}

describe('keyboardShortcuts', () => {
  it('matches Ctrl shortcuts on Windows and rejects Command', () => {
    const platform: ShortcutPlatform = 'windows'

    expect(matchesShortcut(keyboardEvent({ key: 's', ctrlKey: true }), { key: 's' }, platform)).toBe(true)
    expect(matchesShortcut(keyboardEvent({ key: 's', metaKey: true }), { key: 's' }, platform)).toBe(false)
  })

  it('matches Command shortcuts on macOS and rejects Ctrl', () => {
    const platform: ShortcutPlatform = 'macos'

    expect(matchesShortcut(keyboardEvent({ key: 's', metaKey: true }), { key: 's' }, platform)).toBe(true)
    expect(matchesShortcut(keyboardEvent({ key: 's', ctrlKey: true }), { key: 's' }, platform)).toBe(false)
  })

  it('distinguishes save from save-as shortcuts and ignores composing input', () => {
    expect(
      matchesShortcut(keyboardEvent({ key: 's', ctrlKey: true }), { key: 's', shiftKey: true }, 'windows'),
    ).toBe(false)
    expect(
      matchesShortcut(
        keyboardEvent({ key: 's', ctrlKey: true, shiftKey: true }),
        { key: 's', shiftKey: true },
        'windows',
      ),
    ).toBe(true)
    expect(
      matchesShortcut(
        keyboardEvent({ key: 's', ctrlKey: true, isComposing: true }),
        { key: 's' },
        'windows',
      ),
    ).toBe(false)
    expect(matchesShortcut(keyboardEvent({ key: 's', ctrlKey: true, keyCode: 229 }), { key: 's' }, 'windows')).toBe(false)
  })

  it('matches explicit Alt or Option chords without accepting AltGraph or changing ordinary copy', () => {
    const plain = { key: 'c', altKey: true }
    const windows = keyboardEvent({ key: 'c', ctrlKey: true, altKey: true })
    const mac = keyboardEvent({ key: 'ç', code: 'KeyC', metaKey: true, altKey: true })
    expect(matchesShortcut(windows, plain, 'windows')).toBe(true)
    expect(matchesShortcut(mac, plain, 'macos')).toBe(true)
    expect(matchesShortcut(windows, { key: 'c' }, 'windows')).toBe(false)
    expect(matchesShortcut(keyboardEvent({ key: 'c', ctrlKey: true, altKey: true, getModifierState: () => true }), plain, 'windows')).toBe(false)
    expect(formatShortcut(plain, 'windows')).toBe('Ctrl+Alt+C')
    expect(formatShortcut(plain, 'macos')).toBe('Command+Option+C')
  })
})

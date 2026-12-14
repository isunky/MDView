import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTransientToast } from '../../hooks/useTransientToast'
import { Toast } from './Toast'

describe('Toast', () => {
  it('renders an app toast as a status element', () => {
    render(
      <Toast label="Notification" placement="app" showPreviewLayer={false}>
        Saved
      </Toast>,
    )

    const toast = screen.getByRole('status', { name: 'Notification' })
    expect(toast).toHaveTextContent('Saved')
    expect(toast).toHaveClass('toast')
    expect(toast).toHaveClass('toast--app')
    expect(toast.parentElement).not.toHaveClass('toast-layer')
  })

  it('renders a preview toast inside the preview layer', () => {
    render(
      <Toast label="Notification" placement="preview" showPreviewLayer>
        110%
      </Toast>,
    )

    const toast = screen.getByRole('status', { name: 'Notification' })
    expect(toast).toHaveTextContent('110%')
    expect(toast).toHaveClass('toast')
    expect(toast).not.toHaveClass('toast--app')
    expect(toast.parentElement).toHaveClass('toast-layer')
  })

  it('hides a preview toast when the preview layer is not shown', () => {
    render(
      <Toast label="Notification" placement="preview" showPreviewLayer={false}>
        110%
      </Toast>,
    )

    expect(screen.queryByRole('status', { name: 'Notification' })).not.toBeInTheDocument()
  })
})

describe('notification lifetime', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([['success', 1800], ['info', 2000], ['warning', 4000], ['error', 6000]] as const)(
    'dismisses %s after %i ms', (kind, delay) => {
      vi.useFakeTimers()
      const dismiss = vi.fn()
      render(<Toast label="Notification" id={1} kind={kind} onDismiss={dismiss}>Message</Toast>)
      act(() => vi.advanceTimersByTime(delay - 1))
      expect(dismiss).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(1))
      expect(dismiss).toHaveBeenCalledWith(1)
    },
  )

  it('pauses actionable results on hover or focus and supports manual dismissal', () => {
    vi.useFakeTimers()
    const dismiss = vi.fn()
    render(<Toast label="Notification" id={2} kind="success" actions={<button>Open</button>}
      onDismiss={dismiss} closeLabel="Dismiss">Exported</Toast>)
    const toast = screen.getByRole('status')
    act(() => vi.advanceTimersByTime(3500))
    fireEvent.mouseEnter(toast)
    act(() => vi.advanceTimersByTime(7000))
    fireEvent.focus(screen.getByText('Open'))
    fireEvent.mouseLeave(toast)
    act(() => vi.advanceTimersByTime(7000))
    expect(dismiss).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('Dismiss'))
    expect(dismiss).toHaveBeenCalledWith(2)
  })

  it('refreshes duplicates without overwriting zoom or another export path', () => {
    const { result } = renderHook(useTransientToast)
    act(() => {
      result.current.showPreviewToast('110%')
      result.current.showAppToast('Saved', 'success')
      result.current.showAppToast('Saved', 'success')
      result.current.showAppToast('Exported', 'success', 'one.html')
      result.current.showAppToast('Exported', 'success', 'two.html')
    })
    expect(result.current.toasts.map(item => item.path)).toEqual([undefined, 'one.html', 'two.html'])
    expect(result.current.zoom?.message).toBe('110%')
  })
})

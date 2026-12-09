import { describe, expect, it } from 'vitest'
import { resolveBounds, type WindowState } from '../../src/main/window-state'

const FALLBACK = { width: 1280, height: 820 }
const MINIMUM = { width: 960, height: 600 }
const LAPTOP = { x: 0, y: 25, width: 1512, height: 920 }
const EXTERNAL = { x: 1512, y: 0, width: 2560, height: 1440 }

const saved = (state: Partial<WindowState>): WindowState => ({
  x: 100,
  y: 100,
  width: 1400,
  height: 900,
  maximized: false,
  ...state,
})

describe('resolveBounds', () => {
  it('reopens the window where it was left on a connected screen', () => {
    const state = saved({ x: 1700, y: 80, width: 1800, height: 1200, maximized: true })
    expect(resolveBounds(state, [LAPTOP, EXTERNAL], FALLBACK, MINIMUM)).toEqual({
      bounds: { x: 1700, y: 80, width: 1800, height: 1200 },
      maximized: true,
    })
    // Only the title bar is left on the upper of two stacked screens.
    const lower = { x: 0, y: 945, width: 1512, height: 920 }
    const straddling = saved({ y: 900 })
    expect(resolveBounds(straddling, [LAPTOP, lower], FALLBACK, MINIMUM).bounds).toMatchObject({
      x: 100,
      y: 900,
    })
  })

  it('centres the default window when the saved screen is gone or the title bar is out of reach', () => {
    const onUnplugged = saved({ x: 1700, y: 80 })
    expect(resolveBounds(onUnplugged, [LAPTOP], FALLBACK, MINIMUM).bounds).toEqual(FALLBACK)
    const aboveTheScreen = saved({ y: -400 })
    expect(resolveBounds(aboveTheScreen, [LAPTOP], FALLBACK, MINIMUM).bounds).toEqual(FALLBACK)
    expect(resolveBounds(null, [LAPTOP], FALLBACK, MINIMUM).bounds).toEqual(FALLBACK)
  })

  it('fits a window saved on a larger screen and never goes below the minimum', () => {
    const large = saved({ width: 2400, height: 1300 })
    expect(resolveBounds(large, [LAPTOP], FALLBACK, MINIMUM).bounds).toMatchObject({
      width: 1512,
      height: 920,
    })
    const tiny = saved({ width: 300, height: 200 })
    expect(resolveBounds(tiny, [LAPTOP], FALLBACK, MINIMUM).bounds).toMatchObject(MINIMUM)
  })
})

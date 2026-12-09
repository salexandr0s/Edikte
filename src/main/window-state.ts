import fs from 'node:fs'
import { z } from 'zod'
import type { BrowserWindow, Rectangle } from 'electron'
import { log } from './log'

const WindowStateSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  maximized: z.boolean(),
})
export type WindowState = z.infer<typeof WindowStateSchema>

export interface WindowSize {
  width: number
  height: number
}

export interface RestoredWindow {
  /** Without `x` and `y` the system centres the window. */
  bounds: { x?: number; y?: number; width: number; height: number }
  maximized: boolean
}

/** The strip at the top of the window that the user drags it by. */
const TITLE_BAR_PX = 32
/** How much of that strip must lie on a screen for the saved position to be used. */
const MIN_GRAB = { width: 120, height: 16 }
const SAVE_DELAY_MS = 500

function overlap(a: Rectangle, b: Rectangle): WindowSize {
  return {
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)),
  }
}

/**
 * Where the window opens. The saved position is used only while it still lies
 * on a connected screen with its title bar in reach: a window saved on a
 * monitor that is now unplugged would otherwise open where nobody can get to it.
 */
export function resolveBounds(
  stored: WindowState | null,
  workAreas: Rectangle[],
  fallback: WindowSize,
  minimum: WindowSize,
): RestoredWindow {
  if (stored === null) return { bounds: fallback, maximized: false }
  const titleBar = { ...stored, height: TITLE_BAR_PX }
  const reachable = workAreas.some((area) => {
    const grab = overlap(titleBar, area)
    return grab.width >= MIN_GRAB.width && grab.height >= MIN_GRAB.height
  })
  // The screen that shows most of the window sets the largest size it may open at.
  const [screen] = workAreas
    .map((area) => ({ area, visible: overlap(stored, area) }))
    .sort(
      (left, right) =>
        right.visible.width * right.visible.height - left.visible.width * left.visible.height,
    )
    .map(({ area }) => area)
  if (!reachable || screen === undefined) {
    return { bounds: fallback, maximized: stored.maximized }
  }
  return {
    bounds: {
      x: stored.x,
      y: stored.y,
      width: Math.max(minimum.width, Math.min(stored.width, screen.width)),
      height: Math.max(minimum.height, Math.min(stored.height, screen.height)),
    },
    maximized: stored.maximized,
  }
}

/** Null when nothing was saved yet or the file is damaged; the window then opens at its default. */
export function readWindowState(file: string): WindowState | null {
  try {
    return WindowStateSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')))
  } catch {
    return null
  }
}

/**
 * Saves the window's size and position shortly after each change and once more
 * when it closes. `maximized` is the state the window was opened in.
 */
export function trackWindowState(window: BrowserWindow, file: string, maximized: boolean): void {
  let timer: NodeJS.Timeout | null = null
  const save = (): void => {
    timer = null
    if (window.isDestroyed()) return
    // A minimized window does not report that it was maximized, so the last answer stands.
    if (!window.isMinimized()) maximized = window.isMaximized()
    // The bounds the window returns to, also while it is maximized or full screen.
    const state: WindowState = { ...window.getNormalBounds(), maximized }
    try {
      fs.writeFileSync(file, JSON.stringify(state))
    } catch (error) {
      log.warn('window', 'The window size and position were not saved', error)
    }
  }
  const saveSoon = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(save, SAVE_DELAY_MS)
  }
  window.on('resize', saveSoon)
  window.on('move', saveSoon)
  window.on('close', () => {
    if (timer !== null) clearTimeout(timer)
    save()
  })
}

import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import type { MasterJson } from '../types/master'

interface TrackingPlanStore {
  master: MasterJson | null

  setMaster: (master: MasterJson | null) => void
  reset: () => void
}

export const useTrackingPlanStore = create<TrackingPlanStore>()(
  devtools(
    (set) => ({
      master: null,

      setMaster: (master) => {
        set({ master }, false, 'setMaster')
      },

      reset: () => {
        set({ master: null }, false, 'reset')
      },
    }),
    { name: 'tracking-plan-store' }
  )
)

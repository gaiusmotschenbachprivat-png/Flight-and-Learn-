// The learner's passenger profile – entered once, kept permanently in LocalStorage.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export interface Profile {
  firstName: string
  lastName: string
  birthDate: string // yyyy-mm-dd
}

interface ProfileState {
  profile: Profile | null
  setProfile: (p: Profile) => void
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      profile: null,
      setProfile: (profile) => set({ profile }),
    }),
    { name: 'wfe-profile-v1', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)

/** Migrate the passenger of an older saved journey into the permanent profile (one-off). */
try {
  const old = localStorage.getItem('wfe-journey-v1')
  if (old && !useProfile.getState().profile) {
    const p = JSON.parse(old)?.state?.passenger
    if (p?.firstName && p?.lastName && p?.birthDate) useProfile.getState().setProfile({ firstName: p.firstName, lastName: p.lastName, birthDate: p.birthDate })
  }
  localStorage.removeItem('wfe-journey-v1')
} catch {
  /* storage unavailable – nothing to migrate */
}

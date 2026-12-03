import type { FlightPhase } from '../types'

export interface PhaseInfo {
  label: string
  short: string
  description: string
  seatbelt: boolean
}

export const PHASES: Record<FlightPhase, PhaseInfo> = {
  PREFLIGHT: { label: 'Vor dem Abflug', short: 'PRE', description: 'Türen geschlossen, Freigabe ausstehend.', seatbelt: true },
  PUSHBACK: { label: 'Pushback', short: 'PUSH', description: 'Der Schlepper schiebt das Flugzeug vom Gate, Triebwerke werden gestartet.', seatbelt: true },
  TAXI_OUT: { label: 'Rollen zur Startbahn', short: 'TAXI', description: 'Das Flugzeug rollt über die Rollwege zur zugewiesenen Startbahn.', seatbelt: true },
  TAKEOFF_ROLL: { label: 'Startlauf', short: 'T/O', description: 'Startschub gesetzt – Beschleunigung auf der Piste bis zur Rotationsgeschwindigkeit.', seatbelt: true },
  LIFTOFF: { label: 'Abheben', short: 'LIFT', description: 'Rotation, Abheben und Anfangssteigflug, Fahrwerk wird eingefahren.', seatbelt: true },
  CLIMB: { label: 'Steigflug', short: 'CLB', description: 'Steigflug auf die Reiseflughöhe, Beschleunigung auf Reisegeschwindigkeit.', seatbelt: true },
  CRUISE: { label: 'Reiseflug', short: 'CRZ', description: 'Konstante Reiseflughöhe und -geschwindigkeit entlang der Großkreisroute.', seatbelt: false },
  DESCENT: { label: 'Sinkflug', short: 'DES', description: 'Leerlaufsinkflug vom Top of Descent in Richtung Zielflughafen.', seatbelt: true },
  APPROACH: { label: 'Landeanflug', short: 'APP', description: 'ILS-Anflug auf dem 3°-Gleitpfad, Klappen und Fahrwerk ausgefahren.', seatbelt: true },
  LANDING: { label: 'Landung', short: 'LDG', description: 'Abfangen, Aufsetzen und Ausrollen mit Schubumkehr und Bremsen.', seatbelt: true },
  TAXI_IN: { label: 'Rollen zum Gate', short: 'TAXI', description: 'Das Flugzeug rollt von der Landebahn zur Parkposition.', seatbelt: true },
  ARRIVED: { label: 'Angekommen', short: 'ARR', description: 'Parkposition erreicht, Triebwerke abgestellt.', seatbelt: false },
}

/** The ten operational phases shown on the timeline. */
export const TIMELINE_PHASES: FlightPhase[] = [
  'PUSHBACK',
  'TAXI_OUT',
  'TAKEOFF_ROLL',
  'LIFTOFF',
  'CLIMB',
  'CRUISE',
  'DESCENT',
  'APPROACH',
  'LANDING',
  'TAXI_IN',
]

export const isAirborne = (p: FlightPhase) => p === 'LIFTOFF' || p === 'CLIMB' || p === 'CRUISE' || p === 'DESCENT' || p === 'APPROACH'
export const isArrivalPhase = (p: FlightPhase) => p === 'APPROACH' || p === 'LANDING' || p === 'TAXI_IN' || p === 'ARRIVED'

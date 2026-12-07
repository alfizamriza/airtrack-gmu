"use client"

import * as React from "react"

// Panel tab tetap ter-mount (keepMounted). Context ini memberi tahu panel apakah
// sedang terlihat, supaya scanner di tab tersembunyi terkunci dan kameranya mati.
const PanelActiveContext = React.createContext(true)

export const PanelActiveProvider = PanelActiveContext.Provider

export function usePanelActive(): boolean {
  return React.useContext(PanelActiveContext)
}

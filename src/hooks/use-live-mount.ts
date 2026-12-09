"use client"

import * as React from "react"

// true hanya selama komponen benar-benar tampil.
// Next menyimpan halaman yang ditinggalkan di <Activity>: efek dibersihkan saat disembunyikan
// dan dijalankan lagi saat tampil, tanpa membuat ulang state. Leaflet tidak bisa dipasang
// dua kali di elemen yang sama ("Map container is being reused"), jadi peta hanya dirender
// saat nilai ini true: dilepas saat halaman disembunyikan, dibuat baru saat tampil lagi.
export function useLiveMount(): boolean {
  const [live, setLive] = React.useState(false)
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sengaja: mengikuti siklus tampil/sembunyi
    setLive(true)
    return () => setLive(false)
  }, [])
  return live
}

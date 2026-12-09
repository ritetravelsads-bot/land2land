"use client"

import { useEffect, useState } from "react"
import OfflineConnectionScreen from "@/components/mobile/offline-connection-screen"

export default function ConnectivityRecoveryController() {
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    let checking = false

    const checkReachability = async () => {
      if (checking || document.visibilityState !== "visible") return
      if (navigator.onLine === false) {
        setOffline(true)
        return
      }

      checking = true
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 5000)
      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        })
        if (!response.ok) setOffline(true)
      } catch {
        setOffline(true)
      } finally {
        window.clearTimeout(timeout)
        checking = false
      }
    }
    const handleOffline = () => setOffline(true)

    void checkReachability()
    window.addEventListener("offline", handleOffline)
    window.addEventListener("focus", checkReachability)
    document.addEventListener("visibilitychange", checkReachability)

    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("focus", checkReachability)
      document.removeEventListener("visibilitychange", checkReachability)
    }
  }, [])

  return <OfflineConnectionScreen active={offline} overlay />
}

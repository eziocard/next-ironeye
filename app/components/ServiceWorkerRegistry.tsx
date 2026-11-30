'use client'

import { useEffect } from 'react'

export default function ServiceWorkerRegistry() {
  useEffect(() => {
    navigator.serviceWorker
      .register('/react-py-sw.js')
      .then((registration) =>
        console.log(
          'Service Worker registration successful with scope: ',
          registration.scope
        )
      )
      .catch((err) =>
        console.log('Service Worker registration failed: ', err)
      )
  }, [])

  return null
}

'use client'

import { PythonProvider } from 'react-py'
import Codeblock from './components/Codeblock'
import ServiceWorkerRegistry from './components/ServiceWorkerRegistry'

export default function Home() {
  return (
    <PythonProvider packages={{ official: ['pyodide-http','numpy'],micropip:['pymycobot==3.9.0'] }}>
      <ServiceWorkerRegistry />
      <main className="h-dvh w-full overflow-hidden">
        <Codeblock/>
      </main>
    </PythonProvider>
  )
}

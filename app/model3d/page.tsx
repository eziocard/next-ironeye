'use client'

import Codeblock from '@/components/Codeblock'
import ServiceWorkerRegistry from '@/components/ServiceWorkerRegistry'
import { PythonProvider } from 'react-py'



export default function Page() {
  return (
    <PythonProvider packages={{ official: ['pyodide-http','numpy'],micropip:['pymycobot==3.9.0'] }}>
      <ServiceWorkerRegistry />
      <main className="h-dvh w-full overflow-hidden">
        <Codeblock/>
      </main>
    </PythonProvider>
  );
}
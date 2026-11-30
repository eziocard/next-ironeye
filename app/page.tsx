'use client';

import { useRouter } from 'next/navigation';

export default function Home() {
  const router = useRouter();

  const openModel3D = () => {
    router.push('/model3d');
  };

  return (
    <main className="flex h-dvh w-full items-center justify-center overflow-hidden">
      <button
        type="button"
        onClick={openModel3D}
        className="inline-flex h-11 items-center justify-center rounded-md bg-[#171717] px-6 text-sm font-medium text-white transition hover:opacity-90 dark:bg-[#ededed] dark:text-[#0a0a0a]"
      >
        Abrir visor 3D
      </button>
    </main>
  );
}

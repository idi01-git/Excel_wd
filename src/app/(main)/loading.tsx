'use client';

import { usePathname } from 'next/navigation';

export default function MainDefaultLoading() {
  const pathname = usePathname();
  const alreadyVisited =
    typeof window !== 'undefined' && Boolean((window as any).__excelsiorHomeVisited);

  if (pathname === '/' && !alreadyVisited) {
    return (
      <div
        aria-label="Loading Excelsior"
        className="fixed inset-0 z-9999 bg-white"
      />
    );
  }

  return (
    <main
      aria-label="Loading page"
      className="relative min-h-[calc(100vh-80px)] bg-background"
    />
  );
}
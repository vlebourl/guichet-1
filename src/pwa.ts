let registration: Promise<ServiceWorkerRegistration | undefined> | undefined;

export function registerPwa(): void {
  if (import.meta.env.DEV || import.meta.env.MODE === 'tauri' || '__TAURI_INTERNALS__' in window) return;
  if (!('serviceWorker' in navigator) || registration) return;

  // Let the new worker wait until all game windows close. Never reload an active game.
  const base = new URL(import.meta.env.BASE_URL, document.baseURI);
  registration = navigator.serviceWorker.register(new URL('sw.js', base)).catch((error: unknown) => {
    registration = undefined;
    console.warn('Guichet 1 could not register its offline service worker.', error);
    return undefined;
  });
}

/**
 * Registers the service worker that makes PhysioLab work offline.
 *
 * Everything that teaches — the simulators, the virtual patient, the Learn
 * lessons — is computed in the browser, so once the app is cached it needs no
 * network. Signing in and saving still need the server.
 *
 * Registration is best-effort on purpose. Service workers need a secure
 * context, are refused outright inside some sandboxed frames, and can be
 * switched off by the browser. None of that should stop the app loading, so
 * every failure here is swallowed.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    // Resolved against the document, so this works wherever the app is
    // deployed: a domain root, a project sub-path, anywhere.
    const url = new URL('sw.js', document.baseURI);
    navigator.serviceWorker.register(url, { scope: './' }).catch(() => {
      /* offline support is a bonus, never a requirement */
    });
  });
}

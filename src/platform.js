// Native integrations via Capacitor (no-ops when running in a plain browser).
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

export const isNative = Capacitor.isNativePlatform();
let hapticsOn = true;
export function setHaptics(on) { hapticsOn = on; }

export function buzz(kind = 'light') {
  if (!hapticsOn) return;
  if (isNative) {
    const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
    Haptics.impact({ style }).catch(() => {});
  } else if (navigator.vibrate) {
    navigator.vibrate(kind === 'heavy' ? 40 : kind === 'medium' ? 20 : 8);
  }
}

export async function initPlatform({ onPause, onResume, onBack }) {
  document.addEventListener('visibilitychange', () => (document.hidden ? onPause() : onResume()));
  window.addEventListener('pagehide', onPause);
  if (!isNative) return;
  try { await StatusBar.setStyle({ style: Style.Dark }); } catch {}
  try { await StatusBar.setBackgroundColor({ color: '#070b16' }); } catch {}
  App.addListener('appStateChange', ({ isActive }) => (isActive ? onResume() : onPause()));
  App.addListener('backButton', () => { if (!onBack()) App.minimizeApp(); });
}

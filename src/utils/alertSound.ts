/**
 * Shared alert-sound helper.
 *
 * Two permanent clips ship with the PWA (served from the public directory) and
 * are played through a single Web Audio context:
 *   - normal → mixkit-positive-notification-951.wav       (everyday notices)
 *   - urgent → mixkit-software-interface-start-2574.wav   (high-priority notices)
 *
 * Browsers only allow audio to start after a user gesture, so the audio context
 * is created and resumed from an explicit "enable sound" action. The enabled
 * preference is persisted in localStorage and shared by every alert surface.
 */
const SOUND_ALERTS_KEY = 'electwatch-alert-sound';

export type AlertSoundKind = 'normal' | 'urgent';

/** Permanent clips, resolved from the PWA public directory at runtime. */
const SOUND_URLS: Record<AlertSoundKind, string> = {
  normal: '/mixkit-positive-notification-951.wav',
  urgent: '/mixkit-software-interface-start-2574.wav',
};

let sharedAudioContext: AudioContext | null = null;
const decodedBuffers: Partial<Record<AlertSoundKind, AudioBuffer>> = {};

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_ALERTS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function isAudioReady(): boolean {
  return sharedAudioContext?.state === 'running';
}

async function loadSound(kind: AlertSoundKind): Promise<AudioBuffer | null> {
  const context = sharedAudioContext;
  if (!context) return null;

  const cached = decodedBuffers[kind];
  if (cached) return cached;

  try {
    const response = await fetch(SOUND_URLS[kind]);
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    const buffer = await context.decodeAudioData(data);
    decodedBuffers[kind] = buffer;
    return buffer;
  } catch {
    return null;
  }
}

export async function enableSoundAlerts(): Promise<boolean> {
  try {
    sharedAudioContext ??= new AudioContext();
    if (sharedAudioContext.state !== 'running') {
      await sharedAudioContext.resume();
    }
    const ready = sharedAudioContext.state === 'running';
    if (ready) {
      localStorage.setItem(SOUND_ALERTS_KEY, 'true');
      // Warm both clips so the first alert is instant.
      void loadSound('normal');
      void loadSound('urgent');
    }
    return ready;
  } catch {
    return false;
  }
}

export function disableSoundAlerts(): void {
  try {
    localStorage.setItem(SOUND_ALERTS_KEY, 'false');
  } catch {
    // Persisting the preference is best-effort.
  }
}

let soundArmAttached = false;

/**
 * Browsers drop the audio unlock on every page load, so a saved "sound on"
 * preference alone cannot make alerts audible after a reload. Attach one-shot
 * listeners that silently re-create and resume the audio context on the first
 * user interaction, so later inbox alerts can actually play.
 */
export function armSoundOnGesture(): void {
  if (soundArmAttached || typeof window === 'undefined') return;
  soundArmAttached = true;

  const arm = () => {
    window.removeEventListener('pointerdown', arm);
    window.removeEventListener('keydown', arm);
    window.removeEventListener('touchstart', arm);
    if (isSoundEnabled()) {
      void enableSoundAlerts();
    }
  };

  window.addEventListener('pointerdown', arm);
  window.addEventListener('keydown', arm);
  window.addEventListener('touchstart', arm);
}

/**
 * Play one of the two permanent alert clips.
 * Returns false when audio is not ready or the browser blocks playback.
 */
export async function playAlertSound(kind: AlertSoundKind = 'normal'): Promise<boolean> {
  const context = sharedAudioContext;
  if (!context || context.state !== 'running') return false;

  try {
    const buffer = decodedBuffers[kind] ?? (await loadSound(kind));
    if (!buffer || sharedAudioContext?.state !== 'running') return false;

    const source = sharedAudioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(sharedAudioContext.destination);
    source.start();
    return true;
  } catch {
    return false;
  }
}

/** Map a notice priority to the matching clip: high/critical → urgent, otherwise normal. */
export function playAlertForPriority(priority: string | null | undefined): Promise<boolean> {
  return playAlertSound(priority === 'high' || priority === 'critical' ? 'urgent' : 'normal');
}

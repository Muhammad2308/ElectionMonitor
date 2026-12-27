import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { observerAPI } from './api';
import { getObserverPreferences, type ObserverPreferences } from './observerPreferences';
import { isSoundEnabled, playAlertForPriority, armSoundOnGesture } from '../../utils/alertSound';
import { useAuthStore } from '../../store/useAuthStore';

export const ObserverNotificationMonitor: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const seenIds = useRef<Set<string> | null>(null);

  // Re-unlock alert audio on the first interaction after a reload when the
  // observer previously enabled sound, so inbox alerts stay audible.
  useEffect(() => {
    armSoundOnGesture();
  }, []);

  const inbox = useQuery({
    queryKey: ['observer', 'inbox', userId],
    queryFn: observerAPI.inbox,
    enabled: userId !== undefined,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    seenIds.current = null;
  }, [userId]);

  useEffect(() => {
    if (!userId || !inbox.data) return;
    const currentIds = new Set(inbox.data.data.map((item) => item.id));

    if (seenIds.current === null) {
      seenIds.current = currentIds;
      return;
    }

    const newItems = inbox.data.data.filter((item) => !seenIds.current?.has(item.id));
    seenIds.current = currentIds;
    if (newItems.length === 0) return;

    let preferences: ObserverPreferences;
    try {
      preferences = getObserverPreferences(userId);
    } catch (error) {
      window.dispatchEvent(new CustomEvent('observer:preferences-error', {
        detail: error instanceof Error ? error.message : 'Observer settings could not be read.',
      }));
      return;
    }

    // Sound plays when either the shared alert preference or this device's
    // observer preference is on. High-priority items (new assignments,
    // revocations, incidents, rejections) use the urgent clip.
    if (preferences.soundAlerts || isSoundEnabled()) {
      const urgent = newItems.some((item) => item.priority === 'high' || item.priority === 'critical');
      void playAlertForPriority(urgent ? 'high' : 'normal');
    }

    if (preferences.browserAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        newItems.forEach((item) => {
          new Notification(item.title, {
            body: item.body,
            tag: `observer-inbox-${item.id}`,
          });
        });
      } catch (error) {
        window.dispatchEvent(new CustomEvent('observer:notification-error', {
          detail: error instanceof Error ? error.message : 'Browser notifications could not be shown.',
        }));
      }
    }
  }, [inbox.data, userId]);

  return null;
};

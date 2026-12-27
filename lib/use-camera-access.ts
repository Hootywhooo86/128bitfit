import { useCameraPermissions, type PermissionResponse } from 'expo-camera';
import { useCallback, useEffect } from 'react';
import { AppState, Linking } from 'react-native';

/**
 * Camera permission with a button that always does something.
 *
 * Once someone has refused for good the phone stops showing its question, and
 * asking again silently does nothing. From then on the button opens the phone's
 * settings instead, and coming back re-reads the answer.
 */
export function useCameraAccess(): {
  permission: PermissionResponse | null;
  allow: () => Promise<PermissionResponse>;
  allowLabel: string;
} {
  const [permission, request, read] = useCameraPermissions();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void read().catch(() => undefined);
    });
    return () => sub.remove();
  }, [read]);

  const allow = useCallback(async () => {
    const now = await read();
    if (now.granted) return now;
    if (now.canAskAgain) return request();
    await Linking.openSettings();
    return now;
  }, [read, request]);

  const refused = permission != null && !permission.granted && !permission.canAskAgain;
  return { permission, allow, allowLabel: refused ? 'Open phone settings' : 'Allow camera' };
}

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from './auth';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function register(): Promise<void> {
  if (!Device.isDevice) return; // simulators can't receive push
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace -- re-exported enum the import plugin can't follow
    await Notifications.setNotificationChannelAsync('default', { name: 'Messages and sales', importance: Notifications.AndroidImportance.HIGH });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('Push notifications need an EAS project id. Run `npx eas-cli@latest init`.');
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
}

function open(url: unknown) {
  if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
}

/** Registers this device for push once signed in, and opens the right screen when a notification is tapped. */
export function PushNotifications() {
  const { session } = useAuth();
  const signedIn = !!session;

  useEffect(() => {
    if (signedIn) register().catch((e) => console.warn('push registration failed', e));
  }, [signedIn]);

  useEffect(() => {
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification.request.content.data?.url);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data?.url));
    return () => sub.remove();
  }, []);

  return null;
}

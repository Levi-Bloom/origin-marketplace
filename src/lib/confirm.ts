import { Alert, Platform } from 'react-native';

/** Yes/no question before an action that moves money or can't be undone. Works on web too. */
export function confirmAction(title: string, message: string, onYes: () => void, destructive = false) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Yes', style: destructive ? 'destructive' : 'default', onPress: onYes },
  ]);
}

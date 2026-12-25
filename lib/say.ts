import { Alert, Platform, ToastAndroid } from 'react-native';

/** One short line that needs no answer: a toast on Android, an alert on iOS. */
export function say(message: string): void {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.LONG);
  else Alert.alert(message);
}

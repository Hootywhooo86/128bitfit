import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * react-native-android-widget before 0.24 numbered each widget button by the
 * clock in milliseconds. Buttons drawn in the same millisecond shared a number
 * and each cancelled the one before, so TRAIN and WEIGH did nothing.
 */
describe('widget buttons', () => {
  it('are told apart by position, not by the clock', () => {
    const src = readFileSync(
      'node_modules/react-native-android-widget/android/src/main/java/com/reactnativeandroidwidget/RNWidget.java',
      'utf8'
    );
    const body = src.slice(src.indexOf('private void registerClickTask'));
    const register = body.slice(0, body.indexOf('setOnClickPendingIntent'));
    expect(register).toContain('Integer.toString(clickableIndex)');
    expect(register).not.toContain('currentTimeMillis');
  });
});

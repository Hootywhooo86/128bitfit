import { existsSync, readFileSync, readdirSync } from 'node:fs';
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

describe('links from outside the app', () => {
  it('every widget button opens a screen that exists', () => {
    const src = readFileSync('widgets/Widgets.tsx', 'utf8');
    const paths = [
      ...[...src.matchAll(/deepLink\([`']([a-z/-]+)/g)].map((m) => m[1]),
      ...[...src.matchAll(/path: '([^']+)'/g)].map((m) => m[1]),
    ];
    expect(paths.length).toBeGreaterThan(9);
    const missing = paths.filter(
      (p) => ![`app/${p}.tsx`, `app/${p}/index.tsx`, `app/(tabs)/${p}.tsx`].some((f) => existsSync(f))
    );
    expect(missing).toEqual([]);
  });

  it('screens opened from a widget have Home underneath to go back to', () => {
    expect(readFileSync('app/_layout.tsx', 'utf8')).toContain("unstable_settings = { anchor: '(tabs)' }");
  });
});

describe('camera buttons', () => {
  it('all use the version that opens phone settings after a refusal', () => {
    const files = ['app', 'components'].flatMap((d) =>
      readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`)
    );
    expect(files.filter((f) => readFileSync(f, 'utf8').includes('useCameraPermissions'))).toEqual([]);
  });
});

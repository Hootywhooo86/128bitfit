/**
 * Say what you ate. The phone's own speech service turns it into text; this
 * never records or stores audio.
 *
 * Stops by itself when you stop talking, then hands over the whole sentence.
 */
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PixelButton } from '@/components/ui';
import { colors, fonts, themedStyles } from '@/lib/theme';

function explain(code: ExpoSpeechRecognitionErrorCode): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
      return 'The microphone is off for 128BIT FIT. Turn it on in your phone’s settings, or type it below.';
    case 'no-speech':
    case 'speech-timeout':
      return 'I did not hear anything. Tap to try again, or type it below.';
    case 'network':
      return 'Your phone needs a connection to understand speech. Type it below instead.';
    default:
      return 'Speech did not work this time. Tap to try again, or type it below.';
  }
}

export function TalkButton({
  autoStart,
  disabled,
  onText,
  onDone,
}: {
  autoStart: boolean;
  disabled: boolean;
  /** The words so far, while you talk. */
  onText: (text: string) => void;
  /** The finished sentence. Not called when nothing was heard. */
  onDone: (text: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const words = useRef('');
  const started = useRef(false);

  const start = useCallback(async () => {
    setProblem(null);
    words.current = '';
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setProblem('This phone has no speech service. The mic on your keyboard may still work below.');
        return;
      }
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setProblem(explain('not-allowed'));
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: Intl.DateTimeFormat().resolvedOptions().locale || 'en-US',
        interimResults: true,
        continuous: false,
      });
    } catch (e) {
      setProblem(`Could not start listening: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('result', (e) => {
    const said = e.results[0]?.transcript ?? '';
    if (!said) return;
    words.current = said;
    onText(said);
  });
  useSpeechRecognitionEvent('error', (e) => {
    // Half a sentence is not a meal. It stays in the box to finish by hand.
    words.current = '';
    setProblem(explain(e.error));
  });
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    const said = words.current.trim();
    words.current = '';
    if (said) onDone(said);
  });

  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    void start();
  }, [autoStart, start]);

  // Leaving the screen turns the microphone off.
  useEffect(() => () => ExpoSpeechRecognitionModule.abort(), []);

  if (disabled) return null;
  return (
    <View style={s.box}>
      <PixelButton
        label={listening ? 'LISTENING… TAP WHEN DONE' : 'SAY IT'}
        onPress={() => (listening ? ExpoSpeechRecognitionModule.stop() : void start())}
      />
      {listening ? <Text style={s.t}>“Two eggs, toast and a coffee”</Text> : null}
      {problem ? <Text style={s.t}>{problem}</Text> : null}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    box: { marginBottom: 12 },
    t: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 8, fontFamily: fonts.body },
  })
);

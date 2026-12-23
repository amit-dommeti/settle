# Play over a mix

[Open Settle](https://amit-dommeti.github.io/settle/) · [Product walkthrough](../README.md) · [Detector behavior](analysis.md)

## Start with the browser

Use the demo first. Press Play, choose Keys, and try A, D, G and K. An octave adjustment changes future notes. The volume control affects the browser audio. **Stop all** releases held notes and stops playback or the live input. Escape closes an open panel first.

**Open file** reads a recording on this device. Try an unprotected WAV or MP3 between 5 seconds and 10 minutes, up to 60 MB. The browser must be able to decode it. Settle downmixes the file to mono, checks for three matching readings in up to nine seconds of audio, then updates the estimate during playback. A drum-only intro may leave the pads silent. Seek to a melodic section or open the sliders beside **Key detection** and choose **Hold key**. Use **Use detection** to return to automatic mode.

Large compressed tracks expand in memory. Try a shorter clip if the browser struggles.

## Connect a MIDI keyboard

These routing instructions describe the intended setup. Physical hardware and host-specific behavior have not yet been verified.

1. Use a Web MIDI capable browser such as desktop Chrome on HTTPS or localhost. Connect the keyboard before opening **MIDI setup**.
2. Choose **Connect MIDI devices** and allow access. For a Launchkey, choose its musical note port as the input. Leave the output on **Built-in synth** first.
3. Play white keys from middle C up to the next C. The first white key plays the detected tonic. Black keys are ignored. This layout is for pitched notes. Drum-pad layouts, controller lights, sustain, pitch bend and hardware scale settings are outside this prototype.
4. Keep the controller's own note remapping off. If a device disappears, reconnect it and check both selectors. A lost browser focus releases active voices.

## Route the notes to Ableton Live on Mac

1. In Audio MIDI Setup, open MIDI Studio. Bring the IAC Driver online and make a dedicated virtual bus for Settle, or use an existing independent virtual MIDI port.
2. In **MIDI setup**, keep the physical controller as input and select that bus for **Send to**. Sending externally turns off the built-in pad sounds.
3. In Live, enable track input for the virtual port. On a MIDI track with an instrument loaded, select the virtual port under MIDI From and set monitoring to In, or use Auto and arm the track.
4. For separate sounds, make three instrument tracks on that port. Assign Keys to channel 1, Bass to channel 2 and Pluck to channel 3. Start with one track. The Bass setting moves the notes down two octaves.
5. Do not send Live's output back into Settle's input. Avoid monitoring the raw controller on a second Live track. Otherwise you may hear both the original notes and the mapped notes.

## Listen to a Rekordbox mix

**Live input** expects a device that already carries the master mix. Use a dedicated line input or a virtual audio device fed by the decks. A MIDI cable carries notes and controls, not the deck audio. Settle does not open Rekordbox or choose its audio routing.

Choose the input and select **Start listening**. Allow audio access. If device names were hidden before permission, reopen Live input to choose a labeled device. Settle reads a rolling three-second window every second. It sends no input audio back to the speakers. Monitor the mix separately, and keep the sound of the synth out of the detector feed.

| Symptom | First check |
| --- | --- |
| The key stays blank | Start a melodic section, then check that the input is carrying a signal. |
| Notes repeat or double | Monitor the virtual port only and check for an input/output loop. |
| The keyboard is silent | Try the on-screen pads, check for a key lock and verify the input and channel. |
| A track has an unexpected key | Compare its tonal center by ear and try a manual hold. Relative keys can share the same notes. |
| No MIDI devices appear | Check HTTPS, browser support and site permissions. The built-in synth remains usable. |

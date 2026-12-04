# Reference voice

Put **`chupchu_ref.wav`** here (git-ignored, never committed). Chatterbox clones
the voice from it zero-shot, so the clip *is* Chupchu's voice:

- **10–20 seconds** of one speaker, the voice Chupchu should have
- clean: no music, no background noise, no reverb, no other voices
- natural, calm, warm delivery: the pace and mood you want in the manuals
- WAV (any sample rate; mono is fine). Speaking Hebrew helps the Hebrew lines.

Changing the clip changes every line's hash, so `voice:gen` regenerates all takes.
The path is `referenceClip` in `../voice.config.json`.

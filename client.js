/**
 * Streaming voice input for the DeepSeek Harness composer.
 *
 * The stock voice-input bundle can transcribe one complete recording after Stop.
 * This client plugin shadows its single-occupant composer slot and repeatedly
 * transcribes the utterance accumulated so far, replacing the current plain-text
 * draft with the newest partial transcript while the user is still speaking.
 *
 * It deliberately uses only the existing speech Remote, InputActions and theme
 * tokens. No Harness Client package is imported.
 */
window.__ModuleLoader__.load({
  id: '@qiychen3020/dsh-streaming-voice-input',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState, useSyncExternalStore } = React;

    const NS = 'streaming-voice-input';
    const DELAY_MS = 700;
    const MIN_FIRST_AUDIO_SECONDS = 0.45;
    const MIN_NEW_AUDIO_SECONDS = 0.2;
    const SILENCE_MS = 900;
    const VOICE_RMS_THRESHOLD = 0.01;
    const MAX_ROLL_SECONDS = 20;

    const zh = {
      startLabel: '流式语音输入',
      startTitle: '流式语音输入：边说话边更新草稿',
      shortcutHint: '按住 {hold} 说话 · {toggle} 开始/结束',
      shortcutSettingsTitle: '流式语音输入快捷键',
      shortcutSettingsSummary: '按住 {hold} 说话；{toggle} 开始/结束',
      shortcutSettingsDescription: '按住说话会在松开按键时结束；切换快捷键按一次开始，再按一次结束。快捷键在本机浏览器存储中保存。按住说话会优先拦截所选按键（包括输入框）；要正常输入该按键时请换一个组合。',
      shortcutHoldName: '按住说话',
      shortcutHoldHint: '按住开始，松开结束并保留文字（输入法组字期间不会触发）',
      shortcutToggleName: '开始 / 结束听写',
      shortcutToggleHint: '按一次开始，再按一次结束并保留文字',
      shortcutChange: '更改',
      shortcutCancelChange: '取消',
      shortcutRecording: '请按下新的快捷键…（Esc 取消）',
      shortcutNeedNonModifier: '请按下一个普通键（可以同时按住修饰键）。',
      shortcutDuplicate: '这两个快捷键不能相同，请换一个。',
      cancelLabel: '取消听写',
      stopLabel: '完成并保留文字',
      finishButton: '完成',
      retryLabel: '重试',
      closeLabel: '关闭提示',
      checking: '正在检查语音识别器…',
      requestingMic: '正在请求麦克风权限…',
      listening: '正在聆听…',
      finishing: '正在完成转写…',
      openSettings: '打开语音设置',
      settingsUnavailable: '请打开 插件 → 语音输入，检查识别器与设置。',
      needPlainDraft: '请先结束正在发送的消息；如果草稿里有引用卡片、引用块或命令芯片，请先移除它们，再开始流式语音输入。附件和图片不会被语音覆盖，可以保留。',
      draftChanged: '草稿被手动修改或已进入发送状态，已停止流式写入，以免覆盖你的文字。',
      noConfiguredProvider: '没有找到语音输入配置的识别器。请确认 Voice input（语音输入）插件已启用，并打开语音设置检查。',
      cloudNeedsSignIn: '当前语音输入配置使用云端识别，但需要先登录 DeepSeek 账号或配置 API Key。请打开语音设置完成登录。',
      providerNotReady: '当前语音输入配置的识别器尚未就绪。请打开语音设置检查。',
      providerPreparing: '当前语音输入配置的识别器正在准备，请稍候再试。',
      providerPrepareFailed: '语音识别器准备失败：{message}',
      localNotPrepared: '本地语音模型还没准备好。请打开语音设置，下载并准备本地模型。',
      catalogFailed: '读取语音识别器失败：{message}',
      micUnavailable: '当前浏览器不支持麦克风录音。',
      micPermission: '麦克风权限被拒绝。请在系统设置中允许 DeepSeek Harness 使用麦克风。',
      micMissing: '没有找到可用的麦克风。',
      micBusy: '麦克风被其他程序占用或暂时无法打开。',
      micFailed: '无法打开麦克风：{message}',
      startFailed: '无法开始流式语音输入：{message}',
      transcribeFailed: '转写失败：{message}',
      retainedPartial: '已保留最近一次实时结果，可能不完整。',
      empty: '没有识别到清晰的语音，已保留原草稿。'
    };

    const en = {
      startLabel: 'Streaming voice input',
      startTitle: 'Streaming dictation: update the draft while you speak',
      shortcutHint: 'Hold {hold} to talk · {toggle} to start/stop',
      shortcutSettingsTitle: 'Streaming voice input shortcuts',
      shortcutSettingsSummary: 'Hold {hold} to talk; {toggle} to start/stop',
      shortcutSettingsDescription: 'Hold-to-talk ends when the key is released. The toggle shortcut starts on one press and finishes on the next. Shortcuts are saved in this device’s browser storage. Hold-to-talk intercepts its key everywhere in the DSH window, including text fields, so choose another combination if you need to type that key.',
      shortcutHoldName: 'Hold to talk',
      shortcutHoldHint: 'Press and hold to start, release to finish and keep the text (not triggered during IME composition)',
      shortcutToggleName: 'Start / finish dictation',
      shortcutToggleHint: 'Press once to start, press again to finish and keep the text',
      shortcutChange: 'Change',
      shortcutCancelChange: 'Cancel',
      shortcutRecording: 'Press the new shortcut… (Esc to cancel)',
      shortcutNeedNonModifier: 'Press an ordinary key, optionally with modifier keys held.',
      shortcutDuplicate: 'The two shortcuts cannot be the same. Choose another one.',
      cancelLabel: 'Cancel dictation',
      stopLabel: 'Finish and keep text',
      finishButton: 'Finish',
      retryLabel: 'Retry',
      closeLabel: 'Dismiss notice',
      checking: 'Checking the speech recognizer…',
      requestingMic: 'Requesting microphone permission…',
      listening: 'Listening…',
      finishing: 'Finishing transcription…',
      openSettings: 'Open voice settings',
      settingsUnavailable: 'Open Plugins → Voice input to check the recognizer and settings.',
      needPlainDraft: 'Finish the message currently being sent. If the draft contains quote cards, references or a command chip, remove those before starting streaming voice input. Attachments and images stay intact and do not block dictation.',
      draftChanged: 'The draft changed or started sending, so streaming stopped to avoid overwriting your text.',
      noConfiguredProvider: 'No recognizer matches the Voice input configuration. Check that the Voice input plugin is enabled and open its settings.',
      cloudNeedsSignIn: 'The current Voice input configuration uses cloud recognition, but a DeepSeek account or API key is required first. Open voice settings to sign in.',
      providerNotReady: 'The recognizer selected in Voice input is not ready. Open voice settings to check it.',
      providerPreparing: 'The recognizer selected in Voice input is being prepared. Try again shortly.',
      providerPrepareFailed: 'Speech recognizer preparation failed: {message}',
      localNotPrepared: 'The local speech model is not ready. Open voice settings and download/prepare it first.',
      catalogFailed: 'Could not read the speech recognizers: {message}',
      micUnavailable: 'This browser cannot record from a microphone.',
      micPermission: 'Microphone permission was denied. Allow DeepSeek Harness to use the microphone in system settings.',
      micMissing: 'No usable microphone was found.',
      micBusy: 'The microphone is busy or cannot be opened right now.',
      micFailed: 'Could not open the microphone: {message}',
      startFailed: 'Could not start streaming voice input: {message}',
      transcribeFailed: 'Transcription failed: {message}',
      retainedPartial: 'The most recent live result was kept and may be incomplete.',
      empty: 'No clear speech was recognized. The original draft was kept.'
    };

    const CSS = `
      .svi-trigger {
        position: relative; z-index: 1; width: 28px; height: 28px; padding: 0; flex: none; display: inline-flex;
        align-items: center; justify-content: center; border: 0; border-radius: 8px;
        background: transparent; color: var(--dsw-alias-label-secondary);
        cursor: pointer; font: inherit;
      }
      .svi-root { position: relative; display: inline-flex; align-items: center; justify-content: center; flex: none; }
      .svi-root-error { display: flex; flex: 1; min-width: 0; }
      .svi-sr {
        position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
        overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
      }
      .svi-trigger.svi-live {
        background: transparent; color: #55a8f2;
      }
      .svi-trigger.svi-live:hover:not(:disabled) { background: transparent; color: #5db6ff; }
      .svi-halo {
        position: absolute; left: 50%; top: 50%; width: 44px; height: 44px;
        transform: translate(-50%, -50%); z-index: 0; pointer-events: none;
        filter: drop-shadow(0 0 1.6px rgba(91, 169, 255, .38));
      }
      .svi-trigger:hover:not(:disabled) {
        background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
      }
      .svi-trigger:disabled { opacity: .4; cursor: default; }
      .svi-trigger:focus-visible, .svi-round:focus-visible, .svi-link:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
      }
      .svi-row {
        display: flex; align-items: center; gap: 10px; width: 100%;
        min-width: 0; min-height: 34px;
      }
      .svi-round {
        width: 32px; height: 32px; padding: 0; flex: none; display: inline-flex;
        align-items: center; justify-content: center; border: 1px solid var(--dsw-alias-border-l1); border-radius: 50%;
        background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
        cursor: pointer;
      }
      .svi-round:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
      .svi-error {
        flex: 1; min-width: 0; font-size: 12px; line-height: 1.4;
        color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere;
      }
      .svi-notice {
        flex: 1; min-width: 0; font-size: 12px; line-height: 1.4;
        color: #55a8f2; overflow-wrap: anywhere;
      }
      .svi-link {
        flex: none; border: 0; background: transparent; padding: 0;
        color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px;
        cursor: pointer; white-space: nowrap; text-decoration: underline; text-underline-offset: 2px;
      }
      .svi-settings {
        display: flex; flex-direction: column; gap: 10px; padding: 12px 0;
        font-size: 13px; color: var(--dsw-alias-label-primary);
      }
      .svi-settings-title { margin: 0; font-size: 13px; font-weight: 600; }
      .svi-settings-desc { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
      .svi-settings-row {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
      }
      .svi-settings-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .svi-settings-name { font-size: 13px; }
      .svi-settings-hint { font-size: 12px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }
      .svi-settings-actions { display: flex; align-items: center; gap: 8px; flex: none; }
      .svi-keycap {
        padding: 3px 7px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
        background: var(--dsw-alias-bg-layer-1); font-size: 12px; white-space: nowrap;
        font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      .svi-settings-button {
        padding: 5px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
        background: transparent; color: var(--dsw-alias-label-primary);
        font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap;
      }
      .svi-settings-button:hover { background: var(--dsw-alias-bg-layer-2); }
      .svi-settings-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .svi-settings-notice { margin: 0; font-size: 12px; color: var(--dsw-alias-state-error-primary); }
    `;

    function nowMs() {
      return typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now() : Date.now();
    }

    function errorMessage(error) {
      if (error === null || error === undefined) return 'unknown';
      if (typeof error === 'string') return error;
      if (error.details && error.details.reason) return String(error.details.reason);
      if (error.message) return String(error.message);
      try { return JSON.stringify(error); } catch (_error) { return String(error); }
    }

    /** Canonical 16 kHz mono PCM16 WAV accepted by the speech Remote. */
    function encodeWave(samples) {
      const bytes = new Uint8Array(44 + samples.length * 2);
      const view = new DataView(bytes.buffer);
      const text = (at, value) => {
        for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i);
      };
      text(0, 'RIFF');
      view.setUint32(4, bytes.length - 8, true);
      text(8, 'WAVE');
      text(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 16000, true);
      view.setUint32(28, 32000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      text(36, 'data');
      view.setUint32(40, samples.length * 2, true);
      for (let i = 0; i < samples.length; i++) {
        let sample = samples[i];
        if (sample > 1) sample = 1;
        else if (sample < -1) sample = -1;
        view.setInt16(44 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
      }
      return bytes;
    }

    /** Linear resampling is adequate for speech recognition and runs synchronously. */
    function resampleLinear(input, fromRate, toRate) {
      if (fromRate === toRate) return input;
      if (!fromRate || !input.length) return new Float32Array(0);
      const ratio = fromRate / toRate;
      const length = Math.max(0, Math.floor(input.length / ratio));
      const output = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        const position = i * ratio;
        const left = Math.floor(position);
        const right = Math.min(left + 1, input.length - 1);
        const fraction = position - left;
        output[i] = input[left] * (1 - fraction) + input[right] * fraction;
      }
      return output;
    }

    function toBase64(bytes) {
      let binary = '';
      const step = 0x8000;
      for (let i = 0; i < bytes.length; i += step) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
      }
      return btoa(binary);
    }

    /** Build the WAV snapshot submitted for the current partial result. */
    function buildWav(session) {
      const merged = new Float32Array(session.sampleCount);
      let offset = 0;
      for (const chunk of session.chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      const native = session.sampleRate === 16000
        ? merged : resampleLinear(merged, session.sampleRate, 16000);
      const durationLimit = Math.floor(session.maxDurationSeconds * 16000);
      const byteLimit = Math.max(0, Math.floor((session.maxAudioBytes - 44) / 2));
      const limit = Math.min(durationLimit, byteLimit, native.length);
      return encodeWave(limit === native.length ? native : native.subarray(0, limit));
    }

    function recordableProvider(provider) {
      if (!provider) return false;
      if (!provider.preparation) return true;
      const phase = provider && provider.preparation && provider.preparation.phase;
      return phase === 'ready' || phase === 'standby' || phase === 'waking';
    }

    /** Follow the provider selected by the Voice input plugin (including Auto). */
    function pickConfiguredProvider(catalog) {
      if (!catalog || !Array.isArray(catalog.providers) || !catalog.selection) return undefined;
      const selected = catalog.providers.find(provider => provider && provider.id === catalog.selection.providerId);
      return recordableProvider(selected) ? selected : undefined;
    }

    /** Keep the Voice input bundle's guidance, without forcing a Host-local provider. */
    function providerProblemText(provider, t) {
      if (!provider) return t('noConfiguredProvider');
      const state = provider.preparation;
      if (!state) return t('providerNotReady');
      const phase = state.phase;
      if (phase === 'unprepared' || phase === 'cancelled') {
        return provider.location === 'host-local' ? t('localNotPrepared') : t('providerNotReady');
      }
      if (phase === 'failed') return t('providerPrepareFailed', { message: state.message || 'failed' });
      if (phase === 'unavailable') {
        return provider.location === 'cloud' ? t('cloudNeedsSignIn') : t('providerNotReady');
      }
      return t('providerPreparing');
    }

    /**
     * A non-empty draft is safe to extend only while the persisted semantic
     * snapshot still says it is plain text: no reference chips, atomic quotes or
     * command claim. setDraft(string) would flatten those structures silently.
     * Attachments are separate browser-owned ids outside the text document and
     * are never touched by our draft text updates, so they do not block dictation.
     */
    function isPlainDraftBase(sessionId, snapshot) {
      if (!snapshot || snapshot.phase !== 'plain' || snapshot.occurrences.length > 0) return false;
      if (snapshot.draft === '') return true;
      try {
        if (typeof window === 'undefined' || !window.localStorage) return false;
        const raw = window.localStorage.getItem('dsh.conversation.' + sessionId);
        if (!raw) return false;
        const stored = JSON.parse(raw);
        const draft = stored && stored.draft;
        if (typeof draft === 'string') return draft === snapshot.draft;
        if (!draft || typeof draft !== 'object' || typeof draft.text !== 'string') return false;
        if (draft.text !== snapshot.draft || !Array.isArray(draft.references)) return false;
        if (draft.references.length > 0) return false;
        if (Array.isArray(draft.quotes) && draft.quotes.length > 0) return false;
        if (draft.command !== undefined && draft.command !== null) return false;
        return true;
      } catch (_error) {
        return false;
      }
    }

    /** Remove native-rate samples already committed to the current transcript. */
    function dropLeadingSamples(session, count) {
      let remaining = Math.min(count, session.sampleCount);
      const total = remaining;
      while (remaining > 0 && session.chunks.length > 0) {
        const first = session.chunks[0];
        if (first.length <= remaining) {
          session.chunks.shift();
          remaining -= first.length;
        } else {
          session.chunks[0] = first.subarray(remaining);
          remaining = 0;
        }
      }
      const dropped = total - remaining;
      session.sampleCount -= dropped;
      return dropped;
    }

    /**
     * Commit the latest completed segment transcript and recycle its audio.
     * Continuous dictation can therefore continue past one speech-service request
     * limit without ending the recording. Audio after the transcribed snapshot
     * remains for the next segment, so no newly spoken tail is discarded.
     */
    function rollSegment(session) {
      const boundary = session.lastResultSamples;
      if (!(boundary > 0)) return false;
      session.committedText += session.segmentText || '';
      session.segmentText = '';
      const dropped = dropLeadingSamples(session, boundary);
      session.lastAttemptSamples = Math.max(0, session.lastAttemptSamples - dropped);
      session.lastResultSamples = 0;
      session.lastAttemptAt = 0;
      session.rollRequestedAt = 0;
      session.lastVoiceAt = nowMs();
      return dropped > 0;
    }

    function micErrorKey(error) {
      const name = error && error.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') return 'micPermission';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'micMissing';
      if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'micBusy';
      return 'micFailed';
    }

    function stopCapture(session) {
      if (session.captureStopped) return session.captureStopped;
      session.captureStopped = (async () => {
        try {
          if (session.processor) {
            session.processor.onaudioprocess = null;
            session.processor.disconnect();
          }
        } catch (_error) { /* already torn down */ }
        try { if (session.source) session.source.disconnect(); } catch (_error) { /* already torn down */ }
        try { if (session.sink) session.sink.disconnect(); } catch (_error) { /* already torn down */ }
        try {
          if (session.stream) session.stream.getTracks().forEach(track => { try { track.stop(); } catch (_error) {} });
        } catch (_error) { /* stream already lost */ }
        try {
          if (session.audioContext && session.audioContext.state !== 'closed') await session.audioContext.close();
        } catch (_error) { /* context may already be closed */ }
      })();
      return session.captureStopped;
    }

    function MicIcon(props) {
      const size = props.size || 18;
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
        style: { display: 'block', flex: 'none' }
      },
      h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }),
      h('path', { d: 'M5 11a7 7 0 0 0 14 0' }),
      h('path', { d: 'M12 18v3M8 21h8' }));
    }

    function CloseIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor',
        strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': 'true', style: { display: 'block' }
      },
      h('path', { d: 'M6 6l12 12M18 6L6 18' }));
    }

    const RING_SIZE = 44;
    const RING_RADIUS = 16.3;
    const RING_LINE_WIDTH = 1.5;
    const RING_WAVE_AMPLITUDE = 1.8;
    const RING_WAVE_START = 0.15;
    const RING_COLORS = [
      [0, '#3a9bff'], [0.13, '#28e1f0'], [0.32, '#a29dff'], [0.48, '#ff7ce0'],
      [0.57, '#ff8aa7'], [0.69, '#ffd264'], [0.83, '#88ffd4'], [0.92, '#36d5ff'], [1, '#3a9bff']
    ];

    /**
     * A thin conic-gradient stroke. With silence it is a mathematically round,
     * constant-width circle and the colors turn slowly. With voice it becomes
     * a closed travelling ripple whose radial amplitude follows the level.
     */
    function WaveBurst(props) {
      const level = Number.isFinite(props.level) ? Math.max(0, Math.min(1, props.level)) : 0;
      const levelRef = useRef(level);
      const canvasRef = useRef(null);
      levelRef.current = level;

      useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        let frame = 0;
        let stopped = false;
        let last = nowMs();
        let hueAngle = -Math.PI * 1.15;
        let smoothed = 0;
        const draw = now => {
          if (stopped) return;
          const dpr = Math.max(1, Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
          const pixels = Math.round(RING_SIZE * dpr);
          if (canvas.width !== pixels) {
            canvas.width = pixels;
            canvas.height = pixels;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, RING_SIZE, RING_SIZE);
          const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
          last = now;
          const levelNow = levelRef.current;
          const target = levelNow > RING_WAVE_START
            ? Math.min(1, Math.sqrt((levelNow - RING_WAVE_START) / 0.22) * 1.15)
            : 0;
          smoothed += (target - smoothed) * Math.min(1, dt * 12 || 0.25);
          if (smoothed < 0.015) hueAngle += dt * (Math.PI * 2 / 10);
          const center = RING_SIZE / 2;
          let stroke = '#55a8f2';
          if (typeof ctx.createConicGradient === 'function') {
            const gradient = ctx.createConicGradient(hueAngle, center, center);
            for (const [position, color] of RING_COLORS) gradient.addColorStop(position, color);
            stroke = gradient;
          }
          const points = 120;
          const time = now / 1000;
          ctx.beginPath();
          for (let index = 0; index < points; index++) {
            const theta = (index / points) * Math.PI * 2;
            const ripple = 0.62 * Math.sin(3 * theta - 2.25 * time)
              + 0.38 * Math.sin(4 * theta + 2.7 * time + 0.7);
            const radius = RING_RADIUS + smoothed * RING_WAVE_AMPLITUDE * ripple;
            const x = center + Math.cos(theta) * radius;
            const y = center + Math.sin(theta) * radius;
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.lineWidth = RING_LINE_WIDTH;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = stroke;
          ctx.stroke();
          frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => {
          stopped = true;
          cancelAnimationFrame(frame);
        };
      }, []);

      return h('canvas', {
        ref: canvasRef, className: 'svi-halo', 'aria-hidden': 'true',
        width: RING_SIZE, height: RING_SIZE
      });
    }

    const SHORTCUTS_STORAGE_KEY = 'dsh.streaming-voice-input.shortcuts.v1';
    const DEFAULT_SHORTCUTS = {
      hold: { code: 'KeyV', modifiers: [] },
      toggle: { code: 'KeyV', modifiers: ['control', 'alt'] }
    };
    const MODIFIER_ORDER = ['control', 'alt', 'shift', 'meta'];
    const MODIFIER_CODES = {
      control: ['ControlLeft', 'ControlRight'],
      alt: ['AltLeft', 'AltRight'],
      shift: ['ShiftLeft', 'ShiftRight'],
      meta: ['MetaLeft', 'MetaRight', 'OSLeft', 'OSRight']
    };
    function normalizeShortcutBinding(binding) {
      if (!binding || typeof binding.code !== 'string' || binding.code === '') return null;
      const source = Array.isArray(binding.modifiers) ? binding.modifiers : [];
      return {
        code: binding.code,
        modifiers: MODIFIER_ORDER.filter(modifier => source.includes(modifier))
      };
    }

    function shortcutKeyLabel(code) {
      if (/^Key[A-Z]$/.test(code)) return code.slice(3);
      if (/^Digit[0-9]$/.test(code)) return code.slice(5);
      const names = {
        Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
        Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
        Space: 'Space', Enter: 'Enter', Tab: 'Tab', Escape: 'Esc', Backspace: 'Backspace',
        Delete: 'Del', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→'
      };
      if (names[code]) return names[code];
      if (/^F([1-9]|1[0-2])$/.test(code)) return code;
      if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
      return code;
    }

    function shortcutBindingLabel(binding) {
      if (!binding) return '';
      const modifiers = binding.modifiers.map(modifier => ({
        control: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Meta'
      }[modifier] || modifier));
      return [...modifiers, shortcutKeyLabel(binding.code)].join(' + ');
    }

    function eventBinding(event) {
      return normalizeShortcutBinding({
        code: event.code || '',
        modifiers: [
          event.ctrlKey ? 'control' : '', event.altKey ? 'alt' : '',
          event.shiftKey ? 'shift' : '', event.metaKey ? 'meta' : ''
        ].filter(Boolean)
      });
    }

    function sameBinding(left, right) {
      if (!left || !right || left.code !== right.code || left.modifiers.length !== right.modifiers.length) return false;
      return left.modifiers.every((modifier, index) => modifier === right.modifiers[index]);
    }

    function matchesShortcutEvent(event, binding) {
      return sameBinding(eventBinding(event), binding);
    }

    /** Persisted, observable shortcut preferences (device-local browser storage). */
    function createShortcutStore() {
      const read = () => {
        let raw = null;
        try { raw = window.localStorage ? window.localStorage.getItem(SHORTCUTS_STORAGE_KEY) : null; } catch (_error) {}
        if (raw) {
          try {
            const saved = JSON.parse(raw);
            const hold = normalizeShortcutBinding(saved && saved.hold);
            const toggle = normalizeShortcutBinding(saved && saved.toggle);
            if (hold && toggle) return { hold, toggle };
          } catch (_error) {}
        }
        return {
          hold: normalizeShortcutBinding(DEFAULT_SHORTCUTS.hold),
          toggle: normalizeShortcutBinding(DEFAULT_SHORTCUTS.toggle)
        };
      };
      let snapshot = read();
      const listeners = new Set();
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        save(patch) {
          const hold = normalizeShortcutBinding(patch && patch.hold) || snapshot.hold;
          const toggle = normalizeShortcutBinding(patch && patch.toggle) || snapshot.toggle;
          snapshot = { hold, toggle };
          try {
            if (window.localStorage) window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(snapshot));
          } catch (_error) { /* preferences stay in memory for this page */ }
          for (const listener of [...listeners]) {
            try { listener(); } catch (error) { console.error('streaming voice shortcut listener failed', error); }
          }
        }
      };
    }

    /** One mounted composer controller per mounted conversation slot. */
    function createVoiceRegistry() {
      const controllers = new Set();
      let last = null;
      return {
        add(controller) { controllers.add(controller); last = controller; },
        remove(controller) {
          controllers.delete(controller);
          if (last === controller) last = controllers.values().next().value || null;
        },
        touch(controller) { if (controllers.has(controller)) last = controller; },
        pick(target) {
          const element = target && target.nodeType === 1 ? target : null;
          const card = element && typeof element.closest === 'function' ? element.closest('[data-composer-card]') : null;
          if (card) {
            for (const controller of controllers) {
              if (controller.element && card.contains(controller.element)) return controller;
            }
          }
          if (last && controllers.has(last)) return last;
          return controllers.values().next().value || null;
        }
      };
    }

    /**
     * Application-window shortcut handling. Hold-to-talk runs from plain DOM
     * keyboard events so its keyup is observable; it ignores editable targets
     * so typing V in a text field never starts the microphone.
     */
    function installGlobalVoiceShortcuts(store, registry) {
      let holdState = null;
      const finishHold = () => {
        const state = holdState;
        holdState = null;
        if (!state) return;
        try { state.controller.holdEndFromShortcut(); }
        catch (error) { console.error('streaming voice hold shortcut failed', error); }
      };
      const insideShortcutRecorder = target => {
        const element = target && target.nodeType === 1 ? target : null;
        return !!(element && typeof element.closest === 'function'
          && element.closest('[data-streaming-voice-shortcuts]'));
      };
      const onKeyDown = event => {
        if (event.isComposing || event.keyCode === 229
          || (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph'))) return;
        const target = event.target;
        if (insideShortcutRecorder(target)) return;
        const shortcuts = store.getSnapshot();
        const toggle = matchesShortcutEvent(event, shortcuts.toggle);
        const hold = matchesShortcutEvent(event, shortcuts.hold);
        if (!toggle && !hold) return;
        const controller = registry.pick(target);
        if (!controller) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (toggle && !event.repeat) {
          holdState = null;
          controller.toggleFromShortcut();
          return;
        }
        if (hold) {
          if (event.repeat || holdState) return;
          if (controller.holdStartFromShortcut()) holdState = { controller, binding: shortcuts.hold };
        }
      };
      const onKeyUp = event => {
        if (!holdState) return;
        const binding = holdState.binding;
        const modifierCodes = binding.modifiers.flatMap(modifier => MODIFIER_CODES[modifier] || []);
        if (event.code === binding.code || modifierCodes.includes(event.code)) finishHold();
      };
      const onBlur = () => { if (holdState) finishHold(); };
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);
      window.addEventListener('blur', onBlur, true);
      return () => {
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        window.removeEventListener('blur', onBlur, true);
        holdState = null;
      };
    }

    function StreamingVoice(props) {
      const { sessionId, inputActions, locked, onActiveChange, useInput, t, speechCatalog, speechTranscribe, openVoiceSettings, shortcutStore, voiceRegistry } = props;
      const [mode, setMode] = useState('idle');
      const [message, setMessage] = useState('');
      const [amplitude, setAmplitude] = useState(0);
      const [settingsHelp, setSettingsHelp] = useState(false);
      const [retryAvailable, setRetryAvailable] = useState(false);

      const modeRef = useRef('idle');
      const sessionRef = useRef(null);
      const latestInputRef = useRef(null);
      const tRef = useRef(t);
      const lockedRef = useRef(locked);
      const actionsRef = useRef({});
      const mountedRef = useRef(false);
      const nextIdRef = useRef(0);
      const knownPlainDraftRef = useRef(null);
      const rootRef = useRef(null);
      const controllerRef = useRef(null);
      if (!controllerRef.current) controllerRef.current = { element: null };
      const controller = controllerRef.current;
      const noticeTimerRef = useRef(null);
      const shortcuts = useSyncExternalStore(shortcutStore.subscribe, shortcutStore.getSnapshot);
      tRef.current = t;
      lockedRef.current = locked;

      const draft = useInput(snapshot => snapshot.draft);
      const draftPhase = useInput(snapshot => snapshot.phase);
      const occurrences = useInput(snapshot => snapshot.occurrences);
      const inputSnapshot = { draft, phase: draftPhase, occurrences };
      latestInputRef.current = inputSnapshot;
      // Remember the last observed draft on the owning session. On a Session switch
      // or unmount, the render snapshot may already belong to the new Session, so
      // cleanup must use this per-session copy to verify draft ownership.
      const liveSession = sessionRef.current;
      if (liveSession && liveSession.sessionId === sessionId) liveSession.observed = inputSnapshot;

      function isSafeDraftBase(snapshot) {
        if (!snapshot || snapshot.phase !== 'plain' || snapshot.occurrences.length > 0) return false;
        const known = knownPlainDraftRef.current;
        if (known && known.sessionId === sessionId && known.text === snapshot.draft) return true;
        return isPlainDraftBase(sessionId, snapshot);
      }

      function clearSessionTimers(session) {
        if (session.pumpTimer != null) { clearInterval(session.pumpTimer); session.pumpTimer = undefined; }
      }

      function clearNoticeTimer() {
        if (noticeTimerRef.current != null) {
          clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = null;
        }
      }

      /** A brief informational notice (no buttons) that clears itself after 300 ms. */
      function showNotice(text) {
        clearNoticeTimer();
        setAmplitude(0);
        setSettingsHelp(false);
        setRetryAvailable(false);
        setMessage(text);
        modeRef.current = 'notice';
        setMode('notice');
        noticeTimerRef.current = setTimeout(() => {
          noticeTimerRef.current = null;
          if (!mountedRef.current || modeRef.current !== 'notice') return;
          setMessage('');
          modeRef.current = 'idle';
          setMode('idle');
        }, 300);
      }

      /** Undo only our own plain-text write; a manual edit at any point wins. */
      function restoreOwnedDraft(session) {
        if (!session || session.writtenText === session.baseText) return;
        const current = session.observed;
        if (current && current.phase === 'plain' && current.draft === session.writtenText
          && current.occurrences.length === 0) {
          session.inputActions.setDraft(session.baseText);
        }
      }

      function failSession(session, text, help, retry, transient) {
        if (session && sessionRef.current !== session) return;
        clearNoticeTimer();
        if (session) {
          clearSessionTimers(session);
          const abort = session.abort;
          session.abort = null;
          if (abort) { try { abort.abort(); } catch (_error) {} }
          session.busy = false;
          try { void stopCapture(session); } catch (_error) {}
          if (sessionRef.current === session) sessionRef.current = null;
        }
        if (transient === true) {
          showNotice(text);
          return;
        }
        setAmplitude(0);
        setSettingsHelp(help === true);
        setRetryAvailable(retry === true);
        setMessage(text);
        modeRef.current = 'error';
        setMode('error');
      }

      function cancelActive() {
        clearNoticeTimer();
        const session = sessionRef.current;
        sessionRef.current = null;
        if (session) {
          clearSessionTimers(session);
          const abort = session.abort;
          session.abort = null;
          if (abort) { try { abort.abort(); } catch (_error) {} }
          session.busy = false;
          void stopCapture(session);
          restoreOwnedDraft(session);
        }
        setAmplitude(0);
        setMessage('');
        setSettingsHelp(false);
        setRetryAvailable(false);
        modeRef.current = 'idle';
        setMode('idle');
      }

      /**
       * Replace the provisional transcript only when the draft is still exactly
       * the plain text this session last wrote. Any manual edit wins.
       */
      function writeTranscript(session, text) {
        const current = latestInputRef.current;
        if (!current || current.phase !== 'plain' || current.occurrences.length > 0
          || current.draft !== session.writtenText) return false;
        const next = text === '' ? session.baseText : session.baseText + session.separator + text;
        if (next !== session.writtenText) {
          session.inputActions.setDraft(next);
          session.writtenText = next;
          const observed = Object.assign({}, current, { draft: next });
          latestInputRef.current = observed;
          session.observed = observed;
        }
        return true;
      }

      function transcribeFailureText(error) {
        return tRef.current('transcribeFailed', { message: errorMessage(error) });
      }

      function transcriptionFailure(session, error) {
        const base = transcribeFailureText(error);
        const retained = session.writtenText !== session.baseText;
        const text = retained ? base + ' ' + tRef.current('retainedPartial') : base;
        failSession(session, text, false, session.writtenText === session.baseText && !retained);
      }

      /**
       * Finish by inserting the final transcript through the regular undoable
       * insertText action. Live previews use setDraft (merged into history), so
       * reset the plain base and re-insert once to give dictation its own undo step.
       */
      function commitFinal(session, finalText) {
        const current = latestInputRef.current;
        if (!current || current.phase !== 'plain' || current.occurrences.length > 0
          || current.draft !== session.writtenText) return false;
        if (session.writtenText !== session.baseText) {
          session.inputActions.setDraft(session.baseText);
          session.writtenText = session.baseText;
          const base = Object.assign({}, current, { draft: session.baseText });
          latestInputRef.current = base;
          session.observed = base;
        }
        const insertion = session.separator + finalText;
        const span = session.inputActions.captureInsertion();
        if (session.inputActions.insertText(insertion, span)) {
          const next = session.baseText + insertion;
          session.writtenText = next;
          const observed = Object.assign({}, latestInputRef.current, { draft: next });
          latestInputRef.current = observed;
          session.observed = observed;
          knownPlainDraftRef.current = { sessionId: session.sessionId, text: next };
          return true;
        }
        const ok = writeTranscript(session, finalText);
        if (ok && session.writtenText !== session.baseText) {
          knownPlainDraftRef.current = { sessionId: session.sessionId, text: session.writtenText };
        }
        return ok;
      }

      function retryFromError() {
        if (modeRef.current !== 'error') return;
        const current = latestInputRef.current;
        if (!isSafeDraftBase(current)) {
          setMessage(tRef.current('needPlainDraft'));
          return;
        }
        setRetryAvailable(false);
        setSettingsHelp(false);
        setMessage('');
        setAmplitude(0);
        modeRef.current = 'idle';
        setMode('idle');
        void start();
      }

      /**
       * Drive one segment: refresh partial text at an adaptive cadence, and roll
       * the segment after a quiet pause or at the internal short-segment cap.
       * Rolling never stops capture, so a dictation can run longer than the
       * speech service's per-request limit.
       */
      function advanceSession(session) {
        if (!session || sessionRef.current !== session || session.phase !== 'recording' || session.busy) return;
        const now = nowMs();
        const seconds = session.sampleCount / session.sampleRate;
        const silentFor = now - session.lastVoiceAt;
        const wantRoll = seconds >= session.rollSeconds || (seconds >= 0.5 && silentFor >= SILENCE_MS);
        if (wantRoll) {
          if (!session.rollRequestedAt) session.rollRequestedAt = now;
          if (session.lastResultSamples <= 0 || session.lastAttemptAt < session.rollRequestedAt) {
            maybePump(session, true);
            return;
          }
          rollSegment(session);
          return;
        }
        maybePump(session, false);
      }

      function maybePump(session, force) {
        if (!session || sessionRef.current !== session || session.phase !== 'recording' || session.busy) return;
        const now = nowMs();
        const totalSeconds = session.sampleCount / session.sampleRate;
        if (totalSeconds < (force ? 0.1 : MIN_FIRST_AUDIO_SECONDS)) return;
        if (!force) {
          // Longer segments update less often so the one-shot recognizer's CPU
          // cost does not grow without bound on continuous dictation.
          const delay = Math.min(2500, Math.max(DELAY_MS, totalSeconds * 250));
          if (now - session.lastAttemptAt < delay) return;
          if (session.sampleCount - session.lastAttemptSamples < session.sampleRate * MIN_NEW_AUDIO_SECONDS) return;
        }
        const snapshotSamples = session.sampleCount;
        let wav;
        try { wav = buildWav(session); }
        catch (error) { transcriptionFailure(session, error); return; }
        if (!wav || wav.byteLength <= 44) return;
        session.lastAttemptAt = now;
        session.lastAttemptSamples = snapshotSamples;
        session.busy = true;
        const abort = new AbortController();
        session.abort = abort;
        const signal = abort.signal;
        Promise.resolve().then(() => speechTranscribe({
          audioBase64: toBase64(wav), providerId: session.providerId, language: session.language
        }, signal)).then(result => {
          if (sessionRef.current !== session || session.abort !== abort) return;
          session.abort = null;
          session.busy = false;
          if (signal.aborted) return;
          if (!result || result.ok !== true) {
            transcriptionFailure(session, result && result.error);
            return;
          }
          const text = result.value && typeof result.value.text === 'string' ? result.value.text : '';
          session.segmentText = text;
          session.lastResultSamples = snapshotSamples;
          const displayText = session.committedText + session.segmentText;
          if (!writeTranscript(session, displayText)) {
            failSession(session, tRef.current('draftChanged'), false, false, true);
            return;
          }
          if (sessionRef.current === session && session.phase === 'recording') advanceSession(session);
        }).catch(error => {
          if (sessionRef.current !== session || session.abort !== abort) return;
          session.abort = null;
          session.busy = false;
          if (signal.aborted) return;
          transcriptionFailure(session, error);
        });
      }

      async function finishSession(session) {
        if (!session || sessionRef.current !== session || session.phase !== 'recording') return;
        session.phase = 'stopping';
        clearSessionTimers(session);
        const previousAbort = session.abort;
        session.abort = null;
        if (previousAbort) { try { previousAbort.abort(); } catch (_error) {} }
        session.busy = false;
        modeRef.current = 'stopping';
        setMode('stopping');
        setMessage('');
        await stopCapture(session);
        if (sessionRef.current !== session) return;

        let wav;
        try { wav = buildWav(session); }
        catch (error) { transcriptionFailure(session, error); return; }
        const committedBeforeFinal = session.committedText + session.segmentText;
        if (!wav || wav.byteLength <= 44) {
          if (committedBeforeFinal !== '') {
            if (!commitFinal(session, committedBeforeFinal)) {
              failSession(session, tRef.current('draftChanged'), false, false, true);
              return;
            }
          }
          if (sessionRef.current !== session) return;
          sessionRef.current = null;
          setAmplitude(0);
          if (committedBeforeFinal === '') {
            showNotice(tRef.current('empty'));
          } else {
            setMessage('');
            setSettingsHelp(false);
            setRetryAvailable(false);
            modeRef.current = 'idle';
            setMode('idle');
          }
          return;
        }

        const abort = new AbortController();
        session.abort = abort;
        try {
          const result = await speechTranscribe({
            audioBase64: toBase64(wav), providerId: session.providerId, language: session.language
          }, abort.signal);
          if (sessionRef.current !== session) return;
          session.abort = null;
          if (!result || result.ok !== true) {
            transcriptionFailure(session, result && result.error);
            return;
          }
          const text = result.value && typeof result.value.text === 'string' ? result.value.text : '';
          const finalSegment = text !== '' ? text : session.segmentText;
          const finalText = session.committedText + finalSegment;
          if (finalText !== '') {
            if (!commitFinal(session, finalText)) {
              failSession(session, tRef.current('draftChanged'), false, false, true);
              return;
            }
          }
          if (sessionRef.current !== session) return;
          sessionRef.current = null;
          setAmplitude(0);
          if (finalText === '') {
            showNotice(tRef.current('empty'));
          } else {
            setMessage('');
            setSettingsHelp(false);
            setRetryAvailable(false);
            modeRef.current = 'idle';
            setMode('idle');
          }
        } catch (error) {
          if (sessionRef.current !== session) return;
          session.abort = null;
          transcriptionFailure(session, error);
        }
      }

      async function start() {
        if ((modeRef.current !== 'idle' && modeRef.current !== 'notice') || lockedRef.current) return;
        clearNoticeTimer();
        voiceRegistry.touch(controller);
        const session = {
          id: ++nextIdRef.current, phase: 'starting', abort: null, busy: false,
          sessionId, inputActions, observed: Object.assign({}, latestInputRef.current),
          chunks: [], sampleCount: 0, sampleRate: 16000, lastLevelAt: 0, lastVoiceAt: 0, lastDriveAt: 0,
          baseText: '', separator: '', writtenText: '', committedText: '', segmentText: '',
          providerId: undefined, language: 'auto',
          maxDurationSeconds: 120, maxAudioBytes: 4 * 1024 * 1024,
          rollSeconds: MAX_ROLL_SECONDS, rollRequestedAt: 0,
          lastAttemptAt: 0, lastAttemptSamples: 0, lastResultSamples: 0,
          pumpTimer: undefined, captureStopped: undefined
        };
        sessionRef.current = session;
        setAmplitude(0);
        setSettingsHelp(false);
        setRetryAvailable(false);
        setMessage(tRef.current('checking'));
        modeRef.current = 'starting';
        setMode('starting');

        try {
          const initial = latestInputRef.current;
          if (!isSafeDraftBase(initial)) {
            failSession(session, tRef.current('needPlainDraft'), false, false);
            return;
          }

          let response;
          try { response = await speechCatalog(); }
          catch (error) {
            if (sessionRef.current !== session) return;
            failSession(session, tRef.current('catalogFailed', { message: errorMessage(error) }), true, true);
            return;
          }
          if (sessionRef.current !== session) return;
          if (!response || response.ok !== true) {
            failSession(session, tRef.current('catalogFailed', { message: errorMessage(response && response.error) }), true, true);
            return;
          }
          const catalog = response.value;
          const provider = pickConfiguredProvider(catalog);
          if (!provider) {
            const selected = catalog && Array.isArray(catalog.providers) && catalog.selection
              ? catalog.providers.find(item => item && item.id === catalog.selection.providerId) : undefined;
            failSession(session, providerProblemText(selected, tRef.current), true, true);
            return;
          }
          session.providerId = provider.id;
          session.language = catalog.selection && catalog.selection.language ? catalog.selection.language : 'auto';
          session.maxDurationSeconds = Math.max(1, Number(catalog.maxDurationSeconds) || 120);
          session.maxAudioBytes = Math.max(1024, Number(catalog.maxAudioBytes) || 4 * 1024 * 1024);
          const allowedSeconds = Math.min(session.maxDurationSeconds,
            Math.max(0.5, (session.maxAudioBytes - 44) / 2 / 16000));
          session.rollSeconds = Math.max(0.5, Math.min(MAX_ROLL_SECONDS, allowedSeconds * 0.8));

          const beforeMic = latestInputRef.current;
          if (!isSafeDraftBase(beforeMic)) {
            failSession(session, tRef.current('needPlainDraft'), false, false);
            return;
          }
          session.baseText = beforeMic.draft;
          session.writtenText = beforeMic.draft;
          session.separator = beforeMic.draft !== '' && !/\s$/u.test(beforeMic.draft) ? ' ' : '';
          knownPlainDraftRef.current = { sessionId, text: beforeMic.draft };
          setMessage(tRef.current('requestingMic'));

          const devices = typeof navigator !== 'undefined' && navigator.mediaDevices;
          if (!devices || typeof devices.getUserMedia !== 'function') {
            failSession(session, tRef.current('micUnavailable'), false, false);
            return;
          }
          let stream;
          try {
            stream = await devices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true }, video: false
            });
          } catch (error) {
            if (sessionRef.current !== session) return;
            const key = micErrorKey(error);
            const text = key === 'micFailed'
              ? tRef.current('micFailed', { message: errorMessage(error) })
              : tRef.current(key);
            failSession(session, text, false, true);
            return;
          }
          if (sessionRef.current !== session) {
            try { stream.getTracks().forEach(track => { try { track.stop(); } catch (_error) {} }); } catch (_error) {}
            return;
          }
          session.stream = stream;
          const afterMic = latestInputRef.current;
          if (!afterMic || afterMic.phase !== 'plain' || afterMic.occurrences.length > 0
            || afterMic.draft !== session.baseText) {
            failSession(session, tRef.current('draftChanged'), false, false, true);
            return;
          }

          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) {
            failSession(session, tRef.current('micUnavailable'), false, false);
            return;
          }
          const audioContext = new AudioContextClass();
          session.audioContext = audioContext;
          const source = audioContext.createMediaStreamSource(stream);
          session.source = source;
          const processor = audioContext.createScriptProcessor(4096, 1, 1);
          session.processor = processor;
          const sink = audioContext.createGain();
          sink.gain.value = 0;
          session.sink = sink;
          source.connect(processor);
          processor.connect(sink);
          sink.connect(audioContext.destination);
          session.sampleRate = audioContext.sampleRate || 48000;

          processor.onaudioprocess = event => {
            if (sessionRef.current !== session) return;
            const input = event.inputBuffer.getChannelData(0);
            const copy = new Float32Array(input.length);
            copy.set(input);
            session.chunks.push(copy);
            session.sampleCount += copy.length;
            let sum = 0;
            let count = 0;
            for (let i = 0; i < copy.length; i += 8) { sum += copy[i] * copy[i]; count++; }
            const rms = count ? Math.sqrt(sum / count) : 0;
            const level = Math.max(0, Math.min(1, rms * 9));
            const now = nowMs();
            if (rms > VOICE_RMS_THRESHOLD) session.lastVoiceAt = now;
            if (now - session.lastLevelAt > 70) {
              session.lastLevelAt = now;
              if (mountedRef.current) setAmplitude(level);
            }
            // Background tabs may throttle timers; audio callbacks keep driving
            // partial transcription while the user reads another page/window.
            if (now - session.lastDriveAt > 300) {
              session.lastDriveAt = now;
              advanceSession(session);
            }
          };
          for (const track of stream.getAudioTracks()) {
            track.addEventListener('ended', () => {
              if (sessionRef.current === session && session.phase === 'recording') void finishSession(session);
            }, { once: true });
          }
          try { if (audioContext.state === 'suspended') await audioContext.resume(); } catch (_error) { /* processing is attempted anyway */ }
          if (sessionRef.current !== session) return;

          session.phase = 'recording';
          modeRef.current = 'recording';
          setMode('recording');
          setMessage('');
          session.lastVoiceAt = nowMs();
          session.pumpTimer = setInterval(() => {
            if (sessionRef.current === session) advanceSession(session);
          }, 350);
        } catch (error) {
          if (sessionRef.current === session) {
            failSession(session, tRef.current('startFailed', { message: errorMessage(error) }), false, true);
          }
        }
      }

      controller.sessionId = sessionId;
      controller.toggleFromShortcut = () => {
        const currentMode = modeRef.current;
        if (currentMode === 'idle' || currentMode === 'notice') {
          voiceRegistry.touch(controller);
          void start();
        } else if (currentMode === 'recording') {
          const session = sessionRef.current;
          if (session) void finishSession(session);
        } else if (currentMode === 'starting') {
          cancelActive();
        }
      };
      controller.holdStartFromShortcut = () => {
        if ((modeRef.current !== 'idle' && modeRef.current !== 'notice') || lockedRef.current) return false;
        voiceRegistry.touch(controller);
        void start();
        return true;
      };
      controller.holdEndFromShortcut = () => {
        const currentMode = modeRef.current;
        if (currentMode === 'recording') {
          const session = sessionRef.current;
          if (session) void finishSession(session);
        } else if (currentMode === 'starting') {
          cancelActive();
        }
      };
      actionsRef.current = { finishSession, cancelActive };

      useEffect(() => {
        controller.element = rootRef.current;
        voiceRegistry.add(controller);
        return () => {
          controller.element = null;
          voiceRegistry.remove(controller);
        };
      }, [voiceRegistry]);

      useEffect(() => {
        mountedRef.current = true;
        clearNoticeTimer();
        modeRef.current = 'idle';
        setMode('idle');
        setMessage('');
        setAmplitude(0);
        setSettingsHelp(false);
        setRetryAvailable(false);
        return () => {
          mountedRef.current = false;
          clearNoticeTimer();
          const session = sessionRef.current;
          sessionRef.current = null;
          if (session) {
            clearSessionTimers(session);
            const abort = session.abort;
            session.abort = null;
            if (abort) { try { abort.abort(); } catch (_error) {} }
            session.busy = false;
            restoreOwnedDraft(session);
            void stopCapture(session);
          }
        };
      }, [sessionId]);

      useEffect(() => {
        const onKeyDown = event => {
          if (event.isComposing || event.keyCode === 229) return;
          const target = event.target;
          if (target && typeof target.closest === 'function' && target.closest('[data-streaming-voice-shortcuts]')) return;
          const session = sessionRef.current;
          if (event.key === 'Escape' && session) {
            event.preventDefault();
            actionsRef.current.cancelActive();
            return;
          }
          // Do not let Enter send the still-changing provisional transcript.
          // Scope interception to the composer editor so focused buttons (Cancel,
          // Finish, or host controls) still activate normally. Cover the whole
          // in-progress window, including Ctrl/Cmd+Enter and a second Enter while
          // the final transcription is pending.
          const editing = !!event.target && event.target.isContentEditable === true;
          if (event.key === 'Enter' && editing && !event.shiftKey && session
            && (session.phase === 'recording' || session.phase === 'stopping')) {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (session.phase === 'recording') void actionsRef.current.finishSession(session);
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          document.removeEventListener('keydown', onKeyDown, true);
        };
      }, []);

      const expanded = mode === 'error' || mode === 'notice';
      useEffect(() => {
        onActiveChange(expanded);
        return () => { onActiveChange(false); };
      }, [expanded, onActiveChange]);

      const preventMouseDown = event => { event.preventDefault(); };
      const styleElement = h('style', { key: 'svi-style' }, CSS);
      const isError = mode === 'error';
      const isNotice = mode === 'notice';
      const isLive = mode === 'starting' || mode === 'recording' || mode === 'stopping';
      const shortcutHint = t('shortcutHint', {
        hold: shortcutBindingLabel(shortcuts.hold),
        toggle: shortcutBindingLabel(shortcuts.toggle)
      });
      const buttonTitle = t('startTitle') + ' — ' + shortcutHint;
      const triggerName = mode === 'recording'
        ? t('stopLabel') : mode === 'starting' ? t('cancelLabel') : t('startLabel');
      const statusAnnouncement = mode === 'recording'
        ? t('listening') : mode === 'starting' ? t('checking') : mode === 'stopping' ? t('finishing') : '';

      const trigger = h(React.Fragment, null,
        isLive ? h(WaveBurst, { level: amplitude }) : null,
        h('button', {
          type: 'button', className: 'svi-trigger' + (isLive ? ' svi-live' : ''),
          'data-streaming-voice-trigger': 'true', 'data-streaming-voice-mode': mode,
          'aria-label': triggerName, 'aria-busy': mode === 'starting' || mode === 'stopping',
          title: buttonTitle,
          disabled: mode === 'stopping' || (mode === 'idle' && locked),
          onMouseDown: preventMouseDown,
          onClick: () => {
            if (modeRef.current === 'idle') { void start(); return; }
            if (modeRef.current === 'recording') {
              const session = sessionRef.current;
              if (session) void finishSession(session);
              return;
            }
            if (modeRef.current === 'starting') cancelActive();
          }
        }, h(MicIcon, { size: 18 })));

      const errorRow = h('div', { className: 'svi-row', 'data-streaming-voice-activity': mode },
        h('button', {
          type: 'button', className: 'svi-round', 'aria-label': t('closeLabel'), title: t('closeLabel'),
          onMouseDown: preventMouseDown, onClick: cancelActive
        }, h(CloseIcon)),
        h('span', { className: 'svi-error', role: 'status' }, message),
        settingsHelp
          ? h('button', {
            type: 'button', className: 'svi-link', onMouseDown: preventMouseDown,
            onClick: () => {
              if (!openVoiceSettings || !openVoiceSettings()) setMessage(t('settingsUnavailable'));
            }
          }, t('openSettings'))
          : null,
        retryAvailable
          ? h('button', {
            type: 'button', className: 'svi-link', onMouseDown: preventMouseDown,
            onClick: retryFromError
          }, t('retryLabel'))
          : null);

      const noticeRow = h('div', {
        className: 'svi-row', role: 'status', 'data-streaming-voice-notice': 'true'
      }, h('span', { className: 'svi-notice' }, message));

      return h(React.Fragment, null, styleElement,
        h('span', {
          ref: rootRef, className: 'svi-root' + (expanded ? ' svi-root-error' : ''),
          'data-streaming-voice-root': 'true'
        },
        isError ? errorRow : isNotice ? noticeRow : trigger,
        isLive ? h('span', { className: 'svi-sr', role: 'status', 'aria-live': 'polite' }, statusAnnouncement) : null));
    }

    function ShortcutRow(props) {
      const { kind, binding, other, label, hint, t, onCommit } = props;
      const [capturing, setCapturing] = useState(false);
      const [notice, setNotice] = useState('');
      const buttonRef = useRef(null);
      useEffect(() => {
        if (capturing && buttonRef.current) buttonRef.current.focus();
      }, [capturing]);
      const cancel = () => { setCapturing(false); setNotice(''); };
      const onKeyDown = event => {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
          cancel();
          return;
        }
        if (event.key === 'Dead' || event.key === 'Process' || !event.code) return;
        if (/^(Shift|Control|Alt|Meta|OS)(Left|Right)$/.test(event.code)) return;
        const candidate = eventBinding(event);
        if (!candidate || !candidate.code) return;
        if (sameBinding(candidate, other)) {
          setNotice(t('shortcutDuplicate'));
          return;
        }
        onCommit(candidate);
        setCapturing(false);
        setNotice('');
      };
      return h(React.Fragment, null,
        h('div', { className: 'svi-settings-row' },
          h('div', { className: 'svi-settings-text' },
            h('span', { className: 'svi-settings-name' }, label),
            h('span', { className: 'svi-settings-hint' }, hint)),
          h('div', { className: 'svi-settings-actions' },
            h('span', { className: 'svi-keycap', 'aria-live': 'polite' },
              capturing ? t('shortcutRecording') : shortcutBindingLabel(binding)),
            h('button', {
              ref: buttonRef, type: 'button', className: 'svi-settings-button',
              autoFocus: capturing, 'data-streaming-voice-record-shortcut': kind,
              onKeyDown: capturing ? onKeyDown : undefined,
              onBlur: capturing ? cancel : undefined,
              onClick: () => {
                if (capturing) { cancel(); return; }
                setNotice('');
                setCapturing(true);
              }
            }, capturing ? t('shortcutCancelChange') : t('shortcutChange')))),
        notice ? h('p', { className: 'svi-settings-notice', role: 'alert' }, notice) : null);
    }

    function StreamingVoiceSettings(props) {
      const { view, t, shortcutStore } = props;
      const shortcuts = useSyncExternalStore(shortcutStore.subscribe, shortcutStore.getSnapshot);
      if (view === 'summary') {
        return h('span', null, t('shortcutSettingsSummary', {
          hold: shortcutBindingLabel(shortcuts.hold),
          toggle: shortcutBindingLabel(shortcuts.toggle)
        }));
      }
      return h(React.Fragment, null,
        h('style', { key: 'svi-settings-style' }, CSS),
        h('div', { className: 'svi-settings', 'data-streaming-voice-shortcuts': 'true' },
          h('h3', { className: 'svi-settings-title' }, t('shortcutSettingsTitle')),
          h('p', { className: 'svi-settings-desc' }, t('shortcutSettingsDescription')),
          h(ShortcutRow, {
            kind: 'hold', binding: shortcuts.hold, other: shortcuts.toggle,
            label: t('shortcutHoldName'), hint: t('shortcutHoldHint'), t,
            onCommit: binding => shortcutStore.save({ hold: binding })
          }),
          h(ShortcutRow, {
            kind: 'toggle', binding: shortcuts.toggle, other: shortcuts.hold,
            label: t('shortcutToggleName'), hint: t('shortcutToggleHint'), t,
            onCommit: binding => shortcutStore.save({ toggle: binding })
          })));
    }

    return {
      inject: ['remote', 'slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        const shortcutStore = createShortcutStore();
        const voiceRegistry = createVoiceRegistry();
        const disposeGlobalShortcuts = installGlobalVoiceShortcuts(shortcutStore, voiceRegistry);
        const voiceUi = ctx.inject(['remote.speech', 'slots', 'locale'], scope => {
          const api = {
            shortcutStore,
            voiceRegistry,
            speechCatalog: () => scope.remote.speech.catalog(),
            speechTranscribe: (request, signal) => scope.remote.speech.transcribe(request, signal),
            openVoiceSettings: () => {
              const navigation = ctx.get('pluginNavigation');
              if (!navigation || typeof navigation.openBundle !== 'function') return false;
              try {
                navigation.openBundle('@deepseek-ai/dsh-experimental-voice-input-bundle');
                return true;
              } catch (_error) {
                return false;
              }
            }
          };
          scope.slots.inject('conversation.input.activity', () => scope.slots.register({
            name: 'conversation.input.activity', priority: -100, locale: NS,
            inject: () => api
          }, StreamingVoice));
          scope.slots.inject('plugins.bundle.config', () => scope.slots.register({
            name: 'plugins.bundle.config', key: '@qiychen3020/dsh-streaming-voice-input', locale: NS,
            inject: () => api
          }, StreamingVoiceSettings));
        });
        return async () => {
          disposeGlobalShortcuts();
          await voiceUi.dispose();
        };
      },
      __test: {
        encodeWave, resampleLinear, pickConfiguredProvider, providerProblemText,
        recordableProvider, buildWav, errorMessage, isPlainDraftBase, rollSegment, dropLeadingSamples,
        normalizeShortcutBinding, shortcutBindingLabel, sameBinding, eventBinding, createShortcutStore
      }
    };
  }
});

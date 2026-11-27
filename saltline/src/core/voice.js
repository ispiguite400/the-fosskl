/*
 * Spoken dialogue, with Microsoft's text-to-speech voices.
 *
 * Two providers:
 *  - "browser" (default): the Web Speech API. On Windows and in Microsoft Edge
 *    the browser's voices ARE Microsoft's: "Microsoft Guy/Aria/Jenny/Andrew/
 *    Christopher... Online (Natural)" in Edge, "Microsoft David/Zira/Mark" on
 *    Windows. Each character asks for Microsoft voices first, in order, and
 *    falls back to whatever the system has.
 *  - "azure": Microsoft's Azure AI Speech neural voices over its REST API, for
 *    any browser, with your own key and region (Settings > Voices). The key
 *    stays in this browser's storage and is sent only to Microsoft.
 *
 * Every line is also shown as a subtitle, so the game works with voices off.
 */

// per speaker: Microsoft voices in order of preference, then pitch and rate shaping
export const CAST = {
  dez:    { name: 'Dez', color: '#f08a3c', ms: ['Microsoft Andrew', 'Microsoft Guy', 'Microsoft Brian', 'Microsoft Mark', 'Microsoft David'], azure: 'en-US-AndrewNeural', pitch: 1.05, rate: 1.06, gender: 'm' },
  sol:    { name: 'Sol', color: '#d0505a', ms: ['Microsoft Aria', 'Microsoft Jenny', 'Microsoft Emma', 'Microsoft Michelle', 'Microsoft Zira'], azure: 'en-US-AriaNeural', pitch: 0.98, rate: 1.02, gender: 'f' },
  teo:    { name: 'Teo', color: '#c0583a', ms: ['Microsoft Christopher', 'Microsoft Davis', 'Microsoft Roger', 'Microsoft Steffan', 'Microsoft David'], azure: 'en-US-ChristopherNeural', pitch: 0.82, rate: 0.94, gender: 'm' },
  vargas: { name: 'Vargas', color: '#e3c27a', ms: ['Microsoft Jorge', 'Microsoft Alvaro', 'Microsoft Eric', 'Microsoft Roger', 'Microsoft David'], azure: 'en-US-EricNeural', pitch: 0.86, rate: 0.92, gender: 'm' },
  nico:   { name: 'Nico', color: '#5bc8c8', ms: ['Microsoft Brian', 'Microsoft Eric', 'Microsoft Guy', 'Microsoft Mark'], azure: 'en-US-BrianNeural', pitch: 1.15, rate: 1.12, gender: 'm' },
  dispatch: { name: 'Dispatch', color: '#7fb4d8', ms: ['Microsoft Michelle', 'Microsoft Jenny', 'Microsoft Zira'], azure: 'en-US-MichelleNeural', pitch: 1.0, rate: 1.15, gender: 'f' },
  dj:     { name: 'DJ Marisma', color: '#ffd166', ms: ['Microsoft Emma', 'Microsoft Ava', 'Microsoft Jenny', 'Microsoft Zira'], azure: 'en-US-EmmaNeural', pitch: 1.08, rate: 1.08, gender: 'f' },
  djtalk: { name: 'Big Rudy', color: '#9be36b', ms: ['Microsoft Roger', 'Microsoft Davis', 'Microsoft Guy', 'Microsoft David'], azure: 'en-US-RogerNeural', pitch: 0.92, rate: 1.0, gender: 'm' },
  ped:    { name: '', color: '#dddddd', ms: ['Microsoft Eric', 'Microsoft Guy', 'Microsoft Mark'], azure: 'en-US-GuyNeural', pitch: 1, rate: 1.05, gender: 'm' },
  pedf:   { name: '', color: '#dddddd', ms: ['Microsoft Jenny', 'Microsoft Aria', 'Microsoft Zira'], azure: 'en-US-JennyNeural', pitch: 1.05, rate: 1.05, gender: 'f' }
};

export class Voice {
  constructor(settings) {
    this.s = settings;           // { enabled, provider, azureKey, azureRegion, volume, picks: {speaker: voiceName} }
    this.synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    this.voices = [];
    this.queue = []; this.busy = false; this.onLine = null; this.onEnd = null;
    this.audio = null;
    const load = () => { this.voices = this.synth ? this.synth.getVoices() : []; };
    load();
    if (this.synth) this.synth.onvoiceschanged = load;
    this.cache = new Map();
  }
  get microsoftVoices() { return this.voices.filter((v) => /microsoft/i.test(v.name)); }
  // the browser voice a speaker gets: the player's pick, then Microsoft by preference, then any English voice of the right kind
  voiceFor(id) {
    const c = CAST[id] || CAST.ped, pick = this.s.picks && this.s.picks[id];
    if (pick) { const v = this.voices.find((x) => x.name === pick); if (v) return v; }
    for (const want of c.ms) { const v = this.voices.find((x) => x.name.startsWith(want)); if (v) return v; }
    const ms = this.microsoftVoices.filter((v) => /^en/i.test(v.lang));
    if (ms.length) return ms[(id.length * 7) % ms.length];
    const en = this.voices.filter((v) => /^en/i.test(v.lang));
    return en.length ? en[(id.length * 3) % en.length] : this.voices[0] || null;
  }
  // say a line: returns a promise that resolves when it has been spoken (or would have been read)
  // say a line. Ambient lines (crowd shouts, radio DJs) are dropped when someone is already talking,
  // and a story line cuts an ambient one off, so chatter never holds up the dialogue
  say(id, text, opts = {}) {
    if (opts.ambient && (this.busy || this.queue.length)) return Promise.resolve();
    if (!opts.ambient && this.busy && this.current && this.current.opts.ambient) this.cutAmbient();
    return new Promise((resolve) => { this.queue.push({ id, text, resolve, opts }); this.pump(); });
  }
  cutAmbient() {
    const q = this.current; this.current = null;
    if (this.synth) this.synth.cancel();
    if (this.audio) { this.audio.pause(); this.audio = null; }
    clearTimeout(this.timer); this.busy = false;
    if (q) q.resolve();
  }
  stop() {
    for (const q of this.queue) q.resolve(); this.queue = [];
    if (this.current) { this.current.resolve(); this.current = null; }      // whoever waits on the line in progress carries on
    if (this.synth) this.synth.cancel();
    if (this.audio) { this.audio.pause(); this.audio = null; }
    if (this.timer) clearTimeout(this.timer);
    this.busy = false; this.onEnd && this.onEnd();
  }
  pump() {
    if (this.busy || !this.queue.length) return;
    const q = this.queue.shift();
    this.busy = true; this.current = q;
    const c = CAST[q.id] || CAST.ped;
    this.onLine && this.onLine(c.name || q.opts.name || '', q.text, c.color, q.opts);
    const readTime = 1200 + q.text.length * 55;
    const done = () => { if (!this.busy || this.current !== q) return; this.busy = false; this.current = null; clearTimeout(this.timer); this.onEnd && this.onEnd(); q.resolve(); setTimeout(() => this.pump(), 120); };
    this.timer = setTimeout(done, readTime + 9000);           // never hang the game on a voice that never ends
    if (!this.s.enabled) { clearTimeout(this.timer); this.timer = setTimeout(done, readTime); return; }
    if (this.s.provider === 'azure' && this.s.azureKey) { this.azure(q.id, q.text).then(done, () => this.browser(q, c, done, readTime)); return; }
    this.browser(q, c, done, readTime);
  }
  browser(q, c, done, readTime) {
    if (!this.synth) { clearTimeout(this.timer); this.timer = setTimeout(done, readTime); return; }
    const u = new SpeechSynthesisUtterance(q.text);
    const v = this.voiceFor(q.id);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.pitch = c.pitch * (q.opts.pitch || 1); u.rate = c.rate * (q.opts.rate || 1); u.volume = this.s.volume ?? 1;
    u.onend = done; u.onerror = done;
    this.synth.speak(u);
  }
  // Azure AI Speech (Microsoft neural voices) over REST
  async azure(id, text) {
    const c = CAST[id] || CAST.ped;
    const key = id + '|' + text;
    let url = this.cache.get(key);
    if (!url) {
      const region = (this.s.azureRegion || 'eastus').trim();
      const voice = (this.s.picks && this.s.picks['azure:' + id]) || c.azure;
      const esc = text.replace(/[<>&'"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[ch]);
      const pitch = Math.round((c.pitch - 1) * 50), rate = Math.round((c.rate - 1) * 100);
      const ssml = `<speak version='1.0' xml:lang='en-US'><voice name='${voice}'><prosody pitch='${pitch >= 0 ? '+' : ''}${pitch}%' rate='${rate >= 0 ? '+' : ''}${rate}%'>${esc}</prosody></voice></speak>`;
      const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': this.s.azureKey, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3' },
        body: ssml
      });
      if (!r.ok) throw new Error('Azure TTS ' + r.status);
      url = URL.createObjectURL(await r.blob());
      this.cache.set(key, url);
    }
    return new Promise((res, rej) => {
      const a = new Audio(url); a.volume = this.s.volume ?? 1; this.audio = a;
      a.onended = () => res(); a.onerror = () => rej(new Error('audio')); a.play().catch(rej);
    });
  }
}

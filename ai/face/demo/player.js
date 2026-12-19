// 写真の上の顔をLottieで動かす。new MichimonFace(要素, データ, フォルダ, 顔のLottie) で使う。
// 先に lottie_light.min.js を読み込む。顔のLottieは lottie.js の MichimonLottie[名前]。
const MOUTH_FRAME = [0, 10, 15]; // 口の形(0=閉じる 1=半分 2=大きく)のコマ
const MOUTH_CANVAS = 1.6; // 口の画面の幅。lottie_face.py と同じ値
class MichimonFace {
  constructor(stage, item, folder, faces) {
    this.stage = stage; this.item = item; this.folder = folder; this.faces = faces;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.talking = false; this.shape = 0;
    stage.replaceChildren();
    this.photo = new Image(); this.photo.src = folder + (item.photo || 'photo.jpg');
    this.photo.className = 'photo'; this.photo.alt = item.target;
    stage.append(this.photo);
    this.setMood('normal');
    const loop = now => {
      if (!stage.isConnected || this.ended) return;
      this.move(now); requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  part(animationData, x, y, w) {
    const box = document.createElement('div');
    box.className = 'part'; box.setAttribute('aria-hidden', 'true');
    box.style.left = x * 100 + '%'; box.style.top = y * 100 + '%';
    box.style.width = w * 100 + '%';
    box.style.aspectRatio = animationData.w + ' / ' + animationData.h;
    this.stage.append(box);
    const movie = lottie.loadAnimation({
      container: box, renderer: 'svg', loop: true, autoplay: false, animationData });
    return { box, movie };
  }
  clear() {
    for (const { box, movie } of this.parts || []) { movie.destroy(); box.remove(); }
    this.parts = [];
  }
  setMood(mood) {
    this.stop();
    this.clear();
    const data = this.data = this.item[mood], at = data.layout;
    this.mood = mood;
    const face = this.faces[mood];
    this.mouth = this.part(face.mouth, at.mouth_x, at.mouth_y,
      at.mouth_w[2] * MOUTH_CANVAS);
    this.eyes = this.part(face.eyes, at.eye_x, at.eye_y, at.eye_w);
    this.parts = [this.mouth, this.eyes];
    if (!this.calm) this.eyes.movie.play(); // まばたきは目のLottieに入っている
    this.show(0);
  }
  show(shape) {
    this.shape = shape;
    this.mouth.movie.goToAndStop(MOUTH_FRAME[shape], true);
  }
  move(now) {
    const t = now / 1000, lively = this.calm ? 0 : this.talking ? 1 : 0.35;
    const tilt = this.data.layout.tilt + Math.sin(t * 5) * 2 * lively;
    const bob = Math.sin(t * 8) * 2.5 * lively;
    const look = Math.sin(t * 1.3) * 1.2 * lively;
    const base = `translate(-50%,-50%) translate(${look}px,${bob}px) rotate(${tilt}deg)`;
    for (const { box } of this.parts) box.style.transform = base;
    if (this.talking) {
      const seconds = this.audio ? this.audio.currentTime : (now - this.began) / 1000;
      const index = Math.floor(seconds / this.item.step);
      // 読み上げに切り替えたときは、長さが変わるので口の形をくり返す
      const shapes = this.clip.shapes;
      const shape = shapes[this.audio ? index : index % shapes.length] ?? 0;
      if (shape !== this.shape) this.show(shape);
    }
  }
  // clip を省くと、今の表情のセリフを話す。触られたときは item.tapped の1つを渡す
  async speak(clip = this.data) {
    this.stop();
    this.clip = clip;
    const audio = this.audio = new Audio(clip.audio.startsWith('data:') ? clip.audio : this.folder + clip.audio);
    let failed = false;
    const done = new Promise(resolve => {
      audio.onended = resolve; this.cancel = resolve;
      audio.onerror = () => { failed = true; resolve(); };
    });
    try { await audio.play(); this.talking = this.audio === audio; } catch { failed = true; }
    if (!failed) await done;
    if (this.audio !== audio) return; // 話している間に次の操作があった
    this.stop();
    if (failed) await this.readAloud(clip);
  }
  // 音声ファイルが使えないときは、ブラウザの読み上げで話す
  readAloud(clip) {
    if (!window.speechSynthesis) return;
    const voice = new SpeechSynthesisUtterance(clip.speech || clip.line);
    voice.lang = 'ja-JP';
    return new Promise(resolve => {
      const end = () => { if (this.reading === voice) this.stop(); resolve(); };
      voice.onstart = () => { this.began = performance.now(); this.talking = true; };
      voice.onend = end; voice.onerror = end;
      this.reading = voice; this.cancel = resolve;
      speechSynthesis.speak(voice);
    });
  }
  stop() {
    this.talking = false;
    if (this.audio) { this.audio.pause(); this.audio = null; }
    if (this.reading) { this.reading = null; speechSynthesis.cancel(); }
    if (this.cancel) { this.cancel(); this.cancel = null; }
    if (this.mouth) this.show(0);
  }
  close() { this.stop(); this.clear(); this.mouth = null; this.ended = true; }
}

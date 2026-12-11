/* Taking a photo without leaving the page.
 *
 * A file input with capture="environment" hands the phone to the camera app.
 * Coming back from it, a phone can reload the page, and the picture goes with
 * the page: the chat sheet, the reply being written, the photo itself. Here
 * the camera stream opens in a layer over the page instead, so nothing is
 * reloaded and the shot comes back as a File the caller can send.
 *
 * take() resolves with a File, or null when the person closed the camera. It
 * throws when the page cannot have the camera (no camera, permission refused,
 * or a page that is not secure); the caller then falls back to the file input. */
const CameraCapture = (() => {
  /* A phone camera writes 4000 pixels wide; more than this only costs memory
     to decode and time to upload, and the chat shows it far smaller. */
  const MAX_EDGE = 2560;
  const START_TIMEOUT = 12000;

  const usable = () => Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  function shotFrom(video) {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new Error('The camera has not started yet.');
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error('The photo could not be saved.'));
        const ext = /webp/i.test(blob.type) ? 'webp' : 'jpg';
        resolve(new File([blob], 'photo-' + Date.now() + '.' + ext, { type: blob.type || 'image/jpeg' }));
      }, 'image/webp', 0.92);
    });
  }

  async function take() {
    if (!usable()) throw new Error('This browser cannot open the camera here.');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } },
      audio: false,
    });
    const scrim = document.createElement('div');
    scrim.className = 'camera-scrim';
    scrim.innerHTML = `<video class="camera-view" playsinline autoplay muted></video>
      <div class="camera-bar">
        <button class="camera-cancel" type="button">Cancel</button>
        <button class="camera-shutter" type="button" aria-label="Take the photo" disabled></button>
      </div>`;
    const video = scrim.querySelector('.camera-view');
    const shutter = scrim.querySelector('.camera-shutter');
    const cancel = scrim.querySelector('.camera-cancel');
    document.body.appendChild(scrim);
    video.srcObject = stream;

    const stop = () => {
      for (const track of stream.getTracks()) track.stop();
      video.srcObject = null;
      scrim.remove();
      document.removeEventListener('keydown', onKey);
      clearTimeout(guard);
    };
    const onKey = event => { if (event.key === 'Escape') done(null); };
    let done = () => {};
    const result = new Promise(resolve => { done = resolve; });
    document.addEventListener('keydown', onKey);
    /* A camera that never delivers a frame would leave the person looking at a
       black screen with no way out but Cancel. */
    const guard = setTimeout(() => done(null), START_TIMEOUT);

    video.addEventListener('loadedmetadata', () => { shutter.disabled = false; });
    video.addEventListener('playing', () => { shutter.disabled = false; });
    cancel.addEventListener('click', () => done(null));
    shutter.addEventListener('click', () => {
      shutter.disabled = true;
      shotFrom(video).then(done, () => done(null));
    });

    const shot = await result;
    stop();
    return shot;
  }

  return { take, usable };
})();

/**
 * LiveStreamBus: keeps active MediaStream references (webcam / screen share) alive across
 * LiveStreamModal -> FeedItem inside the vertical Scroll feed without killing active tracks
 * when the host closes the modal to watch/host their live directly in the scroll.
 */

const activeLiveStreams = new Map<string, MediaStream>();
const listeners = new Set<() => void>();

export function setLiveStream(postId: string, stream: MediaStream | null): void {
  if (stream) {
    activeLiveStreams.set(postId, stream);
  } else {
    activeLiveStreams.delete(postId);
  }
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function getLiveStream(postId: string): MediaStream | null {
  return activeLiveStreams.get(postId) || null;
}

export function stopLiveStream(postId: string): void {
  const existing = activeLiveStreams.get(postId);
  if (existing) {
    try {
      existing.getTracks().forEach((track) => track.stop());
    } catch {
      // ignore track stop error
    }
    activeLiveStreams.delete(postId);
  }
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function subscribeLiveStreams(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

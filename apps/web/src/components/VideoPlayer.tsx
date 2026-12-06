'use client';

import * as React from 'react';

interface VideoPlayerProps {
  lessonId: string;
  videoUrl: string;
  initialWatchedSeconds?: number;
  autoPlay?: boolean;
  onProgressHeartbeat: (watchedSeconds: number) => void;
  onVideoEnded: (watchedSeconds: number) => void;
}

const HEARTBEAT_INTERVAL_SEC = 10;

export function VideoPlayer({
  lessonId,
  videoUrl,
  initialWatchedSeconds = 0,
  autoPlay = false,
  onProgressHeartbeat,
  onVideoEnded,
}: VideoPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const lastReportedRef = React.useRef<number>(0);

  React.useEffect(() => {
    lastReportedRef.current = 0;
  }, [lessonId]);

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    if (
      initialWatchedSeconds > 0 &&
      Number.isFinite(el.duration) &&
      initialWatchedSeconds < el.duration - 2
    ) {
      el.currentTime = initialWatchedSeconds;
      lastReportedRef.current = initialWatchedSeconds;
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const currentSec = Math.floor(el.currentTime);
    if (currentSec - lastReportedRef.current >= HEARTBEAT_INTERVAL_SEC) {
      lastReportedRef.current = currentSec;
      onProgressHeartbeat(currentSec);
    }
  };

  const handleEnded = () => {
    const el = videoRef.current;
    const finalSec = el ? Math.floor(el.duration || el.currentTime || 0) : 0;
    lastReportedRef.current = finalSec;
    onVideoEnded(finalSec);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-black shadow-sm">
      <video
        ref={videoRef}
        key={lessonId}
        src={videoUrl}
        controls
        autoPlay={autoPlay}
        playsInline
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        className="aspect-video w-full"
      >
        Your browser does not support HTML5 video playback.
      </video>
    </div>
  );
}

import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { X, Trash2, ChevronLeft, ChevronRight, Music, FileText, Archive, AlertCircle, ZoomIn, ZoomOut, RotateCw, Download, Maximize2, Info, Play, Pause, Volume2, VolumeX, RefreshCw } from "lucide-react";
import { memoriesAPI } from "../../services/api";
import { getMediaKind, getMediaTypeLabel } from "../../utils/media";

function Lightbox({
  item,
  memoryId,
  onClose,
  onDeleted,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  isOwner,
  currentIndex,
  totalItems,
  allItems,
  onThumbnailClick,
}) {
  const [deleting, setDeleting] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Image viewer state
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Video player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showVideoControls, setShowVideoControls] = useState(true);
  const videoRef = useRef(null);
  const controlsTimeoutRef = useRef(null);

  // UI state
  const [showInfoPanel, setShowInfoPanel] = useState(false);

  const imageRef = useRef(null);
  const containerRef = useRef(null);

  const kind = useMemo(() => (item ? getMediaKind(item) : "other"), [item]);

  // Reset state when item changes
  useEffect(() => {
    if (!item) return;

    setTimeout(() => {
      setZoom(1);
      setRotation(0);
      setPan({ x: 0, y: 0 });
      setIsDragging(false);
      setMediaError(false);
      setShowVideoControls(true);
      setShowInfoPanel(false);

      // Only set loading for media types that actually need to load
      if (["image", "video", "audio"].includes(kind)) {
        setIsLoading(true);
      } else {
        setIsLoading(false);
      }

      if (kind === "video") {
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
      }
    }, 0);
  }, [item, kind]);

  // Image control functions
  const handleZoomIn = useCallback(() => {
    setZoom(prev => Math.min(prev + 0.25, 3));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom(prev => Math.max(prev - 0.25, 0.5));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleRotate = useCallback(() => {
    setRotation(prev => (prev + 90) % 360);
  }, []);

  const handleWheel = useCallback((e) => {
    if (kind === "image") {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.25 : 0.25;
      setZoom(prev => Math.max(0.5, Math.min(3, prev + delta)));
    }
  }, [kind]);

  // Pan handlers
  const handlePanStart = useCallback((e) => {
    if (zoom > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  }, [zoom, pan]);

  const handlePanMove = useCallback((e) => {
    if (isDragging) {
      setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
  }, [isDragging, dragStart]);

  const handlePanEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Video control functions
  const togglePlay = useCallback(() => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  }, [isPlaying]);

  const toggleMute = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  }, [isMuted]);

  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  }, []);

  const handleLoadedMetadata = useCallback(() => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
      setIsLoading(false);
    }
  }, []);

  const handleSeek = useCallback((e) => {
    const video = videoRef.current;
    if (video && duration > 0) {
      const seekTime = (e.target.value / 100) * duration;
      video.currentTime = seekTime;
      setCurrentTime(seekTime);
    }
  }, [duration]);

  const handleVolumeChange = useCallback((e) => {
    const video = videoRef.current;
    if (video) {
      const newVolume = e.target.value / 100;
      video.volume = newVolume;
      setVolume(newVolume);
      setIsMuted(newVolume === 0);
    }
  }, []);

  const handleSpeedChange = useCallback((speed) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      setPlaybackSpeed(speed);
    }
  }, []);

  const handleVideoFullscreen = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        video.requestFullscreen();
      }
    }
  }, []);

  const handlePictureInPicture = useCallback(async () => {
    const video = videoRef.current;
    if (video) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await video.requestPictureInPicture();
        }
      } catch (err) {
        console.error("PiP error:", err);
      }
    }
  }, []);

  const showVideoControlsTemporarily = useCallback(() => {
    setShowVideoControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) {
        setShowVideoControls(false);
      }
    }, 3000);
  }, [isPlaying]);

  // Download function
  const handleDownload = useCallback(() => {
    if (item?.url) {
      const link = document.createElement('a');
      link.href = item.url;
      link.download = item.caption || item.title || 'media';
      link.target = '_blank';
      link.click();
    }
  }, [item]);

  // Fullscreen function for images
  const handleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (container) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        container.requestFullscreen();
      }
    }
  }, []);

  // Format time helper
  const formatTime = useCallback((seconds) => {
    if (!seconds || isNaN(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Retry function for error state
  const handleRetry = useCallback(() => {
    setMediaError(false);
    setIsLoading(true);
  }, []);

  useEffect(() => {

    if (!item) return;

    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
      if (e.key === "ArrowLeft") onPrev?.();
      if (e.key === "ArrowRight") onNext?.();
      if (kind === "image") {
        if (e.key === "+" || e.key === "=") handleZoomIn();
        if (e.key === "-" || e.key === "_") handleZoomOut();
        if (e.key === "r" || e.key === "R") handleRotate();
        if (e.key === "0") handleResetZoom();
      }
      if (kind === "video") {
        if (e.key === " " || e.key === "Space") {
          e.preventDefault();
          togglePlay();
        }
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, [item, kind, onClose, onPrev, onNext, handleZoomIn, handleZoomOut, handleRotate, handleResetZoom, togglePlay]);

  if (!item) return null;

  const canDelete = Boolean(isOwner && memoryId && item.id && item.id !== "cover-image");
  const title = item.caption || item.title || getMediaTypeLabel(item);
  const hasUrl = Boolean(item.url);

  const handleDelete = async () => {
    if (!canDelete) return;
    const confirmed = window.confirm("Delete this media? This can't be undone.");
    if (!confirmed) return;

    setDeleting(true);
    try {
      await memoriesAPI.deleteMedia(memoryId, item.id);
      onDeleted?.(item.id);
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to delete media");
      setDeleting(false);
    }
  };

  const renderMedia = () => {
    if (!hasUrl) {
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px", color: "var(--text-secondary)" }}>
          <AlertCircle size={56} style={{ color: "#ef4444" }} />
          <h3 style={{ margin: 0, color: "var(--text-primary)" }}>Media URL unavailable</h3>
          <p style={{ margin: 0, maxWidth: "420px", textAlign: "center" }}>
            This media item is missing a URL or the file could not be loaded.
          </p>
        </div>
      );
    }

    if (mediaError) {
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px", color: "var(--text-secondary)" }}>
          <AlertCircle size={56} style={{ color: "#ef4444" }} />
          <h3 style={{ margin: 0, color: "var(--text-primary)" }}>
            {kind === "image" ? "Unable to load image" : kind === "video" ? "Unable to play this video" : kind === "audio" ? "Unable to play this audio" : "Unable to preview this file"}
          </h3>
          <div style={{ display: "flex", gap: "12px" }}>
            <button
              onClick={handleRetry}
              style={{
                padding: "8px 16px",
                background: "var(--accent-primary)",
                border: "none",
                borderRadius: "8px",
                color: "#fff",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: "600"
              }}
            >
              Retry
            </button>
            <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-primary)", textDecoration: "none", padding: "8px 16px" }}>
              Open in new tab
            </a>
          </div>
          <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
            {hasPrev && (
              <button
                onClick={onPrev}
                style={{
                  padding: "8px 16px",
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: "8px",
                  color: "#fff",
                  cursor: "pointer",
                  fontSize: "14px"
                }}
              >
                Previous
              </button>
            )}
            {hasNext && (
              <button
                onClick={onNext}
                style={{
                  padding: "8px 16px",
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: "8px",
                  color: "#fff",
                  cursor: "pointer",
                  fontSize: "14px"
                }}
              >
                Next
              </button>
            )}
          </div>
        </div>
      );
    }

    if (kind === "image") {
      return (
        <div
          ref={containerRef}
          style={{
            position: "relative",
            maxWidth: "95vw",
            maxHeight: "85vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            cursor: zoom > 1 ? (isDragging ? "grabbing" : "grab") : "default"
          }}
          onWheel={handleWheel}
          onMouseDown={handlePanStart}
          onMouseMove={handlePanMove}
          onMouseUp={handlePanEnd}
          onMouseLeave={handlePanEnd}
        >
          <img
            ref={imageRef}
            src={item.url}
            alt={title}
            style={{
              maxWidth: "95vw",
              maxHeight: "85vh",
              objectFit: "contain",
              transition: "transform 0.2s ease-out",
              transform: `scale(${zoom}) rotate(${rotation}deg) translate(${pan.x}px, ${pan.y}px)`,
              borderRadius: "8px",
              userSelect: "none"
            }}
            onError={() => {
              setMediaError(true);
              setIsLoading(false);
            }}
            onLoad={() => setIsLoading(false)}
            draggable={false}
          />
        </div>
      );
    }

    if (kind === "video") {
      return (
        <div
          style={{
            position: "relative",
            maxWidth: "95vw",
            maxHeight: "85vh",
            background: "#000",
            borderRadius: "12px",
            overflow: "hidden"
          }}
          onMouseMove={showVideoControlsTemporarily}
          onMouseEnter={showVideoControlsTemporarily}
        >
          <video
            ref={videoRef}
            src={item.url}
            preload="metadata"
            poster={item.posterUrl || item.thumbnailUrl || undefined}
            style={{
              width: "100%",
              height: "100%",
              maxHeight: "85vh",
              display: "block",
              objectFit: "contain",
              cursor: isPlaying ? "none" : "pointer"
            }}
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onCanPlay={() => setIsLoading(false)}
            onError={() => {
              setMediaError(true);
              setIsLoading(false);
            }}
            onEnded={() => setIsPlaying(false)}
          >
            Your browser does not support the video tag.
          </video>

          {/* Custom Video Controls */}
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              background: "linear-gradient(transparent, rgba(0,0,0,0.9))",
              padding: "16px",
              opacity: showVideoControls ? 1 : 0,
              transition: "opacity 0.3s ease",
              display: "flex",
              flexDirection: "column",
              gap: "12px"
            }}
          >
            {/* Progress Bar */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ color: "#fff", fontSize: "12px", minWidth: "45px" }}>
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={duration > 0 ? (currentTime / duration) * 100 : 0}
                onChange={handleSeek}
                className="video-control-slider"
                style={{
                  flex: 1,
                  height: "4px",
                  borderRadius: "2px",
                  background: "rgba(255,255,255,0.3)",
                  cursor: "pointer"
                }}
              />
              <span style={{ color: "#fff", fontSize: "12px", minWidth: "45px" }}>
                {formatTime(duration)}
              </span>
            </div>

            {/* Control Buttons */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                {/* Play/Pause */}
                <button
                  onClick={togglePlay}
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    border: "none",
                    borderRadius: "50%",
                    width: "40px",
                    height: "40px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    color: "#fff",
                    transition: "background 0.2s"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.3)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
                >
                  {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                </button>

                {/* Volume */}
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button
                    onClick={toggleMute}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center"
                    }}
                  >
                    {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={isMuted ? 0 : volume * 100}
                    onChange={handleVolumeChange}
                    className="video-control-slider"
                    style={{
                      width: "80px",
                      height: "4px",
                      borderRadius: "2px",
                      background: "rgba(255,255,255,0.3)",
                      cursor: "pointer"
                    }}
                  />
                </div>

                {/* Playback Speed */}
                <select
                  value={playbackSpeed}
                  onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    border: "none",
                    borderRadius: "4px",
                    padding: "4px 8px",
                    color: "#fff",
                    fontSize: "12px",
                    cursor: "pointer"
                  }}
                >
                  <option value={0.5}>0.5x</option>
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2x</option>
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                {/* Picture-in-Picture */}
                <button
                  onClick={handlePictureInPicture}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center"
                  }}
                  title="Picture-in-Picture"
                >
                  <Maximize2 size={18} />
                </button>

                {/* Fullscreen */}
                <button
                  onClick={handleVideoFullscreen}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center"
                  }}
                  title="Fullscreen"
                >
                  <Maximize2 size={20} />
                </button>
              </div>
            </div>
          </div>

          {/* Center Play Button Overlay */}
          {!isPlaying && (
            <div
              onClick={togglePlay}
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(0,0,0,0.6)",
                borderRadius: "50%",
                width: "64px",
                height: "64px",
                cursor: "pointer",
                transition: "transform 0.2s, background 0.2s"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translate(-50%, -50%) scale(1.1)";
                e.currentTarget.style.background = "rgba(0,0,0,0.7)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translate(-50%, -50%) scale(1)";
                e.currentTarget.style.background = "rgba(0,0,0,0.6)";
              }}
            >
              <Play size={32} style={{ color: "#fff", marginLeft: "4px" }} />
            </div>
          )}
        </div>
      );
    }

    if (kind === "audio") {
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px", width: "min(92vw, 560px)" }}>
          <Music size={60} style={{ color: "var(--accent-primary)" }} />
          <h3 style={{ margin: 0, color: "var(--text-primary)", textAlign: "center" }}>{title}</h3>
          <audio controls preload="metadata" style={{ width: "100%" }} onError={() => { setMediaError(true); setIsLoading(false); }} onCanPlay={() => setIsLoading(false)}>
            <source src={item.url} type={item.mimeType || item.resourceType || undefined} />
            Your browser does not support the audio tag.
          </audio>
        </div>
      );
    }

    if (kind === "document" && (item.mimeType || item.resourceType || "").includes("pdf")) {
      return (
        <object
          data={item.url}
          type={item.mimeType || "application/pdf"}
          aria-label={title}
          style={{ width: "min(92vw, 1000px)", height: "min(85vh, 900px)", border: "none", borderRadius: "12px", background: "#111" }}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setMediaError(true);
            setIsLoading(false);
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px" }}>
            <FileText size={56} style={{ color: "var(--accent-primary)" }} />
            <h3 style={{ margin: 0, color: "var(--text-primary)" }}>{title}</h3>
            <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-primary)", textDecoration: "none" }}>
              Open PDF
            </a>
          </div>
        </object>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px", color: "var(--text-secondary)" }}>
        {kind === "archive" ? <Archive size={60} style={{ color: "var(--accent-primary)" }} /> : <FileText size={60} style={{ color: "var(--accent-primary)" }} />}
        <h3 style={{ margin: 0, color: "var(--text-primary)" }}>{title}</h3>
        <p style={{ margin: 0, maxWidth: "420px", textAlign: "center" }}>
          {getMediaTypeLabel(item)} preview is not available in the browser.
        </p>
        <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-primary)", textDecoration: "none" }}>
          Open in new tab
        </a>
      </div>
    );
  };

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-container-full" onClick={(e) => e.stopPropagation()}>
        {/* Top Info Bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            padding: "16px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(180deg, rgba(0,0,0,0.6) 0%, transparent 100%)",
            zIndex: 20
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{
              padding: "4px 10px",
              borderRadius: "6px",
              background: "rgba(124, 58, 237, 0.3)",
              color: "#fff",
              fontSize: "11px",
              fontWeight: "700",
              textTransform: "uppercase",
              letterSpacing: "0.5px"
            }}>
              {getMediaTypeLabel(item)}
            </span>
            <span style={{ color: "#fff", fontSize: "14px", fontWeight: "500", maxWidth: "300px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {title}
            </span>
            {(currentIndex != null || totalItems != null) && totalItems > 0 && (
              <span style={{
                padding: "4px 10px",
                borderRadius: "999px",
                background: "rgba(255,255,255,0.15)",
                color: "#fff",
                fontSize: "12px",
                fontWeight: "600"
              }}>
                {currentIndex != null ? `${currentIndex + 1} / ${totalItems}` : `${totalItems} items`}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "none",
              borderRadius: "50%",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
              transition: "background 0.2s"
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
            onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
            aria-label="Close"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {hasPrev && (
          <button className="lightbox-nav lightbox-nav-prev" onClick={onPrev} aria-label="Previous Media">
            <ChevronLeft size={28} strokeWidth={2} />
          </button>
        )}

        <div className="lightbox-media-wrapper-full" style={{ position: "relative" }}>
          {renderMedia()}
          {isLoading && !mediaError && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-muted)",
                background: "rgba(0,0,0,0.15)",
                backdropFilter: "blur(1px)",
                borderRadius: "12px",
                pointerEvents: "none",
              }}
            >
              Loading...
            </div>
          )}
        </div>

        {/* Bottom Action Bar */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            padding: "16px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(0deg, rgba(0,0,0,0.6) 0%, transparent 100%)",
            zIndex: 20
          }}
        >
          {/* Image Controls */}
          {kind === "image" && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "8px",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: zoom > 0.5 ? "pointer" : "not-allowed",
                  color: "#fff",
                  opacity: zoom > 0.5 ? 1 : 0.5,
                  transition: "background 0.2s"
                }}
                onMouseEnter={(e) => zoom > 0.5 && (e.currentTarget.style.background = "rgba(255,255,255,0.2)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Zoom out"
              >
                <ZoomOut size={18} />
              </button>
              <span style={{ color: "#fff", fontSize: "12px", minWidth: "40px", textAlign: "center" }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= 3}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "8px",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: zoom < 3 ? "pointer" : "not-allowed",
                  color: "#fff",
                  opacity: zoom < 3 ? 1 : 0.5,
                  transition: "background 0.2s"
                }}
                onMouseEnter={(e) => zoom < 3 && (e.currentTarget.style.background = "rgba(255,255,255,0.2)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Zoom in"
              >
                <ZoomIn size={18} />
              </button>
              <button
                onClick={handleRotate}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "8px",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#fff",
                  transition: "background 0.2s"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Rotate"
              >
                <RotateCw size={18} />
              </button>
              <button
                onClick={handleResetZoom}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "8px",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#fff",
                  transition: "background 0.2s"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Reset view"
              >
                <RefreshCw size={18} />
              </button>
            </div>
          )}

          {/* Right Actions */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              onClick={handleDownload}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "none",
                borderRadius: "8px",
                padding: "8px 12px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
                color: "#fff",
                fontSize: "13px",
                fontWeight: "500",
                transition: "background 0.2s"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
              title="Download"
            >
              <Download size={16} />
              <span style={{ display: window.innerWidth > 768 ? "inline" : "none" }}>Download</span>
            </button>
            <button
              onClick={kind === "video" ? handleVideoFullscreen : handleFullscreen}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "none",
                borderRadius: "8px",
                padding: "8px 12px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
                color: "#fff",
                fontSize: "13px",
                fontWeight: "500",
                transition: "background 0.2s"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
              title="Fullscreen"
            >
              <Maximize2 size={16} />
              <span style={{ display: window.innerWidth > 768 ? "inline" : "none" }}>Fullscreen</span>
            </button>
            <button
              onClick={() => setShowInfoPanel(!showInfoPanel)}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "none",
                borderRadius: "8px",
                padding: "8px 12px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
                color: "#fff",
                fontSize: "13px",
                fontWeight: "500",
                transition: "background 0.2s"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
              title="Info"
            >
              <Info size={16} />
              <span style={{ display: window.innerWidth > 768 ? "inline" : "none" }}>Info</span>
            </button>
            {canDelete && (
              <button
                onClick={handleDelete}
                disabled={deleting}
                style={{
                  background: "rgba(220, 38, 38, 0.85)",
                  border: "none",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  cursor: deleting ? "not-allowed" : "pointer",
                  color: "#fff",
                  fontSize: "13px",
                  fontWeight: "500",
                  transition: "background 0.2s",
                  opacity: deleting ? 0.6 : 1
                }}
                onMouseEnter={(e) => !deleting && (e.currentTarget.style.background = "rgba(220, 38, 38, 1)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(220, 38, 38, 0.85)"}
                title="Delete"
              >
                <Trash2 size={16} />
                <span style={{ display: window.innerWidth > 768 ? "inline" : "none" }}>{deleting ? "Deleting..." : "Delete"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Info Panel */}
        {showInfoPanel && (
          <div
            style={{
              position: "absolute",
              top: "60px",
              right: "20px",
              width: "280px",
              background: "rgba(8, 8, 12, 0.95)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: "12px",
              padding: "16px",
              zIndex: 30,
              boxShadow: "0 8px 32px rgba(0,0,0,0.4)"
            }}
          >
            <h4 style={{ margin: "0 0 12px", fontSize: "14px", fontWeight: "700", color: "#fff" }}>Media Information</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "rgba(255,255,255,0.6)" }}>Type:</span>
                <span style={{ color: "#fff" }}>{getMediaTypeLabel(item)}</span>
              </div>
              {item.caption && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>Filename:</span>
                  <span style={{ color: "#fff", maxWidth: "150px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.caption}</span>
                </div>
              )}
              {item.mimeType && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>MIME Type:</span>
                  <span style={{ color: "#fff", maxWidth: "150px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.mimeType}</span>
                </div>
              )}
              {item.source && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>Source:</span>
                  <span style={{ color: "#fff" }}>{item.source}</span>
                </div>
              )}
              {item.timestamp && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>Added:</span>
                  <span style={{ color: "#fff" }}>{new Date(item.timestamp).toLocaleDateString()}</span>
                </div>
              )}
              {kind === "video" && duration > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>Duration:</span>
                  <span style={{ color: "#fff" }}>{formatTime(duration)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Thumbnail Strip */}
        {allItems && allItems.length > 1 && (
          <div
            style={{
              position: "absolute",
              bottom: kind === "video" ? "100px" : "80px",
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
              gap: "8px",
              padding: "8px 12px",
              background: "rgba(0,0,0,0.6)",
              backdropFilter: "blur(8px)",
              borderRadius: "12px",
              maxWidth: "90vw",
              overflowX: "auto",
              zIndex: 15,
              scrollbarWidth: "none",
              msOverflowStyle: "none"
            }}
          >
            {allItems.map((mediaItem, idx) => {
              const isActive = idx === currentIndex;
              const itemKind = getMediaKind(mediaItem);
              return (
                <button
                  key={mediaItem.id || idx}
                  onClick={() => onThumbnailClick?.(idx)}
                  style={{
                    position: "relative",
                    width: "60px",
                    height: "60px",
                    flexShrink: 0,
                    borderRadius: "8px",
                    overflow: "hidden",
                    border: isActive ? "2px solid var(--accent-primary)" : "2px solid transparent",
                    cursor: "pointer",
                    background: "var(--bg-tertiary)",
                    transition: "border-color 0.2s"
                  }}
                  title={mediaItem.caption || getMediaTypeLabel(mediaItem)}
                >
                  {itemKind === "image" && mediaItem.url ? (
                    <img
                      src={mediaItem.url}
                      alt={mediaItem.caption}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : itemKind === "video" ? (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#000" }}>
                      <Play size={20} style={{ color: "#fff" }} />
                    </div>
                  ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-tertiary)" }}>
                      {itemKind === "audio" ? <Music size={20} style={{ color: "var(--accent-primary)" }} /> : <FileText size={20} style={{ color: "var(--accent-primary)" }} />}
                    </div>
                  )}
                  {isActive && (
                    <div style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: "3px",
                      background: "var(--accent-primary)"
                    }} />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {hasNext && (
          <button className="lightbox-nav lightbox-nav-next" onClick={onNext} aria-label="Next Media">
            <ChevronRight size={28} strokeWidth={2} />
          </button>
        )}
      </div>
    </div>
  );
}

export default Lightbox;

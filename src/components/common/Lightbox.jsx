import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { X, Trash2, ChevronLeft, ChevronRight, Music, FileText, Archive, AlertCircle, ZoomIn, ZoomOut, RotateCw, Download, Maximize2, Info, Play, Pause, Volume2, VolumeX, RefreshCw, Eye } from "lucide-react";
import { memoriesAPI } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { getMediaKind, getMediaTypeLabel, getVideoPosterUrl } from "../../utils/media";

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
  aiMetadataMap = {},
  onOpenDocumentPreview,
}) {
  const { error: toastError } = useToast();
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
  const [prevItem, setPrevItem] = useState(null);

  const kind = useMemo(() => (item ? getMediaKind(item) : "other"), [item]);

  // Auto-delegate document items to DocumentPreviewModal if encountered in Lightbox
  useEffect(() => {
    if (item && getMediaKind(item) === "document" && onOpenDocumentPreview) {
      onOpenDocumentPreview(item);
    }
  }, [item, onOpenDocumentPreview]);

  if (item && prevItem !== item) {
    setPrevItem(item);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    setMediaError(false);
    setShowVideoControls(true);
    setShowInfoPanel(false);

    // Derived kind since useMemo won't update until next render pass
    const currentKind = getMediaKind(item) || "other";
    if (["image", "video", "audio"].includes(currentKind)) {
      setIsLoading(true);
    } else {
      setIsLoading(false);
    }

    if (currentKind === "video") {
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
    }
  }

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
      toastError(err.message || "Failed to delete media. Please try again.");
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
          <p style={{ margin: 0, maxWidth: "420px", textAlign: "center", fontSize: "14px" }}>
            {kind === "video" ? "The video may be in an unsupported format or the file could not be loaded." : "Please check your connection and try again."}
          </p>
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
            width: "100%",
            height: "100%",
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
              width: "auto",
              height: "auto",
              maxWidth: "calc(100vw - 120px)",
              maxHeight: "calc(100vh - 180px)",
              objectFit: "contain",
              transition: "transform 0.2s ease-out",
              transform: `scale(${zoom}) rotate(${rotation}deg) translate(${pan.x}px, ${pan.y}px)`,
              borderRadius: "6px",
              userSelect: "none",
              display: "block",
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
            width: "100%",
            height: "100%",
            background: "#000",
            borderRadius: "10px",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          onMouseMove={showVideoControlsTemporarily}
          onMouseEnter={showVideoControlsTemporarily}
        >
          <video
            ref={videoRef}
            src={item.url}
            preload="metadata"
            poster={item.thumbnailUrl || getVideoPosterUrl(item)}
            style={{
              width: "auto",
              height: "auto",
              maxWidth: "100%",
              maxHeight: "100%",
              display: "block",
              objectFit: "contain",
              cursor: isPlaying ? "none" : "pointer",
            }}
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onLoadedData={() => setIsLoading(false)}
            onCanPlay={() => setIsLoading(false)}
            onCanPlayThrough={() => setIsLoading(false)}
            onError={(e) => {
              console.error("Video loading error:", e);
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

    if (kind === "document") {
      return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "18px", padding: "40px", color: "var(--text-secondary)", textAlign: "center" }}>
          <FileText size={64} style={{ color: "var(--accent-primary)" }} />
          <div>
            <h3 style={{ margin: "0 0 6px 0", color: "var(--text-primary)", fontSize: "18px" }}>{title}</h3>
            <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>{getMediaTypeLabel(item)}</span>
          </div>
          {onOpenDocumentPreview && (
            <button
              type="button"
              onClick={() => onOpenDocumentPreview(item)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 22px",
                background: "var(--accent-primary)",
                border: "none",
                borderRadius: "8px",
                color: "#fff",
                cursor: "pointer",
                fontSize: "14px",
                fontWeight: "600",
                boxShadow: "0 4px 14px rgba(124, 58, 237, 0.35)",
                transition: "all 0.2s ease",
              }}
            >
              <Eye size={16} /> Open Document
            </button>
          )}
          {item.url && (
            <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-secondary)", textDecoration: "underline", fontSize: "13px" }}>
              Download original file
            </a>
          )}
        </div>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "40px", color: "var(--text-secondary)" }}>
        {kind === "archive" ? <Archive size={60} style={{ color: "var(--accent-primary)" }} /> : <FileText size={60} style={{ color: "var(--accent-primary)" }} />}
        <h3 style={{ margin: 0, color: "var(--text-primary)" }}>{title}</h3>
        {item.url && (
          <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-primary)", textDecoration: "none" }}>
            Download file
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-container-full" onClick={(e) => e.stopPropagation()}>

        {/* â”€â”€ TOP INFO BAR â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "60px",
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(180deg, rgba(0,0,0,0.75) 0%, transparent 100%)",
            zIndex: 30,
            gap: "12px",
          }}
        >
          {/* Left: type badge + filename + counter */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
            <span style={{
              flexShrink: 0,
              padding: "3px 9px",
              borderRadius: "6px",
              background: "rgba(124, 58, 237, 0.35)",
              border: "1px solid rgba(124,58,237,0.4)",
              color: "#fff",
              fontSize: "10px",
              fontWeight: "700",
              textTransform: "uppercase",
              letterSpacing: "0.6px",
            }}>
              {getMediaTypeLabel(item)}
            </span>
            <span style={{
              color: "rgba(255,255,255,0.9)",
              fontSize: "13px",
              fontWeight: "500",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}>
              {title}
            </span>
            {totalItems > 0 && (
              <span style={{
                flexShrink: 0,
                padding: "3px 10px",
                borderRadius: "99px",
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.15)",
                color: "rgba(255,255,255,0.8)",
                fontSize: "11px",
                fontWeight: "600",
              }}>
                {currentIndex != null ? `${currentIndex + 1} / ${totalItems}` : `${totalItems} items`}
              </span>
            )}
          </div>

          {/* Right: close button */}
          <button
            onClick={onClose}
            style={{
              flexShrink: 0,
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.18)",
              borderRadius: "50%",
              width: "36px",
              height: "36px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.22)"}
            onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
            aria-label="Close lightbox"
            title="Close (Esc)"
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        </div>

        {/* â”€â”€ PREV NAVIGATION â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {hasPrev && (
          <button
            className="lightbox-nav lightbox-nav-prev"
            onClick={onPrev}
            aria-label="Previous media"
            title="Previous (â†)"
          >
            <ChevronLeft size={26} strokeWidth={2} />
          </button>
        )}

        {/* â”€â”€ MEDIA WRAPPER â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="lightbox-media-wrapper-full">
          {renderMedia()}

          {/* Loading overlay â€” only visible while media is ACTUALLY loading and no error */}
          {isLoading && !mediaError && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                color: "rgba(255,255,255,0.75)",
                fontSize: "13px",
                fontWeight: "500",
                // NOTE: no background here â€” transparent so the media shows through
                pointerEvents: "none",
                zIndex: 5,
              }}
            >
              <div style={{
                width: "28px",
                height: "28px",
                border: "2px solid rgba(255,255,255,0.15)",
                borderTopColor: "rgba(124,58,237,0.8)",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite",
              }} />
              Loadingâ€¦
            </div>
          )}
        </div>

        {/* â”€â”€ NEXT NAVIGATION â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {hasNext && (
          <button
            className="lightbox-nav lightbox-nav-next"
            onClick={onNext}
            aria-label="Next media"
            title="Next (â†’)"
          >
            <ChevronRight size={26} strokeWidth={2} />
          </button>
        )}

        {/* â”€â”€ THUMBNAIL STRIP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {allItems && allItems.length > 1 && (
          <div
            style={{
              position: "absolute",
              bottom: "72px",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 25,
            }}
          >
            <div className="lightbox-thumb-strip">
              {allItems.map((mediaItem, idx) => {
                const isActive = idx === currentIndex;
                const itemKind = getMediaKind(mediaItem);
                const posterSrc = itemKind === "video" 
                  ? getVideoPosterUrl(mediaItem) 
                  : (itemKind === "image" ? mediaItem.url : null);
                return (
                  <button
                    key={mediaItem.id || idx}
                    className={`lightbox-thumb-btn${isActive ? " active" : ""}`}
                    onClick={() => {
                      if (itemKind === "document" && onOpenDocumentPreview) {
                        onOpenDocumentPreview(mediaItem);
                      } else {
                        onThumbnailClick?.(idx);
                      }
                    }}
                    title={mediaItem.caption || getMediaTypeLabel(mediaItem)}
                    aria-label={`View ${mediaItem.caption || getMediaTypeLabel(mediaItem)}`}
                  >
                    {posterSrc ? (
                      <img
                        src={posterSrc}
                        alt={mediaItem.caption || ""}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-tertiary, #1a1a2e)" }}>
                        {itemKind === "audio" ? <Music size={18} style={{ color: "var(--accent-primary)" }} /> : <FileText size={18} style={{ color: "var(--accent-primary)" }} />}
                      </div>
                    )}
                    {itemKind === "video" && (
                      <div style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: "rgba(0,0,0,0.35)",
                      }}>
                        <Play size={16} style={{ color: "#fff" }} />
                      </div>
                    )}
                    {isActive && (
                      <div style={{
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: "3px",
                        background: "var(--accent-primary, #7c3aed)",
                      }} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* â”€â”€ BOTTOM TOOLBAR â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: "64px",
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(0deg, rgba(0,0,0,0.75) 0%, transparent 100%)",
            zIndex: 30,
            gap: "8px",
          }}
        >
          {/* Left: Image-specific controls */}
          {kind === "image" && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                style={toolbarBtnStyle(zoom > 0.5)}
                onMouseEnter={(e) => zoom > 0.5 && (e.currentTarget.style.background = "rgba(255,255,255,0.2)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Zoom out (âˆ’)"
                aria-label="Zoom out"
              >
                <ZoomOut size={17} />
              </button>
              <span style={{ color: "rgba(255,255,255,0.85)", fontSize: "12px", minWidth: "38px", textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= 3}
                style={toolbarBtnStyle(zoom < 3)}
                onMouseEnter={(e) => zoom < 3 && (e.currentTarget.style.background = "rgba(255,255,255,0.2)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn size={17} />
              </button>
              <div style={{ width: "1px", height: "20px", background: "rgba(255,255,255,0.15)", margin: "0 4px" }} />
              <button
                onClick={handleRotate}
                style={toolbarBtnStyle(true)}
                onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Rotate (R)"
                aria-label="Rotate"
              >
                <RotateCw size={17} />
              </button>
              <button
                onClick={handleResetZoom}
                style={toolbarBtnStyle(true)}
                onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
                title="Reset view (0)"
                aria-label="Reset view"
              >
                <RefreshCw size={17} />
              </button>
            </div>
          )}

          {/* Left: Video-specific (blank â€” video has its own inline controls) */}
          {kind === "video" && <div />}

          {/* Right: shared controls */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <button
              onClick={handleDownload}
              style={toolbarBtnLabelStyle}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
              title="Download"
              aria-label="Download"
            >
              <Download size={17} />
              <span className="lb-label">Download</span>
            </button>
            <button
              onClick={kind === "video" ? handleVideoFullscreen : handleFullscreen}
              style={toolbarBtnLabelStyle}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.1)"}
              title="Fullscreen"
              aria-label="Fullscreen"
            >
              <Maximize2 size={17} />
              <span className="lb-label">Fullscreen</span>
            </button>
            <button
              onClick={() => setShowInfoPanel(!showInfoPanel)}
              style={{
                ...toolbarBtnLabelStyle,
                background: showInfoPanel ? "rgba(124,58,237,0.35)" : "rgba(255,255,255,0.1)",
                border: showInfoPanel ? "1px solid rgba(124,58,237,0.5)" : "1px solid transparent",
              }}
              onMouseEnter={(e) => !showInfoPanel && (e.currentTarget.style.background = "rgba(255,255,255,0.2)")}
              onMouseLeave={(e) => e.currentTarget.style.background = showInfoPanel ? "rgba(124,58,237,0.35)" : "rgba(255,255,255,0.1)"}
              title="Info"
              aria-label="Media info"
            >
              <Info size={17} />
              <span className="lb-label">Info</span>
            </button>
            {canDelete && (
              <button
                onClick={handleDelete}
                disabled={deleting}
                style={{
                  background: "rgba(220,38,38,0.8)",
                  border: "1px solid rgba(220,38,38,0.5)",
                  borderRadius: "8px",
                  padding: "7px 12px",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  cursor: deleting ? "not-allowed" : "pointer",
                  color: "#fff",
                  fontSize: "12px",
                  fontWeight: "500",
                  transition: "background 0.2s",
                  opacity: deleting ? 0.6 : 1,
                }}
                onMouseEnter={(e) => !deleting && (e.currentTarget.style.background = "rgba(220,38,38,1)")}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(220,38,38,0.8)"}
                title="Delete"
                aria-label="Delete media"
              >
                <Trash2 size={17} />
                <span className="lb-label">{deleting ? "Deletingâ€¦" : "Delete"}</span>
              </button>
            )}
          </div>
        </div>

        {/* â”€â”€ INFO PANEL â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {/* ── INFO PANEL ──────────────────────────────────────────────────────── */}
        {showInfoPanel && (() => {
          const itemAIMeta = item?.id ? aiMetadataMap[item.id] : null;
          const objectsList = itemAIMeta?.objects?.objects || [];
          const facesList = itemAIMeta?.faces?.faces || [];
          const emotionsList = itemAIMeta?.emotions?.emotions || [];
          const ocrList = itemAIMeta?.ocr?.text || [];
          const aiCaption = itemAIMeta?.caption?.caption || "";
          const aestheticScore = itemAIMeta?.aesthetic?.score;

          return (
            <div
              style={{
                position: "absolute",
                top: "68px",
                right: "20px",
                width: "320px",
                maxHeight: "calc(100vh - 160px)",
                overflowY: "auto",
                background: "rgba(10,10,16,0.96)",
                backdropFilter: "blur(16px)",
                WebkitBackdropFilter: "blur(16px)",
                border: "1px solid rgba(255,255,255,0.14)",
                borderRadius: "12px",
                padding: "16px",
                zIndex: 40,
                boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                <h4 style={{ margin: 0, fontSize: "14px", fontWeight: "700", color: "#fff" }}>Media Information</h4>
                <button
                  onClick={() => setShowInfoPanel(false)}
                  style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", cursor: "pointer", padding: "2px" }}
                >
                  <X size={14} />
                </button>
              </div>

              {/* Standard Properties */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
                {[
                  ["Type",     getMediaTypeLabel(item)],
                  ["Filename", item.caption || item.originalname],
                  ["MIME",     item.mimeType],
                  ["Source",   item.source],
                  ["Captured", item.capturedAt ? new Date(item.capturedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null],
                  ["Camera",   item.cameraMake ? `${item.cameraMake} ${item.cameraModel || ""}`.trim() : null],
                  ["GPS",      item.gps ? `${item.gps.lat}, ${item.gps.lng}` : null],
                  ["Duration", kind === "video" && duration > 0 ? formatTime(duration) : null],
                ].filter(([, v]) => v).map(([label, value]) => (
                  <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ color: "rgba(255,255,255,0.55)", flexShrink: 0 }}>{label}:</span>
                    <span style={{ color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "right" }}>{value}</span>
                  </div>
                ))}
              </div>

              {/* AI Intelligence Section */}
              <div style={{ marginTop: "16px", paddingTop: "12px", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                <h5 style={{ margin: "0 0 8px 0", fontSize: "12px", fontWeight: "700", color: "var(--accent-primary, #a855f7)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  AI Analysis
                </h5>

                {itemAIMeta ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "12px" }}>
                    {aiCaption && (
                      <div>
                        <span style={{ color: "rgba(255,255,255,0.55)", display: "block", marginBottom: "2px" }}>Caption:</span>
                        <p style={{ margin: 0, color: "#fff", background: "rgba(255,255,255,0.06)", padding: "6px 8px", borderRadius: "6px", fontSize: "11px", lineHeight: "1.4" }}>
                          {aiCaption}
                        </p>
                      </div>
                    )}

                    {objectsList.length > 0 && (
                      <div>
                        <span style={{ color: "rgba(255,255,255,0.55)", display: "block", marginBottom: "4px" }}>Objects Detected:</span>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                          {Array.from(new Set(objectsList.map(o => o.name))).slice(0, 10).map((obj, i) => (
                            <span key={i} style={{ background: "rgba(124,58,237,0.2)", border: "1px solid rgba(124,58,237,0.4)", color: "#d8b4fe", padding: "2px 6px", borderRadius: "4px", fontSize: "10px" }}>
                              {obj}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {(facesList.length > 0 || emotionsList.length > 0) && (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <span style={{ color: "rgba(255,255,255,0.55)" }}>Faces & Mood:</span>
                        <span style={{ color: "#fff" }}>
                          {facesList.length} face{facesList.length !== 1 ? "s" : ""}
                          {emotionsList[0] ? ` (${emotionsList[0].emotion})` : ""}
                        </span>
                      </div>
                    )}

                    {ocrList.length > 0 && (
                      <div>
                        <span style={{ color: "rgba(255,255,255,0.55)", display: "block", marginBottom: "2px" }}>Detected Text (OCR):</span>
                        <p style={{ margin: 0, color: "rgba(255,255,255,0.85)", fontSize: "11px", fontStyle: "italic" }}>
                          "{ocrList.map(t => t.text).slice(0, 3).join(", ")}"
                        </p>
                      </div>
                    )}

                    {aestheticScore !== undefined && aestheticScore !== null && (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <span style={{ color: "rgba(255,255,255,0.55)" }}>Aesthetic Score:</span>
                        <span style={{ color: "#22c55e", fontWeight: "600" }}>{aestheticScore} / 10</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p style={{ margin: 0, color: "rgba(255,255,255,0.4)", fontSize: "11px", fontStyle: "italic" }}>
                    AI analysis is processing or not yet generated for this item.
                  </p>
                )}
              </div>
            </div>
          );
        })()}

      </div>
    </div>
  );
}

// â”€â”€ Shared toolbar button styles (computed in render to avoid prop drilling) â”€â”€
const toolbarBtnStyle = (enabled) => ({
  background: "rgba(255,255,255,0.1)",
  border: "1px solid transparent",
  borderRadius: "8px",
  width: "34px",
  height: "34px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: enabled ? "pointer" : "not-allowed",
  color: "#fff",
  opacity: enabled ? 1 : 0.4,
  transition: "background 0.2s",
  flexShrink: 0,
});

const toolbarBtnLabelStyle = {
  background: "rgba(255,255,255,0.1)",
  border: "1px solid transparent",
  borderRadius: "8px",
  padding: "7px 12px",
  display: "flex",
  alignItems: "center",
  gap: "5px",
  cursor: "pointer",
  color: "#fff",
  fontSize: "12px",
  fontWeight: "500",
  transition: "background 0.2s",
  flexShrink: 0,
};

export default Lightbox;

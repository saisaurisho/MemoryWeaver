import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Sparkles, Send, Loader2, Play, Download, X,
  ChevronDown, ChevronUp, Mic, Square, Paperclip, FileText, Bookmark, Eye, Folder, Search, Check, Plus,
  ArrowLeft, ChevronRight, User, Users
} from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { useMemSpace } from "../context/MemSpaceContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authAPI, voiceAPI, documentsAPI, askAPI, videoJournalsAPI, memoriesAPI, memspacesAPI, friendsAPI } from "../services/api";
import { DOCUMENT_ACCEPT } from "../utils/documents";
import { formatTargetFeedback, annotateMemorySourcesWithCategories } from "../utils/targetContextHelper";
import DocumentSourcePicker from "../components/documents/DocumentSourcePicker";
import DocumentImportModal from "../components/documents/DocumentImportModal";
import DocumentPreviewModal from "../components/documents/DocumentPreviewModal";
import AddMemoryModal from "../components/common/AddMemoryModal";
import MemoryContextBar from "../components/ai/MemoryContextBar";
import MemoryPickerModal from "../components/ai/MemoryPickerModal";
import VideoConfigPanel from "../components/ai/VideoConfigPanel";
import VideoGenerationProgress from "../components/ai/VideoGenerationProgress";


// ─── Constants ─────────────────────────────────────────────────────────────────
const TEXTAREA_MIN_HEIGHT = 72;
const TEXTAREA_MAX_HEIGHT = 160;
const WAVEFORM_BARS      = 38;  // number of bars in visualizer
const MAX_RECORDING_SECS = 300; // 5 minute hard cap

const loadingMessages = [
  "Searching your memories...",
  "Finding relevant moments...",
  "Connecting people, places and memories...",
  "Preparing context..."
];

const videoStages = [
  { id: "select",   label: "Memories selected" },
  { id: "analyze",  label: "Analyzing memories" },
  { id: "story",    label: "Creating story" },
  { id: "prepare",  label: "Preparing visuals" },
  { id: "render",   label: "Rendering video" },
  { id: "finalize", label: "Finalizing" }
];

const suggestedPrompts = [
  "Find my best college memories",
  "Show memories with my friends",
  "What were my happiest moments?",
  "Find everything I have from Goa"
];

// Voice state machine
const VOICE = {
  IDLE:        "idle",
  REQUESTING:  "requesting",
  RECORDING:   "recording",
  PROCESSING:  "processing",  // uploading to backend + waiting for transcript
  ERROR:       "error"
};

// ─── Audio Waveform Component ──────────────────────────────────────────────────
function LiveWaveform({ analyserRef }) {
  const canvasRef = useRef(null);
  const rafRef    = useRef(null);

  useEffect(() => {
    const canvas   = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx      = canvas.getContext("2d");
    const bufLen   = analyser.frequencyBinCount;
    const dataArr  = new Uint8Array(bufLen);

    canvas.width  = canvas.offsetWidth  * window.devicePixelRatio;
    canvas.height = canvas.offsetHeight * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    const logW = canvas.offsetWidth;
    const logH = canvas.offsetHeight;

    const barCount = WAVEFORM_BARS;
    const barW     = (logW - (barCount - 1) * 2) / barCount; // 2px gap

    function draw() {
      rafRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArr);

      ctx.clearRect(0, 0, logW, logH);

      const step = Math.floor(bufLen / barCount);

      for (let i = 0; i < barCount; i++) {
        // Average a small band of frequency bins per bar
        let sum = 0;
        for (let k = 0; k < step; k++) {
          sum += dataArr[i * step + k];
        }
        const avg = sum / step; // 0–255

        // Map to a height between 4px (silence) and logH–4px (peak)
        const minH = 4;
        const barH = minH + ((logH - minH * 2) * avg) / 255;
        const x    = i * (barW + 2);
        const y    = (logH - barH) / 2;

        // Purple gradient — more opaque at peak
        const alpha = 0.35 + (avg / 255) * 0.65;
        ctx.fillStyle = `rgba(124, 58, 237, ${alpha})`;

        const r = Math.min(barW / 2, 4); // rounded corners
        ctx.beginPath();
        ctx.moveTo(x + r,       y);
        ctx.lineTo(x + barW - r, y);
        ctx.quadraticCurveTo(x + barW, y,          x + barW, y + r);
        ctx.lineTo(x + barW,    y + barH - r);
        ctx.quadraticCurveTo(x + barW, y + barH,   x + barW - r, y + barH);
        ctx.lineTo(x + r,       y + barH);
        ctx.quadraticCurveTo(x,        y + barH,   x,           y + barH - r);
        ctx.lineTo(x,           y + r);
        ctx.quadraticCurveTo(x,        y,           x + r,       y);
        ctx.closePath();
        ctx.fill();
      }
    }

    draw();
    return () => cancelAnimationFrame(rafRef.current);
  }, [analyserRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width:  "100%",
        height: "48px",
        display: "block"
      }}
      aria-hidden="true"
    />
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
function AskMemoryWeaverPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopedDocumentId = searchParams.get("document");
  const [scopedDocument, setScopedDocument] = useState(null);
  const { resolvedActiveMemSpaceId } = useMemSpace();
  const { user } = useAuth();
  const { warning, success } = useToast();
  const currentUserId = user?._id || user?.id || null;

  // Scoped document resolution from ?document= query param
  useEffect(() => {
    if (!scopedDocumentId) {
      setScopedDocument(null);
      return;
    }
    let isMounted = true;
    documentsAPI.get(scopedDocumentId)
      .then((doc) => {
        if (isMounted) setScopedDocument(doc);
      })
      .catch((err) => {
        console.warn("[Ask] Could not load scoped document:", err.message);
        if (isMounted) setScopedDocument(null);
      });
    return () => { isMounted = false; };
  }, [scopedDocumentId]);

  // ── Chat state ────────────────────────────────────────────────────────────
  const [messages,           setMessages]           = useState([]);
  const [inputValue,         setInputValue]         = useState(() => searchParams.get("q") || "");
  const [isProcessing,       setIsProcessing]       = useState(false);
  const [loadingMessageIndex,setLoadingMessageIndex]= useState(0);

  // ── Memory selection state ────────────────────────────────────────────────
  const [selectedMemories,   setSelectedMemories]   = useState([]);
  const [showMemoryPicker,   setShowMemoryPicker]   = useState(false);
  const [searchScope,        setSearchScope]        = useState("auto");
  const [attachedDocument,   setAttachedDocument]   = useState(null);
  const [attachedDocumentSource, setAttachedDocumentSource] = useState(null);
  const [showDocumentSources, setShowDocumentSources] = useState(false);
  const [showDocumentSave,   setShowDocumentSave]   = useState(false);
  const documentInputRef = useRef(null);
  const [previewDocInfo, setPreviewDocInfo] = useState(null);

  // ── Album state ───────────────────────────────────────────────────────────
  const [userAlbums,            setUserAlbums]            = useState([]);
  const [showAlbumPicker,       setShowAlbumPicker]       = useState(false);
  const [albumSearchQuery,      setAlbumSearchQuery]      = useState("");
  const [selectedAlbumForVideo, setSelectedAlbumForVideo] = useState(null);
  const [isMentioningNew,       setIsMentioningNew]       = useState(false);
  const [newAlbumName,          setNewAlbumName]          = useState("");
  const [showAddMemoryModal,    setShowAddMemoryModal]    = useState(false);

  // Close album picker on Escape key & reset states
  useEffect(() => {
    if (!showAlbumPicker) {
      setAlbumSearchQuery("");
      setFriendPickerStep("albums");
      setSelectedFriend(null);
      setSelectedFriendSpace(null);
      setSelectedFriendAlbumIds([]);
      setFriendSearchQuery("");
      return;
    }
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setShowAlbumPicker(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAlbumPicker]);

  // ── Friend album picker state ──────────────────────────────────────────────
  const [friendPickerStep,       setFriendPickerStep]       = useState("albums"); // "albums" | "friends" | "spaces" | "friend_albums"
  const [friendsList,            setFriendsList]            = useState([]);
  const [isLoadingFriends,       setIsLoadingFriends]       = useState(false);
  const [friendSearchQuery,      setFriendSearchQuery]      = useState("");
  const [selectedFriend,         setSelectedFriend]         = useState(null);
  const [friendSpaces,           setFriendSpaces]           = useState([]);
  const [isLoadingSpaces,        setIsLoadingSpaces]        = useState(false);
  const [selectedFriendSpace,    setSelectedFriendSpace]    = useState(null);
  const [friendSpaceAlbums,      setFriendSpaceAlbums]      = useState([]);
  const [isLoadingFriendAlbums,  setIsLoadingFriendAlbums]  = useState(false);
  const [selectedFriendAlbumIds, setSelectedFriendAlbumIds] = useState([]);
  const [stagedFriendMentions,   setStagedFriendMentions]   = useState([]); // [{ friend, space, albums: [] }]

  const MAX_MENTIONED_FRIENDS = 5;
  const MAX_ALBUMS_PER_FRIEND = 3;

  const handleStartMentionFriend = () => {
    // If existing friend mentions are already active in composer, sync into staged list
    if (selectedAlbumForVideo?.friendMentions && selectedAlbumForVideo.friendMentions.length > 0) {
      setStagedFriendMentions(selectedAlbumForVideo.friendMentions);
    } else if (selectedAlbumForVideo?.friend) {
      setStagedFriendMentions([{
        friend: selectedAlbumForVideo.friend,
        space: selectedAlbumForVideo.space,
        albums: selectedAlbumForVideo.allSelected || [selectedAlbumForVideo]
      }]);
    }

    setFriendPickerStep("friends");
    setFriendSearchQuery("");
    if (friendsList.length === 0) {
      setIsLoadingFriends(true);
      friendsAPI.list()
        .then((res) => setFriendsList(Array.isArray(res) ? res : []))
        .catch((err) => {
          console.warn("[Ask] Could not load friends list:", err.message || err);
          setFriendsList([]);
        })
        .finally(() => setIsLoadingFriends(false));
    }
  };

  const handleSelectFriend = (friend) => {
    const friendId = friend._id || friend.id;
    // Check if friend is already in staged mentions
    const isAlreadyMentioned = stagedFriendMentions.some(
      (m) => (m.friend._id || m.friend.id) === friendId
    );
    if (isAlreadyMentioned) {
      warning(`You have already mentioned ${friend.displayName || friend.name || "this friend"}.`);
      return;
    }

    if (stagedFriendMentions.length >= MAX_MENTIONED_FRIENDS) {
      warning(`You can mention at most ${MAX_MENTIONED_FRIENDS} friends.`);
      return;
    }

    setSelectedFriend(friend);
    setFriendPickerStep("spaces");
    setIsLoadingSpaces(true);
    memspacesAPI.list(friendId)
      .then((res) => setFriendSpaces(Array.isArray(res) ? res : []))
      .catch((err) => {
        console.warn("[Ask] Could not load friend memspaces:", err.message || err);
        setFriendSpaces([]);
      })
      .finally(() => setIsLoadingSpaces(false));
  };

  const handleSelectFriendSpace = (space) => {
    setSelectedFriendSpace(space);
    setFriendPickerStep("friend_albums");
    setSelectedFriendAlbumIds([]);
    setIsLoadingFriendAlbums(true);
    memoriesAPI.list(space._id, selectedFriend._id)
      .then((res) => {
        const list = Array.isArray(res) ? res : (res.memories || res.data || []);
        setFriendSpaceAlbums(list);
      })
      .catch((err) => {
        console.warn("[Ask] Could not load friend space albums:", err.message || err);
        setFriendSpaceAlbums([]);
      })
      .finally(() => setIsLoadingFriendAlbums(false));
  };

  const isAlbumAlreadyMentioned = (albumId, albumTitle = "") => {
    // 1. Check staged friend mentions across all friends
    if (stagedFriendMentions.some((m) =>
      m.albums.some((a) => (a._id || a.id) === albumId || (albumTitle && a.title?.toLowerCase() === albumTitle.toLowerCase()))
    )) {
      return true;
    }

    // 2. Check active composer target
    if (selectedAlbumForVideo?.friendMentions) {
      if (selectedAlbumForVideo.friendMentions.some((m) =>
        m.albums.some((a) => (a._id || a.id) === albumId || (albumTitle && a.title?.toLowerCase() === albumTitle.toLowerCase()))
      )) {
        return true;
      }
    } else if (selectedAlbumForVideo?.friend) {
      const aId = selectedAlbumForVideo._id || selectedAlbumForVideo.id;
      const allSel = selectedAlbumForVideo.allSelected || [];
      if (aId === albumId || allSel.some(a => (a._id || a.id) === albumId)) return true;
      if (albumTitle && (selectedAlbumForVideo.title === albumTitle || allSel.some(a => a.title?.toLowerCase() === albumTitle.toLowerCase()))) {
        return true;
      }
    }

    // 3. Check inputValue text
    if (albumTitle && inputValue.toLowerCase().includes(`'${albumTitle.toLowerCase()}'`)) {
      return true;
    }

    return false;
  };

  const handleToggleFriendAlbum = (albumId) => {
    const albumObj = friendSpaceAlbums.find((a) => (a._id || a.id) === albumId);
    const albumTitle = albumObj?.title || "";

    const isAlready = isAlbumAlreadyMentioned(albumId, albumTitle);

    if (isAlready && !selectedFriendAlbumIds.includes(albumId)) {
      warning(`'${albumTitle || "This album"}' has already been mentioned.`);
      return;
    }

    setSelectedFriendAlbumIds((prev) => {
      if (prev.includes(albumId)) {
        return prev.filter((id) => id !== albumId);
      }
      if (prev.length >= MAX_ALBUMS_PER_FRIEND) {
        warning(`You can mention at most ${MAX_ALBUMS_PER_FRIEND} albums from each friend.`);
        return prev;
      }
      return [...prev, albumId];
    });
  };

  const applyAllFriendMentions = (allMentions) => {
    if (!allMentions || allMentions.length === 0) return;

    if (allMentions.length > MAX_MENTIONED_FRIENDS) {
      warning(`You can mention at most ${MAX_MENTIONED_FRIENDS} friends.`);
      return;
    }

    const allChosenAlbums = allMentions.flatMap((m) => m.albums);
    const parts = allMentions.map((m) => {
      const name = m.friend.displayName || m.friend.name || "Friend";
      const titles = m.albums.map((a) => `'${a.title || "Album"}'`).join(", ");
      return `${name}'s ${titles}`;
    });

    let promptText = "";
    if (parts.length === 1) {
      promptText = `Create a video journal for ${parts[0]}`;
    } else if (parts.length === 2) {
      promptText = `Create a video journal for ${parts[0]} and ${parts[1]}`;
    } else {
      const last = parts[parts.length - 1];
      const rest = parts.slice(0, parts.length - 1).join(", ");
      promptText = `Create a video journal for ${rest}, and ${last}`;
    }

    setSelectedAlbumForVideo({
      ...allChosenAlbums[0],
      friend: allMentions[0].friend,
      space: allMentions[0].space,
      allSelected: allChosenAlbums,
      friendMentions: allMentions,
      isFriendAlbum: true,
      title: allMentions.length === 1
        ? (allMentions[0].albums.length === 1 ? allMentions[0].albums[0].title : `${allMentions[0].albums.length} albums`)
        : `${allMentions.length} friends (${allChosenAlbums.length} albums)`
    });
    setStagedFriendMentions(allMentions);
    setInputValue(promptText);
    setShowAlbumPicker(false);
    setFriendPickerStep("albums");
    setSelectedFriend(null);
    setSelectedFriendSpace(null);
    setSelectedFriendAlbumIds([]);
    setTimeout(() => {
      const el = textareaRef.current;
      if (el) { el.focus(); autoResizeTextarea(); }
    }, 0);
  };

  const handleAddAnotherFriend = () => {
    const chosenAlbums = friendSpaceAlbums.filter((a) =>
      selectedFriendAlbumIds.includes(a._id || a.id)
    );
    if (chosenAlbums.length === 0) {
      warning("Please select at least 1 album for this friend before adding another.");
      return;
    }
    if (chosenAlbums.length > MAX_ALBUMS_PER_FRIEND) {
      warning(`You can mention at most ${MAX_ALBUMS_PER_FRIEND} albums from each friend.`);
      return;
    }

    const newMention = {
      friend: selectedFriend,
      space: selectedFriendSpace,
      albums: chosenAlbums
    };

    const nextStaged = [
      ...stagedFriendMentions.filter(m => (m.friend._id || m.friend.id) !== (selectedFriend._id || selectedFriend.id)),
      newMention
    ];

    if (nextStaged.length >= MAX_MENTIONED_FRIENDS) {
      applyAllFriendMentions(nextStaged);
      return;
    }

    setStagedFriendMentions(nextStaged);
    setSelectedFriend(null);
    setSelectedFriendSpace(null);
    setSelectedFriendAlbumIds([]);
    setFriendPickerStep("friends");
    success(`Added ${selectedFriend?.displayName || selectedFriend?.name}'s albums (${nextStaged.length}/${MAX_MENTIONED_FRIENDS} friends). Choose another friend.`);
  };

  const handleConfirmFriendAlbumsMention = () => {
    const chosenAlbums = friendSpaceAlbums.filter((a) =>
      selectedFriendAlbumIds.includes(a._id || a.id)
    );
    if (chosenAlbums.length === 0) return;

    if (chosenAlbums.length > MAX_ALBUMS_PER_FRIEND) {
      warning(`You can mention at most ${MAX_ALBUMS_PER_FRIEND} albums from each friend.`);
      return;
    }

    const newMention = {
      friend: selectedFriend,
      space: selectedFriendSpace,
      albums: chosenAlbums
    };

    const nextStaged = [
      ...stagedFriendMentions.filter(m => (m.friend._id || m.friend.id) !== (selectedFriend._id || selectedFriend.id)),
      newMention
    ];

    applyAllFriendMentions(nextStaged);
  };

  const handleRemoveStagedFriend = (friendId) => {
    setStagedFriendMentions((prev) => prev.filter((m) => (m.friend._id || m.friend.id) !== friendId));
  };

  const filteredAlbums = userAlbums.filter((a) => {
    if (!albumSearchQuery.trim()) return true;
    return (a.title || "").toLowerCase().includes(albumSearchQuery.toLowerCase());
  });

  const filteredFriends = friendsList.filter((f) => {
    if (!friendSearchQuery.trim()) return true;
    const q = friendSearchQuery.toLowerCase();
    const name = (f.displayName || f.name || "").toLowerCase();
    const username = (f.username || "").toLowerCase();
    return name.includes(q) || username.includes(q);
  });

  // Fetch memory albums for current MemSpace
  useEffect(() => {
    if (!resolvedActiveMemSpaceId) {
      setUserAlbums([]);
      return;
    }
    let isMounted = true;
    memoriesAPI.list(resolvedActiveMemSpaceId)
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res) ? res : (res.memories || res.data || []);
        setUserAlbums(list);
      })
      .catch((err) => {
        console.warn("[Ask] Could not fetch user albums:", err.message || err);
        if (isMounted) setUserAlbums([]);
      });
    return () => { isMounted = false; };
  }, [resolvedActiveMemSpaceId]);

  // ── Video generation state ─────────────────────────────────────────────────
  const [showVideoConfig,       setShowVideoConfig]       = useState(false);
  const [showVideoConfirmation, setShowVideoConfirmation] = useState(false);
  const [pendingVideoConfig,    setPendingVideoConfig]    = useState(null);
  const [activeVideoPrompt,     setActiveVideoPrompt]     = useState("");
  const [isGeneratingVideo,     setIsGeneratingVideo]     = useState(false);
  const [videoStage,            setVideoStage]            = useState(0);

  // ── Retrieved memories ─────────────────────────────────────────────────────
  const retrievedMemories = [];
  const [expandedMemoriesUsed, setExpandedMemoriesUsed] = useState({});

  // ── Voice / audio state ────────────────────────────────────────────────────
  const [voiceState,     setVoiceState]     = useState(VOICE.IDLE);
  const [recordingTimer, setRecordingTimer] = useState(0);      // seconds elapsed while recording
  const [voiceError,     setVoiceError]     = useState(null);   // error message string

  // MediaRecorder / stream / Web Audio refs — never trigger re-render
  const mediaRecorderRef  = useRef(null);
  const mediaStreamRef    = useRef(null);
  const audioChunksRef    = useRef([]);
  const audioContextRef   = useRef(null);
  const analyserRef       = useRef(null);
  const timerIntervalRef  = useRef(null);
  const recordStartRef    = useRef(null);

  // Textarea / scroll refs
  const textareaRef   = useRef(null);
  const messagesEndRef= useRef(null);

  // ── Video journal status polling ──
  useEffect(() => {
    const hasQueuedVideo = messages.some(m => m.video && m.video.status === "queued");
    if (!hasQueuedVideo) return;

    const interval = setInterval(async () => {
      let updated = false;
      const nextMessages = await Promise.all(messages.map(async (m) => {
        if (!m.video || m.video.status !== "queued") return m;
        try {
          const res = await videoJournalsAPI.getStatus(m.video.id);
          if (res && res.status === "completed" && res.videoUrl) {
            updated = true;
            const fullUrl = res.videoUrl.startsWith("http")
              ? res.videoUrl
              : `http://localhost:5000${res.videoUrl}`;
            return {
              ...m,
              video: {
                ...m.video,
                status: "completed",
                description: `HD 1080p Video Journal`,
                url: fullUrl,
                completedAt: Date.now(),
              }
            };
          } else if (res && res.status === "insufficient_data") {
            updated = true;
            return {
              ...m,
              video: {
                ...m.video,
                status: "insufficient_data",
                foundCount: res.found_count,
                requiredCount: res.required_count,
                message: res.message,
                albumId: res.album_id || m.video.albumId,
                prompt: res.prompt || m.video.prompt,
                targetDuration: res.target_duration || 30,
                style: res.style || "nostalgic",
              }
            };
          }
        } catch (err) {
          console.warn("[VideoPoll] Error polling video status:", err.message);
        }
        return m;
      }));

      if (updated) {
        setMessages(nextMessages);
        success("Your 1080p video journal is ready!");
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [messages, success]);

  // ── Auto-resize textarea ───────────────────────────────────────────────────
  const autoResizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const h = Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT);
    el.style.height = `${Math.max(h, TEXTAREA_MIN_HEIGHT)}px`;
  }, []);

  const resetTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = `${TEXTAREA_MIN_HEIGHT}px`;
  }, []);




  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    if (!isProcessing && !isGeneratingVideo) return;
    const interval = setInterval(() => {
      setLoadingMessageIndex(prev => (prev + 1) % loadingMessages.length);
    }, 2000);
    return () => clearInterval(interval);
  }, [isProcessing, isGeneratingVideo]);

  // ── Audio cleanup helper ───────────────────────────────────────────────────
  function stopAllAudioResources() {
    // Stop recording if active
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    // Stop microphone tracks
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    // Close AudioContext
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      try { audioContextRef.current.close(); } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    // Clear timer
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }

  // ── Cleanup on unmount ─────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      stopAllAudioResources();
    };
  }, []);

  // ── Message submission ─────────────────────────────────────────────────────
  const handleSendMessage = async (text = inputValue, explicitTargetContext = null) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (isProcessing) return;

    if (attachedDocument) {
      warning("Attached documents must be saved to your vault before querying. Click 'Save to Vault' to save and index it.");
      return;
    }

    // Auto-detect video creation intent (e.g. "create a video...", "make a video of...")
    const isVideoIntent = /\b(create|make|generate|build|render)\b.*\b(video|journal|reel|movie|slideshow)\b/i.test(trimmed) || /\bvideo\b/i.test(trimmed);
    if (isVideoIntent) {
      setActiveVideoPrompt(trimmed);
      setInputValue("");
      resetTextareaHeight();
      setMessages(prev => [...prev, { role: "user", content: trimmed }]);
      handleVideoGenerationConfirmed({ prompt: trimmed });
      return;
    }

    setInputValue("");
    resetTextareaHeight();

    setMessages(prev => [...prev, { role: "user", content: trimmed }]);
    setIsProcessing(true);


    try {
      const targetDocId = scopedDocument?._id || (scopedDocumentId && scopedDocumentId.length === 24 ? scopedDocumentId : null);

      if (!resolvedActiveMemSpaceId) {
        setMessages(prev => [...prev, {
          role: "assistant",
          content: "Please select an active MemSpace to ask questions about your memories and documents.",
        }]);
        return;
      }

      let grounded;
      try {
        grounded = await askAPI.groundedQuery(trimmed, resolvedActiveMemSpaceId, 8, targetDocId, explicitTargetContext);
      } catch (askError) {
        console.warn("[Ask] Unified query failed:", askError.message || askError);
        setMessages(prev => [...prev, {
          role: "assistant",
          content: `Memory-grounded answer unavailable: ${askError.message || "Provider offline"}`,
          error: true,
        }]);
        return;
      }

      const targetResult = grounded?.targetContextResult || null;

      if (grounded?.status === "grounded") {
        const rawSources = grounded.sources || [];
        const documentSources = rawSources
          .filter((s) => s.type === "document")
          .map((source) => ({
            document_id: source.documentId,
            document_name: source.documentName,
            page_start: source.pageStart,
            page_end: source.pageEnd,
            chunk_index: source.chunkIndex,
          }));
        const memorySources = annotateMemorySourcesWithCategories(
          rawSources.filter((s) => s.type === "memory"),
          targetResult
        );
        const imageSources = rawSources.filter((s) => s.type === "image");

        setMessages(prev => [...prev, {
          role: "assistant",
          content: grounded.answer,
          retrievedDocuments: documentSources,
          retrievedMemorySources: memorySources,
          retrievedImageSources: imageSources,
          targetContextResult: targetResult,
          isGrounded: true,
        }]);
      } else {
        setMessages(prev => [...prev, {
          role: "assistant",
          content: grounded?.answer || "I couldn't find enough information in your memories or documents to answer that.",
          retrievedDocuments: [],
          retrievedMemorySources: [],
          targetContextResult: targetResult,
          isGrounded: true,
        }]);
      }
    } catch (error) {
      console.error("Failed to process query:", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "I'm sorry, I encountered an error while processing your request. Please try again.",
        error: true,
      }]);
    } finally {
      setIsProcessing(false);
    }
  };


  // ── Suggested prompts — insert only ───────────────────────────────────────
  const handleSuggestedPrompt = (prompt) => {
    setInputValue(prompt);
    setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(prompt.length, prompt.length);
        autoResizeTextarea();
      }
    }, 0);
  };

  const handleMemoryPickerConfirm = (memories) => {
    setSelectedMemories(memories);
    setShowMemoryPicker(false);
    if (memories.length > 0) success(`${memories.length} ${memories.length === 1 ? "memory" : "memories"} added to context`);
  };

  const handleRemoveMemory = (memoryId) => {
    const memory = selectedMemories.find(m => m.id === memoryId);
    setSelectedMemories(prev => prev.filter(m => m.id !== memoryId));
    if (memory) success(`"${memory.title}" removed from context`);
  };

  const handleVideoConfigConfirm = (config) => {
    const promptToUse = config.prompt || activeVideoPrompt || inputValue.trim();
    const fullConfig = { ...config, prompt: promptToUse };
    setPendingVideoConfig(fullConfig);
    setShowVideoConfig(false);
    handleVideoGenerationConfirmed(fullConfig);
  };

  const handleVideoGenerationConfirmed = async (configOverride = null) => {
    const configToUse = configOverride || pendingVideoConfig;
    setShowVideoConfirmation(false);
    setIsGeneratingVideo(true);
    setVideoStage(0);

    const videoPrompt = configToUse?.prompt?.trim() || activeVideoPrompt?.trim() || inputValue.trim() || (configToUse?.style ? `${configToUse.style} memory video journal` : "Create a video journal from my memories");

    // Extract all candidate album IDs from config or selectedAlbumForVideo (friend mentions, allSelected, or single)
    const targetAlbumIds = [];
    if (configToUse?.albumIds && Array.isArray(configToUse.albumIds)) {
      targetAlbumIds.push(...configToUse.albumIds.filter(Boolean));
    } else if (selectedAlbumForVideo?.friendMentions && Array.isArray(selectedAlbumForVideo.friendMentions)) {
      selectedAlbumForVideo.friendMentions.forEach((fm) => {
        if (Array.isArray(fm.albums)) {
          fm.albums.forEach((a) => {
            const id = a._id || a.id;
            if (id && !targetAlbumIds.includes(String(id))) targetAlbumIds.push(String(id));
          });
        }
      });
    } else if (selectedAlbumForVideo?.allSelected && Array.isArray(selectedAlbumForVideo.allSelected)) {
      selectedAlbumForVideo.allSelected.forEach((a) => {
        const id = a._id || a.id;
        if (id && !targetAlbumIds.includes(String(id))) targetAlbumIds.push(String(id));
      });
    } else if (selectedAlbumForVideo?._id || selectedAlbumForVideo?.id) {
      targetAlbumIds.push(String(selectedAlbumForVideo._id || selectedAlbumForVideo.id));
    } else if (configToUse?.albumId) {
      targetAlbumIds.push(String(configToUse.albumId));
    }

    const targetAlbumId = targetAlbumIds.length > 0 ? targetAlbumIds.join(",") : null;
    const targetDuration = configToUse?.duration ? parseInt(configToUse.duration, 10) : 30;
    const videoStyle = configToUse?.style || "nostalgic";

    try {
      const response = await videoJournalsAPI.create(videoPrompt, resolvedActiveMemSpaceId, targetAlbumId, false, targetDuration, videoStyle, targetAlbumIds);

      setIsGeneratingVideo(false);
      const videoConfigCopy = pendingVideoConfig;
      setPendingVideoConfig(null);
      setActiveVideoPrompt("");
      success("Video journal task successfully queued on RabbitMQ!");

      const createdVideo = {
        id: response.taskId || `video-${Date.now()}`,
        title: `${videoConfigCopy?.style ? videoConfigCopy.style.charAt(0).toUpperCase() + videoConfigCopy.style.slice(1) : "Memory"} Video Journal`,
        description: `Queued on video_journal_generation for prompt: "${videoPrompt}"`,
        status: "queued",
        thumbnail: (selectedMemories[0] || retrievedMemories[0])?.coverImage || null,
        duration: `${videoConfigCopy?.duration || 30}s`,
        memoriesUsed: selectedMemories.length || retrievedMemories.length || 1,
        config: videoConfigCopy,
        createdAt: new Date().toISOString()
      };

      setMessages(prev => [...prev, {
        role: "assistant",
        content: `🎬 **Video Journal Task Dispatched!**\nYour video journal request for *"${videoPrompt}"* has been sent to the AI processing queue (\`video_journal_generation\`). Prompt refinement, hybrid Knowledge Graph + Vector RAG retrieval, and motion rendering are assembling your 1080p video in the background.`,
        video: createdVideo,
        retrievedMemories: selectedMemories.length > 0 ? selectedMemories : retrievedMemories
      }]);
    } catch (err) {
      console.error("[VideoJournals UI] Failed to dispatch video task:", err);
      setIsGeneratingVideo(false);
      warning(err.message || "Failed to launch video journal creation task.");
    }
  };


  const handleCreateVideo = () => {
    const memoriesToUse = selectedMemories.length > 0 ? selectedMemories : retrievedMemories;
    if (!memoriesToUse.length) { warning("Please select or retrieve memories first"); return; }
    if (!selectedMemories.length && retrievedMemories.length > 0) {
      setSelectedMemories(retrievedMemories);
      success(`Using ${retrievedMemories.length} retrieved memories for video`);
    }
    setShowVideoConfig(true);
  };

  const handleUseRetrievedMemories = () => {
    setSelectedMemories(retrievedMemories);
    success(`${retrievedMemories.length} ${retrievedMemories.length === 1 ? "memory" : "memories"} added to context`);
  };

  const handleToggleMemoriesUsed = (id) => setExpandedMemoriesUsed(p => ({ ...p, [id]: !p[id] }));
  const handleMemoryClick = (memoryId) => navigate(`/memories/${memoryId}`);

  // ── Keyboard handling — with IME guard ────────────────────────────────────
  const handleKeyDown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleInputChange = (e) => {
    setInputValue(e.target.value);
    autoResizeTextarea();
  };

  const handleClear = () => {
    setInputValue("");
    resetTextareaHeight();
    textareaRef.current?.focus();
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // REAL MICROPHONE RECORDING
  // Uses MediaDevices.getUserMedia + MediaRecorder + Web Audio API AnalyserNode
  // ─────────────────────────────────────────────────────────────────────────────

  /** Reset voice state back to IDLE (used on error retry) */
  const resetVoiceToIdle = useCallback(() => {
    setVoiceState(VOICE.IDLE);
    setVoiceError(null);
  }, []);

  /** Stop the active MediaRecorder + stream + Web Audio context + timer */
  const stopRecordingResources = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    // Close AudioContext (stops AnalyserNode)
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      try { audioContextRef.current.close(); } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  /** Stop the active recording and finalize the Blob */
  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop(); // triggers recorder.onstop → creates Blob
    } else {
      stopRecordingResources();
      setVoiceState(VOICE.IDLE);
    }
  }, [stopRecordingResources]);

  /** Start a real recording session */
  const startRecording = useCallback(async () => {
    setVoiceState(VOICE.REQUESTING);
    setVoiceError(null);

    // Preflight checks
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError("Audio recording isn't supported in this browser.");
      setVoiceState(VOICE.ERROR);
      return;
    }
    if (!window.MediaRecorder) {
      setVoiceError("Audio recording isn't supported in this browser.");
      setVoiceState(VOICE.ERROR);
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setVoiceError("Microphone access was denied. Please allow access and try again.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setVoiceError("No microphone was detected.");
      } else {
        setVoiceError("We couldn't access the microphone. Please try again.");
      }
      setVoiceState(VOICE.ERROR);
      return;
    }

    mediaStreamRef.current = stream;

    // ── Web Audio API — live waveform ───────────────────────────────────────
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const actx     = new AudioCtx();
        const source   = actx.createMediaStreamSource(stream);
        const analyser = actx.createAnalyser();
        analyser.fftSize      = 256;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);
        audioContextRef.current = actx;
        analyserRef.current     = analyser;
      }
    } catch {
      // Web Audio is optional — waveform won't show but recording still works
    }

    // ── MediaRecorder ──────────────────────────────────────────────────────
    audioChunksRef.current = [];

    // Prefer webm/opus; fall back to browser default
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";

    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        audioChunksRef.current.push(e.data);
      }
    };

    recorder.onerror = () => {
      setVoiceError("We couldn't record audio. Please try again.");
      setVoiceState(VOICE.ERROR);
      stopRecordingResources();
    };

    recorder.onstop = async () => {
      // All MediaStream tracks already stopped by stopRecordingResources()
      stopRecordingResources();

      const chunks = audioChunksRef.current;
      if (!chunks.length) {
        setVoiceError("No audio was recorded. Please try again.");
        setVoiceState(VOICE.ERROR);
        return;
      }

      const mime = recorder.mimeType || "audio/webm";
      const blob = new Blob(chunks, { type: mime });

      // ── Transcription ────────────────────────────────────────────────────
      setVoiceState(VOICE.PROCESSING);
      try {
        const result = await voiceAPI.transcribe(blob);
        const transcript = result?.transcript?.trim();
        if (!transcript) {
          throw new Error("Empty transcript returned.");
        }
        // Insert transcript into the existing textarea — user can review + edit
        setInputValue(transcript);
        setVoiceState(VOICE.IDLE);
        setVoiceError(null);
        // Focus and resize textarea after state flush
        setTimeout(() => {
          const el = textareaRef.current;
          if (el) {
            el.focus();
            el.setSelectionRange(transcript.length, transcript.length);
            autoResizeTextarea();
          }
        }, 0);
      } catch (err) {
        console.error("[STT] Transcription failed:", err);
        const msg = err.message || "Transcription failed. Please try again.";
        setVoiceError(msg);
        setVoiceState(VOICE.ERROR);
        // Show toast too so user sees it even if composer is scrolled out of view
        warning(msg);
      }
    };

    // Request data every 100ms so chunks flow in steadily
    recorder.start(100);
    recordStartRef.current = Date.now();
    setVoiceState(VOICE.RECORDING);
    setRecordingTimer(0);

    // ── Recording timer ────────────────────────────────────────────────────
    timerIntervalRef.current = setInterval(() => {
      setRecordingTimer(prev => {
        const next = prev + 1;
        if (next >= MAX_RECORDING_SECS) {
          stopRecording();  // auto-stop at limit
        }
        return next;
      });
    }, 1000);
  }, [stopRecordingResources]); // eslint-disable-line react-hooks/exhaustive-deps


  /** Mic button click handler */
  const handleMicClick = () => {
    if (isLoading || voiceState === VOICE.PROCESSING) return;

    if (voiceState === VOICE.RECORDING) {
      stopRecording();
      return;
    }
    if (voiceState === VOICE.ERROR) {
      resetVoiceToIdle();
      return;
    }
    if (voiceState === VOICE.IDLE) {
      startRecording();
    }
  };

  // ── Format recording timer ────────────────────────────────────────────────
  const fmtTimer = (s) => {
    const m   = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  // ── Derived state ─────────────────────────────────────────────────────────
  const isLoading = isProcessing || isGeneratingVideo;
  const isVoiceBusy = voiceState === VOICE.RECORDING || voiceState === VOICE.PROCESSING || voiceState === VOICE.REQUESTING;
  const canSend   = inputValue.trim().length > 0 && !isLoading && !isVoiceBusy;

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <AppLayout title="Ask MemoryWeaver" subtitle="YOUR MEMORIES, UNDERSTOOD" className="is-ask-page">
      <div className="ai-workspace-container">

        {/* ── Memory Context Bar ── */}
        <MemoryContextBar
          selectedMemories={selectedMemories}
          onAddMemories={() => setShowMemoryPicker(true)}
          onRemoveMemory={handleRemoveMemory}
          onClearContext={() => setSelectedMemories([])}
          searchScope={searchScope}
          onSearchScopeChange={setSearchScope}
          currentUserId={currentUserId}
        />

        {/* ── Chat Messages Area ── */}
        <div className="ai-chat-messages">

          {/* Empty State */}
          {messages.length === 0 && !isLoading && (
            <div className="ai-empty-state">
              <div className="ai-empty-icon">
                <Sparkles size={36} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              </div>
              <h2 className="ai-empty-title">Ask anything about your memories</h2>
              <p className="ai-empty-description">
                Search your memories, discover connections, and turn moments into stories
              </p>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "12px", maxWidth: "400px", lineHeight: "1.5" }}>
                Ask MemoryWeaver to find specific moments, create videos from your favorite memories, or discover patterns you might have forgotten
              </p>
              <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "12px" }}>
                Preview mode: retrieval and video generation are currently simulated.
              </p>
            </div>
          )}

          {/* Messages */}
          {messages.map((message, index) => (
            <div key={index} className={`ai-message ${message.role}`}>

              {/* User Message */}
              {message.role === "user" && (
                <div className="ai-message-bubble">
                  {message.content}
                </div>
              )}

              {/* AI Message */}
              {message.role === "assistant" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}>
                  <div className="ai-message-header">
                    <div className="ai-message-avatar">
                      <Sparkles size={14} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                    </div>
                    <span className="ai-message-label">MemoryWeaver AI</span>
                  </div>

                  <div className="ai-message-bubble">{message.content}</div>

                  {message.retrievedDocuments?.length > 0 && (
                    <div style={{ width: "100%", padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "10px" }}>
                      <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "600" }}>
                        Sources from your documents
                      </p>
                      {message.retrievedDocuments.map((document) => (
                        <div key={`${document.document_id}-${document.chunk_index}`} style={{ padding: "8px 0", borderTop: "1px solid var(--border-color-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                          <div style={{ display: "flex", gap: "8px", alignItems: "flex-start", minWidth: 0 }}>
                            <FileText size={15} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: "2px" }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: "0.85rem", color: "var(--text-primary)", fontWeight: "500" }}>{document.document_name}</div>
                              {document.page_start != null && (
                                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                                  Page {document.page_start}{document.page_end && document.page_end !== document.page_start ? `–${document.page_end}` : ""}
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => {
                              setPreviewDocInfo({
                                id: document.document_id,
                                chunkIndex: document.chunk_index,
                                page: document.page_start,
                              });
                            }}
                            style={{ fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px", flexShrink: 0 }}
                          >
                            <Eye size={13} /> Open Document
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Target-Aware Retrieval Feedback */}
                  {message.targetContextResult?.targets?.length > 0 && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "5px 12px",
                        background: "rgba(124, 58, 237, 0.12)",
                        border: "1px solid rgba(124, 58, 237, 0.28)",
                        borderRadius: "16px",
                        fontSize: "0.8rem",
                        color: "var(--accent-primary, #a855f7)",
                        fontWeight: "500",
                        marginBottom: "10px",
                      }}
                    >
                      <Sparkles size={13} strokeWidth={2} style={{ color: "var(--accent-primary, #a855f7)" }} />
                      <span>{formatTargetFeedback(message.targetContextResult, user?.name || user?.displayName)}</span>
                    </div>
                  )}

                  {message.retrievedMemorySources?.length > 0 && (
                    <div style={{ width: "100%", padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "10px" }}>
                      <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "600" }}>
                        Sources from your memories
                      </p>
                      {message.retrievedMemorySources.map((mem) => (
                        <div key={mem.citationId || mem.memoryId} style={{ padding: "8px 0", borderTop: "1px solid var(--border-color-subtle)", display: "flex", gap: "8px", alignItems: "flex-start", cursor: mem.memoryId ? "pointer" : "default" }} onClick={() => mem.memoryId && handleMemoryClick(mem.memoryId)}>
                          <Bookmark size={15} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: "2px" }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "0.85rem", color: "var(--text-primary)", fontWeight: "500" }}>{mem.title}</div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                              {mem.date || "Date unknown"}{mem.location ? ` • ${mem.location}` : ""}
                              {mem.category === "DIRECT_SHARED" ? " • Both in photo" :
                               mem.category === "SHARED_EVENT" ? " • Shared event" :
                               mem.category === "TARGET_CONTEXT" ? " • Joint context" :
                               mem.matchType ? ` (${mem.matchType.replace(/_/g, " ")})` : ""}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {message.retrievedImageSources?.length > 0 && (
                    <div style={{ width: "100%", padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "10px" }}>
                      <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "600" }}>
                        Sources from your images
                      </p>
                      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "8px" }}>
                        {message.retrievedImageSources.map((img) => (
                          <div
                            key={img.citationId || img.imageId}
                            style={{ display: "flex", flexDirection: "column", gap: "4px", maxWidth: "120px", cursor: img.memoryId ? "pointer" : "default" }}
                            onClick={() => img.memoryId && handleMemoryClick(img.memoryId)}
                          >
                            {img.imageUrl && (
                              <img
                                src={img.imageUrl}
                                alt="Source"
                                style={{ width: "120px", height: "80px", objectFit: "cover", borderRadius: "6px", border: "1px solid var(--border-color)" }}
                              />
                            )}
                            <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {img.citationId || "Image Source"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Retrieved Memories */}
                  {message.retrievedMemories?.length > 0 && (
                    <div className="ai-retrieved-memories">
                      <p className="ai-retrieved-memories-title">
                        {message.intent === "video" ? "Memories for your video:" :
                         message.intent === "story" ? "Memories for your story:" :
                         "These memories seem relevant:"}
                      </p>
                      <div className="ai-retrieved-memories-grid">
                        {message.retrievedMemories.map(memory => (
                          <div key={memory.id} onClick={() => handleMemoryClick(memory.id)} className="ai-memory-card">
                            {memory.coverImage && <img src={memory.coverImage} alt={memory.title} className="ai-memory-card-image" />}
                            <div className="ai-memory-card-content">
                              <h4 className="ai-memory-card-title">{memory.title}</h4>
                              <p className="ai-memory-card-meta">{memory.mediaCount || 0} items • {memory.dateFormatted}</p>
                              {memory.relevanceReason && <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "4px", fontStyle: "italic" }}>Matched because: {memory.relevanceReason}</p>}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
                        <button onClick={handleUseRetrievedMemories} disabled={isGeneratingVideo} className="secondary-button" style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", padding: "10px 16px", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "500", cursor: isGeneratingVideo ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                          <Sparkles size={14} strokeWidth={2} /> Use these memories
                        </button>
                        {message.actions?.includes("create_video") && (
                          <button onClick={handleCreateVideo} disabled={isGeneratingVideo} className="primary-button" style={{ background: "var(--accent-gradient)", color: "#ffffff", border: "none", padding: "10px 16px", borderRadius: "8px", fontSize: "0.85rem", fontWeight: "600", cursor: isGeneratingVideo ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: "6px" }}>
                            <Play size={14} strokeWidth={2} /> Create video
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Memory Context Transparency */}
                  {message.retrievedMemories?.length > 0 && (
                    <div style={{ marginTop: "8px" }}>
                      <button onClick={() => handleToggleMemoriesUsed(index)} style={{ background: "none", border: "none", color: "var(--accent-primary)", cursor: "pointer", fontSize: "0.85rem", fontWeight: "500", display: "flex", alignItems: "center", gap: "4px", padding: 0 }}>
                        {expandedMemoriesUsed[index] ? <ChevronUp size={14} strokeWidth={2} /> : <ChevronDown size={14} strokeWidth={2} />}
                        {message.retrievedMemories.length} memories used
                      </button>
                      {expandedMemoriesUsed[index] && (
                        <div style={{ marginTop: "8px", padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "8px", fontSize: "0.85rem" }}>
                          {message.retrievedMemories.map(memory => (
                            <div key={memory.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border-color-subtle)", display: "flex", alignItems: "center", gap: "8px" }}>
                              {memory.coverImage && <img src={memory.coverImage} alt="" style={{ width: "32px", height: "32px", borderRadius: "4px", objectFit: "cover" }} />}
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: "500", color: "var(--text-primary)" }}>{memory.title}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{memory.dateFormatted}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Generated Video / Processing Task */}
                  {message.video && (
                    <div className="ai-generated-video">
                      <div className="ai-video-preview">
                        <div className="ai-video-thumbnail" style={{ position: "relative" }}>
                          {message.video.thumbnail
                            ? <img src={message.video.thumbnail} alt="Video thumbnail" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "8px", filter: message.video.status === "queued" ? "brightness(0.7)" : "none" }} />
                            : <Play size={32} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />}
                          {message.video.status === "queued" && (
                            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.3)", borderRadius: "8px" }}>
                              <Loader2 size={24} className="spin" style={{ color: "#ffffff" }} />
                            </div>
                          )}
                        </div>
                        <div className="ai-video-info">
                          <h4 className="ai-video-title">{message.video.title}</h4>
                          <p className="ai-video-description">{message.video.description} • {message.video.duration}</p>
                          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "4px" }}>
                            {message.video.status === "queued"
                              ? "⚙️ Rendering 1080p MP4 in background via Celery worker..."
                              : `Created from ${message.video.memoriesUsed} memories`}
                          </p>
                        </div>
                      </div>
                      {message.video.url ? (
                        <div style={{ width: "100%", marginTop: "12px", display: "flex", flexDirection: "column", gap: "10px" }}>
                          <div style={{ width: "100%", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--border-color)", background: "#000000" }}>
                            <video
                              key={`${message.video.url}-${message.video.id}`}
                              controls
                              autoPlay={false}
                              preload="metadata"
                              src={`${message.video.url}?nocache=${message.video.id}&t=${message.video.completedAt || message.video.id}`}
                              poster={message.video.thumbnail || ""}
                              style={{ width: "100%", maxHeight: "360px", display: "block" }}
                            />
                          </div>
                          <div className="ai-video-actions" style={{ marginTop: "4px" }}>
                            <a href={`${message.video.url}?v=${encodeURIComponent(message.video.id)}`} download={`video_journal_${message.video.id}.mp4`} target="_blank" rel="noopener noreferrer" className="secondary-button compact" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <Download size={14} strokeWidth={2} /> Download MP4
                            </a>
                            <button className="secondary-button compact" onClick={() => { setSelectedMemories(message.retrievedMemories || []); success(`Added ${message.retrievedMemories?.length || 0} memories to context`); }}>
                              View memories
                            </button>
                          </div>
                        </div>
                      ) : message.video.status === "insufficient_data" ? (
                        <div style={{ marginTop: "12px", padding: "16px", background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.35)", borderRadius: "14px", fontSize: "0.86rem", color: "var(--text-primary)" }}>
                          <div style={{ fontWeight: "700", marginBottom: "6px", color: "#d97706", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span>⚠️ Insufficient matching images ({message.video.foundCount ?? 0} matching out of {message.video.requiredCount || 6} needed)</span>
                          </div>
                          <div style={{ color: "var(--text-secondary)", marginBottom: "14px", lineHeight: "1.45" }}>
                            {message.video.message || `Only ${message.video.foundCount ?? 0} photos directly match "${message.video.prompt}". Would you like to continue by including other photos from your album, or cancel?`}
                          </div>
                          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="secondary-button compact"
                              style={{ background: "var(--accent-gradient)", color: "#ffffff", border: "none", fontWeight: "600", padding: "8px 16px" }}
                              onClick={async () => {
                                try {
                                  success("Proceeding with other album photos...");
                                  const res = await videoJournalsAPI.create(
                                    message.video.prompt || "Create a video journal",
                                    resolvedActiveMemSpaceId,
                                    message.video.albumId,
                                    true,
                                    message.video.targetDuration || 30,
                                    message.video.style || "nostalgic",
                                    message.video.albumIds || (message.video.albumId ? message.video.albumId.split(",") : null)
                                  );
                                  setMessages(prev => prev.map(m => m.video?.id === message.video.id ? { ...m, video: { ...m.video, id: res.taskId, status: "queued" } } : m));
                                } catch (err) {
                                  warning("Failed to re-queue: " + err.message);
                                }
                              }}
                            >
                              Continue with other images
                            </button>
                            <button
                              type="button"
                              className="secondary-button compact"
                              style={{ padding: "8px 16px" }}
                              onClick={() => {
                                setMessages(prev => prev.map(m => m.video?.id === message.video.id ? { ...m, video: { ...m.video, status: "canceled" } } : m));
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : message.video.status === "canceled" ? (
                        <div style={{ marginTop: "12px", padding: "10px 14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "10px", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                          <span>❌ Video journal generation cancelled.</span>
                        </div>
                      ) : message.video.status === "queued" ? (
                        <div style={{ marginTop: "12px", padding: "10px 14px", background: "var(--accent-transparent)", border: "1px solid var(--accent-border)", borderRadius: "10px", fontSize: "0.82rem", color: "var(--accent-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
                          <Loader2 size={16} className="spin" />
                          <span>Task dispatched to <strong>video_journal_generation</strong>. Celery worker is rendering 1080p H.264 video...</span>
                        </div>
                      ) : (
                        <div className="ai-video-actions" style={{ marginTop: "12px" }}>
                          <button className="secondary-button compact" onClick={() => { setSelectedMemories(message.retrievedMemories || []); success(`Added ${message.retrievedMemories?.length || 0} memories to context`); }}>View memories</button>
                        </div>
                      )}
                      {message.retrievedMemories?.length > 0 && (
                        <div style={{ marginTop: "12px", padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "8px" }}>
                          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "8px", fontWeight: "500" }}>Memories used:</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                            {message.retrievedMemories.slice(0, 6).map(memory => {
                              const isOwner = memory.userId === currentUserId || memory.isOwner;
                              return (
                                <div key={memory.id} onClick={() => handleMemoryClick(memory.id)} style={{ padding: "6px 10px", background: isOwner ? "var(--accent-transparent)" : "rgba(255,183,178,0.1)", border: isOwner ? "1px solid var(--accent-border)" : "1px solid rgba(255,183,178,0.3)", borderRadius: "16px", fontSize: "0.75rem", color: isOwner ? "var(--accent-primary)" : "#ff6b6b", cursor: "pointer", fontWeight: "500", maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {memory.title}
                                </div>
                              );
                            })}
                            {message.retrievedMemories.length > 6 && <div style={{ padding: "6px 10px", background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", fontSize: "0.75rem", color: "var(--text-muted)" }}>+{message.retrievedMemories.length - 6} more</div>}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Loading State */}
          {isLoading && (
            <div className="ai-loading-state">
              <div className="ai-message-header">
                <div className="ai-message-avatar">
                  <Sparkles size={14} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                </div>
                <span className="ai-message-label">MemoryWeaver AI</span>
              </div>
              {isGeneratingVideo
                ? <VideoGenerationProgress currentStage={videoStage} stages={videoStages} />
                : <div className="ai-loading-bubble"><p className="ai-loading-text">{loadingMessages[loadingMessageIndex]}</p></div>}
            </div>
          )}

          {(messages.length > 0 || isLoading) && <div ref={messagesEndRef} />}
        </div>

        {/* ── Suggested Prompts (Empty State Only) ── */}
        {messages.length === 0 && !isLoading && (
          <div className="ai-suggested-prompts">
            {userAlbums.slice(0, 3).map((album) => (
              <button
                key={album._id || album.id}
                onClick={() => {
                  setSelectedAlbumForVideo(album);
                  handleSuggestedPrompt(`Create a video journal for '${album.title}'`);
                }}
                className="ai-suggested-prompt"
                title={`Create video of ${album.title}`}
                aria-label={`Create video of ${album.title}`}
                style={{ borderColor: "var(--accent-border)", background: "var(--accent-transparent)", color: "var(--accent-primary)", fontWeight: "500" }}
              >
                🎬 Create video of "{album.title}"
              </button>
            ))}
            {suggestedPrompts.map((prompt, index) => (
              <button key={index} onClick={() => handleSuggestedPrompt(prompt)} className="ai-suggested-prompt" title={prompt} aria-label={`Use prompt: ${prompt}`}>
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* ── Chat Composer ── */}
        <div className="ai-chat-composer">
          <div className="ai-composer-inner">
            {selectedAlbumForVideo && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", marginBottom: "8px", background: "var(--accent-transparent)", border: "1px solid var(--accent-border)", borderRadius: "10px", fontSize: "12px", color: "var(--text-primary)" }}>
                {selectedAlbumForVideo.friendMentions && selectedAlbumForVideo.friendMentions.length > 1 ? (
                  <>
                    <Users size={15} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      Mentioned <strong>{selectedAlbumForVideo.friendMentions.length} friends</strong>:{" "}
                      {selectedAlbumForVideo.friendMentions.map((fm, idx) => (
                        <span key={fm.friend._id || fm.friend.id || idx}>
                          <strong>{fm.friend.displayName || fm.friend.name}</strong> ({fm.albums.map(a => a.title).join(", ")})
                          {idx < selectedAlbumForVideo.friendMentions.length - 1 ? "; " : ""}
                        </span>
                      ))}
                    </span>
                  </>
                ) : selectedAlbumForVideo.friend ? (
                  <>
                    <Folder size={15} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                    <span>
                      From friend <strong>{selectedAlbumForVideo.friend.displayName || selectedAlbumForVideo.friend.name}</strong> ({selectedAlbumForVideo.space?.name || "Space"}):{" "}
                      <strong>
                        {selectedAlbumForVideo.allSelected && selectedAlbumForVideo.allSelected.length > 1
                          ? `${selectedAlbumForVideo.allSelected.length} albums (${selectedAlbumForVideo.allSelected.map(a => a.title).join(", ")})`
                          : (selectedAlbumForVideo.title || "Selected Album")}
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <Folder size={15} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                    <span>Target Memory Album: <strong>{selectedAlbumForVideo.title || "Selected Album"}</strong></span>
                  </>
                )}
                <button
                  type="button"
                  className="icon-button"
                  style={{ marginLeft: "auto", flexShrink: 0 }}
                  onClick={() => {
                    setSelectedAlbumForVideo(null);
                    setStagedFriendMentions([]);
                  }}
                  aria-label="Clear album target"
                  title="Clear album target"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {scopedDocument && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", marginBottom: "8px", background: "rgba(124, 58, 237, 0.08)", border: "1px solid rgba(124, 58, 237, 0.3)", borderRadius: "10px", fontSize: "12px", color: "var(--text-primary)" }}>
                <Sparkles size={14} color="#7C3AED" />
                <span>Scoped to document: <strong>{scopedDocument.name || scopedDocument.title || "Selected Document"}</strong></span>
                <button type="button" className="icon-button" style={{ marginLeft: "auto" }} onClick={() => { setSearchParams({}); setScopedDocument(null); }} aria-label="Clear document scope" title="Clear document scope">
                  <X size={14} />
                </button>
              </div>
            )}

            {attachedDocument && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", marginBottom: "8px", background: "var(--accent-transparent)", border: "1px solid var(--accent-border)", borderRadius: "10px", fontSize: "12px", color: "var(--text-primary)" }}>
                <FileText size={15} color="var(--accent-primary)" />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attachedDocument.name}</span>
                <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>Save to vault before querying</span>
                <button type="button" className="secondary-button compact" style={{ padding: "4px 8px", fontSize: "11px" }} onClick={() => setShowDocumentSave(true)}>Save to Vault</button>
                <button type="button" className="icon-button" onClick={() => { setAttachedDocument(null); setAttachedDocumentSource(null); }} aria-label="Remove document"><X size={14} /></button>
              </div>
            )}

            {showDocumentSources && (
              <div style={{ padding: "12px", marginBottom: "8px", background: "var(--bg-tertiary)", borderRadius: "12px" }}>
                <DocumentSourcePicker
                  onLocal={() => { setAttachedDocumentSource(null); documentInputRef.current?.click(); }}
                  onDrive={(selection) => { setAttachedDocument(selection.file); setAttachedDocumentSource(selection); setShowDocumentSources(false); }}
                />
                <input ref={documentInputRef} type="file" accept={DOCUMENT_ACCEPT} style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; if (file) setAttachedDocument(file); setShowDocumentSources(false); }} />
              </div>
            )}




            {/* ── RECORDING STATE: waveform + timer ── */}
            {voiceState === VOICE.RECORDING && (
              <div className="ai-recording-area">
                <div className="ai-recording-header">
                  <span className="ai-recording-dot" aria-hidden="true" />
                  <span className="ai-recording-label">Recording</span>
                  <span className="ai-recording-timer">{fmtTimer(recordingTimer)}</span>
                </div>
                {/* Live waveform — driven by actual AnalyserNode data */}
                <LiveWaveform analyserRef={analyserRef} />
              </div>
            )}

            {/* ── REQUESTING STATE ── */}
            {voiceState === VOICE.REQUESTING && (
              <div className="ai-recording-area">
                <div className="ai-recording-header">
                  <Loader2 size={14} strokeWidth={2} className="spin" style={{ color: "#7C3AED" }} />
                  <span className="ai-recording-label" style={{ color: "#7C3AED" }}>Requesting microphone…</span>
                </div>
              </div>
            )}

            {/* ── ERROR STATE ── */}
            {voiceState === VOICE.ERROR && voiceError && (
              <div className="ai-recording-area">
                <p className="ai-recording-error">{voiceError}</p>
              </div>
            )}

            {/* ── PROCESSING STATE: transcribing spinner ── */}
            {voiceState === VOICE.PROCESSING && (
              <div className="ai-recording-area">
                <div className="ai-recording-header">
                  <Loader2 size={14} strokeWidth={2} className="spin" style={{ color: "#7C3AED" }} />
                  <span className="ai-recording-label" style={{ color: "#7C3AED" }}>Transcribing…</span>
                </div>
              </div>
            )}

            {/* ── IDLE / TEXT STATE: normal textarea ── */}
            {(voiceState === VOICE.IDLE || voiceState === VOICE.ERROR) && (
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder={
                  scopedDocument
                    ? `Ask about ${scopedDocument.name || "this document"}...`
                    : selectedMemories.length > 0
                    ? "Ask MemoryWeaver about these memories..."
                    : "Ask MemoryWeaver about a moment, person, place, or story..."
                }
                disabled={isLoading}
                className="ai-composer-textarea"
                rows={1}
                aria-label="Message input"
                aria-multiline="true"
                style={{ height: `${TEXTAREA_MIN_HEIGHT}px` }}
              />
            )}

            {/* ── REQUESTING STATE textarea placeholder ── */}
            {voiceState === VOICE.REQUESTING && (
              <div className="ai-composer-textarea" style={{ height: `${TEXTAREA_MIN_HEIGHT}px`, display: "flex", alignItems: "center", color: "#8E93B0", fontSize: "0.95rem", pointerEvents: "none" }}>
                Requesting microphone permission…
              </div>
            )}

            {/* ── Bottom action row ── */}
            <div className="ai-composer-actions">
              {/* Left actions: + button (album mention) & Attach document */}
              <div className="ai-composer-actions-left">
                {/* Mention Album / Add button at the bottom-left corner */}
                <button
                  type="button"
                  className={`ai-composer-mic-btn${showAlbumPicker || selectedAlbumForVideo ? " recording" : ""}`}
                  onClick={() => setShowAlbumPicker((val) => !val)}
                  disabled={isLoading}
                  aria-label="Mention album or friend's album"
                  title="Mention memory album or friend's album (+)"
                >
                  <Plus size={18} strokeWidth={2.5} />
                </button>

                {/* Attach document button */}
                <button
                  type="button"
                  className="ai-composer-mic-btn"
                  onClick={() => setShowDocumentSources((value) => !value)}
                  disabled={isLoading}
                  aria-label="Attach document"
                  title="Attach document"
                >
                  <Paperclip size={17} />
                </button>
              </div>

              {/* Right actions: Clear, Mic, Send */}
              <div className="ai-composer-actions-right">
                {/* Clear text button (only when idle + text present) */}
                {voiceState === VOICE.IDLE && inputValue && (
                  <button
                    onClick={handleClear}
                    className="ai-composer-mic-btn"
                    aria-label="Clear message"
                    title="Clear message"
                    disabled={isLoading}
                  >
                    <X size={16} strokeWidth={2} />
                  </button>
                )}

                {/* Microphone button — immediately LEFT of Send */}
                <button
                  onClick={handleMicClick}
                  className={`ai-composer-mic-btn${voiceState === VOICE.RECORDING ? " recording" : ""}${voiceState === VOICE.REQUESTING || voiceState === VOICE.PROCESSING ? " processing" : ""}${voiceState === VOICE.ERROR ? " error" : ""}`}
                  aria-label={
                    voiceState === VOICE.RECORDING   ? "Stop voice recording" :
                    voiceState === VOICE.PROCESSING  ? "Transcribing audio…" :
                    voiceState === VOICE.ERROR       ? "Retry voice input" :
                    "Start voice recording"
                  }
                  title={
                    voiceState === VOICE.RECORDING  ? "Stop recording" :
                    voiceState === VOICE.PROCESSING ? "Transcribing…" :
                    "Start voice recording"
                  }
                  disabled={isLoading || voiceState === VOICE.PROCESSING || voiceState === VOICE.REQUESTING}
                >
                  {voiceState === VOICE.RECORDING
                    ? <Square size={16} strokeWidth={2} fill="currentColor" />
                    : (voiceState === VOICE.REQUESTING || voiceState === VOICE.PROCESSING)
                    ? <Loader2 size={16} strokeWidth={2} className="spin" />
                    : <Mic size={18} strokeWidth={2} />}
                </button>

                {/* Send button */}
                <button
                  onClick={() => handleSendMessage()}
                  disabled={!canSend}
                  className="ai-composer-send-btn"
                  aria-label={isLoading ? "Generating response…" : "Send message"}
                  title={isLoading ? "Generating response…" : "Send message"}
                >
                  {isLoading
                    ? <Loader2 size={20} strokeWidth={2} className="spin" />
                    : <Send size={20} strokeWidth={2} />}
                </button>
              </div>
            </div>
          </div>

          {/* Hint — outside the inner card */}
          <p className="ai-composer-hint">
            Press <kbd style={{ fontFamily: "inherit", fontWeight: 600 }}>Enter</kbd> to send
            &nbsp;•&nbsp;
            <kbd style={{ fontFamily: "inherit", fontWeight: 600 }}>Shift + Enter</kbd> for new line
          </p>
        </div>
      </div>

      {/* ── Memory Picker Modal ── */}
      <MemoryPickerModal
        isOpen={showMemoryPicker}
        onClose={() => setShowMemoryPicker(false)}
        onConfirm={handleMemoryPickerConfirm}
        preSelectedMemories={selectedMemories}
        currentMemSpaceId={resolvedActiveMemSpaceId}
        currentUserId={currentUserId}
      />

      {/* ── Document Import Modal ── */}
      <DocumentImportModal
        isOpen={showDocumentSave}
        onClose={() => setShowDocumentSave(false)}
        memSpaceId={resolvedActiveMemSpaceId}
        initialFile={attachedDocument}
        initialSourceInfo={attachedDocumentSource}
        onSaved={() => {
          setAttachedDocument(null);
          setAttachedDocumentSource(null);
          success("Document saved to your MemoryWeaver vault and queued for processing.");
        }}
      />

      {/* ── Album Picker Pop-up Modal ── */}
      {showAlbumPicker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="album-picker-title"
          className="search-modal-backdrop"
          onClick={() => setShowAlbumPicker(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 18, 35, 0.58)",
            backdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1050,
            padding: "20px",
            animation: "fadeIn 150ms ease"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--bg-card)",
              borderRadius: "20px",
              maxWidth: "480px",
              width: "100%",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45), 0 0 35px rgba(124, 58, 237, 0.15)",
              border: "1px solid var(--border-color)",
              overflow: "hidden",
              animation: "modalFadeIn 200ms ease"
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "18px 24px 16px",
                borderBottom: "1px solid var(--border-color-subtle)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                {friendPickerStep !== "albums" ? (
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => {
                      if (friendPickerStep === "friend_albums") setFriendPickerStep("spaces");
                      else if (friendPickerStep === "spaces") setFriendPickerStep("friends");
                      else setFriendPickerStep("albums");
                    }}
                    title="Back"
                    style={{ width: "36px", height: "36px", borderRadius: "10px", background: "var(--bg-tertiary)" }}
                  >
                    <ArrowLeft size={18} />
                  </button>
                ) : (
                  <div
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "12px",
                      background: "var(--accent-transparent)",
                      border: "1px solid var(--accent-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    <Folder size={20} color="var(--accent-primary)" />
                  </div>
                )}
                <div>
                  <h3 id="album-picker-title" style={{ margin: 0, fontSize: "1.05rem", fontWeight: "600", color: "var(--text-primary)" }}>
                    {friendPickerStep === "albums" && "Select Memory Album"}
                    {friendPickerStep === "friends" && "Mention Friend's Album"}
                    {friendPickerStep === "spaces" && `${selectedFriend?.displayName || selectedFriend?.name || "Friend"}'s Spaces`}
                    {friendPickerStep === "friend_albums" && `${selectedFriendSpace?.name || "Space"} Albums`}
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {friendPickerStep === "albums" && "Choose an album to craft your video journal"}
                    {friendPickerStep === "friends" && `Step 1 of 3: Choose a friend (Mentioned: ${stagedFriendMentions.length}/${MAX_MENTIONED_FRIENDS} friends)`}
                    {friendPickerStep === "spaces" && `Step 2 of 3: Select memory space for ${selectedFriend?.displayName || selectedFriend?.name || "friend"}`}
                    {friendPickerStep === "friend_albums" && `Step 3 of 3: Select up to ${MAX_ALBUMS_PER_FRIEND} albums from ${selectedFriend?.displayName || selectedFriend?.name || "friend"}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowAlbumPicker(false)}
                aria-label="Close album picker"
                title="Close (Esc)"
                style={{ width: "32px", height: "32px", borderRadius: "8px" }}
              >
                <X size={18} />
              </button>
            </div>

            {/* STEP 1: CURRENT ALBUMS (with button to mention friend) */}
            {friendPickerStep === "albums" && (
              <>
                {/* Album Search Filter */}
                {userAlbums.length > 3 && (
                  <div style={{ padding: "14px 24px 0" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "8px 14px",
                        background: "var(--bg-tertiary)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "10px"
                      }}
                    >
                      <Search size={16} color="var(--text-muted)" />
                      <input
                        type="text"
                        value={albumSearchQuery}
                        onChange={(e) => setAlbumSearchQuery(e.target.value)}
                        placeholder="Search albums..."
                        style={{
                          flex: 1,
                          border: "none",
                          background: "transparent",
                          color: "var(--text-primary)",
                          fontSize: "0.85rem",
                          outline: "none"
                        }}
                      />
                      {albumSearchQuery && (
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setAlbumSearchQuery("")}
                          style={{ padding: "2px" }}
                          aria-label="Clear search"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Albums List */}
                <div style={{ padding: "16px 24px", overflowY: "auto", maxHeight: "340px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {filteredAlbums.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "30px 12px", color: "var(--text-muted)" }}>
                      <Folder size={36} style={{ margin: "0 auto 10px", opacity: 0.35 }} />
                      <div style={{ fontSize: "0.9rem", fontWeight: "500", color: "var(--text-primary)", marginBottom: "4px" }}>
                        {albumSearchQuery ? "No matching albums found" : "No memory albums in this space"}
                      </div>
                      <div style={{ fontSize: "0.8rem" }}>
                        {albumSearchQuery ? "Try searching for a different title" : "Upload photos to an album or mention a friend's album"}
                      </div>
                    </div>
                  ) : (
                    filteredAlbums.map((album) => {
                      const isSelected = selectedAlbumForVideo && (selectedAlbumForVideo._id === album._id || selectedAlbumForVideo.id === album.id);
                      const count = album.mediaCount || (album.media ? album.media.length : 0);
                      return (
                        <button
                          key={album._id || album.id}
                          type="button"
                          onClick={() => {
                            setSelectedAlbumForVideo(album);
                            setInputValue(`Create a video journal for '${album.title}'`);
                            setShowAlbumPicker(false);
                            setTimeout(() => {
                              const el = textareaRef.current;
                              if (el) { el.focus(); autoResizeTextarea(); }
                            }, 0);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "14px",
                            padding: "12px 16px",
                            background: isSelected ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                            border: isSelected ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                            borderRadius: "12px",
                            textAlign: "left",
                            color: "var(--text-primary)",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                            position: "relative"
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.borderColor = "var(--accent-border)";
                              e.currentTarget.style.background = "var(--bg-card-hover, var(--bg-tertiary))";
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.borderColor = "var(--border-color)";
                              e.currentTarget.style.background = "var(--bg-tertiary)";
                            }
                          }}
                        >
                          <div
                            style={{
                              width: "36px",
                              height: "36px",
                              borderRadius: "10px",
                              background: isSelected ? "var(--accent-primary)" : "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0
                            }}
                          >
                            <Folder size={18} color={isSelected ? "#fff" : "var(--accent-primary)"} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: "0.9rem", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {album.title || "Untitled Album"}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                              {count} {count === 1 ? "item" : "items"}
                            </div>
                          </div>
                          {isSelected && (
                            <div style={{ width: "22px", height: "22px", borderRadius: "50%", background: "var(--accent-primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <Check size={13} color="#fff" strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}

                  {/* Mention Friend's Album Button under current albums */}
                  <div style={{ marginTop: "6px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <button
                      type="button"
                      onClick={handleStartMentionFriend}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "10px",
                        padding: "12px 16px",
                        background: "var(--accent-transparent)",
                        border: "1px solid var(--accent-border)",
                        borderRadius: "12px",
                        color: "var(--accent-primary)",
                        cursor: "pointer",
                        fontSize: "0.85rem",
                        fontWeight: "600",
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-primary)";
                        e.currentTarget.style.boxShadow = "0 0 16px rgba(124, 58, 237, 0.2)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      <Users size={17} />
                      <span>Mention a friend's album...</span>
                    </button>

                    {/* Quick custom album name mention */}
                    {!isMentioningNew ? (
                      <button
                        type="button"
                        onClick={() => setIsMentioningNew(true)}
                        style={{
                          width: "100%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "8px",
                          padding: "10px 16px",
                          background: "transparent",
                          border: "1px dashed var(--border-color)",
                          borderRadius: "12px",
                          color: "var(--text-secondary)",
                          cursor: "pointer",
                          fontSize: "0.82rem",
                          fontWeight: "500",
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = "var(--accent-border)";
                          e.currentTarget.style.color = "var(--text-primary)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = "var(--border-color)";
                          e.currentTarget.style.color = "var(--text-secondary)";
                        }}
                      >
                        <Plus size={15} />
                        <span>Type a custom album name to mention</span>
                      </button>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                          padding: "12px",
                          background: "var(--bg-tertiary)",
                          border: "1px solid var(--accent-border)",
                          borderRadius: "12px",
                          animation: "fadeIn 150ms ease"
                        }}
                      >
                        <div style={{ fontSize: "0.8rem", fontWeight: "600", color: "var(--text-secondary)" }}>
                          Mention album name:
                        </div>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <input
                            type="text"
                            autoFocus
                            placeholder="e.g. Summer Vacation, Goa Trip..."
                            value={newAlbumName}
                            onChange={(e) => setNewAlbumName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleMentionNewAlbum();
                              } else if (e.key === "Escape") {
                                setIsMentioningNew(false);
                              }
                            }}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              background: "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "8px",
                              color: "var(--text-primary)",
                              fontSize: "0.85rem",
                              outline: "none"
                            }}
                          />
                          <button
                            type="button"
                            className="primary-button compact"
                            onClick={handleMentionNewAlbum}
                            disabled={!newAlbumName.trim()}
                            style={{ padding: "8px 14px", fontSize: "0.82rem", whiteSpace: "nowrap" }}
                          >
                            Mention
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => { setIsMentioningNew(false); setNewAlbumName(""); }}
                            style={{ width: "32px", height: "32px" }}
                            aria-label="Cancel"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Footer */}
                <div
                  style={{
                    padding: "12px 24px",
                    background: "var(--bg-tertiary)",
                    borderTop: "1px solid var(--border-color-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "0.75rem",
                    color: "var(--text-muted)"
                  }}
                >
                  <span>Scoped album memories are prioritized for video creation</span>
                  {selectedAlbumForVideo && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setSelectedAlbumForVideo(null);
                        setShowAlbumPicker(false);
                      }}
                      style={{ fontSize: "0.75rem", color: "var(--color-danger, #ef4444)" }}
                    >
                      Clear target
                    </button>
                  )}
                </div>
              </>
            )}

            {/* STEP 2: CHOOSE FRIEND */}
            {friendPickerStep === "friends" && (
              <>
                {/* Staged Friends Banner if any already added */}
                {stagedFriendMentions.length > 0 && (
                  <div style={{ padding: "12px 24px 0" }}>
                    <div
                      style={{
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: "rgba(124, 58, 237, 0.08)",
                        border: "1px solid var(--accent-border)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <span style={{ fontSize: "0.82rem", fontWeight: "600", color: "var(--accent-primary)" }}>
                          Mentioned Friends ({stagedFriendMentions.length}/{MAX_MENTIONED_FRIENDS})
                        </span>
                        <button
                          type="button"
                          className="primary-button compact"
                          style={{ padding: "4px 10px", fontSize: "0.78rem", fontWeight: "600" }}
                          onClick={() => applyAllFriendMentions(stagedFriendMentions)}
                        >
                          Confirm Mention &rarr;
                        </button>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {stagedFriendMentions.map((fm) => (
                          <span
                            key={fm.friend._id || fm.friend.id}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "3px 8px",
                              background: "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "6px",
                              fontSize: "0.78rem",
                              color: "var(--text-primary)"
                            }}
                          >
                            <strong>{fm.friend.displayName || fm.friend.name}</strong>
                            <span style={{ color: "var(--text-muted)" }}>({fm.albums.length} album{fm.albums.length > 1 ? "s" : ""})</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveStagedFriend(fm.friend._id || fm.friend.id);
                              }}
                              style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 0, display: "flex" }}
                              title="Remove this friend"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ padding: "14px 24px 0" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "8px 14px",
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "10px"
                    }}
                  >
                    <Search size={16} color="var(--text-muted)" />
                    <input
                      type="text"
                      value={friendSearchQuery}
                      onChange={(e) => setFriendSearchQuery(e.target.value)}
                      placeholder="Search friends..."
                      style={{
                        flex: 1,
                        border: "none",
                        background: "transparent",
                        color: "var(--text-primary)",
                        fontSize: "0.85rem",
                        outline: "none"
                      }}
                    />
                    {friendSearchQuery && (
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => setFriendSearchQuery("")}
                        style={{ padding: "2px" }}
                        aria-label="Clear search"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ padding: "16px 24px", overflowY: "auto", maxHeight: "360px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {isLoadingFriends ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 12px", gap: "10px", color: "var(--text-muted)" }}>
                      <Loader2 size={20} className="spin" color="var(--accent-primary)" />
                      <span style={{ fontSize: "0.85rem" }}>Loading your friends...</span>
                    </div>
                  ) : filteredFriends.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "36px 12px", color: "var(--text-muted)" }}>
                      <Users size={36} style={{ margin: "0 auto 12px", opacity: 0.35 }} />
                      <div style={{ fontSize: "0.9rem", fontWeight: "500", color: "var(--text-primary)", marginBottom: "4px" }}>
                        {friendSearchQuery ? "No matching friends" : "No accepted friends found"}
                      </div>
                      <div style={{ fontSize: "0.8rem" }}>
                        Connect with friends in the People section to access and mention their albums.
                      </div>
                    </div>
                  ) : (
                    filteredFriends.map((f) => {
                      const friendId = f._id || f.id;
                      const isAlreadyMentioned = stagedFriendMentions.some(
                        (m) => (m.friend._id || m.friend.id) === friendId
                      );
                      const isMaxReached = stagedFriendMentions.length >= MAX_MENTIONED_FRIENDS;

                      return (
                        <button
                          key={friendId}
                          type="button"
                          onClick={() => {
                            if (isAlreadyMentioned) {
                              warning(`You have already mentioned ${f.displayName || f.name}.`);
                              return;
                            }
                            if (isMaxReached) {
                              warning(`You can mention at most ${MAX_MENTIONED_FRIENDS} friends.`);
                              return;
                            }
                            handleSelectFriend(f);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "14px",
                            padding: "12px 16px",
                            background: isAlreadyMentioned ? "rgba(239, 68, 68, 0.04)" : "var(--bg-tertiary)",
                            border: isAlreadyMentioned ? "1px dashed var(--border-color)" : "1px solid var(--border-color)",
                            borderRadius: "12px",
                            textAlign: "left",
                            color: "var(--text-primary)",
                            cursor: isAlreadyMentioned || isMaxReached ? "not-allowed" : "pointer",
                            opacity: isAlreadyMentioned ? 0.65 : isMaxReached ? 0.5 : 1,
                            transition: "all 0.15s ease"
                          }}
                          onMouseEnter={(e) => {
                            if (!isAlreadyMentioned && !isMaxReached) {
                              e.currentTarget.style.borderColor = "var(--accent-border)";
                              e.currentTarget.style.background = "var(--bg-card-hover, var(--bg-tertiary))";
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isAlreadyMentioned && !isMaxReached) {
                              e.currentTarget.style.borderColor = "var(--border-color)";
                              e.currentTarget.style.background = "var(--bg-tertiary)";
                            }
                          }}
                        >
                          <div
                            style={{
                              width: "40px",
                              height: "40px",
                              borderRadius: "50%",
                              background: "var(--accent-gradient)",
                              color: "#fff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: "600",
                              fontSize: "0.9rem",
                              flexShrink: 0,
                              overflow: "hidden"
                            }}
                          >
                            {f.profilePicture ? (
                              <img src={f.profilePicture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                            ) : (
                              (f.displayName || f.name || f.username || "?").charAt(0).toUpperCase()
                            )}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <div style={{ fontSize: "0.9rem", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {f.displayName || f.name}
                              </div>
                              {isAlreadyMentioned && (
                                <span
                                  style={{
                                    fontSize: "0.7rem",
                                    padding: "1px 6px",
                                    borderRadius: "4px",
                                    background: "rgba(239, 68, 68, 0.12)",
                                    color: "var(--color-danger, #ef4444)",
                                    fontWeight: "600",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  Already mentioned
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                              @{f.username || "user"} • {f.albumsCount || 0} albums • {f.photosCount || 0} photos
                            </div>
                          </div>
                          <ChevronRight size={18} color="var(--text-muted)" />
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* STEP 3: CHOOSE FRIEND'S MEMSPACE */}
            {friendPickerStep === "spaces" && (
              <div style={{ padding: "16px 24px", overflowY: "auto", maxHeight: "360px", display: "flex", flexDirection: "column", gap: "8px" }}>
                {isLoadingSpaces ? (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 12px", gap: "10px", color: "var(--text-muted)" }}>
                    <Loader2 size={20} className="spin" color="var(--accent-primary)" />
                    <span style={{ fontSize: "0.85rem" }}>Loading {selectedFriend?.displayName || selectedFriend?.name}'s memory spaces...</span>
                  </div>
                ) : friendSpaces.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "36px 12px", color: "var(--text-muted)" }}>
                    <Folder size={36} style={{ margin: "0 auto 12px", opacity: 0.35 }} />
                    <div style={{ fontSize: "0.9rem", fontWeight: "500", color: "var(--text-primary)", marginBottom: "4px" }}>
                      No memory spaces found
                    </div>
                    <div style={{ fontSize: "0.8rem" }}>
                      This friend hasn't created accessible memory spaces yet.
                    </div>
                  </div>
                ) : (
                  friendSpaces.map((space) => (
                    <button
                      key={space._id}
                      type="button"
                      onClick={() => handleSelectFriendSpace(space)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "14px",
                        padding: "14px 16px",
                        background: "var(--bg-tertiary)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "12px",
                        textAlign: "left",
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        transition: "all 0.15s ease"
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.background = "var(--bg-card-hover, var(--bg-tertiary))";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-color)";
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                      }}
                    >
                      <div
                        style={{
                          width: "38px",
                          height: "38px",
                          borderRadius: "10px",
                          background: "var(--bg-card)",
                          border: "1px solid var(--border-color)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "1.1rem",
                          flexShrink: 0
                        }}
                      >
                        {space.icon || "📁"}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: "0.92rem", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {space.name}
                        </div>
                        {space.description && (
                          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {space.description}
                          </div>
                        )}
                      </div>
                      <ChevronRight size={18} color="var(--text-muted)" />
                    </button>
                  ))
                )}
              </div>
            )}

            {/* STEP 4: SELECT ONE OR MORE ALBUMS IN FRIEND'S MEMSPACE */}
            {friendPickerStep === "friend_albums" && (
              <>
                <div style={{ padding: "16px 24px", overflowY: "auto", maxHeight: "330px", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {isLoadingFriendAlbums ? (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 12px", gap: "10px", color: "var(--text-muted)" }}>
                      <Loader2 size={20} className="spin" color="var(--accent-primary)" />
                      <span style={{ fontSize: "0.85rem" }}>Loading albums...</span>
                    </div>
                  ) : friendSpaceAlbums.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "36px 12px", color: "var(--text-muted)" }}>
                      <Folder size={36} style={{ margin: "0 auto 12px", opacity: 0.35 }} />
                      <div style={{ fontSize: "0.9rem", fontWeight: "500", color: "var(--text-primary)", marginBottom: "4px" }}>
                        No albums in this memory space
                      </div>
                      <div style={{ fontSize: "0.8rem" }}>
                        There are no accessible memory albums in {selectedFriendSpace?.name}.
                      </div>
                    </div>
                  ) : (
                    friendSpaceAlbums.map((album) => {
                      const albumId = album._id || album.id;
                      const isChecked = selectedFriendAlbumIds.includes(albumId);
                      const count = album.mediaCount || (album.media ? album.media.length : 0);

                      const isAlreadyMentioned = isAlbumAlreadyMentioned(albumId, album.title || "");
                      const isMaxReached = !isChecked && selectedFriendAlbumIds.length >= MAX_ALBUMS_PER_FRIEND;

                      return (
                        <div
                          key={albumId}
                          onClick={() => {
                            if (isAlreadyMentioned) {
                              warning(`'${album.title || "This album"}' has already been mentioned.`);
                              return;
                            }
                            handleToggleFriendAlbum(albumId);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "14px",
                            padding: "12px 16px",
                            background: isAlreadyMentioned
                              ? "var(--bg-tertiary)"
                              : isChecked
                              ? "var(--accent-transparent)"
                              : "var(--bg-tertiary)",
                            border: isChecked
                              ? "1px solid var(--accent-primary)"
                              : isAlreadyMentioned
                              ? "1px dashed var(--border-color)"
                              : "1px solid var(--border-color)",
                            borderRadius: "12px",
                            cursor: isAlreadyMentioned ? "not-allowed" : "pointer",
                            opacity: isAlreadyMentioned ? 0.6 : isMaxReached ? 0.75 : 1,
                            transition: "all 0.15s ease",
                            userSelect: "none"
                          }}
                        >
                          <div
                            style={{
                              width: "22px",
                              height: "22px",
                              borderRadius: "6px",
                              border: isChecked
                                ? "none"
                                : isAlreadyMentioned
                                ? "2px dashed var(--border-color)"
                                : "2px solid var(--border-color)",
                              background: isChecked ? "var(--accent-primary)" : "transparent",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0
                            }}
                          >
                            {isChecked && <Check size={14} color="#fff" strokeWidth={3} />}
                          </div>

                          <div
                            style={{
                              width: "36px",
                              height: "36px",
                              borderRadius: "10px",
                              background: "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0
                            }}
                          >
                            <Folder size={18} color="var(--accent-primary)" />
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <div style={{ fontSize: "0.9rem", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {album.title || "Untitled Album"}
                              </div>
                              {isAlreadyMentioned && (
                                <span
                                  style={{
                                    fontSize: "0.7rem",
                                    padding: "1px 6px",
                                    borderRadius: "4px",
                                    background: "rgba(239, 68, 68, 0.12)",
                                    color: "var(--color-danger, #ef4444)",
                                    fontWeight: "600",
                                    whiteSpace: "nowrap"
                                  }}
                                >
                                  Already mentioned
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                              {count} {count === 1 ? "item" : "items"}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Friend Albums Multi-select Footer */}
                <div
                  style={{
                    padding: "14px 24px",
                    background: "var(--bg-tertiary)",
                    borderTop: "1px solid var(--border-color-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "10px"
                  }}
                >
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", fontWeight: "500" }}>
                    {selectedFriendAlbumIds.length} / {MAX_ALBUMS_PER_FRIEND} albums selected
                    {stagedFriendMentions.length > 0 && (
                      <span style={{ color: "var(--accent-primary)", marginLeft: "6px", fontWeight: "600" }}>
                        ({stagedFriendMentions.length} other friend{stagedFriendMentions.length > 1 ? "s" : ""} staged)
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    {friendSpaceAlbums.length > 1 && (
                      <button
                        type="button"
                        className="text-button"
                        style={{ fontSize: "0.78rem" }}
                        onClick={() => {
                          if (selectedFriendAlbumIds.length > 0) {
                            setSelectedFriendAlbumIds([]);
                          } else {
                            // Only select unmentioned albums, up to a maximum of 3
                            const selectableAlbumIds = friendSpaceAlbums
                              .filter((a) => {
                                const aId = a._id || a.id;
                                const aTitle = a.title || "";
                                return !isAlbumAlreadyMentioned(aId, aTitle);
                              })
                              .map((a) => a._id || a.id)
                              .slice(0, MAX_ALBUMS_PER_FRIEND);

                            if (selectableAlbumIds.length === 0) {
                              warning("All albums in this space are already mentioned.");
                              return;
                            }
                            setSelectedFriendAlbumIds(selectableAlbumIds);
                          }
                        }}
                      >
                        {selectedFriendAlbumIds.length > 0 ? "Deselect All" : `Select (up to ${MAX_ALBUMS_PER_FRIEND})`}
                      </button>
                    )}

                    {/* Button to add another friend (if under max 5 friends) */}
                    {stagedFriendMentions.length + 1 < MAX_MENTIONED_FRIENDS && (
                      <button
                        type="button"
                        className="secondary-button compact"
                        disabled={selectedFriendAlbumIds.length === 0}
                        onClick={handleAddAnotherFriend}
                        style={{ padding: "8px 14px", fontSize: "0.82rem", fontWeight: "600", display: "flex", alignItems: "center", gap: "5px" }}
                        title={`Save this friend and pick another friend (up to ${MAX_MENTIONED_FRIENDS} friends)`}
                      >
                        <Plus size={14} />
                        Mention Another Friend ({stagedFriendMentions.length + 1}/{MAX_MENTIONED_FRIENDS})
                      </button>
                    )}

                    {/* Primary confirm button */}
                    <button
                      type="button"
                      className="primary-button compact"
                      disabled={selectedFriendAlbumIds.length === 0}
                      onClick={handleConfirmFriendAlbumsMention}
                      style={{ padding: "8px 16px", fontSize: "0.85rem", fontWeight: "600" }}
                    >
                      {stagedFriendMentions.length > 0
                        ? `Mention All (${stagedFriendMentions.length + 1} Friends)`
                        : `Mention ${selectedFriendAlbumIds.length} Album${selectedFriendAlbumIds.length > 1 ? "s" : ""}`}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Add Memory Modal (for uploading new albums) ── */}
      <AddMemoryModal
        isOpen={showAddMemoryModal}
        onClose={() => setShowAddMemoryModal(false)}
        onAdd={(newMem) => {
          if (newMem) {
            setUserAlbums((prev) => [newMem, ...prev]);
            setSelectedAlbumForVideo(newMem);
            setInputValue(`Create a video journal for '${newMem.title || "New Album"}'`);
            setShowAddMemoryModal(false);
            setTimeout(() => {
              const el = textareaRef.current;
              if (el) { el.focus(); autoResizeTextarea(); }
            }, 0);
          }
        }}
      />

      {/* ── Video Confirmation Modal ── */}
      {showVideoConfirmation && pendingVideoConfig && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
          <div style={{ background: "var(--bg-card)", borderRadius: "16px", maxWidth: "450px", width: "100%", padding: "24px", boxShadow: "var(--shadow-2xl)" }}>
            <h3 style={{ fontSize: "1.1rem", fontWeight: "600", color: "var(--text-primary)", margin: "0 0 16px 0" }}>
              Create video from {selectedMemories.length || retrievedMemories.length} memories?
            </h3>
            <div style={{ padding: "16px", background: "var(--bg-tertiary)", borderRadius: "12px", marginBottom: "16px" }}>
              <div style={{ fontSize: "0.9rem", color: "var(--text-primary)", marginBottom: "8px" }}><strong>{selectedMemories.length || retrievedMemories.length} memories</strong></div>
              <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "12px" }}>
                Style: <strong>{pendingVideoConfig.style.charAt(0).toUpperCase() + pendingVideoConfig.style.slice(1)}</strong> •{" "}
                Duration: <strong>{pendingVideoConfig.duration}s</strong> •{" "}
                Music: <strong>{pendingVideoConfig.music === "none" ? "None" : pendingVideoConfig.music.charAt(0).toUpperCase() + pendingVideoConfig.music.slice(1)}</strong>
              </div>
              {pendingVideoConfig.includeStory && <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>✓ Auto-generated story enabled</div>}
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button onClick={() => { setShowVideoConfirmation(false); setPendingVideoConfig(null); }} style={{ flex: 1, padding: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "10px", fontSize: "0.9rem", color: "var(--text-secondary)", cursor: "pointer", fontWeight: "500" }}>Back</button>
              <button onClick={handleVideoGenerationConfirmed} style={{ flex: 1, padding: "12px", background: "var(--accent-gradient)", color: "#ffffff", border: "none", borderRadius: "10px", fontSize: "0.9rem", cursor: "pointer", fontWeight: "600" }}>Create Video</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Video Config Panel ── */}
      <VideoConfigPanel
        isOpen={showVideoConfig}
        onClose={() => setShowVideoConfig(false)}
        onConfirm={handleVideoConfigConfirm}
        memories={selectedMemories.length > 0 ? selectedMemories : retrievedMemories}
        albums={userAlbums}
        initialAlbumId={selectedAlbumForVideo?._id || selectedAlbumForVideo?.id || ""}
        isGenerating={isGeneratingVideo}
        currentUserId={currentUserId}
      />

      {previewDocInfo && (
        <DocumentPreviewModal
          documentId={previewDocInfo.id}
          memSpaceId={resolvedActiveMemSpaceId}
          initialChunkIndex={previewDocInfo.chunkIndex}
          initialPage={previewDocInfo.page}
          onClose={() => setPreviewDocInfo(null)}
        />
      )}
    </AppLayout>
  );
}

export default AskMemoryWeaverPage;

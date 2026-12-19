import React, { useEffect, useRef, useState } from "react";
import {
  Paper,
  Group,
  Text,
  Badge,
  ActionIcon,
  Tooltip,
  Select,
  Progress,
  Button,
  Box,
  Loader,
} from "@mantine/core";
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Repeat,
  Volume2,
  Megaphone,
  Eye,
  X,
} from "lucide-react";
import { formatVerseRef } from "./notebookUtils";

// Exact verse counts for all 114 Surahs (sum = 6,236) to compute global ayah IDs locally
const SURAH_LENGTHS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111,
  110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45,
  83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
  78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20,
  56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21,
  11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

// All 114 Surah Names (clean phonetic spelling for clear voice announcement)
const SURAH_NAMES = [
  "Al-Fatihah", "Al-Baqarah", "Ali Imran", "An-Nisa", "Al-Maidah", "Al-Anam",
  "Al-Araf", "Al-Anfal", "At-Tawbah", "Yunus", "Hud", "Yusuf", "Ar-Rad", "Ibrahim",
  "Al-Hijr", "An-Nahl", "Al-Isra", "Al-Kahf", "Maryam", "Taha", "Al-Anbiya", "Al-Hajj",
  "Al-Muminun", "An-Nur", "Al-Furqan", "Ash-Shuara", "An-Naml", "Al-Qasas",
  "Al-Ankabut", "Ar-Rum", "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fatir", "Ya-Sin",
  "As-Saffat", "Sad", "Az-Zumar", "Ghafir", "Fussilat", "Ash-Shura", "Az-Zukhruf",
  "Ad-Dukhan", "Al-Jathiyah", "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf",
  "Adh-Dhariyat", "At-Tur", "An-Najm", "Al-Qamar", "Ar-Rahman", "Al-Waqiah", "Al-Hadid",
  "Al-Mujadila", "Al-Hashr", "Al-Mumtahanah", "As-Saff", "Al-Jumuah", "Al-Munafiqun",
  "At-Taghabun", "At-Talaq", "At-Tahrim", "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Maarij",
  "Nuh", "Al-Jinn", "Al-Muzzammil", "Al-Muddaththir", "Al-Qiyamah", "Al-Insan",
  "Al-Mursalat", "An-Naba", "An-Naziat", "Abasa", "At-Takwir", "Al-Infitar",
  "Al-Mutaffifin", "Al-Inshiqaq", "Al-Buruj", "At-Tariq", "Al-Ala", "Al-Ghashiyah",
  "Al-Fajr", "Al-Balad", "Ash-Shams", "Al-Layl", "Ad-Duhaa", "Ash-Sharh", "At-Tin",
  "Al-Alaq", "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-Adiyat", "Al-Qariah",
  "At-Takathur", "Al-Asr", "Al-Humazah", "Al-Fil", "Quraysh", "Al-Maun", "Al-Kawthar",
  "Al-Kafirun", "An-Nasr", "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

function getSurahName(surahNum, fallbackName = "") {
  const s = Number(surahNum);
  if (s >= 1 && s <= 114) return SURAH_NAMES[s - 1];
  return fallbackName || `Surah ${s}`;
}

export const QURAN_RECITERS = [
  {
    value: "alafasy",
    label: "Mishary Alafasy",
    everyAyahFolder: "Alafasy_128kbps",
    islamicNetId: "ar.alafasy",
  },
  {
    value: "husary",
    label: "Al-Husary (Memorization)",
    everyAyahFolder: "Husary_128kbps",
    islamicNetId: "ar.husary",
  },
  {
    value: "abdulbasit",
    label: "Abdul Basit (Murattal)",
    everyAyahFolder: "Abdul_Basit_Murattal_192kbps",
    islamicNetId: "ar.abdulbasitmurattal",
  },
  {
    value: "minshawi",
    label: "Al-Minshawi",
    everyAyahFolder: "Minshawy_Murattal_128kbps",
    islamicNetId: "ar.minshawi",
  },
  {
    value: "sudais",
    label: "As-Sudais",
    everyAyahFolder: "Abdurrahmaan_As-Sudais_192kbps",
    islamicNetId: "ar.abdurrahmaansudais",
  },
];

function pad3(n) {
  return String(Number(n) || 0).padStart(3, "0");
}

function getGlobalAyahId(surah, ayah) {
  const s = Number(surah);
  const a = Number(ayah);
  if (!s || !a || s < 1 || s > 114) return 1;
  let offset = 0;
  for (let i = 0; i < s - 1; i += 1) {
    offset += SURAH_LENGTHS[i];
  }
  return offset + a;
}

function buildAudioCandidates(surah, ayah, reciterKey) {
  const reciter = QURAN_RECITERS.find((r) => r.value === reciterKey) || QURAN_RECITERS[0];
  const s = Number(surah);
  const a = Number(ayah);
  const globalId = getGlobalAyahId(s, a);
  return [
    `https://everyayah.com/data/${reciter.everyAyahFolder}/${pad3(s)}${pad3(a)}.mp3`,
    `https://cdn.islamic.network/quran/audio/128/${reciter.islamicNetId}/${globalId}.mp3`,
    `https://everyayah.com/data/Alafasy_128kbps/${pad3(s)}${pad3(a)}.mp3`,
  ];
}

/**
 * Continuous Looping Quran Recitation Player for all Ayats in the selected Category -> Lecture.
 * Plays one ayat after another in sequence and automatically loops back to #1 until user stops it.
 */
export function LectureAudioReciterBar({
  playlist, // Array of verse objects { surah_number, ayat_number, english_translation, urdu_translation, ... }
  lectureTitle,
  categoryName,
  isOpen,
  isPlaying,
  currentIndex,
  onIndexChange,
  onPlayingChange,
  onStopAndClose,
  onInspectVerse,
  isDark,
}) {
  const audioRef = useRef(null);
  const preloadRef = useRef(null);
  const candidateIdxRef = useRef(0);
  const playTokenRef = useRef(0);
  const speechFallbackTimerRef = useRef(null);
  const isAnnouncingRef = useRef(false);

  const [reciterKey, setReciterKey] = useState("alafasy");
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [announceRef, setAnnounceRef] = useState(true);
  const [isAnnouncing, setIsAnnouncing] = useState(false);
  const [repeatPerAyat, setRepeatPerAyat] = useState("1");
  const [currentRepeatNum, setCurrentRepeatNum] = useState(1);
  const [loopCount, setLoopCount] = useState(1);
  const [playbackRate, setPlaybackRate] = useState("1");
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioError, setAudioError] = useState("");

  // Keep refs of live settings for audio/speech callbacks without recreating elements
  const stateRef = useRef({
    playlist,
    currentIndex,
    loopEnabled,
    announceRef,
    repeatPerAyat: Number(repeatPerAyat),
    currentRepeatNum,
    isPlaying,
  });
  stateRef.current = {
    playlist,
    currentIndex,
    loopEnabled,
    announceRef,
    repeatPerAyat: Number(repeatPerAyat),
    currentRepeatNum,
    isPlaying,
  };

  const currentVerse = playlist?.[currentIndex] || null;
  const currentSurahName = currentVerse
    ? getSurahName(currentVerse.surah_number, currentVerse.surah_name)
    : "";

  const cancelSpeech = () => {
    if (speechFallbackTimerRef.current) {
      clearTimeout(speechFallbackTimerRef.current);
      speechFallbackTimerRef.current = null;
    }
    try {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore speech synthesis errors
    }
    isAnnouncingRef.current = false;
    setIsAnnouncing(false);
  };

  /**
   * Announces "Chapter X, Surah Name, Verse Y" before starting Arabic recitation.
   * Uses a token guard + 6s safety fallback so mobile/desktop browsers never stall.
   */
  const speakAnnouncementThenPlayAudio = (surah, surahName, ayah, token) => {
    const startArabicAudio = () => {
      if (playTokenRef.current !== token) return;
      if (speechFallbackTimerRef.current) {
        clearTimeout(speechFallbackTimerRef.current);
        speechFallbackTimerRef.current = null;
      }
      isAnnouncingRef.current = false;
      setIsAnnouncing(false);
      if (!stateRef.current.isPlaying || !audioRef.current) return;
      setAudioLoading(true);
      const p = audioRef.current.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => setAudioLoading(false));
      }
    };

    const canSpeak =
      stateRef.current.announceRef &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance === "function";

    if (!canSpeak) {
      startArabicAudio();
      return;
    }

    try {
      cancelSpeech();
      isAnnouncingRef.current = true;
      setIsAnnouncing(true);
      const spokenText = `Chapter ${surah}, Surah ${surahName}, Verse ${ayah}.`;
      const utterance = new window.SpeechSynthesisUtterance(spokenText);
      utterance.lang = "en-US";
      utterance.rate = 0.95;
      utterance.pitch = 1.0;

      // Prefer a natural English voice if available
      const voices = window.speechSynthesis.getVoices?.() || [];
      const preferredVoice =
        voices.find((v) => v.lang?.toLowerCase().startsWith("en") && /natural|google|samantha|aria|guy/i.test(v.name)) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith("en"));
      if (preferredVoice) utterance.voice = preferredVoice;

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        startArabicAudio();
      };

      utterance.onend = done;
      utterance.onerror = done;

      // Safety fallback in case a browser drops the speech onend event
      speechFallbackTimerRef.current = setTimeout(done, 6000);
      window.speechSynthesis.speak(utterance);
    } catch {
      startArabicAudio();
    }
  };

  // Cleanup audio & speech when unmounting or closing
  useEffect(() => {
    if (!isOpen) {
      playTokenRef.current += 1;
      cancelSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      playTokenRef.current += 1;
      cancelSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Load, announce Chapter/Surah/Verse, & play whenever currentIndex, playlist, reciterKey, or isOpen changes
  useEffect(() => {
    if (!isOpen || !currentVerse || !audioRef.current) return;

    const audio = audioRef.current;
    const surah = Number(currentVerse.surah_number);
    const ayah = Number(currentVerse.ayat_number);
    if (!surah || !ayah) return;

    const token = ++playTokenRef.current;
    cancelSpeech();
    audio.pause();

    const candidates = buildAudioCandidates(surah, ayah, reciterKey);
    candidateIdxRef.current = 0;
    setAudioError("");
    setAudioProgress(0);
    setCurrentRepeatNum(1);

    audio.src = candidates[0];
    audio.playbackRate = Number(playbackRate) || 1;
    audio.load();

    // Preload next ayat in queue for seamless transition
    if (playlist.length > 1) {
      const nextIdx = (currentIndex + 1) % playlist.length;
      const nextVerse = playlist[nextIdx];
      if (nextVerse?.surah_number && nextVerse?.ayat_number) {
        const nextUrl = buildAudioCandidates(
          nextVerse.surah_number,
          nextVerse.ayat_number,
          reciterKey
        )[0];
        if (!preloadRef.current) {
          preloadRef.current = new Audio();
          preloadRef.current.preload = "auto";
        }
        preloadRef.current.src = nextUrl;
      }
    }

    if (isPlaying) {
      const surahName = getSurahName(surah, currentVerse.surah_name);
      speakAnnouncementThenPlayAudio(surah, surahName, ayah, token);
    }
  }, [isOpen, currentIndex, playlist, reciterKey]);

  // Sync play/pause state
  useEffect(() => {
    const audio = audioRef.current;
    if (!isOpen || !audio || !currentVerse) return;
    if (isPlaying) {
      // Only resume audio directly if not currently mid-announcement
      if (!isAnnouncingRef.current && audio.paused) {
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {});
        }
      }
    } else {
      playTokenRef.current += 1;
      cancelSpeech();
      audio.pause();
    }
  }, [isPlaying, isOpen]);

  // Sync speed changes live without restarting verse
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number(playbackRate) || 1;
    }
  }, [playbackRate]);

  const handleEnded = () => {
    const {
      playlist: list,
      currentIndex: idx,
      loopEnabled: shouldLoop,
      repeatPerAyat: maxRep,
      currentRepeatNum: curRep,
    } = stateRef.current;

    if (!list || list.length === 0) return;

    // 1. Repeat current ayat if memorization repeat > 1x
    if (curRep < maxRep && audioRef.current) {
      setCurrentRepeatNum(curRep + 1);
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }

    // 2. Advance to next ayat in lecture
    if (idx + 1 < list.length) {
      onIndexChange(idx + 1);
      return;
    }

    // 3. Reached end of lecture -> loop back to Ayat #1 continuously!
    if (shouldLoop) {
      setLoopCount((c) => c + 1);
      if (idx === 0 && audioRef.current) {
        // Single-ayat lecture loop — re-announce Chapter/Surah/Verse before repeating loop
        setCurrentRepeatNum(1);
        audioRef.current.currentTime = 0;
        const v = list[0];
        const token = ++playTokenRef.current;
        speakAnnouncementThenPlayAudio(
          Number(v.surah_number),
          getSurahName(v.surah_number, v.surah_name),
          Number(v.ayat_number),
          token
        );
      } else {
        onIndexChange(0);
      }
    } else {
      onPlayingChange(false);
    }
  };

  const handleAudioError = () => {
    if (!currentVerse || !audioRef.current) return;
    const candidates = buildAudioCandidates(
      currentVerse.surah_number,
      currentVerse.ayat_number,
      reciterKey
    );
    const nextCand = candidateIdxRef.current + 1;
    if (nextCand < candidates.length) {
      candidateIdxRef.current = nextCand;
      audioRef.current.src = candidates[nextCand];
      audioRef.current.playbackRate = Number(playbackRate) || 1;
      audioRef.current.load();
      if (stateRef.current.isPlaying) {
        audioRef.current.play().catch(() => {});
      }
      return;
    }

    // If all CDNs failed for this specific verse, show note & skip to next verse after short pause
    setAudioLoading(false);
    setAudioError(`Could not load audio for ${formatVerseRef(currentVerse.surah_number, currentVerse.ayat_number)} — advancing...`);
    setTimeout(() => {
      if (stateRef.current.isPlaying && stateRef.current.playlist.length > 1) {
        onIndexChange((stateRef.current.currentIndex + 1) % stateRef.current.playlist.length);
      }
    }, 1500);
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || isNaN(audio.duration)) return;
    setAudioProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
  };

  const handlePrev = () => {
    if (!playlist?.length) return;
    const prev = (currentIndex - 1 + playlist.length) % playlist.length;
    onIndexChange(prev);
    onPlayingChange(true);
  };

  const handleNext = () => {
    if (!playlist?.length) return;
    const next = (currentIndex + 1) % playlist.length;
    if (next === 0) setLoopCount((c) => c + 1);
    onIndexChange(next);
    onPlayingChange(true);
  };

  if (!isOpen || !playlist?.length || !currentVerse) {
    return null;
  }

  const verseRef = formatVerseRef(currentVerse.surah_number, currentVerse.ayat_number);
  const previewText =
    currentVerse.english_translation ||
    currentVerse.urdu_translation ||
    `Surah ${currentVerse.surah_number}, Ayat ${currentVerse.ayat_number}`;

  return (
    <Paper
      p="sm"
      px="md"
      radius="lg"
      mb="md"
      withBorder
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        background: isDark
          ? "linear-gradient(135deg, #064e3b 0%, #111827 65%)"
          : "linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 55%, #ffffff 100%)",
        borderColor: isPlaying ? "#10b981" : isDark ? "#374151" : "#99f6e4",
        borderWidth: 1.5,
        boxShadow: isPlaying
          ? "0 8px 24px rgba(16, 185, 129, 0.22)"
          : "0 4px 14px rgba(0, 0, 0, 0.06)",
      }}
    >
      {/* Hidden native HTML5 Audio element */}
      <audio
        ref={audioRef}
        preload="auto"
        onCanPlay={() => setAudioLoading(false)}
        onWaiting={() => setAudioLoading(true)}
        onPlaying={() => {
          setAudioLoading(false);
          setAudioError("");
        }}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleAudioError}
      />

      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        {/* Left: Play / Pause / Prev / Next / Stop + Current Ayat Info */}
        <Group gap="xs" align="center" wrap="nowrap" style={{ flex: 1, minWidth: 260 }}>
          <ActionIcon
            variant="subtle"
            color="teal"
            radius="xl"
            size="md"
            onClick={handlePrev}
            title="Previous Ayat"
          >
            <SkipBack size={16} />
          </ActionIcon>

          <ActionIcon
            variant="filled"
            color="teal"
            radius="xl"
            size="lg"
            onClick={() => onPlayingChange(!isPlaying)}
            title={isPlaying ? "Pause Recitation" : "Resume Recitation"}
            style={{ boxShadow: "0 4px 12px rgba(13, 148, 136, 0.35)" }}
          >
            {audioLoading ? (
              <Loader size={16} color="white" />
            ) : isPlaying ? (
              <Pause size={17} fill="currentColor" />
            ) : (
              <Play size={17} fill="currentColor" />
            )}
          </ActionIcon>

          <ActionIcon
            variant="subtle"
            color="teal"
            radius="xl"
            size="md"
            onClick={handleNext}
            title="Next Ayat"
          >
            <SkipForward size={16} />
          </ActionIcon>

          <Tooltip label="Stop Recitation & Close Player" withArrow>
            <ActionIcon
              variant="light"
              color="red"
              radius="xl"
              size="md"
              onClick={onStopAndClose}
              title="Stop Recitation"
            >
              <Square size={13} fill="currentColor" />
            </ActionIcon>
          </Tooltip>

          <Box style={{ minWidth: 0, flex: 1, marginLeft: 4 }}>
            <Group gap={6} wrap="wrap" align="center">
              <Badge
                color="teal"
                variant="filled"
                size="sm"
                leftSection={<Volume2 size={11} />}
                style={{ fontFamily: "monospace", fontWeight: 800 }}
              >
                {verseRef} • {currentSurahName}
              </Badge>
              {isAnnouncing && (
                <Badge color="grape" variant="filled" size="xs">
                  🗣️ Announcing Ch. {currentVerse.surah_number} ({currentSurahName}), Verse {currentVerse.ayat_number}...
                </Badge>
              )}
              <Badge color="indigo" variant="light" size="xs">
                Ayat {currentIndex + 1} / {playlist.length}
              </Badge>
              {Number(repeatPerAyat) > 1 && (
                <Badge color="orange" variant="light" size="xs">
                  Repeat {currentRepeatNum}/{repeatPerAyat}
                </Badge>
              )}
              {loopEnabled && (
                <Badge color="teal" variant="outline" size="xs">
                  Loop #{loopCount}
                </Badge>
              )}
              <Text size="11px" fw={700} c={isDark ? "teal.2" : "teal.9"} lineClamp={1}>
                {categoryName ? `${categoryName} › ` : ""}
                {lectureTitle}
              </Text>
            </Group>

            <Text
              size="xs"
              c={audioError ? "red.6" : isDark ? "gray.3" : "dark.6"}
              lineClamp={1}
              mt={3}
            >
              {audioError || previewText}
            </Text>
          </Box>
        </Group>

        {/* Right: Memorization Controls (Announce, Loop, Repeat/Ayat, Reciter, Speed, Inspect) */}
        <Group gap={6} align="center" wrap="wrap">
          <Tooltip
            label={
              announceRef
                ? "Voice Announcement ON: Speaks Chapter #, Surah Name & Verse # before each ayat"
                : "Voice Announcement OFF (Click to announce Chapter, Surah Name & Verse)"
            }
            withArrow
          >
            <ActionIcon
              variant={announceRef ? "filled" : "light"}
              color="grape"
              radius="md"
              size="md"
              onClick={() => setAnnounceRef((v) => !v)}
              aria-label="Toggle chapter and verse voice announcement"
            >
              <Megaphone size={15} />
            </ActionIcon>
          </Tooltip>

          <Tooltip label={loopEnabled ? "Loop Lecture ON (plays continuously)" : "Loop Lecture OFF"} withArrow>
            <ActionIcon
              variant={loopEnabled ? "filled" : "light"}
              color="teal"
              radius="md"
              size="md"
              onClick={() => setLoopEnabled((v) => !v)}
            >
              <Repeat size={15} />
            </ActionIcon>
          </Tooltip>

          <Select
            size="xs"
            w={92}
            radius="md"
            value={repeatPerAyat}
            onChange={(v) => v && setRepeatPerAyat(v)}
            data={[
              { value: "1", label: "1× / Ayat" },
              { value: "2", label: "2× / Ayat" },
              { value: "3", label: "3× / Ayat" },
              { value: "5", label: "5× / Ayat" },
            ]}
            aria-label="Repeat each ayat"
            title="Repeat each ayat multiple times for memorization"
          />

          <Select
            size="xs"
            w={155}
            radius="md"
            value={reciterKey}
            onChange={(v) => v && setReciterKey(v)}
            data={QURAN_RECITERS.map((r) => ({ value: r.value, label: r.label }))}
            aria-label="Choose Reciter"
          />

          <Select
            size="xs"
            w={72}
            radius="md"
            value={playbackRate}
            onChange={(v) => v && setPlaybackRate(v)}
            data={[
              { value: "0.75", label: "0.75×" },
              { value: "1", label: "1.0×" },
              { value: "1.25", label: "1.25×" },
            ]}
            aria-label="Recitation Speed"
          />

          {onInspectVerse && (
            <Button
              size="compact-xs"
              variant="light"
              color="teal"
              radius="md"
              leftSection={<Eye size={12} />}
              onClick={() => onInspectVerse(currentVerse)}
            >
              View Ayat
            </Button>
          )}

          <ActionIcon
            variant="subtle"
            color="gray"
            radius="xl"
            size="sm"
            onClick={onStopAndClose}
            title="Close Audio Player"
          >
            <X size={15} />
          </ActionIcon>
        </Group>
      </Group>

      {/* Smooth Live Ayat Progress Bar */}
      <Progress
        value={audioProgress}
        size={4}
        radius="xl"
        color="teal"
        mt={8}
        animated={isPlaying}
      />
    </Paper>
  );
}

export default LectureAudioReciterBar;

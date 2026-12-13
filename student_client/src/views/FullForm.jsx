import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Home,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import jsQR from 'jsqr';
import InlinePhotoCropper from '../components/InlinePhotoCropper';
import {
  CLASS_LIST_BN,
  generateStudentId,
  getAllowedClassesForAction,
  isSeniorClass,
  legacyToFormState,
  mapServerFieldErrors,
  toUiClass
} from '../models/studentModel';
import { extractApiErrorMessage } from '../services/axiosClient';
import { fetchDistricts, fetchDivisions, fetchUnions, fetchUpazilas } from '../services/bdAddressApi';
import { studentApi } from '../services/studentApiService';
import { Input } from './UIComponents';

// ==============================================
// CONSTANTS & STORAGE KEYS
// ==============================================
const DRAFT_STORAGE_KEY = 'ardm_admission_draft_v2';

const RX = {
  BN_NAME: /^[\u0980-\u09FF][\u0980-\u09FF\s.'-]{1,59}$/,
  EN_NAME: /^[A-Za-z][A-Za-z\s.'-]{2,59}$/,
  MOBILE: /^01[3-9]\d{8}$/,
  BRN: /^\d{17}$/,
  NID: /^(\d{10}|\d{13}|\d{17})$/,
  POST_CODE: /^\d{4}$/,
  STUDENT_CODE: /^\d{10}$/,
  BN_PLACE: /^[\u0980-\u09FF\s.'-]{2,80}$/,
  EN_PLACE: /^[A-Za-z\s.'-]{2,80}$/,
  BN_HOUSE: /^[\u0980-\u09FF0-9\s.,'-]{2,80}$/,
  EN_HOUSE: /^[A-Za-z0-9\s.,'-]{2,80}$/,
  POST_OFFICE: /^[A-Za-z][A-Za-z\s.'-]{1,59}$/,
  WARD: /^\d{1,2}$/
};

const HOUSE_SUGGESTIONS = [
  { bn: 'আব্দুস ছমদ মেম্বার বাড়ি', en: 'Abdus Samad Member Bari' },
  { bn: 'ইন্নাল আমিন তালুকদার বাড়ি', en: 'Innal Amin Talukder Bari' },
  { bn: 'হায়দার আলী সিকদার বাড়ি', en: 'Haider Ali Sikder Bari' },
  { bn: 'আলম ডাক্তারের বাড়ি', en: 'Alam Doctor Bari' },
  { bn: 'হাজী বাড়ি', en: 'Haji Bari' },
  { bn: 'হাজী অছি আহমদের বাড়ি', en: 'Haji Ochi Ahmed Bari' },
  { bn: 'জমির আলী তালুকদার বাড়ি', en: 'Jamir Ali Talukder Bari' },
  { bn: 'মাতব্বর বাড়ি', en: 'Matabbor Bari' },
  { bn: 'মসজিদ টিলা', en: 'Masjid Tila' },
  { bn: 'হাজী বদিউর রহমানের বাড়ি', en: 'Haji Badiur Rahman Bari' },
  { bn: 'বেতাগী বিল', en: 'Betagi Bil' },
  { bn: 'শেফায়েত উল্লাহ পাড়া', en: 'Shefayet Ullah Para' },
  { bn: 'বদুনি বাপের বাড়ি', en: 'Boduni Baper Bari' },
  { bn: 'হাশেমিয়া মঞ্জিল', en: 'Hashemia Manjil' },
  { bn: 'বাচ্চুর বাপের বাড়ি', en: 'Bacchur Baper Bari' },
  { bn: 'কবির আহমদ চেয়ারম্যানের বাড়ি', en: 'Kabir Ahmed Chairman Bari' },
  { bn: 'নবী মাস্টারের বাড়ি', en: 'Nabi Master Bari' }
];

const MEDICAL_OPTIONS = [
  'অ্যালার্জি',
  'অ্যাজমা / শ্বাসকষ্ট',
  'চোখের সমস্যা / চশমা',
  'কানের সমস্যা',
  'মাইগ্রেন / মাথাব্যথা',
  'গ্যাস্ট্রিক',
  'ত্বকের সমস্যা',
  'রক্তস্বল্পতা',
  'হৃদরোগ',
  'ডায়াবেটিস',
  'মৃগীরোগ',
  'শারীরিক প্রতিবন্ধকতা'
];

const FATHER_OCCUPATIONS = [
  // বাংলাদেশে সর্বাধিক প্রচলিত পেশাগুলো সবার আগে
  'প্রবাসী',
  'ব্যবসায়ী',
  'কৃষক',
  'বেসরকারি চাকরিজীবী',
  'সরকারি চাকরিজীবী',
  'দিনমজুর',
  'ড্রাইভার / গাড়িচালক',
  'ক্ষুদ্র ব্যবসায়ী / দোকানদার',
  'শিক্ষক',
  'মাদ্রাসা শিক্ষক',
  'ইমাম',
  'খতিব',
  'মুয়াজ্জিন',
  'হাফেজ / ক্বারী',
  'রাজমিস্ত্রি',
  'কাঠমিস্ত্রি',
  'ইলেকট্রিশিয়ান',
  'গার্মেন্টস কর্মী',
  'সিএনজি / অটোরিকশা চালক',
  'রিকশা / ভ্যান চালক',
  'দর্জি / টেইলার্স',
  'মুদি ব্যবসায়ী',
  'কাঁচামাল / সবজি ব্যবসায়ী',
  'মৎস্যজীবী / জেলে',
  'মৎস্য ও পোল্ট্রি খামারি',
  'গবাদিপশু খামারি',
  'ফার্মেসি ব্যবসায়ী',
  'ঠিকাদার',
  'ব্যাংকার',
  'এনজিও কর্মী',
  'নিরাপত্তা প্রহরী',
  'অফিস সহায়ক',
  'ডাক্তার',
  'পল্লী চিকিৎসক',
  'হোমিও চিকিৎসক',
  'নার্স / স্বাস্থ্যকর্মী',
  'প্যাথলজিস্ট / টেকনোলজিস্ট',
  'রংমিস্ত্রি',
  'প্লাম্বার / স্যানিটারি মিস্ত্রি',
  'মেকানিক / টেকনিশিয়ান',
  'ওয়েল্ডার / গ্রিল মিস্ত্রি',
  'সেলুন / নাপিত',
  'কামার / স্বর্ণকার',
  'বাস / ট্রাক ড্রাইভার',
  'হেলপার / পরিবহন শ্রমিক',
  'প্রকৌশলী / ইঞ্জিনিয়ার',
  'আইনজীবী',
  'সাংবাদিক',
  'পুলিশ / আইনশৃঙ্খলা বাহিনী',
  'সেনাবাহিনী / বিজিবি / আনসার',
  'ফ্রিল্যান্সার / আইটি পেশাজীবী',
  'জনপ্রতিনিধি',
  'কলেজ / বিশ্ববিদ্যালয় শিক্ষক',
  'কাজী / নিকাহ রেজিস্ট্রার',
  'প্রবাসী - মধ্যপ্রাচ্য',
  'প্রবাসী - ইউরোপ/আমেরিকা',
  'প্রবাসী - মালয়েশিয়া/সিঙ্গাপুর',
  'অবসরপ্রাপ্ত',
  'বেকার / কর্মহীন',
  'অসুস্থ / অক্ষম',
  'মৃত',
  'অন্যান্য'
];

const MOTHER_OCCUPATIONS = [
  // বাংলাদেশে সর্বাধিক প্রচলিত পেশাগুলো সবার আগে
  'গৃহিণী',
  'শিক্ষিকা',
  'মাদ্রাসা শিক্ষিকা',
  'সরকারি চাকরিজীবী',
  'বেসরকারি চাকরিজীবী',
  'দর্জি / সেলাই কর্মী',
  'গার্মেন্টস কর্মী',
  'গৃহশিক্ষিকা',
  'কুরআন শিক্ষিকা / আলেমা',
  'নার্স',
  'স্বাস্থ্যকর্মী / ধাত্রী',
  'ডাক্তার',
  'ব্যাংকার',
  'এনজিও কর্মী',
  'ক্ষুদ্র উদ্যোক্তা / ব্যবসায়ী',
  'হস্তশিল্প / কুটির শিল্প',
  'কলেজ / বিশ্ববিদ্যালয় শিক্ষিকা',
  'আয়া / অফিস সহায়িকা',
  'ফ্রিল্যান্সার',
  'প্রবাসী',
  'পোল্ট্রি / গবাদিপশু পালনকারী',
  'অবসরপ্রাপ্ত',
  'অসুস্থ / অক্ষম',
  'মৃত',
  'অন্যান্য'
];

const FAKE_NUM_PATTERNS = [
  /^(\d)\1+$/,
  /^01[3-9](\d)\1{7}$/,
  /012345678|123456789|987654321|876543210/
];
const REPEATED_CHAR = /(.)\1{3,}/u;
const isFakeNumber = (v) => FAKE_NUM_PATTERNS.some((r) => r.test(String(v)));
const collapse = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const toTitleCase = (v) =>
  collapse(v)
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const addrKey = (prefix, field) => (prefix ? `${prefix}${cap(field)}` : field);

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getDefaultAcademicSession = () => {
  const now = new Date();
  return String(now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear());
};

const EMPTY_GEO = { divisions: [], districts: [], upazilas: [], unions: [] };
const EMPTY_GEO_SEL = { division: '', district: '', upazila: '', union: '' };

const STEPS_META = [
  { id: 1, title: 'একাডেমিক তথ্য', sub: 'Academic Info', icon: BookOpen },
  { id: 2, title: 'ব্যক্তিগত তথ্য', sub: 'Personal Info', icon: User },
  { id: 3, title: 'অভিভাবক ও যোগাযোগ', sub: 'Parents & Contact', icon: Users },
  { id: 4, title: 'ঠিকানা', sub: 'Address', icon: MapPin },
  { id: 5, title: 'ফি ও ভাই-বোন', sub: 'Fee & Sibling', icon: CreditCard },
  { id: 6, title: 'ছবি ও চূড়ান্ত যাচাই', sub: 'Photo & Review', icon: Camera }
];

const TOTAL_STEPS = STEPS_META.length;

let qrScanAudioContext = null;

const unlockQrScanAudio = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!qrScanAudioContext || qrScanAudioContext.state === 'closed') {
      qrScanAudioContext = new AudioContextClass();
    }
    if (qrScanAudioContext.state === 'suspended') {
      qrScanAudioContext.resume().catch(() => {});
    }
  } catch {}
};

const playQrScanSuccessSound = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!qrScanAudioContext || qrScanAudioContext.state === 'closed') {
      qrScanAudioContext = new AudioContextClass();
    }
    const audioContext = qrScanAudioContext;
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }

    const now = audioContext.currentTime;
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.01);
    gain.gain.setValueAtTime(1, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    gain.connect(audioContext.destination);

    const oscillator = audioContext.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(1000, now);
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + 0.3);
  } catch {}
};

// ==============================================
// LIVE QR CODE SCANNER MODAL (Zero-Dependency Safe)
// ==============================================
const QrScannerModal = ({ isOpen, onClose, onDetected }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [camError, setCamError] = useState('');
  const [supported, setSupported] = useState(true);
  const [manualText, setManualText] = useState('');

  const extractStudentCode = (raw) => {
    const str = String(raw || '').trim();
    const match = str.match(/\b(\d{10})\b/) || str.match(/(\d{10})/);
    return match ? match[1] : null;
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    setCamError('');
    setManualText('');

    const hasNativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    setSupported(true);

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCamError('এই ব্রাউজারে ক্যামেরা অ্যাক্সেস সমর্থিত নয়। নিচে আইডি বা লিংক পেস্ট করুন।');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (hasNativeDetector) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const scanLoop = async () => {
            if (!active || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const barcodes = await detector.detect(videoRef.current);
                if (barcodes && barcodes.length > 0) {
                  const code = extractStudentCode(barcodes[0].rawValue);
                  if (code) {
                    active = false;
                    playQrScanSuccessSound();
                    onDetected(code);
                    return;
                  }
                }
              }
            } catch {}
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        } else {
          const detectorCanvas = document.createElement('canvas');
          const detectorContext = detectorCanvas.getContext('2d', { willReadFrequently: true });
          let lastScanAt = 0;

          const scanLoop = () => {
            if (!active || !videoRef.current) return;
            const now = performance.now();
            if (now - lastScanAt >= 100) {
              lastScanAt = now;
              try {
                if (videoRef.current.readyState >= 2 && detectorContext) {
                  const sourceWidth = videoRef.current.videoWidth;
                  const sourceHeight = videoRef.current.videoHeight;
                  if (sourceWidth && sourceHeight) {
                    const maxDimension = 960;
                    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
                    detectorCanvas.width = Math.round(sourceWidth * scale);
                    detectorCanvas.height = Math.round(sourceHeight * scale);
                    detectorContext.drawImage(
                      videoRef.current,
                      0,
                      0,
                      detectorCanvas.width,
                      detectorCanvas.height
                    );
                    const imageData = detectorContext.getImageData(
                      0,
                      0,
                      detectorCanvas.width,
                      detectorCanvas.height
                    );
                    const decoded = jsQR(
                      imageData.data,
                      imageData.width,
                      imageData.height,
                      { inversionAttempts: 'attemptBoth' }
                    );
                    if (decoded?.data) {
                      const code = extractStudentCode(decoded.data);
                      if (code) {
                        active = false;
                        playQrScanSuccessSound();
                        onDetected(code);
                        return;
                      }
                    }
                  }
                }
              } catch {}
            }
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      } catch {
        setCamError('ক্যামেরা চালু করা যায়নি। পারমিশন চেক করুন অথবা নিচে আইডি কার্ডের লিংক/আইডি দিন।');
      }
    };

    startCamera();

    return () => {
      active = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, onDetected]);

  if (!isOpen) return null;

  const handleManualExtract = () => {
    const code = extractStudentCode(manualText);
    if (!code) {
      setCamError('সঠিক ১০-ডিজিটের স্টুডেন্ট আইডি বা QR লিংক পাওয়া যায়নি।');
      return;
    }
    onDetected(code);
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-[28px] w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200">
        <div className="bg-[#060D1F] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4A843]/20 text-[#D4A843] flex items-center justify-center">
              <QrCode size={18} />
            </div>
            <div>
              <h4 className="text-sm font-black leading-tight">আইডি কার্ড QR স্ক্যানার</h4>
              <p className="text-[10px] text-slate-400 font-bold">পুরনো আইডি কার্ডের QR কোড ক্যামেরায় ধরুন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-800 flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-8 border-2 border-[#D4A843] rounded-2xl pointer-events-none shadow-[0_0_0_9999px_rgba(6,13,31,0.45)]">
              <span className="absolute -top-1 -left-1 w-4 h-4 border-t-4 border-l-4 border-emerald-400 rounded-tl-md" />
              <span className="absolute -top-1 -right-1 w-4 h-4 border-t-4 border-r-4 border-emerald-400 rounded-tr-md" />
              <span className="absolute -bottom-1 -left-1 w-4 h-4 border-b-4 border-l-4 border-emerald-400 rounded-bl-md" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 border-b-4 border-r-4 border-emerald-400 rounded-br-md" />
            </div>
            {!supported && !camError && (
              <div className="absolute bottom-3 inset-x-3 bg-amber-500/95 text-white text-[11px] font-bold p-2.5 rounded-xl text-center">
                এই ব্রাউজারে অটো-QR ডিটেক্টর নেই—নিচে আইডি বা স্ক্যান করা লিংক পেস্ট করুন
              </div>
            )}
          </div>

          {camError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold flex items-start gap-2">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{camError}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
              অথবা স্ক্যান করা QR লিংক / ১০-ডিজিট আইডি দিন
            </label>
            <div className="flex items-stretch gap-2 w-full">
              <input
                type="text"
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="যেমন: 2027090101 বা URL"
                className="min-w-0 flex-1 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold outline-none focus:border-[#060D1F]"
              />
              <button
                type="button"
                onClick={handleManualExtract}
                className="px-3.5 py-2.5 rounded-xl bg-[#060D1F] text-[#D4A843] text-xs font-black shrink-0"
              >
                যাচাই করুন
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==============================================
// CASCADING GEO SELECT BOX
// ==============================================
const GeoSelectBox = ({
  stepNum,
  label,
  name,
  value,
  onChange,
  options,
  disabled,
  loading,
  error,
  fallbackText,
  placeholder = 'নির্বাচন করুন...'
}) => {
  const isFilled = Boolean(value || fallbackText);
  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between mb-1.5 ml-1">
        <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          <span
            className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center transition-colors ${
              isFilled ? 'bg-emerald-500 text-white' : disabled ? 'bg-slate-200 text-slate-400' : 'bg-[#060D1F] text-[#D4A843]'
            }`}
          >
            {isFilled ? <Check size={10} strokeWidth={3} /> : stepNum}
          </span>
          {label}
        </label>
        <div className="flex items-center gap-1">
          {loading && <Loader2 size={12} className="animate-spin text-emerald-600" />}
          {disabled && !loading && <Lock size={11} className="text-slate-300" />}
        </div>
      </div>

      <select
        name={name}
        disabled={disabled || loading}
        className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold outline-none transition-all border ${
          error
            ? 'bg-red-50/60 border-red-400 text-red-900 focus:ring-2 focus:ring-red-200'
            : disabled
            ? 'bg-slate-100/80 border-slate-200/70 text-slate-400 cursor-not-allowed'
            : isFilled
            ? 'bg-white border-emerald-300 text-slate-800 shadow-sm focus:ring-2 focus:ring-emerald-200'
            : 'bg-white border-slate-200 text-slate-700 focus:border-[#060D1F] focus:ring-2 focus:ring-slate-900/10'
        }`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">
          {loading
            ? 'লোড হচ্ছে...'
            : disabled
            ? 'আগের ধাপ নির্বাচন করুন'
            : fallbackText && !value
            ? `${fallbackText} (পরিবর্তন করতে বাছাই করুন)`
            : placeholder}
        </option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nameBn} — {o.nameEn}
          </option>
        ))}
      </select>

      {error && (
        <p className="text-red-500 text-[11px] font-bold mt-1 ml-1 flex items-center gap-1">
          <AlertCircle size={12} /> {error}
        </p>
      )}
    </div>
  );
};

// ==============================================
// PROGRESSIVE LOCKED INPUT
// ==============================================
const LockedField = ({ stepNum, label, name, value, onChange, onBlur, disabled, error, placeholder, inputMode, maxLength }) => {
  const isFilled = Boolean(collapse(value)) && !error;
  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between mb-1.5 ml-1">
        <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          {stepNum && (
            <span
              className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center transition-colors ${
                isFilled ? 'bg-emerald-500 text-white' : disabled ? 'bg-slate-200 text-slate-400' : 'bg-[#060D1F] text-[#D4A843]'
              }`}
            >
              {isFilled ? <Check size={10} strokeWidth={3} /> : stepNum}
            </span>
          )}
          {label}
        </label>
        {disabled && <Lock size={11} className="text-slate-300" />}
      </div>
      <input
        name={name}
        type="text"
        inputMode={inputMode}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={disabled ? 'আগের ধাপ পূরণ করুন' : placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold outline-none transition-all border ${
          error
            ? 'bg-red-50/60 border-red-400 text-red-900 focus:ring-2 focus:ring-red-200'
            : disabled
            ? 'bg-slate-100/80 border-slate-200/70 text-slate-400 cursor-not-allowed placeholder:text-slate-300'
            : isFilled
            ? 'bg-white border-emerald-300 text-slate-800 shadow-sm focus:ring-2 focus:ring-emerald-200'
            : 'bg-white border-slate-200 text-slate-800 focus:border-[#060D1F] focus:ring-2 focus:ring-slate-900/10 placeholder:text-slate-300'
        }`}
      />
      {error && (
        <p className="text-red-500 text-[11px] font-bold mt-1 ml-1 flex items-center gap-1">
          <AlertCircle size={12} /> {error}
        </p>
      )}
    </div>
  );
};

// ==============================================
// HOUSE NAME AUTOCOMPLETE INPUT (BN -> AUTO EN)
// ==============================================
const HouseAutocompleteField = ({
  stepNum,
  label,
  name,
  value,
  disabled,
  error,
  placeholder,
  onChange,
  onSelectSuggestion,
  onBlur
}) => {
  const [open, setOpen] = useState(false);
  const isFilled = Boolean(collapse(value)) && !error;
  const query = collapse(value).toLowerCase();

  const matches = HOUSE_SUGGESTIONS.filter((h) => {
    if (!query) return true;
    return h.bn.toLowerCase().includes(query) || h.en.toLowerCase().includes(query);
  });

  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between mb-1.5 ml-1">
        <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
          {stepNum && (
            <span
              className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center transition-colors ${
                isFilled ? 'bg-emerald-500 text-white' : disabled ? 'bg-slate-200 text-slate-400' : 'bg-[#060D1F] text-[#D4A843]'
              }`}
            >
              {isFilled ? <Check size={10} strokeWidth={3} /> : stepNum}
            </span>
          )}
          {label}
        </label>
        {disabled && <Lock size={11} className="text-slate-300" />}
      </div>

      <input
        name={name}
        type="text"
        autoComplete="off"
        disabled={disabled}
        placeholder={disabled ? 'আগের ধাপ পূরণ করুন' : placeholder}
        value={value}
        onFocus={() => !disabled && setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onBlur={() => {
          setTimeout(() => setOpen(false), 160);
          onBlur?.();
        }}
        className={`w-full px-4 py-3.5 rounded-2xl text-sm font-bold outline-none transition-all border ${
          error
            ? 'bg-red-50/60 border-red-400 text-red-900 focus:ring-2 focus:ring-red-200'
            : disabled
            ? 'bg-slate-100/80 border-slate-200/70 text-slate-400 cursor-not-allowed placeholder:text-slate-300'
            : isFilled
            ? 'bg-white border-emerald-300 text-slate-800 shadow-sm focus:ring-2 focus:ring-emerald-200'
            : 'bg-white border-slate-200 text-slate-800 focus:border-[#060D1F] focus:ring-2 focus:ring-slate-900/10 placeholder:text-slate-300'
        }`}
      />

      {open && !disabled && matches.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 max-h-56 overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-xl z-40 divide-y divide-slate-100">
          {matches.map((item) => (
            <button
              key={item.bn}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectSuggestion(item);
                setOpen(false);
              }}
              className="w-full px-4 py-2.5 text-left hover:bg-emerald-50 transition-colors flex flex-col"
            >
              <span className="text-xs font-black text-slate-800">{item.bn}</span>
              <span className="text-[10px] font-semibold text-slate-400">{item.en}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="text-red-500 text-[11px] font-bold mt-1 ml-1 flex items-center gap-1">
          <AlertCircle size={12} /> {error}
        </p>
      )}
    </div>
  );
};

// ==============================================
// PROGRESSIVE ADDRESS SECTION (Single-Column)
// ==============================================
const AddressCascadeBlock = ({
  title,
  subtitle,
  prefix = '',
  form,
  errors,
  geo,
  geoSel,
  geoLoading,
  geoError,
  onPickGeo,
  onFieldChange,
  onFieldBlur,
  onSelectHouseSuggestion,
  accent = 'emerald'
}) => {
  const k = (f) => addrKey(prefix, f);

  const hasDivision = Boolean(geoSel.division || (form[k('divisionBn')] && form[k('divisionEn')]));
  const hasDistrict = hasDivision && Boolean(geoSel.district || (form[k('districtBn')] && form[k('districtEn')]));
  const hasUpazila = hasDistrict && Boolean(geoSel.upazila || (form[k('upazilaBn')] && form[k('upazilaEn')]));
  const hasUnion = hasUpazila && Boolean(geoSel.union || (form[k('unionBn')] && form[k('unionEn')]));

  const hasVillage =
    hasUnion &&
    Boolean(collapse(form[k('villageBn')]) && collapse(form[k('villageEn')])) &&
    !errors[k('villageBn')] &&
    !errors[k('villageEn')];

  const hasPost =
    hasVillage &&
    Boolean(collapse(form[k('postOffice')]) && collapse(form[k('postCode')])) &&
    !errors[k('postOffice')] &&
    !errors[k('postCode')];

  const hasWard = hasPost && Boolean(collapse(form[k('wardNo')])) && !errors[k('wardNo')];

  const boxStyle =
    accent === 'indigo'
      ? 'bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 border-indigo-100'
      : 'bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 border-emerald-100';

  const badgeStyle = accent === 'indigo' ? 'bg-indigo-600 text-white' : 'bg-[#060D1F] text-[#D4A843]';

  return (
    <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm space-y-3.5 ${boxStyle}`}>
      <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/70">
        <div className="flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shadow-sm ${badgeStyle}`}>
            <Home size={17} />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-800 leading-tight">{title}</h4>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{subtitle}</p>
          </div>
        </div>
        <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-500">
          ধাপে ধাপে
        </span>
      </div>

      {geoError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" /> {geoError}
        </div>
      )}

      <GeoSelectBox
        stepNum={1}
        label="বিভাগ (Division)"
        name={k('divisionBn')}
        value={geoSel.division}
        loading={geoLoading === 'division'}
        options={geo.divisions}
        fallbackText={form[k('divisionBn')] ? `${form[k('divisionBn')]} — ${form[k('divisionEn')]}` : ''}
        error={errors[k('divisionBn')] || errors[k('divisionEn')]}
        onChange={(id) => onPickGeo('division', id)}
      />

      <GeoSelectBox
        stepNum={2}
        label="জেলা (District)"
        name={k('districtBn')}
        value={geoSel.district}
        disabled={!hasDivision}
        loading={geoLoading === 'district'}
        options={geo.districts}
        fallbackText={form[k('districtBn')] ? `${form[k('districtBn')]} — ${form[k('districtEn')]}` : ''}
        error={errors[k('districtBn')] || errors[k('districtEn')]}
        onChange={(id) => onPickGeo('district', id)}
      />

      <GeoSelectBox
        stepNum={3}
        label="উপজেলা / থানা (Upazila)"
        name={k('upazilaBn')}
        value={geoSel.upazila}
        disabled={!hasDistrict}
        loading={geoLoading === 'upazila'}
        options={geo.upazilas}
        fallbackText={form[k('upazilaBn')] ? `${form[k('upazilaBn')]} — ${form[k('upazilaEn')]}` : ''}
        error={errors[k('upazilaBn')] || errors[k('upazilaEn')]}
        onChange={(id) => onPickGeo('upazila', id)}
      />

      <GeoSelectBox
        stepNum={4}
        label="ইউনিয়ন / পৌরসভা (Union)"
        name={k('unionBn')}
        value={geoSel.union}
        disabled={!hasUpazila}
        loading={geoLoading === 'union'}
        options={geo.unions}
        fallbackText={form[k('unionBn')] ? `${form[k('unionBn')]} — ${form[k('unionEn')]}` : ''}
        error={errors[k('unionBn')] || errors[k('unionEn')]}
        onChange={(id) => onPickGeo('union', id)}
      />

      {hasUnion && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
          <span className="truncate">
            {form[k('unionBn')]}, {form[k('upazilaBn')]}, {form[k('districtBn')]}, {form[k('divisionBn')]}
          </span>
        </div>
      )}

      <LockedField
        stepNum={5}
        label="গ্রাম (বাংলা)"
        name={k('villageBn')}
        value={form[k('villageBn')]}
        disabled={!hasUnion}
        placeholder="যেমন: মীরেরখীল"
        error={errors[k('villageBn')]}
        onChange={(v) => onFieldChange(k('villageBn'), v)}
        onBlur={() => onFieldBlur(k('villageBn'))}
      />
      <LockedField
        stepNum={5}
        label="Village (English)"
        name={k('villageEn')}
        value={form[k('villageEn')]}
        disabled={!hasUnion}
        placeholder="e.g. Mirerkhil"
        error={errors[k('villageEn')]}
        onChange={(v) => onFieldChange(k('villageEn'), v)}
        onBlur={() => onFieldBlur(k('villageEn'), true)}
      />

      <LockedField
        stepNum={6}
        label="Post Office (English)"
        name={k('postOffice')}
        value={form[k('postOffice')]}
        disabled={!hasVillage}
        placeholder="e.g. Sarafbhata"
        error={errors[k('postOffice')]}
        onChange={(v) => onFieldChange(k('postOffice'), v)}
        onBlur={() => onFieldBlur(k('postOffice'), true)}
      />
      <LockedField
        stepNum={6}
        label="Post Code (English)"
        name={k('postCode')}
        inputMode="numeric"
        maxLength={4}
        value={form[k('postCode')]}
        disabled={!hasVillage}
        placeholder="e.g. 4360"
        error={errors[k('postCode')]}
        onChange={(v) => onFieldChange(k('postCode'), v)}
      />

      <LockedField
        stepNum={7}
        label="ওয়ার্ড নং (Ward No)"
        name={k('wardNo')}
        inputMode="numeric"
        maxLength={2}
        value={form[k('wardNo')]}
        disabled={!hasPost}
        placeholder="যেমন: 2"
        error={errors[k('wardNo')]}
        onChange={(v) => onFieldChange(k('wardNo'), v)}
      />

      <HouseAutocompleteField
        stepNum={8}
        label="বাড়ির নাম (বাংলা)"
        name={k('houseNameBn')}
        value={form[k('houseNameBn')]}
        disabled={!hasWard}
        placeholder="যেমন: ইন্নাল আমিন তালুকদার বাড়ি"
        error={errors[k('houseNameBn')]}
        onChange={(v) => onFieldChange(k('houseNameBn'), v)}
        onSelectSuggestion={(item) => onSelectHouseSuggestion(prefix, item)}
        onBlur={() => onFieldBlur(k('houseNameBn'))}
      />
      <LockedField
        stepNum={8}
        label="House Name (English)"
        name={k('houseNameEn')}
        value={form[k('houseNameEn')]}
        disabled={!hasWard}
        placeholder="e.g. Innal Amin Talukder Bari"
        error={errors[k('houseNameEn')]}
        onChange={(v) => onFieldChange(k('houseNameEn'), v)}
        onBlur={() => onFieldBlur(k('houseNameEn'), true)}
      />
    </div>
  );
};

// ==============================================
// MAIN FULLFORM COMPONENT (ULTRA-PREMIUM 6-STEP)
// ==============================================
const FullForm = ({ initialData, currentUser, portalSettings, onSave, onCancel, showToast, isAdmin }) => {
  const isUpdate = !!initialData;
  const allowedClasses = getAllowedClassesForAction(currentUser, isUpdate ? 'edit' : 'add', portalSettings);
  const navigate = useNavigate();
  const { step: stepParam, studentId } = useParams();

  const defaultState = {
    // Step 1: Academic
    sessionYear: getDefaultAcademicSession(),
    admissionDate: todayISO(),
    studentId: '',
    studentNameBn: '',
    studentNameEn: '',
    classBn: '',
    roll: '',
    group: '',
    fourthSubject: '',
    boardRegNo: '',

    // Step 2: Personal
    gender: '',
    religion: 'Islam',
    dob: '',
    brn: '',
    bloodGroup: '',
    medicalNote: '',

    // Step 3: Parents & Contact
    fatherNameBn: '',
    fatherNameEn: '',
    fatherNid: '',
    fatherOccupation: '',
    motherNameBn: '',
    motherNameEn: '',
    motherNid: '',
    motherOccupation: '',
    annualIncome: '',
    whatsappNumber: '',
    emergencyNumber: '',
    emergencyContactName: '',
    emergencyRelationship: 'Father',
    hasLocalGuardian: false,
    localGuardianName: '',
    localGuardianRelation: '',
    localGuardianNid: '',
    localGuardianPhone: '',

    // Step 4: Address (Default pre-filled)
    divisionBn: 'চট্টগ্রাম',
    divisionEn: 'Chattogram',
    districtBn: 'চট্টগ্রাম',
    districtEn: 'Chattogram',
    upazilaBn: 'রাঙ্গুনিয়া',
    upazilaEn: 'Rangunia',
    unionBn: 'সরফভাটা',
    unionEn: 'Sarafbhata',
    villageBn: 'মীরেরখীল',
    villageEn: 'Mirerkhil',
    postOffice: 'Sarafbhata',
    postCode: '4360',
    wardNo: '',
    houseNameBn: '',
    houseNameEn: '',

    sameAsPresent: true,
    permDivisionBn: '',
    permDivisionEn: '',
    permDistrictBn: '',
    permDistrictEn: '',
    permUpazilaBn: '',
    permUpazilaEn: '',
    permUnionBn: '',
    permUnionEn: '',
    permVillageBn: '',
    permVillageEn: '',
    permPostOffice: '',
    permPostCode: '',
    permWardNo: '',
    permHouseNameBn: '',
    permHouseNameEn: '',

    // Step 5: Fee, Sibling & Status
    hasSibling: false,
    siblingStudentCode: '',
    feeCategory: 'Regular',
    monthlyFee: '0',
    status: 'Active',
    statusReason: '',

    // Step 6: Photo
    imageUrl: ''
  };

  // Restore draft synchronously on first mount if creating new student
  const loadSavedDraft = () => {
    if (isUpdate) return null;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const initialDraft = useRef(loadSavedDraft()).current;

  const [admissionMode, setAdmissionMode] = useState(initialDraft?.admissionMode || 'new'); // 'new' | 'old'
  const [form, setForm] = useState(() => (initialDraft?.form ? { ...defaultState, ...initialDraft.form } : defaultState));
  const [isCustomMedical, setIsCustomMedical] = useState(() => {
    const saved = collapse(initialDraft?.form?.medicalNote);
    return Boolean(saved && !MEDICAL_OPTIONS.includes(saved));
  });
  const [errors, setErrors] = useState({});
  const [photoData, setPhotoData] = useState(() =>
    initialDraft?.form?.imageUrl
      ? { dataUrl: initialDraft.form.imageUrl, uploadedUrl: initialDraft.form.imageUrl }
      : null
  );
  const [saving, setSaving] = useState(false);
  const [migration, setMigration] = useState(() => initialDraft?.migration || null);
  const [legacyId, setLegacyId] = useState(() => initialDraft?.legacyId || '');
  const [legacyBusy, setLegacyBusy] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [restoredNotice, setRestoredNotice] = useState(() => Boolean(initialDraft?.form?.studentNameBn || initialDraft?.step > 1));

  const formRef = useRef(null);

  // URL-synced step (/admission/1..6 or /students/:studentId/edit/1..6)
  const parsedStep = Number(stepParam);
  const fallbackStep = !isUpdate && initialDraft?.step >= 1 && initialDraft?.step <= TOTAL_STEPS ? initialDraft.step : 1;
  const step = Number.isInteger(parsedStep) && parsedStep >= 1 && parsedStep <= TOTAL_STEPS ? parsedStep : fallbackStep;

  const baseFormPath = isUpdate
    ? `/students/${studentId || initialData?.ID}/edit`
    : '/admission';

  useEffect(() => {
    if (!stepParam || parsedStep !== step) {
      navigate(`${baseFormPath}/${step}`, { replace: true });
    }
  }, [stepParam, parsedStep, step, baseFormPath, navigate]);

  const goToStep = (targetStep, replace = false) => {
    navigate(`${baseFormPath}/${targetStep}`, { replace });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Close QR modal on browser back button
  useEffect(() => {
    const handlePopState = (e) => {
      if (isQrOpen) {
        e.stopImmediatePropagation();
        setIsQrOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState, true);
    return () => window.removeEventListener('popstate', handlePopState, true);
  }, [isQrOpen]);

  const goBackStep = () => {
    if (step > 1) {
      navigate(-1);
    } else {
      onCancel();
    }
  };

  // ---- Geo Cascades ----
  const [geo, setGeo] = useState(EMPTY_GEO);
  const [geoSel, setGeoSel] = useState(EMPTY_GEO_SEL);
  const [geoLoading, setGeoLoading] = useState('');
  const [geoError, setGeoError] = useState('');

  const [permGeo, setPermGeo] = useState(EMPTY_GEO);
  const [permGeoSel, setPermGeoSel] = useState(EMPTY_GEO_SEL);
  const [permGeoLoading, setPermGeoLoading] = useState('');
  const [permGeoError, setPermGeoError] = useState('');

  useEffect(() => {
    if (step !== 4 || geo.divisions.length > 0) return undefined;
    const ac = new AbortController();
    setGeoLoading('division');
    fetchDivisions(ac.signal)
      .then((list) => {
        setGeo((g) => ({ ...g, divisions: list }));
        setPermGeo((g) => ({ ...g, divisions: list }));
        setGeoError('');
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') setGeoError(e.message || 'ঠিকানার তালিকা লোড করা যায়নি');
      })
      .finally(() => setGeoLoading(''));
    return () => ac.abort();
  }, [step, geo.divisions.length]);

  const hydrateCascade = async (addr, divisionsList, setTargetGeo, setTargetSel) => {
    if (!divisionsList.length || !addr?.divisionBn) return;
    const matchItem = (list, bn, en) =>
      list.find(
        (x) =>
          (bn && collapse(x.nameBn) === collapse(bn)) ||
          (en && collapse(x.nameEn).toLowerCase() === collapse(en).toLowerCase())
      );

    const div = matchItem(divisionsList, addr.divisionBn, addr.divisionEn);
    if (!div) return;
    setTargetSel((s) => ({ ...s, division: div.id }));

    try {
      const dists = await fetchDistricts(div.id);
      setTargetGeo((g) => ({ ...g, districts: dists }));
      const dist = matchItem(dists, addr.districtBn, addr.districtEn);
      if (!dist) return;
      setTargetSel((s) => ({ ...s, district: dist.id }));

      const upas = await fetchUpazilas(dist.id);
      setTargetGeo((g) => ({ ...g, upazilas: upas }));
      const upa = matchItem(upas, addr.upazilaBn, addr.upazilaEn);
      if (!upa) return;
      setTargetSel((s) => ({ ...s, upazila: upa.id }));

      const unis = await fetchUnions(upa.id);
      setTargetGeo((g) => ({ ...g, unions: unis }));
      const uni = matchItem(unis, addr.unionBn, addr.unionEn);
      if (uni) setTargetSel((s) => ({ ...s, union: uni.id }));
    } catch {}
  };

  useEffect(() => {
    if (step !== 4 || !geo.divisions.length) return;
    if (!geoSel.division && form.divisionBn) {
      hydrateCascade(
        {
          divisionBn: form.divisionBn, divisionEn: form.divisionEn,
          districtBn: form.districtBn, districtEn: form.districtEn,
          upazilaBn: form.upazilaBn, upazilaEn: form.upazilaEn,
          unionBn: form.unionBn, unionEn: form.unionEn
        },
        geo.divisions,
        setGeo,
        setGeoSel
      );
    }
    if (!form.sameAsPresent && !permGeoSel.division && form.permDivisionBn) {
      hydrateCascade(
        {
          divisionBn: form.permDivisionBn, divisionEn: form.permDivisionEn,
          districtBn: form.permDistrictBn, districtEn: form.permDistrictEn,
          upazilaBn: form.permUpazilaBn, upazilaEn: form.permUpazilaEn,
          unionBn: form.permUnionBn, unionEn: form.permUnionEn
        },
        geo.divisions,
        setPermGeo,
        setPermGeoSel
      );
    }
  }, [step, geo.divisions.length, form.sameAsPresent]);

  const makeGeoPicker = (prefix, curGeo, setCurGeo, curSel, setCurSel, setCurLoading, setCurError) => async (level, id) => {
    const order = ['division', 'district', 'upazila', 'union'];
    const keyOf = { division: 'divisions', district: 'districts', upazila: 'upazilas', union: 'unions' };
    const fieldsOf = {
      division: ['divisionBn', 'divisionEn'],
      district: ['districtBn', 'districtEn'],
      upazila: ['upazilaBn', 'upazilaEn'],
      union: ['unionBn', 'unionEn']
    };

    const idx = order.indexOf(level);
    const item = curGeo[keyOf[level]].find((x) => x.id === id);

    const nextSel = { ...curSel, [level]: id };
    const nextGeo = { ...curGeo };
    const formPatch = {};
    const errPatch = {};

    order.slice(idx + 1).forEach((lv) => {
      nextSel[lv] = '';
      nextGeo[keyOf[lv]] = [];
      const [b, e] = fieldsOf[lv];
      formPatch[addrKey(prefix, b)] = '';
      formPatch[addrKey(prefix, e)] = '';
      errPatch[addrKey(prefix, b)] = '';
      errPatch[addrKey(prefix, e)] = '';
    });

    const [b, e] = fieldsOf[level];
    formPatch[addrKey(prefix, b)] = item ? item.nameBn : '';
    formPatch[addrKey(prefix, e)] = item ? item.nameEn : '';
    errPatch[addrKey(prefix, b)] = '';
    errPatch[addrKey(prefix, e)] = '';

    setCurSel(nextSel);
    setCurGeo(nextGeo);
    setForm((p) => ({ ...p, ...formPatch }));
    setErrors((p) => ({ ...p, ...errPatch }));

    if (!item) return;

    const nextLevel = order[idx + 1];
    if (!nextLevel) return;
    const fetcher = { district: fetchDistricts, upazila: fetchUpazilas, union: fetchUnions }[nextLevel];
    setCurLoading(nextLevel);
    try {
      const list = await fetcher(id);
      setCurGeo((g) => ({ ...g, [keyOf[nextLevel]]: list }));
      setCurError('');
    } catch (err) {
      if (err?.name !== 'AbortError') setCurError(err.message || 'ঠিকানার তালিকা লোড করা যায়নি');
    } finally {
      setCurLoading('');
    }
  };

  const pickPresentGeo = makeGeoPicker('', geo, setGeo, geoSel, setGeoSel, setGeoLoading, setGeoError);
  const pickPermGeo = makeGeoPicker('perm', permGeo, setPermGeo, permGeoSel, setPermGeoSel, setPermGeoLoading, setPermGeoError);

  // ---- Auto-Save Draft (Form + Current Step + Mode + Migration) ----
  useEffect(() => {
    if (isUpdate) return;
    try {
      const payload = {
        form,
        step,
        admissionMode,
        migration,
        legacyId,
        savedAt: Date.now()
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      try {
        const { imageUrl, ...formWithoutBase64 } = form;
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            form: { ...formWithoutBase64, imageUrl: imageUrl?.startsWith('http') ? imageUrl : '' },
            step,
            admissionMode,
            migration,
            legacyId,
            savedAt: Date.now()
          })
        );
      } catch {}
    }
  }, [form, step, admissionMode, migration, legacyId, isUpdate]);

  const handleResetDraft = () => {
    if (!window.confirm('আপনি কি ফর্মের সংরক্ষিত সব তথ্য মুছে নতুন করে শুরু করতে চান?')) return;
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem('draftStudentForm');
    setForm({
      ...defaultState,
      classBn: allowedClasses.length === 1 ? allowedClasses[0] : (allowedClasses.includes(currentUser?.classBn) ? currentUser.classBn : '')
    });
    setIsCustomMedical(false);
    goToStep(1, true);
    setAdmissionMode('new');
    setMigration(null);
    setLegacyId('');
    setPhotoData(null);
    setGeoSel(EMPTY_GEO_SEL);
    setPermGeoSel(EMPTY_GEO_SEL);
    setErrors({});
    setRestoredNotice(false);
    showToast('ফর্ম রিসেট করে নতুন অবস্থায় নেওয়া হয়েছে', 'success');
  };

  // ---- Load Initial Data (Edit Mode) ----
  useEffect(() => {
    if (initialData) {
      const parseDate = (dStr) => {
        if (!dStr) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
        const d = new Date(dStr);
        if (isNaN(d.getTime())) return '';
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };

      const pAddr = initialData.PermanentAddress || null;
      const isDifferentPerm = Boolean(
        pAddr &&
          (collapse(pAddr.houseNameBn) !== collapse(initialData.HouseNameBn) ||
            collapse(pAddr.villageBn) !== collapse(initialData.VillageBn) ||
            collapse(pAddr.unionBn) !== collapse(initialData.UnionBn) ||
            collapse(pAddr.upazilaBn) !== collapse(initialData.UpazilaBn) ||
            collapse(pAddr.districtBn) !== collapse(initialData.DistrictBn))
      );

      const lg = initialData.LocalGuardian || {};
      const hasLG = Boolean(lg.name || lg.phone);
      const sibCode = initialData.FeeDetails?.siblingStudentCode || '';
      const feeCat = initialData.FeeDetails?.feeCategory || 'Regular';
      const initMedical = collapse(initialData.MedicalNote || '');
      const initRel = initialData.EmergencyRelationship || 'Father';
      const initEmName =
        initRel === 'Father'
          ? (initialData.FatherNameBn || initialData.EmergencyContactName || '')
          : initRel === 'Mother'
          ? (initialData.MotherNameBn || initialData.EmergencyContactName || '')
          : (initialData.EmergencyContactName || '');

      const rawPo = collapse(initialData.PostOffice || '');
      const initPostOffice = rawPo && RX.POST_OFFICE.test(rawPo) ? rawPo : 'Sarafbhata';

      setIsCustomMedical(Boolean(initMedical && !MEDICAL_OPTIONS.includes(initMedical)));

      setForm({
        ...defaultState,
        sessionYear: initialData.Session || getDefaultAcademicSession(),
        admissionDate: parseDate(initialData.AdmissionDate || initialData.Time) || todayISO(),
        studentId: initialData.ID || '',
        studentNameBn: initialData.StudentNameBn || '',
        studentNameEn: initialData.StudentNameEn || '',
        classBn: toUiClass(initialData.ClassBn || ''),
        roll: initialData.Roll || '',
        group: initialData.Group || '',
        fourthSubject: initialData.FourthSubject || '',
        boardRegNo: initialData.BoardRegNo || '',

        gender: initialData.Gender || '',
        religion: initialData.Religion || 'Islam',
        dob: parseDate(initialData.DOB),
        brn: initialData.BRN || '',
        bloodGroup: initialData.BloodGroup || '',
        medicalNote: initMedical,

        fatherNameBn: initialData.FatherNameBn || '',
        fatherNameEn: initialData.FatherNameEn || '',
        fatherNid: initialData.FatherNid || '',
        fatherOccupation: initialData.FatherOccupation || '',
        motherNameBn: initialData.MotherNameBn || '',
        motherNameEn: initialData.MotherNameEn || '',
        motherNid: initialData.MotherNid || '',
        motherOccupation: initialData.MotherOccupation || '',
        annualIncome: initialData.AnnualIncome ? String(initialData.AnnualIncome) : '',
        whatsappNumber: initialData.WhatsApp || '',
        emergencyNumber: initialData.EmergencyNo || '',
        emergencyContactName: initEmName,
        emergencyRelationship: initRel,
        hasLocalGuardian: hasLG,
        localGuardianName: lg.name || '',
        localGuardianRelation: lg.relation || '',
        localGuardianNid: lg.nid || '',
        localGuardianPhone: lg.phone || '',

        divisionBn: initialData.DivisionBn || 'চট্টগ্রাম',
        divisionEn: initialData.DivisionEn || 'Chattogram',
        districtBn: initialData.DistrictBn || 'চট্টগ্রাম',
        districtEn: initialData.DistrictEn || 'Chattogram',
        upazilaBn: initialData.UpazilaBn || 'রাঙ্গুনিয়া',
        upazilaEn: initialData.UpazilaEn || 'Rangunia',
        unionBn: initialData.UnionBn || 'সরফভাটা',
        unionEn: initialData.UnionEn || 'Sarafbhata',
        villageBn: initialData.VillageBn || '',
        villageEn: initialData.VillageEn || '',
        postOffice: initPostOffice,
        postCode: initialData.PostCode || '4360',
        wardNo: initialData.WardNo || '',
        houseNameBn: initialData.HouseNameBn || '',
        houseNameEn: initialData.HouseNameEn || '',

        sameAsPresent: !isDifferentPerm,
        permDivisionBn: pAddr?.divisionBn || '',
        permDivisionEn: pAddr?.divisionEn || '',
        permDistrictBn: pAddr?.districtBn || '',
        permDistrictEn: pAddr?.districtEn || '',
        permUpazilaBn: pAddr?.upazilaBn || '',
        permUpazilaEn: pAddr?.upazilaEn || '',
        permUnionBn: pAddr?.unionBn || '',
        permUnionEn: pAddr?.unionEn || '',
        permVillageBn: pAddr?.villageBn || '',
        permVillageEn: pAddr?.villageEn || '',
        permPostOffice: pAddr?.postOffice || '',
        permPostCode: pAddr?.postCode || '',
        permWardNo: pAddr?.wardNo || '',
        permHouseNameBn: pAddr?.houseNameBn || '',
        permHouseNameEn: pAddr?.houseNameEn || '',

        hasSibling: Boolean(sibCode || feeCat === 'Sibling Waiver'),
        siblingStudentCode: sibCode,
        feeCategory: feeCat,
        monthlyFee: String(initialData.FeeDetails?.monthlyFee ?? '0'),
        status: initialData.Status || 'Active',
        statusReason: initialData.StatusReason || '',

        imageUrl: initialData.ImageURL || ''
      });
      setPhotoData(
        initialData.ImageURL
          ? { dataUrl: initialData.ImageURL, uploadedUrl: initialData.ImageURL }
          : null
      );
    }
  }, [initialData]);

  useEffect(() => {
    if (!initialData && allowedClasses.length > 0) {
      setForm((f) => {
        if (f.classBn && allowedClasses.includes(f.classBn)) return f;
        if (currentUser?.classBn && allowedClasses.includes(currentUser.classBn)) {
          return { ...f, classBn: currentUser.classBn };
        }
        return allowedClasses.length === 1 ? { ...f, classBn: allowedClasses[0] } : f;
      });
    }
  }, [initialData, currentUser, allowedClasses.join(',')]);

  useEffect(() => {
    if (!initialData && !migration && form.sessionYear && form.dob && form.classBn && form.roll) {
      try {
        const id = generateStudentId(form.sessionYear, form.dob, form.classBn, form.roll);
        setForm((prev) => ({ ...prev, studentId: id }));
      } catch (e) {}
    }
  }, [form.sessionYear, form.dob, form.classBn, form.roll, initialData, migration]);

  useEffect(() => {
    if (form.classBn && !isSeniorClass(form.classBn) && (form.group || form.fourthSubject || form.boardRegNo)) {
      setForm((p) => ({ ...p, group: '', fourthSubject: '', boardRegNo: '' }));
    }
  }, [form.classBn]);

  // Emergency contact name auto-sync when Father or Mother is selected
  useEffect(() => {
    if (form.emergencyRelationship === 'Father') {
      if (form.emergencyContactName !== form.fatherNameBn) {
        setForm((p) => ({ ...p, emergencyContactName: p.fatherNameBn }));
        setErrors((e) => ({ ...e, emergencyContactName: '' }));
      }
    } else if (form.emergencyRelationship === 'Mother') {
      if (form.emergencyContactName !== form.motherNameBn) {
        setForm((p) => ({ ...p, emergencyContactName: p.motherNameBn }));
        setErrors((e) => ({ ...e, emergencyContactName: '' }));
      }
    }
  }, [form.emergencyRelationship, form.fatherNameBn, form.motherNameBn]);

  // ---- Military-Grade Validation ----
  const fieldError = (f, v, all = form) => {
    const val = collapse(v);
    const baseField = f.startsWith('perm') ? f.charAt(4).toLowerCase() + f.slice(5) : f;

    switch (baseField) {
      case 'studentNameBn':
      case 'fatherNameBn':
      case 'motherNameBn': {
        const lbl = { studentNameBn: 'শিক্ষার্থীর নাম', fatherNameBn: 'পিতার নাম', motherNameBn: 'মাতার নাম' }[baseField];
        if (!val) return `${lbl} আবশ্যক`;
        if (REPEATED_CHAR.test(val)) return 'একই অক্ষর বারবার লেখা যাবে না';
        return RX.BN_NAME.test(val) ? '' : 'শুধু বাংলা অক্ষর (২-৬০ অক্ষর)';
      }
      case 'studentNameEn':
      case 'fatherNameEn':
      case 'motherNameEn': {
        const lbl = { studentNameEn: 'Student name', fatherNameEn: 'Father name', motherNameEn: 'Mother name' }[baseField];
        if (!val) return `${lbl} (English) required`;
        if (REPEATED_CHAR.test(val.toLowerCase())) return 'Invalid repeated characters';
        return RX.EN_NAME.test(val) ? '' : 'English letters only (3-60 chars)';
      }
      case 'fatherNid':
      case 'motherNid':
      case 'localGuardianNid':
        if (!val) return '';
        if (!RX.NID.test(val)) return 'NID অবশ্যই ১০, ১৩ অথবা ১৭ ডিজিটের হতে হবে';
        if (isFakeNumber(val)) return 'অবৈধ/ভুয়া NID নম্বর';
        if (baseField === 'fatherNid' && collapse(all.motherNid) && val === collapse(all.motherNid)) {
          return 'পিতা ও মাতার NID নম্বর একই হতে পারবে না';
        }
        if (baseField === 'motherNid' && collapse(all.fatherNid) && val === collapse(all.fatherNid)) {
          return 'পিতা ও মাতার NID নম্বর একই হতে পারবে না';
        }
        return '';
      case 'annualIncome':
        if (!val) return '';
        return /^\d+$/.test(val) && Number(val) >= 0 && Number(val) <= 100000000 ? '' : 'সঠিক বার্ষিক আয় লিখুন';
      case 'whatsappNumber':
      case 'emergencyNumber': {
        if (!val) return baseField === 'whatsappNumber' ? 'মোবাইল নম্বর আবশ্যক' : 'জরুরি নম্বর আবশ্যক';
        if (!RX.MOBILE.test(val)) return 'সঠিক বাংলাদেশি নম্বর দিন (013-019, ১১ ডিজিট)';
        if (isFakeNumber(val)) return 'ভুয়া বা অবৈধ মোবাইল নম্বর গ্রহণযোগ্য নয়';

        // শুধুমাত্র নতুন স্টুডেন্টের ক্ষেত্রে দুটি নম্বর ভিন্ন হতে হবে (আপডেট বা পুরনো স্টুডেন্ট হলে ছাড় পাবে)
        const isOldStudent = Boolean(isUpdate || all.migratedFromSheet || all.isLegacy || all.studentCode || migration || admissionMode === 'old');
        if (
          !isOldStudent &&
          baseField === 'emergencyNumber' &&
          collapse(all.whatsappNumber) &&
          val === collapse(all.whatsappNumber)
        ) {
          return 'জরুরি নম্বর এবং মূল মোবাইল নম্বর একই হতে পারবে না, ভিন্ন নম্বর দিন';
        }
        return '';
      }
      case 'emergencyContactName':
        if (all.emergencyRelationship === 'Father' || all.emergencyRelationship === 'Mother') return '';
        if (!val) return 'জরুরি যোগাযোগের ব্যক্তির নাম আবশ্যক';
        return val.length >= 2 && val.length <= 60 ? '' : 'সঠিক নাম দিন (২-৬০ অক্ষর)';
      case 'localGuardianName':
        if (!all.hasLocalGuardian) return '';
        if (!val) return 'স্থানীয় অভিভাবকের নাম আবশ্যক';
        return val.length >= 2 && val.length <= 60 ? '' : 'সঠিক নাম দিন (২-৬০ অক্ষর)';
      case 'localGuardianRelation':
        if (!all.hasLocalGuardian) return '';
        return val ? '' : 'সম্পর্ক লেখা আবশ্যক';
      case 'localGuardianPhone':
        if (!all.hasLocalGuardian) return '';
        if (!val) return 'স্থানীয় অভিভাবকের মোবাইল নম্বর আবশ্যক';
        if (!RX.MOBILE.test(val)) return 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন';
        if (isFakeNumber(val)) return 'ভুয়া নম্বর গ্রহণযোগ্য নয়';
        return '';
      case 'roll': {
        if (!val) return 'রোল নম্বর আবশ্যক';
        const n = Number(val);
        return Number.isInteger(n) && n >= 1 && n <= 500 ? '' : 'রোল ১ থেকে ৫০০-এর মধ্যে হতে হবে';
      }
      case 'classBn':
        return val ? '' : 'শ্রেণি নির্বাচন আবশ্যক';
      case 'gender':
        return val ? '' : 'লিঙ্গ নির্বাচন আবশ্যক';
      case 'religion':
        return val ? '' : 'ধর্ম নির্বাচন আবশ্যক';
      case 'group':
        return isSeniorClass(all.classBn) && !val ? '৯ম/১০ম শ্রেণির জন্য গ্রুপ আবশ্যক' : '';
      case 'admissionDate': {
        if (!val) return 'ভর্তির তারিখ আবশ্যক';
        const d = new Date(val);
        if (isNaN(d.getTime())) return 'সঠিক তারিখ দিন';
        if (d > new Date()) return 'ভবিষ্যতের তারিখ দেওয়া যাবে না';
        return '';
      }
      case 'brn':
        if (!val) return '১৭ ডিজিটের জন্ম নিবন্ধন নম্বর আবশ্যক';
        if (!RX.BRN.test(val)) return `ঠিক ১৭ ডিজিট হতে হবে (বর্তমান: ${val.length})`;
        if (isFakeNumber(val)) return 'অবৈধ/ভুয়া BRN নম্বর';
        if (all.dob && String(new Date(all.dob).getFullYear()) !== val.slice(0, 4)) {
          return `BRN-এর প্রথম ৪ সংখ্যা জন্মসালের (${new Date(all.dob).getFullYear()}) সাথে মিলছে না`;
        }
        return '';
      case 'dob': {
        if (!val) return 'জন্ম তারিখ আবশ্যক';
        const d = new Date(val);
        if (isNaN(d.getTime())) return 'সঠিক তারিখ দিন';
        if (d > new Date()) return 'ভবিষ্যতের তারিখ দেওয়া যাবে না';
        const age = (new Date() - d) / (365.25 * 24 * 3600 * 1000);
        return age < 2.5 || age > 22 ? 'শিক্ষার্থীর বয়স ২.৫ থেকে ২২ বছরের মধ্যে হতে হবে' : '';
      }
      case 'sessionYear': {
        const y = Number(val);
        return /^20\d{2}$/.test(val) && y >= 2015 && y <= 2035 ? '' : 'সঠিক সেশন দিন (২০১৫–২০৩৫)';
      }
      case 'divisionBn':
      case 'districtBn':
      case 'upazilaBn':
      case 'unionBn': {
        const lbl = { divisionBn: 'বিভাগ', districtBn: 'জেলা', upazilaBn: 'উপজেলা', unionBn: 'ইউনিয়ন' }[baseField];
        return val ? '' : `${lbl} তালিকা থেকে নির্বাচন করুন`;
      }
      case 'divisionEn':
      case 'districtEn':
      case 'upazilaEn':
      case 'unionEn':
        return val ? '' : 'তালিকা থেকে নির্বাচন আবশ্যক';
      case 'villageBn':
        if (!val) return 'গ্রামের নাম (বাংলা) আবশ্যক';
        if (REPEATED_CHAR.test(val)) return 'সঠিক গ্রামের নাম লিখুন';
        return RX.BN_PLACE.test(val) ? '' : 'শুধু বাংলায় লিখুন (২-৮০ অক্ষর)';
      case 'villageEn':
        if (!val) return 'Village (English) required';
        if (REPEATED_CHAR.test(val.toLowerCase())) return 'Invalid repeated characters';
        return RX.EN_PLACE.test(val) ? '' : 'English letters only (2-80 chars)';
      case 'postOffice':
        if (!val) return 'Post Office (English) আবশ্যক';
        return RX.POST_OFFICE.test(val) ? '' : 'শুধু ইংরেজিতে ডাকঘরের নাম লিখুন (যেমন: Sarafbhata)';
      case 'postCode':
        if (!val) return '৪ ডিজিটের পোস্ট কোড আবশ্যক';
        return RX.POST_CODE.test(val) ? '' : 'পোস্ট কোড ঠিক ৪ ডিজিটের (ইংরেজি) হতে হবে';
      case 'wardNo': {
        if (!val) return 'ওয়ার্ড নম্বর আবশ্যক';
        const n = Number(val);
        return RX.WARD.test(val) && n >= 1 && n <= 99 ? '' : 'সঠিক ওয়ার্ড নম্বর দিন (১-৯৯)';
      }
      case 'houseNameBn':
        if (!val) return 'বাড়ির নাম (বাংলা) আবশ্যক';
        if (REPEATED_CHAR.test(val)) return 'সঠিক বাড়ির নাম লিখুন';
        return RX.BN_HOUSE.test(val) ? '' : 'বাংলায় লিখুন (২-৮০ অক্ষর)';
      case 'houseNameEn':
        if (!val) return 'House Name (English) required';
        if (REPEATED_CHAR.test(val.toLowerCase())) return 'Invalid repeated characters';
        return RX.EN_HOUSE.test(val) ? '' : 'English letters/numbers (2-80 chars)';
      case 'siblingStudentCode': {
        const mustHaveSibling = all.hasSibling || all.feeCategory === 'Sibling Waiver';
        if (!mustHaveSibling) return '';
        if (!val) return 'ভাই/বোনের ১০ ডিজিটের স্টুডেন্ট আইডি আবশ্যক';
        if (!RX.STUDENT_CODE.test(val)) return `ঠিক ১০ ডিজিট হতে হবে (বর্তমান: ${val.length})`;
        if (isFakeNumber(val)) return 'অবৈধ স্টুডেন্ট আইডি';
        if (all.studentId && val === collapse(all.studentId)) return 'নিজের আইডি ভাই/বোনের আইডি হিসেবে দেওয়া যাবে না';
        return '';
      }
      case 'monthlyFee':
        if (!val) return '';
        return /^\d+$/.test(val) && Number(val) >= 0 && Number(val) <= 100000 ? '' : 'সঠিক বেতন লিখুন';
      case 'statusReason':
        return all.status !== 'Active' && !val ? 'স্ট্যাটাস পরিবর্তনের কারণ লিখুন' : '';
      case 'imageUrl':
        return val ? '' : 'শিক্ষার্থীর সাদা ব্যাকগ্রাউন্ডের ছবি আবশ্যক';
      default:
        return '';
    }
  };

  const update = (f, v) => {
    if (f === 'roll') {
      v = parseInt(v, 10) || '';
      if (v > 500) v = 500;
    }
    if (['whatsappNumber', 'emergencyNumber', 'localGuardianPhone'].includes(f)) {
      v = String(v).replace(/[^0-9]/g, '').slice(0, 11);
    }
    if (['brn', 'fatherNid', 'motherNid', 'localGuardianNid'].includes(f)) {
      v = String(v).replace(/[^0-9]/g, '').slice(0, 17);
    }
    if (f === 'wardNo' || f === 'permWardNo') {
      v = String(v).replace(/[^0-9]/g, '').slice(0, 2);
    }
    if (f === 'postCode' || f === 'permPostCode') {
      v = String(v).replace(/[^0-9]/g, '').slice(0, 4);
    }
    if (f === 'siblingStudentCode') {
      v = String(v).replace(/[^0-9]/g, '').slice(0, 10);
    }
    if (f === 'annualIncome' || f === 'monthlyFee') {
      v = String(v).replace(/[^0-9]/g, '');
    }

    const next = { ...form, [f]: v };
    if (f === 'feeCategory' && v === 'Sibling Waiver') {
      next.hasSibling = true;
    }

    // বাড়ির বাংলা নাম তালিকার সাথে হুবহু মিললে ইংরেজি নাম অটো বসে যাবে
    if (f === 'houseNameBn' || f === 'permHouseNameBn') {
      const matchedHouse = HOUSE_SUGGESTIONS.find((h) => collapse(h.bn) === collapse(v));
      if (matchedHouse) {
        const enField = f === 'permHouseNameBn' ? 'permHouseNameEn' : 'houseNameEn';
        next[enField] = matchedHouse.en;
      }
    }

    // Emergency relationship পরিবর্তন করলে পিতা/মাতার নাম অটো সেট ও লক
    if (f === 'emergencyRelationship') {
      if (v === 'Father') {
        next.emergencyContactName = next.fatherNameBn;
      } else if (v === 'Mother') {
        next.emergencyContactName = next.motherNameBn;
      } else if (
        next.emergencyContactName === next.fatherNameBn ||
        next.emergencyContactName === next.motherNameBn
      ) {
        next.emergencyContactName = '';
      }
    }

    setForm(next);

    const upd = { [f]: fieldError(f, v, next) };
    if (f === 'dob' && next.brn) upd.brn = fieldError('brn', next.brn, next);
    if (f === 'whatsappNumber' && next.emergencyNumber) {
      upd.emergencyNumber = fieldError('emergencyNumber', next.emergencyNumber, next);
    }
    if (f === 'fatherNid' && next.motherNid) upd.motherNid = fieldError('motherNid', next.motherNid, next);
    if (f === 'motherNid' && next.fatherNid) upd.fatherNid = fieldError('fatherNid', next.fatherNid, next);
    if (f === 'classBn') upd.group = fieldError('group', next.group, next);
    if (f === 'status') upd.statusReason = fieldError('statusReason', next.statusReason, next);
    if (f === 'feeCategory') upd.siblingStudentCode = fieldError('siblingStudentCode', next.siblingStudentCode, next);
    if (f === 'emergencyRelationship') upd.emergencyContactName = '';
    if (f === 'houseNameBn' && next.houseNameEn !== form.houseNameEn) {
      upd.houseNameEn = fieldError('houseNameEn', next.houseNameEn, next);
    }
    if (f === 'permHouseNameBn' && next.permHouseNameEn !== form.permHouseNameEn) {
      upd.permHouseNameEn = fieldError('permHouseNameEn', next.permHouseNameEn, next);
    }
    setErrors((prev) => ({ ...prev, ...upd }));
  };

  const handleSelectHouseSuggestion = (prefix, item) => {
    const bnField = addrKey(prefix, 'houseNameBn');
    const enField = addrKey(prefix, 'houseNameEn');
    const next = { ...form, [bnField]: item.bn, [enField]: item.en };
    setForm(next);
    setErrors((prev) => ({
      ...prev,
      [bnField]: fieldError(bnField, item.bn, next),
      [enField]: fieldError(enField, item.en, next)
    }));
  };

  const handleNormalizeBlur = (field, titleCase = false) => {
    const raw = form[field];
    if (!raw) return;
    const cleaned = titleCase ? toTitleCase(raw) : collapse(raw);
    if (cleaned !== raw) {
      update(field, cleaned);
    }
  };

  const getStepFields = (targetStep) => {
    if (targetStep === 1) {
      return ['sessionYear', 'admissionDate', 'studentNameBn', 'studentNameEn', 'classBn', 'roll', 'group'];
    }
    if (targetStep === 2) {
      return ['gender', 'religion', 'dob', 'brn'];
    }
    if (targetStep === 3) {
      const base = [
        'fatherNameBn', 'fatherNameEn', 'fatherNid',
        'motherNameBn', 'motherNameEn', 'motherNid',
        'annualIncome', 'whatsappNumber', 'emergencyContactName', 'emergencyNumber'
      ];
      return form.hasLocalGuardian
        ? [...base, 'localGuardianName', 'localGuardianRelation', 'localGuardianNid', 'localGuardianPhone']
        : base;
    }
    if (targetStep === 4) {
      const present = [
        'divisionBn', 'divisionEn', 'districtBn', 'districtEn', 'upazilaBn', 'upazilaEn',
        'unionBn', 'unionEn', 'villageBn', 'villageEn', 'postOffice', 'postCode', 'wardNo', 'houseNameBn', 'houseNameEn'
      ];
      if (form.sameAsPresent) return present;
      const perm = [
        'permDivisionBn', 'permDivisionEn', 'permDistrictBn', 'permDistrictEn', 'permUpazilaBn', 'permUpazilaEn',
        'permUnionBn', 'permUnionEn', 'permVillageBn', 'permVillageEn', 'permPostOffice', 'permPostCode', 'permWardNo', 'permHouseNameBn', 'permHouseNameEn'
      ];
      return [...present, ...perm];
    }
    if (targetStep === 5) {
      return ['siblingStudentCode', 'monthlyFee', 'statusReason'];
    }
    if (targetStep === 6) {
      return ['imageUrl'];
    }
    return [];
  };

  const focusField = (name) => {
    setTimeout(() => {
      const el = formRef.current?.querySelector(`[name="${name}"]`) || document.querySelector(`[name="${name}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus?.();
      }
    }, 80);
  };

  const validate = (targetStep = step) => {
    const e = {};
    getStepFields(targetStep).forEach((f) => {
      const msg = fieldError(f, form[f]);
      if (msg) e[f] = msg;
    });
    if (Object.keys(e).length > 0) {
      focusField(Object.keys(e)[0]);
    }
    setErrors((prev) => ({ ...prev, ...e }));
    return Object.keys(e).length === 0;
  };

  const handleStepPillClick = (targetStep) => {
    if (targetStep === step) return;
    if (targetStep < step) {
      goToStep(targetStep);
      return;
    }
    for (let s = step; s < targetStep; s++) {
      if (!validate(s)) {
        goToStep(s);
        return;
      }
    }
    goToStep(targetStep);
  };

  const handleNext = () => {
    if (validate()) {
      goToStep(step + 1);
    }
  };

  const handleSubmit = async () => {
    for (const s of [1, 2, 3, 4, 5, 6]) {
      if (!validate(s)) {
        goToStep(s);
        return;
      }
    }
    setSaving(true);
    const res = await onSave(form, { migration });
    setSaving(false);

    if (res && res.ok === false && res.fieldErrors?.length) {
      const { errors: srvErr, firstStep, unmapped } = mapServerFieldErrors(res.fieldErrors);
      if (Object.keys(srvErr).length) {
        setErrors((prev) => ({ ...prev, ...srvErr }));
        if (firstStep) goToStep(firstStep);
        focusField(Object.keys(srvErr)[0]);
      }
      if (unmapped.length && showToast) showToast(unmapped[0], 'error');
    } else if (!isUpdate) {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      localStorage.removeItem('draftStudentForm');
    }
  };

  // InlinePhotoCropper থেকে ক্রপ ও সাদা ব্যাকগ্রাউন্ড যাচাইকৃত ছবি গ্রহণ
  const handlePhotoUpdate = (cropped) => {
    setPhotoData(cropped);
    if (cropped?.dataUrl) {
      update('imageUrl', cropped.dataUrl);
      setErrors((p) => ({ ...p, imageUrl: '' }));
    } else {
      update('imageUrl', '');
    }
  };

  const handleLegacyLookup = async (overrideCode) => {
    const code = String(overrideCode ?? legacyId).trim();
    if (!/^\d{10}$/.test(code)) {
      return showToast('১০ ডিজিটের পুরনো স্টুডেন্ট আইডি দিন', 'error');
    }
    setLegacyId(code);
    setLegacyBusy(true);
    try {
      const res = await studentApi.legacyLookup(code);
      if (res.alreadyMigrated) {
        showToast(`এই আইডি আগেই মাইগ্রেট হয়েছে (${res.existingStudent?.fullNameBng || code})`, 'error');
        return;
      }
      const f = legacyToFormState(res.autoFillData);
      const rawPo = collapse(f.postOffice || '');
      const merged = {
        ...defaultState,
        ...f,
        postOffice: rawPo && RX.POST_OFFICE.test(rawPo) ? rawPo : 'Sarafbhata',
        postCode: f.postCode || '4360',
        sessionYear: getDefaultAcademicSession(),
        classBn: allowedClasses.includes(f.classBn)
          ? f.classBn
          : (allowedClasses.includes(currentUser?.classBn) ? currentUser.classBn : (allowedClasses[0] || '')),
        sameAsPresent: true
      };
      setForm(merged);
      setIsCustomMedical(Boolean(collapse(merged.medicalNote) && !MEDICAL_OPTIONS.includes(collapse(merged.medicalNote))));
      setPhotoData(f.imageUrl ? { dataUrl: f.imageUrl, uploadedUrl: f.imageUrl } : null);
      setMigration({
        studentCode: res.autoFillData.studentCode,
        admissionDate: res.autoFillData.admissionDate,
        legacyAcademicRecord: {
          session: res.autoFillData.session,
          classBn: res.autoFillData.classBn,
          roll: res.autoFillData.roll
        }
      });
      setErrors({});
      showToast('তথ্য লোড হয়েছে — যাচাই করে পরবর্তী ধাপে যান', 'success');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'পুরনো শিট থেকে তথ্য আনা যায়নি'), 'error');
    } finally {
      setLegacyBusy(false);
    }
  };

  const classLocked = !isAdmin && allowedClasses.length <= 1;
  const liveAge = (() => {
    if (!form.dob || errors.dob) return null;
    const diff = (new Date() - new Date(form.dob)) / (365.25 * 24 * 3600 * 1000);
    return diff > 0 ? diff.toFixed(1) : null;
  })();

  const isParentEmergency =
    form.emergencyRelationship === 'Father' || form.emergencyRelationship === 'Mother';

  const medicalSelectValue = isCustomMedical
    ? 'অন্যান্য'
    : MEDICAL_OPTIONS.includes(form.medicalNote)
    ? form.medicalNote
    : form.medicalNote
    ? 'অন্যান্য'
    : '';

  const currentMeta = STEPS_META[step - 1];
  const StepIcon = currentMeta.icon;
  const progressPercent = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <div
      ref={formRef}
      className="bg-white rounded-[30px] shadow-[0_18px_50px_rgba(6,13,31,0.08)] border border-slate-200/80 min-h-[75vh] flex flex-col overflow-hidden"
    >
      {/* ==============================================================
          OFFICIAL ROYAL EMERALD & GOLD HEADER
         ============================================================== */}
      <div className="bg-gradient-to-br from-[#060D1F] via-[#0B1C38] to-[#0E3B2E] px-5 pt-5 pb-4 text-white relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#D4A843]/10 blur-2xl pointer-events-none" />

        <div className="flex items-start justify-between gap-2 mb-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#D4A843]/15 border border-[#D4A843]/40 text-[#F7E09A] flex items-center justify-center shadow-inner shrink-0">
              <StepIcon size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[#D4A843]">
                  ধাপ {step} / {TOTAL_STEPS} · {currentMeta.sub}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white leading-tight mt-0.5">
                {currentMeta.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isUpdate && (
              <button
                type="button"
                onClick={handleResetDraft}
                title="সংরক্ষিত ড্রাফট মুছে নতুন করে শুরু করুন"
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-red-500/25 border border-white/15 text-[10px] font-black text-slate-200 hover:text-red-200 flex items-center gap-1 transition-colors"
              >
                <RotateCcw size={11} /> রিসেট
              </button>
            )}
            <span className="text-[10px] font-black text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
              <ShieldCheck size={12} /> {progressPercent}%
            </span>
          </div>
        </div>

        {/* Interactive Clickable Stepper Pills */}
        <div className="grid grid-cols-6 gap-1.5 relative z-10">
          {STEPS_META.map((s) => {
            const isCurrent = step === s.id;
            const isCompleted = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleStepPillClick(s.id)}
                className="group flex flex-col items-center gap-1 outline-none"
              >
                <div
                  className={`h-1.5 w-full rounded-full transition-all duration-300 ${
                    isCurrent
                      ? 'bg-[#D4A843] shadow-[0_0_8px_rgba(212,168,67,0.7)]'
                      : isCompleted
                      ? 'bg-emerald-400'
                      : 'bg-white/15'
                  }`}
                />
                <span
                  className={`text-[9px] font-black tracking-tight transition-colors ${
                    isCurrent ? 'text-[#F7E09A]' : isCompleted ? 'text-emerald-300' : 'text-slate-400'
                  }`}
                >
                  {s.id}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Restored Draft Auto-Save Indicator */}
      {!isUpdate && restoredNotice && (
        <div className="bg-emerald-50/90 border-b border-emerald-100 px-5 py-2 flex items-center justify-between text-[11px] font-bold text-emerald-800">
          <span className="flex items-center gap-1.5">
            <Sparkles size={13} className="text-emerald-600 shrink-0" />
            আগের অসম্পূর্ণ ফর্মটি লোকাল স্টোরেজ থেকে রিস্টোর করা হয়েছে
          </span>
          <button
            type="button"
            onClick={() => setRestoredNotice(false)}
            className="text-emerald-600 hover:text-emerald-900 p-0.5"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* ==============================================================
          FORM BODY (STRICTLY SINGLE COLUMN)
         ============================================================== */}
      <div className="flex-1 p-5 sm:p-6">
        {/* ==================== STEP 1: ACADEMIC & ADMISSION MODE ==================== */}
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-6 duration-300">
            {/* 1. Admission Mode Selector (New vs Old Student) */}
            {!isUpdate && (
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 block">
                  ভর্তির ধরন নির্বাচন করুন (Admission Type)
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAdmissionMode('new');
                      setMigration(null);
                      setLegacyId('');
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all relative overflow-hidden ${
                      admissionMode === 'new'
                        ? 'border-[#060D1F] bg-slate-900 text-white shadow-lg shadow-slate-900/15'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          admissionMode === 'new' ? 'bg-[#D4A843] text-[#060D1F]' : 'bg-white text-slate-600 border border-slate-200'
                        }`}
                      >
                        <UserPlus size={16} />
                      </div>
                      {admissionMode === 'new' && <CheckCircle2 size={16} className="text-[#D4A843]" />}
                    </div>
                    <p className="text-xs sm:text-sm font-black leading-tight">নতুন ভর্তি</p>
                    <p className={`text-[10px] font-semibold mt-0.5 ${admissionMode === 'new' ? 'text-slate-300' : 'text-slate-400'}`}>
                      New Student Entry
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdmissionMode('old')}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all relative overflow-hidden ${
                      admissionMode === 'old'
                        ? 'border-amber-500 bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/20'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-amber-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          admissionMode === 'old' ? 'bg-white text-amber-600' : 'bg-white text-amber-600 border border-slate-200'
                        }`}
                      >
                        <QrCode size={16} />
                      </div>
                      {admissionMode === 'old' && <CheckCircle2 size={16} className="text-white" />}
                    </div>
                    <p className="text-xs sm:text-sm font-black leading-tight">পুরনো স্টুডেন্ট</p>
                    <p className={`text-[10px] font-semibold mt-0.5 ${admissionMode === 'old' ? 'text-amber-100' : 'text-slate-400'}`}>
                      ID / QR স্ক্যান করে আনুন
                    </p>
                  </button>
                </div>

                {/* Old Student Lookup + QR Scanner Panel (QR-First Mobile Friendly) */}
                {admissionMode === 'old' && (
                  <div className="p-4 bg-gradient-to-br from-[#060D1F] via-slate-900 to-[#0E3B2E] rounded-2xl border border-[#D4A843]/40 text-white space-y-3.5 shadow-lg animate-in fade-in slide-in-from-top-2 duration-200">
                    {/* Primary Action: Big QR Scan Button */}
                    <button
                      type="button"
                      onClick={() => {
                        unlockQrScanAudio();
                        window.history.pushState({ page: 'qrScan' }, '');
                        setIsQrOpen(true);
                      }}
                      className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#D4A843] to-amber-500 hover:brightness-105 text-[#060D1F] font-black text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md shadow-amber-500/20 active:scale-[0.98] transition-all"
                    >
                      <QrCode size={18} strokeWidth={2.5} />
                      <span>আইডি কার্ডের QR কোড স্ক্যান করুন</span>
                    </button>

                    {migration && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
                        <span className="truncate">লোড হয়েছে: ID {migration.studentCode}</span>
                      </div>
                    )}

                    {/* Divider */}
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <span className="h-px flex-1 bg-white/10" />
                      <span>অথবা ১০-ডিজিট আইডি লিখুন</span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>

                    {/* Compact Mobile-Safe ID Input + Search Button */}
                    <div className="flex items-stretch gap-2 w-full">
                      <input
                        inputMode="numeric"
                        maxLength={10}
                        value={legacyId}
                        onChange={(e) => setLegacyId(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="যেমন: 2027090101"
                        className="min-w-0 flex-1 px-3 py-2.5 bg-white/10 border border-white/15 focus:bg-white focus:text-slate-900 focus:border-[#D4A843] rounded-xl font-mono font-bold text-xs sm:text-sm text-white placeholder:text-slate-400 outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => handleLegacyLookup()}
                        disabled={legacyBusy}
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors shrink-0"
                      >
                        {legacyBusy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                        <span>খুঁজুন</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <Input
              name="sessionYear"
              label="Session (অক্টোবর থেকে পরের বছর)"
              type="number"
              placeholder="যেমন: 2027"
              val={form.sessionYear}
              set={(v) => update('sessionYear', v)}
              error={errors.sessionYear}
            />
            <Input
              name="admissionDate"
              label="Admission Date (ভর্তির তারিখ)"
              type="date"
              val={form.admissionDate}
              set={(v) => update('admissionDate', v)}
              error={errors.admissionDate}
            />

            <div onBlur={() => handleNormalizeBlur('studentNameBn', false)}>
              <Input
                name="studentNameBn"
                label="শিক্ষার্থীর নাম (বাংলা)"
                placeholder="যেমন: রায়সুল ইসলাম সাঈদ"
                val={form.studentNameBn}
                set={(v) => update('studentNameBn', v)}
                error={errors.studentNameBn}
              />
            </div>

            <div onBlur={() => handleNormalizeBlur('studentNameEn', true)}>
              <Input
                name="studentNameEn"
                label="Student Name (English)"
                placeholder="e.g. Raisul Islam Saied"
                val={form.studentNameEn}
                set={(v) => update('studentNameEn', v)}
                error={errors.studentNameEn}
              />
            </div>

            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Class (শ্রেণি)</label>
              <select
                name="classBn"
                disabled={classLocked}
                className={`w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border ${errors.classBn ? 'border-red-500' : 'border-transparent'} ${classLocked ? 'opacity-60 cursor-not-allowed bg-gray-200 text-gray-500' : ''}`}
                value={form.classBn}
                onChange={(e) => update('classBn', e.target.value)}
              >
                <option value="">Select...</option>
                {(allowedClasses.length > 0 ? allowedClasses : CLASS_LIST_BN).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {errors.classBn && <p className="text-red-500 text-xs font-bold mt-1">{errors.classBn}</p>}
            </div>

            <Input
              name="roll"
              label="Roll (1-500)"
              type="number"
              min="1"
              max="500"
              placeholder="যেমন: 1"
              val={form.roll}
              set={(v) => update('roll', v)}
              error={errors.roll}
            />

            {isSeniorClass(form.classBn) && (
              <>
                <div className="relative pt-1 w-full">
                  <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Group (বিভাগ)</label>
                  <select
                    name="group"
                    className={`w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border ${errors.group ? 'border-red-500' : 'border-transparent'}`}
                    value={form.group}
                    onChange={(e) => update('group', e.target.value)}
                  >
                    <option value="">Select...</option>
                    <option value="General">General</option>
                    <option value="Science">Science</option>
                    <option value="Muzabbid">Muzabbid</option>
                  </select>
                  {errors.group && <p className="text-red-500 text-xs font-bold mt-1">{errors.group}</p>}
                </div>
                <Input
                  name="fourthSubject"
                  label="4th Subject (ঐচ্ছিক)"
                  placeholder="যেমন: কৃষি শিক্ষা / উচ্চতর গণিত"
                  val={form.fourthSubject}
                  set={(v) => update('fourthSubject', v)}
                  error={errors.fourthSubject}
                />
                <Input
                  name="boardRegNo"
                  label="Board Reg No (ঐচ্ছিক)"
                  placeholder="যেমন: 2115678901"
                  val={form.boardRegNo}
                  set={(v) => update('boardRegNo', v)}
                  error={errors.boardRegNo}
                />
              </>
            )}
          </div>
        )}

        {/* ==================== STEP 2: PERSONAL ==================== */}
        {step === 2 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-6 duration-300">
            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Gender (লিঙ্গ)</label>
              <select
                name="gender"
                className={`w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border ${errors.gender ? 'border-red-500' : 'border-transparent'}`}
                value={form.gender}
                onChange={(e) => update('gender', e.target.value)}
              >
                <option value="">Select...</option>
                <option value="Male">Male (ছাত্র)</option>
                <option value="Female">Female (ছাত্রী)</option>
              </select>
              {errors.gender && <p className="text-red-500 text-xs font-bold mt-1">{errors.gender}</p>}
            </div>

            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Religion (ধর্ম)</label>
              <select
                name="religion"
                className="w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border border-transparent"
                value={form.religion}
                onChange={(e) => update('religion', e.target.value)}
              >
                <option value="Islam">Islam</option>
                <option value="Hinduism">Hinduism</option>
                <option value="Buddhism">Buddhism</option>
                <option value="Christianity">Christianity</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <Input name="dob" label="Date of Birth (জন্ম তারিখ)" type="date" val={form.dob} set={(v) => update('dob', v)} error={errors.dob} />
              {liveAge && <p className="text-[11px] font-bold text-emerald-600 mt-1 ml-1">✓ শিক্ষার্থীর বয়স: {liveAge} বছর</p>}
            </div>

            <Input
              name="brn"
              label="Birth Registration No (১৭ ডিজিট)"
              inputMode="numeric"
              maxLength={17}
              type="text"
              placeholder="যেমন: 20091517086133639"
              val={form.brn}
              set={(v) => update('brn', v)}
              error={errors.brn}
            />

            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Blood Group (রক্তের গ্রুপ)</label>
              <select
                name="bloodGroup"
                className="w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border border-transparent"
                value={form.bloodGroup}
                onChange={(e) => update('bloodGroup', e.target.value)}
              >
                <option value="">N/A</option>
                {['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            {/* Medical Note Dropdown + Custom "অন্যান্য" Input */}
            <div className="space-y-2.5 pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">
                Medical Note (কোনো রোগ/অ্যালার্জি থাকলে · ঐচ্ছিক)
              </label>
              <select
                name="medicalNoteSelect"
                className="w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border border-transparent focus:bg-white focus:ring-2 focus:ring-slate-900"
                value={medicalSelectValue}
                onChange={(e) => {
                  const chosen = e.target.value;
                  if (chosen === 'অন্যান্য') {
                    setIsCustomMedical(true);
                    if (MEDICAL_OPTIONS.includes(form.medicalNote)) {
                      update('medicalNote', '');
                    }
                  } else {
                    setIsCustomMedical(false);
                    update('medicalNote', chosen);
                  }
                }}
              >
                <option value="">কোনো রোগ নেই (স্বাভাবিক)</option>
                {MEDICAL_OPTIONS.map((cond) => (
                  <option key={cond} value={cond}>{cond}</option>
                ))}
                <option value="অন্যান্য">অন্যান্য</option>
              </select>

              {medicalSelectValue === 'অন্যান্য' && (
                <Input
                  name="medicalNote"
                  label="রোগ / অ্যালার্জির নাম লিখুন"
                  placeholder="যেমন: অ্যালার্জি"
                  val={form.medicalNote}
                  set={(v) => update('medicalNote', v)}
                  error={errors.medicalNote}
                />
              )}
            </div>
          </div>
        )}

        {/* ==================== STEP 3: PARENTS & CONTACT ==================== */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-6 duration-300">
            <div onBlur={() => handleNormalizeBlur('fatherNameBn', false)}>
              <Input
                name="fatherNameBn"
                label="পিতার নাম (বাংলা)"
                placeholder="যেমন: মোহাম্মদ ইব্রাহিম সিকদার"
                val={form.fatherNameBn}
                set={(v) => update('fatherNameBn', v)}
                error={errors.fatherNameBn}
              />
            </div>
            <div onBlur={() => handleNormalizeBlur('fatherNameEn', true)}>
              <Input
                name="fatherNameEn"
                label="Father Name (English)"
                placeholder="e.g. Mohammad Ibrahim Sikder"
                val={form.fatherNameEn}
                set={(v) => update('fatherNameEn', v)}
                error={errors.fatherNameEn}
              />
            </div>
            <Input
              name="fatherNid"
              label="পিতার NID (১০/১৩/১৭ ডিজিট · ঐচ্ছিক)"
              inputMode="numeric"
              maxLength={17}
              placeholder="যেমন: 19991517086866716"
              val={form.fatherNid}
              set={(v) => update('fatherNid', v)}
              error={errors.fatherNid}
            />
            {/* পিতার পেশা */}
            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">
                পিতার পেশা (ঐচ্ছিক)
              </label>
              <select
                name="fatherOccupation"
                className="w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border border-transparent focus:bg-white focus:ring-2 focus:ring-slate-900"
                value={form.fatherOccupation}
                onChange={(e) => update('fatherOccupation', e.target.value)}
              >
                <option value="">নির্বাচন করুন...</option>
                {form.fatherOccupation && !FATHER_OCCUPATIONS.includes(form.fatherOccupation) && (
                  <option value={form.fatherOccupation}>{form.fatherOccupation}</option>
                )}
                {FATHER_OCCUPATIONS.map((occ) => (
                  <option key={occ} value={occ}>{occ}</option>
                ))}
              </select>
            </div>

            <div className="h-px bg-slate-100 my-2" />

            <div onBlur={() => handleNormalizeBlur('motherNameBn', false)}>
              <Input
                name="motherNameBn"
                label="মাতার নাম (বাংলা)"
                placeholder="যেমন: ডেজি আকতার"
                val={form.motherNameBn}
                set={(v) => update('motherNameBn', v)}
                error={errors.motherNameBn}
              />
            </div>
            <div onBlur={() => handleNormalizeBlur('motherNameEn', true)}>
              <Input
                name="motherNameEn"
                label="Mother Name (English)"
                placeholder="e.g. Dazi Akter"
                val={form.motherNameEn}
                set={(v) => update('motherNameEn', v)}
                error={errors.motherNameEn}
              />
            </div>
            <Input
              name="motherNid"
              label="মাতার NID (১০/১৩/১৭ ডিজিট · ঐচ্ছিক)"
              inputMode="numeric"
              maxLength={17}
              placeholder="যেমন: 19981517086866715"
              val={form.motherNid}
              set={(v) => update('motherNid', v)}
              error={errors.motherNid}
            />
            {/* মাতার পেশা */}
            <div className="relative pt-1 w-full">
              <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">
                মাতার পেশা (ঐচ্ছিক)
              </label>
              <select
                name="motherOccupation"
                className="w-full p-4 bg-gray-50 rounded-xl font-bold outline-none border border-transparent focus:bg-white focus:ring-2 focus:ring-slate-900"
                value={form.motherOccupation}
                onChange={(e) => update('motherOccupation', e.target.value)}
              >
                <option value="">নির্বাচন করুন...</option>
                {form.motherOccupation && !MOTHER_OCCUPATIONS.includes(form.motherOccupation) && (
                  <option value={form.motherOccupation}>{form.motherOccupation}</option>
                )}
                {MOTHER_OCCUPATIONS.map((occ) => (
                  <option key={occ} value={occ}>{occ}</option>
                ))}
              </select>
            </div>

            <Input
              name="annualIncome"
              label="পারিবারিক বার্ষিক আয় (টাকা · ঐচ্ছিক)"
              inputMode="numeric"
              placeholder="যেমন: 50000"
              val={form.annualIncome}
              set={(v) => update('annualIncome', v)}
              error={errors.annualIncome}
            />

            <div className="h-px bg-slate-100 my-2" />

            <Input
              name="whatsappNumber"
              label="Mobile / WhatsApp (১১ ডিজিট)"
              type="tel"
              inputMode="numeric"
              maxLength={11}
              placeholder="যেমন: 01620904292"
              val={form.whatsappNumber}
              set={(v) => update('whatsappNumber', v)}
              error={errors.whatsappNumber}
            />

            {/* Emergency Contact: Relationship Select FIRST -> Locked Name for Father/Mother -> Phone */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Emergency Contact (জরুরি যোগাযোগ)</p>

              <div className="relative pt-1 w-full">
                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">সম্পর্ক (Relationship)</label>
                <select
                  name="emergencyRelationship"
                  className="w-full p-4 bg-white rounded-xl font-bold outline-none border border-slate-200"
                  value={form.emergencyRelationship}
                  onChange={(e) => update('emergencyRelationship', e.target.value)}
                >
                  <option value="Father">পিতা (Father)</option>
                  <option value="Mother">মাতা (Mother)</option>
                  <option value="Brother">ভাই (Brother)</option>
                  <option value="Uncle">চাচা / মামা (Uncle)</option>
                  <option value="Guardian">অন্যান্য অভিভাবক (Guardian)</option>
                </select>
              </div>

              <div className="relative w-full">
                <div className="flex items-center justify-between mb-1 ml-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase block">
                    জরুরি যোগাযোগের ব্যক্তির নাম
                  </label>
                  {isParentEmergency && (
                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                      <Lock size={10} /> অটো-সেট
                    </span>
                  )}
                </div>
                <input
                  name="emergencyContactName"
                  type="text"
                  disabled={isParentEmergency}
                  readOnly={isParentEmergency}
                  placeholder={isParentEmergency ? 'উপরে পিতা/মাতার নাম লিখুন' : 'যেমন: মোঃ আবুল বশর'}
                  value={form.emergencyContactName}
                  onChange={(e) => update('emergencyContactName', e.target.value)}
                  className={`w-full p-4 rounded-xl font-bold outline-none border transition-all ${
                    errors.emergencyContactName
                      ? 'bg-red-50 border-red-400 text-red-900'
                      : isParentEmergency
                      ? 'bg-slate-200/80 border-slate-200 text-slate-600 cursor-not-allowed'
                      : 'bg-white border-slate-200 text-slate-800 focus:border-[#060D1F]'
                  }`}
                />
                {errors.emergencyContactName && (
                  <p className="text-red-500 text-xs font-bold mt-1">{errors.emergencyContactName}</p>
                )}
              </div>

              <Input
                name="emergencyNumber"
                label="Emergency Phone (১১ ডিজিট)"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                placeholder="যেমন: 01829732830"
                val={form.emergencyNumber}
                set={(v) => update('emergencyNumber', v)}
                error={errors.emergencyNumber}
              />
            </div>

            <label className="flex items-center gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.hasLocalGuardian}
                onChange={(e) => setForm((p) => ({ ...p, hasLocalGuardian: e.target.checked }))}
                className="w-5 h-5 rounded-md accent-[#060D1F] shrink-0"
              />
              <div>
                <p className="text-sm font-black text-slate-800">স্থানীয় অভিভাবক আছে (ঐচ্ছিক)</p>
                <p className="text-[11px] font-semibold text-slate-400">পিতা-মাতা ছাড়া অন্য অভিভাবক থাকলে টিক দিন</p>
              </div>
            </label>

            {form.hasLocalGuardian && (
              <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100 space-y-3 animate-in fade-in duration-200">
                <Input
                  name="localGuardianName"
                  label="স্থানীয় অভিভাবকের নাম"
                  placeholder="যেমন: মোঃ আবুল বশর"
                  val={form.localGuardianName}
                  set={(v) => update('localGuardianName', v)}
                  error={errors.localGuardianName}
                />
                <Input
                  name="localGuardianRelation"
                  label="সম্পর্ক (যেমন: চাচা/মামা)"
                  placeholder="যেমন: চাচা"
                  val={form.localGuardianRelation}
                  set={(v) => update('localGuardianRelation', v)}
                  error={errors.localGuardianRelation}
                />
                <Input
                  name="localGuardianPhone"
                  label="মোবাইল নম্বর (১১ ডিজিট)"
                  type="tel"
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="যেমন: 01829732830"
                  val={form.localGuardianPhone}
                  set={(v) => update('localGuardianPhone', v)}
                  error={errors.localGuardianPhone}
                />
                <Input
                  name="localGuardianNid"
                  label="NID নম্বর (ঐচ্ছিক)"
                  inputMode="numeric"
                  maxLength={17}
                  placeholder="যেমন: 19991517086866716"
                  val={form.localGuardianNid}
                  set={(v) => update('localGuardianNid', v)}
                  error={errors.localGuardianNid}
                />
              </div>
            )}
          </div>
        )}

        {/* ==================== STEP 4: ADDRESS ==================== */}
        {step === 4 && (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-6 duration-300">
            <AddressCascadeBlock
              title="বর্তমান ঠিকানা"
              subtitle="Present Address"
              prefix=""
              form={form}
              errors={errors}
              geo={geo}
              geoSel={geoSel}
              geoLoading={geoLoading}
              geoError={geoError}
              onPickGeo={pickPresentGeo}
              onFieldChange={update}
              onFieldBlur={handleNormalizeBlur}
              onSelectHouseSuggestion={handleSelectHouseSuggestion}
              accent="emerald"
            />

            <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.sameAsPresent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((p) => ({ ...p, sameAsPresent: checked }));
                    if (checked) {
                      setErrors((prev) => {
                        const cleaned = { ...prev };
                        Object.keys(cleaned).forEach((key) => {
                          if (key.startsWith('perm')) delete cleaned[key];
                        });
                        return cleaned;
                      });
                    }
                  }}
                  className="w-5 h-5 rounded-md accent-[#060D1F] shrink-0"
                />
                <div>
                  <p className="text-sm font-black text-slate-800">স্থায়ী ও বর্তমান ঠিকানা একই</p>
                  <p className="text-[11px] font-semibold text-slate-400">আলাদা স্থায়ী ঠিকানা দিতে টিক তুলে দিন</p>
                </div>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${form.sameAsPresent ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'}`}>
                {form.sameAsPresent ? 'একই' : 'আলাদা'}
              </span>
            </label>

            {!form.sameAsPresent && (
              <div className="animate-in fade-in slide-in-from-top-4 duration-300">
                <AddressCascadeBlock
                  title="স্থায়ী ঠিকানা"
                  subtitle="Permanent Address"
                  prefix="perm"
                  form={form}
                  errors={errors}
                  geo={permGeo}
                  geoSel={permGeoSel}
                  geoLoading={permGeoLoading}
                  geoError={permGeoError}
                  onPickGeo={pickPermGeo}
                  onFieldChange={update}
                  onFieldBlur={handleNormalizeBlur}
                  onSelectHouseSuggestion={handleSelectHouseSuggestion}
                  accent="indigo"
                />
              </div>
            )}
          </div>
        )}

        {/* ==================== STEP 5: FEE, SIBLING & STATUS ==================== */}
        {step === 5 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-6 duration-300">
            <label className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.hasSibling}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((p) => ({
                      ...p,
                      hasSibling: checked,
                      siblingStudentCode: checked ? p.siblingStudentCode : '',
                      feeCategory: !checked && p.feeCategory === 'Sibling Waiver' ? 'Regular' : p.feeCategory
                    }));
                    if (!checked) setErrors((prev) => ({ ...prev, siblingStudentCode: '' }));
                  }}
                  className="w-5 h-5 rounded-md accent-[#060D1F] shrink-0"
                />
                <div>
                  <p className="text-sm font-black text-slate-800">মাদ্রাসায় ভাই বা বোন পড়ে?</p>
                  <p className="text-[11px] font-semibold text-slate-400">টিক দিলে ভাই/বোনের ১০ ডিজিটের আইডি দেওয়া বাধ্যতামূলক</p>
                </div>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${form.hasSibling ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-500'}`}>
                {form.hasSibling ? 'হ্যাঁ' : 'না'}
              </span>
            </label>

            {form.hasSibling && (
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2 animate-in fade-in duration-200">
                <Input
                  name="siblingStudentCode"
                  label="ভাই/বোনের স্টুডেন্ট আইডি (১০ ডিজিট · বাধ্যতামূলক)"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="যেমন: 2027090101"
                  val={form.siblingStudentCode}
                  set={(v) => update('siblingStudentCode', v)}
                  error={errors.siblingStudentCode}
                />
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Fee Details (বেতন ও ক্যাটাগরি)</p>
              <div className="relative pt-1 w-full">
                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1 block">Fee Category</label>
                <select
                  name="feeCategory"
                  className="w-full p-4 bg-white rounded-xl font-bold outline-none border border-slate-200"
                  value={form.feeCategory}
                  onChange={(e) => update('feeCategory', e.target.value)}
                >
                  <option value="Regular">Regular</option>
                  <option value="Sibling Waiver">Sibling Waiver</option>
                  <option value="Half Free">Half Free</option>
                  <option value="Full Free">Full Free</option>
                  <option value="Orphan">Orphan (এতিম)</option>
                </select>
              </div>
              <Input
                name="monthlyFee"
                label="Monthly Fee (মাসিক বেতন · টাকা)"
                inputMode="numeric"
                placeholder="যেমন: 0"
                val={form.monthlyFee}
                set={(v) => update('monthlyFee', v)}
                error={errors.monthlyFee}
              />
            </div>

            {isUpdate && isAdmin && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-3">
                <p className="text-[10px] font-black text-amber-800 uppercase tracking-widest">Student Status (Admin Only)</p>
                <select
                  name="status"
                  className="w-full p-4 bg-white rounded-xl font-bold outline-none border border-amber-200"
                  value={form.status}
                  onChange={(e) => update('status', e.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Transferred">Transferred (TC)</option>
                </select>
                {form.status !== 'Active' && (
                  <Input
                    name="statusReason"
                    label="স্ট্যাটাস পরিবর্তনের কারণ"
                    placeholder="যেমন: টিসি নিয়ে অন্য প্রতিষ্ঠানে ভর্তি"
                    val={form.statusReason}
                    set={(v) => update('statusReason', v)}
                    error={errors.statusReason}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== STEP 6: STUDENT PHOTO & FINAL SUMMARY ==================== */}
        {step === 6 && (
          <div className="animate-in fade-in zoom-in duration-300 py-2 space-y-5">
            <div name="imageUrl" className="w-full">
              <InlinePhotoCropper
                photoData={photoData}
                onUpdatePhoto={handlePhotoUpdate}
                disabled={saving}
                allowPhotoRemove={!isUpdate}
                error={typeof errors.imageUrl === 'string' ? errors.imageUrl : ''}
              />
            </div>
            {/* Official Summary Review Card before Final Submit */}
            <div className="w-full rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
                <span className="font-black text-slate-800 flex items-center gap-1.5">
                  <FileCheck2 size={15} className="text-emerald-600" /> চূড়ান্ত তথ্য সারসংক্ষেপ
                </span>
                <span className="font-mono text-[11px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                  ID: {form.studentId || 'N/A'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div><span className="text-slate-400 block">নাম (বাংলা):</span><b className="text-slate-800">{form.studentNameBn || '—'}</b></div>
                <div><span className="text-slate-400 block">শ্রেণি ও রোল:</span><b className="text-slate-800">{form.classBn || '—'} · রোল {form.roll || '—'}</b></div>
                <div><span className="text-slate-400 block">পিতার নাম:</span><b className="text-slate-800">{form.fatherNameBn || '—'}</b></div>
                <div><span className="text-slate-400 block">মোবাইল:</span><b className="font-mono text-slate-800">{form.whatsappNumber || '—'}</b></div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ==============================================================
          NAVIGATION FOOTER
         ============================================================== */}
      <div className="flex justify-between items-center px-5 py-4 bg-slate-50/70 border-t border-slate-200/70">
        <button
          id="formBackBtn"
          type="button"
          onClick={goBackStep}
          className={`font-bold px-5 py-3 rounded-2xl flex items-center gap-1.5 transition-colors ${
            step > 1 ? 'text-slate-600 bg-white border border-slate-200 hover:bg-slate-100' : 'text-red-500 hover:bg-red-50'
          }`}
        >
          {step > 1 ? <><ArrowLeft size={16} /> Back</> : 'Cancel'}
        </button>

        {step < TOTAL_STEPS ? (
          <button
            type="button"
            onClick={handleNext}
            className="bg-[#060D1F] hover:bg-slate-800 text-[#D4A843] px-7 py-3.5 rounded-2xl font-black flex items-center gap-2 shadow-lg shadow-slate-900/15 active:scale-95 transition-all"
          >
            Next <ArrowRight size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white px-8 py-3.5 rounded-2xl font-black flex items-center gap-2 shadow-xl shadow-emerald-600/25 disabled:opacity-60 active:scale-95 transition-all"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <>Submit <Check size={18} /></>}
          </button>
        )}
      </div>

      {/* Live QR Code Scanner Modal */}
      <QrScannerModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        onDetected={(scannedCode) => {
          setIsQrOpen(false);
          handleLegacyLookup(scannedCode);
        }}
      />
    </div>
  );
};

export default FullForm;
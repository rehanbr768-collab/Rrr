import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import jsQR from 'jsqr';
import QrScanner from 'qr-scanner';
import QRCode from 'qrcode';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Bell,
  Bike,
  Building2,
  Bus,
  Camera,
  Car,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Delete,
  Download,
  Droplets,
  Eye,
  EyeOff,
  FileCheck2,
  Flame,
  Gift,
  HandCoins,
  HeartPulse,
  HelpCircle,
  History,
  Home,
  ImagePlus,
  Landmark,
  Lightbulb,
  Lock,
  LogIn,
  LogOut,
  MessageSquareText,
  Pause,
  Play,
  QrCode,
  Receipt,
  RefreshCw,
  Repeat,
  ScanLine,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  TrainFront,
  Trash2,
  TrendingUp,
  Tv,
  Umbrella,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  sanitizeFirestoreId,
  testFirestoreConnection,
} from './firebase';

type SoundLang = 'en' | 'hi';
type BottomTab = 'home' | 'search' | 'alerts' | 'history';
type SipFrequency = 'weekly' | 'monthly';
type BankAccountId = 'sbi' | 'hdfc' | 'wallet';

interface BankAccount {
  id: BankAccountId;
  bankName: string;
  last4: string;
  ifsc: string;
  balance: number;
}

interface WalletTransaction {
  id: string;
  txRef: string;
  direction: 'sent' | 'received';
  counterpartyName: string;
  counterpartyId: string;
  ownName: string;
  ownId: string;
  accountLabel: string;
  amount: number;
  note: string;
  category: 'transfer' | 'sip' | 'gold' | 'loan_credit' | 'loan_repay' | 'bill' | 'insurance' | 'travel' | 'reward';
  smsMessage: string;
  source: 'local' | 'firebase';
  createdAtMs: number;
}

interface CloudTransferDoc {
  id: string;
  txRef: string;
  customerUid: string;
  customerDemoId: string;
  customerName: string;
  shopkeeperUid: string;
  shopkeeperDemoId: string;
  shopkeeperName: string;
  amount: number;
  note: string;
  isDemo: true;
  status: 'sent' | 'received';
  createdAtMs: number;
}

interface LocalLoanItem {
  id: string;
  title: string;
  category: string;
  principal: number;
  remainingAmount: number;
  status: 'active' | 'repaid';
  createdAtMs: number;
}

interface SipPlanItem {
  id: string;
  fundName: string;
  amount: number;
  frequency: SipFrequency;
  active: boolean;
  totalInvested: number;
  installmentsPaid: number;
  nextRunMs: number;
  createdAtMs: number;
}

interface ScratchCardItem {
  id: string;
  title: string;
  amount: number;
  scratched: boolean;
  createdAtMs: number;
}

interface InsurancePolicyItem {
  id: string;
  type: string;
  planName: string;
  premium: number;
  coverAmount: string;
  validUntil: string;
  createdAtMs: number;
}

interface TravelTicketItem {
  id: string;
  mode: string;
  route: string;
  amount: number;
  pnr: string;
  createdAtMs: number;
}

interface DirectoryLookupMatch {
  demoId: string;
  ownerUid: string;
  displayName: string;
}

interface PendingPinAction {
  title: string;
  subtitle: string;
  amountLabel?: string;
  onVerified: () => void | Promise<void>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const STORAGE_KEY = 'paypulse_superapp_state_v4';
const ANNOUNCED_IDS_KEY = 'paypulse_announced_ids_v4';
const GOLD_RATE_PER_GRAM = 7450;

const MUTUAL_FUNDS = [
  { name: 'HDFC Mid-Cap Opportunities', cagr: '22.4% p.a.', minSip: 100 },
  { name: 'Parag Parikh Flexi Cap Fund', cagr: '19.8% p.a.', minSip: 100 },
  { name: 'SBI Nifty 50 Index Direct', cagr: '15.2% p.a.', minSip: 100 },
  { name: 'Nippon India Small Cap', cagr: '25.1% p.a.', minSip: 200 },
];

const QUICK_CONTACTS = [
  { name: 'Aarav Sharma', id: '9876543210' },
  { name: 'Priya Store', id: 'priyastore_upi' },
  { name: 'Rahul Kirana', id: 'rahul_kirana' },
  { name: 'Ananya Verma', id: '9811223344' },
];

const RECHARGE_PLANS = [
  { price: 239, validity: '28 Days', data: '1.5 GB/Day · Unlimited Calls' },
  { price: 299, validity: '28 Days', data: '2 GB/Day · Unlimited 5G' },
  { price: 666, validity: '84 Days', data: '1.5 GB/Day · Unlimited Calls' },
  { price: 799, validity: '84 Days', data: '2 GB/Day · Unlimited 5G' },
];

const INSURANCE_PLANS = [
  { type: 'Bike Insurance', plan: 'Third-Party + Own Damage', premium: 749, cover: '₹15 Lakh PA', icon: Bike },
  { type: 'Car Insurance', plan: 'Comprehensive Zero Dep', premium: 2499, cover: '₹5 Lakh IDV', icon: Car },
  { type: 'Health Care', plan: 'Family Floater Shield', premium: 999, cover: '₹5 Lakh Cover', icon: HeartPulse },
  { type: 'Term Life', plan: 'Pure Protection Plan', premium: 599, cover: '₹50 Lakh Cover', icon: Umbrella },
];

function formatINR(value: number): string {
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(epochMs: number): string {
  return new Date(epochMs).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatShortDate(epochMs: number): string {
  return new Date(epochMs).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function normalizePayId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
}

function isValidPayId(id: string): boolean {
  return /^[a-z0-9_-]{3,32}$/.test(id);
}

function buildDefaultPayId(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) % 900000;
  }
  const suffix = String(100000 + Math.abs(hash)).slice(0, 6);
  return `pay_${suffix}`;
}

function parseQrPayload(rawText: string): { payId: string; label: string } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (
    trimmed.toLowerCase().startsWith('rehandemo://') ||
    trimmed.toLowerCase().startsWith('paypulse://') ||
    trimmed.toLowerCase().startsWith('upi://')
  ) {
    try {
      const normalized = trimmed.replace(/^(rehandemo|paypulse|upi):\/\//i, 'https://paypulse.local/');
      const url = new URL(normalized);
      const idParam = normalizePayId(
        url.searchParams.get('id') || url.searchParams.get('pa')?.split('@')[0] || ''
      );
      const nameParam = (url.searchParams.get('name') || url.searchParams.get('pn') || '').trim();
      if (isValidPayId(idParam)) {
        return { payId: idParam, label: nameParam || idParam };
      }
    } catch {
      // Fallback
    }
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { demoId?: string; id?: string; name?: string };
      const candidate = normalizePayId(parsed.demoId || parsed.id || '');
      if (isValidPayId(candidate)) {
        return { payId: candidate, label: (parsed.name || candidate).trim() };
      }
    } catch {
      // Fallback
    }
  }

  const beforeAt = trimmed.includes('@') ? trimmed.split('@')[0] : trimmed;
  const direct = normalizePayId(beforeAt);
  if (isValidPayId(direct)) {
    return { payId: direct, label: direct };
  }
  return null;
}

function playPaymentTone(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + 0.24);
    });
  } catch {
    // Ignore audio error
  }
}

function speakSoundbox(amount: number, lang: SoundLang, soundEnabled: boolean): void {
  if (!soundEnabled) return;
  playPaymentTone();
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    // Ignore vibration
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  const formattedAmt = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  const text =
    lang === 'hi'
      ? `PayPulse demo par ${formattedAmt} rupaye prapt hue.`
      : `Demo payment received, ${formattedAmt} rupees on PayPulse.`;

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    window.setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 0.96;
      utterance.pitch = 1.02;
      utterance.volume = 1;
      const voices = synth.getVoices();
      const match =
        voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en-in')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en'));
      if (match) utterance.voice = match;
      synth.speak(utterance);
    }, 180);
  } catch {
    // Optional TTS
  }
}

function PayPulseMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ppMarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6B28B5" />
          <stop offset="100%" stopColor="#4C1D82" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="url(#ppMarkGrad)" />
      <g fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round">
        <path d="M168 374V146h92c54 0 88 31 88 78s-34 78-88 78h-92" strokeWidth="46" />
        <path d="M324 342c24-18 40-46 44-78" strokeWidth="26" opacity="0.88" />
        <path d="M366 378c34-26 56-68 60-114" strokeWidth="22" opacity="0.6" />
      </g>
    </svg>
  );
}

function EmptyHistoryIllustration() {
  return (
    <svg viewBox="0 0 220 170" className="w-44 h-36 mx-auto" aria-hidden="true">
      <ellipse cx="110" cy="96" rx="82" ry="52" fill="#E8EEFD" />
      <rect x="68" y="34" width="76" height="96" rx="12" fill="#8AA6FA" />
      <rect x="122" y="34" width="16" height="28" rx="6" fill="#2A1D6D" />
      <rect x="82" y="54" width="32" height="6" rx="3" fill="#3751B5" opacity="0.65" />
      <rect x="82" y="68" width="44" height="6" rx="3" fill="#3751B5" opacity="0.55" />
      <rect x="82" y="82" width="26" height="6" rx="3" fill="#3751B5" opacity="0.45" />
      <path d="M56 108 l4 8 l8 4 l-8 4 l-4 8 l-4 -8 l-8 -4 l8 -4 z" fill="#F5B43B" />
      <path d="M168 28 l3 5 l5 3 l-5 3 l-3 5 l-3 -5 l-5 -3 l5 -3 z" fill="#7D98F8" />
      <g transform="translate(108, 62)">
        <circle cx="28" cy="28" r="24" fill="#FDE6A8" fillOpacity="0.45" stroke="#1E1747" strokeWidth="4" />
        <circle cx="28" cy="28" r="21" fill="none" stroke="#F4A836" strokeWidth="5" />
        <path d="M45 45 L68 68" stroke="#1E1747" strokeWidth="10" strokeLinecap="round" />
        <path d="M46 46 L68 68" stroke="#F6B94E" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: Boolean(deferredPrompt), isInstalled, install };
}

function PWAInstallButton() {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  if (isInstalled || !isInstallable) return null;

  return (
    <button
      type="button"
      onClick={() => void install()}
      className="h-8 px-2.5 rounded-lg bg-white text-[#5F259F] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-purple-50 transition-colors shrink-0"
    >
      <Download className="w-3.5 h-3.5" />
      <span>Install</span>
    </button>
  );
}

function QrScannerModal({
  isOpen,
  onClose,
  onScanned,
}: {
  isOpen: boolean;
  onClose: () => void;
  onScanned: (payId: string, label: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [scanError, setScanError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setScanError('');
    setManualCode('');
    let cancelled = false;

    const startCamera = async () => {
      if (!videoRef.current) return;
      try {
        const scanner = new QrScanner(
          videoRef.current,
          (result) => {
            if (cancelled) return;
            const parsed = parseQrPayload(result.data);
            if (parsed) {
              scanner.stop();
              onScanned(parsed.payId, parsed.label);
            } else {
              setScanError('Scanned QR is not a valid PayPulse ID.');
            }
          },
          {
            returnDetailedScanResult: true,
            preferredCamera: 'environment',
            highlightScanRegion: true,
          }
        );
        scannerRef.current = scanner;
        await scanner.start();
        if (!cancelled) setCameraActive(true);
      } catch {
        if (!cancelled) {
          setCameraActive(false);
          setScanError('Camera unavailable. Upload a QR photo or type UPI / Pay ID below.');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      scannerRef.current?.stop();
      scannerRef.current?.destroy();
      scannerRef.current = null;
      setCameraActive(false);
    };
  }, [isOpen, onScanned]);

  if (!isOpen) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = imgUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setScanError('No QR code detected in this image.');
        return;
      }
      const parsed = parseQrPayload(decoded.data);
      if (!parsed) {
        setScanError('QR image does not contain a valid ID.');
        return;
      }
      onScanned(parsed.payId, parsed.label);
    } catch {
      setScanError('Could not read QR code from selected image.');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Any QR"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
      >
        <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ScanLine className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-bold">Scan any Demo QR</h3>
              <p className="text-[11px] text-purple-200">PayPulse Demo · 2-Phone QR</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-1.5 rounded-lg hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-square max-h-64 mx-auto flex items-center justify-center border-2 border-[#5F259F]/50">
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            <div className="pointer-events-none absolute inset-4 border-2 border-purple-400/70 rounded-2xl overflow-hidden">
              <div className="h-0.5 w-full bg-purple-400 shadow-[0_0_12px_#c084fc] animate-phonepe-scan" />
            </div>
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-slate-300 text-xs bg-slate-950/75">
                <QrCode className="w-10 h-10 text-purple-300 mb-2" />
                <p>Point camera at any PayPulse Demo QR code</p>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-11 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-[#5F259F] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <ImagePlus className="w-4 h-4" />
            <span>Upload QR from Gallery</span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseQrPayload(manualCode);
              if (!parsed) {
                setScanError('Enter a valid Mobile / Pay ID (3-32 chars).');
                return;
              }
              onScanned(parsed.payId, parsed.label);
            }}
            className="flex items-center gap-2 pt-1"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => {
                setManualCode(e.target.value);
                setScanError('');
              }}
              placeholder="Or type Mobile / UPI ID"
              className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#5F259F]"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[#5F259F] hover:bg-[#4C1D82] text-white text-xs font-semibold shrink-0"
            >
              Proceed
            </button>
          </form>

          {scanError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {scanError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F5F8] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-purple-200 p-6 space-y-3 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Something went wrong</h2>
            <p className="text-xs text-slate-600 font-mono break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-10 rounded-xl bg-[#5F259F] text-white text-xs font-semibold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface StoredWalletState {
  displayName: string;
  localPayId: string;
  upiPin: string;
  sbiBalance: number;
  hdfcBalance: number;
  walletBalance: number;
  goldGrams: number;
  soundEnabled: boolean;
  soundLang: SoundLang;
  localTransactions: WalletTransaction[];
  localLoans: LocalLoanItem[];
  sipPlans: SipPlanItem[];
  scratchCards: ScratchCardItem[];
  policies: InsurancePolicyItem[];
  tickets: TravelTicketItem[];
}

function loadStoredWallet(): StoredWalletState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<StoredWalletState>;
      return {
        displayName: p.displayName || 'Rehan',
        localPayId: p.localPayId || 'rehan_pay',
        upiPin: typeof p.upiPin === 'string' && /^\d{4}$/.test(p.upiPin) ? p.upiPin : '1234',
        sbiBalance: typeof p.sbiBalance === 'number' ? p.sbiBalance : 25000,
        hdfcBalance: typeof p.hdfcBalance === 'number' ? p.hdfcBalance : 15000,
        walletBalance: typeof p.walletBalance === 'number' ? p.walletBalance : 1500,
        goldGrams: typeof p.goldGrams === 'number' ? p.goldGrams : 0,
        soundEnabled: typeof p.soundEnabled === 'boolean' ? p.soundEnabled : true,
        soundLang: p.soundLang === 'en' ? 'en' : 'hi',
        localTransactions: Array.isArray(p.localTransactions) ? p.localTransactions : [],
        localLoans: Array.isArray(p.localLoans) ? p.localLoans : [],
        sipPlans: Array.isArray(p.sipPlans) ? p.sipPlans : [],
        scratchCards: Array.isArray(p.scratchCards) ? p.scratchCards : [],
        policies: Array.isArray(p.policies) ? p.policies : [],
        tickets: Array.isArray(p.tickets) ? p.tickets : [],
      };
    }
  } catch {
    // Ignore storage error
  }
  return {
    displayName: 'Rehan',
    localPayId: 'rehan_pay',
    upiPin: '1234',
    sbiBalance: 25000,
    hdfcBalance: 15000,
    walletBalance: 1500,
    goldGrams: 0,
    soundEnabled: true,
    soundLang: 'hi',
    localTransactions: [],
    localLoans: [],
    sipPlans: [],
    scratchCards: [
      {
        id: 'welcome_card',
        title: 'Welcome PayPulse Demo Reward',
        amount: 50,
        scratched: false,
        createdAtMs: Date.now(),
      },
    ],
    policies: [],
    tickets: [],
  };
}

function App() {
  const initial = useMemo(() => loadStoredWallet(), []);

  // Optional Firebase Auth for 2-Phone Real-Time Sync
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [cloudSynced, setCloudSynced] = useState(false);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Wallet & Accounts State
  const [activeTab, setActiveTab] = useState<BottomTab>('home');
  const [promoSlide, setPromoSlide] = useState<0 | 1>(0);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [payId, setPayId] = useState(initial.localPayId);
  const [upiPin, setUpiPin] = useState(initial.upiPin);
  const [sbiBalance, setSbiBalance] = useState<number>(initial.sbiBalance);
  const [hdfcBalance, setHdfcBalance] = useState<number>(initial.hdfcBalance);
  const [walletBalance, setWalletBalance] = useState<number>(initial.walletBalance);
  const [goldGrams, setGoldGrams] = useState<number>(initial.goldGrams);
  const [revealedBank, setRevealedBank] = useState<BankAccountId | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initial.soundEnabled);
  const [soundLang, setSoundLang] = useState<SoundLang>(initial.soundLang);

  // Collections
  const [localTransactions, setLocalTransactions] = useState<WalletTransaction[]>(
    initial.localTransactions
  );
  const [cloudSentTransfers, setCloudSentTransfers] = useState<CloudTransferDoc[]>([]);
  const [cloudReceivedTransfers, setCloudReceivedTransfers] = useState<CloudTransferDoc[]>([]);
  const [loans, setLoans] = useState<LocalLoanItem[]>(initial.localLoans);
  const [sipPlans, setSipPlans] = useState<SipPlanItem[]>(initial.sipPlans);
  const [scratchCards, setScratchCards] = useState<ScratchCardItem[]>(initial.scratchCards);
  const [policies, setPolicies] = useState<InsurancePolicyItem[]>(initial.policies);
  const [tickets, setTickets] = useState<TravelTicketItem[]>(initial.tickets);

  // Modals / Sheets
  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [paySheetMode, setPaySheetMode] = useState<'mobile' | 'upi' | 'self' | 'split'>('upi');
  const [selectedPayAccount, setSelectedPayAccount] = useState<BankAccountId>('sbi');
  const [myQrSheetOpen, setMyQrSheetOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [loanSheetOpen, setLoanSheetOpen] = useState(false);
  const [sipSheetOpen, setSipSheetOpen] = useState(false);
  const [goldSheetOpen, setGoldSheetOpen] = useState(false);
  const [billSheetOpen, setBillSheetOpen] = useState<string | null>(null);
  const [allBillsSheetOpen, setAllBillsSheetOpen] = useState(false);
  const [insuranceSheetOpen, setInsuranceSheetOpen] = useState(false);
  const [travelSheetOpen, setTravelSheetOpen] = useState(false);
  const [guideSheetOpen, setGuideSheetOpen] = useState(false);
  const [balanceSheetOpen, setBalanceSheetOpen] = useState(false);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [rewardsSheetOpen, setRewardsSheetOpen] = useState(false);
  const [referSheetOpen, setReferSheetOpen] = useState(false);

  // Authentic PhonePe 4-Digit UPI PIN Modal
  const [pendingPinAction, setPendingPinAction] = useState<PendingPinAction | null>(null);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');

  // Profile Edit State
  const [regNameDraft, setRegNameDraft] = useState(initial.displayName);
  const [regPayIdDraft, setRegPayIdDraft] = useState(initial.localPayId);
  const [regPinDraft, setRegPinDraft] = useState(initial.upiPin);
  const [regSaving, setRegSaving] = useState(false);
  const [regFeedback, setRegFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const registeredCloudIdRef = useRef('');

  // Pay Form State
  const [targetPayId, setTargetPayId] = useState('');
  const [targetDisplayLabel, setTargetDisplayLabel] = useState('');
  const [bankIfscInput, setBankIfscInput] = useState('SBIN0004821');
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [lookupMatch, setLookupMatch] = useState<DirectoryLookupMatch | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [paymentSuccessModal, setPaymentSuccessModal] = useState<WalletTransaction | null>(null);
  const [sharedReceiptNotice, setSharedReceiptNotice] = useState(false);

  // Receive QR & Incoming Real-Time Alert
  const [myQrDataUrl, setMyQrDataUrl] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [incomingAlertModal, setIncomingAlertModal] = useState<WalletTransaction | null>(null);
  const [latestIncomingBanner, setLatestIncomingBanner] = useState<WalletTransaction | null>(null);

  // Forms: Loans, SIP, Gold, Bills, Travel, Insurance
  const [loanTitleInput, setLoanTitleInput] = useState('Personal Instant Loan');
  const [loanCategoryInput, setLoanCategoryInput] = useState('Personal Loan');
  const [loanAmountInput, setLoanAmountInput] = useState('2000');
  const [repayAmountMap, setRepayAmountMap] = useState<Record<string, string>>({});
  const [loanFeedback, setLoanFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [sipFundInput, setSipFundInput] = useState(MUTUAL_FUNDS[0].name);
  const [sipAmountInput, setSipAmountInput] = useState('500');
  const [sipFreqInput, setSipFreqInput] = useState<SipFrequency>('monthly');
  const [sipFeedback, setSipFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [goldRupeeInput, setGoldRupeeInput] = useState('500');
  const [goldFeedback, setGoldFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [billNumberInput, setBillNumberInput] = useState('');
  const [billOperatorInput, setBillOperatorInput] = useState('Jio Prepaid');
  const [billAmountInput, setBillAmountInput] = useState('299');
  const [billFeedback, setBillFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [walletTopupInput, setWalletTopupInput] = useState('500');

  const [travelMode, setTravelMode] = useState<'Metro' | 'Bus' | 'Train' | 'Flight'>('Metro');
  const [travelFrom, setTravelFrom] = useState('Rajiv Chowk');
  const [travelTo, setTravelTo] = useState('Hauz Khas');
  const [travelFare, setTravelFare] = useState('60');
  const [travelFeedback, setTravelFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [insuranceFeedback, setInsuranceFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  // Self transfer state
  const [selfFrom, setSelfFrom] = useState<'sbi' | 'hdfc'>('sbi');
  const [selfTo, setSelfTo] = useState<'hdfc' | 'sbi' | 'wallet'>('hdfc');

  // Search & History
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<
    'all' | 'received' | 'sent' | 'invest' | 'loans' | 'bills'
  >('all');
  const [historySearch, setHistorySearch] = useState('');
  const [checkedTx, setCheckedTx] = useState<WalletTransaction | null>(null);

  const announcedIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = localStorage.getItem(ANNOUNCED_IDS_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return new Set(arr.filter((x): x is string => typeof x === 'string'));
        }
      } catch {
        // Ignore
      }
      return new Set<string>();
    })()
  );

  const soundEnabledRef = useRef(soundEnabled);
  const soundLangRef = useRef(soundLang);
  const sbiBalanceRef = useRef(sbiBalance);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundLangRef.current = soundLang;
  }, [soundLang]);

  useEffect(() => {
    sbiBalanceRef.current = sbiBalance;
  }, [sbiBalance]);

  const bankAccounts: BankAccount[] = useMemo(
    () => [
      { id: 'sbi', bankName: 'SBI Demo Bank', last4: '4821', ifsc: 'SBIN0004821', balance: sbiBalance },
      { id: 'hdfc', bankName: 'HDFC Demo Bank', last4: '7309', ifsc: 'HDFC0001120', balance: hdfcBalance },
      { id: 'wallet', bankName: 'PayPulse Wallet', last4: 'DEMO', ifsc: 'WALLET', balance: walletBalance },
    ],
    [sbiBalance, hdfcBalance, walletBalance]
  );

  const getAccountBalance = useCallback(
    (acct: BankAccountId) => {
      if (acct === 'hdfc') return hdfcBalance;
      if (acct === 'wallet') return walletBalance;
      return sbiBalance;
    },
    [sbiBalance, hdfcBalance, walletBalance]
  );

  const getAccountLabel = (acct: BankAccountId) => {
    if (acct === 'hdfc') return 'HDFC Demo •• 7309';
    if (acct === 'wallet') return 'PayPulse Wallet';
    return 'SBI Demo •• 4821';
  };

  const syncPrimaryBalanceToCloud = (nextSbi: number) => {
    if (!authUser) return;
    void updateDoc(doc(db, 'demoUsers', authUser.uid), {
      demoBalance: nextSbi,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const adjustAccountBalance = (acct: BankAccountId, delta: number) => {
    if (acct === 'hdfc') {
      setHdfcBalance((b) => Math.max(0, Math.round((b + delta) * 100) / 100));
    } else if (acct === 'wallet') {
      setWalletBalance((b) => Math.max(0, Math.round((b + delta) * 100) / 100));
    } else {
      setSbiBalance((b) => {
        const next = Math.max(0, Math.round((b + delta) * 100) / 100);
        syncPrimaryBalanceToCloud(next);
        return next;
      });
    }
  };

  // Persist local wallet state
  useEffect(() => {
    try {
      const payload: StoredWalletState = {
        displayName,
        localPayId: payId,
        upiPin,
        sbiBalance,
        hdfcBalance,
        walletBalance,
        goldGrams,
        soundEnabled,
        soundLang,
        localTransactions: localTransactions.slice(0, 150),
        localLoans: loans.slice(0, 50),
        sipPlans: sipPlans.slice(0, 30),
        scratchCards: scratchCards.slice(0, 30),
        policies: policies.slice(0, 30),
        tickets: tickets.slice(0, 30),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota
    }
  }, [
    displayName,
    payId,
    upiPin,
    sbiBalance,
    hdfcBalance,
    walletBalance,
    goldGrams,
    soundEnabled,
    soundLang,
    localTransactions,
    loans,
    sipPlans,
    scratchCards,
    policies,
    tickets,
  ]);

  const markAnnouncedId = useCallback((id: string) => {
    announcedIdsRef.current.add(id);
    try {
      const compact = Array.from(announcedIdsRef.current).slice(-250);
      localStorage.setItem(ANNOUNCED_IDS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore
    }
  }, []);

  // Online / Connectivity Check
  useEffect(() => {
    void testFirestoreConnection();
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Automated Recurring SIP Scheduler
  useEffect(() => {
    const processDueSips = () => {
      const now = Date.now();
      let currentBal = sbiBalanceRef.current;
      let changed = false;
      const newTxList: WalletTransaction[] = [];

      const updatedPlans = sipPlans.map((plan) => {
        if (!plan.active || now < plan.nextRunMs) return plan;
        if (currentBal < plan.amount) return plan;
        const intervalMs = plan.frequency === 'weekly' ? 7 * 86400000 : 30 * 86400000;
        currentBal = Math.round((currentBal - plan.amount) * 100) / 100;
        changed = true;
        const txRef = `SIP${String(now).slice(-8)}`;
        newTxList.push({
          id: `sip_${now}_${plan.id}`,
          txRef,
          direction: 'sent',
          counterpartyName: plan.fundName,
          counterpartyId: `${plan.frequency.toUpperCase()} AUTO-SIP`,
          ownName: displayName,
          ownId: payId,
          accountLabel: 'SBI Demo •• 4821',
          amount: plan.amount,
          note: `Auto-SIP Installment #${plan.installmentsPaid + 1}`,
          category: 'sip',
          smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(
            plan.amount
          )} for Mutual Fund Auto-SIP (${plan.fundName}). Ref ${txRef}.`,
          source: 'local',
          createdAtMs: now,
        });
        return {
          ...plan,
          totalInvested: Math.round((plan.totalInvested + plan.amount) * 100) / 100,
          installmentsPaid: plan.installmentsPaid + 1,
          nextRunMs: now + intervalMs,
        };
      });

      if (changed) {
        setSipPlans(updatedPlans);
        setSbiBalance(currentBal);
        syncPrimaryBalanceToCloud(currentBal);
        setLocalTransactions((prev) => [...newTxList, ...prev]);
        setUnreadAlerts((c) => c + newTxList.length);
      }
    };

    processDueSips();
    const id = window.setInterval(processDueSips, 15000);
    return () => window.clearInterval(id);
  }, [sipPlans, displayName, payId]);

  // Optional Firebase Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthError('');
      if (!user) {
        setCloudSynced(false);
        setCloudSentTransfers([]);
        setCloudReceivedTransfers([]);
        registeredCloudIdRef.current = '';
        return;
      }

      try {
        const userRef = doc(db, 'demoUsers', user.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const d = userSnap.data();
          const loadedName = String(d.displayName || user.displayName || 'Rehan').slice(0, 60);
          const loadedId = normalizePayId(String(d.demoId || buildDefaultPayId(user.uid)));
          const loadedBal =
            typeof d.demoBalance === 'number' ? d.demoBalance : sbiBalanceRef.current;

          setDisplayName(loadedName);
          setPayId(loadedId);
          setSbiBalance(loadedBal);
          setRegNameDraft(loadedName);
          setRegPayIdDraft(loadedId);
          registeredCloudIdRef.current = loadedId;

          const dirRef = doc(db, 'demoDirectory', loadedId);
          const dirSnap = await getDoc(dirRef);
          if (!dirSnap.exists()) {
            await setDoc(dirRef, {
              demoId: loadedId,
              ownerUid: user.uid,
              role: 'customer',
              displayName: loadedName,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          const initName = (user.displayName || displayName || 'Rehan').slice(0, 60);
          let initId = buildDefaultPayId(user.uid);
          const checkDir = await getDoc(doc(db, 'demoDirectory', initId));
          if (checkDir.exists() && checkDir.data()?.ownerUid !== user.uid) {
            initId = `${initId}_${user.uid.slice(0, 4).toLowerCase()}`.slice(0, 32);
          }

          await setDoc(doc(db, 'demoDirectory', initId), {
            demoId: initId,
            ownerUid: user.uid,
            role: 'customer',
            displayName: initName,
            updatedAt: serverTimestamp(),
          });

          await setDoc(userRef, {
            ownerUid: user.uid,
            role: 'customer',
            displayName: initName,
            demoId: initId,
            demoBalance: sbiBalanceRef.current,
            soundEnabled: soundEnabledRef.current,
            soundLang: soundLangRef.current,
            updatedAt: serverTimestamp(),
          });

          setDisplayName(initName);
          setPayId(initId);
          setRegNameDraft(initName);
          setRegPayIdDraft(initId);
          registeredCloudIdRef.current = initId;
        }
        setCloudSynced(true);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Firebase sync error.');
      }
    });

    return () => unsub();
  }, []);

  // Cloud Sent Listener
  useEffect(() => {
    if (!authUser) return;
    const q = query(
      collection(db, 'demoTransfers'),
      where('customerUid', '==', authUser.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: CloudTransferDoc[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            txRef: String(d.txRef || docSnap.id),
            customerUid: String(d.customerUid || ''),
            customerDemoId: String(d.customerDemoId || ''),
            customerName: String(d.customerName || 'Sender'),
            shopkeeperUid: String(d.shopkeeperUid || ''),
            shopkeeperDemoId: String(d.shopkeeperDemoId || ''),
            shopkeeperName: String(d.shopkeeperName || 'Receiver'),
            amount: Number(d.amount || 0),
            note: String(d.note || ''),
            isDemo: true,
            status: d.status === 'received' ? 'received' : 'sent',
            createdAtMs: Number(d.createdAtMs || 0),
          });
        });
        setCloudSentTransfers(list);
      },
      (err) => console.warn('Cloud sent listener error:', err)
    );
    return () => unsub();
  }, [authUser]);

  // Cloud Incoming Listener + Automatic Phone 2 Notification & Soundbox
  useEffect(() => {
    if (!authUser) return;
    const q = query(
      collection(db, 'demoTransfers'),
      where('shopkeeperUid', '==', authUser.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: CloudTransferDoc[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const item: CloudTransferDoc = {
            id: docSnap.id,
            txRef: String(d.txRef || docSnap.id),
            customerUid: String(d.customerUid || ''),
            customerDemoId: String(d.customerDemoId || ''),
            customerName: String(d.customerName || 'Sender'),
            shopkeeperUid: String(d.shopkeeperUid || ''),
            shopkeeperDemoId: String(d.shopkeeperDemoId || ''),
            shopkeeperName: String(d.shopkeeperName || 'Receiver'),
            amount: Number(d.amount || 0),
            note: String(d.note || ''),
            isDemo: true,
            status: d.status === 'received' ? 'received' : 'sent',
            createdAtMs: Number(d.createdAtMs || 0),
          };
          list.push(item);

          if (d.status === 'sent' && !announcedIdsRef.current.has(docSnap.id)) {
            markAnnouncedId(docSnap.id);

            void updateDoc(doc(db, 'demoTransfers', docSnap.id), {
              status: 'received',
              receivedAt: serverTimestamp(),
              receivedByUid: authUser.uid,
            })
              .then(() => {
                const nextBal = Math.round((sbiBalanceRef.current + item.amount) * 100) / 100;
                setSbiBalance(nextBal);
                void updateDoc(doc(db, 'demoUsers', authUser.uid), {
                  demoBalance: nextBal,
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              })
              .catch((err) => console.warn('Acknowledge error:', err));

            const walletTx: WalletTransaction = {
              id: item.id,
              txRef: item.txRef,
              direction: 'received',
              counterpartyName: item.customerName,
              counterpartyId: item.customerDemoId,
              ownName: item.shopkeeperName,
              ownId: item.shopkeeperDemoId,
              accountLabel: 'SBI Demo •• 4821',
              amount: item.amount,
              note: item.note,
              category: 'transfer',
              smsMessage: `[DEMO] A/C XX4821 credited by ${formatINR(item.amount)} from ${
                item.customerName
              } (${item.customerDemoId}). Ref ${item.txRef}.`,
              source: 'firebase',
              createdAtMs: item.createdAtMs,
            };

            setIncomingAlertModal(walletTx);
            setLatestIncomingBanner(walletTx);
            setUnreadAlerts((c) => c + 1);
            speakSoundbox(item.amount, soundLangRef.current, soundEnabledRef.current);
          }
        });
        setCloudReceivedTransfers(list);
      },
      (err) => console.warn('Cloud incoming listener error:', err)
    );
    return () => unsub();
  }, [authUser, markAnnouncedId]);

  // QR Generator
  useEffect(() => {
    if (!payId) return;
    const payload = `REHANDEMO://pay?id=${encodeURIComponent(payId)}&name=${encodeURIComponent(
      displayName || 'PayPulse User'
    )}`;
    void QRCode.toDataURL(payload, {
      width: 280,
      margin: 2,
      color: { dark: '#4C1D82', light: '#FFFFFF' },
    })
      .then((url) => setMyQrDataUrl(url))
      .catch(() => setMyQrDataUrl(''));
  }, [payId, displayName]);

  // Directory Lookup
  useEffect(() => {
    if (!authUser) {
      setLookupMatch(null);
      setLookupBusy(false);
      return;
    }
    const cleaned = normalizePayId(targetPayId.split('@')[0] || targetPayId);
    if (!isValidPayId(cleaned)) {
      setLookupMatch(null);
      setLookupBusy(false);
      return;
    }
    let cancelled = false;
    setLookupBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db, 'demoDirectory', cleaned));
        if (cancelled) return;
        if (snap.exists()) {
          const d = snap.data();
          setLookupMatch({
            demoId: String(d.demoId || cleaned),
            ownerUid: String(d.ownerUid || ''),
            displayName: String(d.displayName || cleaned),
          });
        } else {
          setLookupMatch(null);
        }
      } catch {
        if (!cancelled) setLookupMatch(null);
      } finally {
        if (!cancelled) setLookupBusy(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authUser, targetPayId]);

  const requestPinApproval = (action: PendingPinAction) => {
    setPinEntry('');
    setPinError('');
    setPendingPinAction(action);
  };

  const handlePinDigit = (digit: string) => {
    if (!pendingPinAction) return;
    setPinError('');
    const next = (pinEntry + digit).slice(0, 4);
    setPinEntry(next);
    if (next.length === 4) {
      if (next === upiPin) {
        const act = pendingPinAction;
        setPendingPinAction(null);
        setPinEntry('');
        void act.onVerified();
      } else {
        setPinError(`Incorrect UPI PIN (Demo PIN: ${upiPin})`);
        window.setTimeout(() => setPinEntry(''), 420);
      }
    }
  };

  const awardScratchCardIfEligible = (amount: number) => {
    if (amount < 50) return;
    const rewardPool = [11, 21, 35, 51, 75];
    const rewardAmt = rewardPool[Math.floor(Math.random() * rewardPool.length)];
    const card: ScratchCardItem = {
      id: `sc_${Date.now()}`,
      title: 'PayPulse Demo Reward',
      amount: rewardAmt,
      scratched: false,
      createdAtMs: Date.now(),
    };
    setScratchCards((prev) => [card, ...prev]);
  };

  const handleConnectGoogle = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = regNameDraft.trim().slice(0, 60);
    const cleanId = normalizePayId(regPayIdDraft);
    const cleanPin = regPinDraft.replace(/\D/g, '').slice(0, 4);
    if (!cleanName) {
      setRegFeedback({ ok: false, text: 'Enter your name.' });
      return;
    }
    if (!isValidPayId(cleanId)) {
      setRegFeedback({ ok: false, text: 'Pay ID must be 3-32 lowercase letters/numbers/_/-.' });
      return;
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      setRegFeedback({ ok: false, text: 'UPI PIN must be exactly 4 digits.' });
      return;
    }

    setUpiPin(cleanPin);

    if (!authUser) {
      setDisplayName(cleanName);
      setPayId(cleanId);
      setRegFeedback({ ok: true, text: 'Profile & UPI PIN saved locally!' });
      return;
    }

    setRegSaving(true);
    setRegFeedback(null);
    try {
      const targetDirRef = doc(db, 'demoDirectory', cleanId);
      const targetDirSnap = await getDoc(targetDirRef);
      if (targetDirSnap.exists() && targetDirSnap.data()?.ownerUid !== authUser.uid) {
        setRegFeedback({ ok: false, text: `ID "${cleanId}" is already taken on another phone.` });
        return;
      }

      const oldId = registeredCloudIdRef.current;
      if (oldId && oldId !== cleanId) {
        const oldSnap = await getDoc(doc(db, 'demoDirectory', oldId));
        if (oldSnap.exists() && oldSnap.data()?.ownerUid === authUser.uid) {
          await deleteDoc(doc(db, 'demoDirectory', oldId));
        }
      }

      if (targetDirSnap.exists()) {
        await updateDoc(targetDirRef, {
          role: 'customer',
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(targetDirRef, {
          demoId: cleanId,
          ownerUid: authUser.uid,
          role: 'customer',
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }

      await updateDoc(doc(db, 'demoUsers', authUser.uid), {
        role: 'customer',
        displayName: cleanName,
        demoId: cleanId,
        updatedAt: serverTimestamp(),
      });

      registeredCloudIdRef.current = cleanId;
      setDisplayName(cleanName);
      setPayId(cleanId);
      setRegFeedback({ ok: true, text: `Saved & synced! 2-Phone ID: "${cleanId}".` });
    } catch (err) {
      setRegFeedback({ ok: false, text: err instanceof Error ? err.message : 'Could not save ID.' });
    } finally {
      setRegSaving(false);
    }
  };

  const openPayModal = (
    mode: 'mobile' | 'upi' | 'self' | 'split' = 'upi',
    prefillId = '',
    prefillLabel = ''
  ) => {
    setPaySheetMode(mode);
    setTargetPayId(prefillId);
    setTargetDisplayLabel(prefillLabel);
    setPayError('');
    setPaySheetOpen(true);
  };

  const executeTransferAfterPin = async (
    cleanId: string,
    recipientLabel: string,
    amount: number,
    cleanNote: string,
    acct: BankAccountId
  ) => {
    setPayBusy(true);
    try {
      const nowMs = Date.now();
      const txRef = `PP${String(nowMs).slice(-10)}`;
      const acctLabel = getAccountLabel(acct);
      let sentViaCloud = false;
      let recipientName = recipientLabel;

      if (authUser && acct !== 'wallet') {
        const dirSnap = await getDoc(doc(db, 'demoDirectory', cleanId));
        if (dirSnap.exists()) {
          const d = dirSnap.data();
          const recipientUid = String(d?.ownerUid || '');
          recipientName = String(d?.displayName || cleanId).slice(0, 60);
          if (recipientUid && recipientUid !== authUser.uid) {
            const txId = sanitizeFirestoreId(`pp_${nowMs}_${Math.floor(1000 + Math.random() * 9000)}`);
            await setDoc(doc(db, 'demoTransfers', txId), {
              id: txId,
              txRef,
              customerUid: authUser.uid,
              customerDemoId: payId,
              customerName: displayName.slice(0, 60) || 'PayPulse User',
              shopkeeperUid: recipientUid,
              shopkeeperDemoId: cleanId,
              shopkeeperName: recipientName,
              amount,
              note: cleanNote,
              isDemo: true,
              status: 'sent',
              createdAtMs: nowMs,
              createdAt: serverTimestamp(),
            });
            sentViaCloud = true;
            adjustAccountBalance(acct, -amount);

            const receipt: WalletTransaction = {
              id: txId,
              txRef,
              direction: 'sent',
              counterpartyName: recipientName,
              counterpartyId: cleanId,
              ownName: displayName,
              ownId: payId,
              accountLabel: acctLabel,
              amount,
              note: cleanNote,
              category: 'transfer',
              smsMessage: `[DEMO] ${acctLabel} debited by ${formatINR(
                amount
              )} towards ${recipientName} (${cleanId}). Ref ${txRef}.`,
              source: 'firebase',
              createdAtMs: nowMs,
            };

            setPaySheetOpen(false);
            setPaymentSuccessModal(receipt);
            setAmountInput('');
            setNoteInput('');
            setUnreadAlerts((c) => c + 1);
            awardScratchCardIfEligible(amount);
            playPaymentTone();
          }
        }
      }

      if (!sentViaCloud) {
        const contactMatch = QUICK_CONTACTS.find((c) => c.id === cleanId);
        if (contactMatch) recipientName = contactMatch.name;

        adjustAccountBalance(acct, -amount);
        const receipt: WalletTransaction = {
          id: `loc_${nowMs}`,
          txRef,
          direction: 'sent',
          counterpartyName: recipientName,
          counterpartyId: cleanId,
          ownName: displayName,
          ownId: payId,
          accountLabel: acctLabel,
          amount,
          note: cleanNote,
          category: 'transfer',
          smsMessage: `[DEMO] ${acctLabel} debited by ${formatINR(
            amount
          )} towards ${recipientName} (${cleanId}). Ref ${txRef}.`,
          source: 'local',
          createdAtMs: nowMs,
        };

        setLocalTransactions((prev) => [receipt, ...prev]);
        setPaySheetOpen(false);
        setPaymentSuccessModal(receipt);
        setAmountInput('');
        setNoteInput('');
        setUnreadAlerts((c) => c + 1);
        awardScratchCardIfEligible(amount);
        playPaymentTone();
      }
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setPayBusy(false);
    }
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');

    if (paySheetMode === 'self') {
      const amt = Math.round(Number(amountInput) * 100) / 100;
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
        setPayError('Enter valid self transfer amount.');
        return;
      }
      if (selfFrom === selfTo) {
        setPayError('Select two different accounts for Self Transfer.');
        return;
      }
      if (amt > getAccountBalance(selfFrom)) {
        setPayError(`Insufficient balance in ${getAccountLabel(selfFrom)}.`);
        return;
      }

      requestPinApproval({
        title: `Self Transfer ${formatINR(amt)}`,
        subtitle: `${getAccountLabel(selfFrom)} -> ${getAccountLabel(selfTo)}`,
        amountLabel: formatINR(amt),
        onVerified: () => {
          const nowMs = Date.now();
          const txRef = `SF${String(nowMs).slice(-9)}`;
          adjustAccountBalance(selfFrom, -amt);
          adjustAccountBalance(selfTo, amt);
          const receipt: WalletTransaction = {
            id: `self_${nowMs}`,
            txRef,
            direction: 'sent',
            counterpartyName: getAccountLabel(selfTo),
            counterpartyId: 'SELF_ACCOUNT',
            ownName: displayName,
            ownId: payId,
            accountLabel: getAccountLabel(selfFrom),
            amount: amt,
            note: 'Self Account Transfer',
            category: 'transfer',
            smsMessage: `[DEMO] Self transfer of ${formatINR(amt)} from ${getAccountLabel(
              selfFrom
            )} to ${getAccountLabel(selfTo)} completed. Ref ${txRef}.`,
            source: 'local',
            createdAtMs: nowMs,
          };
          setLocalTransactions((prev) => [receipt, ...prev]);
          setPaySheetOpen(false);
          setPaymentSuccessModal(receipt);
          setAmountInput('');
          playPaymentTone();
        },
      });
      return;
    }

    const rawId = targetPayId.trim();
    const cleanId = normalizePayId(rawId.includes('@') ? rawId.split('@')[0] : rawId);
    if (!isValidPayId(cleanId)) {
      setPayError('Enter a valid Mobile Number, UPI ID, Account, or 2-Phone ID.');
      return;
    }

    const amount = Math.round(Number(amountInput) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      setPayError('Enter amount between ₹1 and ₹10,00,000.');
      return;
    }

    const avail = getAccountBalance(selectedPayAccount);
    if (amount > avail) {
      setPayError(`Insufficient balance in ${getAccountLabel(selectedPayAccount)} (${formatINR(avail)}).`);
      return;
    }

    if (authUser && lookupMatch?.ownerUid === authUser.uid) {
      setPayError('Cannot send to your own Google account ID. Use a second account on Phone 2.');
      return;
    }

    const label =
      paySheetMode === 'upi' && bankIfscInput && !rawId.includes('@') && /^\d{8,}$/.test(cleanId)
        ? `${targetDisplayLabel || 'Bank A/C'} (${bankIfscInput.toUpperCase()})`
        : targetDisplayLabel || cleanId;

    requestPinApproval({
      title: `Paying ${label}`,
      subtitle: getAccountLabel(selectedPayAccount),
      amountLabel: formatINR(amount),
      onVerified: () =>
        executeTransferAfterPin(
          cleanId,
          label,
          amount,
          noteInput.trim().slice(0, 100),
          selectedPayAccount
        ),
    });
  };

  // Simulate receiving instant payment on phone
  const handleSimulateIncoming = (amt = 500, fromName = 'Aarav Sharma', fromId = '9876543210') => {
    const nowMs = Date.now();
    const txRef = `PP${String(nowMs).slice(-10)}`;
    adjustAccountBalance('sbi', amt);

    const tx: WalletTransaction = {
      id: `sim_in_${nowMs}`,
      txRef,
      direction: 'received',
      counterpartyName: fromName,
      counterpartyId: fromId,
      ownName: displayName,
      ownId: payId,
      accountLabel: 'SBI Demo •• 4821',
      amount: amt,
      note: 'Demo UPI Credit',
      category: 'transfer',
      smsMessage: `[DEMO] A/C XX4821 credited by ${formatINR(amt)} from ${fromName} (${fromId}). Ref ${txRef}.`,
      source: 'local',
      createdAtMs: nowMs,
    };

    setLocalTransactions((prev) => [tx, ...prev]);
    setIncomingAlertModal(tx);
    setLatestIncomingBanner(tx);
    setUnreadAlerts((c) => c + 1);
    speakSoundbox(amt, soundLang, soundEnabled);
  };

  // Scratch Card Claim
  const handleScratchCard = (cardId: string) => {
    const target = scratchCards.find((c) => c.id === cardId && !c.scratched);
    if (!target) return;
    setScratchCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, scratched: true } : c))
    );
    adjustAccountBalance('wallet', target.amount);
    const nowMs = Date.now();
    const tx: WalletTransaction = {
      id: `rw_${nowMs}`,
      txRef: `RW${String(nowMs).slice(-8)}`,
      direction: 'received',
      counterpartyName: 'PayPulse Demo Cashback',
      counterpartyId: 'REWARDS',
      ownName: displayName,
      ownId: payId,
      accountLabel: 'PayPulse Wallet',
      amount: target.amount,
      note: target.title,
      category: 'reward',
      smsMessage: `[DEMO] Congrats! ${formatINR(target.amount)} demo cashback credited to your PayPulse Wallet.`,
      source: 'local',
      createdAtMs: nowMs,
    };
    setLocalTransactions((prev) => [tx, ...prev]);
    playPaymentTone();
  };

  // Invest Auto-SIP
  const handleCreateSip = (e: React.FormEvent) => {
    e.preventDefault();
    setSipFeedback(null);
    const amt = Math.round(Number(sipAmountInput) * 100) / 100;
    if (!Number.isFinite(amt) || amt < 100 || amt > 100000) {
      setSipFeedback({ ok: false, text: 'Enter SIP amount between ₹100 and ₹1,00,000.' });
      return;
    }
    if (amt > sbiBalance) {
      setSipFeedback({ ok: false, text: `Insufficient SBI balance (${formatINR(sbiBalance)}).` });
      return;
    }

    const nowMs = Date.now();
    const intervalMs = sipFreqInput === 'weekly' ? 7 * 86400000 : 30 * 86400000;
    const txRef = `SIP${String(nowMs).slice(-8)}`;
    const newPlan: SipPlanItem = {
      id: `plan_${nowMs}`,
      fundName: sipFundInput,
      amount: amt,
      frequency: sipFreqInput,
      active: true,
      totalInvested: amt,
      installmentsPaid: 1,
      nextRunMs: nowMs + intervalMs,
      createdAtMs: nowMs,
    };

    adjustAccountBalance('sbi', -amt);
    setSipPlans((prev) => [newPlan, ...prev]);

    const tx: WalletTransaction = {
      id: `sip_tx_${nowMs}`,
      txRef,
      direction: 'sent',
      counterpartyName: sipFundInput,
      counterpartyId: `${sipFreqInput.toUpperCase()} AUTO-SIP`,
      ownName: displayName,
      ownId: payId,
      accountLabel: 'SBI Demo •• 4821',
      amount: amt,
      note: `Auto-SIP (${sipFreqInput})`,
      category: 'sip',
      smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(
        amt
      )} for ${sipFreqInput} Mutual Fund SIP (${sipFundInput}). Ref ${txRef}.`,
      source: 'local',
      createdAtMs: nowMs,
    };
    setLocalTransactions((prev) => [tx, ...prev]);
    setUnreadAlerts((c) => c + 1);
    setSipFeedback({
      ok: true,
      text: `${sipFreqInput === 'weekly' ? 'Weekly' : 'Monthly'} Auto-SIP of ${formatINR(
        amt
      )} started!`,
    });
  };

  const handleRunSipNow = (plan: SipPlanItem) => {
    setSipFeedback(null);
    if (plan.amount > sbiBalance) {
      setSipFeedback({ ok: false, text: `Insufficient SBI balance (${formatINR(sbiBalance)}).` });
      return;
    }
    const nowMs = Date.now();
    const intervalMs = plan.frequency === 'weekly' ? 7 * 86400000 : 30 * 86400000;
    const txRef = `SIP${String(nowMs).slice(-8)}`;
    adjustAccountBalance('sbi', -plan.amount);
    setSipPlans((prev) =>
      prev.map((p) =>
        p.id === plan.id
          ? {
              ...p,
              totalInvested: Math.round((p.totalInvested + plan.amount) * 100) / 100,
              installmentsPaid: p.installmentsPaid + 1,
              nextRunMs: nowMs + intervalMs,
            }
          : p
      )
    );
    const tx: WalletTransaction = {
      id: `sip_run_${nowMs}`,
      txRef,
      direction: 'sent',
      counterpartyName: plan.fundName,
      counterpartyId: `${plan.frequency.toUpperCase()} AUTO-SIP`,
      ownName: displayName,
      ownId: payId,
      accountLabel: 'SBI Demo •• 4821',
      amount: plan.amount,
      note: `SIP Installment #${plan.installmentsPaid + 1}`,
      category: 'sip',
      smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(
        plan.amount
      )} for Mutual Fund SIP (${plan.fundName}). Ref ${txRef}.`,
      source: 'local',
      createdAtMs: nowMs,
    };
    setLocalTransactions((prev) => [tx, ...prev]);
    setSipFeedback({ ok: true, text: `Deducted ${formatINR(plan.amount)} from SBI Demo •• 4821.` });
  };

  // 24K Digital Gold Buy / Sell
  const handleBuyGold = () => {
    setGoldFeedback(null);
    const amt = Math.round(Number(goldRupeeInput) * 100) / 100;
    if (!Number.isFinite(amt) || amt < 10 || amt > sbiBalance) {
      setGoldFeedback({ ok: false, text: `Enter ₹10 to ${formatINR(sbiBalance)}.` });
      return;
    }
    const grams = Math.round((amt / GOLD_RATE_PER_GRAM) * 10000) / 10000;
    const nowMs = Date.now();
    const txRef = `GLD${String(nowMs).slice(-8)}`;
    adjustAccountBalance('sbi', -amt);
    setGoldGrams((g) => Math.round((g + grams) * 10000) / 10000);
    setLocalTransactions((prev) => [
      {
        id: `gold_b_${nowMs}`,
        txRef,
        direction: 'sent',
        counterpartyName: '24K Digital Gold',
        counterpartyId: `${grams}g MMTC-PAMP`,
        ownName: displayName,
        ownId: payId,
        accountLabel: 'SBI Demo •• 4821',
        amount: amt,
        note: `Bought ${grams}g 24K Gold`,
        category: 'gold',
        smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(amt)} for ${grams}g 24K Digital Gold. Ref ${txRef}.`,
        source: 'local',
        createdAtMs: nowMs,
      },
      ...prev,
    ]);
    setGoldFeedback({ ok: true, text: `Bought ${grams}g 24K Gold (${formatINR(amt)})!` });
  };

  const handleSellGold = () => {
    setGoldFeedback(null);
    if (goldGrams <= 0) {
      setGoldFeedback({ ok: false, text: 'No 24K Gold balance to sell.' });
      return;
    }
    const proceedAmt = Math.round(goldGrams * GOLD_RATE_PER_GRAM * 100) / 100;
    const soldGrams = goldGrams;
    const nowMs = Date.now();
    const txRef = `GLS${String(nowMs).slice(-8)}`;
    adjustAccountBalance('sbi', proceedAmt);
    setGoldGrams(0);
    setLocalTransactions((prev) => [
      {
        id: `gold_s_${nowMs}`,
        txRef,
        direction: 'received',
        counterpartyName: '24K Gold Sale',
        counterpartyId: `${soldGrams}g Sold`,
        ownName: displayName,
        ownId: payId,
        accountLabel: 'SBI Demo •• 4821',
        amount: proceedAmt,
        note: `Sold ${soldGrams}g 24K Gold`,
        category: 'gold',
        smsMessage: `[DEMO] A/C XX4821 credited by ${formatINR(proceedAmt)} from 24K Digital Gold sale. Ref ${txRef}.`,
        source: 'local',
        createdAtMs: nowMs,
      },
      ...prev,
    ]);
    setGoldFeedback({ ok: true, text: `Sold ${soldGrams}g Gold for ${formatINR(proceedAmt)}!` });
  };

  // Loans Take & Repay
  const handleTakeLoan = (e: React.FormEvent) => {
    e.preventDefault();
    setLoanFeedback(null);
    const principal = Math.round(Number(loanAmountInput) * 100) / 100;
    const title = loanTitleInput.trim().slice(0, 60) || loanCategoryInput;
    if (!Number.isFinite(principal) || principal <= 0 || principal > 100000) {
      setLoanFeedback({ ok: false, text: 'Enter loan amount between ₹1 and ₹1,00,000.' });
      return;
    }

    const nowMs = Date.now();
    const txRef = `LN${String(nowMs).slice(-8)}`;
    const loan: LocalLoanItem = {
      id: `loan_${nowMs}`,
      title,
      category: loanCategoryInput,
      principal,
      remainingAmount: principal,
      status: 'active',
      createdAtMs: nowMs,
    };
    adjustAccountBalance('sbi', principal);
    setLoans((prev) => [loan, ...prev]);

    setLocalTransactions((prev) => [
      {
        id: `loan_in_${nowMs}`,
        txRef,
        direction: 'received',
        counterpartyName: title,
        counterpartyId: loanCategoryInput.toUpperCase(),
        ownName: displayName,
        ownId: payId,
        accountLabel: 'SBI Demo •• 4821',
        amount: principal,
        note: 'Demo Loan Credited to Bank Account',
        category: 'loan_credit',
        smsMessage: `[DEMO] A/C XX4821 credited by ${formatINR(
          principal
        )} for ${title}. Repay anytime from your account. Ref ${txRef}.`,
        source: 'local',
        createdAtMs: nowMs,
      },
      ...prev,
    ]);
    setUnreadAlerts((c) => c + 1);
    setLoanFeedback({
      ok: true,
      text: `${loanCategoryInput} of ${formatINR(principal)} credited to SBI Demo •• 4821!`,
    });
  };

  const handleRepayLoan = (loan: LocalLoanItem) => {
    setLoanFeedback(null);
    const rawVal = repayAmountMap[loan.id] ?? String(loan.remainingAmount);
    const repayAmt = Math.round(Number(rawVal) * 100) / 100;
    if (!Number.isFinite(repayAmt) || repayAmt <= 0 || repayAmt > loan.remainingAmount) {
      setLoanFeedback({
        ok: false,
        text: `Enter repayment between ₹1 and ${formatINR(loan.remainingAmount)}.`,
      });
      return;
    }
    if (repayAmt > sbiBalance) {
      setLoanFeedback({ ok: false, text: `Insufficient SBI balance (${formatINR(sbiBalance)}).` });
      return;
    }

    requestPinApproval({
      title: `Repay ${loan.title}`,
      subtitle: 'SBI Demo •• 4821',
      amountLabel: formatINR(repayAmt),
      onVerified: () => {
        const nowMs = Date.now();
        const txRef = `LR${String(nowMs).slice(-8)}`;
        const nextRemaining = Math.round((loan.remainingAmount - repayAmt) * 100) / 100;
        const nextStatus = nextRemaining <= 0 ? 'repaid' : 'active';
        adjustAccountBalance('sbi', -repayAmt);
        setLoans((prev) =>
          prev.map((l) =>
            l.id === loan.id ? { ...l, remainingAmount: nextRemaining, status: nextStatus } : l
          )
        );
        setLocalTransactions((prev) => [
          {
            id: `loan_pay_${nowMs}`,
            txRef,
            direction: 'sent',
            counterpartyName: loan.title,
            counterpartyId: 'LOAN REPAYMENT',
            ownName: displayName,
            ownId: payId,
            accountLabel: 'SBI Demo •• 4821',
            amount: repayAmt,
            note: nextStatus === 'repaid' ? 'Loan Fully Repaid' : 'Partial Loan Repayment',
            category: 'loan_repay',
            smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(
              repayAmt
            )} for Loan Repayment (${loan.title}). Ref ${txRef}.`,
            source: 'local',
            createdAtMs: nowMs,
          },
          ...prev,
        ]);
        setUnreadAlerts((c) => c + 1);
        setLoanFeedback({
          ok: true,
          text:
            nextStatus === 'repaid'
              ? `"${loan.title}" fully paid from your Bank Account!`
              : `Paid ${formatINR(repayAmt)}. Remaining due: ${formatINR(nextRemaining)}.`,
        });
      },
    });
  };

  // Recharge & Bill Pay
  const handlePayBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billSheetOpen) return;
    setBillFeedback(null);
    const amt = Math.round(Number(billAmountInput) * 100) / 100;
    const num = billNumberInput.trim() || '9876543210';
    if (!Number.isFinite(amt) || amt <= 0 || amt > 100000) {
      setBillFeedback({ ok: false, text: 'Enter amount between ₹1 and ₹1,00,000.' });
      return;
    }
    if (amt > sbiBalance) {
      setBillFeedback({ ok: false, text: `Insufficient SBI balance (${formatINR(sbiBalance)}).` });
      return;
    }

    requestPinApproval({
      title: `${billSheetOpen} (${num})`,
      subtitle: 'SBI Demo •• 4821',
      amountLabel: formatINR(amt),
      onVerified: () => {
        const nowMs = Date.now();
        const txRef = `BL${String(nowMs).slice(-8)}`;
        adjustAccountBalance('sbi', -amt);
        const receipt: WalletTransaction = {
          id: `bill_${nowMs}`,
          txRef,
          direction: 'sent',
          counterpartyName: `${billSheetOpen}`,
          counterpartyId: `${billOperatorInput} · ${num}`,
          ownName: displayName,
          ownId: payId,
          accountLabel: 'SBI Demo •• 4821',
          amount: amt,
          note: `${billSheetOpen} (${num})`,
          category: 'bill',
          smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(
            amt
          )} for ${billSheetOpen} (${num}). Ref ${txRef}.`,
          source: 'local',
          createdAtMs: nowMs,
        };
        setLocalTransactions((prev) => [receipt, ...prev]);
        setUnreadAlerts((c) => c + 1);
        awardScratchCardIfEligible(amt);
        setBillSheetOpen(null);
        setPaymentSuccessModal(receipt);
        setBillNumberInput('');
        playPaymentTone();
      },
    });
  };

  // Insurance Purchase
  const handleBuyInsurance = (plan: (typeof INSURANCE_PLANS)[number]) => {
    setInsuranceFeedback(null);
    if (plan.premium > sbiBalance) {
      setInsuranceFeedback({ ok: false, text: `Insufficient SBI balance (${formatINR(sbiBalance)}).` });
      return;
    }
    requestPinApproval({
      title: `${plan.type} Premium`,
      subtitle: 'SBI Demo •• 4821',
      amountLabel: formatINR(plan.premium),
      onVerified: () => {
        const nowMs = Date.now();
        const txRef = `INS${String(nowMs).slice(-8)}`;
        adjustAccountBalance('sbi', -plan.premium);
        const policy: InsurancePolicyItem = {
          id: `pol_${nowMs}`,
          type: plan.type,
          planName: plan.plan,
          premium: plan.premium,
          coverAmount: plan.cover,
          validUntil: 'Dec 2027',
          createdAtMs: nowMs,
        };
        setPolicies((prev) => [policy, ...prev]);
        setLocalTransactions((prev) => [
          {
            id: `ins_${nowMs}`,
            txRef,
            direction: 'sent',
            counterpartyName: plan.type,
            counterpartyId: plan.plan,
            ownName: displayName,
            ownId: payId,
            accountLabel: 'SBI Demo •• 4821',
            amount: plan.premium,
            note: `Policy Cover ${plan.cover}`,
            category: 'insurance',
            smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(plan.premium)} for ${plan.type} (${plan.cover}). Ref ${txRef}.`,
            source: 'local',
            createdAtMs: nowMs,
          },
          ...prev,
        ]);
        setInsuranceFeedback({ ok: true, text: `${plan.type} demo policy issued (${plan.cover})!` });
        playPaymentTone();
      },
    });
  };

  // Travel & Metro Booking
  const handleBookTravel = (e: React.FormEvent) => {
    e.preventDefault();
    setTravelFeedback(null);
    const amt = Math.round(Number(travelFare) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0 || amt > sbiBalance) {
      setTravelFeedback({ ok: false, text: `Enter fare up to ${formatINR(sbiBalance)}.` });
      return;
    }
    const route = `${travelFrom.trim() || 'Origin'} -> ${travelTo.trim() || 'Destination'}`;
    requestPinApproval({
      title: `${travelMode} Ticket`,
      subtitle: route,
      amountLabel: formatINR(amt),
      onVerified: () => {
        const nowMs = Date.now();
        const pnr = `PP${String(nowMs).slice(-6)}`;
        adjustAccountBalance('sbi', -amt);
        setTickets((prev) => [
          { id: `tkt_${nowMs}`, mode: travelMode, route, amount: amt, pnr, createdAtMs: nowMs },
          ...prev,
        ]);
        setLocalTransactions((prev) => [
          {
            id: `trv_${nowMs}`,
            txRef: pnr,
            direction: 'sent',
            counterpartyName: `${travelMode} Ticket`,
            counterpartyId: route,
            ownName: displayName,
            ownId: payId,
            accountLabel: 'SBI Demo •• 4821',
            amount: amt,
            note: `PNR ${pnr}`,
            category: 'travel',
            smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(amt)} for ${travelMode} Ticket (${route}). PNR ${pnr}.`,
            source: 'local',
            createdAtMs: nowMs,
          },
          ...prev,
        ]);
        setTravelFeedback({ ok: true, text: `${travelMode} demo ticket booked! PNR: ${pnr}` });
        playPaymentTone();
      },
    });
  };

  const handleWalletTopup = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(walletTopupInput) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0 || amt > sbiBalance) return;
    adjustAccountBalance('sbi', -amt);
    adjustAccountBalance('wallet', amt);
    setWalletSheetOpen(false);
    playPaymentTone();
  };

  // Unified History
  const allTransactions = useMemo<WalletTransaction[]>(() => {
    const cloudMapped: WalletTransaction[] = [
      ...cloudReceivedTransfers.map((t) => ({
        id: `cr_${t.id}`,
        txRef: t.txRef,
        direction: 'received' as const,
        counterpartyName: t.customerName,
        counterpartyId: t.customerDemoId,
        ownName: t.shopkeeperName,
        ownId: t.shopkeeperDemoId,
        accountLabel: 'SBI Demo •• 4821',
        amount: t.amount,
        note: t.note,
        category: 'transfer' as const,
        smsMessage: `[DEMO] A/C XX4821 credited by ${formatINR(t.amount)} from ${t.customerName} (${
          t.customerDemoId
        }). Ref ${t.txRef}.`,
        source: 'firebase' as const,
        createdAtMs: t.createdAtMs,
      })),
      ...cloudSentTransfers.map((t) => ({
        id: `cs_${t.id}`,
        txRef: t.txRef,
        direction: 'sent' as const,
        counterpartyName: t.shopkeeperName,
        counterpartyId: t.shopkeeperDemoId,
        ownName: t.customerName,
        ownId: t.customerDemoId,
        accountLabel: 'SBI Demo •• 4821',
        amount: t.amount,
        note: t.note,
        category: 'transfer' as const,
        smsMessage: `[DEMO] A/C XX4821 debited by ${formatINR(t.amount)} towards ${
          t.shopkeeperName
        } (${t.shopkeeperDemoId}). Ref ${t.txRef}.`,
        source: 'firebase' as const,
        createdAtMs: t.createdAtMs,
      })),
    ];

    const combined = [...cloudMapped, ...localTransactions];
    combined.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return combined;
  }, [cloudReceivedTransfers, cloudSentTransfers, localTransactions]);

  const filteredHistory = useMemo(() => {
    let list = allTransactions;
    if (historyFilter === 'received') {
      list = list.filter((t) => t.direction === 'received');
    } else if (historyFilter === 'sent') {
      list = list.filter((t) => t.direction === 'sent' && t.category === 'transfer');
    } else if (historyFilter === 'invest') {
      list = list.filter((t) => t.category === 'sip' || t.category === 'gold');
    } else if (historyFilter === 'loans') {
      list = list.filter((t) => t.category === 'loan_credit' || t.category === 'loan_repay');
    } else if (historyFilter === 'bills') {
      list = list.filter(
        (t) => t.category === 'bill' || t.category === 'insurance' || t.category === 'travel'
      );
    }
    const q = historySearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.counterpartyName.toLowerCase().includes(q) ||
          t.counterpartyId.toLowerCase().includes(q) ||
          t.txRef.toLowerCase().includes(q) ||
          t.smsMessage.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allTransactions, historyFilter, historySearch]);

  const activeLoanDue = useMemo(
    () => loans.filter((l) => l.status === 'active').reduce((sum, l) => sum + l.remainingAmount, 0),
    [loans]
  );

  const totalSipInvested = useMemo(
    () => sipPlans.reduce((sum, s) => sum + s.totalInvested, 0),
    [sipPlans]
  );

  const unscratchedCount = useMemo(
    () => scratchCards.filter((c) => !c.scratched).length,
    [scratchCards]
  );

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#E9EBF0] flex justify-center">
        <div className="w-full max-w-[430px] min-h-screen bg-[#F4F5F8] shadow-2xl flex flex-col relative pb-20">
          {/* Header */}
          {activeTab === 'home' ? (
            <header className="sticky top-0 z-30 bg-gradient-to-b from-[#5F259F] to-[#521E8D] text-white px-4 pt-3.5 pb-3 shadow-sm">
              {!isBrowserOnline && (
                <div className="mb-2 rounded-xl bg-amber-500/20 border border-amber-300/40 px-3 py-1.5 flex items-center gap-2 text-[11px] text-amber-100">
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Offline mode: local wallet active, cloud sync paused.</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRegFeedback(null);
                    setProfileSheetOpen(true);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-white p-0.5 shadow-xs shrink-0 flex items-center justify-center overflow-hidden">
                    <PayPulseMark className="w-full h-full" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold truncate">{displayName}</span>
                      <span className="text-[11px] font-semibold text-purple-200 shrink-0">· DEMO</span>
                      {cloudSynced && <Wifi className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-purple-200 font-mono truncate">
                      {payId}@paypulse · PIN: {upiPin}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <PWAInstallButton />
                  <button
                    type="button"
                    onClick={() => setMyQrSheetOpen(true)}
                    aria-label="My QR Code"
                    className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      if (authUser) {
                        void updateDoc(doc(db, 'demoUsers', authUser.uid), {
                          soundEnabled: next,
                          updatedAt: serverTimestamp(),
                        }).catch(() => {});
                      }
                    }}
                    aria-label={soundEnabled ? 'Mute Soundbox' : 'Enable Soundbox'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                      soundEnabled ? 'bg-emerald-400/25 text-emerald-100' : 'bg-white/15 text-purple-200'
                    }`}
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideSheetOpen(true)}
                    aria-label="Help"
                    className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </header>
          ) : (
            <header className="sticky top-0 z-30 bg-white px-4 pt-4 pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-bold text-slate-900">
                  {activeTab === 'history'
                    ? 'History'
                    : activeTab === 'alerts'
                    ? 'Alerts & Messages'
                    : 'Search'}
                </h1>
                <button
                  type="button"
                  onClick={() => setGuideSheetOpen(true)}
                  aria-label="Help"
                  className="w-8 h-8 rounded-full border border-slate-300 text-slate-700 flex items-center justify-center hover:bg-slate-50"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>
            </header>
          )}

          {/* Live Incoming Payment Banner */}
          {latestIncomingBanner && (
            <div className="mx-3.5 mt-3 rounded-2xl bg-emerald-600 text-white p-3.5 shadow-md flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-emerald-100">
                    DEMO RECEIVED {formatINR(latestIncomingBanner.amount)}
                  </p>
                  <p className="text-xs font-semibold truncate">
                    From {latestIncomingBanner.counterpartyName} ({latestIncomingBanner.counterpartyId})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    openPayModal(
                      'upi',
                      latestIncomingBanner.counterpartyId,
                      latestIncomingBanner.counterpartyName
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-white text-emerald-700 text-[11px] font-bold"
                >
                  Send Back
                </button>
                <button
                  type="button"
                  onClick={() => setLatestIncomingBanner(null)}
                  aria-label="Dismiss"
                  className="p-1 rounded-lg hover:bg-white/15"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* MAIN CONTENT */}
          <main
            className={`flex-1 ${
              activeTab === 'history' && allTransactions.length === 0
                ? 'bg-white flex flex-col'
                : 'px-3.5 pt-3.5 space-y-3'
            }`}
          >
            {activeTab === 'home' && (
              <>
                {/* Sleek UPI Feature Highlight Strip */}
                <section className="rounded-2xl bg-gradient-to-br from-[#3B1768] via-[#5F259F] to-[#742EC2] text-white p-4 shadow-sm space-y-3">
                  {promoSlide === 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-semibold text-purple-200">
                          PayPulse Soundbox · {soundLang === 'hi' ? 'Hindi' : 'English'} Voice
                        </p>
                        <h2 className="text-sm font-bold leading-snug">
                          Instant Two-Phone Demo Voice Alerts
                        </h2>
                        <p className="text-[11px] text-purple-100/90">
                          Test incoming ₹500 voice alert or connect two phones live.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSimulateIncoming(500)}
                        className="px-3.5 py-2 rounded-xl bg-white text-[#5F259F] text-xs font-bold shrink-0 shadow-xs hover:bg-purple-50 transition-colors"
                      >
                        Test ₹500
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-semibold text-purple-200">
                          PayPulse Wealth · Demo SIP
                        </p>
                        <h2 className="text-sm font-bold leading-snug">
                          Automated Weekly &amp; Monthly SIP
                        </h2>
                        <p className="text-[11px] text-purple-100/90">
                          Start recurring mutual fund demo SIP from ₹100.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSipFeedback(null);
                          setSipSheetOpen(true);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white text-[#5F259F] text-xs font-bold shrink-0 shadow-xs hover:bg-purple-50 transition-colors"
                      >
                        Start SIP
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-white/15">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Soundbox Highlight"
                        onClick={() => setPromoSlide(0)}
                        className={`h-1.5 rounded-full transition-all ${
                          promoSlide === 0 ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
                        }`}
                      />
                      <button
                        type="button"
                        aria-label="Auto-SIP Highlight"
                        onClick={() => setPromoSlide(1)}
                        className={`h-1.5 rounded-full transition-all ${
                          promoSlide === 1 ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
                        }`}
                      />
                    </div>
                    {!authUser ? (
                      <button
                        type="button"
                        onClick={() => void handleConnectGoogle()}
                        className="text-[11px] font-bold text-emerald-200 hover:text-white inline-flex items-center gap-1"
                      >
                        <span>Connect 2 Phones Live</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-200">
                        2-Phone Sync Active
                      </span>
                    )}
                  </div>
                </section>

                {/* 1. Transfer Money Card (All 4 UPI Transfer Modes + Quick Contacts) */}
                <section className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-slate-900">Transfer Money</h2>
                    <button
                      type="button"
                      onClick={() => setBalanceSheetOpen(true)}
                      className="text-xs font-semibold text-[#5F259F] inline-flex items-center gap-1"
                    >
                      {revealedBank ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>
                        {revealedBank ? formatINR(getAccountBalance(revealedBank)) : 'Check Balance'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <button
                      type="button"
                      onClick={() => openPayModal('mobile')}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#5F259F] text-white flex items-center justify-center shadow-xs">
                        <User className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800 leading-tight">
                        To Mobile Number
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPayModal('upi')}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#5F259F] text-white flex items-center justify-center shadow-xs">
                        <Landmark className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800 leading-tight">
                        To Bank &amp; UPI ID
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPayModal('self')}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#5F259F] text-white flex items-center justify-center shadow-xs">
                        <ArrowLeftRight className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800 leading-tight">
                        To Self Account
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBalanceSheetOpen(true)}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#5F259F] text-white flex items-center justify-center shadow-xs">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-800 leading-tight">
                        Check Balance
                      </span>
                    </button>
                  </div>

                  {/* Quick Send Contacts Row */}
                  <div className="pt-2.5 border-t border-slate-100">
                    <div className="grid grid-cols-4 gap-2 text-center">
                      {QUICK_CONTACTS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => openPayModal('mobile', c.id, c.name)}
                          className="flex flex-col items-center gap-1 py-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                        >
                          <div className="w-9 h-9 rounded-full bg-purple-100 text-[#5F259F] text-xs font-bold flex items-center justify-center">
                            {c.name.slice(0, 1)}
                          </div>
                          <span className="text-[10px] font-medium text-slate-700 truncate w-full px-0.5">
                            {c.name.split(' ')[0]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMyQrSheetOpen(true)}
                      className="flex items-center gap-1.5 min-w-0 text-left"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#5F259F] shrink-0" />
                      <span className="text-[11px] font-semibold text-slate-500">Demo ID:</span>
                      <span className="text-[11px] font-mono font-bold text-slate-800 truncate">
                        {payId}@paypulse
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(payId);
                        setCopiedId(true);
                        window.setTimeout(() => setCopiedId(false), 1600);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#F4F5F8] text-[#5F259F] text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </section>

                {/* 2. PayPulse Quick Action Strip: Wallet, Rewards, Refer & Earn */}
                <section className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setWalletSheetOpen(true)}
                    className="rounded-2xl bg-[#EAE4F7] p-3 text-center space-y-1 hover:brightness-97 transition-all"
                  >
                    <Wallet className="w-5 h-5 text-[#5F259F] mx-auto" />
                    <p className="text-[11px] font-bold text-slate-900">PayPulse Wallet</p>
                    <p className="text-[10px] font-semibold text-[#5F259F] font-numeric">
                      {formatINR(walletBalance)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRewardsSheetOpen(true)}
                    className="rounded-2xl bg-[#EAE4F7] p-3 text-center space-y-1 hover:brightness-97 transition-all relative"
                  >
                    <Gift className="w-5 h-5 text-[#5F259F] mx-auto" />
                    <p className="text-[11px] font-bold text-slate-900">Rewards</p>
                    <p className="text-[10px] font-semibold text-[#5F259F]">
                      {unscratchedCount > 0 ? `${unscratchedCount} Scratch Card` : 'Cashback'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReferSheetOpen(true)}
                    className="rounded-2xl bg-[#EAE4F7] p-3 text-center space-y-1 hover:brightness-97 transition-all"
                  >
                    <Users className="w-5 h-5 text-[#5F259F] mx-auto" />
                    <p className="text-[11px] font-bold text-slate-900">Refer &amp; Earn</p>
                    <p className="text-[10px] font-semibold text-[#5F259F]">Get ₹100</p>
                  </button>
                </section>

                {/* 3. Recharge & Pay Bills */}
                <section className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-slate-900">Recharge &amp; Pay Bills</h2>
                    <button
                      type="button"
                      onClick={() => setAllBillsSheetOpen(true)}
                      className="text-xs font-bold text-[#5F259F]"
                    >
                      View All
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Mobile Recharge', short: 'Mobile', icon: Smartphone },
                      { label: 'DTH', short: 'DTH', icon: Tv },
                      { label: 'Electricity', short: 'Electricity', icon: Lightbulb },
                      { label: 'Credit Card', short: 'Credit Card', icon: CreditCard },
                    ].map(({ label, short, icon: Icon }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setBillFeedback(null);
                          setBillSheetOpen(label);
                        }}
                        className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                      >
                        <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-medium text-slate-700 leading-tight">
                          {short}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* 4. Loans & Credit */}
                <section className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[15px] font-bold text-slate-900">Loans</h2>
                      <p className="text-[11px] text-slate-500">
                        {activeLoanDue > 0
                          ? `Active Due: ${formatINR(activeLoanDue)} · Repay from Bank`
                          : 'Take loan & repay from your Bank Account'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLoanFeedback(null);
                        setLoanSheetOpen(true);
                      }}
                      className="text-xs font-bold text-[#5F259F]"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Personal Loan', short: 'Personal', icon: HandCoins },
                      { label: 'Gold Loan', short: 'Gold Loan', icon: Coins },
                      { label: 'Bike Loan', short: 'Bike Loan', icon: Bike },
                      { label: 'Repay Loan', short: 'Repay', icon: Receipt },
                    ].map(({ label, short, icon: Icon }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setLoanCategoryInput(label);
                          setLoanTitleInput(label);
                          setLoanFeedback(null);
                          setLoanSheetOpen(true);
                        }}
                        className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70 transition-colors"
                      >
                        <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-medium text-slate-700 leading-tight">
                          {short}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* 5. Invest & Wealth (Mutual Funds Auto-SIP + 24K Digital Gold) */}
                <section className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[15px] font-bold text-slate-900">Invest</h2>
                      <p className="text-[11px] text-slate-500">Mutual Fund Auto-SIP &amp; 24K Gold</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSipFeedback(null);
                        setSipSheetOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#5F259F] text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Auto-SIP</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSipFeedback(null);
                        setSipSheetOpen(true);
                      }}
                      className="rounded-xl bg-[#F4F5F8] hover:bg-purple-50/80 p-3 text-left space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <TrendingUp className="w-4 h-4 text-[#5F259F]" />
                        <span className="text-[10px] font-bold text-emerald-700">Weekly/Monthly</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900">Mutual Funds SIP</p>
                      <p className="text-[10px] text-slate-500 font-numeric">
                        {sipPlans.length > 0
                          ? `Invested: ${formatINR(totalSipInvested)}`
                          : 'Start from ₹100'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGoldFeedback(null);
                        setGoldSheetOpen(true);
                      }}
                      className="rounded-xl bg-[#F4F5F8] hover:bg-purple-50/80 p-3 text-left space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <Coins className="w-4 h-4 text-amber-600" />
                        <span className="text-[10px] font-bold text-amber-700">99.9% Pure</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900">24K Digital Gold</p>
                      <p className="text-[10px] text-slate-500 font-numeric">
                        {goldGrams > 0 ? `${goldGrams}g Owned` : `₹${GOLD_RATE_PER_GRAM}/g`}
                      </p>
                    </button>
                  </div>
                </section>

                {/* 6. Insurance & Travel & Soundbox */}
                <section className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <h2 className="text-[15px] font-bold text-slate-900">
                    Insurance, Travel &amp; Soundbox
                  </h2>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setInsuranceFeedback(null);
                        setInsuranceSheetOpen(true);
                      }}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight">
                        Insurance
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTravelFeedback(null);
                        setTravelSheetOpen(true);
                      }}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                        <TrainFront className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight">
                        Travel
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPayModal('split')}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                        <Users className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight">
                        Split Bill
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => speakSoundbox(500, soundLang, true)}
                      className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-purple-50/70"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                        <Volume2 className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight">
                        Soundbox
                      </span>
                    </button>
                  </div>
                </section>
              </>
            )}

            {activeTab === 'search' && (
              <section className="space-y-3.5">
                <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100 space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search contacts, services, Mobile or Pay ID..."
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#F4F5F8] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#5F259F]/30"
                    />
                  </div>

                  {searchQuery.trim() && isValidPayId(normalizePayId(searchQuery)) && (
                    <button
                      type="button"
                      onClick={() => openPayModal('upi', normalizePayId(searchQuery))}
                      className="w-full p-3 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 flex items-center justify-between text-left"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#5F259F]">
                          Pay &quot;{normalizePayId(searchQuery)}&quot;
                        </p>
                        <p className="text-[11px] text-slate-600">Send instant payment</p>
                      </div>
                      <Send className="w-4 h-4 text-[#5F259F]" />
                    </button>
                  )}
                </div>

                <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    All PayPulse Services
                  </h2>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: 'Pay Mobile / UPI', onClick: () => openPayModal('upi'), icon: Send },
                      { label: 'Mutual Fund SIP', onClick: () => setSipSheetOpen(true), icon: TrendingUp },
                      { label: '24K Digital Gold', onClick: () => setGoldSheetOpen(true), icon: Coins },
                      { label: 'Loans & Repay', onClick: () => setLoanSheetOpen(true), icon: HandCoins },
                      { label: 'Insurance Policies', onClick: () => setInsuranceSheetOpen(true), icon: ShieldCheck },
                      { label: 'Metro & Travel', onClick: () => setTravelSheetOpen(true), icon: TrainFront },
                    ].map(({ label, onClick, icon: Icon }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={onClick}
                        className="p-3 rounded-xl bg-[#F4F5F8] hover:bg-purple-50 text-left flex items-center gap-2"
                      >
                        <Icon className="w-4 h-4 text-[#5F259F] shrink-0" />
                        <span className="text-xs font-semibold text-slate-800 truncate">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Quick Contacts
                  </h2>
                  <div className="space-y-2">
                    {QUICK_CONTACTS.filter(
                      (c) =>
                        !searchQuery.trim() ||
                        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        c.id.includes(searchQuery)
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => openPayModal('mobile', c.id, c.name)}
                        className="w-full p-2.5 rounded-xl bg-[#F4F5F8] hover:bg-purple-50 flex items-center justify-between text-left"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-[#5F259F] text-white text-xs font-bold flex items-center justify-center">
                            {c.name.slice(0, 1)}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900">{c.name}</p>
                            <p className="text-[11px] font-mono text-slate-500">{c.id}</p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#5F259F]">Pay</span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'alerts' && (
              <section className="space-y-3.5">
                <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Smart Soundbox Voice</h2>
                      <p className="text-[11px] text-slate-500">
                        Speaks automatically when payment arrives on phone
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !soundEnabled;
                        setSoundEnabled(next);
                        if (authUser) {
                          void updateDoc(doc(db, 'demoUsers', authUser.uid), {
                            soundEnabled: next,
                            updatedAt: serverTimestamp(),
                          }).catch(() => {});
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                        soundEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {soundEnabled ? 'Sound ON' : 'Sound OFF'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSoundLang('hi');
                        if (authUser) {
                          void updateDoc(doc(db, 'demoUsers', authUser.uid), {
                            soundLang: 'hi',
                            updatedAt: serverTimestamp(),
                          }).catch(() => {});
                        }
                      }}
                      className={`flex-1 h-9 rounded-xl text-xs font-bold border ${
                        soundLang === 'hi'
                          ? 'bg-[#5F259F] text-white border-[#5F259F]'
                          : 'bg-[#F4F5F8] text-slate-700 border-slate-200'
                      }`}
                    >
                      Hindi Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSoundLang('en');
                        if (authUser) {
                          void updateDoc(doc(db, 'demoUsers', authUser.uid), {
                            soundLang: 'en',
                            updatedAt: serverTimestamp(),
                          }).catch(() => {});
                        }
                      }}
                      className={`flex-1 h-9 rounded-xl text-xs font-bold border ${
                        soundLang === 'en'
                          ? 'bg-[#5F259F] text-white border-[#5F259F]'
                          : 'bg-[#F4F5F8] text-slate-700 border-slate-200'
                      }`}
                    >
                      English Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSimulateIncoming(500)}
                      className="h-9 px-3 rounded-xl bg-purple-50 text-[#5F259F] text-xs font-bold border border-purple-200"
                    >
                      Test ₹500
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-100 space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageSquareText className="w-4 h-4 text-[#5F259F]" />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Bank &amp; Payment Messages ({allTransactions.length})
                    </h3>
                  </div>

                  {allTransactions.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                      <Bell className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-semibold text-slate-600">No messages yet</p>
                      <p className="text-[11px] text-slate-400">
                        Automatic debit &amp; credit SMS alerts appear here
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {allTransactions.slice(0, 60).map((msg) => (
                        <div
                          key={`msg_${msg.id}`}
                          className="rounded-xl bg-[#F4F5F8] p-3 space-y-1.5 border border-slate-200/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                msg.direction === 'received' ? 'text-emerald-700' : 'text-[#5F259F]'
                              }`}
                            >
                              {msg.direction === 'received' ? 'CREDIT ALERT' : 'DEBIT ALERT'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatShortDate(msg.createdAtMs)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-800 leading-relaxed">{msg.smsMessage}</p>
                          {msg.category === 'transfer' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setCheckedTx(msg)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
                              >
                                Check
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openPayModal('upi', msg.counterpartyId, msg.counterpartyName)
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#5F259F] text-white text-[11px] font-semibold"
                              >
                                {msg.direction === 'received' ? 'Send Back' : 'Pay Again'}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {activeTab === 'history' && (
              <>
                {allTransactions.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12 text-center">
                    <EmptyHistoryIllustration />
                    <p className="text-base font-bold text-slate-900 mt-4">It&apos;s empty here</p>
                    <p className="text-xs text-slate-500 mt-1 max-w-[240px]">
                      Looks like you haven&apos;t made any transactions yet
                    </p>
                  </div>
                ) : (
                  <section className="space-y-3 pb-4">
                    <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100 space-y-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={historySearch}
                          onChange={(e) => setHistorySearch(e.target.value)}
                          placeholder="Search by name, Pay ID, or Txn Ref..."
                          className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#F4F5F8] text-xs focus:outline-none focus:ring-2 focus:ring-[#5F259F]/30"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {(
                          [
                            { key: 'all', label: 'All' },
                            { key: 'received', label: 'Received' },
                            { key: 'sent', label: 'Sent' },
                            { key: 'invest', label: 'SIP & Gold' },
                            { key: 'loans', label: 'Loans' },
                            { key: 'bills', label: 'Bills & Travel' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setHistoryFilter(tab.key)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-colors ${
                              historyFilter === tab.key
                                ? 'bg-[#5F259F] text-white'
                                : 'bg-[#F4F5F8] text-slate-600'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredHistory.map((item) => {
                      const isRecv = item.direction === 'received';
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-100 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  isRecv
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-purple-50 text-[#5F259F]'
                                }`}
                              >
                                {isRecv ? (
                                  <ArrowDownLeft className="w-5 h-5" />
                                ) : (
                                  <ArrowUpRight className="w-5 h-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {isRecv
                                    ? `Received from ${item.counterpartyName}`
                                    : `Paid to ${item.counterpartyName}`}
                                </p>
                                <p className="text-[11px] font-mono text-slate-500 truncate">
                                  {isRecv
                                    ? `From: ${item.counterpartyId}`
                                    : `To: ${item.counterpartyId}`}
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {formatShortDate(item.createdAtMs)} · {item.accountLabel}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p
                                className={`text-sm font-bold font-numeric ${
                                  isRecv ? 'text-emerald-700' : 'text-slate-900'
                                }`}
                              >
                                {isRecv ? '+' : '-'}
                                {formatINR(item.amount)}
                              </p>
                              <p className="text-[10px] font-mono text-slate-400">{item.txRef}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => setCheckedTx(item)}
                              className="flex-1 h-8 rounded-lg bg-[#F4F5F8] hover:bg-slate-200/70 text-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              <span>Check</span>
                            </button>
                            {item.category === 'transfer' && item.counterpartyId !== 'SELF_ACCOUNT' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPayModal('upi', item.counterpartyId, item.counterpartyName)
                                }
                                className="flex-1 h-8 rounded-lg bg-[#5F259F] hover:bg-[#4C1D82] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{isRecv ? 'Send Back' : 'Pay Again'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </section>
                )}
              </>
            )}
          </main>

          {/* Bottom Navigation Bar */}
          <nav
            aria-label="Primary Navigation"
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-white border-t border-slate-200 px-2 py-1.5"
          >
            <div className="grid grid-cols-5 items-center">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className={`flex flex-col items-center gap-0.5 py-1 ${
                  activeTab === 'home' ? 'text-[#5F259F]' : 'text-slate-500'
                }`}
              >
                <Home className="w-5 h-5" />
                <span className="text-[11px] font-bold">Home</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className={`flex flex-col items-center gap-0.5 py-1 ${
                  activeTab === 'search' ? 'text-[#5F259F]' : 'text-slate-500'
                }`}
              >
                <Search className="w-5 h-5" />
                <span className="text-[11px] font-bold">Search</span>
              </button>

              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Scan QR"
                  className="w-12 h-12 rounded-full bg-[#5F259F] hover:bg-[#4C1D82] text-white shadow-lg ring-4 ring-[#F4F5F8] flex items-center justify-center transition-transform active:scale-95"
                >
                  <QrCode className="w-6 h-6" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('alerts');
                  setUnreadAlerts(0);
                }}
                className={`flex flex-col items-center gap-0.5 py-1 ${
                  activeTab === 'alerts' ? 'text-[#5F259F]' : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  <Bell className="w-5 h-5" />
                  {unreadAlerts > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                      {unreadAlerts}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold">Alerts</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`flex flex-col items-center gap-0.5 py-1 ${
                  activeTab === 'history' ? 'text-[#5F259F]' : 'text-slate-500'
                }`}
              >
                <History className="w-5 h-5" />
                <span className="text-[11px] font-bold">History</span>
              </button>
            </div>
          </nav>

          {/* Authentic PhonePe 4-Digit UPI PIN Keypad Overlay */}
          {pendingPinAction && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Enter UPI PIN"
              className="fixed inset-0 z-[60] bg-slate-900/90 flex items-end sm:items-center justify-center"
            >
              <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl">
                <div className="bg-[#1F2937] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-300">{pendingPinAction.subtitle}</p>
                    <h3 className="text-sm font-bold">{pendingPinAction.title}</h3>
                  </div>
                  <div className="text-right">
                    {pendingPinAction.amountLabel && (
                      <p className="text-base font-bold font-numeric">{pendingPinAction.amountLabel}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingPinAction(null)}
                      className="text-[11px] text-slate-300 underline"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                <div className="p-6 text-center space-y-5">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Lock className="w-3.5 h-3.5 text-[#5F259F]" />
                      <span>ENTER 4-DIGIT UPI PIN</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Default Demo PIN: {upiPin}</p>
                  </div>

                  <div className="flex items-center justify-center gap-4">
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-bold ${
                          pinEntry.length > idx
                            ? 'border-[#5F259F] bg-purple-50 text-[#5F259F]'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        {pinEntry.length > idx ? '•' : ''}
                      </div>
                    ))}
                  </div>

                  {pinError && <p className="text-xs font-semibold text-rose-600">{pinError}</p>}

                  <div className="grid grid-cols-3 gap-2 pt-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handlePinDigit(d)}
                        className="h-12 rounded-xl bg-[#F4F5F8] hover:bg-purple-50 text-lg font-bold text-slate-900 active:scale-95 transition-transform"
                      >
                        {d}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setPinEntry('');
                        setPinError('');
                      }}
                      className="h-12 rounded-xl bg-slate-100 text-xs font-bold text-slate-600"
                    >
                      CLEAR
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinDigit('0')}
                      className="h-12 rounded-xl bg-[#F4F5F8] hover:bg-purple-50 text-lg font-bold text-slate-900 active:scale-95 transition-transform"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinEntry((p) => p.slice(0, -1))}
                      aria-label="Backspace"
                      className="h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center"
                    >
                      <Delete className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Pay Money (Mobile / Bank & UPI / Self / Split) */}
          {paySheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setPaySheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">
                      {paySheetMode === 'mobile'
                        ? 'To Mobile Number'
                        : paySheetMode === 'self'
                        ? 'To Self Account'
                        : paySheetMode === 'split'
                        ? 'Split Expense / Pay Friend'
                        : 'To Bank / UPI / 2-Phone ID'}
                    </h3>
                    <p className="text-[11px] text-purple-200">
                      Instant PayPulse Demo Transfer · Protected by UPI PIN
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaySheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handlePaySubmit} className="p-5 space-y-3.5">
                  {paySheetMode === 'self' ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          From Bank
                        </label>
                        <select
                          value={selfFrom}
                          onChange={(e) => setSelfFrom(e.target.value as 'sbi' | 'hdfc')}
                          className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
                        >
                          <option value="sbi">SBI Demo •• 4821 ({formatINR(sbiBalance)})</option>
                          <option value="hdfc">HDFC Demo •• 7309 ({formatINR(hdfcBalance)})</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          To Account
                        </label>
                        <select
                          value={selfTo}
                          onChange={(e) => setSelfTo(e.target.value as 'sbi' | 'hdfc' | 'wallet')}
                          className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-semibold"
                        >
                          <option value="hdfc">HDFC Demo •• 7309</option>
                          <option value="sbi">SBI Demo •• 4821</option>
                          <option value="wallet">PayPulse Wallet</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-slate-700">
                            {paySheetMode === 'mobile'
                              ? 'Mobile Number / Contact'
                              : 'UPI ID / Bank A/C / 2-Phone ID'}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setPaySheetOpen(false);
                              setScannerOpen(true);
                            }}
                            className="text-[11px] font-bold text-[#5F259F] inline-flex items-center gap-1"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Scan QR</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          value={targetPayId}
                          onChange={(e) => {
                            setTargetPayId(e.target.value);
                            setPayError('');
                          }}
                          placeholder="e.g. 9876543210 or pay_123456"
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#5F259F]"
                        />
                        {lookupBusy && (
                          <p className="text-[11px] text-slate-400 mt-1">
                            Checking 2-phone directory...
                          </p>
                        )}
                        {!lookupBusy && lookupMatch && (
                          <p className="text-[11px] text-emerald-700 font-semibold mt-1 inline-flex items-center gap-1">
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>
                              2-Phone Live: {lookupMatch.displayName} ({lookupMatch.demoId})
                            </span>
                          </p>
                        )}
                      </div>

                      {paySheetMode === 'upi' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            IFSC Code (if paying Bank Account)
                          </label>
                          <input
                            type="text"
                            value={bankIfscInput}
                            onChange={(e) => setBankIfscInput(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Pay Using
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {bankAccounts.map((acc) => (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => setSelectedPayAccount(acc.id)}
                              className={`p-2 rounded-xl border text-left ${
                                selectedPayAccount === acc.id
                                  ? 'border-[#5F259F] bg-purple-50 text-[#5F259F]'
                                  : 'border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              <p className="text-[10px] font-bold truncate">{acc.bankName}</p>
                              <p className="text-[10px] font-numeric">{formatINR(acc.balance)}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="1000000"
                      step="0.01"
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value);
                        setPayError('');
                      }}
                      placeholder="500"
                      className="w-full h-12 px-3.5 rounded-xl border border-slate-200 text-lg font-bold font-numeric focus:outline-none focus:border-[#5F259F]"
                    />
                    <div className="flex items-center gap-2 mt-2">
                      {[100, 200, 500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setAmountInput(String(amt))}
                          className="flex-1 h-8 rounded-lg bg-[#F4F5F8] hover:bg-purple-50 text-xs font-bold text-[#5F259F]"
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add a message (optional)"
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#5F259F]"
                    />
                  </div>

                  {payError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {payError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={payBusy}
                    className="w-full h-12 rounded-2xl bg-[#5F259F] hover:bg-[#4C1D82] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2"
                  >
                    {payBusy ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Proceed to Pay {amountInput ? formatINR(Number(amountInput)) : ''}</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Modal: Payment Success Screen */}
          {paymentSuccessModal && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setPaymentSuccessModal(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl animate-sheet-up"
              >
                <div className="bg-emerald-600 text-white p-6 text-center space-y-2">
                  <div className="w-14 h-14 mx-auto rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-lg animate-success-pop">
                    <Check className="w-8 h-8" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                    DEMO PAYMENT SENT
                  </p>
                  <p className="text-3xl font-bold font-numeric">
                    {formatINR(paymentSuccessModal.amount)}
                  </p>
                  <p className="text-xs text-emerald-100">
                    Paid to <strong>{paymentSuccessModal.counterpartyName}</strong>
                  </p>
                  <p className="text-[10px] font-bold tracking-wide text-emerald-100/90 pt-0.5">
                    DEMO SIMULATION · NO REAL MONEY TRANSFERRED
                  </p>
                </div>

                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-[#F4F5F8] p-3 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">To</span>
                      <span className="font-mono font-bold text-slate-900">
                        {paymentSuccessModal.counterpartyId}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Transaction ID</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {paymentSuccessModal.txRef}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Debited From</span>
                      <span className="font-semibold text-slate-800">
                        {paymentSuccessModal.accountLabel}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-purple-50 border border-purple-100 p-2.5 text-[11px] text-[#4C1D82]">
                    {paymentSuccessModal.smsMessage}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(
                          `[DEMO SIMULATION] Paid ${formatINR(paymentSuccessModal.amount)} to ${
                            paymentSuccessModal.counterpartyName
                          } (${paymentSuccessModal.counterpartyId}) | Ref: ${
                            paymentSuccessModal.txRef
                          }`
                        );
                        setSharedReceiptNotice(true);
                        window.setTimeout(() => setSharedReceiptNotice(false), 1800);
                      }}
                      className="h-10 rounded-xl bg-purple-50 text-[#5F259F] font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{sharedReceiptNotice ? 'Copied!' : 'Share Receipt'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentSuccessModal(null)}
                      className="h-10 rounded-xl bg-[#5F259F] text-white font-bold"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Incoming Real-Time Alert */}
          {incomingAlertModal && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setIncomingAlertModal(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl animate-sheet-up"
              >
                <div className="bg-emerald-600 text-white p-6 text-center space-y-2">
                  <div className="w-14 h-14 mx-auto rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-lg animate-success-pop">
                    <Volume2 className="w-7 h-7" />
                  </div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                    DEMO MONEY RECEIVED
                  </p>
                  <p className="text-3xl font-bold font-numeric">
                    +{formatINR(incomingAlertModal.amount)}
                  </p>
                  <p className="text-xs text-emerald-100">
                    From <strong>{incomingAlertModal.counterpartyName}</strong>
                  </p>
                  <p className="text-[10px] font-bold tracking-wide text-emerald-100/90 pt-0.5">
                    DEMO SIMULATION · SOUNDBOX ALERT
                  </p>
                </div>

                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-[#F4F5F8] p-3 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Sender ID</span>
                      <span className="font-mono font-bold text-slate-900">
                        {incomingAlertModal.counterpartyId}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Reference</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {incomingAlertModal.txRef}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Demo SBI Balance</span>
                      <span className="font-bold font-numeric text-emerald-700">
                        {formatINR(sbiBalance)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-2.5 text-[11px] text-emerald-900">
                    {incomingAlertModal.smsMessage}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const senderId = incomingAlertModal.counterpartyId;
                        const senderName = incomingAlertModal.counterpartyName;
                        setIncomingAlertModal(null);
                        openPayModal('upi', senderId, senderName);
                      }}
                      className="h-11 rounded-2xl bg-[#5F259F] text-white text-xs font-bold"
                    >
                      Send Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncomingAlertModal(null)}
                      className="h-11 rounded-2xl bg-slate-100 text-slate-800 text-xs font-bold"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Transaction Origin Check */}
          {checkedTx && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setCheckedTx(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-5 h-5" />
                    <h3 className="text-sm font-bold">Transaction Check</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckedTx(null)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-3 text-xs">
                  <div className="text-center pb-2 border-b border-slate-100">
                    <p className="text-[11px] font-bold text-[#5F259F] uppercase">
                      {checkedTx.direction === 'received' ? 'DEMO PAYMENT RECEIVED' : 'DEMO PAYMENT SENT'}
                    </p>
                    <p className="text-2xl font-bold font-numeric text-slate-900 mt-1">
                      {formatINR(checkedTx.amount)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F4F5F8] p-3.5 space-y-2">
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase font-bold">
                        {checkedTx.direction === 'received' ? 'Came From (Sender)' : 'Sent From'}
                      </p>
                      <p className="text-xs font-bold text-slate-900">
                        {checkedTx.direction === 'received'
                          ? checkedTx.counterpartyName
                          : checkedTx.ownName}
                      </p>
                      <p className="text-[11px] font-mono text-[#5F259F]">
                        {checkedTx.direction === 'received'
                          ? checkedTx.counterpartyId
                          : checkedTx.ownId}
                      </p>
                    </div>
                    <div className="border-t border-slate-200 pt-2">
                      <p className="text-[10px] text-slate-500 uppercase font-bold">
                        {checkedTx.direction === 'received' ? 'Received To' : 'Paid To'}
                      </p>
                      <p className="text-xs font-bold text-slate-900">
                        {checkedTx.direction === 'received'
                          ? checkedTx.ownName
                          : checkedTx.counterpartyName}
                      </p>
                      <p className="text-[11px] font-mono text-[#5F259F]">
                        {checkedTx.direction === 'received'
                          ? checkedTx.ownId
                          : checkedTx.counterpartyId}
                      </p>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between">
                      <span className="text-slate-500">Account</span>
                      <span className="font-semibold">{checkedTx.accountLabel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Txn Reference</span>
                      <span className="font-mono font-semibold">{checkedTx.txRef}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Date &amp; Time</span>
                      <span>{formatDateTime(checkedTx.createdAtMs)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-purple-50 border border-purple-100 p-2.5 text-[11px] text-[#4C1D82]">
                    {checkedTx.smsMessage}
                  </div>

                  {checkedTx.category === 'transfer' && checkedTx.counterpartyId !== 'SELF_ACCOUNT' && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = checkedTx.counterpartyId;
                        const name = checkedTx.counterpartyName;
                        setCheckedTx(null);
                        openPayModal('upi', id, name);
                      }}
                      className="w-full h-11 rounded-2xl bg-[#5F259F] hover:bg-[#4C1D82] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {checkedTx.direction === 'received'
                          ? `Send Money Back to ${checkedTx.counterpartyName}`
                          : `Pay ${checkedTx.counterpartyName} Again`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Check Bank Balance (Multi-Bank + UPI PIN Reveal) */}
          {balanceSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setBalanceSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Landmark className="w-5 h-5" />
                    <div>
                      <h3 className="text-sm font-bold">Check Demo Bank Balance</h3>
                      <p className="text-[10px] text-purple-200">Simulation Balances Only</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBalanceSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-3 text-xs">
                  {bankAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="rounded-2xl bg-[#F4F5F8] p-3.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{acc.bankName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          A/C •• {acc.last4} · {acc.ifsc}
                        </p>
                      </div>
                      {revealedBank === acc.id ? (
                        <span className="text-sm font-bold font-numeric text-emerald-700">
                          {formatINR(acc.balance)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            requestPinApproval({
                              title: `Check ${acc.bankName}`,
                              subtitle: `A/C •• ${acc.last4}`,
                              onVerified: () => setRevealedBank(acc.id),
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#5F259F] text-white text-[11px] font-bold"
                        >
                          Check
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Invest Auto-SIP */}
          {sipSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setSipSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">Invest · Automated Recurring SIP</h3>
                    <p className="text-[11px] text-purple-200">
                      Deducted from SBI •• 4821 ({formatINR(sbiBalance)})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSipSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <form onSubmit={handleCreateSip} className="rounded-2xl bg-[#F4F5F8] p-4 space-y-3">
                    <select
                      value={sipFundInput}
                      onChange={(e) => setSipFundInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                    >
                      {MUTUAL_FUNDS.map((mf) => (
                        <option key={mf.name} value={mf.name}>
                          {mf.name} ({mf.cagr})
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSipFreqInput('weekly')}
                        className={`h-9 rounded-xl text-xs font-bold border ${
                          sipFreqInput === 'weekly'
                            ? 'bg-[#5F259F] text-white border-[#5F259F]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Weekly SIP
                      </button>
                      <button
                        type="button"
                        onClick={() => setSipFreqInput('monthly')}
                        className={`h-9 rounded-xl text-xs font-bold border ${
                          sipFreqInput === 'monthly'
                            ? 'bg-[#5F259F] text-white border-[#5F259F]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Monthly SIP
                      </button>
                    </div>

                    <input
                      type="number"
                      min="100"
                      max="100000"
                      value={sipAmountInput}
                      onChange={(e) => setSipAmountInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm font-bold font-numeric"
                    />

                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-[#5F259F] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Start Automated SIP</span>
                    </button>
                  </form>

                  {sipFeedback && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs ${
                        sipFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {sipFeedback.text}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-700">
                      Active SIP Plans ({sipPlans.length})
                    </h4>
                    {sipPlans.map((plan) => (
                      <div key={plan.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs font-bold text-slate-900">{plan.fundName}</p>
                            <p className="text-[11px] text-slate-500">
                              {formatINR(plan.amount)} / {plan.frequency} · {plan.installmentsPaid}x
                              ({formatINR(plan.totalInvested)})
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-[#5F259F]">
                            {plan.active ? 'ACTIVE' : 'PAUSED'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!plan.active}
                            onClick={() => handleRunSipNow(plan)}
                            className="flex-1 h-8 rounded-lg bg-[#5F259F] disabled:opacity-50 text-white text-[11px] font-bold"
                          >
                            Deduct Now
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSipPlans((prev) =>
                                prev.map((p) => (p.id === plan.id ? { ...p, active: !p.active } : p))
                              )
                            }
                            className="h-8 px-2.5 rounded-lg bg-[#F4F5F8] text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            {plan.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{plan.active ? 'Pause' : 'Resume'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSipPlans((prev) => prev.filter((p) => p.id !== plan.id))}
                            className="h-8 px-2 rounded-lg bg-rose-50 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: 24K Digital Gold */}
          {goldSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setGoldSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Coins className="w-5 h-5 text-amber-300" />
                    <h3 className="text-sm font-bold">24K Digital Gold</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGoldSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 space-y-3 text-xs">
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-center">
                    <p className="text-[11px] text-amber-800 font-semibold">Your 24K Gold Locker</p>
                    <p className="text-2xl font-bold font-numeric text-amber-950 mt-0.5">
                      {goldGrams} g
                    </p>
                    <p className="text-[11px] text-amber-700 font-numeric">
                      Value: {formatINR(goldGrams * GOLD_RATE_PER_GRAM)} · Live Rate: ₹{GOLD_RATE_PER_GRAM}/g
                    </p>
                  </div>
                  <input
                    type="number"
                    min="10"
                    value={goldRupeeInput}
                    onChange={(e) => setGoldRupeeInput(e.target.value)}
                    placeholder="Amount in ₹"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-bold font-numeric"
                  />
                  {goldFeedback && (
                    <p
                      className={`rounded-xl px-3 py-2 ${
                        goldFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {goldFeedback.text}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleBuyGold}
                      className="h-10 rounded-xl bg-[#5F259F] text-white font-bold"
                    >
                      Buy 24K Gold
                    </button>
                    <button
                      type="button"
                      onClick={handleSellGold}
                      className="h-10 rounded-xl bg-amber-500 text-white font-bold"
                    >
                      Sell All Gold
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Loans & Bank Account Repayment */}
          {loanSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setLoanSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">Loans &amp; Account Repayment</h3>
                    <p className="text-[11px] text-purple-200">
                      SBI Balance: {formatINR(sbiBalance)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoanSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <form onSubmit={handleTakeLoan} className="rounded-2xl bg-[#F4F5F8] p-4 space-y-3">
                    <h4 className="text-xs font-bold text-slate-900">Apply Instant Loan</h4>
                    <select
                      value={loanCategoryInput}
                      onChange={(e) => {
                        setLoanCategoryInput(e.target.value);
                        setLoanTitleInput(e.target.value);
                      }}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                    >
                      <option value="Personal Loan">Personal Loan</option>
                      <option value="Gold Loan">Gold Loan</option>
                      <option value="Bike Loan">Bike Loan</option>
                      <option value="Business Credit">Business Credit</option>
                    </select>
                    <div className="flex items-center gap-2">
                      {[1000, 2000, 5000, 10000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setLoanAmountInput(String(amt))}
                          className="flex-1 h-8 rounded-lg bg-white border border-purple-200 text-[11px] font-bold text-[#5F259F]"
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min="1"
                      max="100000"
                      value={loanAmountInput}
                      onChange={(e) => setLoanAmountInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-sm font-bold font-numeric"
                    />
                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-[#5F259F] text-white text-xs font-bold"
                    >
                      Take Loan (Credit Bank Account)
                    </button>
                  </form>

                  {loanFeedback && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs ${
                        loanFeedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {loanFeedback.text}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-slate-700">Your Loans ({loans.length})</h4>
                    {loans.map((loan) => (
                      <div key={loan.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs font-bold text-slate-900">{loan.title}</p>
                            <p className="text-[11px] text-slate-500">
                              Principal: {formatINR(loan.principal)} · {loan.status.toUpperCase()}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-bold font-numeric ${
                              loan.status === 'repaid' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {loan.status === 'repaid' ? 'PAID' : `Due ${formatINR(loan.remainingAmount)}`}
                          </span>
                        </div>
                        {loan.status === 'active' && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="number"
                              min="1"
                              max={loan.remainingAmount}
                              value={repayAmountMap[loan.id] ?? String(loan.remainingAmount)}
                              onChange={(e) =>
                                setRepayAmountMap((prev) => ({ ...prev, [loan.id]: e.target.value }))
                              }
                              className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs font-numeric"
                            />
                            <button
                              type="button"
                              onClick={() => handleRepayLoan(loan)}
                              className="h-9 px-3 rounded-lg bg-[#5F259F] text-white text-xs font-bold shrink-0"
                            >
                              Pay from Account
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: All Recharge & Bill Categories */}
          {allBillsSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setAllBillsSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold">All Recharge &amp; Utility Bills</h3>
                  <button
                    type="button"
                    onClick={() => setAllBillsSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 grid grid-cols-4 gap-3 text-center">
                  {[
                    { label: 'Mobile Recharge', icon: Smartphone },
                    { label: 'DTH', icon: Tv },
                    { label: 'Electricity', icon: Lightbulb },
                    { label: 'Credit Card', icon: CreditCard },
                    { label: 'FASTag Recharge', icon: Zap },
                    { label: 'Piped Gas', icon: Flame },
                    { label: 'Water Bill', icon: Droplets },
                    { label: 'Broadband', icon: Wifi },
                  ].map(({ label, icon: Icon }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setAllBillsSheetOpen(false);
                        setBillFeedback(null);
                        setBillSheetOpen(label);
                      }}
                      className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-purple-50"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight">
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Bill Pay with Recharge Plans */}
          {billSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setBillSheetOpen(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold">{billSheetOpen}</h3>
                  <button
                    type="button"
                    onClick={() => setBillSheetOpen(null)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handlePayBill} className="p-5 space-y-3 text-xs">
                  <select
                    value={billOperatorInput}
                    onChange={(e) => setBillOperatorInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 font-semibold"
                  >
                    <option value="Jio / Tata / State Board">Default Provider</option>
                    <option value="Jio Prepaid">Jio Prepaid</option>
                    <option value="Airtel">Airtel</option>
                    <option value="Vi">Vi</option>
                    <option value="Tata Play DTH">Tata Play DTH</option>
                    <option value="State Electricity">State Electricity Board</option>
                  </select>
                  <input
                    type="text"
                    value={billNumberInput}
                    onChange={(e) => setBillNumberInput(e.target.value)}
                    placeholder={`Enter ${billSheetOpen} number / Consumer ID`}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200"
                  />

                  {billSheetOpen.includes('Mobile') && (
                    <div className="grid grid-cols-2 gap-2">
                      {RECHARGE_PLANS.map((plan) => (
                        <button
                          key={plan.price}
                          type="button"
                          onClick={() => setBillAmountInput(String(plan.price))}
                          className={`p-2 rounded-xl border text-left ${
                            Number(billAmountInput) === plan.price
                              ? 'border-[#5F259F] bg-purple-50'
                              : 'border-slate-200'
                          }`}
                        >
                          <p className="font-bold text-[#5F259F] font-numeric">₹{plan.price}</p>
                          <p className="text-[10px] text-slate-600">{plan.validity}</p>
                          <p className="text-[10px] text-slate-400 truncate">{plan.data}</p>
                        </button>
                      ))}
                    </div>
                  )}

                  <input
                    type="number"
                    min="1"
                    max="100000"
                    value={billAmountInput}
                    onChange={(e) => setBillAmountInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-bold font-numeric"
                  />

                  {billFeedback && (
                    <p className="text-xs rounded-xl px-3 py-2 bg-rose-50 text-rose-700">
                      {billFeedback.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-[#5F259F] text-white font-bold"
                  >
                    Proceed to Pay ₹{billAmountInput}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Modal: Insurance Policies */}
          {insuranceSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setInsuranceSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold">PayPulse Insurance (Demo)</h3>
                  <button
                    type="button"
                    onClick={() => setInsuranceSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 space-y-3 text-xs">
                  {insuranceFeedback && (
                    <div
                      className={`rounded-xl px-3 py-2 ${
                        insuranceFeedback.ok
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {insuranceFeedback.text}
                    </div>
                  )}
                  {INSURANCE_PLANS.map((p) => {
                    const Icon = p.icon;
                    return (
                      <div
                        key={p.type}
                        className="rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{p.type}</p>
                            <p className="text-[11px] text-slate-500">
                              {p.plan} · {p.cover}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBuyInsurance(p)}
                          className="px-3 py-2 rounded-xl bg-[#5F259F] text-white font-bold font-numeric shrink-0"
                        >
                          ₹{p.premium}
                        </button>
                      </div>
                    );
                  })}

                  {policies.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <p className="font-bold text-slate-700">Active Policies ({policies.length})</p>
                      {policies.map((pol) => (
                        <div key={pol.id} className="rounded-xl bg-emerald-50 p-2.5 text-emerald-900">
                          <p className="font-bold">
                            {pol.type} · {pol.coverAmount}
                          </p>
                          <p className="text-[10px]">Valid until {pol.validUntil}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Travel & Metro Tickets */}
          {travelSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setTravelSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Ticket className="w-5 h-5" />
                    <h3 className="text-sm font-bold">Travel &amp; Metro Tickets</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTravelSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  <form onSubmit={handleBookTravel} className="space-y-3">
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['Metro', 'Bus', 'Train', 'Flight'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setTravelMode(m);
                            setTravelFare(m === 'Metro' ? '60' : m === 'Bus' ? '250' : m === 'Train' ? '480' : '3800');
                          }}
                          className={`h-9 rounded-xl font-bold border ${
                            travelMode === m
                              ? 'bg-[#5F259F] text-white border-[#5F259F]'
                              : 'bg-[#F4F5F8] text-slate-700 border-slate-200'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={travelFrom}
                        onChange={(e) => setTravelFrom(e.target.value)}
                        placeholder="From"
                        className="h-10 px-3 rounded-xl border border-slate-200"
                      />
                      <input
                        type="text"
                        value={travelTo}
                        onChange={(e) => setTravelTo(e.target.value)}
                        placeholder="To"
                        className="h-10 px-3 rounded-xl border border-slate-200"
                      />
                    </div>
                    <input
                      type="number"
                      min="1"
                      value={travelFare}
                      onChange={(e) => setTravelFare(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 font-bold font-numeric"
                    />
                    {travelFeedback && (
                      <p
                        className={`rounded-xl px-3 py-2 ${
                          travelFeedback.ok
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {travelFeedback.text}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-[#5F259F] text-white font-bold"
                    >
                      Book {travelMode} Ticket (₹{travelFare})
                    </button>
                  </form>

                  {tickets.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <p className="font-bold text-slate-700">Booked Tickets</p>
                      {tickets.map((tkt) => (
                        <div
                          key={tkt.id}
                          className="rounded-xl bg-[#F4F5F8] p-3 flex items-center justify-between"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {tkt.mode}: {tkt.route}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500">PNR: {tkt.pnr}</p>
                          </div>
                          <span className="font-bold font-numeric text-[#5F259F]">
                            {formatINR(tkt.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal: PhonePe Wallet */}
          {walletSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setWalletSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold">PayPulse Demo Wallet</h3>
                  <button
                    type="button"
                    onClick={() => setWalletSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleWalletTopup} className="p-5 space-y-3 text-xs">
                  <div className="rounded-xl bg-purple-50 p-3 text-center">
                    <p className="text-slate-600">Wallet Balance</p>
                    <p className="text-xl font-bold font-numeric text-[#5F259F] mt-0.5">
                      {formatINR(walletBalance)}
                    </p>
                  </div>
                  <label className="block font-semibold text-slate-700">
                    Top-up from SBI •• 4821 ({formatINR(sbiBalance)})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={sbiBalance}
                    value={walletTopupInput}
                    onChange={(e) => setWalletTopupInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-bold font-numeric"
                  />
                  <button
                    type="submit"
                    className="w-full h-10 rounded-xl bg-[#5F259F] text-white font-bold"
                  >
                    Add Money to Wallet
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Modal: Rewards & Scratch Cards */}
          {rewardsSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setRewardsSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm max-h-[82vh] overflow-y-auto rounded-3xl bg-white shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    <h3 className="text-sm font-bold">Rewards &amp; Scratch Cards</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRewardsSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 grid grid-cols-2 gap-3 text-xs">
                  {scratchCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleScratchCard(card.id)}
                      className={`rounded-2xl p-4 text-center space-y-2 border ${
                        card.scratched
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-gradient-to-br from-[#5F259F] to-[#8338D3] border-purple-700 text-white shadow-md'
                      }`}
                    >
                      <Gift className="w-7 h-7 mx-auto" />
                      {card.scratched ? (
                        <>
                          <p className="text-base font-bold font-numeric">Won {formatINR(card.amount)}</p>
                          <p className="text-[10px]">Added to Wallet</p>
                        </>
                      ) : (
                        <>
                          <p className="font-bold">Tap to Scratch</p>
                          <p className="text-[10px] text-purple-200">{card.title}</p>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Refer & Earn */}
          {referSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setReferSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold">Refer &amp; Earn ₹100</h3>
                  <button
                    type="button"
                    onClick={() => setReferSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 text-center space-y-3 text-xs">
                  <Users className="w-10 h-10 text-[#5F259F] mx-auto" />
                  <p className="font-bold text-slate-900">Invite friends with your Pay ID</p>
                  <p className="font-mono bg-[#F4F5F8] py-2 rounded-xl text-[#5F259F] font-bold">
                    {payId}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      adjustAccountBalance('wallet', 100);
                      setReferSheetOpen(false);
                      playPaymentTone();
                    }}
                    className="w-full h-10 rounded-xl bg-[#5F259F] text-white font-bold"
                  >
                    Claim ₹100 Referral Bonus
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal: My Receive QR Code */}
          {myQrSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setMyQrSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">My PayPulse Demo QR</h3>
                    <p className="text-[11px] text-purple-200">{displayName} · Simulation ID</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMyQrSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 text-center space-y-4">
                  <div className="inline-block p-3 rounded-2xl border-2 border-purple-100 bg-white shadow-sm">
                    {myQrDataUrl ? (
                      <img src={myQrDataUrl} alt="My PayPulse QR" className="w-52 h-52 mx-auto" />
                    ) : (
                      <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                        Generating QR...
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F4F5F8] p-3 flex items-center justify-between gap-2">
                    <div className="text-left min-w-0">
                      <p className="text-[10px] text-slate-500">Your Pay ID</p>
                      <p className="text-xs font-mono font-bold text-[#5F259F] truncate">{payId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(payId);
                        setCopiedId(true);
                        window.setTimeout(() => setCopiedId(false), 1600);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#5F259F] text-white text-[11px] font-bold shrink-0"
                    >
                      {copiedId ? 'Copied!' : 'Copy ID'}
                    </button>
                  </div>

                  {!authUser && (
                    <button
                      type="button"
                      onClick={() => void handleConnectGoogle()}
                      className="w-full h-10 rounded-xl bg-purple-50 text-[#5F259F] border border-purple-200 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Connect Google for 2-Phone Live Receive</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal: Profile, UPI PIN & Two-Phone Firebase Sync */}
          {profileSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setProfileSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl"
              >
                <div className="bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">Profile, UPI PIN &amp; 2-Phone Sync</h3>
                    <p className="text-[11px] text-purple-200 truncate">
                      {authUser ? authUser.email : 'Local Mode (No login required)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProfileSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <form onSubmit={handleSaveProfile} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Name / Shop Name
                      </label>
                      <input
                        type="text"
                        value={regNameDraft}
                        onChange={(e) => setRegNameDraft(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          2-Phone Pay ID
                        </label>
                        <input
                          type="text"
                          value={regPayIdDraft}
                          onChange={(e) => setRegPayIdDraft(normalizePayId(e.target.value))}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          4-Digit UPI PIN
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          value={regPinDraft}
                          onChange={(e) => setRegPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {regFeedback && (
                      <p
                        className={`text-xs rounded-xl px-3 py-2 ${
                          regFeedback.ok
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {regFeedback.text}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={regSaving}
                      className="w-full h-10 rounded-xl bg-[#5F259F] hover:bg-[#4C1D82] text-white text-xs font-bold"
                    >
                      {regSaving ? 'Saving...' : 'Save Profile & UPI PIN'}
                    </button>
                  </form>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    {authError && (
                      <p className="text-xs text-rose-700 bg-rose-50 rounded-xl px-3 py-2">
                        {authError}
                      </p>
                    )}
                    {authUser ? (
                      <button
                        type="button"
                        onClick={() => void handleDisconnectGoogle()}
                        className="w-full h-10 rounded-xl border border-slate-200 text-rose-600 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-rose-50"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Disconnect Google Two-Phone Sync</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConnectGoogle()}
                        className="w-full h-10 rounded-xl bg-purple-50 text-[#5F259F] border border-purple-200 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign in with Google for 2-Phone Live Sync</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal: Guide */}
          {guideSheetOpen && (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setGuideSheetOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl"
              >
                <div className="sticky top-0 bg-[#5F259F] text-white px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5" />
                    <h3 className="text-sm font-bold">PayPulse Features &amp; Guide</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuideSheetOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-white/15"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-5 space-y-3 text-xs text-slate-600 leading-relaxed">
                  <div className="rounded-xl bg-purple-50 border border-purple-100 p-3 text-[#4C1D82] space-y-1.5">
                    <p className="font-bold">Two-Phone Real-Time Payment &amp; Soundbox:</p>
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>Tap Profile (top-left) on both phones and sign in with two Google accounts.</li>
                      <li>On Phone 1, scan Phone 2&apos;s QR (or enter its Pay ID) and enter UPI PIN (default 1234).</li>
                      <li>Phone 2 automatically shows the incoming message + speaks via Hindi/English Soundbox!</li>
                    </ol>
                  </div>
                  <p>
                    <strong>All Features Included:</strong> To Mobile, Bank &amp; UPI, Self Account Transfer (SBI/HDFC/Wallet), Check Balance with PIN, Mutual Fund Auto-SIP (Weekly/Monthly), 24K Digital Gold, Loans &amp; Account Repayment, Mobile/DTH/Electricity/FASTag Bills, Insurance, Travel Tickets, Scratch Cards, and History Check + Send Back.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Simulation Note: This is a demonstration wallet UI and does not process real bank money.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* QR Scanner Modal */}
          <QrScannerModal
            isOpen={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onScanned={(scannedId, label) => {
              setScannerOpen(false);
              openPayModal('upi', scannedId, label);
            }}
          />
        </div>
      </div>
    </AppErrorBoundary>
  );
}

export default App;

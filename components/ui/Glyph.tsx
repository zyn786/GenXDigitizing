import type { ReactNode } from "react";
import {
  Activity, Archive, Award, Backpack, Banknote, Bell, Briefcase, Building2, Camera,
  ChartColumn, Check, CircleCheck, CircleHelp, CircleX, ClipboardList, Clock, CreditCard,
  Crown, Download, Dumbbell, Eye, EyeOff, Factory, Flag, Flame, Folder, FolderOpen,
  Gem, Gift, Globe, Hand, Handshake, HardHat, Hash, Headphones, Heart, Image, Inbox,
  Infinity as InfinityIcon, Key, Layers, Lightbulb, Lock, Mail, MailOpen, MapPin,
  Medal, MessageCircle, Mic, MousePointerClick, NotebookPen, Package, Palette, Paperclip,
  PartyPopper, PenTool, Phone, Pin, Puzzle, Receipt, RefreshCw, Rocket, Ruler, Save,
  Scissors, Search, Settings, Shirt, ShieldCheck, ShoppingBag, Signature, Smile, Sparkle, Sparkles, Star,   Target, ThumbsUp, Timer, TriangleAlert, Trophy, Type, Undo2, Upload, User, Wallet, Wrench, X, Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Beanie, Cap, Jacket, Needle, Patch, Spool, Towel } from "@/components/ui/craft-icons";

/**
 * Emoji -> line icon. The UI used ~600 emoji as icons, which render differently
 * on every OS and are the clearest "generated" tell. Data can keep its emoji
 * strings; render them through <Glyph e={...} /> and they come out as icons that
 * take the surrounding font size and text colour.
 */
const MAP: Record<string, LucideIcon> = {
  "⚽": Trophy, "✂": Scissors, "✉": Mail, "✍": Signature, "✏": PenTool, "✓": Check, "✕": X,
  "✦": Sparkle, "❓": CircleHelp, "❔": CircleHelp, "❤": Heart, "✅": CircleCheck,
  "✨": Sparkles, "❌": CircleX, "♻": RefreshCw, "⚠": TriangleAlert, "⚡": Zap, "♾": InfinityIcon,
  "⚙": Settings, "🌍": Globe, "🌐": Globe, "🎀": Gift, "🎁": Gift, "🎉": PartyPopper,
  "🎒": Backpack, "🎤": Mic, "🎧": Headphones, "🎨": Palette, "🎩": Layers, "🎯": Target,
  "🎽": Shirt, "🏁": Flag, "🏃": Activity, "🏅": Medal, "🏆": Trophy, "🏗": HardHat,
  "🏢": Building2, "🏭": Factory, "🏷": Patch, "👁": Eye, "👆": MousePointerClick, "👋": Hand,
  "👍": ThumbsUp, "👑": Crown, "👔": Briefcase, "👕": Shirt, "👖": Shirt, "👜": ShoppingBag,
  "👤": User, "👨": User, "👨💼": User, "💎": Gem, "💡": Lightbulb, "💪": Dumbbell, "💬": MessageCircle,
  "💯": Award, "💰": Wallet, "💳": CreditCard, "💵": Banknote, "💸": Banknote,
  "💼": Briefcase, "💾": Save, "📁": Folder, "📂": FolderOpen, "📊": ChartColumn,
  "📋": ClipboardList, "📌": Pin, "📍": MapPin, "📎": Paperclip, "📏": Ruler, "📐": Ruler,
  "📝": NotebookPen, "📞": Phone, "📤": Upload, "📥": Download, "📦": Package, "📧": Mail,
  "📬": MailOpen, "📭": Inbox, "📸": Camera, "🔄": RefreshCw, "🔍": Search, "🔐": Lock,
  "🔑": Key, "🔒": Lock, "🔔": Bell, "🔢": Hash, "🔤": Type, "🔥": Flame, "🔧": Wrench,
  "🕐": Clock, "🖼": Image, "🗄": Archive, "😂": Smile, "😊": Smile, "🤩": Smile,
  "🙈": EyeOff, "🙏": Handshake, "🚀": Rocket, "🛡": ShieldCheck, "🤝": Handshake,
  "🧢": Cap, "🧣": Beanie, "🧥": Jacket, "🧩": Puzzle, "🧵": Spool, "🧶": Spool,
  "🧸": Smile, "🧾": Receipt, "🪡": Needle, "🪣": Towel, "↩": Undo2, "⏱": Timer, "⭐": Star, "🌟": Star,
};

export function Glyph({
  e,
  className,
  strokeWidth = 1.75,
}: {
  e: ReactNode;
  className?: string;
  strokeWidth?: number;
}) {
  if (typeof e !== "string") return <>{e}</>;
  const Icon = MAP[e.replace(/[\uFE0F\u200D]/g, "").trim()];
  if (!Icon) return <>{e}</>;
  return (
    <Icon
      size="1em"
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={cn("inline-block shrink-0 align-[-0.125em]", className)}
    />
  );
}

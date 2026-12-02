import {
  ArrowLeftRight,
  ArrowRightLeft,
  Banknote,
  Building2,
  Car,
  Circle,
  CircleHelp,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "arrow-left-right": ArrowLeftRight,
  "arrow-right-left": ArrowRightLeft,
  banknote: Banknote,
  building: Building2,
  car: Car,
  circle: Circle,
  "circle-help": CircleHelp,
  "credit-card": CreditCard,
  "gamepad-2": Gamepad2,
  gift: Gift,
  "graduation-cap": GraduationCap,
  "hand-coins": HandCoins,
  "heart-pulse": HeartPulse,
  home: Home,
  landmark: Landmark,
  laptop: Laptop,
  "paw-print": PawPrint,
  "piggy-bank": PiggyBank,
  plane: Plane,
  receipt: Receipt,
  repeat: Repeat,
  "rotate-ccw": RotateCcw,
  "shield-check": ShieldCheck,
  shirt: Shirt,
  "shopping-basket": ShoppingBasket,
  "shopping-cart": ShoppingCart,
  sparkles: Sparkles,
  "trending-up": TrendingUp,
  utensils: Utensils,
  wallet: Wallet,
  zap: Zap,
};

export function CategoryIcon({
  name,
  className = "h-4 w-4",
}: {
  name?: string | null;
  className?: string;
}) {
  const Icon = ICONS[name ?? "circle"] ?? Circle;
  return <Icon className={className} aria-hidden />;
}

export const CATEGORY_ICON_OPTIONS = Object.keys(ICONS);

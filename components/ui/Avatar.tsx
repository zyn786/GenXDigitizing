import Image from "next/image";
import { cn, getInitials } from "@/lib/utils";

const ROLE_GRADIENTS: Record<string, string> = {
  admin: "#F43F5E",
  crm: "#06B6D4",
  client: "#2563EB",
  designer: "#F59E0B",
  default: "#2563EB",
};

interface AvatarProps {
  name: string;
  src?: string | null;
  role?: string;
  size?: number;
  className?: string;
  gradient?: string;
}

export function Avatar({ name, src, role, size = 32, className, gradient }: AvatarProps) {
  const grad = gradient ?? ROLE_GRADIENTS[role ?? "default"] ?? ROLE_GRADIENTS.default;
  const initials = getInitials(name || "?");
  const fontSize = Math.max(10, Math.round(size * 0.35));

  if (src) {
    return (
      <div
        className={cn("relative flex-shrink-0 overflow-hidden rounded-full", className)}
        style={{ width: size, height: size }}
      >
        <Image src={src} alt={name} fill className="object-cover" sizes={`${size}px`} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-shrink-0 items-center justify-center rounded-full",
        "select-none font-syne font-bold text-white",
        className
      )}
      style={{
        width: size,
        height: size,
        background: grad,
        fontSize,
      }}
    >
      {initials}
    </div>
  );
}

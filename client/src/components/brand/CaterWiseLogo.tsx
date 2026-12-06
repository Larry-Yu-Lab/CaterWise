import Image from "next/image";

import { cn } from "@/lib/utils";

type CaterWiseLogoProps = {
  variant?: "wordmark" | "mark";
  size?: "xs" | "sm" | "md" | "lg";
  priority?: boolean;
  className?: string;
};

const WORDMARK_CLASSES = {
  xs: "h-7 w-auto",
  sm: "h-9 w-auto",
  md: "h-11 w-auto",
  lg: "h-14 w-auto sm:h-16",
} as const;

const MARK_CLASSES = {
  xs: "h-6 w-6",
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-14 w-14",
} as const;

export function CaterWiseLogo({
  variant = "wordmark",
  size = "sm",
  priority = false,
  className,
}: CaterWiseLogoProps) {
  if (variant === "mark") {
    return (
      <Image
        src="/caterwise-mark.png"
        alt="CaterWise"
        width={152}
        height={152}
        priority={priority}
        className={cn(
          "object-contain select-none",
          MARK_CLASSES[size],
          className,
        )}
      />
    );
  }

  return (
    <Image
      src="/caterwise-logo.png"
      alt="CaterWise"
      width={383}
      height={145}
      priority={priority}
      className={cn(
        "object-contain select-none",
        WORDMARK_CLASSES[size],
        className,
      )}
    />
  );
}

"use client";

import { useEffect, useState } from "react";

export function useModifierKey() {
  const [isMac, setIsMac] = useState(() => {
    // Safe client-side check; navigator may be undefined during SSR
    if (typeof window === "undefined") return false;
    return /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  });

  const modKey = isMac ? "⌘" : "Ctrl";

  return { isMac, modKey };
}
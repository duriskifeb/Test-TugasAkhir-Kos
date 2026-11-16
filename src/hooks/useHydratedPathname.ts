"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const subscribe = () => () => {};
const getServerPathname = () => "";

export function useHydratedPathname() {
  const pathname = usePathname() ?? "";
  return useSyncExternalStore(subscribe, () => pathname, getServerPathname);
}

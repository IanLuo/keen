import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import sample from "../packs/sample.json";
import type { Card, DismissRequest, PackStatus, SummonEvent } from "./types";

export const sampleCards = sample.cards as Card[];

export function inTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function loadPack(): Promise<PackStatus> {
  if (!inTauri()) {
    return { revision: "sample", cards: sampleCards, source: "sample" };
  }
  return invoke<PackStatus>("pack_status");
}

export function onSummon(handler: (event: SummonEvent) => void): Promise<() => void> {
  if (!inTauri()) return Promise.resolve(() => {});
  return listen<SummonEvent>("keen-summon", (event) => handler(event.payload));
}

export async function dismiss(request: DismissRequest): Promise<void> {
  if (!inTauri()) {
    window.__KEEN_DISMISS = request;
    document.documentElement.dataset.dismissed = request.mode;
    return;
  }
  document.documentElement.dataset.dismissed = "";
  await invoke("dismiss", {
    mode: request.mode,
    text: request.text,
    replaceSelection: request.replaceSelection,
  });
}

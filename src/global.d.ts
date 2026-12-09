import type { Card } from "./types";
import type { State } from "./reduce";
import type { DismissRequest } from "./types";

export type KeenTestApi = {
  summon: (text: string, hadSelection?: boolean) => void;
  setLatest: (cards: Card[], revision: string) => void;
  state: () => State;
};

declare global {
  interface Window {
    __KEEN_TEST__?: KeenTestApi;
    __KEEN_DISMISS?: DismissRequest;
  }
}

export {};

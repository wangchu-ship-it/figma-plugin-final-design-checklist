import type { ReviewNote, ReviewStore } from "./types";

const KEY = "qa-review-v1";

export function loadReview(): ReviewStore {
  try {
    const raw = figma.root.getPluginData(KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as ReviewStore;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveReview(store: ReviewStore) {
  figma.root.setPluginData(KEY, JSON.stringify(store));
}

export function upsertReview(
  store: ReviewStore,
  findingId: string,
  patch: Partial<Pick<ReviewNote, "status" | "comment">>,
): ReviewStore {
  if (!findingId) {
    return store;
  }

  const current = store[findingId] ?? { status: "open" as const, comment: "", updatedAt: 0 };
  const next: ReviewStore = {
    ...store,
    [findingId]: {
      status: patch.status ?? current.status,
      comment: patch.comment ?? current.comment,
      updatedAt: Date.now(),
    },
  };
  saveReview(next);
  return next;
}

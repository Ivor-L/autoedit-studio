// Direction changes are a reviewable diff, never a silent rewrite of projects/radar.
import type { ContentDirectionInput, DirectionState } from "./discovery";

export const DIRECTION_FIELDS = ["name", "identity", "audience", "platform", "valueProposition", "goal", "format", "resources", "boundaries", "pillars", "keywords", "styleName"] as const;
export type DirectionField = (typeof DIRECTION_FIELDS)[number];
export interface DirectionChange { field: DirectionField; before: string; after: string }
const display = (value: string | string[] | undefined) => Array.isArray(value) ? value.join(" · ") : value || "";

export function directionChanges(previous: ContentDirectionInput | null, next: ContentDirectionInput): DirectionChange[] {
  return DIRECTION_FIELDS.flatMap((field) => {
    const before = previous ? display(previous[field]) : "";
    const after = display(next[field]);
    return before === after ? [] : [{ field, before, after }];
  });
}

export function directionImpact(state: DirectionState, next: ContentDirectionInput, applyRadar: boolean) {
  return {
    changes: directionChanges(state.direction, next),
    addedKeywords: applyRadar ? next.keywords.filter((word) => !state.radarConfig.keywords.includes(word)) : [],
    retainedKeywords: state.radarConfig.keywords.filter((word) => !next.keywords.includes(word)),
    addedPlatforms: applyRadar && !state.radarConfig.platforms.includes(next.platform) ? [next.platform] : [],
    revision: (state.direction?.revision ?? 0) + 1,
  };
}

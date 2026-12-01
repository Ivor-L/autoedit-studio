import { type ModelInfo } from "@pi-desktop/shared";
import { availableRecentModels, type SessionModelProvider, type SessionModelSettings, type SessionModelRef } from "../../lib/session-model";

/** Only configured chat models with published, finite token prices qualify for idle work. */
export function styleBackgroundModel(providers: readonly SessionModelProvider[], discovered: Record<string, ModelInfo[]>, settings: SessionModelSettings = {}): SessionModelRef {
  const candidates = providers.flatMap(provider => (provider.models?.length ? provider.models.map(model => model.id) : [provider.defaultModelId])
    .filter((id): id is string => Boolean(id)).flatMap(modelId => {
      const models = discovered[provider.id] ?? [];
      const model = models.find(item => item.providerId === provider.id && item.modelId.toLowerCase() === modelId.toLowerCase());
      const binding = { providerId: provider.id, modelId };
      if (!model || !model.capabilities?.includes("text") || model.discoveryState === "unlisted" || model.status === "deprecated" || model.toolCall === false
        || model.modalities?.output && !model.modalities.output.includes("text")
        || !availableRecentModels([binding], [provider], settings, models).length) return [];
      const input = model.cost?.input, output = model.cost?.output;
      if (typeof input !== "number" || typeof output !== "number" || !Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return [];
      // Equal input/output token budget; unknown prices are never assumed free.
      return [{ binding, cost: input + output }];
    }));
  candidates.sort((a, b) => a.cost - b.cost || a.binding.providerId.localeCompare(b.binding.providerId) || a.binding.modelId.localeCompare(b.binding.modelId));
  if (!candidates.length) throw new Error("No configured text model with known token costs is available for background style distillation");
  return candidates[0].binding;
}

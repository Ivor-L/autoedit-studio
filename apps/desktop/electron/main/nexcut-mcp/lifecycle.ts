import type { NexcutMcpService } from "./service";

type SecretStorage = {
  isEncryptionAvailable(): boolean;
  encryptString(plain: string): Buffer;
  decryptString(cipher: Buffer): string;
};

/** No plaintext fallback, including platforms where Electron cannot encrypt. */
export function createNexcutMcpProtection(storage: SecretStorage) {
  const assertAvailable = () => {
    if (!storage.isEncryptionAvailable()) {
      throw Object.assign(new Error("Secure credential storage is unavailable"), { errorCode: "SECURE_STORAGE_UNAVAILABLE" });
    }
  };
  return {
    protect(plain: string): string {
      assertAvailable();
      return storage.encryptString(plain).toString("base64");
    },
    unprotect(cipher: string): string {
      assertAvailable();
      return storage.decryptString(Buffer.from(cipher, "base64"));
    },
  };
}

/** Revoke while OAuth still exists; always stop polling, even on a remote failure. */
export async function disableNexcutMcpForLogout(service: Pick<NexcutMcpService, "status" | "configure" | "dispose">): Promise<void> {
  try {
    const state = await service.status();
    const next = await service.configure({ enabled: false, allowEdits: state.allowEdits, name: state.name });
    if (next.errorCode === "revocation_pending") {
      throw Object.assign(new Error("Editing MCP revocation is pending; retry before signing out"), { errorCode: "MCP_REVOCATION_PENDING" });
    }
  } finally {
    service.dispose();
  }
}

import type { AppStorageData, PasswordResetRequest } from '../types/cognitive';
import { generateTemporaryPassword } from './cryptoService';
import { storageService } from './storageService';

/**
 * Pluggable delivery provider contract so real email delivery (EmailJS, Supabase, Firebase,
 * or custom clinic SMTP) can be wired later without refactoring any UI components.
 */
export interface ResetRequestDeliveryProvider {
  readonly id: 'local-admin' | 'emailjs' | 'supabase' | 'firebase';
  notifyAdmin?(request: PasswordResetRequest, adminEmail?: string): Promise<void>;
}

const localOfflineProvider: ResetRequestDeliveryProvider = {
  id: 'local-admin',
  async notifyAdmin() {
    // 100% offline-first: request is logged locally for the device Admin Console.
  },
};

class ResetRequestService {
  private provider: ResetRequestDeliveryProvider = localOfflineProvider;

  public setProvider(provider: ResetRequestDeliveryProvider): void {
    this.provider = provider;
  }

  public getProviderId(): ResetRequestDeliveryProvider['id'] {
    return this.provider.id;
  }

  public async submitResetRequest(
    data: AppStorageData,
    params: { email: string; profileId?: string; note?: string }
  ): Promise<{
    ok: boolean;
    error?: string;
    nextData?: AppStorageData;
    request?: PasswordResetRequest;
    confirmationMessage?: string;
  }> {
    const cleanEmail = params.email.trim().slice(0, 80);
    if (cleanEmail.length < 3) {
      return { ok: false, error: 'Please enter your account email or profile name.' };
    }

    // Prioritize exact email or profile name match over any pre-selected dropdown profileId
    const lower = cleanEmail.toLowerCase();
    const matchedByInput = data.profiles.find(
      (p) =>
        (p.email && p.email.trim().toLowerCase() === lower) ||
        p.name.trim().toLowerCase() === lower
    );
    const matched =
      matchedByInput ??
      (params.profileId ? data.profiles.find((p) => p.id === params.profileId) : undefined);

    const request: PasswordResetRequest = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `rst_${crypto.randomUUID().slice(0, 12)}`
          : `rst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      email: cleanEmail,
      profileId: matched?.id,
      profileName: matched?.name,
      note: params.note?.trim().slice(0, 160) || undefined,
      requestedAt: Date.now(),
      status: 'pending',
    };

    const nextData: AppStorageData = {
      ...data,
      passwordResetRequests: [request, ...(data.passwordResetRequests ?? [])].slice(0, 50),
      updatedAt: Date.now(),
    };

    const saveRes = storageService.save(nextData);
    if (!saveRes.ok) {
      return { ok: false, error: saveRes.error ?? 'Unable to save reset request locally.' };
    }

    if (this.provider.notifyAdmin) {
      await this.provider.notifyAdmin(request, data.adminAccount?.email);
    }

    return {
      ok: true,
      nextData,
      request,
      confirmationMessage:
        'Your reset request has been logged for the device Admin. Contact your clinic/school/family admin to receive a temporary password.',
    };
  }

  public async resolveWithTemporaryPassword(
    data: AppStorageData,
    requestId: string,
    targetProfileId: string
  ): Promise<{
    ok: boolean;
    error?: string;
    tempPassword?: string;
    profileName?: string;
    nextData?: AppStorageData;
  }> {
    const targetProfile = data.profiles.find((p) => p.id === targetProfileId);
    if (!targetProfile) {
      return { ok: false, error: 'Please select a matching user profile for this reset request.' };
    }

    const tempPassword = generateTemporaryPassword();
    const { nextData: afterPin, saveResult } = await storageService.resetUserPinAsync(
      data,
      targetProfile.id,
      tempPassword
    );
    if (!saveResult.ok) {
      return { ok: false, error: saveResult.error ?? 'Failed to apply temporary password.' };
    }

    const nextData: AppStorageData = {
      ...afterPin,
      passwordResetRequests: (afterPin.passwordResetRequests ?? []).map((req) =>
        req.id === requestId
          ? {
              ...req,
              profileId: targetProfile.id,
              profileName: targetProfile.name,
              status: 'resolved' as const,
              resolvedAt: Date.now(),
            }
          : req
      ),
      updatedAt: Date.now(),
    };

    const finalSave = storageService.save(nextData);
    if (!finalSave.ok) {
      return { ok: false, error: finalSave.error ?? 'Failed to resolve request.' };
    }

    return {
      ok: true,
      tempPassword,
      profileName: targetProfile.name,
      nextData,
    };
  }

  public dismissRequest(
    data: AppStorageData,
    requestId: string
  ): { nextData: AppStorageData; saveResult: { ok: boolean; error?: string } } {
    const nextData: AppStorageData = {
      ...data,
      passwordResetRequests: (data.passwordResetRequests ?? []).filter(
        (req) => req.id !== requestId
      ),
      updatedAt: Date.now(),
    };
    const saveResult = storageService.save(nextData);
    return { nextData, saveResult };
  }
}

export const resetRequestService = new ResetRequestService();

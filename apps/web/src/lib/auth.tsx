import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AccountProfile,
  ApiErrorBody,
  AuthResponse,
  SignInInput,
  SignUpInput,
} from "@tessera/contracts";
import { clearIdentity, getSavedAccount, getToken, saveAccount, saveName, saveToken } from "./identity";
import { SERVER_URL } from "./serverUrl";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  token?: string | null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${SERVER_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Cannot reach the Tessera server. Check your connection and try again.",
      "NETWORK",
      0,
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const body = payload as Partial<ApiErrorBody> | null;
    throw new ApiError(
      body?.message ?? "Something went wrong. Try again.",
      body?.code ?? "INTERNAL",
      response.status,
    );
  }
  return payload as T;
}

interface AuthContextValue {
  account: AccountProfile | null;
  loading: boolean;
  signIn: (input: SignInInput) => Promise<AccountProfile>;
  signUp: (
    input: Omit<SignUpInput, "acceptTerms" | "ageConfirmed">,
  ) => Promise<AccountProfile>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  updateName: (name: string) => Promise<void>;
  updateAvatar: (avatar: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  resetPassword: (token: string, password: string) => Promise<AccountProfile>;
  verifyEmail: (token: string) => Promise<AccountProfile>;
  resendVerification: () => Promise<string>;
  refresh: () => Promise<void>;
  downloadExport: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setAccount(null);
      setLoading(false);
      return;
    }
    try {
      const result = await apiRequest<{ account: AccountProfile }>(
        "/api/auth/me",
        { token },
      );
      setAccount(result.account);
      saveName(result.account.name);
      saveAccount(result.account);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearIdentity();
        setAccount(null);
      } else {
        // Keep the user signed in when the server cannot be reached.
        const cached = getSavedAccount<AccountProfile>();
        setAccount(cached);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const applySession = useCallback((result: AuthResponse) => {
    saveToken(result.token);
    saveName(result.account.name);
    saveAccount(result.account);
    setAccount(result.account);
    return result.account;
  }, []);

  const signIn = useCallback(
    async (input: SignInInput) => {
      const result = await apiRequest<AuthResponse>("/api/auth/signin", {
        method: "POST",
        body: input,
      });
      return applySession(result);
    },
    [applySession],
  );

  const signUp = useCallback(
    async (input: Omit<SignUpInput, "acceptTerms" | "ageConfirmed">) => {
      const result = await apiRequest<AuthResponse>("/api/auth/signup", {
        method: "POST",
        body: { ...input, acceptTerms: true, ageConfirmed: true },
      });
      return applySession(result);
    },
    [applySession],
  );

  const clearLocalSession = useCallback(() => {
    clearIdentity();
    setAccount(null);
  }, []);

  const signOut = useCallback(async () => {
    const token = getToken();
    try {
      if (token) {
        await apiRequest("/api/auth/signout", { method: "POST", token });
      }
    } catch {
      // The local session is cleared even if the server cannot be reached.
    }
    clearLocalSession();
  }, [clearLocalSession]);

  const signOutEverywhere = useCallback(async () => {
    const token = getToken();
    if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
    await apiRequest("/api/auth/signout-all", { method: "POST", token });
    clearLocalSession();
  }, [clearLocalSession]);

  const updateName = useCallback(async (name: string) => {
    const token = getToken();
    if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
    const result = await apiRequest<{ account: AccountProfile }>(
      "/api/auth/profile",
      { method: "PATCH", token, body: { name } },
    );
    saveName(result.account.name);
    saveAccount(result.account);
    setAccount(result.account);
  }, []);

  const updateAvatar = useCallback(async (avatar: string) => {
    const token = getToken();
    if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
    const result = await apiRequest<{ account: AccountProfile }>(
      "/api/auth/avatar",
      { method: "PATCH", token, body: { avatar } },
    );
    saveAccount(result.account);
    setAccount(result.account);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const token = getToken();
      if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
      await apiRequest("/api/auth/change-password", {
        method: "POST",
        token,
        body: { currentPassword, newPassword },
      });
    },
    [],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    const result = await apiRequest<{ ok: boolean; message: string }>(
      "/api/auth/forgot-password",
      { method: "POST", body: { email } },
    );
    return result.message;
  }, []);

  const resetPassword = useCallback(
    async (token: string, password: string) => {
      const result = await apiRequest<AuthResponse>("/api/auth/reset-password", {
        method: "POST",
        body: { token, password },
      });
      return applySession(result);
    },
    [applySession],
  );

  const verifyEmail = useCallback(async (token: string) => {
    const result = await apiRequest<{ account: AccountProfile }>(
      "/api/auth/verify-email",
      { method: "POST", body: { token } },
    );
    saveAccount(result.account);
    setAccount((current) =>
      current && current.id === result.account.id ? result.account : current,
    );
    return result.account;
  }, []);

  const resendVerification = useCallback(async () => {
    const token = getToken();
    if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
    const result = await apiRequest<{ ok: boolean; message: string }>(
      "/api/auth/resend-verification",
      { method: "POST", token },
    );
    return result.message;
  }, []);

  const deleteAccount = useCallback(
    async (password: string) => {
      const token = getToken();
      if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
      await apiRequest("/api/auth/delete", {
        method: "POST",
        token,
        body: { password, confirm: true },
      });
      clearLocalSession();
    },
    [clearLocalSession],
  );

  const downloadExport = useCallback(async () => {
    const token = getToken();
    if (!token) throw new ApiError("Sign in to continue", "UNAUTHORIZED", 401);
    let response: Response;
    try {
      response = await fetch(`${SERVER_URL}/api/auth/export`, {
        headers: { authorization: `Bearer ${token}` },
      });
    } catch {
      throw new ApiError("Cannot reach the Tessera server.", "NETWORK", 0);
    }
    if (!response.ok) {
      throw new ApiError("Could not export your data", "EXPORT_FAILED", response.status);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "tessera-account.json";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      account,
      loading,
      signIn,
      signUp,
      signOut,
      signOutEverywhere,
      updateName,
      updateAvatar,
      deleteAccount,
      changePassword,
      requestPasswordReset,
      resetPassword,
      verifyEmail,
      resendVerification,
      refresh,
      downloadExport,
    }),
    [
      account,
      loading,
      signIn,
      signUp,
      signOut,
      signOutEverywhere,
      updateName,
      updateAvatar,
      deleteAccount,
      changePassword,
      requestPasswordReset,
      resetPassword,
      verifyEmail,
      resendVerification,
      refresh,
      downloadExport,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

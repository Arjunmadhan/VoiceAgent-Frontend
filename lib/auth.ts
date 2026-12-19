import { ApiError, requester } from "./client";
import type { Account } from "./client";

export type AccountType = "buyer" | "seller";

const storageKey = "doorline";
const publicApi = requester();

type Registration = {
  phone: string;
  code: string;
  password: string;
  account_type: AccountType;
  full_name: string;
  email: string;
};

function storeSession(account: Account) {
  sessionStorage.setItem(storageKey, account.token);
  return account;
}

export function sendCode(phone: string) {
  return publicApi<{
    sent: boolean;
    development_code_length: number | null;
    development_code_is_zero?: boolean;
  }>("/auth/send", { phone });
}

export async function signIn(identifier: string, password: string) {
  return storeSession(await publicApi<Account>("/auth/login", { identifier, password }));
}

export async function registerAccount(data: Registration) {
  return storeSession(await publicApi<Account>("/auth/register", data));
}

export async function setPassword(phone: string, code: string, password: string) {
  return storeSession(await publicApi<Account>("/auth/password", { phone, code, password }));
}

export async function restoreSession() {
  const token = sessionStorage.getItem(storageKey);
  if (!token) return null;
  try {
    const profile = await requester(token)<Omit<Account, "token">>("/me");
    return { ...profile, token };
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (sessionStorage.getItem(storageKey) === token) sessionStorage.removeItem(storageKey);
    return null;
  }
}

export async function endSession(token: string) {
  await requester(token)("/auth/logout", {});
  sessionStorage.removeItem(storageKey);
}

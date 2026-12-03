import { headers } from 'next/headers';
import crypto from 'crypto';
import type { z } from 'zod';
import { createClient, createServiceClient } from '@/lib/supabase/server';

// Checks shared by every application submit (hacker, judge, mentor, volunteer). Not a
// 'use server' file, so none of these become callable server actions; only the
// action files import them.

export const REQUIRED_SUBMIT_ENV = ['SUPABASE_SERVICE_ROLE_KEY', 'RATE_LIMIT_HASH_SECRET', 'TURNSTILE_SECRET_KEY'];
export const MIN_SUBMIT_TIME_MS = 3000;
const RATE_LIMIT_WINDOW_SECONDS = 3600;
const RATE_LIMIT_IP_MAX_ATTEMPTS = 100;
const RATE_LIMIT_EMAIL_MAX_ATTEMPTS = 5;

export function issuesToFieldErrors(issues: z.core.$ZodIssue[]): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of issues) {
    const path = issue.path.join('.');
    (fieldErrors[path] ??= []).push(issue.message);
  }
  return fieldErrors;
}

export function hashKey(key: string): string {
  const secret = process.env.RATE_LIMIT_HASH_SECRET;
  if (!secret) {
    throw new Error('RATE_LIMIT_HASH_SECRET is not configured');
  }
  return crypto.createHmac('sha256', secret).update(key).digest('hex');
}

export async function getClientIp(): Promise<string> {
  const headersList = await headers();
  const forwardedFor = headersList.get('x-forwarded-for');
  const realIp = headersList.get('x-real-ip');
  
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  if (realIp) {
    return realIp;
  }
  return 'unknown';
}

export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    console.error('TURNSTILE_SECRET_KEY is not configured');
    return false;
  }

  if (secret === '1x0000000000000000000000000000000AA') {
    return true;
  }

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        secret,
        response: token,
        remoteip: ip,
      }),
    });

    const data = await response.json() as { success: boolean };
    return data.success;
  } catch (error) {
    console.error('Turnstile verification failed:', error);
    return false;
  }
}

// Fails closed: if the check itself errors, the submit is refused rather than
// let through unlimited. (A database that can't run this can't save the submit either.)
// `scope` keeps another form's attempts (e.g. mentor) from using up the hacker
// form's; the hacker form passes none, so its keys are unchanged.
export async function checkRateLimits(
  ipHash: string,
  emailHash: string,
  scope = '',
): Promise<{ allowed: boolean; limitType?: 'ip' | 'email' | 'error' }> {
  const serviceClient = createServiceClient();
  const limits = [
    { limitType: 'ip', key: `${scope}ip:${ipHash}`, max: RATE_LIMIT_IP_MAX_ATTEMPTS },
    { limitType: 'email', key: `${scope}email:${emailHash}`, max: RATE_LIMIT_EMAIL_MAX_ATTEMPTS },
  ] as const;

  for (const { limitType, key, max } of limits) {
    const { data: ok, error } = await serviceClient.rpc('reg_check_rate_limit', {
      p_key_hash: key,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
      p_max_attempts: max,
    });
    if (error || typeof ok !== 'boolean') {
      console.error(`${limitType} rate limit check error:`, error ?? `unexpected result ${JSON.stringify(ok)}`);
      return { allowed: false, limitType: 'error' };
    }
    if (!ok) return { allowed: false, limitType };
  }

  return { allowed: true };
}

export async function checkDeadlineAndOpen(): Promise<boolean> {
  const supabase = await createClient();
  
  const { data } = await supabase
    .from('reg_settings')
    .select('applications_open, deadline')
    .eq('id', 1)
    .single();
  
  if (!data) return false;
  
  const isOpen = data.applications_open !== false;
  const beforeDeadline = !data.deadline || new Date(data.deadline) > new Date();
  
  return isOpen && beforeDeadline;
}

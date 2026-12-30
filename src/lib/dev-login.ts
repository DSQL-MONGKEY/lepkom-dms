/**
 * Login cepat hanya boleh aktif saat development dan diizinkan eksplisit lewat env.
 * NODE_ENV production selalu menonaktifkannya, apa pun nilai flag-nya.
 */
export function isDevLoginAllowed(nodeEnv: string | undefined, enabled: boolean): boolean {
  return nodeEnv === 'development' && enabled;
}

export function canUseDevLogin(env: { NODE_ENV: string; ENABLE_DEV_LOGIN: boolean }): boolean {
  return isDevLoginAllowed(env.NODE_ENV, env.ENABLE_DEV_LOGIN);
}

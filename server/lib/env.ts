export function isProductionMode(): boolean {
  const nodeEnv = (process.env.NODE_ENV || '').trim().toLowerCase();
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  return nodeEnv === 'production' || appEnv === 'production';
}

export function getAppEnvironment(): 'production' | 'demo' {
  return isProductionMode() ? 'production' : 'demo';
}

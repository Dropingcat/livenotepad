import { initPrefs } from './prefs-store.js'

export async function boot(init = initPrefs, launch = () => import('./app.js')) {
  await init()
  return launch()
}

if (typeof window !== 'undefined') await boot()

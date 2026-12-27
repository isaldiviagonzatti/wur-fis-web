/**
 * Shared dark mode state. Import `theme` anywhere to read dark mode, and call
 * `toggleTheme` to switch it. The choice is kept in the browser; app.html reads
 * the same key before the first paint, so a dark page never flashes light.
 */
import { browser } from '$app/environment';

const STORAGE_KEY = 'fis-theme';

function storedDark() {
	try {
		return browser && localStorage.getItem(STORAGE_KEY) === 'dark';
	} catch {
		return false;
	}
}

export const theme = $state({ dark: storedDark() });

export function toggleTheme() {
	theme.dark = !theme.dark;
	document.documentElement.classList.toggle('dark', theme.dark);
	try {
		localStorage.setItem(STORAGE_KEY, theme.dark ? 'dark' : 'light');
	} catch {
		// Storage is blocked: the choice lasts until the page is closed.
	}
}

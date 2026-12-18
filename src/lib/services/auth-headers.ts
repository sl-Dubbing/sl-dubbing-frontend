// # FILE frontend/sl-dubbing-frontend-main/src/lib/services/auth-headers.ts
// # AR Build Authorization + X-User-Id headers for API calls

import type { AuthHeaders } from '$lib/types/user';
import { accessTokenExpiresSoon, parseJwtSub, readGlotixToken, writeGlotixToken } from '$lib/services/jwt';
import { getSupabase } from '$lib/services/supabase';

function buildHeaders(token: string, userId: string): AuthHeaders {
	return { Authorization: 'Bearer ' + token, 'X-User-Id': userId };
}

export function getApiAuthHeaders(): AuthHeaders | null {
	const token = readGlotixToken();
	if (!token) return null;
	const userId = parseJwtSub(token);
	return userId ? buildHeaders(token, userId) : null;
}

function persistUserCache(id: string, email: string): void {
	try {
		const cached = JSON.parse(localStorage.getItem('sl_user_cache') || '{}') as Record<string, unknown>;
		localStorage.setItem('sl_user_cache', JSON.stringify({ ...cached, id, email: email || cached.email || '' }));
	} catch {
		localStorage.setItem('sl_user_cache', JSON.stringify({ id, email }));
	}
}

// # FN refreshApiAuthHeadersFromSupabase
// # AR Refresh the Supabase access token when it is near expiry or the API returned 401
// # KW مصادقة,auth,JWT,supabase
export async function refreshApiAuthHeadersFromSupabase(options?: {
	force?: boolean;
}): Promise<AuthHeaders | null> {
	const supa = getSupabase();
	if (!supa?.auth?.getSession) return options?.force ? null : getApiAuthHeaders();
	try {
		const {
			data: { session }
		} = await supa.auth.getSession();
		let active = session;
		const stale = !active?.access_token || accessTokenExpiresSoon(active.access_token);
		if ((options?.force || stale) && supa.auth.refreshSession) {
			const { data } = await supa.auth.refreshSession();
			if (data.session?.access_token && data.session.user?.id) active = data.session;
		}
		if (!active?.access_token || !active.user?.id) return options?.force ? null : getApiAuthHeaders();
		if (
			options?.force &&
			session?.access_token &&
			active.access_token === session.access_token &&
			accessTokenExpiresSoon(active.access_token, 0)
		) {
			return null;
		}
		writeGlotixToken(active.access_token);
		persistUserCache(String(active.user.id), active.user.email || '');
		return buildHeaders(active.access_token, String(active.user.id));
	} catch {
		return options?.force ? null : getApiAuthHeaders();
	}
}

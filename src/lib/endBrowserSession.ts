type BrowserLogout = {
  auth: {
    stopAutoRefresh: () => Promise<void>;
    signOut: (options: { scope: 'local' }) => Promise<{ error: unknown }>;
  };
  storage: Pick<Storage, 'removeItem'>;
  storageKey: string;
  reload: () => void;
};

/** End this browser's session even when remote token revocation is unavailable. */
export async function endBrowserSession({ auth, storage, storageKey, reload }: BrowserLogout) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        await auth.stopAutoRefresh();
        const { error } = await auth.signOut({ scope: 'local' });
        if (error) throw error;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Logout timeout')), 5000);
      }),
    ]);
  } catch {
    // Remote revocation may fail offline. Always remove this browser's credentials.
  } finally {
    clearTimeout(timer);
  }
  for (const suffix of ['', '-code-verifier', '-user']) {
    storage.removeItem(storageKey + suffix);
  }
  // Discard in-memory credentials and pending requests before showing the login again.
  reload();
}

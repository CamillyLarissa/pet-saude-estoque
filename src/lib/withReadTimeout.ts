export async function withReadTimeout<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('A consulta demorou demais.')), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Read ordered server pages without silently presenting a truncated history. */
export async function readPages<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
) {
  const data: T[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const result = await query(offset, offset + 999);
    if (result.error) return { data: null, error: result.error };
    if (!result.data)
      return { data: null, error: { message: 'Não foi possível ler o histórico.' } };
    data.push(...result.data);
    if (result.data.length < 1000) return { data, error: null };
  }
  return {
    data: null,
    error: {
      message:
        'O histórico atingiu o limite de 50.000 registros por consulta. Solicite uma consulta por período.',
    },
  };
}

import type { ExpertJobListQuery, ExpertJobListResultVM, ExpertJobListItemVM } from '../../types/expert';

/** The current API has no search/filter parameters. Read every page before global filtering. */
export async function loadExpertJobCatalog(
  loadPage: (query: ExpertJobListQuery) => Promise<ExpertJobListResultVM>,
  signal?: AbortSignal,
): Promise<ExpertJobListItemVM[]> {
  const items: ExpertJobListItemVM[] = [];
  const seen = new Set<number>();
  for (let page = 1; ; page++) {
    signal?.throwIfAborted();
    const result = await loadPage({ page, size: 100, sort: 'posted_at_desc', signal });
    signal?.throwIfAborted();
    if (result.page !== page || (!result.items.length && (result.hasNext || page < result.totalPages))) {
      throw new Error('의뢰 목록이 변경되었습니다. 다시 조회해 주세요.');
    }
    for (const item of result.items) {
      if (seen.has(item.id)) throw new Error('의뢰 목록이 변경되었습니다. 다시 조회해 주세요.');
      seen.add(item.id); items.push(item);
    }
    if (!result.hasNext && page >= result.totalPages) return items;
  }
}
